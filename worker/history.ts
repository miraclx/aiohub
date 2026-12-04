/* A copy of each person's history on their own server, kept here (docs/flows.md, 14), for people without MDBList sync on: with it on,
   their MDBList holds what matters. Without it their AIOMetadata setup is the only place their saves, drops, ratings and paused spots
   are, and a setup made again (a move to another server, or one its server lost: native.ts, moveHome) would start with none of them.
   - Read as their own page reads it (AIOMetadata 4.2.3, ownPage.ts and historyTransfer.ts): a session opened with the setup's password,
     then the whole history as one file. Two calls. Put back the same way: a session there, the file sent as a job (202), and its state
     asked until it is done. The import only adds: the newer state of a title wins, a viewing is never added twice, and nothing is sent to
     a tracker (proved on the server itself, 4 Dec: six kinds of mark, all back, a second import adding nothing).
   - Kept: one row a person (server_history), the file compressed and locked with this copy's own key for this hub and person, replaced
     when it changed (`hash`, of the file without the moment it was made), never added to. One too big for a row is kept as none.
   - When: at most once a day a person, and only after something of theirs changed (kept_people.changed: watched, ticked, saved, dropped,
     rated, from an app or by the hub; never a save of their setup) and settled for QUIET. One person a run, in a run nothing else needed.
     A file that holds what the copy holds is not written again: only the copy's date moves on, so it is not asked for again.
   - Used only to make their setup again, when the old one cannot be read; never shown, never sent anywhere else. Goes with the person and
     the hub, and once their MDBList sync is on. */
import type {Env} from './util';
import {dec, enc, hex, hosted, sealBytes, unseal, unsealBytes} from './util';

const HEADERS = {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'};
/* Times in milliseconds. MOST: the most bytes a copy may take, sealed (a row of the database holds 2 MB): a history of 3,000 titles is about
   185 KB (measured, 4 Dec). AGAIN: after a try that got no answer. */
const WAIT = 10_000, DAY = 86_400_000, QUIET = 30 * 60_000, AGAIN = 6 * 3_600_000, MOST = 1_800_000;
/* Who has one: someone without MDBList sync on (`lists` on and their MDBList key kept, as Background work counts them: api.ts, listers). */
export const WITHOUT_LISTS = (p: string) => `NOT (coalesce(json_extract(${p}.data, '$.lists'), 0) = 1 AND EXISTS (SELECT 1 FROM secrets l WHERE l.hub = ${p}.hub AND l.owner = ${p}.id AND l.kind = 'mdblist'))`;
export const wanted = async (env: Env, hub: string, person: string) => !!await env.DB.prepare(`SELECT 1 AS yes FROM people p WHERE p.hub = ? AND p.id = ? AND ${WITHOUT_LISTS('p')}`).bind(hub, person).first();
/* Theirs gone: they were removed, or turned MDBList sync on (api.ts). */
export const forgetHistory = (env: Env, hub: string, person: string) => env.DB.prepare('DELETE FROM server_history WHERE hub = ? AND person = ?').bind(hub, person);
type Setup = {uuid: string; password: string};
// No answer, or too busy for now (429, 503): asked again later. Anything else that is not what was asked: it will not be.
const later = (got: Response | null) => !got || got.status === 429 || got.status >= 500;
/* A session on their own page there: its token, 'off' (refused: pages off there, or the setup unknown) or 'later'. One call. */
async function session(origin: string, setup: Setup, wait = WAIT): Promise<string> {
  const got = await fetch(`${origin}/api/own-page/${setup.uuid}/session`, {method: 'POST', headers: HEADERS, body: JSON.stringify({password: setup.password}), signal: AbortSignal.timeout(wait)}).catch(() => null);
  if (later(got)) {await got?.body?.cancel(); return 'later';}
  return (got!.status === 200 ? ((await got!.json().catch(() => null)) as {token?: string} | null)?.token : await got!.body?.cancel().then(() => '')) || 'off';
}
/* Their whole history as their server exports it: the file, or 'off' or 'later'. Two calls. */
export async function exported(origin: string, setup: Setup, wait = WAIT): Promise<Uint8Array | 'off' | 'later'> {
  const token = await session(origin, setup, wait);
  if (token === 'off' || token === 'later') return token;
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/export`, {headers: {...HEADERS, 'x-own-page': token}, signal: AbortSignal.timeout(WAIT * 3)}).catch(() => null);
  if (later(got) || got!.status !== 200) {const why = later(got) ? 'later' : 'off'; await got?.body?.cancel(); return why;}
  const bytes = new Uint8Array(await got!.arrayBuffer().catch(() => new ArrayBuffer(0)));
  return /^\{"format":"aiometadata-history"/.test(dec.decode(bytes.subarray(0, 40))) ? bytes : 'off';
}
/* Their history sent to a setup, as a job there: the session it was sent with (its state is asked with it), 'refused' or 'later'. Two
   calls. A job already running there (409) is one a pass before sent. */
export async function sent(origin: string, setup: Setup, file: Uint8Array): Promise<{page: string} | 'refused' | 'later'> {
  const page = await session(origin, setup);
  if (page === 'off' || page === 'later') return page === 'off' ? 'refused' : page;
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/import?apply=1`, {method: 'POST', headers: {...HEADERS, 'content-type': 'application/octet-stream', 'x-own-page': page}, body: file, signal: AbortSignal.timeout(WAIT * 3)}).catch(() => null);
  await got?.body?.cancel();
  return later(got) ? 'later' : got!.status === 202 || got!.status === 409 ? {page} : 'refused';
}
/* How a job sent there is going: 'done', 'running', 'later' (no answer), or 'failed' (failed, broken off, or not there). One call. */
export async function sentState(origin: string, setup: Setup, page: string): Promise<'done' | 'running' | 'later' | 'failed'> {
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/import`, {headers: {...HEADERS, 'x-own-page': page}, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  if (later(got)) {await got?.body?.cancel(); return 'later';}
  const status = got!.status === 200 ? ((await got!.json().catch(() => null)) as {job?: {status?: string} | null} | null)?.job?.status : await got!.body?.cancel();
  return status === 'done' || status === 'running' ? status : 'failed';
}

const through = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const where = (hub: string, person: string) => `${hub}/${person}/history`;
/* What a file holds, without the moment it was made (the only part that differs between two exports of the same history: seen, 4 Dec). */
async function hashOf(bytes: Uint8Array) {
  const head = dec.decode(bytes.subarray(0, 200)), made = /"exportedAt":"[^"]*",?/.exec(head);
  const from = made ? enc.encode(head.slice(0, made.index)).length : 0, to = made ? from + enc.encode(made[0]).length : 0, rest = new Uint8Array(bytes.length - (to - from));
  rest.set(bytes.subarray(0, from)); rest.set(bytes.subarray(to), from);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', rest)));
}
/* The write that keeps a file asked for at `asked` as their copy; one that holds what the kept one holds only moves its date on. Only for
   someone still here and without MDBList sync. */
export async function storing(env: Env, hub: string, person: string, file: Uint8Array, asked: number): Promise<D1PreparedStatement> {
  const hash = await hashOf(file), had = await env.DB.prepare('SELECT hash FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<{hash: string}>();
  if (had?.hash === hash) return env.DB.prepare('UPDATE server_history SET at = max(at, ?3), tried = 0 WHERE hub = ?1 AND person = ?2').bind(hub, person, asked);
  const sealed = await sealBytes(env, where(hub, person), await through(file, new CompressionStream('gzip')));
  return env.DB.prepare(`INSERT INTO server_history (hub, person, at, hash, size, body, tried) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 0 WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = ?1 AND p.id = ?2 AND ${WITHOUT_LISTS('p')})
    ON CONFLICT (hub, person) DO UPDATE SET at = excluded.at, hash = excluded.hash, size = excluded.size, body = excluded.body, tried = 0`).bind(hub, person, asked, hash, file.length, sealed.length <= MOST ? sealed : null);
}
/* Their kept copy, as the file it was: null when there is none (or it is another's: it opens only for this hub and person). */
export async function keptFile(env: Env, hub: string, person: string): Promise<Uint8Array | null> {
  const row = await env.DB.prepare('SELECT body FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<{body: ArrayBuffer | number[] | null}>();
  // (D1 hands a BLOB back as a list of numbers.)
  const raw = row?.body instanceof ArrayBuffer ? new Uint8Array(row.body) : Array.isArray(row?.body) ? Uint8Array.from(row.body) : null, opened = raw && await unsealBytes(env, where(hub, person), raw);
  return opened ? await through(opened, new DecompressionStream('gzip')).catch(() => null) : null;
}
/* A step of the five-minute run (index.ts): one person's copy made, if anyone's is due. Answers whether it called anyone. */
export async function copies(env: Env, time = Date.now()): Promise<boolean> {
  const [, due] = await env.DB.batch([
    // Someone who turned MDBList sync on since: theirs goes.
    env.DB.prepare(`DELETE FROM server_history WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = server_history.hub AND p.id = server_history.person AND NOT ${WITHOUT_LISTS('p')})`),
    env.DB.prepare(`SELECT p.hub, p.id AS person, s.value, h.data FROM people p JOIN hubs h ON h.id = p.hub JOIN kept_people m ON m.hub = p.hub AND m.person = p.id JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
      LEFT JOIN server_history c ON c.hub = p.hub AND c.person = p.id
      WHERE ${WITHOUT_LISTS('p')} AND m.changed > coalesce(c.at, 0) AND m.changed <= ?1 - ${QUIET} AND coalesce(c.at, 0) <= ?1 - ${DAY} AND coalesce(c.tried, 0) <= ?1 - ${AGAIN}
      ORDER BY coalesce(c.at, 0), m.changed LIMIT 1`).bind(time),
  ]);
  const row = due.results[0] as {hub: string; person: string; value: string; data: string} | undefined;
  if (!row) return false;
  const setup = await unseal<Setup & {at?: string}>(env, `${row.hub}/${row.person}/aiom`, row.value);
  if (!setup?.uuid) return false;
  const asked = Date.now(), file = await exported(setup.at || hosted(env, JSON.parse(row.data) as {metaUrl?: string}).AIOM_ORIGIN!, setup);
  // No answer, or pages off there: asked again AGAIN later.
  await (file instanceof Uint8Array ? await storing(env, row.hub, row.person, file, asked) : env.DB.prepare(`INSERT INTO server_history (hub, person, tried) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2)
    ON CONFLICT (hub, person) DO UPDATE SET tried = excluded.tried`).bind(row.hub, row.person, asked)).run();
  return true;
}
