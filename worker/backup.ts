/* A hub's backup (docs/dev/flows.md, 13): the manager downloads it page by page and the browser seals the file with a passphrase the site
   never sees (src/backup.ts); a copy of the site with no hub yet is started from one. What only a person may see (their MDBList key,
   their own setup, their sign-in to the site, what was synced and dropped for them) is locked inside it with this copy's own key
   (VAULT_KEY), so the manager's file holds it only as ciphertext and it opens only on a copy with the same key. Trakt sign-ins are never
   in it: they belong to this copy's Trakt app and change as they are used.

   Restoring makes the hub again as it was, with these differences, all so a restored hub never starts by sending anything anywhere:
   setups on the servers are made anew by the first sync (the old hub, if it still runs, keeps its own), nobody's Trakt or MDBList sync is
   on, Trakt is connected again by each person, invites are new, and apps and passkeys sign in again. The hub's row is written last, so
   a restore broken off leaves nothing any step of the hub reads, and the same file can be restored again from the start.

   PLACES says where every table of the database goes, and a table it does not name fails the tests (tests/aiom.test.mjs): a migration
   that adds one says here where it goes. */
import type {Env} from './util';
import {dec, enc, newToken, now, putSecret, same, sha, stamp, unb64, unseal, b64} from './util';

export const PLACES: Record<string, string> = {
  hubs: 'in it: its code, name, servers and settings', groups: 'in it', people: 'in it, with whether they left the hub; their own sign-in to the site locked',
  secrets: 'in it: app passwords, the debrid and hub keys; locked: people’s MDBList keys and own setups; never a Trakt sign-in; the rest made again',
  plays: 'in it (Activity)', sittings: 'in it (Activity)', fetches: 'in it (Activity)', watchlist_taps: 'in it (Activity)',
  sent: 'locked: what was synced', hearts: 'locked: what was saved for them', drops: 'locked: what was dropped for them', shared_lists: 'locked: what they share',
  foryou: 'locked: titles never to pick; the picks are made again', pick_days: 'no: the log of each day’s picks, kept again from the next pick', rows_cache: 'only the server id apps know; the rest worked out again',
  accounts: 'no: the manager’s password is typed anew', devices: 'no: apps sign in again', passkeys: 'no: added again', person_passkeys: 'no: added again', passkey_challenges: 'no: of the moment',
  sessions: 'no: of the moment', pushes: 'no: each device turns notifications on again', notes_sent: 'no: a record of the notifications sent, kept 30 days', quick: 'no: of the moment', attempts: 'no: of the moment', ops: 'no: of the moment', trakt_outbox: 'no: of the moment (Trakt is connected again)',
  circles: 'in it, locked: each circle’s sign-in and password', circle_members: 'in it', circle_managers: 'in it: who manages each circle', circle_invites: 'no: made again', circle_links: 'no: made again', circle_gates: 'no: of the moment', circle_seen: 'no: noted again as people use the circle’s TVs', person_pins: 'no: set the profile PIN again',
  foryou_sync: 'no: of the moment', rows_keys: 'no: made again', starts: 'no: worked out again', drift: 'no: worked out again', sync: 'no: Trakt is connected again',
  favs: 'no: Trakt is connected again', level: 'no: worked out again', runs: 'no: counts', heard_fields: 'no: counts', notices: 'no: the refresh address is set again',
  requests: 'no: counts', requests_plan: 'no: counts', requests_people: 'no: counts', blocked: 'no: kept empty and unused, for a rollback (migrations/0110)', film_skips: 'no: kept answers', subtitles: 'no: counts', server_minutes: 'no: counts', server_people: 'no: counts',
  server_trouble: 'no: counts', stream_counts: 'no: counts', source_counts: 'no: counts', track_counts: 'no: kept empty and unused (migrations/0124; forget.ts, forgetTrackCounts)', open_counts: 'no: counts', kept: 'no: kept copies, made again', kept_people: 'no: kept copies, made again', server_history: 'no: a copy of their own server’s history is kept only to make their setup again, never sent anywhere', answers: 'no: kept answers',
  together: 'no: of the moment (a session lasts hours)', together_people: 'no: of the moment (a session lasts hours)', together_plays: 'no: the plays are in it; whom each was watched with is not',
  clips: 'no: of the moment (a clip served lasts minutes)',
  shown_lists: 'no: what each Home showed, measured again from the next look', shown: 'no: what each Home showed, measured again from the next look', opens: 'no: what was opened, measured again from the next look',
  credits: 'no: what each start was owed to, a record for comparing rows', row_days: 'no: each row’s daily totals, a record for comparing rows',
  home_days: 'no: the order each Home was given each day, a record for comparing rows', start_days: 'no: counts',
  addon_checks: 'no: the stream sources’ checks, made again within 15 minutes', versions: 'no: what was known of the versions offered, learnt again as apps are offered them (each sitting keeps what Activity says of its own)',
  id_moves: 'no: unused since the move of ids it held the plan of, empty (kept as migrations only add)',
  years: 'no: worked out again from what it came from (the plays in it, and each person’s Trakt history, read again once they connect Trakt again)',
};
// Tables of the database itself, not the hub's.
export const OWN_TABLES = /^(_cf_|sqlite_|d1_migrations$)/;
// What a backup does not bring, said on the page before a restore and kept in the file.
export const WITHOUT = ['Trakt: each person connects it again', 'the setups on the servers: made anew, with Trakt and MDBList sync off', 'apps and passkeys: they sign in again', 'invite links: new ones are made'];

/* ---------- making it ---------- */
const PAGE = 1000, STAMP_FOR = 600;
// The pages of a backup, in the order they are read and restored: a table's rows (`cols`), the manager's to see or `locked`.
const READS: Record<string, {from: string; cols: string; where?: string; locked?: true}> = {
  groups: {from: 'groups', cols: 'id, name, data, version, created'},
  people: {from: 'people', cols: 'id, grp, name, login, data, paused, left_at, jf, theme, accent, created, version'},
  'people:own': {from: 'people', cols: 'id, pass, joined', locked: true},
  circles: {from: 'circles', cols: 'id, name, login, pass, shown, owner, created, position', locked: true},
  circle_members: {from: 'circle_members', cols: 'circle, person, joined, position'},
  circle_managers: {from: 'circle_managers', cols: 'circle, person, added'},
  secrets: {from: 'secrets', cols: 'owner, kind, value', where: "(kind = 'signin' OR substr(kind, 1, 7) = 'debrid:' OR substr(kind, 1, 4) = 'key:')"},
  'secrets:own': {from: 'secrets', cols: 'owner, kind, value', where: "kind IN ('mdblist', 'aiom')", locked: true},
  plays: {from: 'plays', cols: '*'}, sittings: {from: 'sittings', cols: '*'}, fetches: {from: 'fetches', cols: '*'}, watchlist_taps: {from: 'watchlist_taps', cols: '*'},
  sent: {from: 'sent', cols: '*', locked: true}, hearts: {from: 'hearts', cols: '*', locked: true}, drops: {from: 'drops', cols: '*', locked: true}, shared_lists: {from: 'shared_lists', cols: '*', locked: true},
  'foryou:never': {from: 'foryou', cols: 'person, never', where: "never != '[]'", locked: true},
};
export const BACKUP_TABLES = Object.keys(READS);
/* A stamp for the next few minutes' pages, made once the manager's password was checked (api.ts). */
export const stampFor = async (env: Env, what: string, hub: string, until = now() + STAMP_FOR) => `${until}.${await stamp(env, `${what}:${hub}:${until}`)}`;
export async function stamped(env: Env, what: string, hub: string, given: unknown) {
  const [until, made] = String(given ?? '').split('.'), at = Number(until);
  return Number.isInteger(at) && at > now() && !!made && await same(made, await stamp(env, `${what}:${hub}:${at}`));
}
/* Locked with this copy's own key, tied to this hub's backups: bytes, so a page of any size goes (seal, util.ts, takes a value). */
async function vaultKey(env: Env) {return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.VAULT_KEY)), 'AES-GCM', false, ['encrypt', 'decrypt']);}
async function locked(env: Env, hub: string, value: unknown) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: enc.encode(`backup/${hub}`)}, await vaultKey(env), enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(12 + data.length); out.set(iv); out.set(data, 12); return `b1.${b64(out)}`;
}
async function unlocked<T>(env: Env, hub: string, text: unknown): Promise<T | null> {
  if (typeof text !== 'string' || !text.startsWith('b1.')) return null;
  try {const raw = unb64(text.slice(3)); return JSON.parse(dec.decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: enc.encode(`backup/${hub}`)}, await vaultKey(env), raw.slice(12)))) as T;} catch {return null;}
}
/* What a backup starts with: the hub itself, and what it does not bring. */
export async function backupHeader(env: Env, hub: {id: string; code: string; data: string; owner: string}, from: string) {
  const [schema, server, owner] = await env.DB.batch([env.DB.prepare('SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1'), env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = 'server-id'").bind(hub.id),
    env.DB.prepare('SELECT theme, accent FROM accounts WHERE id = ?').bind(hub.owner)]);
  const look = owner.results[0] as {theme?: string; accent?: string} | undefined;
  return {made: now(), from, schema: String((schema.results[0] as {name?: string} | undefined)?.name ?? ''), without: WITHOUT,
    hub: {id: hub.id, code: hub.code, name: String((JSON.parse(hub.data) as {serverName?: string}).serverName ?? ''), data: hub.data, server: String((server.results[0] as {items?: string} | undefined)?.items ?? ''), theme: look?.theme ?? 'auto', accent: look?.accent ?? 'violet'}};
}
/* One page of one table: up to PAGE rows after `after` (rowid), the manager's to see as they are, or locked; and where the next starts. */
export async function backupPage(env: Env, hub: string, table: string, after: number) {
  const read = READS[table]; if (!read) return null;
  const rows = (await env.DB.prepare(`SELECT rowid AS _at, ${read.cols} FROM ${read.from} WHERE hub = ?1 AND rowid > ?2${read.where ? ` AND ${read.where}` : ''} ORDER BY rowid LIMIT ?3`).bind(hub, after, PAGE).all<Record<string, unknown>>()).results;
  const next = rows.length === PAGE ? Number(rows[rows.length - 1]._at) : null;
  const out: Record<string, unknown>[] = [];
  for (const {_at: _, hub: __, ...row} of rows) {
    // A secret as what it holds, never as this copy sealed it: a restore seals it again for where it goes.
    if (read.from === 'secrets') {const value = await unseal(env, `${hub}/${row.owner}/${row.kind}`, row.value as string); if (value === null) continue; out.push({...row, value});}
    else out.push(row);
  }
  return read.locked ? {locked: await locked(env, hub, out), count: out.length, next} : {rows: out, count: out.length, next};
}

/* ---------- restoring it ---------- */
const RESTORED = ['groups', 'people', 'circles', 'circle_members', 'circle_managers', 'secrets', 'plays', 'sittings', 'fetches', 'watchlist_taps', 'sent', 'hearts', 'drops', 'shared_lists', 'foryou', 'rows_cache'];
/* Anything a restore broken off left of this hub, before it starts again. Only ever for a hub that does not exist (api.ts). */
export const unrestored = (env: Env, hub: string) => RESTORED.map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ?`).bind(hub));
const columns = new Map<string, Set<string>>();
async function columnsOf(env: Env, table: string) {
  const known = columns.get(table); if (known) return known;
  const got = new Set((await env.DB.prepare(`PRAGMA table_info(${table})`).all<{name: string}>()).results.map(row => row.name)); columns.set(table, got); return got;
}
/* Rows put in as they came, `hub` set to this hub, only the columns the table has (the rest counted as left out); a row already there
   (by its key) is left as it is, so a page sent twice adds nothing. */
async function putRows(env: Env, hub: string, table: string, rows: Record<string, unknown>[]) {
  const have = await columnsOf(env, table), cols = [...new Set(rows.flatMap(row => Object.keys(row)))].filter(name => have.has(name) && name !== 'hub' && /^\w+$/.test(name));
  const dropped = rows.reduce((all, row) => all + Object.keys(row).filter(name => !cols.includes(name) && name !== 'hub').length, 0);
  if (!rows.length || !cols.length) return {writes: [], dropped};
  return {dropped, writes: [env.DB.prepare(`INSERT OR IGNORE INTO ${table} (hub, ${cols.join(', ')}) SELECT ?1, ${cols.map(name => `json_extract(value, '$.${name}')`).join(', ')} FROM json_each(?2)`).bind(hub, JSON.stringify(rows))]};
}
const SECRET_KINDS = (kind: string) => kind === 'signin' || kind === 'mdblist' || /^(debrid|key):/.test(kind);
/* One page of a backup put back. What answers: how many rows were put in, and whether a locked page did not open here (another copy's
   key): then it is left out, and said. */
export async function restorePage(env: Env, hub: string, table: string, given: {rows?: unknown; locked?: unknown}): Promise<{put: number; skipped?: true; dropped?: number}> {
  const read = READS[table]; if (!read) return {put: 0};
  const rows = read.locked ? await unlocked<Record<string, unknown>[]>(env, hub, given.locked) : Array.isArray(given.rows) ? given.rows as Record<string, unknown>[] : null;
  if (!rows) return read.locked ? {put: 0, skipped: true} : {put: 0};
  const clean = rows.filter(row => row && typeof row === 'object' && !Array.isArray(row));
  if (read.from === 'secrets') {
    // Sealed again here, each for where it goes. A person's own setup is not put back: the first sync makes a new one.
    const kept = clean.filter(row => typeof row.owner === 'string' && /^[#\w:-]{1,80}$/.test(row.owner) && typeof row.kind === 'string' && SECRET_KINDS(row.kind) && row.value !== null && row.value !== undefined);
    if (kept.length) await env.DB.batch(await Promise.all(kept.map(row => putSecret(env, hub, row.owner as string, row.kind as string, row.value))));
    return {put: kept.length};
  }
  if (table === 'people:own') {
    const own = clean.filter(row => typeof row.id === 'string');
    if (own.length) await env.DB.batch(own.map(row => env.DB.prepare('UPDATE people SET pass = ?3, joined = ?4 WHERE hub = ?1 AND id = ?2').bind(hub, row.id, typeof row.pass === 'string' ? row.pass : '', row.joined ? 1 : 0)));
    return {put: own.length};
  }
  if (table === 'foryou:never') {
    const own = clean.filter(row => typeof row.person === 'string' && typeof row.never === 'string');
    if (own.length) await env.DB.batch(own.map(row => env.DB.prepare("INSERT INTO foryou (hub, person, day, at, never) VALUES (?1, ?2, '', 0, ?3) ON CONFLICT (hub, person) DO UPDATE SET never = excluded.never").bind(hub, row.person, row.never)));
    return {put: own.length};
  }
  if (table === 'people') {
    // Nobody's sync is on, and Trakt is connected again (src/data.ts, Person: trakt, lists); nobody has joined until their own sign-in
    // opens (people:own); each gets a new invite.
    const people = [] as Record<string, unknown>[], invites: D1PreparedStatement[] = [];
    for (const row of clean) {
      if (typeof row.id !== 'string' || typeof row.data !== 'string') continue;
      let data: Record<string, unknown>; try {data = JSON.parse(row.data) as Record<string, unknown>;} catch {continue;}
      if (!data || typeof data !== 'object') continue;
      const invite = newToken('i'); invites.push(await putSecret(env, hub, row.id, 'invite', invite));
      people.push({...row, data: JSON.stringify({...data, trakt: false, lists: false}), joined: 0, pass: '', invite: await sha(invite)});
    }
    const {writes, dropped} = await putRows(env, hub, 'people', people);
    if (writes.length) await env.DB.batch([...writes, ...invites]);
    return {put: people.length, dropped};
  }
  const {writes, dropped} = await putRows(env, hub, read.from, clean);
  if (writes.length) await env.DB.batch(writes);
  return {put: clean.length, dropped};
}
/* The hub itself, last: with it the hub exists, for the manager signed in with the password just typed (api.ts). Its setups are made by
   the first sync, as a new hub's are. */
export async function restoreHub(env: Env, hub: {id: string; code: string; data: string; server: string; theme: string; accent: string}, account: string, pass: string) {
  let data: Record<string, unknown>; try {data = JSON.parse(hub.data) as Record<string, unknown>;} catch {data = {};}
  return [
    env.DB.prepare('INSERT INTO accounts (id, username, name, pass, created, theme, accent) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(account, hub.code, '', pass, now(), /^\w{1,20}$/.test(hub.theme) ? hub.theme : 'auto', /^\w{1,20}$/.test(hub.accent) ? hub.accent : 'violet'),
    env.DB.prepare('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, ?)').bind(hub.id, hub.code, account, JSON.stringify(data), now()),
    ...(hub.server ? [env.DB.prepare("INSERT OR IGNORE INTO rows_cache (hub, person, kind, at, items) VALUES (?, '#hub', 'server-id', ?, ?)").bind(hub.id, now(), hub.server)] : []),
    // (Nothing left behind by the old hub on a server is this hub's to remove.)
    env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND substr(kind, 1, 5) = 'left:'").bind(hub.id),
  ];
}
