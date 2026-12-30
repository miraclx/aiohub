/* A person's own Trakt account, connected to the hub. They connect it on Trakt's own sign-in page, from this site's page (Trakt
   in pages.tsx): the browser does the sign-in with Trakt itself, since Trakt often turns away the shared addresses Workers call
   from (429, error 1015), and hands the login here to be kept in the vault and renewed.
   Connecting only reads: it fills their Trakt rows (rows.ts) and writes nothing. What they watch here goes to Trakt as it plays
   only while their sync is on (the `sync` row, `matching`: sync.ts), which is theirs alone to turn on. A call Trakt does not
   take then waits in an outbox and is tried again (below).
   STRICTLY OFF: for someone whose sync is off, nothing is sent, kept or tried, whoever asks: no start, pause, stop, tick, un-mark,
   watchlist add or remove, drop or un-drop, cleared spot, or title taken off their see-now list. The gate is here, where every call passes (deliver, queue, flush,
   sweep), asked of the database each time and never remembered; front.ts and the passes that end here have their own on top.
   ("Sync my watchlist too", hearts.ts, only ever writes to their own server, never here.)
   Nothing at all while TRAKT_CLIENT_ID is unset. */
import {FINISHED_PCT, PAUSED_MOST} from '../src/data';
import type {Env} from './util';
import {WAITED, borrowed, dayOf, getSecret, now, putSecret, seal, stayed, unseal} from './util';
import {voided} from './kept';
import {follow, marks} from './graph';
import type {Where} from './graph';
import {SEEN} from './seen';
import {endedOver} from './finished';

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
const REFUSING = new Set([403, 420, 423, 426]);
/* Whom Trakt refuses, from its answers (learned:D-ST-2). A 403 is Trakt refusing the hub's own app (its keys), the same for every call:
   noted for the whole copy (APP_REFUSED in `runs`: `since` the first of a run of them, `at` the last), and forgotten at a good answer
   (each running copy asks the database that at once after a 403 of its own, else at most every CLEARED ms, so a good answer costs
   nothing most of the time). Not one made in
   front of Trakt, which says so (cf-mitigated). 420 (a list or the watchlist full) and 423 (the account locked) are Trakt refusing that
   person's own account: noted by person (rows_cache, ACCOUNT_REFUSED: the status, and when) for their own notification (members.ts).
   What each is said as, and when: src/data.ts (hubNeedsOf, appRefused); worker/members.ts. */
export const APP_REFUSED = 'trakt-403', ACCOUNT_REFUSED = 'trakt-refused';
const CLEARED = 600_000;
let cleared = 0, forbidden = false;
async function heard(env: Env, answer: Response | null, hub = '', person = '') {
  if (!answer || answer === HELD) return;
  if (answer.status === 403 && !answer.headers.has('cf-mitigated')) {forbidden = true; await env.DB.prepare('INSERT INTO runs (job, at, since) VALUES (?1, ?2, ?2) ON CONFLICT (job) DO UPDATE SET at = excluded.at, since = coalesce(runs.since, excluded.since)').bind(APP_REFUSED, now()).run();}
  else if ((answer.status === 420 || answer.status === 423) && person) await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, person, ACCOUNT_REFUSED, now(), JSON.stringify({status: answer.status})).run();
  // (Calls held for the hub's app, 403, go now: Trakt takes its calls again.)
  else if (answer.ok && (forbidden || Date.now() - cleared > CLEARED)) {cleared = Date.now(); forbidden = false; await env.DB.batch([env.DB.prepare('DELETE FROM runs WHERE job = ?').bind(APP_REFUSED), env.DB.prepare('UPDATE trakt_outbox SET next = 0 WHERE held = 403 AND next > ?').bind(now() + CLAIM)]);}
}
const where = (path: string) => path.split('?')[0].replace(/^\/shows\/[^/]+/, '/shows/:id').replace(/\/\d+(?=\/|$)/g, '/:n');
function refused(verb: string, path: string, answer: Response, hub: string) {
  const has = (name: string) => answer.headers.has(name) ? 'yes' : 'no';
  console.error('trakt 429', verb, where(path), `retry-after=${answer.headers.get('retry-after') ?? ''}`, `x-ratelimit=${answer.headers.get('x-ratelimit') ?? ''}`, `server=${answer.headers.get('server') ?? ''}`,
    `cf-mitigated=${has('cf-mitigated')}`, `cf-ray=${has('cf-ray')}`, `calls=${made.get(hub)?.calls ?? 0}`);
}
/* ---------- Trakt's wait, for the whole site ---------- */
/* Trakt asked the hub to wait (a 429). Trakt's own answer (trakt/trakt-api#1107, 4 Dec 2026): these come from a limit per
   address in front of its API, and a Worker calls from addresses it shares with everyone else's, so its calls count with
   theirs; there is no list to be let through. So a wait counts for every call this copy of the site makes to Trakt: every hub,
   every person, reads and writes. Until it ends nothing goes to Trakt (but a disconnect's revoke: disconnect), and nothing is tried again before then (a call
   made during the wait can make it longer): a write due meanwhile waits in the outbox (below) with its own time, a read gives
   what was kept, and the cron's Trakt steps let the turn pass.
   How long: what Trakt's Retry-After says (seconds, or a date; LONGEST at most), and a second. Without one, BASE (five minutes),
   doubled for each refusal that comes within REPEAT of the last wait's end, up to MOST. A refusal heard during a wait is one of
   the calls already on their way when it began: it lengthens nothing it does not say to.
   Kept in the database (`runs`, PAUSE: one row for the whole copy, naming nobody: until when, since when, how many in a row), so
   every running copy of the Worker sees it. In memory: "no wait" is remembered CLEAR seconds, so a run of calls asks the
   database once; and a wait this copy just heard of counts here at once, while its write is on its way (or if it failed). */
export const PAUSE = 'trakt-pause';
const BASE = 300, MOST = 3600, REPEAT = 3600, LONGEST = DAY;
let clearAt = 0, pending = 0;
/* (The tests' change of the wait behind this copy's back, in the database: what it remembers of it is read again. tests/entry.ts.) */
export const forgetPause = () => {clearAt = 0; pending = 0;};
/* Until when Trakt asked the hub to wait (unix seconds), or 0 when it did not. */
export async function traktPause(env: Env): Promise<number> {
  const time = now();
  if (pending > time) return pending;
  if (time - clearAt < CLEAR) return 0;
  const row = await env.DB.prepare('SELECT at FROM runs WHERE job = ?').bind(PAUSE).first<{at: number}>().catch(() => null);
  if (row && row.at > time) return row.at;
  clearAt = time;
  return 0;
}
/* The seconds a 429 asks for: Retry-After as seconds or as a date; 0 when it says neither. */
const retryOf = (answer: Response) => {
  const said = (answer.headers.get('retry-after') ?? '').trim(), seconds = /^\d+$/.test(said) ? Number(said) : (Date.parse(said) - Date.now()) / 1000;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(LONGEST, Math.ceil(seconds)) : 0;
};
/* What a call comes to when the wait began between its first look at it and its sending (a renewal turned away, or a write
   waiting its turn): nothing sent. Told apart from Trakt's own 429 by being this very answer. */
const HELD = new Response(null, {status: 429});
/* A 429 from Trakt, whoever's call it was: the wait starts (or goes on), for everyone. Until when. */
async function hold(env: Env, answer: Response): Promise<number> {
  const time = now(), after = retryOf(answer), mine = time + (after || BASE) + 1;
  clearAt = 0; pending = Math.max(pending, mine);
  // (`n`: how many in a row this one makes: the same while the last wait holds, one more within REPEAT of its end, else 1.)
  const n = 'CASE WHEN runs.at > ?2 THEN runs.count WHEN runs.at > ?2 - ?4 THEN runs.count + 1 ELSE 1 END';
  // With it, the day's waited seconds (util.ts, WAITED): less the end of the wait before (or now, when none holds), plus its end after,
  // in the same batch, so only what this refusal added is counted, never a wait twice when refusals overlap.
  const waited = `${WAITED}${dayOf(time)}`;
  const got = await env.DB.batch([env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, -max(?2, coalesce((SELECT at FROM runs WHERE job = ?3), 0))) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + excluded.count').bind(waited, time, PAUSE),
    env.DB.prepare(`INSERT INTO runs (job, at, count, since) VALUES (?1, ?2 + 1 + coalesce(nullif(?3, 0), ?6), 1, ?2) ON CONFLICT (job) DO UPDATE SET
    at = max(runs.at, ?2 + 1 + coalesce(nullif(?3, 0), min(?5, ?6 << min(4, ${n} - 1)))), since = CASE WHEN runs.at > ?2 THEN runs.since ELSE ?2 END, count = ${n} RETURNING at`)
    .bind(PAUSE, time, after, REPEAT, MOST, BASE),
    env.DB.prepare('UPDATE runs SET count = count + (SELECT at FROM runs WHERE job = ?2) WHERE job = ?1').bind(waited, PAUSE)]).catch(() => null);
  const row = (got?.[1]?.results?.[0] ?? null) as {at: number} | null;
  if (!row) return pending;
  if (pending <= row.at) pending = 0;
  return Math.max(row.at, pending);
}
/* A public page of Trakt's read with the site's app alone (a list someone adds by its link: api.ts), under the same wait as every
   other call. Status 429 without a call while the hub waits. */
export async function lookup(env: Env, path: string): Promise<{status: number; body: unknown}> {
  if (await traktPause(env)) return {status: 429, body: null};
  const answer = await fetch(api(env) + path, {headers: head(env)}).catch(() => null);
  await heard(env, answer);
  if (answer?.status === 429) {refused('GET', path, answer, ''); await hold(env, answer);}
  return {status: answer?.status ?? 0, body: answer?.ok ? await answer.json().catch(() => null) : null};
}

/* ---------- how often Trakt is asked ---------- */
/* Whether someone is about, as SQL over a hub, a person and the time (unix seconds) of the run: in the last LIVELY seconds they
   watched here, an app of theirs was used (devices.seen, noted at most every ten minutes), something of theirs changed
   (kept_people.changed: a play, tick, save or drop from an app, or one the hub made for them), or the last look at their Trakt found
   a watch, a paused spot or a drop there that recent (sync.stamps: Trakt's own times, as sync.ts keeps them). The cron's looks at
   Trakt (sync.ts, match; hearts.ts) come as often as ever for someone about, and less often for anyone else: most of a day nobody
   is watching anything, and each look is a call to Trakt that counts against the limit every call of the site shares. */
export const LIVELY = 1800;
const latest = (stamps: string) => ['w', 'p', 'h'].map(key => `coalesce(json_extract(${stamps}, '$.${key}'), 0)`).join(', ');
export const lively = (hub: string, person: string, time: string) => `(EXISTS (SELECT 1 FROM plays lw WHERE lw.hub = ${hub} AND lw.person = ${person} AND lw.updated > ${time} - ${LIVELY})
  OR EXISTS (SELECT 1 FROM devices ld WHERE ld.hub = ${hub} AND ld.person = ${person} AND ld.seen > ${time} - ${LIVELY})
  OR EXISTS (SELECT 1 FROM kept_people lk WHERE lk.hub = ${hub} AND lk.person = ${person} AND lk.changed > (${time} - ${LIVELY}) * 1000)
  OR EXISTS (SELECT 1 FROM sync ly WHERE ly.hub = ${hub} AND ly.person = ${person} AND max(${latest('ly.stamps')}) > ${time} - ${LIVELY}))`;

/* Whether Trakt is done with a call: taken, already had (409), or refused for good (it does not know the title). Not done: no
   answer, too many calls (429) or a fault on its side; the outbox tries again. Nor one refused for something someone can put
   right (HOLDS): kept until Trakt takes it. */
export const taken = (status: number | null) => status !== null && status !== 0 && status !== 401 && status !== 429 && status < 500 && !HOLDS.has(status);
/* Refusals the outbox holds on to (learned:D-ST-2, amended 12 Dec: what was played here reaches Trakt, late if need be, never
   dropped): 403 the hub's own Trakt app (its keys), 423 their account locked, 420 a list or their watchlist full. Each is put right
   by someone (the hub's keys, Trakt's support, fewer items or Trakt VIP), so the call is kept (`held`, its status) and never let go
   after a week; tried as any other for its first day, then once a day, and at once when Trakt takes the hub's calls again (403:
   heard) or a removal from that list lands (420: room). A call held for a full list stands aside: the rest of their line goes on
   past it, as nothing else is refused for it. One held for the hub's app or a locked account holds their line in its order, as
   everything of theirs is refused alike. 426 (VIP only) is not here: nothing the hub sends needs VIP, so it is let go. */
const HOLDS = new Set([403, 420, 423]);

/* ---------- connecting ---------- */
/* A login finished on the person's page (see api.ts, 'link'). Anything left from the older code flow goes with it. */
export async function keepLink(env: Env, hub: string, person: string, link: Link) {
  // The same Trakt account as the connection before it (the one being replaced, or the last one disconnected: WAS): it keeps the
  // moment that one was made, so what Trakt was told of under it still counts as told (carry.ts, toldLive). Another account, or
  // one that cannot be told apart, starts now.
  const before = await getSecret<Link>(env, hub, person, LINK) ?? await getSecret<Was>(env, hub, person, WAS), same = sameAccount(before, link) && !!before?.since;
  await env.DB.batch([await putSecret(env, hub, person, LINK, {...link, since: link.since ?? (same ? before!.since : now())}), drop(env, hub, person, PENDING), drop(env, hub, person, WAS),
    // What was kept of an account before this one (it may be another) is read anew: the offer (level.ts), and all they watched (seen.ts).
    env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (?, ?)').bind(hub, person, EARLIER, SEEN)]);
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
const WATCHING = "('start', 'pause', 'stop', 'mark', 'unwatch', 'untick', 'heart', 'unheart', 'drop', 'undrop', 'clear', 'unlist')";
export const stopSending = (env: Env, hub: string, person: string) => [
  env.DB.prepare(`UPDATE plays SET scrobbled = CASE WHEN scrobbled = 'held-watched' THEN 'watched' ELSE NULL END WHERE hub = ?1 AND person = ?2 AND (scrobbled IN ('playing', 'paused', 'held', 'held-watched')
    OR item IN (SELECT item FROM trakt_outbox WHERE hub = ?1 AND person = ?2 AND kind IN ${WATCHING}))`).bind(hub, person),
  env.DB.prepare(`DELETE FROM trakt_outbox WHERE hub = ? AND person = ? AND kind IN ${WATCHING}`).bind(hub, person)];
export async function disconnect(env: Env, hub: string, person: string) {
  const link = await getSecret<Link>(env, hub, person, LINK);
  // (The one call made while the hub waits for Trakt: their own say-so, and a login left un-revoked would still work on Trakt.)
  const revoked = link?.access ? await signin(env, '/oauth/revoke', {token: link.access, client_id: env.TRAKT_CLIENT_ID}) : null;
  if (revoked?.status === 429) await hold(env, revoked);
  // Which account it was and since when is kept (nothing else of it), for when the same account is connected again (keepLink).
  const was = link && (link.slug || link.username) && link.since ? [await putSecret(env, hub, person, WAS, {slug: link.slug, username: link.username, since: link.since} satisfies Was)] : [];
  await env.DB.batch([drop(env, hub, person, LINK), drop(env, hub, person, PENDING), ...was, ...forgetTrakt(env, hub, person, true), env.DB.prepare("UPDATE plays SET scrobbled = NULL WHERE hub = ? AND person = ? AND scrobbled IN ('playing', 'paused', 'held')").bind(hub, person)]);
}
/* What waits for or came from a person's Trakt, and whether it is synced: gone with the connection, the person, or the hub.
   What was sent where (`sent`) stays while the person does, so connecting again sends nothing twice. Favorites from the
   watchlist go off and its ledger goes too (`favs`, `hearts`: hearts.ts), and so does the ledger of drops passed on (`drops`:
   front.ts, dropped): only rows here, never a heart on their server or anything on Trakt. The lists they shared with the hub
   (`shared_lists`: shared.ts) are shared no more, so they leave everyone's Home. */
// `only`: Trakt alone went. What is kept for their rows goes but for what never came from it: ratings, MDBList's pages, versions' sizes,
// where their versions come from (streams.ts, HEARD).
const NOT_TRAKTS = "(kind = 'certs' OR kind LIKE 'mdb\\_%' ESCAPE '\\' OR kind LIKE 'size:%' OR kind LIKE 'first:%' OR kind = 'heard')";
// (Every kept copy in the hub goes with it: the lists they shared stood on other people's Homes: kept.ts.)
// Their year in review keeps nothing of Trakt's: what was read of it goes, and the year is worked out again from the hub's own record (year.ts).
export const forgetTrakt = (env: Env, hub: string, person: string, only = false) => ['trakt_outbox', 'rows_cache', 'drift', 'sync', 'favs', 'hearts', 'drops', 'shared_lists'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ? AND person = ?${only && table === 'rows_cache' ? ` AND NOT ${NOT_TRAKTS}` : ''}`).bind(hub, person))
  .concat(env.DB.prepare("UPDATE years SET trakt = '', reading = 0, at = 0, frozen = 0, rest = 0 WHERE hub = ? AND person = ?").bind(hub, person), voided(env, hub));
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
    await swap(env, hub, person, mine, {...link, access: got.access_token, refresh: got.refresh_token, expires: Number(got.created_at ?? now()) + Number(got.expires_in ?? 7 * DAY), renewing: undefined});
    return got.access_token;
  }
  // Trakt no longer takes this connection (taken back on Trakt, or long unused): it has to be made again. Which account it was and
  // since when stay, for when the same one is connected again (keepLink). Anything else is a blip.
  const error = answer?.status === 400 ? (await answer.json().catch(() => null) as {error?: string} | null)?.error ?? '' : '';
  const over = answer?.status === 401 || error === 'invalid_grant';
  if (!answer?.ok) console.error('trakt renew', answer?.status ?? 0, error);
  // (Renewing is on Trakt's sign-in host, behind the same limit: a 429 there is a wait like any other.)
  if (answer?.status === 429) await hold(env, answer);
  await swap(env, hub, person, mine, over ? {access: '', refresh: '', expires: 0, username: link.username, slug: link.slug, since: link.since, on: link.on, again: true} : {...link, renewing: undefined});
  return over ? null : usable;
}
/* Trakt takes one write a second from a person (its AUTHED_API_POST_LIMIT: POST, PUT and DELETE, by the person's login), and
   turns away (429) any write sooner. So each write of a person's takes the next free moment PACE after their last one, and waits
   for it: two calls of theirs made at once, by one request or by two, go a second apart. Kept in memory, by hub and person, so it
   paces what this running copy of the Worker sends (a run, or a burst of an app's requests), not every copy's. */
const PACE = 1.1, turns = new Map<string, number>();
async function turn(who: string) {
  const time = Date.now() / 1000, at = Math.max(time, (turns.get(who) ?? 0) + PACE);
  if (turns.size > 500 && !turns.has(who)) for (const [key, last] of turns) if (last < time - PACE) turns.delete(key);
  turns.set(who, at);
  if (at > time) await sleep(at - time);
}
/* How long a caller may sit out a short wait Trakt asks for (one that ends within SHORT seconds), in seconds, and how many calls
   doing so has cost (each is one more try of the same call): a request's background work lives about thirty seconds past its
   answer, and a cron run may make only so many calls. */
interface Patience {left: number; calls: number}
// RUN_WAIT: how long a cron run's sending (sweep) may sit out such waits, all told: a run lives far longer than a request, and
// waiting uses no processor time, but the steps after it wait too.
// LIVES: how long into a request's background work soon may still sit one out.
const SHORT = 10, RUN_WAIT = 30, LIVES = 25;
/* One call as this person: Trakt's answer, and how long it asked to wait. status null when nothing was sent (not connected, or
   Trakt wants it connected again); 0 when Trakt did not answer or the login could not be renewed just now; 429, with nothing
   sent, while the hub waits (traktPause). `after`: the seconds left of the wait, whenever the answer is a 429. `reply`: Trakt's
   answer itself, for a caller that reads what it says (flush, of a call that carried several).
   With `patience`, a wait that ends within SHORT seconds, within what is left of it, is sat out here (the whole of it: the wait is
   everyone's, kept as any other) and the call is tried once more, so it lands within seconds and nothing is kept or shown of it;
   a wait made longer meanwhile, or refused again, it is left as any refusal is. */
async function attempt(env: Env, hub: string, person: string, path: string, body: unknown, method = 'POST', patience?: Patience): Promise<{status: number | null; after: number; reply?: Response | null}> {
  const paused = async () => Math.max(0, await traktPause(env) - now());
  if (await traktPause(env)) return {status: 429, after: await paused()};
  let token = await access(env, hub, person);
  if (!token) return {status: token === null ? null : 0, after: 0};
  // (The next write of theirs counts its second from this one's answer, by when Trakt has surely had it: counted from when it was
  // sent, a write slow to arrive, as on a new connection, left the next one less than a second behind it there.)
  // (The wait is asked again just before sending: it may have begun while the login was renewed or the write waited its turn.)
  const who = `${hub}/${person}`, write = async () => {await turn(who); if (await traktPause(env)) return HELD; counted(hub); const got = await post(env, path, body, token ?? '', method); turns.set(who, Math.max(turns.get(who) ?? 0, Date.now() / 1000)); return got;};
  let answer = await write();
  if (answer?.status === 401) {token = await access(env, hub, person, token); if (!token) return {status: token === null ? null : 0, after: 0}; answer = await write();}
  if (answer === HELD) return {status: 429, after: await paused()};
  if (answer?.status === 429) {
    refused(method, path, answer, hub);
    const until = await hold(env, answer), left = until - Date.now() / 1000;
    if (patience && left <= Math.min(SHORT, patience.left)) {
      patience.left -= Math.max(0, left); patience.calls++;
      await sleep(Math.max(0, left) + 0.5);
      // (Another refusal meanwhile, here or in another running copy, made the wait longer: not tried.)
      if (!await traktPause(env)) {answer = await write(); if (answer !== HELD && answer?.status === 429) {refused(method, path, answer, hub); await hold(env, answer);}}
    }
  }
  // Only the path and Trakt's answer are noted, never who or what.
  if (answer !== HELD && !taken(answer?.status ?? 0)) console.error('trakt send', path, answer?.status ?? 0, answer?.headers.get('retry-after') ?? '');
  // Refused for the account or the hub's app (403, 420, 423, 426: src/data.ts, TRAKT_REFUSED): held but for 426 (HOLDS). Each
  // noted, by its path with no ids and the status alone, to see how often (learned:D-ST-2).
  if (answer && answer !== HELD && REFUSING.has(answer.status)) console.error('trakt refused', method, where(path), answer.status);
  await heard(env, answer ?? null, hub, person);
  return {status: answer?.status ?? 0, after: answer?.status === 429 ? await paused() : 0, reply: answer};
}
export const send = async (env: Env, hub: string, person: string, path: string, body: unknown) => (await attempt(env, hub, person, path, body)).status;
/* The same, with what Trakt answered when it took it (seenow.ts: a list made on their page, whose id is in the answer). Never kept
   to try again: they are waiting on the page. */
export async function sendFor<T>(env: Env, hub: string, person: string, path: string, body: unknown): Promise<{status: number | null; body: T | null}> {
  const got = await attempt(env, hub, person, path, body), ok = got.status !== null && got.status >= 200 && got.status < 300;
  return {status: got.status, body: ok ? await got.reply?.json().catch(() => null) as T | null ?? null : null};
}
/* One read as this person, renewed and retried like `send`. null when not connected, Trakt wants connecting again, or it did not answer.
   `paging`, when given, is told how many pages Trakt says the list has. With `most` in it, an answer longer than that many
   bytes (by what Trakt says its length is, else by its text) is not parsed: null, with `over` set. A Worker on the Free plan
   has about ten milliseconds of processor time a run, and parsing megabytes would end the run. */
/* `paging`, when given, hears how many pages Trakt has, and the answer's status (`status`: 0 for no answer), so a reader can tell a
   list that is not there (404) from one Trakt did not give just now. `fresh`: never the answer of a read begun before this was
   asked (one that began before what it must see, as a finish Trakt just took: rows.ts, nextAgain); others may still share it. */
export async function read<T>(env: Env, hub: string, person: string, path: string, paging?: {pages: number; most?: number; over?: boolean; status?: number; fresh?: boolean}): Promise<T | null> {
  // The same read of the same person's asked for again while it is under way (a Home opening asks for several rows at once, and
  // each finds the same kept page stale) is one call to Trakt: the others wait for its answer. Within one running copy of the
  // Worker; another copy asking at the same moment still makes its own.
  const key = `${hub}/${person}/${paging?.most ?? 0}/${path}`, under = reading.get(key);
  // (A request waiting on a read another request began gives it SHARED from its start at most, then reads for itself, and its own
  // read is the one shared from then on: Workers tie a call to the request that made it, and one given up on by its asker, or cut
  // off, may never answer the others nor let go of its place here: borrowed, util.ts, learned:L-CF-03.)
  const share = () => {const made = readOnce<T>(env, hub, person, path, paging?.most).finally(() => {if (reading.get(key)?.made === made) reading.delete(key);}); if (reading.size > 500) reading.clear(); reading.set(key, {at: Date.now(), made}); return made;};
  const shared = !paging?.fresh && under && Date.now() - under.at < SHARED ? await borrowed(under.made, under.at + SHARED - Date.now()) : undefined;
  const got = (shared ? shared.value : await share()) as Read<T>;
  if (paging) {paging.pages = got.pages; paging.status = got.status; if (got.over) paging.over = true;}
  return got.value;
}
interface Read<T> {value: T | null; pages: number; over: boolean; status: number}
const reading = new Map<string, {at: number; made: Promise<Read<unknown>>}>(), SHARED = 4000;
async function readOnce<T>(env: Env, hub: string, person: string, path: string, most?: number): Promise<Read<T>> {
  const paging = {pages: 0, most, over: false, status: 0}, value = await reads<T>(env, hub, person, path, paging);
  return {value, pages: paging.pages, over: paging.over, status: paging.status};
}
async function reads<T>(env: Env, hub: string, person: string, path: string, paging: {pages: number; most?: number; over?: boolean; status: number}): Promise<T | null> {
  // (While the hub waits for Trakt, nothing is read: 429, as Trakt would have said.)
  if (await traktPause(env)) {paging.status = 429; return null;}
  let token = await access(env, hub, person);
  if (!token) return null;
  const get = async (access: string) => {if (await traktPause(env)) return HELD; counted(hub); return fetch(api(env) + path, {headers: head(env, access)}).catch(() => null);};
  let answer = await get(token);
  if (answer?.status === 401) {token = await access(env, hub, person, token); if (!token) return null; answer = await get(token);}
  if (answer === HELD) {paging.status = 429; return null;}
  paging.status = answer?.status ?? 0;
  await heard(env, answer, hub, person);
  if (!answer?.ok) console.error('trakt read', path.split('?')[0].replace(/^\/shows\/[^/]+/, '/shows/:id'), answer?.status ?? 0, answer?.headers.get('x-ratelimit') ?? '', answer?.headers.get('retry-after') ?? '');
  // Told to wait: nothing more goes to Trakt before then, of anyone's (traktPause).
  if (answer?.status === 429) {refused('GET', path, answer, hub); await hold(env, answer);}
  if (answer?.ok) paging.pages = Number(answer.headers.get('x-pagination-page-count')) || 0;
  if (paging.most && answer?.ok) {
    if (Number(answer.headers.get('content-length')) > paging.most) {paging.over = true; await answer.body?.cancel().catch(() => null); return null;}
    const text = await answer.text().catch(() => '');
    if (text.length > paging.most) {paging.over = true; return null;}
    try {return JSON.parse(text) as T;} catch {return null;}
  }
  return answer?.ok ? await answer.json().catch(() => null) as T | null : null;
}
/* A Trakt list that comes in pages (`page` and `limit`, its page count in x-pagination-page-count): `pages` of them at most, from
   page `from`. Every list of Trakt's that pages is read here, so none takes its first page for the whole. `more`: Trakt has pages
   after the last one read, so a reader that acts on what is missing must not. `failed`: a page after the first was not given (what
   came before it is, with `more`). null when the first was not: not connected, no answer, or longer than `most` bytes.
   `heard`: told the last answer's status. `read`: how many pages were asked for. (An answer with no page count is the list as
   Trakt gives it, and is never asked for again; one exactly as long as a page may not be all, so `more`.) */
export async function readPages<T>(env: Env, hub: string, person: string, path: string, {limit, pages, from = 1, most}: {limit: number; pages: number; from?: number; most?: number}, heard?: {status: number}): Promise<{items: T[]; more: boolean; read: number; failed?: boolean} | null> {
  const items: T[] = [];
  for (let page = from; page < from + pages; page++) {
    const paging = {pages: 0, most, status: 0}, got = await read<T[]>(env, hub, person, `${path}${path.includes('?') ? '&' : '?'}page=${page}&limit=${limit}`, paging);
    if (heard) heard.status = paging.status;
    if (!Array.isArray(got)) return page > from ? {items, more: true, read: page - from + 1, failed: true} : null;
    items.push(...got);
    if (!paging.pages || !got.length || page >= paging.pages) return {items, more: !paging.pages && got.length === limit, read: page - from + 1};
  }
  return {items, more: true, read: pages};
}
export const history = (target: Target, at: string) => 'movie' in target ? {movies: [{ids: target.movie.ids, watched_at: at}]}
  : {shows: [{ids: target.show.ids, seasons: [{number: target.episode.season, episodes: [{number: target.episode.number, watched_at: at}]}]}]};
export const progressOf = (position: number, duration: number) => Math.min(100, Math.round(position / duration * 10000) / 100);

/* ---------- the outbox ---------- */
/* A call Trakt did not take is kept and tried again: twice within the next seconds, then by the cron every five minutes, for up
   to a week; one Trakt refused for something someone can put right (HOLDS, above) until it lands. While the hub waits for Trakt (a 429: traktPause, above), nothing of anyone's is sent before then. Per title, any newer call ends a start or pause still waiting (a newer one replaces it, a stop or tick makes it
   pointless); stops and ticks are kept until Trakt has them. A start or pause that has waited over a minute is sent as the title is
   by then, if it is still being watched, and let go if it is not (flush): a start is never sent after its stop. When the wait
   ends within seconds it is sat out within the request (soon); a longer one ends at a cron run (or the one under way, waitOut),
   which sends starts, pauses and stops before anything else. Trakt takes one write a second per person, so a person's calls go one at
   a time, in order, a second apart (turn, above; deliver). A wait that ends within SHORT seconds, met by a call tried from the outbox
   (soon after an app's change, or by a cron run), is sat out there and then and the call tried once more (attempt, Patience),
   so it lands within seconds without holding up the rest of their line for a run. Calls of the same kind to the same place that wait one after another in a person's line go as one
   call, where Trakt takes lists (flush, MERGE). */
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
// 'unlist': a title they started taken off their see-now list (seenow.ts, begun, the only place one is made), its `item` a key of
// its own: it tells of their watching, so it goes only with sync on, like a tick.
export interface Call {kind: 'start' | 'pause' | 'stop' | 'mark' | 'unwatch' | 'untick' | 'heart' | 'unheart' | 'drop' | 'undrop' | 'clear' | 'unlist'; path: string; body: Record<string, unknown>}
/* What a 'clear' keeps: the film or episode whose paused spot is to go. */
export interface Clear {find: Target}
/* What an 'untick' keeps: the film or episode (`find`), when the hub sent its tick (`tick`), and what their list of what was
   synced calls it (`note`: a key of its own, the title and which episode). `play`: the history id of the play, once found. */
export interface Undo {find: Target; tick: number; note: {key: string; title: string; detail: string}; play?: number}
interface Waiting {id: number; hub: string; person: string; item: string; kind: Call['kind']; path: string; body: string; made: number; tries: number; next: number; doubt: number; held: number | null; synced: number | null}
// UNDOS: how many 'untick' and 'clear' calls one run tries. Each is a read and a write with their own queries, about twice any other call.
// NEAR: the longest wait Trakt asks for that is sat out within the request (soon). FRESH: a start or pause that has waited longer
// is sent as the title is by then (flush). HEARD: how lately a title must have been heard from to still count as being watched.
const STALE = 300, WEEK = 7 * DAY, SOON = [2, 5], LATER = 240, BATCH = 8, UNDOS = 3, FRESH = 60, HEARD = 900;
// (A wait no longer than NEAR is over within seconds, so pages do not say it: api.ts.)
export const NEAR = 20;
const wait = (tries: number, after: number) => Math.max(SOON[tries] ?? LATER, after);
/* When a call not taken is tried next: as above, or once a day for one held (HOLDS) that has waited a day. */
const nextTry = (made: number, tries: number, after: number, held: number | null) => now() + (held && now() - made > DAY ? DAY : wait(tries, after));
const holding = (status: number | null) => status !== null && HOLDS.has(status) ? status : null;
/* Whether a look at their history (sync.ts, drift.ts, level.ts) waits for what of theirs is in the outbox: a call not there yet
   would look missing. Not for a list change held for a full list (420): no part of what they watched, and it may wait for days.
   The look at their watchlist (hearts.ts) waits for any call, as it always did. `hub` and `person`: the columns to match. */
export const outboxBehind = (hub: string, person: string) =>
  `EXISTS (SELECT 1 FROM trakt_outbox o WHERE o.hub = ${hub} AND o.person = ${person} AND NOT (coalesce(o.held, 0) = 420 AND o.kind IN ('heart', 'unheart', 'drop', 'undrop', 'unlist')))`;
/* A removal from a list Trakt took (an 'unheart' from their watchlist, an 'undrop' from their dropped shows): an add to that list
   held for a full list (420: a 'heart', a 'drop') loses the titles it removed, so it never puts one back once it lands, and what is
   left of it is due now, as there may be room. A title is the same by any id the two share. */
const ADDS: Partial<Record<Call['kind'], Call['kind']>> = {unheart: 'heart', undrop: 'drop'};
async function room(env: Env, hub: string, person: string, kind: Call['kind'], body: unknown) {
  const adds = ADDS[kind];
  if (!adds || !body || typeof body !== 'object' || !lists(body as Record<string, unknown>)) return;
  const rows = (await env.DB.prepare('SELECT id, body FROM trakt_outbox WHERE hub = ? AND person = ? AND kind = ? AND held = 420').bind(hub, person, adds).all<{id: number; body: string}>()).results;
  if (!rows.length) return;
  type Entry = {ids?: Record<string, unknown>};
  const named = (entry: Entry) => Object.entries(entry?.ids ?? {}).filter(([, id]) => id !== null && id !== undefined && id !== '').map(([kind, id]) => `${kind}:${id}`);
  const gone = new Set(Object.values(body as Record<string, Entry[]>).flatMap(list => list.flatMap(named)));
  await env.DB.batch(rows.map(row => {
    const left = Object.fromEntries(Object.entries(JSON.parse(row.body) as Record<string, Entry[]>).map(([key, list]) => [key, list.filter(entry => !named(entry).some(id => gone.has(id)))] as const).filter(([, list]) => list.length));
    return Object.keys(left).length ? env.DB.prepare('UPDATE trakt_outbox SET body = ?, next = min(next, ?) WHERE id = ?').bind(JSON.stringify(left), now(), row.id) : env.DB.prepare('DELETE FROM trakt_outbox WHERE id = ?').bind(row.id);
  }));
}
/* A finished watch that had to wait over two minutes is added to history at the time it ended: a late stop would be stamped when
   it got through (Trakt dates a scrobble when it takes it), hours late after an outage. Sent so when every refusal was a 429 (it
   never reached Trakt). After a fault that may have got through (`doubt`: when the latest such try was), Trakt's history is read
   first (`look`, true: landed), once LOOK_AFTER has passed since that try (flush): a play of it there, done and nothing sent;
   none, sent so too; not read, kept and tried again like any call Trakt did not take.
   Within two minutes of its end it goes again as the stop it is, which Trakt does not count twice (learned:L-TR-03). */
const LOOK_AFTER = 300;
function late(call: {kind: string; path: string; body: Record<string, unknown>; made: number; doubt: number}): [string, unknown, boolean] {
  if (call.kind !== 'stop' || Number(call.body.progress) < FINISHED_PCT || now() - call.made < 120) return [call.path, call.body, false];
  return ['/sync/history', history(targetOf(call.body), new Date(call.made * 1000).toISOString()), !!call.doubt];
}
// The film or episode a scrobble is of: its body without how far in.
const targetOf = ({progress: _, ...target}: Record<string, unknown>) => target as unknown as Target;
/* Sends one call as this person, or keeps it to send later. 'off' when they are not connected, or when the call tells of
   watching and their sync is off (asked here, in the one question below, so no caller can get past it); 'kept' when it waits.
   `made` is when it happened, if that was a while ago.
   A person's calls are delivered one at a time (in this running copy of the Worker). One made while another of theirs is under
   way waits until that one is sent or kept, and is then kept behind it untried (soon, or the cron, sends what waits, calls of a
   kind together: flush), so it never overtakes it, and a burst of an app's changes is not sent a call each, each turned away
   but the first. A short wait Trakt asks for is never sat out here: the call is kept, so it holds its place in their line, and
   soon sits the wait out after (a scrobble's caller notes what Trakt was told only once this returns). A wait for the one before
   that runs past LINE_WAIT is given up on (Workers tie a call to the request that made it, and one given up on by its asker may
   never answer, nor settle should its request be cut off: borrowed, util.ts, learned:L-CF-03). */
const lines = new Map<string, Promise<void>>(), LINE_WAIT = 15;
/* `took`: told of the calls this made and of a finish Trakt took (Took, below), for a caller that reads Up Next itself once it has
   noted what Trakt was told (front.ts, scrobble; sweep). Without it, a finish taken here (one kept before, sent behind this) has Up
   Next read once their line is let go. */
export async function deliver(env: Env, hub: string, person: string, item: string, call: Call, made = now(), took?: Took): Promise<'sent' | 'kept' | 'off'> {
  const who = `${hub}/${person}`, before = lines.get(who), mine = took ?? taking();
  let over = () => {}, got: 'sent' | 'kept' | 'off';
  const line = new Promise<void>(done => {over = done;});
  if (lines.size > 500 && !before) lines.clear();
  lines.set(who, line);
  try {
    if (before) await borrowed(before, LINE_WAIT * 1000);
    got = await deliverNow(env, hub, person, item, call, made, !!before, mine);
  } finally {if (lines.get(who) === line) lines.delete(who); over();}
  if (!took) await nextReads(env, mine);
  return got;
}
async function deliverNow(env: Env, hub: string, person: string, item: string, call: Call, made: number, behind: boolean, took: Took): Promise<'sent' | 'kept' | 'off'> {
  const keep = (tries: number, next: number, doubt: number, held: number | null = null) => env.DB.prepare('INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt, held) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(hub, person, item, call.kind, call.path, JSON.stringify(call.body), made, tries, next, doubt, held);
  const ended = env.DB.prepare("DELETE FROM trakt_outbox WHERE hub = ? AND person = ? AND item = ? AND kind IN ('start', 'pause')").bind(hub, person, item);
  // Whether anything of theirs is waiting already, and whether the hub waits for Trakt (traktPause): one question.
  const line = await env.DB.prepare('SELECT (SELECT 1 FROM trakt_outbox WHERE hub = ?1 AND person = ?2 LIMIT 1) AS queued, (SELECT at FROM runs WHERE job = ?3 AND at > ?4) AS until, (SELECT matching FROM sync WHERE hub = ?1 AND person = ?2) AS synced')
    .bind(hub, person, PAUSE, now()).first<{queued: number | null; until: number | null; synced: number | null}>();
  if (!line?.synced) return 'off';
  // The hub waits for Trakt: kept without being tried, due when the wait is over, in the order they came.
  const until = Math.max(line.until ?? 0, pending > now() ? pending : 0);
  if (until) {await env.DB.batch([ended, keep(0, until, 0)]); return 'kept';}
  // Made while another of theirs was under way: kept behind it, due now.
  if (behind) {await env.DB.batch([ended, keep(0, 0, 0)]); return 'kept';}
  // Something already waiting for them: this one goes behind it, and the line is tried now.
  if (line?.queued) {
    await env.DB.batch([ended, keep(0, 0, 0)]);
    return await flush(env, {hub, person}, BATCH, {left: 0, calls: 0}, took) ? 'kept' : 'sent';
  }
  // (An 'untick' found its play and could not remove it: the play's id is kept with it, so the next try does not look again.)
  // Taken at once, while the app's report is still being handled: nothing of theirs is stamped (the report did that). A finish is
  // told to the caller (`took`), never read here: their line is still held, and what Trakt was told is not noted yet (front.ts).
  const got = await once(env, hub, person, call.kind, call.path, call.body); took.calls++;
  if (got.status === null) return 'off';
  if (taken(got.status)) {if (got.status! < 300) {await room(env, hub, person, call.kind, call.body); if (told(call.kind, call.body).finish) took.finished.set(`${hub}/${person}`, {hub, person});} return 'sent';}
  await keep(1, now() + wait(0, got.after), got.status === 429 ? 0 : now(), holding(got.status)).run();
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
const once = (env: Env, hub: string, person: string, kind: Call['kind'], path: string, body: Record<string, unknown>, patience?: Patience) =>
  kind === 'untick' ? undo(env, hub, person, path, body as unknown as Undo, patience) : kind === 'clear' ? unpause(env, hub, person, path, body as unknown as Clear, patience) : attempt(env, hub, person, path, body, 'POST', patience);
/* What a call that reads Trakt first comes to when the read was not given: nothing to send (not connected), the hub waiting for
   Trakt (a 429, and how long is left), or no answer. */
async function held(env: Env, hub: string, person: string): Promise<{status: number | null; after: number}> {
  if (await access(env, hub, person) === null) return {status: null, after: 0};
  const until = await traktPause(env);
  return until ? {status: 429, after: Math.max(0, until - now())} : {status: 0, after: 0};
}
/* One try of a 'clear', for someone whose sync is on (asked by whoever calls: deliver, flush): their paused spots of that kind are
   read (GET /sync/playback/movies or /episodes), and each one for this film or episode is removed by its id (DELETE
   /sync/playback/{id}, `path` and the id). None there: done, nothing removed. Trakt did not answer the read: not done, tried again
   like any call. A spot already gone (404) counts as removed. Once done, the hub's own copy of their spots (carry.ts, traktPoints)
   is read afresh next time, so nothing puts the spot back. */
async function unpause(env: Env, hub: string, person: string, path: string, body: Clear, patience?: Patience): Promise<{status: number | null; after: number}> {
  const film = 'movie' in body.find, ids = film ? (body.find as {movie: {ids: Ids}}).movie.ids : (body.find as {show: {ids: Ids}}).show.ids;
  const got = await read<Played[]>(env, hub, person, `/sync/playback/${film ? 'movies' : 'episodes'}`);
  if (!Array.isArray(got)) return await held(env, hub, person);
  const same = (theirs?: {tmdb?: number | null; imdb?: string | null}) => (!!ids.tmdb && theirs?.tmdb === ids.tmdb) || (!!ids.imdb && theirs?.imdb === ids.imdb);
  const spots = got.filter(spot => Number.isSafeInteger(spot.id) && (film ? spot.type === 'movie' && same(spot.movie?.ids) : 'episode' in body.find && spot.type === 'episode' && same(spot.show?.ids) && spot.episode?.season === body.find.episode.season && spot.episode?.number === body.find.episode.number));
  let last: {status: number | null; after: number} = {status: 204, after: 0};
  for (const spot of spots) {
    last = await attempt(env, hub, person, `${path}/${spot.id}`, null, 'DELETE', patience);
    if (last.status === 404) last = {status: 204, after: 0};
    if (!taken(last.status)) return last;
  }
  await env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = 'playback'").bind(hub, person).run();
  return last;
}
/* Their Trakt plays of this film or episode between two times (GET /sync/history/movies or /episodes with start_at and end_at, as
   Trakt's API reference gives it, every page of it: a whole show ticked around then is that many plays at one moment), and
   whether Trakt has more than was read. null when Trakt did not answer. */
type Played = {id?: number; watched_at?: string; type?: string; movie?: {ids?: {tmdb?: number | null; imdb?: string | null}}; show?: {ids?: {tmdb?: number | null; imdb?: string | null}}; episode?: {season?: number; number?: number}};
async function playsOf(env: Env, hub: string, person: string, target: Target, from: number, to: number): Promise<{plays: Played[]; more: boolean} | null> {
  const day = (at: number) => encodeURIComponent(new Date(at * 1000).toISOString()), film = 'movie' in target, ids = film ? target.movie.ids : target.show.ids;
  const read = await readPages<Played>(env, hub, person, `/sync/history/${film ? 'movies' : 'episodes'}?start_at=${day(from)}&end_at=${day(to)}`, {limit: 100, pages: 4}), got = read?.items;
  if (!got || read.failed) return null;
  const same = (theirs?: {tmdb?: number | null; imdb?: string | null}) => (!!ids.tmdb && theirs?.tmdb === ids.tmdb) || (!!ids.imdb && theirs?.imdb === ids.imdb);
  return {plays: got.filter(play => Number.isSafeInteger(play.id) && (film ? play.type === 'movie' && same(play.movie?.ids) : play.type === 'episode' && same(play.show?.ids) && play.episode?.season === target.episode.season && play.episode?.number === target.episode.number)), more: read.more};
}
/* The play a tick made here added to their Trakt history, as its history id: the one of this film or episode watched within
   TICK_NEAR seconds of when the hub sent the tick (the nearest, of that kind of history a minute and a half either side).
   0 when Trakt has none; null when Trakt did not answer. */
const TICK_NEAR = 30;
async function ticked(env: Env, hub: string, person: string, target: Target, sent: number): Promise<number | null> {
  const got = await playsOf(env, hub, person, target, sent - 90, sent + 90);
  if (!got) return null;
  const off = (play: Played) => Math.abs(Date.parse(play.watched_at ?? '') / 1000 - sent);
  // (Not among those read, with more to read, is not known: asked again, as when Trakt does not answer.)
  return got.plays.filter(play => off(play) <= TICK_NEAR).sort((a, b) => off(a) - off(b))[0]?.id ?? (got.more ? null : 0);
}
/* Whether a finished watch kept after a fault (late) is on their Trakt history all the same: a play of it from a minute before it
   ended (`made`) to now. A stop that got through is dated when Trakt took it, which may be long after the end (the cron's stop for
   a player gone quiet is first sent half an hour or more after it was last seen: sweep), and a history add when it ended. One read,
   only for such a call. null when Trakt did not answer, or had more than was read and none of it was this. */
async function landed(env: Env, hub: string, person: string, target: Target, made: number): Promise<boolean | null> {
  const got = await playsOf(env, hub, person, target, made - 60, now() + 60);
  return got && (got.plays.length ? true : got.more ? null : false);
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
async function undo(env: Env, hub: string, person: string, path: string, body: Undo, patience?: Patience): Promise<{status: number | null; after: number}> {
  if (!body.play) {
    const play = await ticked(env, hub, person, body.find, body.tick);
    if (play === null) return await held(env, hub, person);
    if (!play) {await said(env, hub, person, 'rn', body.note).run(); return {status: 404, after: 0};}
    body.play = play;
  }
  const got = await attempt(env, hub, person, path, {ids: [body.play]}, 'POST', patience);
  if (taken(got.status)) await env.DB.batch([said(env, hub, person, 'r', body.note), ...marks(env, 'played', {hub, person, page: 'history', stamp: false})]);
  return got;
}
/* What a call Trakt took changed that the hub reads (src/graph.ts, `played`; learned:D-GR-1). LISTED: the calls that change a Trakt
   list a Home row is made from (their history, watchlist, dropped shows, one of their lists): taken late, from the outbox, their
   activity is stamped (`stamp`), as it was for every call before. Not a start, pause or stop, nor a spot cleared: those change only
   what Trakt shows them watching and its paused spots, which no row reads, and the app's own report stamped their activity as it
   came; a stamp for each re-armed their kept copies' remake and their history copy for nothing. A stop Trakt counts as watched (an
   episode, FINISHED_PCT or more, as a stop or as the history add a late one becomes: late) has their Up Next read again (`finish`).
   `status`: Trakt's answer (2xx for a finish; none known yet: as taken). */
const LISTED = new Set<Call['kind']>(['mark', 'unwatch', 'untick', 'heart', 'unheart', 'drop', 'undrop', 'unlist']);
/* What a try sent (`calls`, the outside calls it made) and whose finishes Trakt took in it (`finished`, by hub and person). Their
   Up Next is read once a person, after every call of the try, and after whoever sent the finish noted what Trakt was told: a tick
   that comes meanwhile finds the title told as watched and adds no second play (front.ts, scrobble). */
export interface Took {finished: Map<string, {hub: string; person: string}>; calls: number}
export const taking = (): Took => ({finished: new Map(), calls: 0});
/* Their Up Next read again for each finish in `took` (worker/graph.ts, `played` on their pages: rows.ts, nextAgain), one call each,
   counted with the try's: none once it has made `most`, the next ask reading it behind as before. */
export async function nextReads(env: Env, took: Took, most = Infinity) {
  for (const {hub, person} of took.finished.values()) {
    if (took.calls >= most) break;
    took.calls++; await follow(env, 'played', {hub, person, finish: true, stamp: false});
  }
  took.finished.clear();
}
const told = (kind: Call['kind'], body: Record<string, unknown>, status = 200): Omit<Where, 'hub'> => ({
  ...(LISTED.has(kind) ? {} : {stamp: false as const}),
  ...(kind === 'stop' && status >= 200 && status < 300 && 'episode' in body && Number(body.progress) >= FINISHED_PCT ? {finish: true} : {})});
/* Twice more soon after a call was kept, within the request it came with (the app has its answer already). */
export async function soon(env: Env, hub: string, person: string) {
  // The hub waits for Trakt (traktPause). A request lives about thirty seconds past its answer (Workers end waitUntil work
  // then), so only a short wait can be sat out here: one try a second after it ends. A longer one is the cron's (sweep), which
  // sends what is still being watched first. A try here may sit out one more short wait, if the request will still be there.
  const begun = Date.now(), patience = (): Patience => ({left: Math.max(0, LIVES - (Date.now() - begun) / 1000), calls: 0});
  const until = await traktPause(env);
  if (until) {if (until - now() <= NEAR) {await sleep(Math.max(0, until - now()) + 1); await flush(env, {hub, person}, BATCH, patience());} return;}
  for (const seconds of SOON) {await sleep(seconds + 1); if (!await flush(env, {hub, person}, BATCH, patience())) return;}
}
/* Calls of these kinds go to places Trakt takes lists at (movies, shows, episodes...: the watchlist, history and dropped shows,
   each added to or taken from: front.ts gives the paths), so several of a person's waiting one after another
   in their line, of the same kind to the same place, go as one call with their lists put together (merged): up to MERGE_ROWS of
   them, and MERGE_MOST films and episodes in all (a show counts its episodes): as many as one removal of a show split up to go
   over several runs carries (front.ts, UNWATCH_EACH), so those are never put back together. Never a removal with an add (they are different kinds), never across people, and never
   past a call of another kind in between, so an add then a remove of the same title go in that order. Not a start, pause or stop
   (one title each), nor an 'untick' or 'clear' (each reads Trakt first). */
const MERGE = new Set<Call['kind']>(['heart', 'unheart', 'mark', 'unwatch', 'drop', 'undrop', 'unlist']), MERGE_ROWS = 10, MERGE_MOST = 60;
const lists = (body: Record<string, unknown>) => Object.values(body).every(Array.isArray);
const weight = (body: Record<string, unknown>) => Object.values(body).reduce<number>((sum, list) => sum + (Array.isArray(list) ? list as {seasons?: {episodes?: unknown[]}[]}[] : []).reduce((all, entry) =>
  all + (Array.isArray(entry?.seasons) ? Math.max(1, entry.seasons.reduce((count, season) => count + (Array.isArray(season?.episodes) ? season.episodes.length : 1), 0)) : 1), 0), 0);
const merged = (bodies: Record<string, unknown>[]) => {
  const out: Record<string, unknown[]> = {};
  for (const body of bodies) for (const [key, list] of Object.entries(body)) (out[key] ??= []).push(...list as unknown[]);
  return out;
};
/* What Trakt says it did not find in an answer to a call that carried several (its `not_found` lists, which echo what was sent):
   how many of each call's films, shows and episodes are among them. Only counted, and noted: a call whose titles Trakt does not
   know is done all the same, as one sent alone always was (taken). */
function missing(answer: unknown, bodies: Record<string, unknown>[]) {
  const lost = (answer as {not_found?: Record<string, unknown[]>} | null)?.not_found ?? {}, named = new Set<string>();
  for (const list of Object.values(lost)) for (const entry of Array.isArray(list) ? list : []) named.add(JSON.stringify((entry as {ids?: unknown})?.ids ?? null));
  return bodies.map(body => Object.values(body).reduce<number>((sum, list) => sum + (list as {ids?: unknown}[]).filter(entry => named.has(JSON.stringify(entry?.ids ?? null))).length, 0));
}
/* Tries what is waiting and due, oldest first: one person's, or everyone's (the cron). Whether anything is left waiting.
   `most`: how many calls this try may send, a call that carried several counted once, and a short wait's second try (attempt)
   counted too. `patience`: how long it may sit out the short waits Trakt asks for, all told (none: it leaves them, as it always did). */
export async function flush(env: Env, only?: {hub: string; person: string}, most = BATCH, patience: Patience = {left: 0, calls: 0}, took?: Took) {
  // A call waits while one before it for the same person is not due yet, or is being sent: their calls stay in order.
  // Not behind a tick being taken back, though, when it is a start, pause or stop: that one reads Trakt first, so it can wait
  // as long as Trakt holds reads off (undo), and what is being watched now is told apart from it.
  const LIVE = "('start', 'pause', 'stop')";
  // Not for someone who left the hub: theirs waits, as it was, until they are back (util.ts, stayed).
  // Nor behind one held for a full list (HOLDS, 420): nothing else is refused for it.
  const first = `next <= ?1 AND ${stayed('t.hub', 't.person')} AND NOT EXISTS (SELECT 1 FROM trakt_outbox o WHERE o.hub = t.hub AND o.person = t.person AND o.id < t.id AND o.next > ?1 AND coalesce(o.held, 0) <> 420 AND NOT (o.kind IN ('untick', 'clear') AND t.kind IN ${LIVE}))`;
  const synced = '(SELECT matching FROM sync y WHERE y.hub = t.hub AND y.person = t.person) AS synced';
  // What is being watched now goes first, whoever's it is: it is what shows on Trakt this minute. The rest in the order it came.
  // (More rows than calls, so calls that go together are seen together.)
  const rows = MERGE_ROWS + most;
  const due = only ? env.DB.prepare(`SELECT t.*, ${synced} FROM trakt_outbox t WHERE t.hub = ?2 AND t.person = ?3 AND ${first} ORDER BY kind IN ${LIVE} DESC, id LIMIT ?4`).bind(now(), only.hub, only.person, rows)
    : env.DB.prepare(`SELECT t.*, ${synced} FROM trakt_outbox t WHERE ${first} ORDER BY kind IN ${LIVE} DESC, id LIMIT ?2`).bind(now(), rows);
  const stuck = new Set<string>(), gone = new Set<number>(), list = (await due.all<Waiting>()).results, ids = (group: Waiting[]) => JSON.stringify(group.map(row => row.id));
  let undos = 0, calls = 0;
  const before = patience.calls, spent = () => calls + patience.calls - before;
  // Whose finishes Trakt took in this try: their Up Next is read at its end, once a person, after every call (nextReads), by this
  // try, or by whoever passed `took` (deliver).
  const mine = took ?? taking();
  // What became of a call (one row's, or several sent as one): done, or kept to try again, with the rest of that person's line.
  // (`wrote`: false when Trakt was only read, so nothing was sent that may have got through: `doubt` stays as it was.)
  const settle = async (group: Waiting[], got: {status: number | null; after: number}, body?: unknown, wrote = true) => {
    // Taken now, later than the app was answered: a list the hub reads from Trakt for their Home (rows.ts) moved, so their activity
    // is stamped and the copies that follow it are made again (kept.ts); a finish has their Up Next read again (told, LISTED).
    if (got.status === null || taken(got.status)) {
      const at: Where = {...told(group[0].kind, JSON.parse(group[0].body) as Record<string, unknown>, got.status ?? 0), hub: group[0].hub, person: group[0].person};
      await env.DB.batch([env.DB.prepare('DELETE FROM trakt_outbox WHERE id IN (SELECT value FROM json_each(?))').bind(ids(group)), ...(got.status === null ? [] : marks(env, 'played', at))]);
      if (got.status !== null && got.status < 300) {await room(env, group[0].hub, group[0].person, group[0].kind, body ?? merged(group.map(one => JSON.parse(one.body) as Record<string, unknown>))); if (at.finish) mine.finished.set(`${group[0].hub}/${group[0].person}`, {hub: group[0].hub, person: group[0].person});}
      return;
    }
    // (Refused for a full list, nothing else of theirs waits for it: the rest of their line goes on, as `first` lets it.)
    const held = holding(got.status);
    if (held !== 420) stuck.add(`${group[0].hub}/${group[0].person}`);
    // (`body` again: an 'untick' that found its play keeps the play's id.)
    await env.DB.batch(group.map(row => env.DB.prepare('UPDATE trakt_outbox SET tries = tries + 1, next = ?, doubt = max(doubt, ?), body = ?, held = coalesce(?, held) WHERE id = ?')
      .bind(nextTry(row.made, row.tries, got.after, held ?? row.held), got.status === 429 || !wrote ? 0 : now(), row.kind === 'untick' ? JSON.stringify(body) : row.body, held, row.id)));
  };
  // Put back as it was, untried: due again, in its place.
  const release = (group: Waiting[]) => group.length ? env.DB.batch(group.map(row => env.DB.prepare('UPDATE trakt_outbox SET next = ? WHERE id = ?').bind(row.next, row.id))) : null;
  for (const [at, row] of list.entries()) {
    if (gone.has(row.id)) continue;
    const who = `${row.hub}/${row.person}`;
    // Their sync is off: the call is dropped untried (see stopSending), whenever it was kept.
    if (!row.synced) {await env.DB.prepare('DELETE FROM trakt_outbox WHERE id = ?').bind(row.id).run(); continue;}
    if (stuck.has(who) || spent() >= most) continue;
    // The hub waits for Trakt (traktPause; a call just sent may have begun it): everything stays as it is until then, unless the
    // wait ends within seconds and this try may sit it out.
    let until = await traktPause(env);
    if (until && until - now() <= Math.min(SHORT, patience.left)) {patience.left -= Math.max(0, until - now()); await sleep(Math.max(0, until + 0.5 - Date.now() / 1000)); until = await traktPause(env);}
    if (until) break;
    // Only so many ticks taken back and spots cleared a run (UNDOS): the rest of theirs wait for the next, in order.
    if ((row.kind === 'untick' || row.kind === 'clear') && ++undos > UNDOS) {stuck.add(who); continue;}
    const age = now() - row.made;
    // The calls of theirs straight after it in their line that go with it (MERGE).
    let group = [row], load = MERGE.has(row.kind) ? weight(JSON.parse(row.body)) : 0;
    if (MERGE.has(row.kind) && (age <= WEEK || row.held) && lists(JSON.parse(row.body))) for (const other of list.slice(at + 1)) {
      if (`${other.hub}/${other.person}` !== who) continue;
      const body = JSON.parse(other.body) as Record<string, unknown>;
      if (other.kind !== row.kind || other.path !== row.path || group.length >= MERGE_ROWS || (now() - other.made > WEEK && !other.held) || !lists(body) || load + weight(body) > MERGE_MOST) break;
      group.push(other); load += weight(body);
    }
    // Claimed first, so the cron and a request at the same moment never both send it. Of several, those claimed up to the first
    // another has claimed go; any after that are put back, so nothing of theirs overtakes it.
    const claimed = new Set((await env.DB.prepare('UPDATE trakt_outbox SET next = ?1 WHERE id IN (SELECT json_extract(e.value, \'$[0]\') FROM json_each(?2) e WHERE json_extract(e.value, \'$[1]\') = trakt_outbox.next) RETURNING id')
      .bind(now() + CLAIM, JSON.stringify(group.map(one => [one.id, one.next]))).all<{id: number}>()).results.map(one => one.id));
    const cut = group.findIndex(one => !claimed.has(one.id));
    if (cut >= 0) {await release(group.slice(cut + 1).filter(one => claimed.has(one.id))); group = group.slice(0, cut); stuck.add(who);}
    for (const one of group) gone.add(one.id);
    if (!group.length) continue;
    const done = env.DB.prepare('DELETE FROM trakt_outbox WHERE id = ?').bind(row.id);
    // Let go. A tick taken back that Trakt never answered for says so on their page, this once: nothing was removed. Never one
    // held (HOLDS): it waits for Trakt to take it. Nor one never tried (it waited behind one held, in their line): it is tried first,
    // and let go only if Trakt then does not take it.
    if (age > WEEK && !row.held && row.tries > 0) {
      console.error('trakt outbox let go', row.kind, row.tries);
      await env.DB.batch([...(row.kind === 'untick' ? [said(env, row.hub, row.person, 'rw', (JSON.parse(row.body) as Undo).note)] : []), done]); continue;
    }
    if (group.length > 1) {
      // Several as one. Trakt answering with a refusal that is final (a 4xx other than 401 and 429) may be for any one of them, so
      // each is then sent alone, as it would have been, while this try may still send.
      const bodies = group.map(one => JSON.parse(one.body) as Record<string, unknown>), got = await attempt(env, row.hub, row.person, row.path, merged(bodies), 'POST', patience); calls++;
      if (got.status !== null && taken(got.status) && (got.status < 200 || got.status >= 300)) {
        console.error('trakt merged refused', row.kind, group.length, got.status);
        for (const [n, one] of group.entries()) {
          if (stuck.has(who) || spent() >= most) {await release(group.slice(n)); break;}
          await settle([one], await attempt(env, one.hub, one.person, one.path, bodies[n], 'POST', patience)); calls++;
        }
        continue;
      }
      if (got.status !== null && taken(got.status)) {const lost = missing(await got.reply?.json().catch(() => null), bodies).filter(Boolean); if (lost.length) console.error('trakt not found', row.kind, `${lost.length} of ${group.length}`);}
      await settle(group, got); continue;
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
      if (going && typeof sent.progress === 'number' && (row.kind === 'start' || play!.scrobbled === 'paused')) {const progress = progressOf(play!.position, play!.duration), stays = play!.scrobbled === 'paused'; to = stays ? '/scrobble/pause' : '/scrobble/start'; sent = {...sent, progress: stays && play!.over ? Math.min(PAUSED_MOST, progress) : progress};}
    }
    // (A finished watch kept after a fault and long over: Trakt's history is read first, and it is sent only if not there: late.)
    // Not read until LOOK_AFTER has passed since the last try that may have got through (`doubt`), so what that try did shows in
    // their history: left untried till then, in its place in their line.
    const [path, body, look] = late({...row, path: to, body: sent});
    if (look && now() - row.doubt < LOOK_AFTER) {stuck.add(who); await env.DB.prepare('UPDATE trakt_outbox SET next = ? WHERE id = ?').bind(row.doubt + LOOK_AFTER, row.id).run(); continue;}
    const seen = look ? await landed(env, row.hub, row.person, targetOf(sent), row.made) : false;
    const got = seen === null ? await held(env, row.hub, row.person) : seen ? {status: 200, after: 0} : await once(env, row.hub, row.person, row.kind, path, body as Record<string, unknown>, patience); calls++;
    await settle([row], got, body, seen !== null);
  }
  mine.calls += spent();
  if (!took) await nextReads(env, mine, most);
  const left = only ? env.DB.prepare('SELECT 1 FROM trakt_outbox WHERE hub = ? AND person = ? LIMIT 1').bind(only.hub, only.person) : env.DB.prepare('SELECT 1 FROM trakt_outbox LIMIT 1');
  return !!await left.first();
}

/* A sitting with too little played to count: under two minutes (under half, for anything shorter than four), as when an episode
   is opened, run to the end and left on realising it was seen. It is no watch on Trakt (its start goes as it begins, so Trakt
   shows it as being watched, and it ends with a pause: briefEnd, below; never a stop, a tick from the app, or a stop from the
   sweep below) and is not on Activity once over (unless an app ticked it: api.ts, sittingsOf). Real finishes are not lost: one resumed
   from 80% (FINISHED_PCT) or more was counted when it stopped there, by Trakt and by the hub alike, since the hub's finished line is
   Trakt's (learned:D-MK-1); and getting to 80% from below takes over two minutes of anything longer than ten. (With the hub's line at
   90%, a sitting resumed between 80% and 90% that crossed 90% briefly was a finish the hub had not counted before; now there is none.) An app that says only start and stop leaves
   no parts played (front.ts), so for it the time between the two is what was played. A tick with nothing played (parts
   "marked", from the library) is not a sitting of this kind. */
export function brief(sitting: {parts?: string | null; started: number; updated: number}, duration: number) {
  const played = playedOf(sitting);
  return played !== null && played < least(duration);
}
const least = (duration: number) => duration > 0 ? Math.min(120, duration / 2) : 120;
/* The same line for what was played of a title in all (front.ts, leftTick: every sitting of it together). */
export const tooLittle = (played: number, duration: number) => played < least(duration);
/* The same, of a sitting with those it carries on from (`follows`): one cut when who was watching together changed (front.ts, note;
   learned:D-WT-1) is still one play here, so a few minutes after someone left are no brief play when the film went on for an hour.
   One read, only for a sitting brief by itself that follows one. */
export async function briefRun(env: Env, hub: string, person: string, item: string, sitting: {parts?: string | null; started: number; updated: number; follows?: number}, duration: number) {
  if (!brief(sitting, duration)) return false;
  if (!sitting.follows) return true;
  const before = (await env.DB.prepare('SELECT parts, started, updated, follows FROM sittings WHERE hub = ? AND person = ? AND item = ? AND undone = 0 AND started < ? ORDER BY started DESC LIMIT 20').bind(hub, person, item, sitting.started)
    .all<{parts: string | null; started: number; updated: number; follows: number}>()).results;
  let played = playedOf(sitting) ?? 0, next = sitting.follows;
  for (const one of before) if (next && one.started === next) {played += playedOf(one) ?? 0; next = one.follows;}
  return played < least(duration);
}
/* How long a sitting played, in seconds: its parts played, or for an app that says only start and stop the time between the two.
   null for one with nothing noted but a tick (brief, above; front.ts, note, for the see-now list). */
export function playedOf(sitting: {parts?: string | null; started: number; updated: number}): number | null {
  const held = (sitting.parts ?? '').split(' ').filter(part => part && part !== 'marked');
  if (!held.length) return null;
  const spans = held.map(part => part.split('-').map(Number)).filter(([a, b]) => b > a);
  return spans.length ? spans.reduce((sum, [a, b]) => sum + b - a, 0) : sitting.updated - sitting.started;
}
/* The cron's last step: when the hub's wait for Trakt (traktPause) ends within the next few minutes (OUT) and a start, pause or
   stop waits for it, what waits is sent a second after it ends, in this run, not five minutes on in the next. A scheduled run may
   live fifteen minutes (a request only thirty seconds past its answer: soon, above), and waiting uses no processor time. Left
   alone if a refusal meanwhile made the wait longer. */
const OUT = 240;
export async function waitOut(env: Env) {
  if (!env.TRAKT_CLIENT_ID) return;
  const until = await traktPause(env);
  if (!until || until - now() > OUT || !await env.DB.prepare("SELECT 1 FROM trakt_outbox WHERE kind IN ('start', 'pause', 'stop') AND next <= ? LIMIT 1").bind(until).first()) return;
  await sleep(until - now() + 1);
  if (!await traktPause(env)) await flush(env, undefined, BATCH, {left: SHORT, calls: 0});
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
  return was >= 1 && was < FINISHED_PCT ? was : 1;
}
/* Players that went quiet without saying stop (closed, crashed, out of battery). After half an hour Trakt is told it stopped where
   it was last seen: from 80% that counts as watched, and below that Trakt keeps the spot (not for a sitting with too little
   played, see brief). A title that runs longer than its listing (plays.over) is finished as the site says (finished.ts, endedOver),
   never by its share of the listed length: a sitting that did not get to the end is told under 80% (PAUSED_MOST), where Trakt keeps
   a spot rather than counting a watch. A few at a time; the next run takes
   the rest. Then whatever is waiting in the outbox.
   Only for someone whose sync is on and who has not left the hub (theirs waits until they are back). For anyone else nothing is said, a play left as "told" from when it was on counts as never
   sent, and any call of their watching still in the outbox (kept before sync went off, or before sync was what sending went
   by) is dropped in one statement, due or not. */
export async function sweep(env: Env) {
  if (!env.TRAKT_CLIENT_ID) return;
  await env.DB.prepare(`DELETE FROM trakt_outbox WHERE kind IN ${WATCHING} AND NOT EXISTS (SELECT 1 FROM sync y WHERE y.hub = trakt_outbox.hub AND y.person = trakt_outbox.person AND y.matching = 1)`).run();
  const rows = (await env.DB.prepare(`SELECT hub, person, item, position, duration, over, ids, updated, scrobbled_was, (SELECT matching FROM sync y WHERE y.hub = plays.hub AND y.person = plays.person) AS synced FROM plays WHERE scrobbled IN ('playing', 'paused') AND updated < ? AND ${stayed('plays.hub', 'plays.person')} ORDER BY updated LIMIT ?`).bind(now() - QUIET, SWEEP)
    .all<Quiet>()).results;
  // (Trakt takes one write a second from a person: attempt paces them. Short waits it asks for are sat out, up to RUN_WAIT all told.)
  const patience: Patience = {left: RUN_WAIT, calls: 0}, took = taking();
  for (const row of rows) await stopQuiet(env, row, took);
  // Then what waits, and last the Up Next of whoever finished something in all of it, while the step has made fewer than BATCH
  // calls in all (the stops here and the outbox's): past that, the next ask reads it behind, as before.
  await flush(env, undefined, BATCH, patience, took);
  await nextReads(env, took, BATCH);
}
/* One play stopped on Trakt as a quiet one is (sweep, above): the cron's, half an hour after it was last seen, and a watch session's copy
   at once when that session no longer counts it (front.ts, closeCopies; learned:D-WT-1, amended 15 Dec). The one closer for both, so
   they never differ: where it was last seen, a pause for one with too little played, and what Trakt was told noted, so neither sends
   it again. `row`: the play as kept (plays), with whether their sync is on (`synced`). */
export interface Quiet {hub: string; person: string; item: string; position: number; duration: number; over: number; ids: string | null; updated: number; scrobbled_was: number | null; synced: number | null}
export async function stopQuiet(env: Env, row: Quiet, took: Took) {
  if (!row.synced) {await env.DB.prepare('UPDATE plays SET scrobbled = NULL WHERE hub = ? AND person = ? AND item = ?').bind(row.hub, row.person, row.item).run(); return;}
  const target = row.ids ? JSON.parse(row.ids) as Target : null;
  // Dated by when it was last seen, which a finished watch is added to history at if it has to wait (see `late`).
  // The latest sitting with it: one with too little played is let go without a word to Trakt (see brief). (`+updated`: by its key, the
  // title's own sittings, never the hub's newest first until one is this title: tests/plans.mjs.)
  const sat = await env.DB.prepare('SELECT parts, started, updated, position, reached, follows FROM sittings WHERE hub = ? AND person = ? AND item = ? AND undone = 0 ORDER BY +updated DESC LIMIT 1').bind(row.hub, row.person, row.item).first<{parts: string | null; started: number; updated: number; position: number; reached: number; follows: number}>();
  // A longer-than-listed title left before its end: under 80%, so Trakt keeps a spot and counts no watch (see above).
  const far = row.duration ? progressOf(row.position, row.duration) : 0, progress = row.over && !endedOver(sat) ? Math.min(PAUSED_MOST, far) : far;
  // One with too little played ends as any such sitting does (briefEnd): no stop, a pause that takes "watching now" away.
  const short = !!sat && await briefRun(env, row.hub, row.person, row.item, sat, row.duration);
  const got = target && short && row.duration ? await deliver(env, row.hub, row.person, row.item, {kind: 'pause', path: '/scrobble/pause', body: {...target, progress: await briefEnd(env, row.hub, row.person, row.item, sat!.started, row.position, row.duration)}}, row.updated, took)
    : target && !short && progress >= 1 ? await deliver(env, row.hub, row.person, row.item, {kind: 'stop', path: '/scrobble/stop', body: {...target, progress}}, row.updated, took) : null;
  // What Trakt was told, as an app's stop is recorded (front.ts, scrobble): a stop at FINISHED_PCT or more is a watch there, so it is
  // kept as 'watched', and a tick from the app within 12 hours adds no second play, Not me can take it off again, and drift knows the
  // hub told Trakt of it (learned:D-MK-1). Dated when Trakt got it: now, when it went at once; when it was last heard, when it waits
  // (it then goes to their history dated so: late). Anything else is 'stopped', as before.
  const watched = !short && got !== null && got !== 'off' && progress >= FINISHED_PCT;
  if (short && row.scrobbled_was) await env.DB.prepare("UPDATE plays SET scrobbled = 'watched', scrobbled_at = ? WHERE hub = ? AND person = ? AND item = ?").bind(row.scrobbled_was, row.hub, row.person, row.item).run();
  else await env.DB.prepare('UPDATE plays SET scrobbled = ?, scrobbled_at = ? WHERE hub = ? AND person = ? AND item = ?').bind(watched ? 'watched' : 'stopped', watched && got === 'kept' ? row.updated : now(), row.hub, row.person, row.item).run();
}

/* What of theirs is waiting for Trakt, oldest first, as their own page lists it when they open it: each with its title and what it
   is, from what the hub already keeps (the play for a start, pause, stop or tick; the app's line for a save, drop or clear),
   never asked of anyone. Calls a pass made for many plays at once say so instead of a title. Two calls about the same title
   are one line. At most WAITING_MOST lines. */
const WAITING_MOST = 20;
const WHAT: Record<string, string> = {start: 'watching', pause: 'paused', stop: 'watched', mark: 'ticked', unwatch: 'marked unwatched', untick: 'tick taken back',
  heart: 'saved', unheart: 'taken off your watchlist', drop: 'dropped', undrop: 'un-dropped', clear: 'cleared from Continue Watching'};
export async function waitingList(env: Env, hub: string, person: string): Promise<{title: string; detail: string; what: string}[]> {
  const rows = (await env.DB.prepare('SELECT kind, item FROM trakt_outbox WHERE hub = ? AND person = ? ORDER BY id LIMIT 60').bind(hub, person).all<{kind: string; item: string}>()).results;
  if (!rows.length) return [];
  // The item each row is about: a play's own id, or a save's or drop's key (its item in the ledger), or what a clear names.
  const ref = (row: {kind: string; item: string}) => /^(heart|drop):/.test(row.item) ? row.item.replace(/^\w+:/, '') : row.item.replace(/^(unwatch|untick|clear|mark):/, '').replace(/:\d+$/, '');
  const many = (item: string) => /^(carry|drift|level|lists:|marks:)/.test(item);
  const refs = JSON.stringify([...new Set(rows.filter(row => !many(row.item)).map(ref))]);
  const [plays, keyed, taps] = await env.DB.batch([
    env.DB.prepare('SELECT item, title, detail FROM plays WHERE hub = ?1 AND person = ?2 AND item IN (SELECT value FROM json_each(?3))').bind(hub, person, refs),
    env.DB.prepare("SELECT key, item FROM hearts WHERE hub = ?1 AND person = ?2 AND key IN (SELECT value FROM json_each(?3)) UNION ALL SELECT key, item FROM drops WHERE hub = ?1 AND person = ?2 AND key IN (SELECT value FROM json_each(?3))").bind(hub, person, refs),
    env.DB.prepare('SELECT item, title, detail FROM watchlist_taps WHERE hub = ?1 AND person = ?2 AND title IS NOT NULL ORDER BY at DESC LIMIT 200').bind(hub, person),
  ]);
  const named = new Map<string, {title: string; detail: string}>();
  for (const row of taps.results as {item: string; title: string; detail: string}[]) if (!named.has(row.item)) named.set(row.item, {title: row.title, detail: row.detail ?? ''});
  for (const row of plays.results as {item: string; title: string; detail: string}[]) named.set(row.item, {title: row.title, detail: row.detail ?? ''});
  const itemOf = new Map((keyed.results as {key: string; item: string}[]).map(row => [row.key, row.item]));
  const out: {title: string; detail: string; what: string}[] = [];
  for (const row of rows) {
    const what = WHAT[row.kind] ?? 'waiting';
    const got = many(row.item) ? {title: row.item.startsWith('lists:') ? 'From your MDBList' : 'What you watched elsewhere', detail: ''} : named.get(ref(row)) ?? named.get(itemOf.get(ref(row)) ?? '') ?? {title: 'A title', detail: ''};
    const same = out.find(line => line.title === got.title && line.detail === got.detail);
    if (same) {if (!same.what.split(', ').includes(what)) same.what += `, ${what}`;} else if (out.length < WAITING_MOST) out.push({...got, what});
  }
  return out;
}
