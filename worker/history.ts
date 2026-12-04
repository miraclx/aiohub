/* A copy of each person's history on their own server, kept here (docs/flows.md, 14), for people without MDBList sync on: with it on,
   their MDBList holds what matters. Without it their AIOMetadata setup is the only place their saves, drops, ratings and paused spots
   are, and a setup made again (a move to another server, or one its server lost: native.ts, moveHome) would start with none of them.
   - Read as their own page reads it (AIOMetadata 4.2.3, ownPage.ts and historyTransfer.ts): a session opened with the setup's password,
     then the whole history as one file. Two calls. Put back the same way: a session there, the file sent as a job (202), and its state
     asked until it is done. The import only adds: the newer state of a title wins, a viewing is never added twice, and nothing is sent to
     a tracker (proved on the server itself, 4 Dec: six kinds of mark, all back, a second import adding nothing).
   - Kept: one row a person (server_history), the file compressed and locked with this copy's own key for this hub and person, replaced
     when it changed (`hash`, of the file without the moment it was made), never added to. One too big to keep is not kept: the copy from
     before stays, and Background work says so (`big`).
   - When: at most once a day a person, and only after something of theirs changed (kept_people.changed: watched, ticked, saved, dropped,
     rated, from an app or by the hub; never a save of their setup) and settled for QUIET. One person a run, in a run nothing else needed.
     A file that holds what the copy holds is not written again: only the copy's date moves on, so it is not asked for again.
   - Used only to make their setup again, when the old one cannot be read; never shown, never sent anywhere else. Goes with the person and
     the hub, and once their MDBList sync is on.
   - Owed (`owed`): a setup made again that did not take it in (native.ts, moveHome: the import failed, was refused, or was not sent). While
     owed it is never replaced by what their new setup holds, which would lose it: the daily step sends it there again instead, three tries
     an hour apart, then a day's rest, and so on. It is paid once that is done, or once their setup already holds at least as many of each
     kind (titles' states, viewings, ratings, watchlist, drops) as the copy; only then is it copied again as ever. Owed over a day: said on
     their page. */
import type {Env} from './util';
import {dec, enc, hex, hosted, sealBytes, unseal, unsealBytes} from './util';

const HEADERS = {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'};
/* Times in milliseconds. most: the most bytes a copy may take, sealed (HISTORY_KB, else 1,800 KB: a row of the database holds 2 MB): a history
   of 3,000 titles is about 185 KB (measured, 4 Dec). AGAIN: after a try that got no answer. RETRY, TRIES: an owed copy sent again. */
const WAIT = 10_000, DAY = 86_400_000, QUIET = 30 * 60_000, AGAIN = 6 * 3_600_000, RETRY = 3_600_000, TRIES = 3;
const most = (env: Env) => (Number(env.HISTORY_KB) > 0 ? Number(env.HISTORY_KB) : 1800) * 1000;
const KINDS = ['playstate', 'watches', 'ratings', 'watchlist', 'dropped'];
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
/* The write that keeps a file asked for at `asked` as their copy; one that holds what the kept one holds only moves its date on, and so
   does one too big to keep (the copy from before stays, `big` says it). Only for someone still here and without MDBList sync. */
export async function storing(env: Env, hub: string, person: string, file: Uint8Array, asked: number): Promise<D1PreparedStatement> {
  const hash = await hashOf(file), had = await env.DB.prepare('SELECT hash FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<{hash: string}>();
  if (had?.hash === hash) return env.DB.prepare('UPDATE server_history SET at = max(at, ?3), tried = 0 WHERE hub = ?1 AND person = ?2').bind(hub, person, asked);
  const sealed = await sealBytes(env, where(hub, person), await through(file, new CompressionStream('gzip')));
  if (sealed.length > most(env)) return env.DB.prepare(`INSERT INTO server_history (hub, person, at, big) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = ?1 AND p.id = ?2 AND ${WITHOUT_LISTS('p')})
    ON CONFLICT (hub, person) DO UPDATE SET at = excluded.at, big = excluded.big, tried = 0`).bind(hub, person, asked, file.length);
  return env.DB.prepare(`INSERT INTO server_history (hub, person, at, hash, size, body, tried) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 0 WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = ?1 AND p.id = ?2 AND ${WITHOUT_LISTS('p')})
    ON CONFLICT (hub, person) DO UPDATE SET at = excluded.at, hash = excluded.hash, size = excluded.size, body = excluded.body, tried = 0, big = 0`).bind(hub, person, asked, hash, file.length, sealed);
}
/* Their kept copy, as the file it was: null when there is none (or it is another's: it opens only for this hub and person). */
export async function keptFile(env: Env, hub: string, person: string): Promise<Uint8Array | null> {
  const row = await env.DB.prepare('SELECT body FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<{body: ArrayBuffer | number[] | null}>();
  // (D1 hands a BLOB back as a list of numbers.)
  const raw = row?.body instanceof ArrayBuffer ? new Uint8Array(row.body) : Array.isArray(row?.body) ? Uint8Array.from(row.body) : null, opened = raw && await unsealBytes(env, where(hub, person), raw);
  return opened ? await through(opened, new DecompressionStream('gzip')).catch(() => null) : null;
}
/* Whether a file holds at least as many of each kind as another (an owed copy is paid by what their setup already holds). */
function holds(file: Uint8Array, than: Uint8Array) {
  try {const a = JSON.parse(dec.decode(file)) as Record<string, unknown[]>, b = JSON.parse(dec.decode(than)) as Record<string, unknown[]>; return KINDS.every(kind => (a[kind]?.length ?? 0) >= (b[kind]?.length ?? 0));}
  catch {return false;}
}
/* An owed copy, sent to their setup again: paid when it is taken in, or when their setup holds at least as much already (then that is
   their copy). Five calls at most. A try that does not pay it: an hour on, and after TRIES of them a day. */
async function pay(env: Env, hub: string, person: string, origin: string, setup: Setup, row: {tries: number}) {
  const kept = await keptFile(env, hub, person), paid = env.DB.prepare('UPDATE server_history SET owed = 0, tries = 0, retry = 0 WHERE hub = ? AND person = ?').bind(hub, person);
  if (!kept) return await paid.run();
  const asked = Date.now(), now_ = await exported(origin, setup);
  if (now_ instanceof Uint8Array && holds(now_, kept)) return await env.DB.batch([paid, await storing(env, hub, person, now_, asked)]);
  const went = now_ === 'later' ? 'later' : await sent(origin, setup, kept), state = typeof went === 'object' ? await sentState(origin, setup, went.page) : 'failed';
  if (state === 'done') return await paid.run();
  const tries = row.tries + 1;
  await env.DB.prepare('UPDATE server_history SET tries = ?3, retry = ?4 WHERE hub = ?1 AND person = ?2').bind(hub, person, tries % TRIES, asked + (tries >= TRIES ? DAY : RETRY)).run();
}
/* A step of the five-minute run (index.ts): one person's owed copy sent again, or else one person's copy made, if anyone's is due.
   Answers whether it called anyone. */
export async function copies(env: Env, time = Date.now()): Promise<boolean> {
  const theirs = `JOIN hubs h ON h.id = p.hub JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'`;
  const [, owed, due] = await env.DB.batch([
    // Someone who turned MDBList sync on since: theirs goes.
    env.DB.prepare(`DELETE FROM server_history WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = server_history.hub AND p.id = server_history.person AND NOT ${WITHOUT_LISTS('p')})`),
    // (Not while a move of theirs is under way: it is sent with that.)
    env.DB.prepare(`SELECT p.hub, p.id AS person, s.value, h.data, c.tries FROM server_history c JOIN people p ON p.hub = c.hub AND p.id = c.person ${theirs}
      WHERE c.owed > 0 AND c.retry <= ?1 AND c.body IS NOT NULL AND ${WITHOUT_LISTS('p')} AND NOT EXISTS (SELECT 1 FROM secrets n WHERE n.hub = p.hub AND n.owner = p.id AND n.kind = 'aiom-new') ORDER BY c.retry LIMIT 1`).bind(time),
    env.DB.prepare(`SELECT p.hub, p.id AS person, s.value, h.data FROM people p ${theirs} JOIN kept_people m ON m.hub = p.hub AND m.person = p.id
      LEFT JOIN server_history c ON c.hub = p.hub AND c.person = p.id
      WHERE ${WITHOUT_LISTS('p')} AND coalesce(c.owed, 0) = 0 AND m.changed > coalesce(c.at, 0) AND m.changed <= ?1 - ${QUIET} AND coalesce(c.at, 0) <= ?1 - ${DAY} AND coalesce(c.tried, 0) <= ?1 - ${AGAIN}
      ORDER BY coalesce(c.at, 0), m.changed LIMIT 1`).bind(time),
  ]);
  const row = (owed.results[0] ?? due.results[0]) as {hub: string; person: string; value: string; data: string; tries?: number} | undefined;
  if (!row) return false;
  const setup = await unseal<Setup & {at?: string}>(env, `${row.hub}/${row.person}/aiom`, row.value);
  if (!setup?.uuid) return false;
  const origin = setup.at || hosted(env, JSON.parse(row.data) as {metaUrl?: string}).AIOM_ORIGIN!;
  if (row.tries !== undefined) {await pay(env, row.hub, row.person, origin, setup, {tries: row.tries}); return true;}
  const asked = Date.now(), file = await exported(origin, setup);
  // No answer, or pages off there: asked again AGAIN later.
  await (file instanceof Uint8Array ? await storing(env, row.hub, row.person, file, asked) : env.DB.prepare(`INSERT INTO server_history (hub, person, tried) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2)
    ON CONFLICT (hub, person) DO UPDATE SET tried = excluded.tried`).bind(row.hub, row.person, asked)).run();
  return true;
}
/* At the switch of a move or a setup made again (native.ts): the copy is owed to the new setup unless it was taken in there. `done`: their
   history was; `fromKept`: and it was this copy. A copy already owed stays owed unless it was this copy that was taken in (what the old
   setup held may be the thinner history the copy is owed to). */
export const owing = (env: Env, hub: string, person: string, done: boolean, fromKept: boolean) =>
  env.DB.prepare('UPDATE server_history SET owed = CASE WHEN ?3 THEN 0 WHEN owed > 0 THEN owed WHEN ?4 THEN 0 ELSE ?5 END, tries = 0, retry = 0 WHERE hub = ?1 AND person = ?2 AND body IS NOT NULL')
    .bind(hub, person, done && fromKept ? 1 : 0, done ? 1 : 0, Date.now());
