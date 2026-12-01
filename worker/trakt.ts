/* A person's own Trakt account, connected to the hub. They connect it on Trakt's own sign-in page, from this site's page (Trakt
   in pages.tsx): the browser does the sign-in with Trakt itself, since Trakt often turns away the shared addresses Workers call
   from (429, error 1015), and hands the login here to be kept in the vault and renewed.
   Connecting only reads: it fills their Trakt rows (rows.ts) and writes nothing. What they watch here goes to Trakt as it plays
   only while their sync is on (the `sync` row, `matching`: sync.ts), which is theirs alone to turn on. A call Trakt does not
   take then waits in an outbox and is tried again (below).
   STRICTLY OFF: for someone whose sync is off, nothing is sent, kept or tried, whoever asks: no start, pause, stop, tick, un-mark,
   watchlist add or remove, drop or un-drop, or cleared spot. The gate is here, where every call passes (deliver, queue, flush,
   sweep), asked of the database each time and never remembered; front.ts and the passes that end here have their own on top.
   ("Show my Trakt watchlist in your apps", hearts.ts, only ever writes to their own server, never here.)
   Nothing at all while TRAKT_CLIENT_ID is unset. */
import type {Env} from './util';
import {getSecret, now, putSecret, seal, unseal} from './util';

export const LINK = 'trakt-scrobble', PENDING = 'trakt-scrobble-pending';
// Workers Free allows about fifty database queries and fifty outside calls per run, so the cron takes a few at a time.
const DAY = 86400, CLAIM = 60, QUIET = 1800, SWEEP = 4, CLEAR = 5, OOB = 'urn:ietf:wg:oauth:2.0:oob';
// `redirect` is the address the sign-in came back to; Trakt wants the same one when the login is renewed.
// `since`: when it was connected. `on`: when sync was last turned on (not there for someone who turned it on before this was kept:
// then `since` stands for it). A play here from before then never reached Trakt, and goes only if they tick earlier plays.
// `ask`: the person signed in to Trakt themselves and has not yet said whether it is synced (sync.ts): their own page asks.
export interface Link {access: string; refresh: string; expires: number; username: string; slug?: string; redirect?: string; again?: boolean; renewing?: number; since?: number; on?: number; ask?: boolean}
type Ids = {tmdb?: number; imdb?: string};
export type Target = {movie: {ids: Ids}} | {show: {ids: Ids}; episode: {season: number; number: number}};

const api = (env: Env) => env.TRAKT_API ?? 'https://api.trakt.tv';
// Signing in, renewing and revoking are on Trakt's sign-in host.
const auth = (env: Env) => env.TRAKT_AUTH ?? env.TRAKT_API ?? 'https://auth.trakt.tv';
const head = (env: Env, access = '') => ({'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0', 'trakt-api-version': '2', 'trakt-api-key': env.TRAKT_CLIENT_ID ?? '', ...(access ? {authorization: `Bearer ${access}`} : {})});
const post = (env: Env, path: string, body: unknown, access = '', method = 'POST') => fetch(api(env) + path, {method, headers: head(env, access), ...(method === 'DELETE' ? {} : {body: JSON.stringify(body)})}).catch(() => null);
const signin = (env: Env, path: string, body: unknown) => fetch(auth(env) + path, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, body: JSON.stringify(body)}).catch(() => null);
const drop = (env: Env, hub: string, person: string, kind: string) => env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, person, kind);
const sleep = (seconds: number) => new Promise(resolve => setTimeout(resolve, seconds * 1000));
/* How many calls this running copy of the Worker has made to Trakt for a hub in the current five minutes (by the clock: :00,
   :05, ...). Kept in memory only, so it costs nothing and counts one copy's calls, not every copy's. */
const made = new Map<string, {from: number; calls: number}>();
function counted(hub: string) {
  const from = Math.floor(now() / 300) * 300, kept = made.get(hub);
  if (kept?.from === from) return ++kept.calls;
  if (made.size > 500) made.clear();
  made.set(hub, {from, calls: 1}); return 1;
}
/* Trakt said too many requests (429): what tells who refused is noted, and nothing that tells whose call it was. Trakt's own
   limiter names its limit in x-ratelimit and says how long to wait; a refusal made in front of it (Trakt is behind Cloudflare)
   may say neither. Headers that could name anyone are noted only as there or not. */
const where = (path: string) => path.split('?')[0].replace(/^\/shows\/[^/]+/, '/shows/:id').replace(/\/\d+(?=\/|$)/g, '/:n');
function refused(verb: string, path: string, answer: Response, hub: string) {
  const has = (name: string) => answer.headers.has(name) ? 'yes' : 'no';
  console.error('trakt 429', verb, where(path), `retry-after=${answer.headers.get('retry-after') ?? ''}`, `x-ratelimit=${answer.headers.get('x-ratelimit') ?? ''}`, `server=${answer.headers.get('server') ?? ''}`,
    `cf-mitigated=${has('cf-mitigated')}`, `cf-ray=${has('cf-ray')}`, `calls=${made.get(hub)?.calls ?? 0}`);
}
/* Whether Trakt is done with a call: taken, already had (409), or refused for good (it does not know the title). Not done: no
   answer, too many calls (429) or a fault on its side; the outbox tries again. */
export const taken = (status: number | null) => status !== null && status !== 0 && status !== 401 && status !== 429 && status < 500;

/* ---------- connecting ---------- */
/* A login finished on the person's page (see api.ts, 'link'). Anything left from the older code flow goes with it. */
export async function keepLink(env: Env, hub: string, person: string, link: Link) {
  // The same Trakt account as the connection before it (the one being replaced, or the last one disconnected: WAS): it keeps the
  // moment that one was made, so what Trakt was told of under it still counts as told (carry.ts, toldLive). Another account, or
  // one that cannot be told apart, starts now.
  const before = await getSecret<Link>(env, hub, person, LINK) ?? await getSecret<Was>(env, hub, person, WAS), same = sameAccount(before, link) && !!before?.since;
  await env.DB.batch([await putSecret(env, hub, person, LINK, {...link, since: link.since ?? (same ? before!.since : now())}), drop(env, hub, person, PENDING), drop(env, hub, person, WAS),
    env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, EARLIER)]);
}
/* Whether two connections are the same Trakt account: by slug (Trakt's own stable name for it) where the sign-in gave one both
   times, else by username (a connection made before slugs were kept has only that). */
interface Was {slug?: string; username?: string; since?: number}
const WAS = 'trakt-was';
export const EARLIER = 'earlier';
const sameAccount = (a: Was | null | undefined, b: Was | null | undefined) => a?.slug && b?.slug ? a.slug.toLowerCase() === b.slug.toLowerCase() : !!a?.username && !!b?.username && a.username.toLowerCase() === b.username.toLowerCase();
/* The person answered whether their Trakt is synced (sync.ts): their page stops asking. `turned`: it went from off to on just
   now, which is noted (`on`), so what was watched here before this moment stays off Trakt unless they tick earlier plays.
   Written only over exactly what was read, so a renewal at the same moment is never undone: it is read and tried once more. */
export async function answered(env: Env, hub: string, person: string, turned: boolean) {
  for (let tries = 0; tries < 2; tries++) {
    const text = (await env.DB.prepare('SELECT value FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, person, LINK).first<{value: string}>())?.value;
    const link = await unseal<Link>(env, `${hub}/${person}/${LINK}`, text);
    if (!link || (!link.ask && !turned) || await swap(env, hub, person, text!, {...link, ask: false, ...(turned ? {on: now()} : {})})) return;
  }
}
/* Whether their sync is on: asked of the database each time, never remembered. */
export const syncOn = async (env: Env, hub: string, person: string) => !!(await env.DB.prepare('SELECT matching FROM sync WHERE hub = ? AND person = ?').bind(hub, person).first<{matching: number}>())?.matching;
/* Sync turned off: nothing more of their watching goes. What was still waiting to be sent is dropped, not left: left, it would go
   out days late if sync came back on, unasked, and meanwhile it would read as "waiting for Trakt" and hold their Favorites step
   up (hearts.ts looks at nobody with a call waiting). A play Trakt was mid-way through hearing of, or whose call was dropped
   here, counts as never sent (as on a disconnect), so it is among the earlier plays they can tick if they turn sync on again.
   So is a removal still waiting, for a title they marked unwatched in an app ('unwatch' and 'untick': front.ts, unmarked): Trakt
   keeps those plays. A watchlist change, a drop and a cleared spot still waiting go the same way: everything of theirs is
   dropped. Rows here only: nothing on Trakt changes. */
const WATCHING = "('start', 'pause', 'stop', 'mark', 'unwatch', 'untick', 'heart', 'unheart', 'drop', 'undrop', 'clear')";
export const stopSending = (env: Env, hub: string, person: string) => [
  env.DB.prepare(`UPDATE plays SET scrobbled = CASE WHEN scrobbled = 'held-watched' THEN 'watched' ELSE NULL END WHERE hub = ?1 AND person = ?2 AND (scrobbled IN ('playing', 'paused', 'held', 'held-watched')
    OR item IN (SELECT item FROM trakt_outbox WHERE hub = ?1 AND person = ?2 AND kind IN ${WATCHING}))`).bind(hub, person),
  env.DB.prepare(`DELETE FROM trakt_outbox WHERE hub = ? AND person = ? AND kind IN ${WATCHING}`).bind(hub, person)];
export async function disconnect(env: Env, hub: string, person: string) {
  const link = await getSecret<Link>(env, hub, person, LINK);
  if (link?.access) await signin(env, '/oauth/revoke', {token: link.access, client_id: env.TRAKT_CLIENT_ID});
  // Which account it was and since when is kept (nothing else of it), for when the same account is connected again (keepLink).
  const was = link && (link.slug || link.username) && link.since ? [await putSecret(env, hub, person, WAS, {slug: link.slug, username: link.username, since: link.since} satisfies Was)] : [];
  await env.DB.batch([drop(env, hub, person, LINK), drop(env, hub, person, PENDING), ...was, ...forgetTrakt(env, hub, person), env.DB.prepare("UPDATE plays SET scrobbled = NULL WHERE hub = ? AND person = ? AND scrobbled IN ('playing', 'paused', 'held')").bind(hub, person)]);
}
/* What waits for or came from a person's Trakt, and whether it is synced: gone with the connection, the person, or the hub.
   What was sent where (`sent`) stays while the person does, so connecting again sends nothing twice. Favorites from the
   watchlist go off and its ledger goes too (`favs`, `hearts`: hearts.ts), and so does the ledger of drops passed on (`drops`:
   front.ts, dropped): only rows here, never a heart on their server or anything on Trakt. The lists they shared with the hub
   (`shared_lists`: shared.ts) are shared no more, so they leave everyone's Home. */
export const forgetTrakt = (env: Env, hub: string, person: string) => ['trakt_outbox', 'rows_cache', 'drift', 'sync', 'favs', 'hearts', 'drops', 'shared_lists'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ? AND person = ?`).bind(hub, person));
/* What the page shows: connected as whom, or that Trakt wants connecting again. `since`: since when what is watched here goes to
   Trakt by itself (when sync was last turned on, else when it was connected), which is what tells one set of earlier plays
   from another (api.ts). */
export async function links(env: Env, hub: string, rows: {owner: string; value: string}[]) {
  const out: Record<string, {username: string; again: boolean; ask: boolean; since: number}> = {};
  for (const row of rows) {const link = await unseal<Link>(env, `${hub}/${row.owner}/${LINK}`, row.value); if (link) out[row.owner] = {username: link.username, again: !!link.again, ask: !!link.ask, since: link.on ?? link.since ?? 0};}
  return out;
}

/* ---------- calling as a person ---------- */
/* Writes the connection only if it is still exactly what was read, so two copies of the Worker never both renew it. */
async function swap(env: Env, hub: string, person: string, from: string, link: Link) {
  const text = await seal(env, `${hub}/${person}/${LINK}`, link);
  return (await env.DB.prepare('UPDATE secrets SET value = ? WHERE hub = ? AND owner = ? AND kind = ? AND value = ?').bind(text, hub, person, LINK, from).run()).meta.changes ? text : null;
}
/* An access token that works, renewed first when under a day is left (or when Trakt just refused `failed`). Trakt's refresh
   tokens work once, so whoever renews marks the stored pair first; anyone else meanwhile uses the current token if it still works.
   null: not connected, or Trakt wants it connected again. '': none usable right now (renewing did not get through); try later. */
async function access(env: Env, hub: string, person: string, failed = ''): Promise<string | null> {
  const text = (await env.DB.prepare('SELECT value FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, person, LINK).first<{value: string}>())?.value;
  const link = await unseal<Link>(env, `${hub}/${person}/${LINK}`, text);
  if (!link || link.again) return null;
  if (failed && link.access !== failed) return link.access;
  const usable = !failed && link.expires > now() + 60 ? link.access : '';
  if (!failed && link.expires > now() + DAY) return link.access;
  if (link.renewing && now() - link.renewing < CLAIM) return usable;
  const mine = await swap(env, hub, person, text!, {...link, renewing: now()});
  if (!mine) return usable;
  const answer = await signin(env, '/oauth/token', {refresh_token: link.refresh, client_id: env.TRAKT_CLIENT_ID, redirect_uri: link.redirect || OOB, grant_type: 'refresh_token'});
  const got = answer?.ok ? await answer.json().catch(() => null) as {access_token?: string; refresh_token?: string; expires_in?: number; created_at?: number} | null : null;
  if (got?.access_token && got.refresh_token) {
    await swap(env, hub, person, mine, {access: got.access_token, refresh: got.refresh_token, expires: Number(got.created_at ?? now()) + Number(got.expires_in ?? 7 * DAY), username: link.username, redirect: link.redirect, since: link.since, on: link.on, ask: link.ask});
    return got.access_token;
  }
  // Trakt no longer takes this connection (taken back on Trakt, or long unused): it has to be made again. Anything else is a blip.
  const error = answer?.status === 400 ? (await answer.json().catch(() => null) as {error?: string} | null)?.error ?? '' : '';
  const over = answer?.status === 401 || error === 'invalid_grant';
  if (!answer?.ok) console.error('trakt renew', answer?.status ?? 0, error);
  await swap(env, hub, person, mine, over ? {access: '', refresh: '', expires: 0, username: link.username, again: true} : {...link, renewing: undefined});
  return over ? null : usable;
}
/* One call as this person: Trakt's answer, and how long it asked to wait. status null when nothing was sent (not connected, or
   Trakt wants it connected again); 0 when Trakt did not answer or the login could not be renewed just now. */
async function attempt(env: Env, hub: string, person: string, path: string, body: unknown, method = 'POST'): Promise<{status: number | null; after: number}> {
  let token = await access(env, hub, person);
  if (!token) return {status: token === null ? null : 0, after: 0};
  counted(hub); let answer = await post(env, path, body, token, method);
  if (answer?.status === 401) {token = await access(env, hub, person, token); if (!token) return {status: token === null ? null : 0, after: 0}; counted(hub); answer = await post(env, path, body, token, method);}
  if (answer?.status === 429) refused(method, path, answer, hub);
  // Only the path and Trakt's answer are noted, never who or what.
  if (!taken(answer?.status ?? 0)) console.error('trakt send', path, answer?.status ?? 0, answer?.headers.get('retry-after') ?? '');
  const after = Math.min(3600, Number(answer?.headers.get('retry-after')) || 0);
  // Told to wait, and for how long: nothing more of theirs is sent before then (sendWait, below).
  if (answer?.status === 429 && after > 0) {
    open.delete(`${hub}/${person}`);
    await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at").bind(hub, person, HELD, now() + after).run();
  }
  return {status: answer?.status ?? 0, after};
}
/* Until when Trakt asked the hub to wait before sending anything more of this person's (a 429 with Retry-After on a write, kept by
   hub and person), or 0 when it did not. Trakt limits writes apart from reads, so this is kept apart from the reads' wait
   (traktWait, below). While it holds, a new call goes straight to the outbox and nothing there is tried: before this, each new
   start or pause from a player was sent at once and turned away again. "Not waiting" is remembered for a few seconds, so a run
   of calls asks the database once. */
const HELD = 'trakt-wait-send', open = new Map<string, number>();
async function sendWait(env: Env, hub: string, person: string): Promise<number> {
  const who = `${hub}/${person}`, time = now();
  if (time - (open.get(who) ?? 0) < CLEAR) return 0;
  const row = await env.DB.prepare('SELECT at FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, HELD).first<{at: number}>();
  if (row && row.at > time) return row.at;
  if (open.size > 500) open.clear();
  open.set(who, time);
  return 0;
}
export const send = async (env: Env, hub: string, person: string, path: string, body: unknown) => (await attempt(env, hub, person, path, body)).status;
/* Until when Trakt asked the hub to wait before reading anything more of this person's (its 429 and Retry-After, kept by hub and
   person), or 0 when it did not. Every read honours it, so one refusal is not followed by more from the cron, a row or an open page. */
const WAITING = 'trakt-wait', clear = new Map<string, number>();
export async function traktWait(env: Env, hub: string, person: string): Promise<number> {
  // "Not waiting" is remembered for a few seconds, so a run of reads (a person's lists, one after another) asks the database once:
  // a Worker may make only so many queries a run.
  const who = `${hub}/${person}`, time = now();
  if (time - (clear.get(who) ?? 0) < CLEAR) return 0;
  const row = await env.DB.prepare('SELECT at FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, WAITING).first<{at: number}>();
  if (row && row.at > time) return row.at;
  if (clear.size > 500) clear.clear();
  clear.set(who, time);
  return 0;
}
/* One read as this person, renewed and retried like `send`. null when not connected, Trakt wants connecting again, or it did not answer.
   `paging`, when given, is told how many pages Trakt says the list has. With `most` in it, an answer longer than that many
   bytes (by what Trakt says its length is, else by its text) is not parsed: null, with `over` set. A Worker on the Free plan
   has about ten milliseconds of processor time a run, and parsing megabytes would end the run. */
/* `paging`, when given, hears how many pages Trakt has, and the answer's status (`status`: 0 for no answer), so a reader can tell a
   list that is not there (404) from one Trakt did not give just now. */
export async function read<T>(env: Env, hub: string, person: string, path: string, paging?: {pages: number; most?: number; over?: boolean; status?: number}): Promise<T | null> {
  // The same read of the same person's asked for again while it is under way (a Home opening asks for several rows at once, and
  // each finds the same kept page stale) is one call to Trakt: the others wait for its answer. Within one running copy of the
  // Worker; another copy asking at the same moment still makes its own.
  const key = `${hub}/${person}/${paging?.most ?? 0}/${path}`, under = reading.get(key);
  // (A request waiting on a read another request began gives it a few seconds, then reads for itself: Workers tie a call to
  // the request that made it, and one given up on by its asker may never answer the others.)
  const mine = () => {const made = readOnce<T>(env, hub, person, path, paging?.most).finally(() => {if (reading.get(key) === made) reading.delete(key);}); return made;};
  const share = () => {const made = mine(); reading.set(key, made); return made;};
  const got = (under ? await Promise.race([under.catch(() => null), new Promise<null>(done => setTimeout(() => done(null), SHARED))]) ?? await mine() : await share()) as Read<T>;
  if (paging) {paging.pages = got.pages; paging.status = got.status; if (got.over) paging.over = true;}
  return got.value;
}
interface Read<T> {value: T | null; pages: number; over: boolean; status: number}
const reading = new Map<string, Promise<Read<unknown>>>(), SHARED = 4000;
async function readOnce<T>(env: Env, hub: string, person: string, path: string, most?: number): Promise<Read<T>> {
  const paging = {pages: 0, most, over: false, status: 0}, value = await reads<T>(env, hub, person, path, paging);
  return {value, pages: paging.pages, over: paging.over, status: paging.status};
}
async function reads<T>(env: Env, hub: string, person: string, path: string, paging: {pages: number; most?: number; over?: boolean; status: number}): Promise<T | null> {
  if (await traktWait(env, hub, person)) return null;
  let token = await access(env, hub, person);
  if (!token) return null;
  const get = (access: string) => {counted(hub); return fetch(api(env) + path, {headers: head(env, access)}).catch(() => null);};
  let answer = await get(token);
  if (answer?.status === 401) {token = await access(env, hub, person, token); if (!token) return null; answer = await get(token);}
  paging.status = answer?.status ?? 0;
  if (!answer?.ok) console.error('trakt read', path.split('?')[0].replace(/^\/shows\/[^/]+/, '/shows/:id'), answer?.status ?? 0, answer?.headers.get('x-ratelimit') ?? '', answer?.headers.get('retry-after') ?? '');
  // Told to wait: nothing of theirs is read again before then, whoever asks.
  if (answer?.status === 429) {clear.delete(`${hub}/${person}`); refused('GET', path, answer, hub);}
  if (answer?.status === 429) await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at")
    .bind(hub, person, WAITING, now() + Math.min(3600, Math.max(30, Number(answer.headers.get('retry-after')) || 120))).run();
  if (answer?.ok) paging.pages = Number(answer.headers.get('x-pagination-page-count')) || 0;
  if (paging.most && answer?.ok) {
    if (Number(answer.headers.get('content-length')) > paging.most) {paging.over = true; await answer.body?.cancel().catch(() => null); return null;}
    const text = await answer.text().catch(() => '');
    if (text.length > paging.most) {paging.over = true; return null;}
    try {return JSON.parse(text) as T;} catch {return null;}
  }
  return answer?.ok ? await answer.json().catch(() => null) as T | null : null;
}
export const history = (target: Target, at: string) => 'movie' in target ? {movies: [{ids: target.movie.ids, watched_at: at}]}
  : {shows: [{ids: target.show.ids, seasons: [{number: target.episode.season, episodes: [{number: target.episode.number, watched_at: at}]}]}]};
export const progressOf = (position: number, duration: number) => Math.min(100, Math.round(position / duration * 10000) / 100);

/* ---------- the outbox ---------- */
/* A call Trakt did not take is kept and tried again: twice within the next seconds, then by the cron every five minutes, for up
   to a week. When Trakt said how long to wait (429 with Retry-After), nothing of that person's is sent before then (sendWait). Per title, any newer call ends a start or pause still waiting (a newer one replaces it, a stop or tick makes it
   pointless); stops and ticks are kept until Trakt has them. A start or pause that has waited over a minute is sent as the title is
   by then, if it is still being watched, and let go if it is not (flush): a start is never sent after its stop. When the wait
   Trakt asked for is short it is sat out within the request (soon); a longer one ends at a cron run, which sends starts, pauses
   and stops before anything else. Trakt takes one write a second per person, so a person's calls go one at
   a time, in order. */
// 'heart' and 'unheart': a watchlist add or remove for a heart made or taken away in an app (front.ts, hearted), kept and tried
// like a tick. Their `item` is the title's ledger key, never a play's id, so nothing here mistakes one for a start or pause.
// 'drop' and 'undrop': a show dropped or un-dropped in an app (front.ts, dropped), its `item` a key of its own likewise.
// 'clear': something cleared from Continue Watching in an app (front.ts, cleared). Trakt has to be read to find its paused spot,
// so its `body` is what finds it (Clear, below): delivering it is that read and the removal of the spot found (unpause).
// 'unwatch': a title's plays taken off their Trakt history, for a title they marked unwatched in an app (front.ts, unmarked, the
// only place one is made). It tells of their watching, so it goes only for someone whose sync is on, like a tick. Its `item` is a
// key of its own too. A whole show or season of more than UNWATCH_EACH episodes is several of them, kept together (queue).
// 'untick': the one play a tick made here added, taken off their Trakt history when that tick is taken back in an app (front.ts,
// unmarked, the only place one is made, with the path it goes to). Trakt has to be read to find that play, so its `body` is not
// what is sent but what finds it (Undo, below): delivering it is that read and then the removal of the one play found (undo).
// Kept, tried again and let go like any other call here, and held by the same switch as a tick.
export interface Call {kind: 'start' | 'pause' | 'stop' | 'mark' | 'unwatch' | 'untick' | 'heart' | 'unheart' | 'drop' | 'undrop' | 'clear'; path: string; body: Record<string, unknown>}
/* What a 'clear' keeps: the film or episode whose paused spot is to go. */
export interface Clear {find: Target}
/* What an 'untick' keeps: the film or episode (`find`), when the hub sent its tick (`tick`), and what their list of what was
   synced calls it (`note`: a key of its own, the title and which episode). `play`: the history id of the play, once found. */
export interface Undo {find: Target; tick: number; note: {key: string; title: string; detail: string}; play?: number}
interface Waiting {id: number; hub: string; person: string; item: string; kind: Call['kind']; path: string; body: string; made: number; tries: number; next: number; doubt: number; synced: number | null}
// UNDOS: how many 'untick' and 'clear' calls one run tries. Each is a read and a write with their own queries, about twice any other call.
// NEAR: the longest wait Trakt asks for that is sat out within the request (soon). FRESH: a start or pause that has waited longer
// is sent as the title is by then (flush). HEARD: how lately a title must have been heard from to still count as being watched.
const STALE = 300, WEEK = 7 * DAY, SOON = [2, 5], LATER = 240, BATCH = 8, UNDOS = 3, NEAR = 20, FRESH = 60, HEARD = 900;
const wait = (tries: number, after: number) => Math.max(SOON[tries] ?? LATER, after);
/* A finished watch that had to wait is added to history at the time it ended: a late stop would be stamped when it got through.
   Only when every refusal was a 429 (it never reached Trakt). After a fault that may have got through, it goes again as a stop,
   which Trakt does not count twice. */
function late(call: {kind: string; path: string; body: Record<string, unknown>; made: number; doubt: number}): [string, unknown] {
  if (call.kind !== 'stop' || call.doubt || Number(call.body.progress) < 80 || now() - call.made < 120) return [call.path, call.body];
  const {progress: _, ...target} = call.body;
  return ['/sync/history', history(target as unknown as Target, new Date(call.made * 1000).toISOString())];
}
/* Sends one call as this person, or keeps it to send later. 'off' when they are not connected, or when the call tells of
   watching and their sync is off (asked here, in the one question below, so no caller can get past it); 'kept' when it waits.
   `made` is when it happened, if that was a while ago. */
export async function deliver(env: Env, hub: string, person: string, item: string, call: Call, made = now()): Promise<'sent' | 'kept' | 'off'> {
  const keep = (tries: number, next: number, doubt: number) => env.DB.prepare('INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(hub, person, item, call.kind, call.path, JSON.stringify(call.body), made, tries, next, doubt);
  const ended = env.DB.prepare("DELETE FROM trakt_outbox WHERE hub = ? AND person = ? AND item = ? AND kind IN ('start', 'pause')").bind(hub, person, item);
  // Whether anything of theirs is waiting already, and whether Trakt asked the hub to wait before sending more: one question.
  const line = await env.DB.prepare('SELECT (SELECT 1 FROM trakt_outbox WHERE hub = ?1 AND person = ?2 LIMIT 1) AS queued, (SELECT at FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind = ?3 AND at > ?4) AS until, (SELECT matching FROM sync WHERE hub = ?1 AND person = ?2) AS synced')
    .bind(hub, person, HELD, now()).first<{queued: number | null; until: number | null; synced: number | null}>();
  if (!line?.synced) return 'off';
  // Trakt asked for a wait: kept without being tried, due when the wait is over, in the order they came.
  if (line?.until) {await env.DB.batch([ended, keep(0, line.until, 0)]); return 'kept';}
  // Something already waiting for them: this one goes behind it, and the line is tried now.
  if (line?.queued) {
    await env.DB.batch([ended, keep(0, 0, 0)]);
    return await flush(env, {hub, person}) ? 'kept' : 'sent';
  }
  // (An 'untick' found its play and could not remove it: the play's id is kept with it, so the next try does not look again.)
  const got = await once(env, hub, person, call.kind, call.path, call.body);
  if (got.status === null) return 'off';
  if (taken(got.status)) return 'sent';
  await keep(1, now() + wait(0, got.after), got.status === 429 ? 0 : 1).run();
  return 'kept';
}
/* Several calls of one kind kept at once, to go out over the runs that follow: a whole show marked unwatched is one removal for
   every UNWATCH_EACH of its episodes (front.ts, unmarked), too many to send while the app waits. One question (their sync,
   as deliver asks it, so nothing is kept for someone whose sync is off: 'off'), one write for all of them, then the first
   QUEUE_NOW are tried at once; the rest go with the cron, a few each run (flush), in order, each tried again and let go like
   any other call here. `items`: a key of its own for each. */
const QUEUE_NOW = 2;
export async function queue(env: Env, hub: string, person: string, kind: Call['kind'], path: string, calls: {item: string; body: Record<string, unknown>}[]): Promise<'kept' | 'sent' | 'off'> {
  if (!(await env.DB.prepare('SELECT matching FROM sync WHERE hub = ? AND person = ?').bind(hub, person).first<{matching: number}>())?.matching) return 'off';
  await env.DB.prepare(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt)
    SELECT ?1, ?2, json_extract(e.value, '$.item'), ?3, ?4, json_extract(e.value, '$.body'), ?5, 0, 0, 0 FROM json_each(?6) e`).bind(hub, person, kind, path, now(), JSON.stringify(calls.map(call => ({item: call.item, body: JSON.stringify(call.body)})))).run();
  return await flush(env, {hub, person}, QUEUE_NOW) ? 'kept' : 'sent';
}
/* One try of a call: sent as it is, or for an 'untick' found and then removed (undo), or for a 'clear' found and then removed
   (unpause). */
const once = (env: Env, hub: string, person: string, kind: Call['kind'], path: string, body: Record<string, unknown>) =>
  kind === 'untick' ? undo(env, hub, person, path, body as unknown as Undo) : kind === 'clear' ? unpause(env, hub, person, path, body as unknown as Clear) : attempt(env, hub, person, path, body);
/* One try of a 'clear', for someone whose sync is on (asked by whoever calls: deliver, flush): their paused spots of that kind are
   read (GET /sync/playback/movies or /episodes), and each one for this film or episode is removed by its id (DELETE
   /sync/playback/{id}, `path` and the id). None there: done, nothing removed. Trakt did not answer the read: not done, tried again
   like any call. A spot already gone (404) counts as removed. Once done, the hub's own copy of their spots (carry.ts, traktPoints)
   is read afresh next time, so nothing puts the spot back. */
async function unpause(env: Env, hub: string, person: string, path: string, body: Clear): Promise<{status: number | null; after: number}> {
  const film = 'movie' in body.find, ids = film ? (body.find as {movie: {ids: Ids}}).movie.ids : (body.find as {show: {ids: Ids}}).show.ids;
  const got = await read<Played[]>(env, hub, person, `/sync/playback/${film ? 'movies' : 'episodes'}`);
  if (!Array.isArray(got)) return await access(env, hub, person) === null ? {status: null, after: 0} : {status: 0, after: Math.max(0, await traktWait(env, hub, person) - now())};
  const same = (theirs?: {tmdb?: number | null; imdb?: string | null}) => (!!ids.tmdb && theirs?.tmdb === ids.tmdb) || (!!ids.imdb && theirs?.imdb === ids.imdb);
  const spots = got.filter(spot => Number.isSafeInteger(spot.id) && (film ? spot.type === 'movie' && same(spot.movie?.ids) : 'episode' in body.find && spot.type === 'episode' && same(spot.show?.ids) && spot.episode?.season === body.find.episode.season && spot.episode?.number === body.find.episode.number));
  let last: {status: number | null; after: number} = {status: 204, after: 0};
  for (const spot of spots) {
    last = await attempt(env, hub, person, `${path}/${spot.id}`, null, 'DELETE');
    if (last.status === 404) last = {status: 204, after: 0};
    if (!taken(last.status)) return last;
  }
  await env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = 'playback'").bind(hub, person).run();
  return last;
}
/* The play a tick made here added to their Trakt history, as its history id: the one of this film or episode watched within
   TICK_NEAR seconds of when the hub sent the tick (the nearest, of that kind of history a minute and a half either side; GET
   /sync/history/movies or /episodes with start_at and end_at, as Trakt's API reference gives it).
   0 when Trakt has none; null when Trakt did not answer. */
const TICK_NEAR = 30;
type Played = {id?: number; watched_at?: string; type?: string; movie?: {ids?: {tmdb?: number | null; imdb?: string | null}}; show?: {ids?: {tmdb?: number | null; imdb?: string | null}}; episode?: {season?: number; number?: number}};
async function ticked(env: Env, hub: string, person: string, target: Target, sent: number): Promise<number | null> {
  const day = (at: number) => encodeURIComponent(new Date(at * 1000).toISOString()), film = 'movie' in target, ids = film ? target.movie.ids : target.show.ids;
  const got = await read<Played[]>(env, hub, person, `/sync/history/${film ? 'movies' : 'episodes'}?start_at=${day(sent - 90)}&end_at=${day(sent + 90)}&limit=100`);
  if (!Array.isArray(got)) return null;
  const same = (theirs?: {tmdb?: number | null; imdb?: string | null}) => (!!ids.tmdb && theirs?.tmdb === ids.tmdb) || (!!ids.imdb && theirs?.imdb === ids.imdb), off = (play: Played) => Math.abs(Date.parse(play.watched_at ?? '') / 1000 - sent);
  const plays = got.filter(play => Number.isSafeInteger(play.id) && off(play) <= TICK_NEAR && (film ? play.type === 'movie' && same(play.movie?.ids) : play.type === 'episode' && same(play.show?.ids) && play.episode?.season === target.episode.season && play.episode?.number === target.episode.number));
  return plays.sort((a, b) => off(a) - off(b))[0]?.id ?? 0;
}
/* A line in their list of what was synced (the `sent` ledger, as carry.ts remembers one) for a tick taken back: r: its play was
   removed from Trakt, rn: Trakt had no such play so nothing was removed, rw: Trakt never answered, so nothing was removed. */
const said = (env: Env, hub: string, person: string, how: 'r' | 'rn' | 'rw', note: Undo['note']) => env.DB.prepare("INSERT INTO sent (hub, person, place, play, at, title, detail, item) VALUES (?, ?, 'trakt', ?, ?, ?, ?, NULL) ON CONFLICT DO NOTHING")
  .bind(hub, person, `${how}:${note.key}`.slice(0, 200), now(), String(note.title).slice(0, 200), String(note.detail).slice(0, 120));
/* One try of an 'untick', for someone whose sync is on (asked by whoever calls: deliver, flush). The play is looked for on Trakt
   and its history id alone is sent to `path`, so a play Trakt had from before stays.
   - Trakt did not answer the read: not done, so the outbox tries again like any call it did not take (after Trakt's own wait,
     when it asked for one). Nothing is said meanwhile; only when the outbox lets the call go a week later (flush) does their
     page say Trakt did not answer.
   - Trakt answered and has no such play: final. Nothing is removed, rather than every play of the title, and their page says so.
   - Found: its id is kept with the call (`play`), so a later try sends the same removal without looking again, and one that
     got through unheard is never read afterwards as "no such play". Once Trakt takes it their page says removed, and
     Recently Watched (Trakt's history, kept a few minutes) is due to be read again: marked due, never deleted, since what is
     kept of their history is what For you leaves watched titles out by (foryou.ts, served).
   Not connected any more, or Trakt wants connecting again: nothing is sent and the call is dropped, like any other. */
async function undo(env: Env, hub: string, person: string, path: string, body: Undo): Promise<{status: number | null; after: number}> {
  if (!body.play) {
    const play = await ticked(env, hub, person, body.find, body.tick);
    if (play === null) return await access(env, hub, person) === null ? {status: null, after: 0} : {status: 0, after: Math.max(0, await traktWait(env, hub, person) - now())};
    if (!play) {await said(env, hub, person, 'rn', body.note).run(); return {status: 404, after: 0};}
    body.play = play;
  }
  const got = await attempt(env, hub, person, path, {ids: [body.play]});
  if (taken(got.status)) await env.DB.batch([said(env, hub, person, 'r', body.note),
    env.DB.prepare("UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND (kind = 'history' OR kind LIKE 'history.%') AND items != '[]'").bind(hub, person)]);
  return got;
}
/* Twice more soon after a call was kept, within the request it came with (the app has its answer already). */
export async function soon(env: Env, hub: string, person: string) {
  // Trakt said how long to wait (sendWait). A request lives about thirty seconds past its answer (Workers end waitUntil work
  // then), so only a short wait can be sat out here: one try a second after it ends. A longer one is the cron's (sweep), which
  // sends what is still being watched first.
  const until = await sendWait(env, hub, person);
  if (until) {if (until - now() <= NEAR) {await sleep(Math.max(0, until - now()) + 1); await flush(env, {hub, person});} return;}
  for (const seconds of SOON) {await sleep(seconds + 1); if (!await flush(env, {hub, person})) return;}
}
/* Tries what is waiting and due, oldest first: one person's, or everyone's (the cron). Whether anything is left waiting.
   `most`: how many calls this try may send. */
export async function flush(env: Env, only?: {hub: string; person: string}, most = BATCH) {
  // A call waits while one before it for the same person is not due yet, or is being sent: their calls stay in order.
  // Not behind a tick being taken back, though, when it is a start, pause or stop: that one reads Trakt first, so it can wait
  // as long as Trakt holds reads off (undo), and what is being watched now is told apart from it.
  const LIVE = "('start', 'pause', 'stop')";
  const first = `next <= ?1 AND NOT EXISTS (SELECT 1 FROM trakt_outbox o WHERE o.hub = t.hub AND o.person = t.person AND o.id < t.id AND o.next > ?1 AND NOT (o.kind IN ('untick', 'clear') AND t.kind IN ${LIVE}))`;
  const synced = '(SELECT matching FROM sync y WHERE y.hub = t.hub AND y.person = t.person) AS synced';
  // What is being watched now goes first, whoever's it is: it is what shows on Trakt this minute. The rest in the order it came.
  const due = only ? env.DB.prepare(`SELECT t.*, ${synced} FROM trakt_outbox t WHERE hub = ?2 AND person = ?3 AND ${first} ORDER BY kind IN ${LIVE} DESC, id LIMIT ?4`).bind(now(), only.hub, only.person, most)
    : env.DB.prepare(`SELECT t.*, ${synced} FROM trakt_outbox t WHERE ${first} ORDER BY kind IN ${LIVE} DESC, id LIMIT ?2`).bind(now(), most);
  const stuck = new Set<string>(), last = new Map<string, number>();
  let undos = 0;
  for (const row of (await due.all<Waiting>()).results) {
    const who = `${row.hub}/${row.person}`;
    // Their sync is off: the call is dropped untried (see stopSending), whenever it was kept.
    if (!row.synced) {await env.DB.prepare('DELETE FROM trakt_outbox WHERE id = ?').bind(row.id).run(); continue;}
    if (stuck.has(who)) continue;
    // Trakt asked for a wait before more of theirs is sent: their line stays as it is until then (asked once per person a run).
    const until = await sendWait(env, row.hub, row.person);
    if (until) {stuck.add(who); await env.DB.prepare('UPDATE trakt_outbox SET next = ? WHERE id = ? AND next = ?').bind(until, row.id, row.next).run(); continue;}
    // Only so many ticks taken back and spots cleared a run (UNDOS): the rest of theirs wait for the next, in order.
    if ((row.kind === 'untick' || row.kind === 'clear') && ++undos > UNDOS) {stuck.add(who); continue;}
    // Claimed first, so the cron and a request at the same moment never both send it.
    if (!(await env.DB.prepare('UPDATE trakt_outbox SET next = ? WHERE id = ? AND next = ?').bind(now() + CLAIM, row.id, row.next).run()).meta.changes) {stuck.add(who); continue;}
    const done = env.DB.prepare('DELETE FROM trakt_outbox WHERE id = ?').bind(row.id), age = now() - row.made;
    // Let go. A tick taken back that Trakt never answered for says so on their page, this once: nothing was removed.
    if (age > WEEK) {
      console.error('trakt outbox let go', row.kind, row.tries);
      await env.DB.batch([...(row.kind === 'untick' ? [said(env, row.hub, row.person, 'rw', (JSON.parse(row.body) as Undo).note)] : []), done]); continue;
    }
    // A start that has waited a while says where the title was then. It is sent as the title is now, if it is still being
    // watched (told as playing or paused, and heard from lately): playing or paused, and how far in. One whose title has
    // stopped since, or gone quiet, is let go: its stop is a call of its own, and a start is never sent after it. A start whose
    // title cannot be looked up is let go after five minutes, as it always was.
    // A pause is never let go for that: it may be the one that ends a sitting too short to count (briefEnd), or a paused spot
    // copied across (carry.ts, places.ts), and a stop that followed it has already taken its place (deliver). It is sent as it
    // was kept, with how far in brought up to date only while the title is still paused.
    let sent = JSON.parse(row.body) as Record<string, unknown>, to = row.path;
    if ((row.kind === 'start' || row.kind === 'pause') && age > FRESH) {
      const play = await env.DB.prepare('SELECT scrobbled, position, duration, over, updated FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(row.hub, row.person, row.item).first<{scrobbled: string | null; position: number; duration: number; over: number; updated: number}>();
      const told = play?.scrobbled === 'playing' || play?.scrobbled === 'paused', going = !!play && told && now() - play.updated <= HEARD && play.duration > 0;
      if (row.kind === 'start' && !going && (play || age > STALE)) {await done.run(); continue;}
      if (going && typeof sent.progress === 'number' && (row.kind === 'start' || play!.scrobbled === 'paused')) {const progress = progressOf(play!.position, play!.duration), stays = play!.scrobbled === 'paused'; to = stays ? '/scrobble/pause' : '/scrobble/start'; sent = {...sent, progress: stays && play!.over ? Math.min(79.99, progress) : progress};}
    }
    const gap = 1.1 - (Date.now() - (last.get(who) ?? 0)) / 1000;
    if (gap > 0) await sleep(gap);
    const [path, body] = late({...row, path: to, body: sent}), got = await once(env, row.hub, row.person, row.kind, path, body as Record<string, unknown>);
    last.set(who, Date.now());
    if (got.status === null || taken(got.status)) {await done.run(); continue;}
    stuck.add(who);
    // (`body` again: an 'untick' that found its play keeps the play's id.)
    await env.DB.prepare('UPDATE trakt_outbox SET tries = tries + 1, next = ?, doubt = max(doubt, ?), body = ? WHERE id = ?').bind(now() + wait(row.tries, got.after), got.status === 429 ? 0 : 1, row.kind === 'untick' ? JSON.stringify(body) : row.body, row.id).run();
  }
  const left = only ? env.DB.prepare('SELECT 1 FROM trakt_outbox WHERE hub = ? AND person = ? LIMIT 1').bind(only.hub, only.person) : env.DB.prepare('SELECT 1 FROM trakt_outbox LIMIT 1');
  return !!await left.first();
}

/* A sitting with too little played to count: under two minutes (under half, for anything shorter than four), as when an episode
   is opened, run to the end and left on realising it was seen. It is no watch on Trakt (its start goes as it begins, so Trakt
   shows it as being watched, and it ends with a pause: briefEnd, below; never a stop, a tick from the app, or a stop from the
   sweep below) and is not on Activity once over. Real finishes are not lost: one resumed from 80% or more was counted when it stopped there,
   and getting to 80% from below takes over two minutes of anything longer than ten. An app that says only start and stop leaves
   no parts played (front.ts), so for it the time between the two is what was played. A tick with nothing played (parts
   "marked", from the library) is not a sitting of this kind. */
export function brief(sitting: {parts?: string | null; started: number; updated: number}, duration: number) {
  const held = (sitting.parts ?? '').split(' ').filter(part => part && part !== 'marked');
  if (!held.length) return false;
  const spans = held.map(part => part.split('-').map(Number)).filter(([a, b]) => b > a), least = duration > 0 ? Math.min(120, duration / 2) : 120;
  return (spans.length ? spans.reduce((sum, [a, b]) => sum + b - a, 0) : sitting.updated - sitting.started) < least;
}
/* The cron's last step: a start, pause or stop held back by a wait Trakt asked for that ends within the next few minutes
   (OUT) is sent a second after it ends, in this run, not five minutes on in the next. A scheduled run may live fifteen minutes
   (a request only thirty seconds past its answer: soon, above), and waiting uses no processor time. One wait a run, the
   soonest to end; left alone if anything else has seen to the call meanwhile. */
const OUT = 240;
export async function waitOut(env: Env) {
  if (!env.TRAKT_CLIENT_ID) return;
  const row = await env.DB.prepare("SELECT id, hub, person, next FROM trakt_outbox WHERE kind IN ('start', 'pause', 'stop') AND next > ?1 AND next <= ?1 + ?2 ORDER BY next LIMIT 1").bind(now(), OUT).first<{id: number; hub: string; person: string; next: number}>();
  if (!row) return;
  await sleep(row.next - now() + 1);
  if (await env.DB.prepare('SELECT 1 FROM trakt_outbox WHERE id = ? AND next = ?').bind(row.id, row.next).first()) await flush(env, {hub: row.hub, person: row.person});
}
/* How far in Trakt is told a title is when a sitting of it ends with too little played to count (brief): the sitting's start was
   sent as it began, so Trakt shows it as being watched and has let go of any spot it kept. It ends with a pause, never a stop
   (a stop from 80% is a watch on Trakt), which takes "watching now" away and counts as nothing. The pause says where the title
   was on this hub before the sitting began, when the hub knows (the latest earlier sitting that counted, left partway), so an
   earlier spot is put back rather than replaced by a peek. Else 1%, the lowest Trakt's stop takes (its pause is documented with
   no bounds, so the same floor is kept): never where the sitting itself got to, since one this short only gets far by jumping,
   and a spot near the end would be offered to carry on from on a title that was only looked at. */
export async function briefEnd(env: Env, hub: string, person: string, item: string, started: number, position: number, duration: number): Promise<number> {
  const earlier = (await env.DB.prepare('SELECT parts, started, updated, position FROM sittings WHERE hub = ? AND person = ? AND item = ? AND undone = 0 AND started < ? ORDER BY started DESC LIMIT 5').bind(hub, person, item, started)
    .all<{parts: string | null; started: number; updated: number; position: number}>()).results.find(sat => !brief(sat, duration));
  const was = earlier ? progressOf(earlier.position, duration) : 0;
  return was >= 1 && was < 80 ? was : 1;
}
/* Players that went quiet without saying stop (closed, crashed, out of battery). After half an hour Trakt is told it stopped where
   it was last seen: from 80% that counts as watched, and below that Trakt keeps the spot (not for a sitting with too little
   played, see brief). A few at a time; the next run takes
   the rest. Then whatever is waiting in the outbox.
   Only for someone whose sync is on. For anyone else nothing is said, a play left as "told" from when it was on counts as never
   sent, and any call of their watching still in the outbox (kept before sync went off, or before sync was what sending went
   by) is dropped in one statement, due or not. */
export async function sweep(env: Env) {
  if (!env.TRAKT_CLIENT_ID) return;
  await env.DB.prepare(`DELETE FROM trakt_outbox WHERE kind IN ${WATCHING} AND NOT EXISTS (SELECT 1 FROM sync y WHERE y.hub = trakt_outbox.hub AND y.person = trakt_outbox.person AND y.matching = 1)`).run();
  const rows = (await env.DB.prepare("SELECT hub, person, item, position, duration, ids, updated, scrobbled_was, (SELECT matching FROM sync y WHERE y.hub = plays.hub AND y.person = plays.person) AS synced FROM plays WHERE scrobbled IN ('playing', 'paused') AND updated < ? ORDER BY updated LIMIT ?").bind(now() - QUIET, SWEEP)
    .all<{hub: string; person: string; item: string; position: number; duration: number; ids: string | null; updated: number; scrobbled_was: number | null; synced: number | null}>()).results;
  let before = '';
  for (const row of rows) {
    // (Trakt takes one write a second from a person.)
    if (row.synced && before === `${row.hub}/${row.person}`) await sleep(1.1);
    before = `${row.hub}/${row.person}`;
    if (!row.synced) {await env.DB.prepare('UPDATE plays SET scrobbled = NULL WHERE hub = ? AND person = ? AND item = ?').bind(row.hub, row.person, row.item).run(); continue;}
    const target = row.ids ? JSON.parse(row.ids) as Target : null, progress = row.duration ? progressOf(row.position, row.duration) : 0;
    // Dated by when it was last seen, which a finished watch is added to history at if it has to wait (see `late`).
    // The latest sitting with it: one with too little played is let go without a word to Trakt (see brief).
    const sat = await env.DB.prepare('SELECT parts, started, updated FROM sittings WHERE hub = ? AND person = ? AND item = ? AND undone = 0 ORDER BY updated DESC LIMIT 1').bind(row.hub, row.person, row.item).first<{parts: string | null; started: number; updated: number}>();
    // One with too little played ends as any such sitting does (briefEnd): no stop, a pause that takes "watching now" away.
    const short = !!sat && brief(sat, row.duration);
    if (target && short && row.duration) await deliver(env, row.hub, row.person, row.item, {kind: 'pause', path: '/scrobble/pause', body: {...target, progress: await briefEnd(env, row.hub, row.person, row.item, sat!.started, row.position, row.duration)}}, row.updated);
    else if (target && progress >= 1) await deliver(env, row.hub, row.person, row.item, {kind: 'stop', path: '/scrobble/stop', body: {...target, progress}}, row.updated);
    if (short && row.scrobbled_was) await env.DB.prepare("UPDATE plays SET scrobbled = 'watched', scrobbled_at = ? WHERE hub = ? AND person = ? AND item = ?").bind(row.scrobbled_was, row.hub, row.person, row.item).run();
    else await env.DB.prepare("UPDATE plays SET scrobbled = 'stopped', scrobbled_at = ? WHERE hub = ? AND person = ? AND item = ?").bind(now(), row.hub, row.person, row.item).run();
  }
  await flush(env);
}
