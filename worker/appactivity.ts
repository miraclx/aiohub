/* An AIOStreams app's Activity page, answered by the hub from its own history (learned:D-AC-6): the same sittings, unreported plays and
   downloads, by the same rules, as the hub's Activity shows the person (sittings.ts, api.ts), so the app and the site never say
   different things. Only ever the person signed in: never anyone else's history, nor anyone else on the list of people or of what is
   playing. The app's routes and what each answers (AIOStreams' Jellyfin extensions, `history`; the app 0.33.0 read 31 Dec):
   - GET /AIOStreams/Activity (the page asks every 15 seconds while it is open): the person alone under `users`, with their counts, and
     what they are playing now under `sessions`. One batch of small reads; the counts are kept COUNTED_FOR per running copy.
   - GET /AIOStreams/History: a page of what they watched, newest first, each title once, at its latest watch (pages).
   - GET /AIOStreams/History/Export: all of it, as one file (exported).
   - POST /AIOStreams/History/Clear: with the titles named (Remove from history), each goes as Not me takes a play (front.ts,
     forgetTitle); a whole history is refused, in words (owner, 31 Dec: learned:D-AC-7).
   "Everything" and "Played here" (the app's `source=local`): AIOStreams' "here" is its own server, against plays read from a tracker. Here
   every play an app reports is the hub's, so "here" is what was played through the hub, heard or read (an unreported play), and what
   "Everything" adds is what the hub knows only as downloaded: taken away, and played, if at all, out of its sight. Trakt's and MDBList's
   history are not in it: the hub's Activity does not show them either (they are in Recently Watched). */
import type {Heard} from '../src/data';
import {PAUSED_HEARD, heardNow, movedOn} from '../src/data';
import {DONE, PLAYED, PLAYED_ON, interestRule} from './rows';
import {WEEK, finishedIn, readSittings, shown} from './sittings';
import {unpacked} from './here';
import {canonical} from './versions';
import type {Env} from './util';

export const APP_ACTIVITY = '/aiostreams/activity', APP_HISTORY = '/aiostreams/history', APP_EXPORT = '/aiostreams/history/export', APP_CLEAR = '/aiostreams/history/clear';
/* Who is asking, as their app knows them: `jf` their user id there, `name` as they are called, `avatar` their picture's address. */
export interface Asker {hub: string; person: string; jf: string; name: string; avatar: string}
/* What a circle's TV (no one picked yet) is answered on these routes: nobody's history, in the shapes the app reads. */
export function nobodys(lower: string, time = Date.now()) {
  if (lower === APP_ACTIVITY) return {users: [], sessions: []};
  if (lower === APP_HISTORY) return {items: [], cursor: null};
  if (lower === APP_EXPORT) return {exportedAt: new Date(time).toISOString(), users: [], rows: []};
  return null;
}
/* Whether the app asked for this person's own history: no user named, or their own id, in any case, with dashes or without. */
export const ownAsked = (asked: string | null, jf: string) => !asked || asked.replace(/-/g, '').toLowerCase() === jf.replace(/-/g, '').toLowerCase();

/* ---------- a title as the app shows it ---------- */
/* A title as Jellyfin's apps read one (a BaseItemDto), from what the hub keeps of it (plays: its name, its detail as "Season 2 ·
   Episode 4" or "Movie", and the id it is pictured by, `art`: a show's for an episode). Its picture is asked of the hub as any app's
   is, by the title's id (or the show's), under a tag of the hub's own: the app asks for a picture only with one. */
const TAG = 'aiohub';
function itemOf(id: string, title: string, detail: string, art: string, duration: number) {
  const season = /Season (\d+)/.exec(detail), episode = /Episode (\d+)/.exec(detail), length = duration > 0 ? {RunTimeTicks: duration * 1e7} : {};
  if (kindOf(id, detail) === 'movie') return {Id: id, Name: title, Type: 'Movie', ...length, ImageTags: {Primary: TAG}};
  // (An episode's own name is not kept: its words in the detail other than its numbers, where there are any.)
  const own = detail.split(' · ').filter(part => !/^(Season|Episode) \d+$/.test(part)).join(' · ');
  return {Id: id, Name: own || (episode ? `Episode ${episode[1]}` : title), Type: 'Episode', SeriesName: title, ...(art && art !== id ? {SeriesId: art, SeriesPrimaryImageTag: TAG} : {}),
    ...(season ? {ParentIndexNumber: Number(season[1])} : {}), ...(episode ? {IndexNumber: Number(episode[1])} : {}), ...length, ImageTags: {Primary: TAG}};
}
/* A film or an episode: by its id where AIOMetadata packed it (here.ts: an episode's kind is 4), else by its detail. */
function kindOf(id: string, detail: string): 'movie' | 'episode' {
  const hex = id.replace(/-/g, '');
  if (/^a1[0-9a-f]{30}$/i.test(hex)) return parseInt(hex.slice(2, 3), 16) === 4 ? 'episode' : 'movie';
  return /(^|· )(Season|Episode) \d+/.test(detail) ? 'episode' : 'movie';
}
const keyOf = (id: string) => canonical(id).toLowerCase().replace(/-/g, '');

/* ---------- the page's header: the person, and what they play now ---------- */
/* Their counts (the app shows them by each person's name, when it lists more than one): titles finished here (rows.ts, DONE: the hub's
   one meaning of watched), of them films and episodes, titles started and not finished, and when they last played anything. Read from
   their plays (one a title, kept for good), so kept COUNTED_FOR per running copy, by hub and person: the page asks every 15 seconds. */
const COUNTED_FOR = 600_000, counted = new Map<string, {at: number; counts: Counts}>();
// (Forgotten when this copy takes titles off their history: Remove from history.)
export const forgetCounts = (hub: string, person: string) => counted.delete(`${hub}/${person}`);
interface Counts {played: number; movies: number; episodes: number; inProgress: number; favorites: number; lastAt: number | null}
const COUNTS = `SELECT coalesce(sum(done), 0) AS played, coalesce(sum(done AND movie), 0) AS movies, coalesce(sum(done AND NOT movie), 0) AS episodes, coalesce(sum(NOT done AND position > 0), 0) AS inProgress, max(updated) AS lastAt
  FROM (SELECT ${DONE} AS done, detail = 'Movie' AS movie, position, updated FROM plays WHERE hub = ?1 AND person = ?2 AND unwatched = 0)`;
/* What they are playing now: their sittings on now by the hub's one meaning of it (src/data.ts, heardNow, with movedOn; learned:D-ON-1),
   as Activity's Watching now has them, the latest on each screen. Read from the last PAUSED_HEARD seconds alone: a sitting that could
   have moved one of those on was heard within them too. */
const NOW_PLAYING = `SELECT s.person, s.item, s.started, s.device, s.position, s.playing, s.paused, s.updated, s.played, s.undone, p.title, p.detail, p.art, p.duration
  FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item WHERE s.hub = ?1 AND s.person = ?2 AND s.updated > ?3 AND s.cut = 0 ORDER BY s.updated DESC LIMIT 20`;
export async function activity(env: Env, who: Asker, time = Math.floor(Date.now() / 1000)) {
  const key = `${who.hub}/${who.person}`, known = counted.get(key), fresh = known && Date.now() - known.at < COUNTED_FOR ? known.counts : null;
  const reads = [env.DB.prepare(NOW_PLAYING).bind(who.hub, who.person, time - PAUSED_HEARD), env.DB.prepare('SELECT EXISTS (SELECT 1 FROM person_pins WHERE hub = ?1 AND person = ?2) AS pin').bind(who.hub, who.person), ...(fresh ? [] : [env.DB.prepare(COUNTS).bind(who.hub, who.person)])];
  const [playing, pin, read] = await env.DB.batch(reads);
  const counts: Counts = fresh ?? (() => {const row = (read.results[0] ?? {}) as Partial<Counts>; return {played: Number(row.played) || 0, movies: Number(row.movies) || 0, episodes: Number(row.episodes) || 0, inProgress: Number(row.inProgress) || 0, favorites: 0, lastAt: row.lastAt ? Number(row.lastAt) * 1000 : null};})();
  if (!fresh) {if (counted.size > 2000) counted.clear(); counted.set(key, {at: Date.now(), counts});}
  type Row = Heard & {position: number; title: string; detail: string; art: string; duration: number};
  const on = movedOn(playing.results as unknown as Row[]).filter(row => heardNow(row, time)), screens = new Set<string>();
  const sessions = on.filter(row => !screens.has(row.device) && !!screens.add(row.device)).map(row => {
    const [app, ...name] = row.device.split(' · ');
    return {Id: `aiohub-${row.started}-${keyOf(row.item).slice(0, 24)}`, UserId: who.jf, UserName: who.name, Client: app || 'An app', DeviceName: name.join(' · ') || app || 'An app', IsActive: true, SupportsRemoteControl: false, SupportsMediaControl: false,
      LastActivityDate: new Date(row.updated * 1000).toISOString(), NowPlayingItem: itemOf(row.item, row.title, row.detail, row.art, row.duration), PlayState: {PositionTicks: row.position * 1e7, IsPaused: !!row.paused, CanSeek: false}};
  });
  return {users: [{user: {Id: who.jf, Name: who.name, aiostreams: {profile: who.person, owner: false}}, avatar: who.avatar, hidden: false, locked: !!(pin.results[0] as {pin?: number} | undefined)?.pin, historyOf: who.jf, counts}], sessions};
}

/* ---------- what they watched, a page at a time ---------- */
/* An entry as the app reads one: a title, at its latest watch. */
export interface Entry {userId: string; itemKey: string; kind: 'movie' | 'episode'; played: boolean; playCount: number; positionMs: number; durationMs: number; favorite: boolean; lastPlayedAt: number | null; sortAt: number; origin: 'local' | 'import'; tracker: string | null; item: ReturnType<typeof itemOf>}
/* What a downloaded title says beside it, where the app names the tracker a play was read from. */
export const DOWNLOADED = 'Downloaded';
/* A page is a week, as Activity's is (learned:D-AC-1), and its cursor where the next one ends: the newest moment of theirs before it, so
   weeks with nothing are passed over. A week whose titles were all watched again later says nothing; up to WEEKS_A_PAGE weeks are read
   for one page so the app is seldom handed an empty one. Each title is listed once, where its latest watch puts it, as AIOStreams lists
   it: on Activity it is a line each time it was watched.
   - Its watches: the sittings Activity shows (sittings.ts, shown) other than a title marked unwatched (`undone`), at when each was last
     heard; and the plays an app did not report (rows.ts, interestRule and PLAYED), at when their file was first read, as Activity places
     them. With none, a title downloaded (the rest of interestRule) is listed at when it was, in Everything alone, said as downloaded
     (`origin` 'import', `tracker` DOWNLOADED).
   - Watched: a sitting finished it (sittings.ts, finishedIn) since it was last marked unwatched; `playCount`, how many did, of those
     kept (half a year: forget.ts). A title marked unwatched since its latest watch is left out, as AIOStreams leaves one out that is
     neither watched nor started.
   - Where it got to: its latest sitting's place, and its length as listed (as far as it is known to run, for one that runs longer). An
     unreported play's place is how long its file was read, which is all Activity says of it ("watched about 40 min").
   Cost: a week is Activity's three reads for one person (the week's sittings, its unreported plays and downloads, the moment before it),
   and two by the titles it found (their sittings, and their later file reads), each by its key. */
const WEEKS_A_PAGE = 4, EXPORT_WEEKS = 30;
type Sat = {item: string; started: number; updated: number; position: number; parts: string | null; playing: number; paused: number; undone: number; reached: number; duration: number; over: number; title: string; detail: string; art: string};
type Fetched = {item: string; at: number; last: number; title: string | null; detail: string | null; art: string | null; played: number; after: number; after_at: number};
const FETCHED = (scope: string, fresh: string) => `SELECT f.item, f.at, f.last, f.title, f.detail, f.art, ${PLAYED} AS played, ${PLAYED_ON} AS after, f.after_at FROM fetches f WHERE f.hub = ?1 AND f.person = ?2 AND ${scope} AND f.title IS NOT NULL AND ${interestRule(fresh)}`;
async function week(env: Env, who: Asker, to: number, time: number): Promise<{entries: Entry[]; older: number | null}> {
  const from = to - WEEK, upto = to < time ? to : Number.MAX_SAFE_INTEGER;
  const [sat, [fetched, before]] = await Promise.all([readSittings(env, who.hub, time, to, {people: [who.person], groups: []}), env.DB.batch([
    env.DB.prepare(`${FETCHED('f.at > ?3 AND f.at <= ?4', '?5')} ORDER BY f.at DESC LIMIT 200`).bind(who.hub, who.person, from, upto, time - 120),
    env.DB.prepare(`SELECT max(at) AS older FROM (SELECT max(+updated) AS at FROM sittings WHERE hub = ?1 AND +updated <= ?2 AND person = ?3 UNION ALL SELECT max(at) FROM fetches WHERE hub = ?1 AND at <= ?2 AND title IS NOT NULL AND person = ?3)`).bind(who.hub, from, who.person)])]);
  const older = Number((before.results[0] as {older?: number | null} | undefined)?.older) || null;
  // The titles this week found: by its sittings shown, and its unreported plays and downloads.
  const found = new Map<string, string>();
  for (const row of sat as unknown as Sat[]) if (shown(row, time) && !row.undone) found.set(keyOf(row.item), row.item);
  for (const row of fetched.results as Fetched[]) if (!found.has(keyOf(row.item))) found.set(keyOf(row.item), canonical(row.item));
  if (!found.size) return {entries: [], older};
  // Everything kept of them: every sitting, and every file read of them since this week began (a later one places the title later).
  const ids = JSON.stringify([...new Set([...found.values()])]), keys = JSON.stringify([...found.keys()]);
  const [all, later] = await env.DB.batch([
    env.DB.prepare(`SELECT s.item, s.started, s.updated, s.position, s.parts, s.playing, s.paused, s.undone, s.reached, p.duration, p.over, p.title, p.detail, p.art FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
      WHERE s.hub = ?1 AND s.person = ?2 AND s.item IN (SELECT value FROM json_each(?3))`).bind(who.hub, who.person, ids),
    env.DB.prepare(FETCHED('f.item IN (SELECT value FROM json_each(?3)) AND f.at > ?4', '?5')).bind(who.hub, who.person, keys, from, time - 120)]);
  const sittingsOf = new Map<string, Sat[]>(), readsOf = new Map<string, Fetched[]>();
  for (const row of all.results as Sat[]) {const key = keyOf(row.item); sittingsOf.set(key, [...(sittingsOf.get(key) ?? []), row]);}
  for (const row of [...fetched.results as Fetched[], ...later.results as Fetched[]]) {const key = keyOf(row.item), had = readsOf.get(key) ?? []; if (!had.some(one => one.at === row.at && one.item === row.item)) readsOf.set(key, [...had, row]);}
  const entries: Entry[] = [];
  for (const [key, id] of found) {
    const sittings = (sittingsOf.get(key) ?? []).filter(row => shown(row, time)).sort((a, b) => a.updated - b.updated), reads = readsOf.get(key) ?? [];
    const watches = sittings.filter(row => !row.undone), plays = reads.filter(row => row.played), downloads = reads.filter(row => !row.played);
    const undoneAt = Math.max(0, ...sittings.filter(row => row.undone).map(row => row.updated));
    const playAt = Math.max(0, ...watches.map(row => row.updated), ...plays.map(row => row.at)), place = playAt || Math.max(0, ...downloads.map(row => row.at));
    // Listed where its latest watch puts it: on this page only if that is in this week; and not once marked unwatched since.
    if (!(place > from && place <= upto) || (undoneAt && undoneAt >= playAt)) continue;
    const latest = watches[watches.length - 1], read = [...plays].sort((a, b) => b.at - a.at)[0], named = latest ?? read ?? [...downloads].sort((a, b) => b.at - a.at)[0];
    const title = named.title ?? '', detail = named.detail ?? '', art = named.art ?? '';
    const since = watches.filter(row => row.updated > undoneAt), finishes = since.filter(row => finishedIn(row)).length;
    const length = latest ? Math.max(latest.duration, latest.over) : 0, heard = Math.max(latest?.updated ?? 0, read?.last ?? 0);
    const base = {userId: who.jf, itemKey: id, kind: kindOf(id, detail), favorite: false, sortAt: place * 1000, item: itemOf(id, title, detail, art, latest?.duration ?? 0)};
    if (latest) entries.push({...base, played: finishes > 0, playCount: finishes, positionMs: latest.position * 1000, durationMs: length * 1000, lastPlayedAt: heard * 1000, origin: 'local', tracker: null});
    else if (read) entries.push({...base, played: false, playCount: 0, positionMs: Math.max(0, read.last - (read.after ? read.after_at : read.at)) * 1000, durationMs: 0, lastPlayedAt: read.last * 1000, origin: 'local', tracker: null});
    else entries.push({...base, played: false, playCount: 0, positionMs: 0, durationMs: 0, lastPlayedAt: null, origin: 'import', tracker: DOWNLOADED});
  }
  return {entries: entries.sort((a, b) => b.sortAt - a.sortAt || (a.itemKey < b.itemKey ? 1 : -1)), older};
}
/* A page of the app's History: the week to `cursor` (none: the week to now), and the cursor of the next one, none once nothing older is
   kept. `local`: Played here, which leaves out what is only downloaded. */
export async function pages(env: Env, who: Asker, cursor: string | null, local: boolean, time = Math.floor(Date.now() / 1000)) {
  const asked = /^\d{1,12}$/.test(cursor ?? '') ? Number(cursor) : 0;
  let to = asked > 0 && asked < time ? asked : time, items: Entry[] = [], next: number | null = null;
  for (let n = 0; n < WEEKS_A_PAGE; n++) {
    const got = await week(env, who, to, time);
    items = got.entries.filter(entry => !local || entry.origin === 'local'); next = got.older;
    if (items.length || !next) break;
    to = next;
  }
  return {items, cursor: next ? String(next) : null};
}
/* Everything kept of theirs, as AIOStreams exports a history: who it is of, then a row a title (in Everything, newest first), with its
   IMDb or TMDB id where the hub knows it. At most EXPORT_WEEKS weeks with anything in them: half a year is kept. */
export async function exported(env: Env, who: Asker, time = Math.floor(Date.now() / 1000)) {
  const rows: Record<string, unknown>[] = [];
  let to = time;
  for (let n = 0; n < EXPORT_WEEKS; n++) {
    const got = await week(env, who, to, time);
    for (const entry of got.entries) {
      const known = unpacked(entry.itemKey), item = entry.item as {Name?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number};
      rows.push({profile: who.person, itemKey: entry.itemKey, kind: entry.kind, type: known?.type ?? null, id: known?.id ?? null, season: item.ParentIndexNumber ?? null, episode: item.IndexNumber ?? null,
        title: item.SeriesName ?? item.Name ?? '', played: entry.played, playCount: entry.playCount, positionMs: entry.positionMs, durationMs: entry.durationMs, favorite: entry.favorite,
        lastPlayedAt: entry.lastPlayedAt ? new Date(entry.lastPlayedAt).toISOString() : null, sortAt: new Date(entry.sortAt).toISOString(), origin: entry.origin, tracker: entry.tracker});
    }
    if (!got.older) break;
    to = got.older;
  }
  return {exportedAt: new Date(time * 1000).toISOString(), users: [{id: who.jf, profile: who.person, name: who.name}], rows};
}
