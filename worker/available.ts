/* "<title> Is Now Available" (learned:D-NT-3): one notification to a person when a film on their watchlist, not out to watch at home when
   the hub first saw it there, can be played. Films only: a show's new episodes are its tracker's to tell (learned:D-NT-2).
   - What "can be played" means here is what the person's own apps would find: since 20 Dec every Streams setup leaves out a film's
     results until TMDB lists a home release (digital, disc or TV) anywhere, or a year has passed since it came out (learned:D-VR-1). So
     its ready day is that home day, or a year after its first day where TMDB lists none yet; a film TMDB lists no dates for at all is
     never held back by the filter, so it is never waited for.
   - A film whose ready day had passed when the hub first saw it on their watchlist is not waited for: it was out already, findable or
     not. One whose day had not come is waited for. On or after the day, one look-up a day through their own streams address, as their
     apps make it (streams.ts): at least one version with a link, and they are told, once; none yet, the next day again, for WAIT_MOST
     days after the day at most (a film our sources never get, a streaming exclusive, stops costing anything then). Before the day,
     nothing is looked up.
   - Each person's films are kept by hub and person (rows_cache, AVAILABLE; never by a bare id): for each, its name, TMDB id, ready day,
     whether it is waited for, the last look-up and when they were told. A film that left their watchlist goes (only from a read of both
     lists that came back whole: rows.ts, watchlistFilms).
   - One person a run, once a day each, the one looked at longest ago first, whatever their hub; only people with notifications on at a
     device (pushes) whose hub has a TMDB key, never while they or their group are paused or after they left (util.ts, pausedSql).
     Sent only to their devices with "A film you saved is out" on (src/data.ts, MEMBER_KINDS: 'available').
   Cost: per person a day, their watchlist pages as their Watchlist row reads them (kept; a page is read again only once old), TMDB for
   each film it does not know yet or waits for (kept per hub a day, with every other TMDB answer: source.ts), and one stream look-up a
   day per film whose day has come and that is not found yet. With 108 films on four watchlists (20 Dec), about 14 waited for, so a
   handful of look-ups a day at most, and none on most days. */
import type {Env} from './util';
import {dueSince, getSecret, now, pausedSql, plain} from './util';
import {FIND_OF, answered, askFor, found, readAhead} from './foryou';
import type {Ask} from './foryou';
import {HOME_OF, homeOf} from './ahead';
import type {Home} from './ahead';
import {watchlistFilms} from './rows';
import type {Item} from './rows';
import {pushTo} from './push';
import type {Note} from './push';
import {STREAMS, streams} from './streams';
import type {Streamed} from './streams';

export const AVAILABLE = 'available', AVAILABLE_KIND = 'available';
const DAY = 86400, YEAR = 365 * DAY, WAIT_MOST = 60, CALLS = 25, LISTED = 200, HUB = '#hub';
/* One film of theirs: `t` its name, `m` its TMDB id (0: TMDB has none), `r` its ready day (unix seconds; 0 not known yet), `w` waited for,
   `k` the last look-up, `s` when they were told. */
export interface Waiting {t: string; m: number; r: number; w?: 1; k?: number; s?: number}
/* What is kept of a person: their films, by the watchlist's id for each, and how many they were told of in all (`n`). */
export interface Kept {f: Record<string, Waiting>; n: number}
const readKept = (text: string | null | undefined): Kept => {try {const kept = JSON.parse(text ?? '') as Partial<Kept>; return {f: kept.f ?? {}, n: kept.n ?? 0};} catch {return {f: {}, n: 0};}};
const dayAt = (day: string | undefined) => Math.floor(Date.parse(`${day ?? ''}T00:00:00Z`) / 1000) || 0;

/* The day a film's results stop being left out (learned:D-VR-1, AIOStreams' rule): its first home day anywhere; with none, a year after
   it first came out; 1 (any day already) when TMDB lists no dates for it at all. An answer kept before 20 Dec has no `a` or `n`: its
   home day as the row reads it stands in, and it is asked again within a day. */
export function readyDay(home: Home): number {
  const homeDay = dayAt(home.a ?? home.out);
  if (homeDay) return homeDay;
  const first = [home.d, ...Object.values(home.r ?? {})].map(dayAt).filter(Boolean).sort((a, b) => a - b)[0] ?? 0;
  if (home.n === 0 || !first) return 1;
  return first + YEAR;
}

/* The note: the title says it (Title Case, as every title does: learned:D-NT-1), the line where. Opens their own page. */
export const availableNote = (title: string): Note => ({title: `${title} Is Now Available`, body: 'It was on your watchlist. Play it in any of your apps.', open: '#/me', ttl: 2 * DAY, urgency: 'normal'});

/* The versions their apps would get for a film, counted, through their own streams address (streams.ts) as their apps ask it: only those
   with a link. null when there is no answer to go by (no address yet, or the servers failed). Never kept or logged. */
export type Lookup = (hub: string, person: string, imdb: string) => Promise<number | null>;
export const lookUpWith = (env: Env): Lookup => async (hub, person, imdb) => {
  const mine = await getSecret<Streamed>(env, hub, person, STREAMS);
  if (!mine?.token) return null;
  const url = new URL(`https://hub.invalid/api/streams/${mine.token}/stream/movie/${imdb}.json`), later: Promise<unknown>[] = [];
  const ctx = {waitUntil: (promise: Promise<unknown>) => {later.push(promise);}, passThroughOnException: () => {}, props: {}} as unknown as ExecutionContext;
  const answer = await streams(new Request(url, {headers: {'user-agent': 'AIOHub/1.0 (watchlist)'}}), env, ctx, url, undefined, true);
  await Promise.allSettled(later);
  if (answer.status !== 200) {await answer.body?.cancel().catch(() => null); return null;}
  const body = await answer.json().catch(() => null) as {streams?: {url?: unknown}[]} | null;
  return Array.isArray(body?.streams) ? body.streams.filter(one => typeof one?.url === 'string' && !!one.url).length : null;
};

/* One person's films looked at (the step's work, apart from choosing whom): new ones found ready days for, films that left let go, and
   those waited for whose day has come looked up, at most once a day each; anyone found ready is told. `more`: TMDB calls ran out, so the
   rest is looked at on a later run. Returns the films they were told of. */
export async function availableFor(env: Env, ask: Ask, hub: string, person: string, films: Item[], whole: boolean, time: number, look: Lookup): Promise<{told: string[]; more: boolean; kept: Kept}> {
  const kept = readKept((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, AVAILABLE).first<{items: string}>())?.items);
  const listed = new Set(films.map(film => film.id));
  // A film that left their watchlist goes, from a read of both lists that came back whole.
  if (whole) for (const id of Object.keys(kept.f)) if (!listed.has(id)) delete kept.f[id];
  // TMDB's answers for the films still to look at, read together first (never all that is kept: source.ts).
  const todo = films.filter(film => {const had = kept.f[film.id]; return !had || (had.w && !had.s);});
  await readAhead(ask, todo.flatMap(film => film.tmdb ? [HOME_OF(film.tmdb)] : /^tt\d+$/.test(film.id) ? [FIND_OF(film.id)] : []));
  let more = false;
  const told: string[] = [];
  for (const film of todo) {
    const had = kept.f[film.id];
    let id = film.tmdb ?? had?.m;
    if (id === undefined) {
      if (!/^tt\d+$/.test(film.id)) continue;
      if (ask.calls.left <= 0 && !answered(ask, ...FIND_OF(film.id))) {more = true; continue;}
      const got = await found(ask, film.id);
      if (!got) continue;
      id = got.m;
    }
    if (!id) {kept.f[film.id] = {t: film.name, m: 0, r: 0}; continue;}
    if (ask.calls.left <= 0 && !answered(ask, ...HOME_OF(id))) {more = true; continue;}
    const home = await homeOf(ask, id);
    if (!home) continue;
    const ready = readyDay(home);
    // First seen: waited for only when its day has not come.
    if (!had) {kept.f[film.id] = {t: film.name, m: id, r: ready, ...(ready > time ? {w: 1 as const} : {})}; continue;}
    had.r = ready; had.t = film.name || had.t; had.m = id;
    if (ready > time) continue;
    // Its day has come: one look-up a day, for WAIT_MOST days after it at most.
    if (time - ready > WAIT_MOST * DAY) {delete had.w; continue;}
    if (had.k && time - had.k < DAY - 600) continue;
    const imdb = /^tt\d+$/.test(film.id) ? film.id : '';
    if (!imdb) continue;
    const versions = await look(hub, person, imdb).catch(() => null);
    had.k = time;
    if (!versions) continue;
    const results = await pushTo(env, hub, person, availableNote(had.t), undefined, AVAILABLE_KIND);
    had.s = time; delete had.w; kept.n++; told.push(had.t);
    if (!results.length) console.log(JSON.stringify({available: 'ready, no device on'}));
  }
  return {told, more, kept};
}

/* The step (steps.ts): the next person due, looked at. True when there was one. */
export async function available(env: Env, time = Date.now(), look: Lookup = lookUpWith(env)): Promise<boolean | number> {
  const at = Math.floor(time / 1000);
  const next = await env.DB.prepare(`SELECT p.hub, p.id AS person, coalesce(c.at, 0) AS at FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp
    LEFT JOIN rows_cache c ON c.hub = p.hub AND c.person = p.id AND c.kind = ?1
    WHERE EXISTS (SELECT 1 FROM pushes d WHERE d.hub = p.hub AND d.person = p.id) AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = p.hub AND s.owner = ?2 AND s.kind = 'key:tmdb')
    AND NOT ${pausedSql('p', 'g')} AND coalesce(c.at, 0) < ?3 ORDER BY coalesce(c.at, 0), p.hub, p.id LIMIT 1`).bind(AVAILABLE, HUB, at - DAY).first<{hub: string; person: string; at: number}>();
  if (!next) return false;
  // When they came due, for how long they waited for a run (util.ts, dueSince): a day after they were last looked at.
  const {hub, person} = next, took = dueSince(next.at > 0 ? next.at + DAY : 0, 0, at);
  const key = await getSecret<string>(env, hub, HUB, 'key:tmdb'), ask = askFor(env, hub, key, CALLS);
  const list = await watchlistFilms(env, hub, person, LISTED).catch(error => {console.error('available', plain(error)); return null;});
  // A watchlist that could not be read: tried again within the hour.
  if (!list) {await keep(env, hub, person, at - DAY + 3600, null, []); return took;}
  const {kept, more} = await availableFor(env, ask, hub, person, list.films, list.whole, at, look);
  // TMDB calls left over: the rest on a later run, within the hour.
  await keep(env, hub, person, more ? at - DAY + 3600 : at, kept, ask.writes);
  return took;
}
const keep = (env: Env, hub: string, person: string, at: number, kept: Kept | null, writes: D1PreparedStatement[]) => env.DB.batch([...writes,
  kept ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, person, AVAILABLE, at, JSON.stringify(kept))
    : env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '{}') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at").bind(hub, person, AVAILABLE, at)]);
/* For Background work (api.ts): when someone was last looked at, how many films are waited for, and how many people were told of one. */
export const availableQuery = `(SELECT max(at) FROM rows_cache WHERE hub = ?1 AND kind = '${AVAILABLE}' AND person <> '#hub') AS availableAt,
  (SELECT sum(coalesce(json_extract(items, '$.n'), 0)) FROM rows_cache WHERE hub = ?1 AND kind = '${AVAILABLE}') AS availableTold`;
