/* A person's streams, through the hub (docs/dev/failover.md, Streams). Each person's AIOMetadata setup asks the hub for streams at an address
   of their own, `/api/streams/<token>`, as it asks for their rows at `/api/rows/<token>` (rows.ts), and the hub asks the Streams servers
   listed for them, the one in use first and the next when it fails (race, below), each with the hub's setup there and the person's
   variant, and passes the answer back as it came (but a subtitles answer holding SubSource's tracks, put in order first: SUBSOURCE_AT, below).
   What AIOMetadata asks of the address (4.2.3, read from its source 7 Dec): it appends paths to the whole string, so the token is in the
   path and never in a query; GET <address>/stream/<type>/<id>.json for a title's versions, <address>/manifest.json to learn whether it
   gives subtitles, <address>/subtitles/<type>/<id>[/<extras>].json when it does, and Live TV's /catalog and /meta. One 15 s limit for
   everything, no retries. AIOStreams gives streamData only to a user agent starting "AIO", so the user agent goes on unchanged.
   The token is the person's own, apart from their rows token: a leaked one opens their streams and nothing else. It is kept in the vault
   (STREAMS, by hub and person) with whether they have a variant; only a hash of it is kept to find whose it is (rows_keys, as
   `streams/<token>` so it can never be read as a rows token, nor a rows token as this). A wrong token is answered from the database
   alone, with no call anywhere.
   Never kept, cached or logged: a stream answer, or any address in it (they carry links to files). Kept: the last good manifest of each
   Streams server, by hub (MANIFEST, below), as one failed manifest read turns AIOStreams' subtitles off in AIOMetadata for an hour.
   Counted: whether the first server failed the lookup, by person and minute, as AIOMetadata's failures are (servers.ts, tally: a keyed mark,
   never a name). Logged: a server's host, the status's class and how long it took, only when it failed.
   Cost: one Worker request and one outside call per lookup (two when the first fails or is slow); two queries (whose token, and the
   hub's setups); a manifest younger than a day is answered from the hub with no outside call. */
import type {Env} from './util';
import {TESTING, logged, newToken, now, putSecret, sha, unseal} from './util';
import {tally} from './servers';

export const STREAMS = 'streams';
/* What the vault holds for a person (STREAMS): their token, and whether their streams go through their variant (native.ts: written once
   AIOStreams has it, so the address never names one the server does not hold yet). */
export interface Streamed {token: string; variant?: boolean}
const keyOf = (token: string) => sha(`streams/${token}`);
// (newToken('s'): 's' and 32 characters.)
const TOKEN = /^s[A-Za-z0-9_-]{32}$/;
/* A person's stream address, made once and kept: the same every time, so a sync with nothing changed sends nothing. */
export async function streamsOf(env: Env, hub: string, person: string, origin: string, kept: Streamed | null) {
  if (kept?.token) return {address: `${origin}/api/streams/${kept.token}/manifest.json`, kept, writes: []};
  const made: Streamed = {token: newToken('s')};
  return {address: `${origin}/api/streams/${made.token}/manifest.json`, kept: made, writes: [await putSecret(env, hub, person, STREAMS, made), env.DB.prepare('INSERT INTO rows_keys (id, hub, person) VALUES (?, ?, ?)').bind(await keyOf(made.token), hub, person)]};
}
/* The variant id a person's streams go through, as native.ts names it. */
export const variantOf = (person: string) => `hub-c-${person}`;

/* A setup of the hub's on one Streams server, as the vault holds it: on the server in use ('players'), or on another listed one
   (`players@<host>`, native.ts, READY). */
interface Setup {uuid: string; password: string; at?: string; enc?: string}
export const READY = 'players@';
/* The servers asked, in the order listed: the one in use first. When it errs (no answer, 5xx, 429, or an answer that is AIOStreams' own
   error) the next is asked at once; when it has not answered in HEDGE, the next is asked too, and the first good answer is taken. All of
   it within WITHIN, as AIOMetadata gives up at 15 s and never asks again. Nothing is moved: the next lookup asks the first again. */
const HEDGE = 6_000, WITHIN = 14_000;
// AIOStreams says its own errors as a 200 whose streams' ids start `aiostreamserror.`. Looked for only in an answer this small (a list
// of real versions is larger, and is never parsed: a Worker has 10 ms).
const SMALL = 32_768;
type Tried = {status: number; type: string; body: ArrayBuffer} | null;
export function erred(body: ArrayBuffer) {
  if (body.byteLength > SMALL) return false;
  const text = new TextDecoder().decode(body);
  if (!text.includes('aiostreamserror.')) return false;
  try {const found = (JSON.parse(text) as {streams?: unknown}).streams; return Array.isArray(found) && found.length > 0 && found.every(one => JSON.stringify(one).includes('"aiostreamserror.'));}
  catch {return false;}
}
// 401 and 403: the hub's setup there is lost or refused (AIOStreams answers a setup it does not know so), which another listed server
// may well not share; a 404 or another 4xx is an answer about what was asked.
const answered = (got: Tried) => !!got && got.status < 500 && got.status !== 429 && got.status !== 401 && got.status !== 403 && !(got.status === 200 && erred(got.body));
/* The first good answer of the servers, asked as above: which one gave it (`from`), or, none good, the first that answered at all, from
   -1 (null: none did). Also Home's, per request (front.ts, step 5): its own `good`, a `hedge` of its own, no limit (`within` 0) and the
   one in use asked before the race began (`first`: how long until the next is asked too). */
export function race<T, R>(servers: T[], ask: (server: T, signal: AbortSignal) => Promise<R | null>, good: (got: R | null) => boolean, hedge = HEDGE, within = WITHIN, first = hedge): Promise<{got: R | null; from: number}> {
  const stops = servers.map(() => new AbortController()), tried: (R | null)[] = [];
  return new Promise(done => {
    let next = 0, running = 0, over = false, hedged: ReturnType<typeof setTimeout> | null = null;
    const finish = (from: number) => {
      if (over) return; over = true; if (hedged) clearTimeout(hedged); if (end) clearTimeout(end);
      stops.forEach((stop, at) => {if (at !== from) stop.abort();});
      const answered = from >= 0 ? from : tried.findIndex(one => !!one);
      done({got: answered >= 0 ? tried[answered] : null, from});
    };
    const start = (): boolean => {
      if (over || next >= servers.length) return false;
      const at = next++; running++;
      if (hedged) clearTimeout(hedged); hedged = setTimeout(start, at ? hedge : first);
      void ask(servers[at], stops[at].signal).catch(() => null).then(got => {
        running--; tried[at] = got;
        if (over) return;
        if (good(got)) return finish(at);
        if (!start() && !running) finish(-1);
      });
      return true;
    };
    const end = within ? setTimeout(() => finish(-1), within) : null;
    start();
  });
}
// The last good manifest, per server (by host), kept a day before it is asked again; by the person when their variant changes it.
export const MANIFEST = 'manifest@', MANIFEST_FOR = 86_400, MANIFEST_MOST = 64_000;
// When it was asked: now, or in the test run as long ago as x-test-ago says (as front.ts reads it).
const whenOf = (request: Request, env: Env) => Date.now() - (TESTING(env) ? Number(request.headers.get('x-test-ago')) * 1000 || 0 : 0);
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
const said = (status: number, body: unknown, manifest = false) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
const kept = (text: string) => new Response(text, {status: 200, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}});
// Only these go on to AIOStreams: the user agent (streamData depends on it) and the two AIOMetadata names the app by.
const PASSED = ['user-agent', 'x-jellyfin-client', 'x-jellyfin-device'];

/* SubSource (native.ts, SUBSOURCE): its add-on server, which the hub's setup names for it, so the key goes there and nowhere else, and its
   tracks are told apart by the address of their files. AIOStreams answers a subtitles ask with every source's tracks in one list, in the
   order the sources answered (v2.38.1, getSubtitles), and AIOMetadata keeps the first few of each language (4.2.3, pickSubtitles: 10 of
   the language the person's apps prefer, 3 of each other, 40 in all), so SubSource answering first would push OpenSubtitles' best
   match out (learned:D-SS-1). The hub puts SubSource's after everyone else's and keeps at most SUBSOURCE_EACH of each language, so it
   only ever takes room OpenSubtitles left; and it names each of them first in its label ("SubSource", or "SubSource · <release>"), the
   one field of a subtitle that reaches the apps (front.ts reads it back, trackNamed). Nothing else is changed; an answer without
   SubSource's tracks is passed on byte for byte. */
export const SUBSOURCE_AT = 'https://subsource.strem.top', SUBSOURCE_EACH = 2, SUBSOURCE_MARK = 'SubSource';
const SUBSOURCE_HOST = new URL(SUBSOURCE_AT).host;
const fromSubSource = (one: {url?: unknown}) => {try {const host = new URL(String(one?.url)).host; return host === SUBSOURCE_HOST || host.endsWith(`.${SUBSOURCE_HOST}`);} catch {return false;}};
type Sub = {url?: unknown; lang?: unknown; label?: unknown; title?: unknown; subtitleFileName?: unknown; movieReleaseName?: unknown};
const named = (one: Sub) => [one.label, one.title, typeof one.subtitleFileName === 'string' ? one.subtitleFileName.replace(/(\.(srt|vtt|ass|ssa|sub|smi|txt))+$/i, '') : '', one.movieReleaseName]
  .find(value => typeof value === 'string' && value.trim()) as string | undefined;
export function arranged(text: string): string | null {
  if (!text.includes(SUBSOURCE_HOST)) return null;
  let answer: {subtitles?: unknown}; try {answer = JSON.parse(text);} catch {return null;}
  if (!Array.isArray(answer?.subtitles)) return null;
  const list = answer.subtitles as Sub[], each = new Map<string, number>(), theirs: Sub[] = [];
  for (const one of list) {
    if (!fromSubSource(one)) continue;
    const lang = String(one.lang ?? '').trim().toLowerCase(), n = each.get(lang) ?? 0; each.set(lang, n + 1);
    if (n < SUBSOURCE_EACH) {const own = named(one)?.trim(); theirs.push({...one, label: own ? `${SUBSOURCE_MARK} · ${own}` : SUBSOURCE_MARK});}
  }
  return JSON.stringify({...answer, subtitles: [...list.filter(one => !fromSubSource(one)), ...theirs]});
}
// A subtitles answer larger than this is passed on as it came (a list of 40 tracks is a few kilobytes).
const SUBTITLES_MOST = 512_000;

/* GET /api/streams/<token><rest>: `rest` as it came, never decoded (ids arrive percent-encoded, a subtitle's extras carry = and & and
   encoded file names). `heard`: told the hub, so the request is counted as that hub's (requests.ts). */
export async function streams(request: Request, env: Env, ctx: ExecutionContext, url: URL, heard?: (hub: string) => void): Promise<Response> {
  const path = url.pathname.slice('/api/streams/'.length), cut = path.indexOf('/'), token = cut < 0 ? path : path.slice(0, cut), rest = cut < 0 ? '' : path.slice(cut);
  if (request.method !== 'GET' || !TOKEN.test(token) || !rest || rest === '/') return said(404, {err: 'Not found'});
  const owner = await env.DB.prepare("SELECT k.hub, k.person, json_extract(h.data, '$.hostUrl') AS up, json_extract(h.data, '$.streamsAlso') AS also FROM rows_keys k JOIN hubs h ON h.id = k.hub WHERE k.id = ?")
    .bind(await keyOf(token)).first<{hub: string; person: string; up: string | null; also: string | null}>();
  if (!owner) return said(404, {err: 'Not found'});
  heard?.(owner.hub);
  const manifest = rest === '/manifest.json';
  // The hub's setups on the listed servers and the person's own record, with the manifests kept (only when one is asked for), in one trip.
  const [vault, copies] = await env.DB.batch([
    env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE (hub = ?1 AND owner = '#hub' AND kind = 'players') OR (hub = ?1 AND owner = '#hub' AND kind >= ?4 AND kind < ?5) OR (hub = ?1 AND owner = ?2 AND kind = ?3) ORDER BY owner, kind").bind(owner.hub, owner.person, STREAMS, READY, `${READY}~`),
    manifest ? env.DB.prepare('SELECT person, kind, at, items FROM rows_cache WHERE hub = ?1 AND person IN (?2, ?3) AND kind >= ?4 AND kind < ?5').bind(owner.hub, '#hub', owner.person, MANIFEST, `${MANIFEST}~`) : env.DB.prepare('SELECT 1 WHERE 0'),
  ]);
  const rows = vault.results as {owner: string; kind: string; value: string}[], open = <T>(who: string, kind: string) => unseal<T>(env, `${owner.hub}/${who}/${kind}`, rows.find(row => row.owner === who && row.kind === kind)?.value);
  const mine = await open<Streamed>(owner.person, STREAMS);
  // (Only the token that is kept now opens it.)
  if (!mine || mine.token !== token) return said(404, {err: 'Not found'});
  // The one in use, then the others in the order listed: each that has a setup there and the form of its password an address carries. A
  // setup is found by the server it is on, so a pick of another listed one (Use this one now) counts at once, before a sync has moved it
  // ('players'); and the setup in use while the hub moves to a server not listed is asked first until it has.
  let also: {url?: string}[] = []; try {also = JSON.parse(owner.also ?? '[]') ?? [];} catch {/* none */}
  const inUse = await open<Setup>('#hub', 'players'), was = inUse ? inUse.at || owner.up || env.UP_ORIGIN : '';
  const listed = [...new Set([owner.up || env.UP_ORIGIN, ...also.map(one => String(one.url ?? '')).filter(Boolean)])];
  const servers = [...(inUse && !listed.includes(was) ? [{...inUse, at: was}] : []), ...await Promise.all(listed.map(async at => ({...(inUse && was === at ? inUse : await open<Setup>('#hub', `${READY}${hostOf(at)}`)), at})))]
    .filter((one): one is Setup & {at: string} => !!one.uuid && !!one.enc);
  if (!servers.length) return said(503, {err: 'The hub’s streams are not set up yet'}, manifest);
  const whose = mine.variant ? owner.person : '#hub', variant = mine.variant ? `/v/${variantOf(owner.person)}` : '';
  const held = (copies.results as {person: string; kind: string; at: number; items: string}[]).filter(row => row.person === whose), copyOf = (at: string) => held.find(row => row.kind === `${MANIFEST}${hostOf(at)}`);
  // A manifest of the first server kept less than a day: answered from here.
  const fresh = copyOf(servers[0].at);
  if (manifest && fresh && now() - fresh.at < MANIFEST_FOR) return kept(fresh.items);
  const headers: Record<string, string> = {};
  for (const name of PASSED) {const value = request.headers.get(name); if (value !== null) headers[name] = value;}
  const {got, from} = await race<Setup & {at: string}, NonNullable<Tried>>(servers, async (server, signal) => {
    const began = Date.now(), tried = await fetch(`${server.at}/stremio/${server.uuid}/${encodeURIComponent(server.enc!)}${variant}${rest}${url.search}`, {headers, signal})
      .then(async answer => ({status: answer.status, type: answer.headers.get('content-type') ?? 'application/json', body: await answer.arrayBuffer()}), () => null);
    if (!answered(tried)) console.error('streams', hostOf(server.at), tried ? `${Math.floor(tried.status / 100)}xx` : 'no answer', Date.now() - began);
    return tried;
  }, answered);
  // Counted after the answer, never slowing it: whether the first server failed the lookup (it erred, or another answered first).
  const counted = tally(env, owner.hub, 'aiostreams', whenOf(request, env), from === 0 ? 'ok' : 'failed', owner.person);
  if (counted) ctx.waitUntil(logged('streams tally', counted));
  if (manifest && from >= 0 && got!.status === 200 && got!.body.byteLength <= MANIFEST_MOST) ctx.waitUntil(logged('manifest kept', env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(owner.hub, whose, `${MANIFEST}${hostOf(servers[from].at)}`, now(), new TextDecoder().decode(got!.body)).run()));
  // Every server failed a manifest: the one kept of the first that has one, however old.
  if (manifest && from < 0) {const copy = servers.map(server => copyOf(server.at)).find(Boolean); if (copy) return kept(copy.items);}
  if (!got) return said(504, {err: 'The stream servers did not answer'}, manifest);
  const subtitles = got.status === 200 && rest.startsWith('/subtitles/') && got.body.byteLength <= SUBTITLES_MOST ? arranged(new TextDecoder().decode(got.body)) : null;
  return new Response(subtitles ?? got.body, {status: got.status, headers: {'content-type': got.type, 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
}
/* The manifests kept for a hub are asked again next time: its setup on the server in use was just saved, and what it offers may differ. */
export const manifestsStale = (env: Env, hub: string) => env.DB.prepare('UPDATE rows_cache SET at = 0 WHERE hub = ? AND kind >= ? AND kind < ?').bind(hub, MANIFEST, `${MANIFEST}~`);
