/// <reference types="@cloudflare/workers-types" />
import {WORDS} from '../src/backup.ts';
import {newKey} from './keys.ts';
export {CODE_LETTERS, CODE_SHAPE, newKey} from './keys.ts';
export interface Env {
  ASSETS: Fetcher; DB: D1Database;
  // An AIOStreams server chosen in advance for hubs: one that never chose its own uses it, and the first-time setup offers it (still
  // changeable). Unset (a new site, learned:D-FO-3): none; each hub's manager picks one at setup (api.ts, setHost, pickServers). Set by
  // whoever runs the site, in wrangler.jsonc (setup.mjs --aiostreams).
  AIOSTREAMS_ORIGIN?: string;
  // The same for AIOMetadata (setup.mjs --aiometadata). Unset, and the hub has none of its own: Home rows are off.
  AIOMETADATA_ORIGIN?: string;
  // The earlier names of those two, still read when the new ones are unset (see `named`). The rest of the code reads these.
  UP_ORIGIN: string; AIOM_ORIGIN?: string;
  // How many hubs this copy of the site carries. Unset: 1. Set in wrangler.jsonc.
  MAX_HUBS?: string;
  // A code asked for when a hub is created, so a stranger cannot claim the site. Unset: none is asked. A secret, made by setup.mjs.
  CLAIM_CODE?: string;
  // Locks every key and password the site stores. No default: it must be set, and never changed. A secret, made by setup.mjs.
  VAULT_KEY: string;
  // Where a TMDB key is checked. Unset: https://api.themoviedb.org/3/configuration. Only the local test run sets it.
  TMDB_CHECK?: string;
  // Where TMDB is read. Unset: https://api.themoviedb.org/3. Only the local test run sets it.
  TMDB_API?: string;
  // Where TMDB's daily export files are read (its TV networks, for search: search.ts). Unset: https://files.tmdb.org. Only the local test run sets it.
  TMDB_FILES?: string;
  // Where Wikipedia is asked what a search's words may have meant (search.ts). Unset: https://en.wikipedia.org. Only the local test run sets it.
  WIKIPEDIA?: string;
  // Where IntroDB is asked for a film's skip markers (skips.ts). Unset: https://api.introdb.app. Only the local test run sets it.
  INTRODB_API?: string;
  // Where the streaming charts are read. Unset: the public catalogs FLIX names in foryou.ts. Only the local test run sets it.
  FLIXPATROL_API?: string;
  // Where MDBList is read. Unset: https://api.mdblist.com. Only the local test run sets it.
  MDBLIST_API?: string;
  // MDBList's own site, for the public export of a list (worker/suggest.ts); a stand-in in tests.
  MDBLIST_SITE?: string;
  // Letterboxd's short links (boxd.it), followed to a list's page (worker/linkrows.ts, boxdPage); a stand-in in tests.
  LETTERBOXD_SHORT?: string;
  // Wikidata and Wikipedia's page views, for Right now (worker/moments.ts); stand-ins in tests.
  WIKIDATA?: string;
  PAGEVIEWS?: string;
  // 'off': a hub's first look at what is going on never starts by itself. Only the local test run sets it.
  MOMENTS?: string;
  // 'off': nor does its first round of the Services folders (worker/services.ts).
  SERVICES?: string;
  // 'off': the AIOMetadata server picker shows no public server's uptime, and the uptime tracker is never asked (worker/uptime.ts).
  // Unset: on. Set by whoever runs the site.
  SERVER_UPTIME?: string;
  // The uptime tracker's public status (worker/uptime.ts). Unset: https://uptime.ibbylabs.dev/v1/status; a stand-in in tests.
  UPTIME_API?: string;
  // The client id of the site's own Trakt app, for Trakt history (see trakt.ts). Unset: it stays off, nothing offered, nothing
  // sent. Set by whoever runs the site, as a secret or a var.
  TRAKT_CLIENT_ID?: string;
  // Where Trakt is read. Unset: https://api.trakt.tv. Only the local test run sets it.
  TRAKT_API?: string;
  // Where Trakt sign-ins are exchanged. Unset: TRAKT_API if that is set, else https://auth.trakt.tv. Only the local test run sets it.
  TRAKT_AUTH?: string;
  // This site's own public address. AIOMetadata reads each person's Trakt rows from it (see rows.ts). Unset: the address the sync
  // was asked on. Set by whoever runs the site, if it has an address of its own.
  SITE_ORIGIN?: string;
  // The hour (UTC) the daily For you picking starts (foryou.ts). Unset: 5. Set by whoever runs the site, if they want another.
  FORYOU_HOUR?: string;
  // The UTC hour from which the day's Recommended rows are worked out (recs.ts). Unset: 4. Set by whoever runs the site, if they want another.
  RECS_HOUR?: string;
  // How long a page's change waits for the next one before the setups are sent, in milliseconds (api.ts). Unset: 4000.
  // Read only while TEST_WHERE is '1'. Only the local test run sets it.
  PUSH_AFTER?: string;
  // How long a tick of an episode with nothing playing waits for the next episode's start on the same device before it goes on
  // (front.ts, leftTick), in milliseconds. Unset: 15000. Read only while TEST_WHERE is '1'. Only the local test run sets it.
  LEAVE_AFTER?: string;
  // The web player the Connect page links to. Unset: https://web.aiostreams.org. Empty or 'off': no link. Set by whoever runs
  // the site, if they host a player of their own.
  WEB_PLAYER?: string;
  // How many requests a day the site's plan answers, every hub on this copy together (Cloudflare's Free plan: 100000, starting
  // again at 00:00 UTC). Unset, or anything but a whole number above 0: no limit; up to the Free plan's 100000 (or unset), the
  // database's reads are measured against the Free plan's too (reads.ts, warnedAt); 0: no such warning. Set by
  // whoever runs the site (setup.mjs asks), as a var or a secret. It is also each hub's daily budget, unless the hub sets a smaller one under General; each group's and person's daily
  // limit is a share of that budget, set on the site in their Settings, not here.
  DAILY_REQUESTS?: string;
  // 'on': the background work runs every minute instead of every five (index.ts, runEvery), for a copy with more people than five-minute
  // runs keep up with (Background work says when). Unset: every five minutes. Set by whoever runs the site, as a var or a secret.
  RUN_EVERY_MINUTE?: string;
  // 'send': what is saved or dropped on MDBList's own site goes to Trakt (listmoves.ts). Unset: only counted.
  LIST_MOVES?: string;
  // 'off': nothing a Home is made of is answered from a kept copy, or kept (kept.ts). Unset: on. Set by whoever runs the site.
  KEPT?: string;
  // 'off': the TV look (tvlook.ts, the stylesheet tv.css) goes to no app; each drops it at its next look at the server, within about
  // five minutes. Unset: on. Set by whoever runs the site, as a secret to pull it at once without a deploy.
  TV_LOOK?: string;
  // The most all kept copies may take, in MB (kept.ts). Unset: 300, of the 500 MB a database holds on the Free plan.
  KEPT_MB?: string;
  // The most a copy of one person's history may take, in KB (history.ts). Unset: 1,800, under a database row's 2 MB.
  HISTORY_KB?: string;
  // '1': where a request came from, and when a playback report was made, are read from x-test-* headers (whereOf and whenOf in
  // front.ts), and the routes and stand-ins only the tests use are open (TESTING, below). Unset: none of that. Only the local
  // test run sets it (tests/run.sh); never set it on a real site.
  TEST_WHERE?: string;
  // A stand-in address the Home change notice (notice.ts) goes to instead of the one kept. Unset: the one kept. Read only while
  // TEST_WHERE is '1'. Only the local test run sets it.
  NOTICE_VIA?: string;
  // The same for the notifications address (failover.ts): asked as <NOTIFY_VIA>/<host><path>, so the stand-in sees which kind it was.
  NOTIFY_VIA?: string;
  // A stand-in address for every public AIOMetadata server the picker asks whether player apps are on there (uptime.ts): asked as
  // <SERVERS_VIA>/<host>/api/config. Read only while TEST_WHERE is '1'. Only the local test run sets it.
  SERVERS_VIA?: string;
  // A stand-in address for every avatar pack host (api.ts, the avatars route): asked as <AVATARS_VIA>/<host><path>. Read only while
  // TEST_WHERE is '1'. Only the local test run sets it.
  AVATARS_VIA?: string;
  // The same for every addon host a source's manifest is read from (api.ts, addon-name): asked as <ADDONS_VIA>/<host><path>. Read only
  // while TEST_WHERE is '1'. Only the local test run sets it.
  ADDONS_VIA?: string;
}
/* The settings as the rest of the code reads them: the two servers under their earlier names, from the new names when those are
   set. Called once where the settings arrive (index.ts), so a site set up under either name keeps working; the new name wins. */
export const named = (env: Env): Env => ({...env, UP_ORIGIN: env.AIOSTREAMS_ORIGIN || env.UP_ORIGIN, AIOM_ORIGIN: env.AIOMETADATA_ORIGIN || env.AIOM_ORIGIN});
/* Fair order for the cron's one-person-a-run steps: whoever was served longest ago first (`last`: when their step was last done for
   them, 0 for never), whatever their hub; ties keep the order given (hub, then who was added first). So on a day with more to do
   than runs, everyone slips a little rather than the last people (and the last hub) being left out every day. */
export const oldestFirst = <T>(items: T[], last: (item: T) => number): T[] => items.map((item, n) => ({item, n, at: last(item)})).sort((a, b) => a.at - b.at || a.n - b.n).map(one => one.item);
/* Whether this is the local test run. What only the tests use (routes in api.ts, the notice stand-in) is closed without it. */
export const TESTING = (env: Env) => env.TEST_WHERE === '1';
/* The site's daily allowance (DAILY_REQUESTS), 0 for unlimited. The daily budget goes by it (requests.ts, budgetOf: no budget, no
   limit), so nothing is assumed here. */
export const allowance = (env: Env) => {const value = Number((env.DAILY_REQUESTS ?? '').trim()); return Number.isInteger(value) && value > 0 ? value : 0;};
/* The plan the site is taken to be on, for the database's warning (reads.ts): the allowance when it is set; unset (or not a whole
   number), the Free plan's FREE_PLAN; 0 set on purpose, nothing (no warning). Never a limit. */
export const FREE_PLAN = 100_000;
export const warnedAt = (env: Env): number => {
  const set = allowance(env); if (set) return set;
  return (env.DAILY_REQUESTS ?? '').trim() === '0' ? 0 : FREE_PLAN;
};
/* The web player's address, '' for none: only an http(s) address is ever handed to a page. */
export const WEB_PLAYER = 'https://web.aiostreams.org';
export const webPlayer = (env: Env) => {const at = (env.WEB_PLAYER ?? WEB_PLAYER).trim().replace(/\/+$/, ''); return /^https?:\/\/\S+$/i.test(at) ? at : '';};
// Where a Jellyfin server of AIOStreams' is, under its own address.
export const MOUNT = '/jellyfin';
/* Each pair's first string made its second, in the order given: a pass over the text for each pair it holds (none for one it does not). */
export const swap = (text: string, pairs: [string, string][]) => {for (const [a, b] of pairs) if (a && text.includes(a)) text = text.split(a).join(b); return text;};
/* The same in one pass over the text, one copy of it in all, not one a pair: an answer can be megabytes (a show's episodes, learned:L-CF-03).
   Where two start at the same place the longer is taken, so it is swap's answer for pairs whose longer firsts come first and whose
   seconds hold no first, as the addresses and ids here never do. */
export function swapAll(text: string, pairs: [string, string][]) {
  const to = new Map<string, string>();
  for (const [a, b] of pairs) if (a && !to.has(a) && text.includes(a)) to.set(a, b);
  const firsts = [...to.keys()].sort((a, b) => b.length - a.length);
  if (firsts.length < 2) return firsts.length ? text.split(firsts[0]).join(to.get(firsts[0])!) : text;
  return text.replace(new RegExp(firsts.map(first => first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), found => to.get(found)!);
}
/* The config id, as the app should see it: the server's id where it names the server, the person's id everywhere else (the id as it
   is, the caller's to swap after these). A session's id is the config id without its dashes. */
export const outwardPairs = (upId: string, jf: string, server: string, info: boolean): [string, string][] => !server || !upId ? [] :
  [[`"ServerId":"${upId}"`, `"ServerId":"${server}"`], ...(info ? [[`"Id":"${upId}"`, `"Id":"${server}"`] as [string, string]] : []), ...(upId.includes('-') ? [[upId.replace(/-/g, ''), jf] as [string, string]] : [])];
export const outward = (text: string, upId: string, jf: string, server: string, info: boolean) => swapAll(text, outwardPairs(upId, jf, server, info));
/* The id of the AIOStreams server at an address, asked for once an hour a running copy. '' when it did not answer. */
const servers = new Map<string, {id: string; at: number}>();
export async function serverIdOf(origin: string) {
  const known = servers.get(origin); if (known && Date.now() - known.at < 3_600_000) return known.id;
  const info = await fetch(`${origin}${MOUNT}/System/Info/Public`, {headers: {accept: 'application/json'}}).then(answer => answer.ok ? answer.json() : null).catch(() => null) as {Id?: string} | null;
  const id = String(info?.Id ?? ''); if (id) servers.set(origin, {id, at: Date.now()}); return id;
}
/* The server id a hub's apps know it by: the first AIOStreams server id it was seen with, kept by hub (rows_cache, SERVER_ID), so it is one
   value through a move of either server, and while AIOStreams does not answer. A hub from before it was kept keeps what its apps
   already have: the id of the server it is on when first asked. '' only until one was ever seen. Read once a running copy. */
const SERVER_ID = 'server-id', frozen = new Map<string, string>();
export async function serverIdFor(env: Env, hub: string): Promise<string> {
  const known = frozen.get(hub); if (known) return known;
  if (frozen.size > 5000) frozen.clear();
  const kept = (await env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(hub, SERVER_ID).first<{items: string}>())?.items;
  if (kept) {frozen.set(hub, kept); return kept;}
  const id = await serverIdOf(env.UP_ORIGIN); if (!id) return '';
  // (Two copies at once: the first one kept is the one.)
  const won = (await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, '#hub', ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET items = rows_cache.items RETURNING items").bind(hub, SERVER_ID, now(), id).first<{items: string}>())?.items || id;
  frozen.set(hub, won); return won;
}
/* What this running copy remembers of server ids, let go (the tests, as a copy just started would be). */
export const forgetServerIds = () => {frozen.clear(); servers.clear();};
export const enc = new TextEncoder(), dec = new TextDecoder();
/* The same settings, pointed at the servers this hub uses. A hub that has not chosen its own uses the site's. */
export const hosted = (env: Env, data: {hostUrl?: string; metaUrl?: string}): Env => ({...env, UP_ORIGIN: data.hostUrl || env.UP_ORIGIN, AIOM_ORIGIN: data.metaUrl || env.AIOM_ORIGIN});
export const now = () => Math.floor(Date.now() / 1000);
/* Not someone who left the hub (api.ts, leave; people.left_at): SQL for a step's look at who is due, `hub` and `person` the outer
   query's columns, named with their table (an unnamed column would be read as the people table's own). The background work passes
   them by while they are away, as src/graph.ts declares (`left`, `back`), and anything of theirs it keeps stays as it is. A row of
   nobody's (the hub's own, '#hub') is never passed by. */
/* Whether someone plays nothing now, as SQL, from their `people` row (`p`) and their group's (`g`, joined by the caller; none, not paused):
   Pause playing, theirs or their group's, or they left the hub. The one rule: an app's seat (front.ts, seatOf), the seat a watch session
   counts for them through (front.ts, seatFor), their kept copies' upkeep (kept.ts, DUE) and the year's notification (year.ts, yearTold)
   read it, so none can drift apart. */
export const pausedSql = (p: string, g: string) => `(${p}.paused OR ${p}.left_at > 0 OR coalesce(json_extract(${g}.data, '$.paused'), 0))`;
/* The same rule for what is read already: their pause, their group's data, parsed (none, not paused), and when they left (`left`). For a
   look that has every person of a hub read already (api.ts, needsNow, for what members are told: members.ts). The page's Needs a look
   has its own copy (src/data.ts, pausedOf: the site cannot load this file), and a test reads all three for every case
   (tests/api.test.mjs), so none can drift apart. */
export const pausedOf = (p: {paused?: number | boolean | null; left?: number | null}, g?: {paused?: unknown} | null) => !!(p.paused || (p.left ?? 0) > 0 || g?.paused);
export const stayed = (hub: string, person: string) => `NOT EXISTS (SELECT 1 FROM people away WHERE away.hub = ${hub} AND away.id = ${person} AND away.left_at > 0)`;
/* How often the background work runs, in milliseconds (index.ts): every minute with RUN_EVERY_MINUTE on, else every five. The schedule
   (wrangler.jsonc) is every minute either way: with the setting off, a run between the fifth minutes ends at once, after one read
   (index.ts: whether any app failed lately, failover.ts). */
export const FIVE_MINUTES = 300_000, ONE_MINUTE = 60_000;
export const everyMinute = (env: Env) => ['on', '1', 'true'].includes((env.RUN_EVERY_MINUTE ?? '').trim().toLowerCase());
export const runEvery = (env: Env) => everyMinute(env) ? ONE_MINUTE : FIVE_MINUTES;
/* Whether the run at `time` is the first of its `period` (from `offset` into it) when runs come every `every` (all in milliseconds): true
   in one run a period at either pace, so an hourly or half-hourly gate fires as often an hour whether runs come every minute or every five. */
export const firstIn = (time: number, period: number, every: number, offset = 0) => ((time - offset) % period + period) % period < every;
/* Steps of the background run that threw when last tried (runs, by `failed:` and the step: index.ts): when, and how many times in a
   row. Such a step is passed over for RESTS seconds, by how many. */
export const FAILED = 'failed:', RESTS = [0, 600, 1800, 3600, 10800, 21600];
/* How the background work and Trakt's wait went each UTC day, for Background work (api.ts): a row a day each in `runs`, kept a week.
   USED + day: `count`, the runs in which some step had work (it took the run, or threw); `since`, the runs made that day. WAITED + day:
   `count`, the seconds Trakt's waits held this copy that day (trakt.ts, hold: only what each wait added past the one before). */
export const USED = 'used:', WAITED = 'trakt-waited:', KEEP_DAYS = 7;
/* Which step took each run, by UTC day, for Background work's "Yesterday's runs" and whether the work someone waits on kept up (index.ts;
   owner, 25 Dec: learned:D-ST-3). TOOK + day + ':' + step: `count`, the runs that step took (it had work, or threw); `since`, how many
   of those it threw in; `until`, the longest its work had waited for a run that day, in seconds, for a time-sensitive step (steps.ts,
   `late`). A time-sensitive step's spare work (SPARE) is counted apart, as its step with ':spare' after it. Kept a week, as USED.
   IDLE_AT: when each time-sensitive step was last tried and had nothing waiting (or rested after a fault, or did only spare work), one row
   for the whole copy (rows_cache '#site' '#hub', by step, unix seconds): the work it takes a run for came after that, so what it waited
   for a run is the time since, less the one run anything waits for. SPARE: what a step answers for a run it took with work nobody
   waits on. */
export const TOOK = 'took:', IDLE_AT = 'steps-idle', SPARE = 'spare';
/* What a time-sensitive step answers for a run it took (index.ts), when it knows when the work it did came due: that moment (unix
   seconds), never before the day's `hour` (UTC) at `time` (seconds); with none known (`since` 0), true. How long it waited for a run is
   then counted from it, not from when the step last had nothing waiting, which for a step late in the list can be long before.
   (learned:D-ST-3) */
export const dueSince = (since: number, hour: number, time: number): number | true => since > 0 ? Math.max(since, Math.floor(time / 86_400) * 86_400 + hour * 3600) : true;
export const dayOf = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10);
/* A title whose file runs longer than its listing (a cartoon episode listed at 11 minutes whose file holds two segments). The
   listed length comes from the server once (front.ts, note); a report whose position passes it by more than 30 seconds, or 5% of
   it for anything longer than ten minutes, says the listing is wrong for this title: plays.over then keeps the furthest second
   any report reached (per hub, person and title), and Activity no longer cuts its parts off at the listed length (api.ts, shown).
   Such a title is finished by where earlier sittings got to, never by its share of the listed length: a sitting counts as
   finished from 95% of the furthest point reached before it began (sittings.reached), or when an app ticked it as watched.
   The limits, plainly: the hub only learns a file is longer once someone plays past the listed end, so before that a stop between
   80% (FINISHED_AT) and 100% of the listed length still reads as finished; the first sitting to pass the listed length cannot know where the
   end is, so it reads as stopped; and the furthest point reached is not always the end, so a sitting that gets as far as an
   earlier one that was given up partway reads as finished too. */
export const pastListed = (length: number, at: number) => length > 0 && at > length + Math.max(30, length * 0.05);
/* What went wrong, for the log: never an address, a key in one, or anyone's id. */
export const plain = (error: unknown) => String((error as {message?: unknown} | null)?.message ?? error ?? '').replace(/https?:\/\/\S+/g, 'a link').replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, 'an id').slice(0, 200);
/* Work done after the answer, which must never fail the request: what goes wrong in it is logged by what was being done, and
   nothing that says for whom. loggedOn: with the kind of request it came with (routeOf, worked out only when a line is written). */
export const logged = (what: string, work: Promise<unknown>) => work.catch(error => console.error(what, plain(error)));
export const loggedOn = (what: string, work: Promise<unknown>, path: string) => work.catch(error => console.error(what, routeOf(path), plain(error)));
/* Which kind of request an error line came with, for reading the log (learned:L-CF-03: on 7 Dec the lines said "front" and nothing
   more, and which route failed had to be worked out from the request log by the second). Always one of the words here, never anything
   of the path itself: no id, hub code, token or address. `path`: a player app's, after /h/<code> (front.ts), or the site's own
   (/api/…: 'api:' and its first part, the API's own words; index.ts, api.ts). */
const PLAYER_ROUTES: [RegExp, string][] = [
  // A title's details or its versions (front.ts, VERSIONS): ids are hex, the lists under /Items (Latest, Resume…) are words.
  [/^\/(users\/[^/]+\/)?items\/[0-9a-f-]{20,}(\/playbackinfo|\/mediasources)?$/, 'versions'], [/\/images(\/|$)/, 'images'],
  [/\/subtitles\//, 'subtitles'], [/^\/(videos|audio)\//, 'stream'], [/^\/(users\/[^/]+\/)?items(\/|$)/, 'items'],
  [/^\/shows\/[^/]+\/episodes/, 'episodes'], [/^\/shows\/[^/]+\/seasons/, 'seasons'], [/^\/sessions\/playing/, 'reports'],
  [/^\/(users\/[^/]+\/)?(played|favorite)items|^\/user(played|favorite)items/, 'marks']];
const PLAYER_WORDS = new Set(['users', 'items', 'shows', 'sessions', 'system', 'branding', 'displaypreferences', 'userviews', 'useritems', 'library',
  'livetv', 'search', 'genres', 'studios', 'persons', 'artists', 'movies', 'collections', 'playlists', 'localization', 'mediasegments',
  'playback', 'quickconnect', 'startup', 'plugins', 'socket', 'aiostreams', 'web']);
export const API_WORDS = new Set(['__look', '__report-stops', 'account', 'activity', 'backup', 'firstrows', 'groups', 'host', 'hub', 'join', 'keys', 'lists',
  'manifest', 'notice', 'open', 'passkey', 'people', 'previews', 'push', 'quick', 'restore', 'rows', 'services', 'signin', 'signout',
  'signup', 'state', 'streams', 'sync', 'together', 'trakt', 'uptime', 'circles', 'circle-order', 'avatars', 'addon-name', 'sources']);
export function routeOf(path: string): string {
  const lower = path.toLowerCase();
  if (lower.startsWith('/api/')) {const first = lower.split('/')[2]; return `api:${API_WORDS.has(first) ? first : 'other'}`;}
  for (const [route, name] of PLAYER_ROUTES) if (route.test(lower)) return name;
  const first = lower.split('/')[1] ?? '';
  return PLAYER_WORDS.has(first) ? first : 'other';
}
/* What one request may keep for the next ones in a running copy of the Worker, and what it may not (learned:L-CF-03): a promise is the
   request's that made it, and once that request is cut off (at its CPU or memory limit) one still pending rejects in every other
   request ("This promise was created by a request that has since ended, so it can never settle") or never settles; nor does any
   `.then` or `.finally` of its own run that would have tidied up after it. So what is kept is an answer once it came. A promise
   another request may have begun (several asking the same at once, one call) is waited for through borrowed: `wait` ms at most,
   {value} when it came, undefined when it failed or did not come in time, and the request does the work itself. */
export function borrowed<T>(work: Promise<T>, wait: number): Promise<{value: T} | undefined> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const late = new Promise<undefined>(done => {timer = setTimeout(() => done(undefined), Math.max(0, wait));});
  return Promise.race([work.then(value => ({value}), () => undefined), late]).finally(() => clearTimeout(timer));
}
// (A chunk at a time: spread whole, a large value, a backup's page, is more arguments than a call takes.)
export const b64 = (bytes: Uint8Array) => {let text = ''; for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000)); return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');};
export const unb64 = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export const hex = (bytes: Uint8Array) => [...bytes].map(n => n.toString(16).padStart(2, '0')).join('');
export const random = (bytes: number) => crypto.getRandomValues(new Uint8Array(bytes));
export const sha = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text))));
/* Runs jobs at most `most` at a time and answers in the jobs' own order. After a job throws, no new one starts; the ones already
   running finish, then the first error is thrown, so nothing is left half-done in the background. */
export async function inTurn<T>(jobs: (() => Promise<T>)[], most: number): Promise<T[]> {
  const out: T[] = new Array(jobs.length); let next = 0, failed: {error: unknown} | null = null;
  await Promise.all(Array.from({length: Math.min(most, jobs.length)}, async () => {
    while (next < jobs.length && !failed) {const at = next++; try {out[at] = await jobs[at]();} catch (error) {failed ??= {error};}}
  }));
  if (failed) throw (failed as {error: unknown}).error;
  return out;
}
/* Lets at most `most` pieces of work handed to it run at once; the rest wait their turn, first come first served. */
export function gate(most: number) {
  let busy = 0; const waiting: (() => void)[] = [];
  return async <T>(work: () => Promise<T>): Promise<T> => {
    if (busy >= most) await new Promise<void>(go => waiting.push(go)); else busy++;
    try {return await work();} finally {const next = waiting.shift(); if (next) next(); else busy--;}
  };
}
/* Compares without leaking where two strings differ. */
export async function same(a: string, b: string) {
  const [x, y] = await Promise.all([sha(a), sha(b)]); let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i); return diff === 0;
}

/* Manager passwords: salted and stretched. The cost is stored with each hash so it can be raised later. */
const ITERATIONS = 50_000; // measured on the live Worker: 100,000 costs 15-20 ms of processing, over the free plan's 10 ms
async function stretch(password: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt, iterations}, material, 256)));
}
export async function hashPassword(password: string) {const salt = random(16); return `pbkdf2.${ITERATIONS}.${b64(salt)}.${await stretch(password, salt, ITERATIONS)}`;}
export async function checkPassword(password: string, stored: string) {
  const [kind, iterations, salt, hash] = stored.split('.');
  if (kind !== 'pbkdf2' || !hash) return false;
  return same(await stretch(password, unb64(salt), Number(iterations)), hash);
}

/* The vault: every stored secret is encrypted, and tied to the place it was stored for so it cannot be moved to another record. */
/* (The key is kept once made, never its making: a request cut off while making it would leave every later secret read of this running
   copy waiting on it. learned:L-CF-03) */
let vault: {key: CryptoKey; of: string} | undefined;
async function vaultKey(env: Env) {
  if (!env.VAULT_KEY) throw new Error('VAULT_KEY is not set');
  if (vault?.of === env.VAULT_KEY) return vault.key;
  const of = env.VAULT_KEY, key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(of)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  vault = {key, of}; return key;
}
/* Bytes sealed as they are (the IV, then what was sealed), for what is kept as bytes: a copy of someone's history (history.ts). */
export async function sealBytes(env: Env, where: string, bytes: Uint8Array) {
  const iv = random(12), data = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: enc.encode(where)}, await vaultKey(env), bytes));
  const out = new Uint8Array(12 + data.length); out.set(iv); out.set(data, 12); return out;
}
export async function unsealBytes(env: Env, where: string, raw: Uint8Array): Promise<Uint8Array | null> {
  try {return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(where)}, await vaultKey(env), raw.subarray(12)));} catch {return null;}
}
export const seal = async (env: Env, where: string, value: unknown) => 'v1.' + b64(await sealBytes(env, where, enc.encode(JSON.stringify(value))));
export async function unseal<T>(env: Env, where: string, text: string | null | undefined): Promise<T | null> {
  if (!text?.startsWith('v1.')) return null;
  try {const opened = await unsealBytes(env, where, unb64(text.slice(3))); return opened ? JSON.parse(dec.decode(opened)) : null;} catch {return null;}
}
export const getSecret = async <T>(env: Env, hub: string, owner: string, kind: string) =>
  unseal<T>(env, `${hub}/${owner}/${kind}`, (await env.DB.prepare('SELECT value FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, kind).first<{value: string}>())?.value);
export const putSecret = async (env: Env, hub: string, owner: string, kind: string, value: unknown) =>
  env.DB.prepare('INSERT INTO secrets (hub, owner, kind, value) VALUES (?, ?, ?, ?) ON CONFLICT (hub, owner, kind) DO UPDATE SET value = excluded.value').bind(hub, owner, kind, await seal(env, `${hub}/${owner}/${kind}`, value));

/* A stamp only this site can make. Used to prove a hub code was issued by the site and not made up by whoever is asking. */
export async function stamp(env: Env, text: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(`stamp:${env.VAULT_KEY}`), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return b64(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))));
}
/* Wrong guesses: a handful per name and a larger number per address, then a wait. Only failures are written. */
const WINDOW = 600;
export async function blocked(env: Env, keys: [string, number][]) {
  const rows = await env.DB.prepare(`SELECT key, count FROM attempts WHERE reset > ? AND key IN (${keys.map(() => '?').join(',')})`).bind(now(), ...keys.map(([key]) => key)).all<{key: string; count: number}>();
  return rows.results.some(row => row.count >= (keys.find(([key]) => key === row.key)?.[1] ?? 0));
}
export const failed = (env: Env, keys: [string, number][]) => env.DB.batch(keys.map(([key]) => env.DB.prepare(
  'INSERT INTO attempts (key, count, reset) VALUES (?1, 1, ?2 + ?3) ON CONFLICT (key) DO UPDATE SET count = CASE WHEN reset <= ?2 THEN 1 ELSE count + 1 END, reset = CASE WHEN reset <= ?2 THEN ?2 + ?3 ELSE reset END').bind(key, now(), WINDOW)));
/* The fence for every wrong guess from one address, whatever it was for: 40 in WINDOW. */
export const fence = (request: Request): [string, number] => [`ip:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 40];
export const guesses = (request: Request, name: string): [string, number][] => [[name, 8], fence(request)];

/* Sign-in details people can type on a TV remote, from words easy to say and spell (WORDS, src/backup.ts: a backup's passphrase is offered
   from them too). */
const pick = (count: number) => {const span = Math.floor(0x100000000 / count) * count, box = new Uint32Array(1); do crypto.getRandomValues(box); while (box[0] >= span); return box[0] % count;};
export const newPassword = () => `${WORDS[pick(WORDS.length)]}-${WORDS[pick(WORDS.length)]}-${WORDS[pick(WORDS.length)]}-${10 + pick(90)}`;
/* Recovery codes are words only, so they do not look like (or get mixed up with) a player password. */
export const newRecoveryCode = () => Array.from({length: 4}, () => WORDS[pick(WORDS.length)]).join('-');
export const newPin = () => String(pick(1_000_000)).padStart(6, '0');
export const newToken = (prefix: string) => prefix + b64(random(24));
export const newId = () => hex(random(16));
// A short code: a hub's, or a new person's or circle's id (learned:D-PE-14). The one maker of them: worker/keys.ts.
export const newCode = () => newKey();
