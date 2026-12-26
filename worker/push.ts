/* Web Push (docs/dev/features.md, Notifications; PRIVACY.md, Notifications; learned:D-NT-1): the hub's notifications shown by a device itself,
   with nothing to install beyond the site (on an iPhone or iPad, the site added to the Home Screen and opened from there).
   - The site's key pair (VAPID, RFC 8292) is made on first need and kept in the vault like any key (hub '#site', SITE_KEY): the private
     half sealed, never logged, never sent; the public half given to a page that turns notifications on. With it, the address the site
     is reached at (`sub`, the contact a push service is given): SITE_ORIGIN, or on a copy without it, where it was first reached.
   - A device's subscription (its push address and two keys) is kept per site sign-in, for the hub and person it signed in as (the
     manager's under '#hub'), sealed: the address is a capability. Only the push services browsers use are taken (HOSTS). A sign-in that
     ends takes it along (migrations/0088, the trigger), so does Turn off, and a push service answering 404 or 410 (the device dropped it).
   - Each message is encrypted for that device alone (RFC 8291, aes128gcm) and signed for that push service (an ES256 JWT, kept a while
     for each one: JWT_FOR). Its service sees only that one was sent, when, and how big. What it says: a title, a line, the page of the
     site it opens (#/...), and which buttons it has where it has some (Note, act), with the name its line says (Note, who) and, for a Watched with ask, the title it says (Note, what): never ids,
     never anything sealed, never more of what anyone watched than the line itself says.
   - Sent from where notifications already go (failover.ts, send: the cron and the page's own calls); one call per device. A device
     whose service is busy (429) or failing (5xx) is not tried again: the line is logged by its status's class, never with its address.
   - What was sent is kept 30 days (notes_sent, migrations/0112; forget.ts prunes it): to whom, its kind and the line it told, its title and
     line, and to how many devices it went through and how many failed. Never an address. Each person reads their own under You, and
     whoever runs the hub the hub's own under Hub, Status, Notifications (sentOf: learned:D-NT-7), never anyone else's.
   Nothing here reads or writes anything but the site's key, the subscriptions and the sessions they hang from, and that record. */
import type {Env} from './util.ts';
import {TESTING, b64, enc, getSecret, now, random, seal, sha, unb64, unseal} from './util.ts';

export const SITE = '#site', SITE_KEY = 'vapid';
// The push services browsers use: Chrome, Edge on Android, Opera and Samsung Internet (Google's), Firefox (Mozilla's), Safari (Apple's),
// Edge on Windows (Microsoft's). An address anywhere else is refused: the hub would send to it.
const HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;
// JWT_FOR: how long a signed token is used for one push service (seconds; each lasts LIFE). WAIT: one device's call at most (ms).
const JWT_FOR = 3600, LIFE = 12 * 3600, WAIT = 5000, RECORD = 4096;

/* ---------- the site's key ---------- */
interface Held {d: string; x: string; y: string; sub: string}
let made: {for: string; value: {key: CryptoKey; raw: Uint8Array; sub: string}} | undefined;
/* The site's key, made on first need (a copy's first page to turn notifications on, or its first push). Two made at once: the first
   written wins, and both read it back. Each running copy keeps the key it read, never a promise of it (docs/dev/README.md, What a
   running copy keeps). The contact given to push services (`sub`) is SITE_ORIGIN when it is set; only a copy without it keeps the
   address it was first reached at. */
export async function siteKey(env: Env, origin = '') {
  const who = env.VAULT_KEY ?? '';
  if (made?.for === who) return made.value;
  let held = await getSecret<Held>(env, SITE, SITE, SITE_KEY);
  if (!held) {
    const pair = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey;
    const sub = env.SITE_ORIGIN ? '' : origin;
    if (!env.SITE_ORIGIN && !sub) throw new Error('no address for the site yet');
    await env.DB.prepare('INSERT INTO secrets (hub, owner, kind, value) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(SITE, SITE, SITE_KEY, await seal(env, `${SITE}/${SITE}/${SITE_KEY}`, {d: jwk.d, x: jwk.x, y: jwk.y, sub})).run();
    held = await getSecret<Held>(env, SITE, SITE, SITE_KEY);
    if (!held) throw new Error('the site key was not kept');
  }
  const key = await crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', d: held.d, x: held.x, y: held.y, ext: false}, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const raw = new Uint8Array(65); raw[0] = 4; raw.set(unb64(held.x), 1); raw.set(unb64(held.y), 33);
  made = {for: who, value: {key, raw, sub: env.SITE_ORIGIN || held.sub}};
  return made.value;
}
/* The public half, for a page turning notifications on. */
export const publicKey = async (env: Env, origin: string) => b64((await siteKey(env, origin)).raw);

/* ---------- RFC 8292: the signed token ---------- */
const tokens = new Map<string, {header: string; until: number}>();
/* `vapid t=<jwt>, k=<public key>` for a push service (its origin), signed with the site's key: an ES256 JWT naming the service (aud),
   when it ends (exp, LIFE from now) and the site (sub). Kept JWT_FOR for each service. */
export async function vapid(key: CryptoKey, raw: Uint8Array, sub: string, endpoint: string, at = now()) {
  const aud = new URL(endpoint).origin, name = `${b64(raw)} ${aud}`, kept = tokens.get(name);
  if (kept && kept.until > at) return kept.header;
  const part = (value: unknown) => b64(enc.encode(JSON.stringify(value))), body = `${part({typ: 'JWT', alg: 'ES256'})}.${part({aud, exp: at + LIFE, sub})}`;
  const signature = new Uint8Array(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(body)));
  const header = `vapid t=${body}.${b64(signature)}, k=${b64(raw)}`;
  tokens.set(name, {header, until: at + JWT_FOR});
  return header;
}

/* ---------- RFC 8291: the message, for one device ---------- */
const join = (...parts: Uint8Array[]) => {const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0)); let at = 0; for (const part of parts) {out.set(part, at); at += part.length;} return out;};
const hkdf = async (salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bits: number) =>
  new Uint8Array(await crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt, info}, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), bits));
/* `plain` sealed for the device whose keys are `p256dh` (its public key, 65 bytes) and `auth` (16 bytes): aes128gcm, one record. The
   sender's key pair is made for this message alone (`local` and `salt` given only by the tests, for the RFC's own example). */
export async function encrypt(plain: Uint8Array, p256dh: Uint8Array, auth: Uint8Array, local?: {pair: CryptoKeyPair; raw: Uint8Array}, salt = random(16)) {
  if (plain.length > RECORD - 103) throw new Error('too long for one message');
  const pair = local?.pair ?? await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']) as CryptoKeyPair;
  const raw = local?.raw ?? new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const theirs = await crypto.subtle.importKey('raw', p256dh, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: theirs} as unknown as SubtleCryptoDeriveKeyAlgorithm, pair.privateKey, 256));
  const ikm = await hkdf(auth, shared, join(enc.encode('WebPush: info\0'), p256dh, raw), 256);
  const [cek, nonce] = await Promise.all([hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 128), hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 96)]);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), join(plain, new Uint8Array([2]))));
  const head = new Uint8Array(21); head.set(salt); new DataView(head.buffer).setUint32(16, RECORD); head[20] = raw.length;
  return join(head, raw, sealed);
}

/* ---------- subscriptions ---------- */
export interface Device {endpoint: string; p256dh: string; auth: string}
const where = (hub: string, person: string, session: string) => `${hub}/${person}/push/${session}`;
/* A subscription as a page sends it (PushSubscription.toJSON()), checked: a push service's https address, and the device's two keys as
   they must be. The reason when not. */
export async function cleanDevice(value: unknown): Promise<Device | string> {
  const got = value as {endpoint?: unknown; keys?: {p256dh?: unknown; auth?: unknown}} | null;
  const endpoint = typeof got?.endpoint === 'string' && got.endpoint.length <= 1024 ? got.endpoint : '';
  let url: URL; try {url = new URL(endpoint);} catch {return 'That is not a notification address.';}
  if (url.protocol !== 'https:' || !HOSTS.test(url.hostname.toLowerCase())) return 'This browser’s notifications go through a service the hub doesn’t know. Try another browser.';
  const bytes = (text: unknown) => {try {return typeof text === 'string' && text.length <= 200 ? unb64(text) : null;} catch {return null;}};
  const p256dh = bytes(got?.keys?.p256dh), auth = bytes(got?.keys?.auth);
  if (!p256dh || p256dh.length !== 65 || p256dh[0] !== 4 || !auth || auth.length !== 16) return 'That device’s keys are not valid.';
  // (A point not on the curve is refused here, not at the first send.)
  try {await crypto.subtle.importKey('raw', p256dh, {name: 'ECDH', namedCurve: 'P-256'}, false, []);} catch {return 'That device’s keys are not valid.';}
  return {endpoint, p256dh: b64(p256dh), auth: b64(auth)};
}
/* Kept for this sign-in, in place of any it had; the same device kept under another sign-in of theirs goes (told once), the kinds turned off
   there coming along. True when this sign-in didn't hold this device already (a page sending the same one again is not a new one). */
export async function keep(env: Env, hub: string, person: string, session: string, device: Device): Promise<boolean> {
  const ref = await sha(`push:${device.endpoint}`);
  const got = await env.DB.batch([env.DB.prepare('SELECT count(*) AS n FROM pushes WHERE session = ? AND hub = ? AND person = ? AND ref = ?').bind(session, hub, person, ref), env.DB.prepare(`INSERT INTO pushes (session, hub, person, ref, value, made, off) VALUES (?1, ?2, ?3, ?4, ?5, ?6, coalesce((SELECT off FROM pushes WHERE hub = ?2 AND person = ?3 AND ref = ?4 AND session != ?1 ORDER BY made DESC LIMIT 1), '[]'))
      ON CONFLICT (session) DO UPDATE SET hub = excluded.hub, person = excluded.person, ref = excluded.ref, value = excluded.value, made = excluded.made, sent = 0, result = NULL, off = CASE WHEN pushes.person = excluded.person THEN pushes.off ELSE excluded.off END`)
      .bind(session, hub, person, ref, await seal(env, where(hub, person, session), device), now()),
    env.DB.prepare('DELETE FROM pushes WHERE hub = ? AND person = ? AND ref = ? AND session != ?').bind(hub, person, ref, session)]);
  return !(got[0].results[0] as {n: number} | undefined)?.n;
}
/* The kinds turned off on this sign-in's device (members only: src/data.ts, MEMBER_KINDS). False when it has none kept. */
export const turnedOff = async (env: Env, session: string, off: string[]) => (await env.DB.prepare('UPDATE pushes SET off = ? WHERE session = ?').bind(JSON.stringify(off), session).run()).meta.changes > 0;
export const drop = (env: Env, session: string) => env.DB.prepare('DELETE FROM pushes WHERE session = ?').bind(session);
/* The devices of one person (or the manager: '#hub') whose sign-ins are still on; `only`, one sign-in's. */
const devicesOf = (env: Env, hub: string, person: string, only?: string) => env.DB.prepare(`SELECT p.session, p.ref, p.value, p.off FROM pushes p JOIN sessions s ON s.id = p.session AND s.expires > ?3
  WHERE p.hub = ?1 AND p.person = ?2${only ? ' AND p.session = ?4' : ''} ORDER BY p.made DESC`).bind(hub, person, now(), ...(only ? [only] : []));

/* ---------- sending ---------- */
/* What a notification says: its title, its line, and the page it opens (#/...). How long a push service keeps it for a device that is
   off (`ttl`, seconds) and how soon it should wake one (`urgency`). `act`: the buttons it has where the device shows them (public/sw.js
   names them and does them), by a name alone: 'leave', Leave the watch session it is about (together.ts, refusedPlay); 'invite', Join
   and Not now on an invite to watch together (together.ts, start), with `who`, the starter's name as its line says it. */
export interface Note {title: string; body: string; open: string; ttl: number; urgency: 'very-low' | 'low' | 'normal' | 'high'; act?: 'leave' | 'invite' | 'with'; who?: string; what?: string}
/* The two a person asks for, to the device they are on (worker/api.ts, push): the one sent as they turn notifications on, and Send a test.
   Each title short enough for one line on an iPhone (an iPhone adds "from" and the app's name on a line of its own: that is not ours). */
export const TURNED_ON = {title: 'Notifications Are On', body: 'Your hub can reach you on this device.', ttl: 300, urgency: 'high'} as const;
export const A_TEST = {title: 'A Test', body: 'This is how your hub’s notifications look.', ttl: 300, urgency: 'high'} as const;
/* One device: 'ok', 'gone' (its push service no longer has it: dropped here), the status's class ('4xx', '5xx'), or 'none' (no answer).
   (NOTIFY_VIA: only the local test run sets it, and only there is it read: the call goes to that stand-in, as <NOTIFY_VIA>/<host><path>.) */
async function sendOne(env: Env, site: {key: CryptoKey; raw: Uint8Array; sub: string}, session: string, device: Device, note: Note): Promise<string> {
  try {
    const message = enc.encode(JSON.stringify({title: note.title, body: note.body.slice(0, 1000), open: /^#\/[\w/-]*$/.test(note.open) ? note.open : '#/', ...(note.act ? {act: note.act} : {}), ...(note.act && note.who ? {who: note.who} : {}), ...(note.act && note.what ? {what: note.what} : {})}));
    const body = await encrypt(message, unb64(device.p256dh), unb64(device.auth)), url = new URL(device.endpoint);
    const answer = await fetch(TESTING(env) && env.NOTIFY_VIA ? `${env.NOTIFY_VIA}/${url.host}${url.pathname}${url.search}` : device.endpoint, {method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(WAIT),
      headers: {authorization: await vapid(site.key, site.raw, site.sub, device.endpoint), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(note.ttl), urgency: note.urgency}, body});
    await answer.body?.cancel().catch(() => null);
    if (answer.status >= 200 && answer.status < 300) return 'ok';
    if (answer.status === 404 || answer.status === 410) {await drop(env, session).run(); return 'gone';}
    const result = `${Math.floor(answer.status / 100)}xx`;
    console.error('push', result);
    return result;
  } catch {console.error('push', 'none'); return 'none';}
}
/* How long what was sent is kept (forget.ts prunes it once a day; sentOf reads no further back in the meantime). */
export const NOTES_KEEP = 30 * 86400;
/* One notification sent, as kept (notes_sent): `results`, how each place it went to answered ('ok' went through; anything else failed). */
export const noteSent = (env: Env, hub: string, person: string, kind: string, key: string, note: {title: string; body: string}, results: string[], at = now()) =>
  env.DB.prepare('INSERT INTO notes_sent (hub, person, kind, key, title, body, at, delivered, failed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(hub, person, kind.slice(0, 40), key.slice(0, 200), note.title.slice(0, 200), note.body.slice(0, 1000), at, results.filter(one => one === 'ok').length, results.filter(one => one !== 'ok').length);
/* A note to every device of one person (or the manager: '#hub'), or to one sign-in's (`only`); of a `kind` (a member's), only to the devices
   that have it on. Each result, one a device (the same device under two sign-ins once). Never throws. Kept as sent (noteSent) under `kind`,
   or `as.kind`, and `as.key`, the line it told; `as` false: its caller keeps it (failover.ts, send, with the address's answer too). */
export async function pushTo(env: Env, hub: string, person: string, note: Note, only?: string, kind?: string, as: {kind?: string; key?: string} | false = {}): Promise<string[]> {
  try {
    const rows = (await devicesOf(env, hub, person, only).all<{session: string; ref: string; value: string; off: string}>()).results, seen = new Set<string>();
    // (A kind sent as '+<kind>' is off until turned on: on a device only while it lists it so. src/data.ts, MEMBER_KINDS, optIn.)
    const optIn = !!kind?.startsWith('+'), on = (row: {off: string}) => {if (!kind) return true; try {return (JSON.parse(row.off) as string[]).includes(kind) === optIn;} catch {return !optIn;}};
    const mine = rows.filter(row => on(row) && !seen.has(row.ref) && !!seen.add(row.ref));
    if (!mine.length) return [];
    const site = await siteKey(env), at = now();
    const results = await Promise.all(mine.map(async row => {
      const device = await unseal<Device>(env, where(hub, person, row.session), row.value);
      return device ? sendOne(env, site, row.session, device, note) : 'none';
    }));
    // How each went, kept on its device for the Notifications card (one batch; a device gone is gone already), and what was sent.
    const kept = mine.map((row, n) => [row, results[n]] as const).filter(([, result]) => result !== 'gone');
    const writes = [...kept.map(([row, result]) => env.DB.prepare('UPDATE pushes SET sent = ?, result = ? WHERE session = ?').bind(at, result, row.session)), ...(as === false ? [] : [noteSent(env, hub, person, as.kind ?? kind ?? 'other', as.key ?? '', note, results, at)])];
    if (writes.length) await env.DB.batch(writes);
    return results;
  } catch {console.error('push', 'failed'); return [];}
}

/* ---------- what was sent, read back ---------- */
/* The Recent list (src/push.tsx, RecentNotes; learned:D-NT-7): the notifications sent to one person (or the manager: '#hub'), newest
   first, SENT_PAGE at a time, from the last NOTES_KEEP. `before`: where the page before ended ("<at>-<id>", as its `more` said). Each
   with its title and words as sent, when, its kind as the list names it (`kindOf`, from what is kept: api.ts gives src/data.ts,
   sentKindOf, so this file imports nothing of the site's and the tests load it alone), and `missed` when it reached none of the places
   it went to; nothing else of the record (its key, the counts themselves). `person` is always the one asking (api.ts, push): there is
   no way here to name another. */
export const SENT_PAGE = 10;
export async function sentOf(env: Env, hub: string, person: string, kindOf: (kind: string, key: string) => string, before: string | null, at = now()): Promise<{notes: {at: number; title: string; body: string; kind: string; missed?: true}[]; more?: string}> {
  const [, until = '0', last = '0'] = /^(\d{1,12})-(\d{1,15})$/.exec(before ?? '') ?? [];
  const rows = (await env.DB.prepare(`SELECT rowid AS id, kind, key, title, body, at, delivered FROM notes_sent WHERE hub = ?1 AND person = ?2 AND at >= ?3
    AND (?4 = 0 OR at < ?4 OR (at = ?4 AND rowid < ?5)) ORDER BY at DESC, rowid DESC LIMIT ?6`).bind(hub, person, at - NOTES_KEEP, Number(until), Number(last), SENT_PAGE + 1)
    .all<{id: number; kind: string; key: string; title: string; body: string; at: number; delivered: number}>()).results;
  const shown = rows.slice(0, SENT_PAGE), end = shown[shown.length - 1];
  return {notes: shown.map(row => ({at: row.at, title: row.title, body: row.body, kind: kindOf(row.kind, row.key), ...(row.delivered ? {} : {missed: true as const})})),
    ...(rows.length > SENT_PAGE && end ? {more: `${end.at}-${end.id}`} : {})};
}

/* ---------- what the sign-in list says of a device ---------- */
/* A short name for the browser and device a sign-in is on, from its user agent ("Safari on iPhone", "Chrome on Mac"): only this is kept,
   never the user agent itself. A Home Screen app on an iPhone or iPad names no browser: it is Safari's. */
export function labelOf(agent: string): string {
  const browser = /Edg(e|A|iOS)?\//.test(agent) ? 'Edge' : /OPR\/|Opera/.test(agent) ? 'Opera' : /SamsungBrowser\//.test(agent) ? 'Samsung Internet' : /Firefox\/|FxiOS\//.test(agent) ? 'Firefox'
    : /CriOS\/|Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) || /(iPhone|iPad|iPod).*AppleWebKit/.test(agent) ? 'Safari' : '';
  const device = /iPhone|iPod/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android' : /CrOS/.test(agent) ? 'Chromebook' : /Macintosh|Mac OS X/.test(agent) ? 'Mac'
    : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : '';
  return browser && device ? `${browser} on ${device}` : browser || device || 'A browser';
}
