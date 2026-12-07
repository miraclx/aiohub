/* A person's streams, through the hub (docs/failover.md, Streams). Each person's AIOMetadata setup asks the hub for streams at an address
   of their own, `/api/streams/<token>`, as it asks for their rows at `/api/rows/<token>` (rows.ts), and the hub asks the AIOStreams server
   in use for them, with the hub's setup there and the person's variant, and passes the answer back as it came.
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
   Counted: whether the server failed the lookup, by person and minute, as AIOMetadata's failures are (servers.ts, tally: a keyed mark,
   never a name). Logged: a server's host, the status's class and how long it took, only when it failed.
   Cost: one Worker request and one outside call per lookup; two queries (whose token, and the hub's setup); a manifest younger than a
   day is answered from the hub with no outside call. */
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

/* A setup of the hub's on one Streams server, as the vault holds it. */
interface Setup {uuid: string; password: string; at?: string; enc?: string}
// How long a lookup may take: AIOMetadata gives up at 15 s.
const WITHIN = 14_000;
// The last good manifest, per server (by host), kept a day before it is asked again; by the person when their variant changes it.
export const MANIFEST = 'manifest@', MANIFEST_FOR = 86_400, MANIFEST_MOST = 64_000;
// When it was asked: now, or in the test run as long ago as x-test-ago says (as front.ts reads it).
const whenOf = (request: Request, env: Env) => Date.now() - (TESTING(env) ? Number(request.headers.get('x-test-ago')) * 1000 || 0 : 0);
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
const said = (status: number, body: unknown, manifest = false) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
// Only these go on to AIOStreams: the user agent (streamData depends on it) and the two AIOMetadata names the app by.
const PASSED = ['user-agent', 'x-jellyfin-client', 'x-jellyfin-device'];

/* GET /api/streams/<token><rest>: `rest` as it came, never decoded (ids arrive percent-encoded, a subtitle's extras carry = and & and
   encoded file names). `heard`: told the hub, so the request is counted as that hub's (requests.ts). */
export async function streams(request: Request, env: Env, ctx: ExecutionContext, url: URL, heard?: (hub: string) => void): Promise<Response> {
  const path = url.pathname.slice('/api/streams/'.length), cut = path.indexOf('/'), token = cut < 0 ? path : path.slice(0, cut), rest = cut < 0 ? '' : path.slice(cut);
  if (request.method !== 'GET' || !TOKEN.test(token) || !rest || rest === '/') return said(404, {err: 'Not found'});
  const owner = await env.DB.prepare("SELECT k.hub, k.person, json_extract(h.data, '$.hostUrl') AS up FROM rows_keys k JOIN hubs h ON h.id = k.hub WHERE k.id = ?").bind(await keyOf(token)).first<{hub: string; person: string; up: string | null}>();
  if (!owner) return said(404, {err: 'Not found'});
  heard?.(owner.hub);
  const manifest = rest === '/manifest.json';
  // The hub's setup on the server in use and the person's own record, with the manifests kept (only when one is asked for), in one trip.
  const [vault, kept] = await env.DB.batch([
    env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE hub = ?1 AND ((owner = '#hub' AND kind = 'players') OR (owner = ?2 AND kind = ?3))").bind(owner.hub, owner.person, STREAMS),
    manifest ? env.DB.prepare('SELECT person, kind, at, items FROM rows_cache WHERE hub = ?1 AND person IN (?2, ?3) AND kind >= ?4 AND kind < ?5').bind(owner.hub, '#hub', owner.person, MANIFEST, `${MANIFEST}~`) : env.DB.prepare('SELECT 1 WHERE 0'),
  ]);
  const rows = vault.results as {owner: string; kind: string; value: string}[], open = <T>(who: string, kind: string) => unseal<T>(env, `${owner.hub}/${who}/${kind}`, rows.find(row => row.owner === who && row.kind === kind)?.value);
  const [players, mine] = await Promise.all([open<Setup>('#hub', 'players'), open<Streamed>(owner.person, STREAMS)]);
  // (Only the token that is kept now opens it.)
  if (!mine || mine.token !== token) return said(404, {err: 'Not found'});
  if (!players?.enc) return said(503, {err: 'The hub’s streams are not set up yet'}, manifest);
  const at = players.at || owner.up || env.UP_ORIGIN, host = hostOf(at), whose = mine.variant ? owner.person : '#hub', variant = mine.variant ? `/v/${variantOf(owner.person)}` : '';
  const copies = (kept.results as {person: string; kind: string; at: number; items: string}[]).filter(row => row.person === whose);
  const copy = copies.find(row => row.kind === `${MANIFEST}${host}`);
  // A manifest kept less than a day: answered from here.
  if (manifest && copy && now() - copy.at < MANIFEST_FOR) return new Response(copy.items, {status: 200, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}});
  const began = Date.now(), headers: Record<string, string> = {};
  for (const name of PASSED) {const value = request.headers.get(name); if (value !== null) headers[name] = value;}
  const got = await fetch(`${at}/stremio/${players.uuid}/${encodeURIComponent(players.enc)}${variant}${rest}${url.search}`, {headers, signal: AbortSignal.timeout(WITHIN)})
    .then(async answer => ({status: answer.status, type: answer.headers.get('content-type') ?? 'application/json', body: await answer.arrayBuffer()}), () => null);
  const failed = !got || got.status >= 500 || got.status === 429;
  // Counted after the answer, never slowing it: the server in use failed the lookup, or not (a 4xx of its own is an answer).
  const counted = tally(env, owner.hub, 'aiostreams', whenOf(request, env), failed ? 'failed' : 'ok', owner.person);
  if (counted) ctx.waitUntil(logged('streams tally', counted));
  if (failed) console.error('streams', host, got ? `${Math.floor(got.status / 100)}xx` : 'no answer', Date.now() - began);
  if (manifest && !failed && got.status === 200 && got.body.byteLength <= MANIFEST_MOST) ctx.waitUntil(logged('manifest kept', env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(owner.hub, whose, `${MANIFEST}${host}`, now(), new TextDecoder().decode(got.body)).run()));
  // The server failed a manifest: the one kept, however old.
  if (manifest && failed && copy) return new Response(copy.items, {status: 200, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}});
  if (!got) return said(504, {err: 'The stream server did not answer'}, manifest);
  return new Response(got.body, {status: got.status, headers: {'content-type': got.type, 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
}
/* The manifests kept for a hub are asked again next time: its setup on the server in use was just saved, and what it offers may differ. */
export const manifestsStale = (env: Env, hub: string) => env.DB.prepare('UPDATE rows_cache SET at = 0 WHERE hub = ? AND kind >= ? AND kind < ?').bind(hub, MANIFEST, `${MANIFEST}~`);
