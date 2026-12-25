/* Picks: the places on each person's Home that the hub fills every day with the best of what it found for them (data.ts, withForYou,
   arrange; learned:D-PK-1). Every kind of pick goes in one pool: from what they watch (a series, Because you watched, Pick back up, an
   actor, a director, their genres, something different) and from what is going on (moments.ts: a big release, someone remembered or in
   the news; the season, the year's best in its last weeks, what is new to stream, the Top 10s). Each candidate is scored (data.ts,
   scoreOf): how much it is about them, how timely it is, how good the row is, and fresh first; only those with a reason of their own
   are used (data.ts, clears), and the places go to the kinds in the manager's order, one each a round (arrange; three of a kind at
   most). A place with nothing holds nothing, so it is on no Home in the apps. Every pick keeps its parts and what
   it came from (`why`), which the site words as its reason.
   Once a day per person (a cron step after HOUR UTC, one person a run), and again within minutes of a change to their places, kinds of
   pick or content limit, the pool is made and the places filled. Within minutes of a finished watch the places are filled again by
   the same rule, over the day's pool and what the finish brings (again, below). The picks are kept here (the foryou table), each
   day's pool also for 60 days (pick_days, for tuning: forget.ts lets it go), and become catalogs in their own AIOMetadata setup at
   the next sync (native.ts), which this cron starts for their hub once its people are picked.
   A pick names its row and says what fills it in the same catalog: a row the hub serves itself (rows.ts) whose catalog id carries
   what fills it, or a TMDB search (the season) or FlixPatrol Top 10 chart AIOMetadata runs. Nothing looks up "today's pick" when a
   row is read, so a setup that failed to save never shows a new name over an old list.
   One rule by purpose. A row that SUGGESTS something new leaves out what they have seen (seen.ts), so the hub serves it: because you
   watched, a series, an actor, a director, a genre, something different, new to stream, the year's best (Pick back up by its own
   meaning). A row for an OCCASION, or a chart, lists everything, watched or not: the season, a Top 10, a big release, someone
   remembered or in the news. Their Watched titles Shown everywhere: a row that suggests lists what they have seen too, after the rest;
   it is still picked by what they have not seen (a row is never named as new for what they watched).
   Under a content limit a genre, something different and new to stream are searches AIOMetadata runs instead: TMDB is asked for rated
   titles, where the hub's own ratings arrive a few at a time (limit.ts). A director's row is the hub's under a limit too, their films
   as director alone (TMDB's search can ask only for any film someone worked on), only those rated for the limit counting.
   What it goes on is their interest (rows.ts, interestOf): what they watched, and what they downloaded here and have not watched.
   A download is interest, never watched: it seeds rows and is left out of the rows the hub fills, and nothing else follows from it.
   Pick back up goes on what they watched alone. A show seeds Because you watched once they finished three of its episodes, or all
   of it when it has fewer (seeding, below); a film once it is watched. A title on their watchlist seeds one more, "Because X is on
   your watchlist", a weaker reason (it scores less than one watched lately). Their watchlist is read for every pick: a big release, a
   chart or what is new counts for more with a title of it there. Under a content limit every kind may be picked: a row the hub fills
   lists only titles rated for the limit (limit.ts, fitting), so only those count when picking, and a title not rated yet is noted for
   the cron step to look up.
   TMDB is asked with the hub's own key, and its answers are kept per hub, each as long as it is good (answers: source.ts, and SHAPES
   below): they are not personal.
   Workers Free allows about fifty outside calls and database queries per run, so a person's picking makes at most CALLS of them. */
import {ABOUT_THEM, FOR_YOU_KINDS, REVIEW_KIND, PICKS_VERSION, SEASONS, YEAR_LEAST, yearOf, yearRating, daysFrom, inHeart, overAt, PICK_MARGIN, PICK_ORDER, PICK_RUN, PER_KIND, POPULAR, TIMELY, arrange, clears, directorRow, isPlace, offOf, orderOf, partOf, recency, rowsOf, runAfter, runFrom, scoreOf, SEEDED, settingsOf, timelyAt} from '../src/data';
import type {ForYouDetail, Kept as DataKept, Limit, Parts, Picking, Row, Season, Settings, Shown, Why} from '../src/data';
import {aboves, homeAbove} from './homes';
import type {Level} from './homes';
import type {Env} from './util';
import {FAILED, RESTS as STEP_RESTS, TESTING, getSecret, now, oldestFirst, plain, stayed} from './util';
import {RENEW_AFTER, TMDB_OWNER, fresh, get, keyOf, peek, read as readAnswers, source, undated} from './source';
import type {Ctx, Source} from './source';
import {SEED_EPISODES, downloadsOf, droppedIn, droppedShows, hiddenAtKept, hiddenKept, interestOf, keysOf as titleKeys, listedOf, nth as episodeOf, partlyOf, upNextOf, watchedOf} from './rows';
import {SEEN as SEEN_KIND, isSeen, lookMore, seenAsk, seenDue, seenFrom, seenLast, seenOf, seenTurn, watchedAsk, watchedIn} from './seen';
import {LINK} from './trakt';
import type {Download, Interest, Item, Opened} from './rows';
import {RATINGS, RECS, passes, ratedBy, ratingsOf, wanting} from './limit';
import {SETUPS_OWNER, SETUPS, SETUPS_VERSION, inStep, placeCatalog, syncInTurn} from './native';
import {picked} from './kept';
import {changed as homeChanged} from './notice';
import {NODES, hourOf} from '../src/graph';
import {refreshShelf} from './shelf';
import {marks} from './graph';
import {MOMENTS, NEWS, moments, momentsOf} from './moments';
import type {Moment} from './moments';
import type {Synced} from './native';
import {heldYears, yearsOnHome} from './year';

export {TMDB_OWNER};
// SEED_LOOKUPS: how many titles known only by an IMDb id have their TMDB id looked up for one person's picks (withTmdb).
// SEED_SHOWS: how many shows watched short of SEED_EPISODES have their number of episodes looked up (seeding).
// DROP_CALLS: how many TMDB calls a layout from the day's pool may make, to tell a show dropped once it was done (roll, stoppedOf).
const DROP_CALLS = 2, DAY = 86400, CALLS = NODES.picks.calls, SEED_LOOKUPS = 12, SEED_SHOWS = 4, DEEP = 60, HUB = '#hub', SYNC_TRIES = 12, PASSED = 2, SYNC_BUDGET = NODES.setups.calls;
const TODAY = '__tmdb_date__:today:to';
export interface Pick {
  kind: string; key: string; name: string; type: 'movie' | 'series';
  // What fills it: a TMDB search (AIOMetadata), a FlixPatrol chart (AIOMetadata), or a catalog id the hub serves (rows.ts).
  params?: Record<string, string>; chart?: {service: string; cc: string; slug: string}; serve?: string; score?: number;
  // What it came from, for the site to word (data.ts, reasonOf), and the title it was worked out from ('m27205', 's1396'; a person
  // 'p1892'), which the person can leave out for good; `from`, the title a row from what they watched goes on where that is not its
  // seed (data.ts, Shown). `keep`: asked from a Home to stay in its place at the daily pick, until let go.
  // `parts`: how it scored (data.ts, scoreOf); `score` their sum. `finished`: for a row from a show, the furthest episode of it they
  // had finished (rows.ts, nth) and when, as known when it was found, which tells a drop once it was done from one that stops it (stoppedOf).
  why?: Why; seed?: string; from?: string; keep?: boolean; parts?: Partial<Parts>; finished?: {ep: number; at: number};
}
/* Every other option of the day, three of a kind at most, in the order they would come (the places' own picks are not among them),
   and the kinds with nothing today and why: 'off', 'watching' (nothing watched to go on yet), 'none' (nothing left today).
   `went`: what the pick knew of what they had seen, as counts only (seen.ts: how many keys, and whether every account of theirs was in
   it), so an odd pick can be explained afterwards. Never a title. `time`: when its candidates were worked out (ms), which a finish's
   are worked out as of (again). `roll`: when the day, laid out again as its time parts roll on, next comes out otherwise (choose,
   `next`; unix seconds), so it is laid out again then (roll, below); none when it would not before the next day's pick. */
interface Pool {options?: Pick[]; none?: Record<string, string>; went?: {seen: number; whole: boolean}; time?: number; roll?: number}
const read = <T>(text: string | null | undefined, or: T): T => {try {return (JSON.parse(text ?? '') as T) ?? or;} catch {return or;}};
/* The catalogs the hub serves for For you: foryou_because_m<TMDB film> or _s<show>, foryou_series_<TMDB collection>,
   foryou_crew_<TMDB person>, foryou_actor_<TMDB person>, foryou_genres_<TMDB genre> and foryou_different_<genre>, foryou_new_<country,
   or world>, foryou_year_movie_<year> and foryou_year_series_<year> (the year's best), the stand-ins there were until 8 Dec 2026,
   foryou_popular_movie, foryou_popular_series and foryou_acclaimed_movie (still served to a setup not saved since: suggestion, below),
   foryou_before_upnext_<TMDB collection>_<film> and foryou_person_best_upnext_<TMDB person> or _new_ (a series' films from before that
   one, and someone's films, for Right now: goingOn, below; watched or not, as a film being talked of is as good a time to see it
   again, so their ids say upnext too, see next),
   foryou_upnext_<show>-<show>-… (AIOMetadata never hides watched titles from a row whose id says upnext, so a show part watched
   stays in it), and foryou_top10_<country file>_<service>_<chart> (a Top 10 under a content limit, from the charts kept today). */
export const FOR_YOU_SERVED = /^foryou_(?:because_[ms]\d{1,9}|series_\d{1,9}|(?:crew|actor)_\d{1,9}|(?:genres|different)_\d{1,6}|new_(?:world|[a-z]{2})|year_(?:movie|series)_\d{4}|popular_(?:movie|series)|acclaimed_movie|before_upnext_\d{1,9}_\d{1,9}|upnext_\d{1,9}(?:-\d{1,9}){0,19}|person_[a-z]+_upnext_\d{1,9}|top10_[a-z-]{1,40}_[a-z0-9-]{1,40}_(?:movies|series|kids-movies|kids-tv-shows))$/;
/* The UTC hour the day's picking starts: the picks' clock (src/graph.ts; FORYOU_HOUR moves it). */
export const pickHour = (env: Env) => hourOf('picks', env);
export const namesOf = (text: string): Record<string, string> => {
  try {return Object.fromEntries(Object.entries(JSON.parse(text) as Record<string, Pick>).map(([place, pick]) => [place, pick.name]));} catch {return {};}
};
/* What the site is told of a person's For you today (data.ts, ForYouDetail): never the searches or ids that fill a row. */
const shown = (pick: Pick): Shown => ({key: pick.key, kind: pick.kind, name: pick.name, ...(pick.why ? {why: pick.why} : {}), ...(pick.seed ? {seed: pick.seed} : {}), ...(pick.keep ? {keep: true} : {}), ...(pick.parts ? {parts: pick.parts, score: pick.score} : {})});
export function detailOf(picks: string, pool: string, never: string): ForYouDetail {
  const placed = read<Record<string, Pick>>(picks, {}), {options = [], none = {}} = read<Pool>(pool, {}), on = new Set(Object.values(placed).map(pick => pick.key));
  return {places: Object.fromEntries(Object.entries(placed).map(([place, pick]) => [place, shown(pick)])), options: options.filter(pick => !on.has(pick.key)).map(shown), none, never: read(never, [])};
}
/* Which kind each place's pick is (FOR_YOU_KINDS; 'popular' for a stand-in kept from before 8 Dec 2026), so the site can say where it came from. */
export const kindsOf = (text: string): Record<string, string> => {
  try {return Object.fromEntries(Object.entries(JSON.parse(text) as Record<string, Pick>).map(([place, pick]) => [place, pick.kind]));} catch {return {};}
};
/* What a stand-in asked TMDB, until 8 Dec 2026 (served to a setup not saved since: SEARCHES). */
const ACCLAIMED: Record<string, string> = {sort_by: 'vote_average.desc', 'vote_count.gte': '1500', 'primary_release_date.gte': '__tmdb_date__:last_5_years:from', 'primary_release_date.lte': TODAY};
/* Whether a pick may fill a place now: not of a kind muted for this person, and under a content limit only what is rated for it: a
   row the hub serves (it lists only titles rated for the limit: limit.ts) or a TMDB search for films (TMDB is asked for rated
   titles). Never a Top 10 chart AIOMetadata reads, which nothing rates. Checked again at every sync, so a pick made before the
   limit changed is never used under it. */
export function allowed(pick: Pick, limit: Limit, off: string[] = []): boolean {
  if (off.includes(pick.kind)) return false;
  if (limit === 'all') return true;
  return !!pick.serve || (!!pick.params && pick.type === 'movie');
}
/* What a place holds at a sync: its pick if it may be used, else nothing (it is on no Home in the apps until it has one). Until 8 Dec
   2026 a place with nothing held something popular (a stand-in); now a pick is good enough or there is none (learned:D-PK-1). */
export function placePick(place: string, picks: Record<string, Pick> | undefined, limit: Limit, off: string[] = []): Pick | null {
  const pick = picks?.[place];
  return pick && allowed(pick, limit, off) ? pick : null;
}

/* ---------- TMDB, kept per hub (source.ts) ---------- */
/* `key`: the hub's TMDB key. */
export interface Ask extends Ctx {key: string}
/* The version of what is kept of TMDB's answers (source.ts, `recipe`). Raise it when a trim below (a function given to `tmdb`) keeps
   something more, or differently. Kept under rows_cache it was that many line ends after the answer's JSON, read there still.
   1: a film series' and a person's films with their pictures and votes (kept without until 4 Dec 2026).
   2: one shape a key (SHAPES; until 4 Dec 2026 a film series was also kept as a list of ids by suggest.ts).
   A shape that keeps more says its own (`recipe` in SHAPES), so only its answers are asked again:
   3 (film): a film's first four billed, for More with an actor (learned:L-PK-04); (home) a film's first day in cinemas in each
   country, for Before a big release (moments.ts). 8 Dec 2026.
   (cast, new on 8 Dec 2026 at the plain recipe: a show's first four billed over all its seasons, for the same row.) */
// OUTSIDE: how long an outside answer is waited for (ms), so one that never comes cannot hold a run up to its end.
const RECIPE = 2, RENEWS = 3, OUTSIDE = 4000;
const tmdbBase = (env: Env) => env.TMDB_API ?? 'https://api.themoviedb.org/3';
const FLIX = (env: Env) => env.FLIXPATROL_API ?? 'https://raw.githubusercontent.com/0xConstant1/fp-crawler/main/catalogs';
/* Every shape an answer is kept in, by name (its Source's), and the one place that says so: `of`, the paths it is asked by (or what it
   is kept as, for what isn't TMDB's); `like`, what it is: a list, a text, or an object with these. A name is used by one caller (tests),
   and `of`s don't overlap. The name is in the key, so no answer is ever kept in two shapes under one key; those several keep from one
   path in shapes of their own (TMDB's search) were `named`, kept under their name too, before (rows_cache).
   `age`: how long it is good; `keep`: how long the last good one stands in when asking fails or may not be done (TMDB allows six
   months). By how often TMDB changes what is kept of it, measured where kept copies allow (two copies of 935 films and 2,834 shows'
   details, 14 to 18 hours apart, the Services study's, 3 Dec 2026): a film's series, genres and day: none of 935 changed; a show's
   newest episode: 2.8%, its next 1.7%, its genres 0.0%; votes moved in most, and nothing here keeps them but a series' parts' (for
   their order). Not measured, and why each is what it is:
   - an id (find) never changes: 90 days; a show's ratings (showCert) all but never: 30 (a film's come with its release dates, home,
     a day; limit.ts reads either as held, whatever its age, within its keep).
   - a film's series, genres and directors (film, inSeries): 30 days; a series' parts (series): two weeks, as a new part is announced
     some months ahead, and its day is read against today when listed.
   - someone's films (credits, directed): 3 days, for a new film of theirs; recommendations: 3 days (TMDB's change slowly; the owner's
     call).
   - a show: until the day of its next episode, a day at least and three at most (`aired`), else a day.
   - films akin to a show (kin, recs.ts; learned:D-PK-16): a week, as the most voted films of a country and genres take months of
     votes to change; asked again only for someone whose Recommended Movies needs it that day.
   - what is asked once a day (searches, a Top 10 file, what is coming, who is popular, where a title streams): DAILY, under a day, so
     a step that runs at the same hour each day asks anew each day (one whole day would be good still, seconds short of it); the
     week's trending: 12 hours, so a round's tries again an hour apart go on it, and the next day's asks anew. */
const DAILY = 20 * 3600, WEEKS = 14 * DAY, MONTH = 30 * DAY, LONG = 90 * DAY;
// The day a show's next episode comes, as kept (show, below).
const aired = (kept: {n?: [number, number, string] | null}, at: number) => {const next = Date.parse(`${kept.n?.[2] ?? ''}T00:00:00Z`) / 1000; return next > at ? Math.min(3 * DAY, Math.max(DAY, next - at)) : DAY;};
const SHAPES: Record<string, {of: RegExp; like: 'list' | 'text' | string[]; named?: true; age: number | ((kept: never, at: number) => number); keep: number; recipe?: number}> = {
  find: {of: /^find\/tt\d+\?/, like: ['m', 's'], age: LONG, keep: LONG}, recommended: {of: /^(movie|tv)\/\d+\/recommendations\?/, like: 'list', age: 3 * DAY, keep: MONTH},
  film: {of: /^movie\/\d+\?append_to_response=credits$/, like: ['c', 'g'], age: MONTH, keep: LONG, recipe: 3}, series: {of: /^collection\/\d+$/, like: ['n', 'parts'], age: WEEKS, keep: MONTH},
  credits: {of: /^person\/\d+\/movie_credits$/, like: 'list', age: 3 * DAY, keep: MONTH}, directed: {of: /^person\/\d+\/movie_credits\?/, like: 'list', age: 3 * DAY, keep: MONTH},
  show: {of: /^tv\/\d+$/, like: ['t', 'g'], age: aired, keep: MONTH}, cast: {of: /^tv\/\d+\/aggregate_credits$/, like: ['a'], age: WEEKS, keep: LONG}, search: {of: /^discover\//, like: 'list', age: DAILY, keep: MONTH}, suggestion: {of: /^foryou_/, like: 'list', age: DAILY, keep: MONTH},
  // Films akin to a show (worker/kin.ts), for Recommended Movies: a TMDB search of its own, kept a week.
  kin: {of: /^discover\/movie\?/, like: 'list', named: true, age: 7 * DAY, keep: MONTH},
  // A Top 10 older than four days is none (services.ts, CHARTED).
  top10: {of: /^top10:/, like: 'list', age: DAILY, keep: 4 * DAY},
  // limit.ts, ahead.ts.
  // A show's ratings (with its details, for where it is from); a film's come with `home` (ahead.ts), recipe 4 since they do.
  showCert: {of: /^tv\/\d+\?append_to_response=content_ratings$/, like: ['c', 'o'], age: MONTH, keep: LONG},
  home: {of: /^movie\/\d+\?append_to_response=release_dates$/, like: ['d', 'out'], age: DAILY, keep: MONTH, recipe: 4},
  // moments.ts (who is popular, only while it is of the last days).
  coming: {of: /^discover\//, like: 'list', named: true, age: DAILY, keep: MONTH}, inSeries: {of: /^movie\/\d+$/, like: ['c'], age: MONTH, keep: LONG}, popular: {of: /^person\/popular\?/, like: 'list', age: DAILY, keep: 2 * DAY},
  person: {of: /^person\/\d+\?append_to_response=external_ids$/, like: ['died', 'wiki'], age: DAILY, keep: MONTH},
  // suggest.ts, services.ts (`theme`: a genre's, its theme or its search; a service's lists stand in a week, a genre's two: services.ts).
  learnt: {of: /^discover\//, like: ['ids', 'pages'], named: true, age: DAILY, keep: MONTH}, leg: {of: /^discover\//, like: ['of', 'pages'], named: true, age: DAILY, keep: 7 * DAY},
  whole: {of: /^discover\//, like: ['of', 'pages'], named: true, age: DAILY, keep: 7 * DAY}, theme: {of: /^discover\//, like: ['of', 'pages', 'n'], named: true, age: DAILY, keep: WEEKS},
  trending: {of: /^trending\//, like: ['of', 'pages'], age: 12 * 3600, keep: 7 * DAY}, placed: {of: /^(movie|tv)\/\d+\?append_to_response=watch\/providers$/, like: ['d', 'g', 'on'], age: DAILY, keep: 7 * DAY},
  charts: {of: /^charts:/, like: ['at', 'of'], age: DAILY, keep: 4 * DAY},
};
// What isn't TMDB's path: kept as it is.
const URLISH = /^(foryou_|top10:|charts:)/;
const alike = (kept: unknown, like: 'list' | 'text' | string[]) => like === 'list' ? Array.isArray(kept) : like === 'text' ? typeof kept === 'string' : !!kept && typeof kept === 'object' && !Array.isArray(kept) && like.every(name => name in kept);
/* Each shape's Source: its id is what it is asked by, undated; what it was kept as before, TMDB's path (or what it is) with today's
   dates. Its one way is the caller's (`answer`: the outside answer, trimmed; none where it is only read). */
function sourceOf<T>(shape: string, answer?: () => Promise<T | null>): Source<string, T> {
  const {like, named, age, keep, recipe = RECIPE} = SHAPES[shape];
  return source<string, T>({name: shape, id: what => undated(what), scope: 'hub', recipe, age: age as Source<string, T>['age'], keep, like: kept => alike(kept, like),
    was: what => `${URLISH.test(what) ? '' : 'tmdb:'}${what}${named ? `#${shape}` : ''}`, ways: answer ? [{name: shape === 'charts' || shape === 'top10' ? 'flixpatrol' : 'tmdb', make: () => answer()}] : []});
}
for (const shape of Object.keys(SHAPES)) sourceOf(shape);
/* An answer by its shape, kept (source.ts, get), else asked for (when the run has calls left) and kept trimmed by `trim`. The last good
   one is used when asking fails or may not be done. null when there is nothing. `url`: what is asked, where it isn't `what`. */
async function cached<T>(ask: Ask, shape: string, what: string, url: () => string, trim: (body: unknown) => T): Promise<T | null> {
  if (TESTING(ask.env) && (!SHAPES[shape].of.test(what) || Object.values(SHAPES).filter(item => !item.named && item.of.test(what)).length !== 1)) throw new Error(`kept in two shapes, or none: ${shape} ${what}`);
  return (await get(ask, sourceOf(shape, async () => {
    const got = await fetch(url(), {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(OUTSIDE)}).catch(() => null), body = got?.status === 200 ? await got.json().catch(() => null) : null;
    return body ? trim(body) : null;
  }), what)).value;
}
/* Answers read together, by shape and what is asked (cached), in one query (source.ts, read): what a step will want, before it asks. */
/* The key an answer is kept under, and what it was kept as before, by its shape and what is asked (cached): for a reader that reads
   these with answers of its own in one wave (everyone.ts). */
export const wantKey = (ask: Ask, [shape, what]: readonly [string, string]) => {const one = sourceOf(shape); return [keyOf(ask, one, one.id(what)), one.was!(what)] as const;};
export const readAhead = (ask: Ask, wants: (readonly [string, string])[], also: D1PreparedStatement[] = []) => readAnswers(ask, wants.map(want => wantKey(ask, want)), also);
/* What each getter below asks, as [shape, path], for `ahead`. */
type Want = readonly [string, string];
export const RECS_OF = (type: 'movie' | 'series', id: number): Want => ['recommended', `${type === 'movie' ? 'movie' : 'tv'}/${id}/recommendations?page=1`];
const FILM_OF = (id: number): Want => ['film', `movie/${id}?append_to_response=credits`];
export const SERIES_OF = (id: number): Want => ['series', `collection/${id}`];
export const SHOW_OF = (id: number): Want => ['show', `tv/${id}`], FIND_OF = (imdb: string): Want => ['find', `find/${imdb}?external_source=imdb_id`];
// Films akin to a show, by the path kin.ts makes (kinPath).
export const KIN_OF = (path: string): Want => ['kin', path];
/* Whether an answer can be had without a call; an answer as held, good or not, without asking. */
export const answered = (ask: Ask, shape: string, what: string) => fresh(ask, sourceOf(shape), what);
export const peekAnswer = <T>(ask: Ask, shape: string, what: string) => peek(ask, sourceOf<T>(shape), what);
/* A run's Ask: what it reads TMDB with (its key, '' for none), the calls it may make. */
export const askFor = (env: Env, hub: string, key: string | null | undefined, calls: number, writes: D1PreparedStatement[] = []): Ask => ({env, hub, key: key ?? '', held: new Map(), calls: {left: key ? calls : 0}, writes});
/* A FlixPatrol file (a country's, or 'global'), kept as `kind`. */
export const flix = <T>(ask: Ask, slug: string, kind: string, trim: (body: unknown) => T) => cached(ask, kind.split(':')[0], kind, () => `${FLIX(ask.env)}/${slug}.json`, trim);
const tmdbUrl = (ask: Ask, path: string) => `${tmdbBase(ask.env)}/${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(ask.key)}`;
export const tmdb = <T>(ask: Ask, shape: string, path: string, trim: (body: unknown) => T) => cached(ask, shape, path, () => tmdbUrl(ask, path), trim);
/* The film or show TMDB has under an IMDb id. */
export const found = (ask: Ask, imdb: string) => tmdb(ask, ...FIND_OF(imdb), body => {
  const b = body as {movie_results?: {id?: number}[]; tv_results?: {id?: number}[]};
  return {m: Number(b.movie_results?.[0]?.id) || 0, s: Number(b.tv_results?.[0]?.id) || 0};
});
/* The titles that have a TMDB id, in their order. One known only by its IMDb id (what someone played in an app that names titles
   that way, with no Trakt or MDBList to say more) has its TMDB id looked up, `most` of them at most, each kept per hub with
   TMDB's other answers. `short`: a look-up was left for want of calls, so there may be more next time. */
export async function withTmdb<T extends Item>(ask: Ask, items: T[], most: number): Promise<{items: T[]; short: boolean}> {
  const out: T[] = [];
  let short = false, asked = 0;
  for (const item of items) {
    if (item.tmdb) {out.push(item); continue;}
    if (!/^tt\d+$/.test(item.id) || !ask.key || asked >= most) continue;
    asked++;
    const left = ask.calls.left, got = await found(ask, item.id), id = got ? (item.type === 'movie' ? got.m : got.s) : 0;
    if (!got && left <= 0) short = true;
    if (id) out.push({...item, tmdb: id});
  }
  return {items: out, short};
}
// `n`: how many votes (only where a Right now row is worked out from them, and for the year's best, which is ranked by them); `p`:
// its poster on TMDB, kept with every list too, so what is going on shows its posters on a hub's or a group's Home (goingHere); `g`: its genres (only where a row is scored by them: the year's best).
export interface Title {id: number; t: string; v: number; d: string; n?: number; p?: string; g?: number[]}
const titlesIn = (body: unknown, genres = false): Title[] => ((body as {results?: {id?: number; adult?: boolean; title?: string; name?: string; vote_average?: number; release_date?: string; first_air_date?: string; genre_ids?: number[]; poster_path?: string}[]}).results ?? [])
  .filter(item => Number(item.id) > 0 && !item.adult).map(item => ({id: Number(item.id), t: String(item.title ?? item.name ?? '').slice(0, 120), v: Number(item.vote_average) || 0, d: String(item.release_date ?? item.first_air_date ?? ''), ...posterOf(item),
    ...(genres ? {g: (item.genre_ids ?? []).map(Number).filter(genre => genre > 0).slice(0, 8), n: Number((item as {vote_count?: number}).vote_count) || 0} : {})}));
// A page of TMDB's, twenty of them; with each title's genres and votes.
const listed = (body: unknown) => titlesIn(body).slice(0, 20), withGenres = (body: unknown) => titlesIn(body, true).slice(0, 20);
export const recommended = (ask: Ask, type: 'movie' | 'series', id: number) => tmdb(ask, ...RECS_OF(type, id), listed);
export const akin = (ask: Ask, path: string) => tmdb(ask, ...KIN_OF(path), listed);
// A film's series, genres, directors and first four billed (`a`, as TMDB orders its cast; none in what recipe 2 kept), in one call
// (its credits come with it).
interface Film {c: [number, string] | null; g: number[]; d: [number, string][]; a?: [number, string][]}
const film = (ask: Ask, id: number) => tmdb<Film>(ask, ...FILM_OF(id), body => {
  const b = body as {belongs_to_collection?: {id?: number; name?: string} | null; genres?: {id: number}[]; credits?: {crew?: {id?: number; name?: string; job?: string}[]; cast?: {id?: number; name?: string; order?: number}[]}};
  return {c: b.belongs_to_collection?.id ? [b.belongs_to_collection.id, String(b.belongs_to_collection.name ?? '').slice(0, 120)] : null, g: (b.genres ?? []).map(g => g.id),
    d: (b.credits?.crew ?? []).filter(item => item.job === 'Director' && Number(item.id) > 0).slice(0, 2).map(item => [Number(item.id), String(item.name ?? '').slice(0, 80)]),
    a: (b.credits?.cast ?? []).filter(item => Number(item.id) > 0 && (item.order ?? 99) <= BILLED).slice(0, BILLED + 1).map(item => [Number(item.id), String(item.name ?? '').slice(0, 80)])};
});
/* A show's first four billed over all its seasons (TMDB's aggregate_credits, in its billing order), for More with an actor: a show's
   own answer (tv/N) has no cast (learned:L-PK-04). Kept two weeks, as a new season may bill someone new. */
const CAST_OF = (id: number): Want => ['cast', `tv/${id}/aggregate_credits`];
const castOf = (ask: Ask, id: number) => tmdb<{a: [number, string][]}>(ask, ...CAST_OF(id), body => ({
  a: ((body as {cast?: {id?: number; name?: string; order?: number}[]}).cast ?? []).filter(item => Number(item.id) > 0 && (item.order ?? 99) <= BILLED).slice(0, BILLED + 1).map(item => [Number(item.id), String(item.name ?? '').slice(0, 80)])}));
interface Series {n: string; parts: Title[]}
export const series = (ask: Ask, id: number) => tmdb<Series>(ask, ...SERIES_OF(id), body => {
  const b = body as {name?: string; parts?: Part[]}, of = new Map((b.parts ?? []).map(part => [Number(part.id), part]));
  return {n: String(b.name ?? '').slice(0, 120), parts: titlesIn({results: b.parts ?? []}).map(title => ({...title, n: Number(of.get(title.id)?.vote_count) || 0, ...posterOf(of.get(title.id))})).sort((a, b) => a.d.localeCompare(b.d))};
});
const posterOf = (part?: Part) => /^\/[\w-]+\.\w+$/.test(part?.poster_path ?? '') ? {p: part!.poster_path!} : {};
/* The films someone has one of the first four parts in, as TMDB bills them, widely seen enough to stand by; never as themselves. `best`:
   the best rated first, a lead counting for more than a lesser part (a film with few votes counts towards the middle); `new`: those of the last year first, newest first, then
   the best. */
// SHOWS_CAST: how many of their newest shows' casts count (a call each, kept two weeks).
const SHOWS_CAST = 4, BILLED = 3, VOTES = 150, MIDDLE = 6.2, WEIGHT = 1000, LESSER = 1;
interface Part {id?: number; title?: string; release_date?: string; vote_average?: number; vote_count?: number; order?: number; adult?: boolean; poster_path?: string | null; character?: string; genre_ids?: number[]}
const starringPath = (id: number) => `person/${id}/movie_credits`;
export const CREDITS_OF = (id: number): Want => ['credits', starringPath(id)];
export const creditsOf = (ask: Ask, id: number) => tmdb(ask, ...CREDITS_OF(id), body => {
  const of = ((body as {cast?: Part[]}).cast ?? []).filter(part => Number(part.id) > 0 && !part.adult && (part.order ?? 99) <= BILLED && part.release_date && !part.genre_ids?.includes(99) && !/^(self|himself|herself)\b/i.test(part.character ?? '')), votes = (part: Part) => Number(part.vote_count) || 0;
  return of.filter(part => votes(part) >= VOTES || Date.now() - Date.parse(part.release_date!) < 400 * DAY * 1000).map(part => ({id: Number(part.id), t: String(part.title ?? '').slice(0, 120), d: part.release_date!, n: votes(part),
    v: Math.round(((votes(part) * (Number(part.vote_average) || 0) + WEIGHT * MIDDLE) / (votes(part) + WEIGHT)) * 100) / 100, o: part.order ?? 0, ...posterOf(part)}));
});
export function starring(all: (Title & {n: number; v: number; o: number})[], how: string, at: number): Title[] {
  const day = new Date(at * 1000).toISOString().slice(0, 10), out = all.filter(title => title.d <= day).sort((a, b) => b.v - b.o * LESSER - (a.v - a.o * LESSER)), year = new Date((at - 400 * DAY) * 1000).toISOString().slice(0, 10);
  const lately = how === 'new' ? out.filter(title => title.d >= year).sort((a, b) => b.d.localeCompare(a.d)) : [];
  return [...lately, ...out.filter(title => title.n >= VOTES && !lately.includes(title))].slice(0, 30);
}
/* What a Right now row lists, by its catalog id: the same when it is chosen and when it is served. */
const GOING = /^foryou_(before|person_[a-z]+)_upnext_(\d+)(?:_(\d+))?$/;
async function goingOn(ask: Ask, id: string, at: number): Promise<Title[]> {
  const [, of, n, film] = GOING.exec(id) ?? [];
  if (!of) return [];
  if (of === 'before') {
    const parts = (await series(ask, Number(n)))?.parts ?? [], day = new Date(at * 1000).toISOString().slice(0, 10), until = parts.find(part => part.id === Number(film))?.d || day;
    return parts.filter(part => part.d && part.d < until && part.d <= day);
  }
  return starring(await creditsOf(ask, Number(n)) ?? [], of.slice(7), at);
}
/* The kept answer a Right now row is listed from, by its catalog id. */
const goingKind = (id: string): Want[] => {const [, of, n] = GOING.exec(id) ?? []; return !of ? [] : [of === 'before' ? SERIES_OF(Number(n)) : CREDITS_OF(Number(n))];};
/* What a person's own watching says of a pick (scored where each kind is made): what they have seen, their interest (watched,
   downloaded, played; newest first: rows.ts), their watchlist by type and TMDB id ('movie:27205'), and the two-letter code of their
   country ('' for none). NOBODY's for a hub's or a group's Home. */
interface Signals {seen: Watched; interest: Interest[]; listed: Set<string>; country: string}
const NOBODY: Signals = {seen: new Set(), interest: [], listed: new Set(), country: ''};
const tenth = (n: number) => Math.round(n * 10) / 10, isoOf = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
/* What is going on (moments.ts) that a row may be made of, each where enough of it is within the limit (`fit`), with what makes it
   about this person and timely (data.ts, ABOUT_THEM and TIMELY): a big release by their watchlist and what of its series they watched or
   downloaded, and by the days to its first day in cinemas in their country; with none listed for it, or no country known for them (a
   hub's or a group's Home: NOBODY), TMDB's own date for the film, which the reason says is the US's (or the country listed with it:
   Why, `where`); with nothing of theirs in it, timely NOT_THEIRS at most (data.ts, TIMELY.ahead); over for them once it is no longer
   timely there (day 17 after that day), or once they have seen the new film itself, anywhere the hub counts as seen (seen.ts); someone
   remembered or in the news by how many of their films the person watched or downloaded, and by the days since they died or were first
   in the news. */
async function goingFrom(ask: Ask, moments: Moment[], open: (item: Moment) => boolean, fit: (titles: Title[], type: 'movie') => Title[], mine: Signals, at: number): Promise<(Candidate & {shown: Title[]})[]> {
  const out: (Candidate & {shown: Title[]})[] = [], today = isoOf(at), theirs = (id: number) => mine.seen.has(`movie:${id}`) || mine.interest.some(item => item.type === 'movie' && item.tmdb === id);
  for (const item of moments) if (open(item)) {
    const {until, days, ...pick} = item, all = await goingOn(ask, pick.serve ?? '', at), shown = fit(all, 'movie');
    if (shown.length < (item.kind === 'ahead' ? 1 : ENOUGH)) continue;
    const why: Why = {...pick.why}, parts: Partial<Parts> = {};
    if (item.kind === 'ahead') {
      const film = Number(GOING.exec(pick.serve ?? '')?.[3]), hits = all.filter(part => mine.seen.has(`movie:${part.id}`)).map(part => part.t);
      // Seen the new film already: nothing left to be ready for.
      if (mine.seen.has(`movie:${film}`)) continue;
      const got = !hits.length ? mine.interest.find(had => had.type === 'movie' && (had.how === 'downloaded' || had.how === 'played') && all.some(part => part.id === had.tmdb)) : undefined;
      if (mine.listed.has(`movie:${film}`)) why.list = true;
      if (hits.length) why.had = hits; else if (got) {why.had = [got.name]; why.how = got.how as 'downloaded' | 'played';}
      const here = mine.country ? days?.[mine.country.toLowerCase()] : undefined, own = why.seen ? isoOf(why.seen) : '', out = here ?? own, d = out ? daysFrom(today, out) : 0;
      // Over where they watch once it is no longer timely there, though still on where it comes later.
      if (out && d < 0 && !TIMELY.release(d)) continue;
      if (out) why.out = out;
      if (!here && own) {const where = days?.us === own ? 'us' : Object.keys(days ?? {}).sort().find(cc => days![cc] === own); if (where) why.where = where;}
      parts.A = ABOUT_THEM.ahead(!!why.list, !!hits.length, !!got); parts.T = out ? TIMELY.ahead(d, parts.A) : 0;
    } else {
      const n = shown.filter(title => theirs(title.id)).length;
      if (n) why.n = n;
      parts.A = ABOUT_THEM.people(n);
      // (When they were first in the news, so T rolls on with the day: data.ts, timelyAt.)
      if (item.kind === 'talked') why.since = until - NEWS * DAY;
      parts.T = tenth(item.kind === 'remember' ? TIMELY.death((at - (why.seen ?? at)) / DAY) : TIMELY.news((at - (until - NEWS * DAY)) / DAY));
    }
    out.push({pick: {...pick, why, parts}, titles: shown.length, quality: mean(shown), shown});
  }
  return out;
}
/* What is going on as a hub's or a group's Home shows it on the site, scored as at a person's pick (data.ts, scoreOf) with nobody's own
   watching in it, by the hub's or the group's order of kinds: what is going on is the hub's, so this is what someone with nothing more
   of their own sees (someone's own picks may differ: a release on their watchlist counts for more, their own rows can come first, and
   their own limit and order count). From what is kept: TMDB is asked only for an answer an older version of the hub kept, at most once
   an hour. Under a limit, by the ratings kept for the first few people of the hub or group, judged as for nobody's country
   (limit.ts, passes: the US's, then where it is from), as a release's day goes by nobody's here. The season is said by its name, with its
   posters once someone's pick today has looked it up, and so is the year's best in its weeks. New to stream and a Top 10 go by where
   each person watches, so they are said as kinds (`each`). `going`: everything on, down the order (the site puts them in places with data.ts, arrange); `pick`: what
   arrange puts first (learned:D-PK-10). `barred`: something is going on, and none of it fits. */
export type Going = Pick & {posters: string[]; each?: true};
export async function goingHere(env: Env, hub: string, moments: Moment[], limit: Limit, off: string[], order?: string[], group?: string, time = now()): Promise<{pick: Going | null; going: Going[]; barred: boolean}> {
  const open = (item: Moment) => !off.includes(item.kind), on = moments.filter(open), day = new Date(time * 1000).toISOString().slice(0, 10), season = !off.includes('seasonal') ? seasonOf(day.slice(5)) : undefined;
  const year = !off.includes('year') ? yearOf(day) : '';
  const searched = season && searchPath('movie', ratedFor(seasonSearch(season), limit), day), wants = [...on.flatMap(item => goingKind(item.serve ?? '')), ...(season ? [SEARCH_OF('movie', ratedFor(seasonSearch(season), limit), day)] : []),
    ...(year ? YEAR_TYPES.flatMap(type => suggestKinds(yearId(type, year))) : [])];
  const ask = askFor(env, hub, '', 0), [rated] = wants.length ? await readAhead(ask, wants, limit !== 'all' ? [env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ?1 AND kind IN (?2, ?3) AND person IN (SELECT id FROM people WHERE hub = ?1 AND (?4 IS NULL OR grp = ?4) ORDER BY created, id LIMIT 4)').bind(hub, RATINGS, RECS, group ?? null)] : []) : [];
  // Only an answer an older version of the hub kept is asked for again, at most once an hour.
  if ([...ask.held.values()].some(row => row && row.recipe < RECIPE && time - row.at > RENEW_AFTER)) {ask.key = await getSecret<string>(env, hub, HUB, 'key:tmdb') ?? ''; if (ask.key) ask.renew = {left: RENEWS};}
  const certs: Record<string, string> = Object.assign({}, ...(rated?.results ?? []).map(row => read<{certs?: Record<string, string>}>((row as {items: string}).items, {}).certs ?? {}));
  const found: (Candidate & {shown: Title[]; each?: true})[] = await goingFrom(ask, on, open, titles => limit === 'all' ? titles : titles.filter(title => passes('movie', certs[tagOf({type: 'movie', tmdb: title.id})], limit)), NOBODY, time);
  const listed = searched ? await discover(ask, 'movie', ratedFor(seasonSearch(season), limit), day) : null;
  if (season && (!listed || listed.length >= ENOUGH)) found.push({pick: {kind: 'seasonal', key: `seasonal:${season.id}`, name: season.name, type: 'movie', why: {title: season.name, out: holidayOf(season, day)}, parts: {T: TIMELY.season(inHeart(season, day))}}, titles: listed?.length ?? 0, quality: listed ? mean(listed) : 0, shown: listed ?? []});
  // The year's best as someone's pick today kept it (candidates; nothing is asked here), each where enough of it fits the limit.
  if (year) for (const type of YEAR_TYPES) {
    const titles: Title[] = [];
    for (let page = 1; page <= YEAR_PAGES; page++) titles.push(...await suggestion(ask, yearId(type, year), page, day));
    const shown = yearRanked(titles, type).filter(title => limit === 'all' || passes(type, certs[tagOf({type, tmdb: title.id})], limit));
    if (shown.length >= ENOUGH) found.push({pick: {kind: 'year', key: `year:${type}`, name: yearName(type, year), type, serve: yearId(type, year), why: {title: year}, parts: {T: tenth(TIMELY.year(day))}}, titles: shown.length, quality: mean(shown), shown});
  }
  for (const kind of ['new', 'top10']) if (!off.includes(kind)) found.push({pick: {kind, key: `${kind}:each`, name: FOR_YOU_KINDS.find(item => item.id === kind)!.title, type: 'movie', parts: {T: TIMELY.chart()}}, titles: 0, quality: 0, shown: [], each: true});
  const ranked = found.map(item => ({...scoreOf(withQuality(item), orderOf(order)), posters: item.shown.flatMap(title => title.p ? [`https://image.tmdb.org/t/p/w342${title.p}`] : []).slice(0, 20), ...(item.each ? {each: true as const} : {})})).sort((a, b) => (b.parts.K - a.parts.K) || b.score - a.score);
  if (ask.writes.length) await env.DB.batch(ask.writes);
  return {pick: arrange(ranked, ['first']).picks.first ?? null, going: ranked, barred: !!on.length && !found.some(item => MOMENT_KINDS.includes(item.pick.kind)) && limit !== 'all'};
}
// `a`: the day its newest episode came out; `n`: the next one to come, with its day (ahead.ts reads both); `e`: how many episodes
// it has (seeding); `o`: where it is from (two at most) and `l`: its language, for the films akin to it (kin.ts). An answer kept from
// before they were has none of them, for the day it is kept.
export interface Show {t: string; g: number[]; last: [number, number] | null; a?: string; n?: [number, number, string] | null; e?: number; o?: string[]; l?: string}
type Episode = {season_number?: number; episode_number?: number; air_date?: string | null} | null;
export const show = (ask: Ask, id: number) => tmdb<Show>(ask, ...SHOW_OF(id), body => {
  const b = body as {name?: string; genres?: {id: number}[]; last_episode_to_air?: Episode; next_episode_to_air?: Episode; number_of_episodes?: number; origin_country?: unknown; original_language?: unknown}, day = (episode: Episode | undefined) => /^\d{4}-\d\d-\d\d$/.test(episode?.air_date ?? '') ? episode!.air_date! : '';
  const from = Array.isArray(b.origin_country) ? b.origin_country.map(String).filter(cc => /^[A-Z]{2}$/.test(cc)).slice(0, 2) : [], language = typeof b.original_language === 'string' && /^[a-z]{2}$/.test(b.original_language) ? b.original_language : '';
  return {t: String(b.name ?? '').slice(0, 120), g: (b.genres ?? []).map(g => g.id), last: b.last_episode_to_air ? [Number(b.last_episode_to_air.season_number), Number(b.last_episode_to_air.episode_number)] : null,
    a: day(b.last_episode_to_air), n: b.next_episode_to_air && day(b.next_episode_to_air) ? [Number(b.next_episode_to_air.season_number), Number(b.next_episode_to_air.episode_number), day(b.next_episode_to_air)] : null,
    ...(Number(b.number_of_episodes) > 0 ? {e: Number(b.number_of_episodes)} : {}), ...(from.length ? {o: from} : {}), ...(language ? {l: language} : {})};
});
/* A show they dropped, or hid from their progress, on Trakt (rows.ts, droppedShows: by key, with when) seeds nothing from then on, as a
   title left out for good seeds nothing: dropped is disliked. One dropped within a day after they finished its last episode out
   (`done`) is done, not disliked, and may still seed (learned:D-PK-13); one whose drop time is not known stops, as before. A show's
   tag is `s<TMDB id>` (tagOf), which its drop is kept under as `series:<id>`. True when it no longer seeds. */
export function stopsSeeding(tag: string | undefined, done: number | undefined, dropped: Map<string, number> | undefined): boolean {
  const show = /^s(\d{1,9})$/.exec(tag ?? ''), at = show ? dropped?.get(`series:${show[1]}`) : undefined;
  return at !== undefined && !(done && at && at >= done && at - done <= DONE_WITHIN);
}
const DONE_WITHIN = DAY;
/* When they finished a show's last episode out (unix seconds): the furthest episode of it they finished (`ep`, rows.ts, nth) is the
   last one out (`last`, TMDB's: Show), at when they finished it (`at`). None when not, or not known. */
const doneAt = (ep: number, at: number, last: Show['last'] | undefined): number | undefined => last && last[0] > 0 && ep >= episodeOf(last[0], last[1]) ? at : undefined;
// The furthest episode of a show they finished, and when (rows.ts, Item: ep, eps, epAt); -1 for none.
const furthest = (item: Interest) => Math.max(item.ep ?? -1, ...(item.eps ?? []));
/* Whether a show dropped at `at` (unix seconds) may have been done then: dropped within a day after its furthest episode finished. Only
   then is the show looked up (its last episode out, TMDB's, kept a day or more), so a drop costs no call otherwise. */
const nearly = (at: number | undefined, finished: {ep: number; at: number} | undefined): finished is {ep: number; at: number} => !!at && !!finished && finished.ep >= 0 && at >= finished.at && at - finished.at <= DONE_WITHIN;
/* The titles of `items` that still seed after what they dropped (stopsSeeding). */
export async function undropped<T extends Interest>(ask: Ask, items: T[], dropped: Map<string, number> | undefined): Promise<T[]> {
  const out: T[] = [];
  for (const item of items) {
    const at = item.type === 'series' && item.tmdb ? dropped?.get(`series:${item.tmdb}`) : undefined, finished = {ep: furthest(item), at: item.epAt ?? item.at};
    if (at === undefined && !titleKeys(item).some(key => dropped?.has(key))) {out.push(item); continue;}
    if (nearly(at, finished) && !stopsSeeding(tagOf(item), doneAt(finished.ep, finished.at, (await show(ask, item.tmdb!))?.last), dropped)) out.push(item);
  }
  return out;
}
/* The seeds of the day's picks that no longer seed (stopsSeeding), wherever the day's picks are used again (stayOf, dayOf), so a show
   dropped after the day's pick stops its rows at the next layout (learned:D-PK-13): what each pick kept of the furthest episode they
   had finished (`finished`) tells, with the show's last episode out where it was dropped within a day after that (`lookup`). */
async function stoppedOf(picks: Pick[], dropped: Map<string, number> | undefined, lookup: (id: number) => Promise<Show['last'] | undefined>): Promise<Set<string>> {
  const out = new Set<string>();
  if (!dropped?.size) return out;
  for (const pick of picks) {
    const show = /^s(\d{1,9})$/.exec(pick.seed ?? ''), at = show ? dropped.get(`series:${show[1]}`) : undefined;
    if (!show || at === undefined || out.has(pick.seed!)) continue;
    const done = nearly(at, pick.finished) ? doneAt(pick.finished.ep, pick.finished.at, await lookup(Number(show[1]))) : undefined;
    if (stopsSeeding(pick.seed, done, dropped)) out.add(pick.seed!);
  }
  return out;
}
/* The titles of `items` (newest first) that may seed Because you watched, here and in Recommended (recs.ts), in their order: a film
   watched, anything downloaded, and a show they finished SEED_EPISODES episodes of (rows.ts, eps: what they finished here, and
   the episodes their Trakt history and MDBList give), or every episode of one that has fewer. How many a show has is TMDB's
   (show), asked only of a show with an episode or two finished, the newest SEED_SHOWS of those at most; a show not asked of, or
   whose count is not known, does not seed. A show watched too little that they downloaded too seeds as a download (one played with
   no report, as that), and one with an episode played part of since as that (`partly`). A title played part of here alone (`share`:
   rows.ts, partlyOf) seeds by how far (learned:D-PK-5). */
export async function seeding<T extends Interest>(ask: Ask, items: T[], most = SEED_SHOWS): Promise<T[]> {
  const out: T[] = [];
  let looked = 0;
  for (const item of items) {
    const done = item.eps?.length ?? 0;
    if (item.type === 'movie' || item.how || item.share !== undefined || done >= SEED_EPISODES) {out.push(item); continue;}
    if (done && item.tmdb && looked < most) {
      looked++;
      const all = (await show(ask, item.tmdb))?.e;
      if (all && done >= all) {out.push(item); continue;}
    }
    if (item.fetched) out.push({...item, how: item.fetched} as T);
    else if (item.partly !== undefined) out.push({...item, share: item.partly} as T);
  }
  return out;
}
/* A TMDB search with its dates as AIOMetadata works them out (4.2.3, addon/lib/tmdbDiscoverDateTokens.ts): today, or so many days or
   years before it. A date it does not know is left out, as there. */
const LAST_MONTH = '__tmdb_date__:last_month:from';
const concrete = (params: Record<string, string>, day: string) => Object.fromEntries(Object.entries(params).flatMap(([key, value]) => {
  const [, preset, bound] = /^__tmdb_date__:(\w+):(from|to)$/.exec(value) ?? [], to = new Date(`${day}T12:00:00Z`);
  if (!preset) return [[key, value]];
  const days = preset === 'last_month' ? 30 : Number(/^last_(\d{1,5})_days$/.exec(preset)?.[1]) || 0, years = preset === 'last_year' ? 1 : Number(/^last_(\d+)_years$/.exec(preset)?.[1]) || 0;
  if (preset !== 'today' && !days && !years) return [];
  if (bound === 'from') {to.setUTCDate(to.getUTCDate() - days); to.setUTCFullYear(to.getUTCFullYear() - years);}
  return [[key, to.toISOString().slice(0, 10)]];
}));
export const searchPath = (type: 'movie' | 'series', params: Record<string, string>, day: string) => `discover/${type === 'movie' ? 'movie' : 'tv'}?${new URLSearchParams(concrete(params, day)).toString()}`;
export const SEARCH_OF = (type: 'movie' | 'series', params: Record<string, string>, day: string): Want => ['search', searchPath(type, params, day)];
export const discover = (ask: Ask, type: 'movie' | 'series', params: Record<string, string>, day: string) => tmdb(ask, ...SEARCH_OF(type, params, day), listed);

/* ---------- suggestions: a TMDB search, or a director's films, served by the hub ---------- */
/* What each asks, from its catalog id alone: the same when it is picked, when it is served, and where AIOMetadata runs it under a
   content limit. A director's films are none of these: their credits as director (directed, below), which the hub serves under a
   limit too (TMDB's search can ask only for anyone who worked on a film, whatever the job).
   - New to stream: films that came out to stream in the last month, in their country (TMDB's digital release date there, type 4;
     with no country, its own). A film out on disc alone (type 5) is not new to stream (learned:D-UI-1: one meaning for "new"). Only
     release_date follows the release type, so that is the date asked by. */
const SEARCHES: Record<string, (of: string) => {type: 'movie' | 'series'; params: Record<string, string>}> = {
  genres: genre => ({type: 'movie', params: {with_genres: genre, sort_by: 'vote_average.desc', 'vote_count.gte': '500', 'primary_release_date.lte': TODAY}}),
  different: genre => ({type: 'movie', params: {with_genres: genre, sort_by: 'vote_average.desc', 'vote_count.gte': '1000', 'primary_release_date.lte': TODAY}}),
  new: cc => ({type: 'movie', params: {with_release_type: STREAM_RELEASE, 'release_date.gte': LAST_MONTH, 'release_date.lte': TODAY, ...(cc === 'world' ? {} : {region: cc.toUpperCase()}), sort_by: 'popularity.desc', 'vote_count.gte': '10'}}),
  popular: type => ({type: type === 'series' ? 'series' : 'movie', params: POPULAR[type === 'series' ? 'series' : 'movie']}), acclaimed: () => ({type: 'movie', params: ACCLAIMED}),
  year: of => yearSearch(of),
};
/* The year's best (`of`: 'movie_2026' or 'series_2026'): what is rated YEAR_LEAST or more with enough votes to stand by (YEAR_VOTES),
   most voted first, YEAR_PAGES pages, ranked here by weighted rating (yearRanked; data.ts, yearRating): films first out
   that year (TMDB's own date) that are out to stream or buy at home somewhere by today (TMDB's release types 4 and 5, digital or disc),
   so nothing in it is in cinemas only; shows first aired that year by today, less news, reality and talk shows. Every row the hub
   fills is filtered by the person's content limit (limit.ts, fitting), and the pick counts only what passes it (candidates, `fit`), so
   this is the one search under a limit too. */
const YEAR_VOTES = {movie: 300, series: 100}, NOT_SHOWS = '10763|10764|10767';
const yearSearch = (of: string): {type: 'movie' | 'series'; params: Record<string, string>} => {
  const [type, year] = of.split('_'), from = `${year}-01-01`;
  const rated = {'vote_average.gte': String(YEAR_LEAST), sort_by: 'vote_count.desc'};
  return type === 'series' ? {type: 'series', params: {'first_air_date.gte': from, 'first_air_date.lte': TODAY, without_genres: NOT_SHOWS, 'vote_count.gte': String(YEAR_VOTES.series), ...rated}}
    : {type: 'movie', params: {'primary_release_date.gte': from, 'primary_release_date.lte': `${year}-12-31`, with_release_type: HOME_RELEASE, 'release_date.lte': TODAY, 'vote_count.gte': String(YEAR_VOTES.movie), ...rated}};
};
// The year's best as listed: each title once, the highest weighted rating first.
const yearRanked = (titles: Title[], type: 'movie' | 'series') => onceEach(titles).sort((a, b) => yearRating(type, b.v, b.n ?? 0) - yearRating(type, a.v, a.n ?? 0));
const yearId = (type: 'movie' | 'series', year: string) => `foryou_year_${type}_${year}`;
// A row of the year's best, named plainly: "Best films of 2026", "Best shows of 2026".
const yearName = (type: 'movie' | 'series', year: string) => `Best ${type === 'movie' ? 'films' : 'shows'} of ${year}`;
const SUGGESTS = /^foryou_(crew|genres|different|new|year|popular|acclaimed)_(.+)$/;
// PAGES: how many of TMDB's pages (of 20) a row goes on (YEAR_PAGES for the year's best, ranked after it is read). SHOWN: how many of
// what is left it lists.
const PAGES = 2, YEAR_PAGES = 3, SHOWN = 40, pagesOf = (kind: string) => kind === 'year' ? YEAR_PAGES : PAGES;
/* The films someone directed (TMDB's credits, their job Director), out and voted on fifty times or more, the most popular first. The
   path is not creditsOf's: the same answer, of which each keeps its own part. */
const directedPath = (id: string) => `person/${id}/movie_credits?language=en-US`;
const DIRECTED_OF = (id: string): Want => ['directed', directedPath(id)], SUGGESTION_OF = (id: string, page: number): Want => ['suggestion', `${id}.${page}`];
const directed = (ask: Ask, id: string) => tmdb(ask, ...DIRECTED_OF(id), body => {
  const films = ((body as {crew?: (Part & {job?: string; popularity?: number})[]}).crew ?? []).filter(part => part.job === 'Director' && Number(part.id) > 0 && !part.adult && part.release_date && Number(part.vote_count) >= 50);
  return [...new Map(films.map(part => [part.id, part])).values()].sort((a, b) => (Number(b.popularity) || 0) - (Number(a.popularity) || 0)).slice(0, 100).map((part): Title => ({id: Number(part.id), t: String(part.title ?? '').slice(0, 120), v: Number(part.vote_average) || 0, d: part.release_date!}));
});
/* A page of one, kept by the row and the page (so a feed finds what the pick asked for today, and yesterday's while TMDB does not
   answer). `suggestKinds`: what it is kept as. */
const suggestKinds = (id: string): Want[] => {const [, kind, of] = SUGGESTS.exec(id)!; return kind === 'crew' ? [DIRECTED_OF(of)] : Array.from({length: pagesOf(kind)}, (_, n) => SUGGESTION_OF(id, n + 1));};
async function suggestion(ask: Ask, id: string, page: number, day: string): Promise<Title[]> {
  const [, kind, of] = SUGGESTS.exec(id)!;
  if (kind === 'crew') return page > 1 ? [] : (await directed(ask, of) ?? []).filter(title => title.d <= day);
  const {type, params} = SEARCHES[kind](of);
  return await cached(ask, ...SUGGESTION_OF(id, page), () => tmdbUrl(ask, searchPath(type, {...params, page: String(page)}, day)), kind === 'year' ? withGenres : listed) ?? [];
}
const onceEach = (titles: Title[]) => [...new Map(titles.map(title => [title.id, title])).values()];

/* ---------- serving a pick the hub fills (rows.ts) ---------- */
/* A person's content limit as it stands now: their own, else their group's, else the hub's. null when they are gone. */
export async function limitOf(env: Env, hub: string, person: string): Promise<Limit | null> {
  const who = await env.DB.prepare('SELECT p.data AS mine, g.data AS theirs, h.data AS top FROM people p JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN hubs h ON h.id = p.hub WHERE p.hub = ? AND p.id = ?').bind(hub, person).first<{mine: string; theirs: string; top: string}>();
  if (!who) return null;
  const settings = (text: string, at: string) => (JSON.parse(text) as Record<string, {limit?: Limit}>)[at] ?? {};
  return settings(who.mine, 'settings').limit ?? settings(who.theirs, 'settings').limit ?? settings(who.top, 'defaults').limit ?? 'all';
}
type Watched = Set<string>;
export const unseen = (titles: Title[], type: 'movie' | 'series', seen: Watched) => titles.filter(title => !seen.has(`${type}:${title.id}`));
const asItems = (titles: Title[], type: 'movie' | 'series'): Item[] => titles.map(title => ({id: `tmdb:${title.id}`, type, name: title.t}));
/* The titles of a For you row the hub serves, from its catalog id alone, less what the person has seen (seen.ts), or with "Watched
   titles" Shown everywhere what they have seen after the rest (seen.ts, seenLast). Under a content limit the list is filtered where
   every row is (rows.ts, rows: limit.ts, fitting). */
export async function served(env: Env, hub: string, person: string, id: string, type: 'movie' | 'series', opened?: Opened): Promise<Item[]> {
  const key = await getSecret<string>(env, hub, HUB, 'key:tmdb');
  if (!key) return [];
  const [, kind, rest] = /^foryou_([a-z0-9]+)_(.+)$/.exec(id)!, top = kind === 'top10' ? rest.split('_') : null;
  // Only the answers this row reads, by key; with what they have seen and their Watched titles (seen.ts), in the same trip, for a row that leaves it out.
  const wants = kind === 'because' ? [RECS_OF(rest[0] === 'm' ? 'movie' : 'series', Number(rest.slice(1)))] : kind === 'series' ? [SERIES_OF(Number(rest))] : kind === 'actor' ? [CREDITS_OF(Number(rest))] : GOING.test(id) ? goingKind(id) : top ? [TOP10_OF(top[0])] : SUGGESTS.test(id) ? suggestKinds(id) : rest.split('-').map(show => SHOW_OF(Number(show)));
  const ask = askFor(env, hub, key, 3), theirs = await readAhead(ask, wants, GOING.test(id) || top ? [] : [...seenAsk(env, hub, person), watchedAsk(env, hub, person)]);
  // Right now and a Top 10 list everything, watched or not.
  if (GOING.test(id) || top) {
    const chart = top ? (await chartsOf(ask, top[0]))?.find(item => item.id === `${top[1]}.${top[2]}`) : undefined;
    const list = top ? (chart && typeOf(top[2]) === type ? asItems(chart.e, type) : []) : asItems(await goingOn(ask, id, now()), 'movie');
    if (ask.writes.length) await env.DB.batch(ask.writes);
    return list;
  }
  let {keys: seen, last, whole} = await seenFrom(env, hub, person, theirs);
  const watched = watchedIn(theirs[6]), left = (titles: Title[], type: 'movie' | 'series', most?: number) => seenLast(titles, title => seen.has(`${type}:${title.id}`), watched, most);
  // Not all of it yet (an account just connected, or its whole history still to be read): what they watched is read as far as a row
  // may (rows.ts, watchedOf). An account of theirs that has never answered: what they watched is not known, so a row made from it
  // lists nothing rather than titles they may have watched. One that is not (a search, a stand-in) leaves out what is known, so a
  // Home never has an empty one for it.
  if (!whole) {
    const {known} = await watchedOf(env, hub, person, undefined, undefined, undefined, opened);
    if (!known && !SUGGESTS.test(id)) return [];
    ({keys: seen, last} = await seenOf(env, hub, person));
  }
  let out: Item[] = [];
  if (kind === 'because') out = asItems(left(await recommended(ask, rest[0] === 'm' ? 'movie' : 'series', Number(rest.slice(1))) ?? [], type), type);
  // A series is a set to finish: all of it that is out, what is left of it first, in order, then what they have seen. (Only one they
  // have seen some of, with some left, is picked; it stays whole until the next pick, so it is never empty.)
  else if (kind === 'series') {
    const parts = (await series(ask, Number(rest)))?.parts.filter(part => part.d && part.d <= new Date().toISOString().slice(0, 10)) ?? [], left = unseen(parts, 'movie', seen);
    out = asItems([...left, ...parts.filter(part => !left.includes(part))], 'movie');
  }
  // An actor's films as Remembering lists them, less what they have seen (candidates, More with an actor).
  else if (kind === 'actor') out = asItems(left(starring(await creditsOf(ask, Number(rest)) ?? [], 'best', now()), 'movie'), 'movie');
  else if (SUGGESTS.test(id)) {
    const day = new Date().toISOString().slice(0, 10), titles: Title[] = [];
    for (let page = 1; page <= pagesOf(kind); page++) titles.push(...await suggestion(ask, id, page, day));
    out = kind === 'crew' || SEARCHES[kind](rest).type === type ? asItems(left(kind === 'year' ? yearRanked(titles, type) : onceEach(titles), type, SHOWN), type) : [];
  }
  // Pick back up: less a show watched again since it was picked (it was three weeks at least then).
  else if (kind === 'upnext') out = rest.split('-').map(Number).filter(show => (last.get(`series:${show}`) ?? 0) < now() - LEFT).map(show => ({id: `tmdb:${show}`, type: 'series' as const, name: peekAnswer<Show>(ask, ...SHOW_OF(show))?.t ?? ''}));
  if (ask.writes.length) await env.DB.batch(ask.writes);
  return out;
}

/* ---------- the Top 10 charts ---------- */
/* The country a person's Top 10 and New to stream are for: where they last played something here, else where they last downloaded
   something, else the world. By the two-letter code the place ends with, every country the charts have a file for (FlixPatrol
   names its files by country: 0xConstant1/fp-crawler; the codes as AIOMetadata 4.2.1 pairs them, configure/src/data/flixpatrol.ts).
   A name the file's own does not spell is after a bar. */
const COUNTRIES: Record<string, string> = {AL: 'albania', DZ: 'algeria', AG: 'antigua-and-barbuda|Antigua and Barbuda', AR: 'argentina', AM: 'armenia', AU: 'australia', AT: 'austria', AZ: 'azerbaijan',
  BS: 'bahamas|the Bahamas', BH: 'bahrain', BD: 'bangladesh', BY: 'belarus', BE: 'belgium', BZ: 'belize', BO: 'bolivia', BA: 'bosnia-and-herzegovina|Bosnia and Herzegovina', BW: 'botswana', BR: 'brazil',
  BG: 'bulgaria', KH: 'cambodia', CA: 'canada', CL: 'chile', CO: 'colombia', CR: 'costa-rica', HR: 'croatia', CY: 'cyprus', CZ: 'czech-republic|the Czech Republic', DK: 'denmark', DM: 'dominica',
  DO: 'dominican-republic|the Dominican Republic', EC: 'ecuador', EG: 'egypt', EE: 'estonia', FI: 'finland', FR: 'france', GM: 'gambia|the Gambia', DE: 'germany', GH: 'ghana', GR: 'greece', GT: 'guatemala',
  HN: 'honduras', HK: 'hong-kong', HU: 'hungary', IS: 'iceland', IN: 'india', ID: 'indonesia', IQ: 'iraq', IE: 'ireland', IL: 'israel', IT: 'italy', JM: 'jamaica', JP: 'japan', JO: 'jordan',
  KZ: 'kazakhstan', KE: 'kenya', KW: 'kuwait', LA: 'laos', LV: 'latvia', LB: 'lebanon', LY: 'libya', LT: 'lithuania', LU: 'luxembourg', MY: 'malaysia', MT: 'malta', MR: 'mauritania', MU: 'mauritius',
  MX: 'mexico', MD: 'moldova', MN: 'mongolia', ME: 'montenegro', MA: 'morocco', MZ: 'mozambique', NA: 'namibia', NL: 'netherlands|the Netherlands', NZ: 'new-zealand', NI: 'nicaragua', NE: 'niger',
  NG: 'nigeria', MK: 'north-macedonia', NO: 'norway', OM: 'oman', PK: 'pakistan', PA: 'panama', PY: 'paraguay', PE: 'peru', PH: 'philippines|the Philippines', PL: 'poland', PT: 'portugal', QA: 'qatar',
  RO: 'romania', SV: 'salvador|El Salvador', SA: 'saudi-arabia', RS: 'serbia', SG: 'singapore', SK: 'slovakia', SI: 'slovenia', ZA: 'south-africa', KR: 'south-korea', ES: 'spain', LK: 'sri-lanka',
  SE: 'sweden', CH: 'switzerland', TW: 'taiwan', TJ: 'tajikistan', TH: 'thailand', TT: 'trinidad-and-tobago|Trinidad and Tobago', TN: 'tunisia', TR: 'turkey', UG: 'uganda', UA: 'ukraine',
  AE: 'united-arab-emirates|the UAE', GB: 'united-kingdom|the UK', US: 'united-states|the US', UY: 'uruguay', VE: 'venezuela', VN: 'vietnam', YE: 'yemen', ZW: 'zimbabwe'};
/* A country's file, its code as AIOMetadata's chart ids take it ('world' for none), and its name in a sentence. */
export function countryOf(code: string): {slug: string; cc: string; place: string} {
  const [slug, name] = (COUNTRIES[code] ?? '').split('|');
  if (!slug) return {slug: 'world', cc: 'world', place: 'the world'};
  return {slug, cc: code.toLowerCase(), place: name ?? slug.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ')};
}
/* A chart as kept: its id in the file ('netflix.movies', 'netflix.kids-tv-shows'), the service's name, and its titles. Only the
   charts of films or of shows, a service's own or its kids' (an `overall` chart mixes both, and AIOMetadata would read it in
   place of a missing one). */
interface Chart {id: string; n: string; e: Title[]}
const CHART = /^([a-z0-9-]{1,40})\.(movies|series|kids-movies|kids-tv-shows)$/;
export const typeOf = (category: string): 'movie' | 'series' => category === 'movies' || category === 'kids-movies' ? 'movie' : 'series';
const chartsKind = (slug: string) => `top10:${slug}`, TOP10_OF = (slug: string): Want => ['top10', chartsKind(slug)];
export const CHARTS_OF = (slug: string): Want => ['charts', `charts:${slug}`];
/* A service's name where a file does not give one (as AIOMetadata 4.2.1 names them, configure/src/data/flixpatrol.ts), else its id
   in words. */
const SERVICES: Record<string, string> = {netflix: 'Netflix', disney: 'Disney+', 'hbo-max': 'HBO Max', 'amazon-prime': 'Prime Video', 'apple-tv': 'Apple TV+', paramount: 'Paramount+', hulu: 'Hulu', peacock: 'Peacock'};
const serviceName = (id: string) => SERVICES[id] ?? id.split('-').map(word => word[0].toUpperCase() + word.slice(1)).join(' ');
/* A country's charts, kept per hub with TMDB's answers (one file a day: the world's is global.json). */
const chartsOf = (ask: Ask, slug: string) => flix(ask, slug === 'world' ? 'global' : slug, chartsKind(slug), body => ((body as {charts?: {catalog_id?: string; platform?: string; entries?: {tmdb?: {id?: number} | null; title?: string}[]}[]}).charts ?? [])
  .filter(chart => CHART.test(chart.catalog_id ?? '')).map((chart): Chart => ({id: chart.catalog_id!, n: String(chart.platform ?? '').slice(0, 40) || serviceName(chart.catalog_id!.split('.')[0]),
    e: (chart.entries ?? []).filter(entry => Number(entry.tmdb?.id) > 0).slice(0, 10).map(entry => ({id: Number(entry.tmdb!.id), t: String(entry.title ?? '').slice(0, 120), v: 0, d: ''}))})));

/* ---------- picking ---------- */
// The seasons (data.ts, SEASONS).
const seasonOf = (mmdd: string) => SEASONS.find(item => mmdd >= item.from && mmdd <= item.to);
const seasonSearch = (season: Season): Record<string, string> => ({with_keywords: season.keyword, sort_by: 'popularity.desc', 'vote_count.gte': '50', 'primary_release_date.lte': TODAY});
// A season's holiday this year, for the reason ("17 days to Christmas"); whether a day is in its heart: data.ts, inHeart.
const holidayOf = (season: Season, day: string) => `${day.slice(0, 4)}-${season.day}`;
// The kinds made from what is going on (moments.ts).
const MOMENT_KINDS = ['ahead', 'remember', 'talked'];
// The year's best: a row of its films and one of its shows (yearSearch).
const YEAR_TYPES = ['movie', 'series'] as const;
// A TMDB search for films as AIOMetadata will run it under a content limit: rated ones only.
const ratedFor = (params: Record<string, string>, limit: Limit) => limit === 'all' ? params : {...params, certification_country: 'US', certification: limit === 'kids' ? 'G|PG' : 'G|PG|PG-13'};
const GENRES: Record<number, string> = {28: 'Action', 12: 'Adventure', 16: 'Animated', 35: 'Comedy', 80: 'Crime', 99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History', 27: 'Horror', 10402: 'Music', 9648: 'Mystery',
  10749: 'Romance', 878: 'Sci-fi', 53: 'Thriller', 10752: 'War', 37: 'Western'};
// TMDB's genres for shows alone, as the film genre each is nearest to: the rows are of films.
const FILM_GENRE: Record<number, number> = {10759: 28, 10762: 10751, 10765: 878, 10768: 10752};
// Those something different may be, in order.
const FILM_GENRES = [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 10752, 37];
// Under a content limit the genre itself is kept to suit it, not only the titles in it: for children animated, adventure, comedy,
// family, fantasy and music; for teens anything but horror.
const GENRES_FOR: Partial<Record<Limit, number[]>> = {kids: [16, 12, 35, 10751, 14, 10402], teen: FILM_GENRES.filter(genre => genre !== 27)};
// A row needs at least this many titles to be picked, not yet seen unless it lists those too (a series or shows to pick back up need
// just one).
const ENOUGH = 4, LEFT = 21 * DAY;
// Watching older than this is "older" for because-you-watched: two of it a day have their turn (candidates).
const OLD = 60 * DAY;
// How many titles someone can leave out for good (the oldest goes first); how many of one kind a day's options hold for the site (the
// best of each: the rest wait for another day); how many of the latest days' picks are remembered by key for placeAsked.
const NEVER = 20, REMEMBER = 12;
// Films out to stream or buy at home (TMDB's release types: 4 digital, 5 physical), for the year's best; out to stream (digital alone),
// for New to stream; and how many titles on a watchlist are tried for its one "Because X is on your watchlist" (the newest added first:
// one with too little to suggest gives way to the next).
const HOME_RELEASE = '4|5', STREAM_RELEASE = '4', SAVED_TRIES = 2;
// The days a pick that is not timely loses for having been shown (data.ts, Parts F): the last three, 5 each.
const FRESH_DAYS = 3, FRESH_LESS = 5;
/* One candidate: its pick (with what makes it about them and timely, A and T), and how full and well rated its row is. */
interface Candidate {pick: Pick; old?: boolean; titles: number; quality: number}
const mean = (titles: Title[]) => titles.length ? titles.slice(0, 10).reduce((sum, title) => sum + title.v, 0) / Math.min(10, titles.length) / 10 : 0;
/* Q: how good the row is, how full (twenty titles) and how well rated, three times, 6 at most: a tiebreaker within a kind. */
const withQuality = (item: Candidate): Pick => ({...item.pick, parts: {...item.pick.parts, Q: tenth(Math.min(6, 3 * (Math.min(1, item.titles / 20) + item.quality)))}});
export const tagOf = (item: {type: 'movie' | 'series'; tmdb?: number}) => `${item.type === 'movie' ? 'm' : 's'}${item.tmdb}`;
/* What a person's picks go on (gather, below). `interest`: what they watched and downloaded, newest first (rows.ts, interestOf);
   `seen`: what they have seen (seen.ts), which no row that suggests something new lists; `plays` and `next`, for Pick back up; `country`, a
   two-letter code or ''; `saved`, their watchlist; `rated`, under a content limit, what
   is known of each title's rating (limit.ts); `hidden`, with Trakt connected, the shows they dropped or hid there, each with when
   (rows.ts, droppedShows); `moments`, what is going on (moments.ts). */
interface Their {
  interest: Interest[]; seen: Watched; plays: {item: string; detail: string; at: number}[]; next: Set<number>; country: string;
  saved: () => Promise<Item[]>; rated?: ReturnType<typeof ratedBy>; hidden?: Map<string, number>; moments: Moment[];
}
/* How a title came to seed a row, in its name and its reason: watched, downloaded, or on their watchlist ('saved'). */
/* A play the app did not report was watched, as far as anyone can tell (learned:D-DL-2): "Because you watched", with no `how`. */
const because = (item: Interest) => item.how === 'saved' ? `Because ${item.name} is on your watchlist` : `Because you ${item.how === 'downloaded' ? 'downloaded' : 'watched'} ${item.name}`;
const how = (item: Interest) => item.how && item.how !== 'played' ? {how: item.how} : item.share !== undefined ? {how: 'partly' as const} : {};
/* Everything that could fill this person's places today, in the order they are worked out (the most personal first, so a run
   short of calls still has those), each with what makes it about them (A) and timely (T) (data.ts, Parts; learned:D-PK-1), and why each
   kind with nothing has nothing (Pool). `never`: titles they left out for good, which seed nothing, as a show they dropped seeds
   nothing (undropped). */
async function candidates(ask: Ask, their: Their, limit: Limit, off: string[], time: number, never: string[] = []): Promise<{found: Candidate[]; none: Record<string, string>}> {
  const out: Candidate[] = [], seen = their.seen, day = new Date(time).toISOString().slice(0, 10), mmdd = day.slice(5), at = Math.floor(time / 1000), nth = Math.floor(at / DAY);
  const open = (kind: string) => !off.includes(kind);
  // How much a title of theirs counts towards a row from it: how recent, and for one they played part of, how far (data.ts, partOf).
  const counts = (item: Interest) => recency(item.at, at) * partOf(item.share);
  // Under a content limit a row the hub fills lists only titles rated for it (limit.ts, fitting), so only those count; one not
  // rated yet is noted for the cron step to look up (rate), and can count at a later pick.
  const fit = (titles: Title[], type: 'movie' | 'series') => their.rated ? titles.filter(title => their.rated!.pass({id: `tmdb:${title.id}`, type, tmdb: title.id}) === true) : titles;
  const rated = (params: Record<string, string>) => ratedFor(params, limit), season = seasonOf(mmdd), {slug, cc, place} = countryOf(their.country), year = open('year') ? yearOf(day) : '';
  // What a suggestion asks (suggest, below): the hub's own pages, or the search AIOMetadata runs under a limit.
  const asks = (kind: string, of: string): Want[] => {if (limit === 'all' || kind === 'crew') return suggestKinds(`foryou_${kind}_${of}`); const {type, params} = SEARCHES[kind](of); return [SEARCH_OF(type, rated(params), day)];};
  // TMDB's answers are read by key, a wave at a time, before they are asked for (never all that is kept: source.ts): first what the
  // latest titles, their country, the day and what is going on tell; then the newest seeds' (only what that left); then their films'
  // series and directors; then the genres' searches.
  const lately = their.interest.filter(item => item.at), forSeeds = (items: Item[]) => items.slice(0, 12).flatMap(item => item.tmdb ? [RECS_OF(item.type, item.tmdb), item.type === 'movie' ? FILM_OF(item.tmdb) : SHOW_OF(item.tmdb)] : []);
  await readAhead(ask, [...forSeeds(lately), ...lately.filter(item => !item.tmdb && /^tt\d+$/.test(item.id)).slice(0, SEED_LOOKUPS).map(item => FIND_OF(item.id)), ...(open('top10') ? [TOP10_OF(slug)] : []), ...(open('new') ? asks('new', cc) : []),
    ...(open('seasonal') && season ? [SEARCH_OF('movie', rated(seasonSearch(season)), day)] : []), ...(year ? YEAR_TYPES.flatMap(type => suggestKinds(yearId(type, year))) : []), ...their.moments.filter(item => open(item.kind)).flatMap(item => goingKind(item.serve ?? ''))]);
  // A title known only by its IMDb id has its TMDB id looked up first (withTmdb), the newest SEED_LOOKUPS at most.
  const found = (await withTmdb(ask, lately, SEED_LOOKUPS)).items, seeds = await undropped(ask, found.filter(item => !never.includes(tagOf(item))), their.hidden), films = seeds.filter(item => item.type === 'movie');
  // A title known here only by its IMDb id is left out by the TMDB id just found for it too.
  for (const item of found) seen.add(`${item.type}:${item.tmdb}`);
  await readAhead(ask, forSeeds(seeds));
  // Their watchlist, whatever kinds are on (a page of each of Trakt's and MDBList's at most, kept ten minutes: gathered): a title of a
  // big release, a chart or what is new on it counts for more, and one they have not seen seeds a Because.
  const saved = await their.saved(), mine: Signals = {seen, interest: their.interest, listed: new Set(saved.flatMap(item => item.tmdb ? [`${item.type}:${item.tmdb}`] : [])), country: their.country};
  const onList = (titles: Title[], type: 'movie' | 'series') => titles.filter(title => mine.listed.has(`${type}:${title.id}`)).length;
  // A search AIOMetadata runs (the season; under a limit every suggestion), asked as it will ask it (rated, under a limit): one that
  // leaves too little to show is not a pick. The season shows everything, so counts everything. What it lists, or null.
  const search = async (kind: string, key: string, name: string, type: 'movie' | 'series', params: Record<string, string>, about: Partial<Pick> = {}) => {
    const titles = await discover(ask, type, rated(params), day) ?? [], left = kind === 'seasonal' ? titles : unseen(titles, type, seen);
    if (left.length < ENOUGH) return null;
    out.push({pick: {kind, key, name, type, params, ...about}, titles: left.length, quality: mean(left)});
    return left;
  };
  // A suggestion (suggestion, above): the hub serves it, less what they have seen. The second of its pages only where the first
  // leaves too little. Under a content limit a search AIOMetadata runs, but a director's films: the hub serves those under a limit
  // too, and only what is rated for it counts (`fit`), as for a series or an actor. What it lists, or null.
  const suggest = async (kind: string, of: string, key: string, name: string, about: Partial<Pick> = {}) => {
    const id = `foryou_${kind}_${of}`, type = kind === 'crew' ? 'movie' : SEARCHES[kind](of).type;
    if (limit !== 'all' && kind !== 'crew') return search(kind, key, name, type, SEARCHES[kind](of).params, about);
    const titles: Title[] = []; let left: Title[] = [];
    for (let page = 1; page <= PAGES && left.length < ENOUGH; page++) {titles.push(...await suggestion(ask, id, page, day)); left = fit(unseen(onceEach(titles), type, seen), type);}
    if (left.length < ENOUGH) return null;
    out.push({pick: {kind, key, name, type, serve: id, ...about}, titles: left.length, quality: mean(left)});
    return left;
  };
  // The last candidate pushed, given what makes it about them and timely, and more of why.
  const scored = (parts: Partial<Parts>, why: Why = {}) => {const item = out.at(-1)!; item.pick = {...item.pick, parts: {...item.pick.parts, ...parts}, ...(Object.keys(why).length ? {why: {...item.pick.why, ...why}} : {})};};
  // A title's genres as they count: films' genres, each once.
  const genresOf = (list: number[] = []) => new Set(list.map(genre => FILM_GENRE[genre] ?? genre));
  // A show they dropped or hid from their progress on Trakt (rows.ts, droppedShows) seeds nothing (undropped, above: one dropped once
  // they finished it may), and is never one to pick back up nor a Because from their watchlist.
  const unhidden = (item: Item) => !titleKeys(item).some(key => their.hidden?.has(key));
  // Because you watched goes on films, downloads, and shows watched far enough (seeding); Pick back up and the rest on all of it.
  const seeded = open('because') ? await seeding(ask, seeds) : [];
  // The four newest titles and two older ones (watched over OLD ago), a different two each day, so older watching has its turn
  // too; the next newest stand in when there are not two older.
  const [newest, oldest] = [4, 2];
  const older = seeded.slice(newest).filter(item => at - item.at > OLD), turn = older.length ? [...new Set(Array.from({length: oldest}, (_, n) => older[(oldest * nth + n) % older.length]))] : [];
  const picked: Interest[] = [...seeded.slice(0, newest), ...turn, ...seeded.slice(newest).filter(item => !turn.includes(item))].slice(0, 6);
  // From their watchlist: one more Because, from a title on it they have not seen, newest added first, and never one that seeds already.
  // A weaker reason than watching (A, below), one at most (the first of SAVED_TRIES with enough to suggest).
  const fromList = open('because') ? (await withTmdb(ask, saved.filter(item => !isSeen(seen, item)).slice(0, SEED_LOOKUPS).map(item => ({...item, at: item.at ?? 0, how: 'saved' as const})), SEED_LOOKUPS)).items
    .filter(item => !never.includes(tagOf(item)) && unhidden(item) && !seeded.some(had => tagOf(had) === tagOf(item))).slice(0, SAVED_TRIES) : [];
  await readAhead(ask, open('because') ? [...picked, ...fromList].map(item => RECS_OF(item.type, item.tmdb!)) : []);
  // (A Because made, or none: of the watchlist's, only the first with enough.) A: watched, 35 by how recent; downloaded or played
  // without a report, 30 by how recent; on their watchlist, 20.
  const becauseOf = async (item: Interest) => {
    const titles = await recommended(ask, item.type, item.tmdb!), left = fit(unseen(titles ?? [], item.type, seen), item.type), tag = tagOf(item);
    if (left.length < ENOUGH) return false;
    const A = ABOUT_THEM.because(item.how, counts(item));
    // A show's: the furthest episode of it they finished, and when, for a drop later today (stoppedOf).
    const finished = item.type === 'series' && furthest(item) >= 0 ? {finished: {ep: furthest(item), at: item.epAt ?? item.at}} : {};
    out.push({pick: {kind: 'because', key: `because:${tag}`, name: because(item), type: item.type, serve: `foryou_because_${tag}`, why: {title: item.name, seen: item.at, ...how(item)}, seed: tag, parts: {A: tenth(A)}, ...finished}, old: turn.includes(item), titles: left.length, quality: mean(left)});
    return true;
  };
  if (open('because')) {for (const item of picked) await becauseOf(item); for (const item of fromList) if (await becauseOf(item)) break;}
  const genres = new Map<number, number>(), collections = new Set<number>(), abouts: (Film | null)[] = [];
  // Their four newest films (six for More with an actor, which asks two more at most).
  for (const item of films.slice(0, open('actor') ? 6 : 4)) abouts.push(await film(ask, item.tmdb!));
  // Their series, and the directors of the newest two, in one wave.
  await readAhead(ask, [...(open('series') ? abouts.slice(0, 4).flatMap(about => about?.c ? [SERIES_OF(about.c[0])] : []) : []), ...(open('crew') ? abouts.slice(0, 2).flatMap(about => about?.d[0] ? asks('crew', String(about.d[0][0])) : []) : [])]);
  for (const [n, item] of films.slice(0, 4).entries()) {
    const about = abouts[n];
    for (const genre of genresOf(about?.g)) genres.set(genre, (genres.get(genre) ?? 0) + 1);
    // The series of each of their four newest films is a candidate, and the score picks among them (learned:D-PK-4): no cap on how many
    // a day. Their answers were read in the wave above; a run short of calls asks the newest first, which are the likeliest to score
    // most (A by how recent). One with nothing left to show (only the film they saw is out yet) is no candidate at all, as an empty row
    // is never shown. A: 20, and 15 more by how recent the film of it they watched is.
    if (!open('series') || !about?.c || collections.has(about.c[0])) continue;
    collections.add(about.c[0]);
    const parts = (await series(ask, about.c[0]))?.parts.filter(part => part.d && part.d <= day) ?? [], rest = unseen(parts, 'movie', seen), left = fit(rest, 'movie');
    if (!left.length || rest.length === parts.length) continue;
    out.push({pick: {kind: 'series', key: `series:${about.c[0]}`, name: `More from ${about.c[1].replace(/ Collection$/, '')}`, type: 'movie', serve: `foryou_series_${about.c[0]}`, why: {title: item.name, seen: item.at, more: left.length, ...how(item)}, seed: tagOf(item), parts: {A: tenth(ABOUT_THEM.series(counts(item)))}}, titles: left.length, quality: mean(left)});
  }
  if (open('pickup')) {
    // Shows last watched more than three weeks ago (within the year) with an episode still to watch: Trakt says so (Up Next), or the
    // last episode played here comes before the newest one aired. Every such show is looked at, most recently watched first: one
    // Trakt lists needs no call at all, and only the others are asked of TMDB, four of them a day at most (the cap is for the
    // calls, never for how many shows can be in the row). Only a show that was looked up counts towards her genres. What they
    // watched alone: a show downloaded is not one they left partway. A: 30 (theirs, left partway).
    const left: Item[] = [], shows = seeds.filter(item => !item.how && item.share === undefined && item.type === 'series' && unhidden(item) && at - item.at > LEFT && at - item.at < 365 * DAY); let looked = 0;
    await readAhead(ask, shows.filter(item => !their.next.has(item.tmdb!)).slice(0, 4).map(item => SHOW_OF(item.tmdb!)));
    for (const item of shows) {
      if (their.next.has(item.tmdb!)) {left.push(item); continue;}
      if (looked >= 4) continue;
      looked++;
      const about = await show(ask, item.tmdb!), last = their.plays.find(play => play.item === `tmdb:${item.tmdb}` || play.item === item.id), had = /Season (\d+) · Episode (\d+)/.exec(last?.detail ?? '');
      for (const genre of genresOf(about?.g)) genres.set(genre, (genres.get(genre) ?? 0) + 0.5);
      if (had && about?.last && Number(had[1]) * 10000 + Number(had[2]) < about.last[0] * 10000 + about.last[1]) left.push(item);
    }
    const shown = their.rated ? left.filter(item => their.rated!.pass(item) === true) : left;
    if (shown.length) out.push({pick: {kind: 'pickup', key: 'pickup', name: 'Pick back up', type: 'series', serve: `foryou_upnext_${left.slice(0, 20).map(item => item.tmdb).join('-')}`, why: {title: shown[0].name, more: shown.length - 1}, parts: {A: ABOUT_THEM.pickup()}}, titles: shown.length * 4, quality: 0.6});
  }
  // More with an actor: someone billed in the first four of two or more of their six newest films and four newest shows (a show's
  // over all its seasons; learned:L-PK-04), never someone remembered or in the news today (that row is theirs already) nor left out
  // for good; the one in the most of them, then in the newest. Their films as Remembering lists them (one call, kept three days), less
  // what they have seen. A: 30, and 5 for each title of theirs past two, by how recent the newest is; 35 at most.
  if (open('actor')) {
    const busy = new Set(their.moments.flatMap(item => item.seed ?? [])), cast = new Map<number, {name: string; films: Interest[]}>(), shows = seeds.filter(item => item.type === 'series').slice(0, SHOWS_CAST);
    await readAhead(ask, shows.map(item => CAST_OF(item.tmdb!)));
    const billed: [Interest, [number, string][]][] = [...films.slice(0, 6).map((item, n): [Interest, [number, string][]] => [item, abouts[n]?.a ?? []])];
    for (const item of shows) billed.push([item, (await castOf(ask, item.tmdb!))?.a ?? []]);
    // Newest first, films and shows together, so `films[0]` is the newest title of theirs.
    for (const [item, names] of billed.sort((a, b) => b[0].at - a[0].at)) for (const [id, name] of names) {const one = cast.get(id) ?? {name, films: []}; if (!one.films.includes(item)) one.films.push(item); cast.set(id, one);}
    const [lead] = [...cast].filter(([id, one]) => one.films.length >= 2 && !busy.has(`p${id}`) && !never.includes(`p${id}`)).sort((a, b) => b[1].films.length - a[1].films.length || b[1].films[0].at - a[1].films[0].at);
    if (lead) {
      const [id, {name, films: shared}] = lead, left = fit(unseen(starring(await creditsOf(ask, id) ?? [], 'best', at), 'movie', seen), 'movie');
      if (left.length >= ENOUGH) out.push({pick: {kind: 'actor', key: `actor:${id}`, name: `More with ${name}`, type: 'movie', serve: `foryou_actor_${id}`, why: {who: name, had: shared.map(item => item.name), seen: shared[0].at, ...how(shared[0])}, seed: `p${id}`, from: tagOf(shared[0]),
        parts: {A: tenth(ABOUT_THEM.actor(shared.length, counts(shared[0])))}}, titles: left.length, quality: mean(left)});
    }
  }
  // A director's films, by how recent the film of theirs they watched is (A: 35 by it).
  if (open('crew')) for (const [n, item] of films.slice(0, 2).entries()) {
    const [who] = abouts[n]?.d ?? [];
    if (who && await suggest('crew', String(who[0]), `crew:${who[0]}`, directorRow(who[1], item.name), {why: {title: item.name, seen: item.at, who: who[1], ...how(item)}, seed: tagOf(item)})) scored({A: tenth(ABOUT_THEM.crew(counts(item)))});
  }
  // Something different: a well-liked movie genre none of their latest watching is in, a different one each day. Only once there is
  // watching to tell it from; worked out before the season and Top 10, so a run short of calls still has it. Both genres' searches
  // are read in one wave. Each A 15: chosen by their watching, a weak reason.
  const [favourite] = [...genres].sort((a, b) => b[1] - a[1]), other = (GENRES_FOR[limit] ?? FILM_GENRES).filter(genre => !genres.has(genre)), fresh = other[nth % Math.max(1, other.length)];
  const liked = open('genres') && favourite && GENRES[favourite[0]] && favourite[1] >= 2, different = open('different') && genres.size && fresh;
  await readAhead(ask, [...(liked ? asks('genres', String(favourite[0])) : []), ...(different ? asks('different', String(fresh)) : [])]);
  if (liked && await suggest('genres', String(favourite[0]), `genres:${favourite[0]}`, `${GENRES[favourite[0]]} movies for you`, {why: {title: GENRES[favourite[0]]}})) scored({A: ABOUT_THEM.genre()});
  if (different && await suggest('different', String(fresh), `different:${fresh}`, `Something different: ${GENRES[fresh]} movies`, {why: {title: GENRES[fresh]}})) scored({A: ABOUT_THEM.genre()});
  // The season: T by the day (seasonTimely); A 15 for someone who watched or played one of its films in the last month.
  const listed = open('seasonal') && season ? await search('seasonal', `seasonal:${season.id}`, season.name, 'movie', seasonSearch(season), {why: {title: season.name, out: holidayOf(season, day)}}) : null;
  if (listed && season) {
    const had = their.interest.find(item => item.type === 'movie' && item.how !== 'downloaded' && at - item.at < 30 * DAY && listed.some(title => title.id === item.tmdb));
    scored({T: TIMELY.season(inHeart(season, day)), A: ABOUT_THEM.seasonal(!!had)}, had ? {had: [had.name], ...(had.how === 'played' ? {how: 'played' as const} : {})} : {});
  }
  // The year's best, from YEAR_END to the year's last day (data.ts, yearOf): its films and its shows, each a row the hub fills
  // (yearSearch), its pages ranked by weighted rating (yearRanked), less what they have seen and, under a limit, only what is rated for
  // it (`fit`). T by the day, rising to the 31st (data.ts, TIMELY.year); A by how much of the row's first ten is in the genres they watch
  // most (the three that come up most in their four newest films and the shows they left partway: `genres`, above), and 10 with a title
  // of it on their watchlist.
  if (year) {
    const theirGenres = [...genres].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([genre]) => genre), ofTheirs = (title: Title) => [...genresOf(title.g)].filter(genre => theirGenres.includes(genre));
    for (const type of YEAR_TYPES) {
      const id = yearId(type, year), titles: Title[] = [];
      for (let page = 1; page <= YEAR_PAGES; page++) titles.push(...await suggestion(ask, id, page, day));
      const left = fit(unseen(yearRanked(titles, type), type, seen), type);
      if (left.length < ENOUGH) continue;
      const first = left.slice(0, 10), share = first.filter(title => ofTheirs(title).length).length / first.length, n = onList(left, type);
      // The genres of theirs it is in, said in its reason once half its first ten are.
      const named = share >= 0.5 ? theirGenres.filter(genre => GENRES[genre] && first.some(title => ofTheirs(title).includes(genre))).map(genre => GENRES[genre]) : [];
      out.push({pick: {kind: 'year', key: `year:${type}`, name: yearName(type, year), type, serve: id, why: {title: year, ...(n ? {n} : {}), ...(named.length ? {genres: named} : {})},
        parts: {T: tenth(TIMELY.year(day)), A: tenth(ABOUT_THEM.year(share, n))}}, titles: left.length, quality: mean(left)});
    }
  }
  // What is going on: as worked out for the hub (moments.ts), each where enough of it is within this person's limit, scored by what of
  // it is theirs (goingFrom).
  for (const {shown: _, ...item} of await goingFrom(ask, their.moments, item => open(item.kind) && !(item.seed && never.includes(item.seed)), fit, mine, at)) out.push(item);
  // New to stream: T this month; A 10 with a title of it on their watchlist.
  const fresher = open('new') ? await suggest('new', cc, `new:${cc}`, 'New to stream', {why: {title: place}}) : null;
  if (fresher) {const n = onList(fresher, 'movie'); scored({T: TIMELY.chart(), A: ABOUT_THEM.listed(n)}, n ? {n} : {});}
  if (open('top10')) {
    // Every service with a chart of films or of shows in their country is a candidate, a different one first each day (the score
    // and the order of what scores the same take it from there). Under a content limit the hub serves it, rated, and a service's kids
    // chart stands in for its own where the country has one. A chart lists everything, watched or not; one with more not seen comes
    // first. T this week; A 10 with a title of it on their watchlist.
    const charts = new Map<string, Chart>();
    for (const chart of await chartsOf(ask, slug) ?? []) {
      const [service, category] = chart.id.split('.'), kids = category.startsWith('kids-');
      if (kids && limit === 'all') continue;
      const key = `${service}:${typeOf(category)}`;
      if (!charts.has(key) || kids) charts.set(key, chart);
    }
    // Pushed from that day's first on: among charts that score the same, the first pushed comes first (the sort is stable).
    const all = [...charts], first = nth % Math.max(1, all.length);
    [...all.slice(first), ...all.slice(0, first)].forEach(([key, chart]) => {
      const [service, category] = chart.id.split('.'), type = typeOf(category), shown = fit(chart.e, type), left = unseen(shown, type, seen), n = onList(shown, type);
      if (shown.length < ENOUGH) return;
      const fills = limit === 'all' ? {chart: {service, cc, slug}} : {serve: `foryou_top10_${slug}_${service}_${category}`};
      out.push({pick: {kind: 'top10', key: `top10:${key}`, name: `Top 10 ${category.startsWith('kids-') ? 'kids ' : ''}${type === 'movie' ? 'movies' : 'shows'} on ${chart.n} in ${place}`, type, ...fills, why: {title: place, who: chart.n, ...(n ? {n} : {})}, parts: {T: TIMELY.chart(), A: ABOUT_THEM.listed(n)}},
        titles: left.length * 2, quality: 0.5});
    });
  }
  // Each kind with nothing today, and why: switched off, out of its weeks (the year's best: 'later'), nothing watched or downloaded to
  // go on (for Because you watched, nothing that seeds it), or nothing left today.
  const none = Object.fromEntries(FOR_YOU_KINDS.filter(kind => !out.some(item => item.pick.kind === kind.id)).map(kind =>
    [kind.id, off.includes(kind.id) ? 'off' : kind.id === 'year' && !yearOf(day) ? 'later' : !(kind.id === 'because' ? seeded : seeds).length && !kind.now ? 'watching' : 'none']));
  return {found: out, none};
}
/* The picks for the places (data.ts, arrange): every candidate scored by the person's order of kinds (data.ts, scoreOf), with F,
   fresh first, for every pick: FRESH_LESS for each of the last FRESH_DAYS it was placed (`shown`, by key; learned:L-PK-02), which only
   orders (the bar is before it: data.ts, clears). `kept`:
   picks staying where they are, by place. `pool`: every other option, best first, PER_KIND of a kind at most (a kept pick among them),
   each with its parts, so the site can lay the day out again by another order and the Edit sheet offers them. `all`: every candidate,
   scored, for the day's log (pick_days).
   `day`: after a finished watch, the day's pool as kept (the places' picks, then the options), scored already: a candidate found now
   stands for its own key's there, so what the finish changed of it counts, and the rest stay as the day's pick had them, in its order,
   so what scores the same comes as it came then (again, below).
   `at` (unix seconds): when the day is laid out. Picked once a day, its time parts roll (learned:D-PK-7): T of every candidate, the
   day's pool too, is worked out for `at` (data.ts, timelyAt), as F is, and a big release over by then is left out; the rest of a
   candidate's parts are as of when it was found. `next`: the first hour on from `at`, before `until` (the next day's pick), at which the
   same candidates, their T rolled on, would fill the places otherwise; 0 for none (roll, below). */
export function choose(found: Candidate[], places: string[], shown: Map<string, number>, kept: Record<string, Pick> = {}, order?: string[], day: Pick[] = [], at = now(), until = at): {picks: Record<string, Pick>; pool: Pick[]; all: Pick[]; next: number} {
  const by = orderOf(order), held = new Set(Object.values(kept).map(pick => pick.key));
  const fresh = found.map(item => {const pick = withQuality(item), F = -FRESH_LESS * Math.min(FRESH_DAYS, shown.get(pick.key) ?? 0); return {...pick, parts: {...pick.parts, F: F || 0}};});
  const byKey = new Map<string, Pick>(), had = new Set(day.map(pick => pick.key));
  for (const pick of fresh) if (!byKey.has(pick.key)) byKey.set(pick.key, pick);
  const base = [...day.map(pick => byKey.get(pick.key) ?? pick), ...fresh.filter(pick => !had.has(pick.key))];
  const lay = (when: number) => {
    const count = new Map<string, number>();
    for (const pick of Object.values(kept)) count.set(pick.kind, (count.get(pick.kind) ?? 0) + 1);
    const all = base.filter(pick => !overAt(pick, when)).map(pick => scoreOf(timelyAt(pick, when), by)).sort((a, b) => b.score - a.score);
    const options = all.filter(pick => {
      if (held.has(pick.key)) return false;
      const n = count.get(pick.kind) ?? 0; count.set(pick.kind, n + 1);
      return n < PER_KIND;
    });
    const {picks, left} = arrange(options, places, kept);
    return {picks, pool: left, all};
  };
  const out = lay(at), keys = (picks: Record<string, Pick>) => places.map(place => picks[place]?.key ?? '').join();
  let next = 0;
  for (let when = at + ROLL_EVERY; !next && when < until; when += ROLL_EVERY) if (keys(lay(when).picks) !== keys(out.picks)) next = when;
  return {...out, next};
}
// ROLL_EVERY: how often, at most, someone's day is laid out again as its time parts roll on (choose, roll).
const ROLL_EVERY = 3600;
/* The next day's pick after `at` (unix seconds): the pick hour (UTC) after it. */
const nextPick = (env: Env, at: number) => {const date = new Date(at * 1000), hour = pickHour(env), start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hour) / 1000; return start > at ? start : start + DAY;};
/* By key, on how many of the last FRESH_DAYS before `day` a pick was placed: from the day's log (pick_days), and the picks last kept
   for a day not logged (the log is new: 8 Dec 2026). */
function shownOf(logged: {day: string; picks: string}[], before: {day: string; picks: string} | undefined, day: string): Map<string, number> {
  const from = new Date(Date.parse(`${day}T00:00:00Z`) - FRESH_DAYS * DAY * 1000).toISOString().slice(0, 10), out = new Map<string, number>();
  const days = logged.filter(row => row.day >= from && row.day < day);
  if (before && before.day >= from && before.day < day && !days.some(row => row.day === before.day)) days.push(before);
  for (const row of days) for (const pick of Object.values(read<Record<string, Pick>>(row.picks, {}))) out.set(pick.key, (out.get(pick.key) ?? 0) + 1);
  return out;
}
/* A day's picks and every candidate, as logged for tuning (pick_days, 60 days: forget.ts): keys, kinds, names, parts and why, never what
   fills a row. */
const logOf = (pick: Pick) => ({key: pick.key, kind: pick.kind, name: pick.name, ...(pick.parts ? {parts: pick.parts, score: pick.score} : {}), ...(pick.why ? {why: pick.why} : {}), ...(pick.keep ? {keep: true} : {})});
const logged = (env: Env, item: {hub: string; person: string; day: string}, picks: Record<string, Pick>, all: Pick[]) => env.DB.prepare(`INSERT INTO pick_days (hub, person, day, at, picks, pool) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (hub, person, day) DO UPDATE SET at = excluded.at, picks = excluded.picks, pool = excluded.pool`).bind(item.hub, item.person, item.day, now(), JSON.stringify(Object.fromEntries(Object.entries(picks).map(([place, pick]) => [place, logOf(pick)]))), JSON.stringify(all.map(logOf)));

/* ---------- the daily step ---------- */
interface PersonData extends DataKept {settings: Partial<Settings>}
/* A person's For you places that are on, in Home order, and what their picks depend on. The order of the kinds counts only once
   changed, so a sig kept from before it could be still matches. Last, how picks are scored (PICKS_VERSION): a new one re-picks everyone. */
export function placesOf(own: PersonData, shared: Row[], settings: Settings) {
  const places = rowsOf(own, shared, {trakt: false, lists: false, watched: false, kids: settings.limit === 'kids'}).filter(row => row.on && isPlace(row.id)).map(row => row.id);
  // ('lately' stands where the retired forYouBecause was, so a sig kept from before still matches. The order only once changed, so
  // nobody who left it alone is picked for again when the kinds went into one order.)
  const order = orderOf(settings.forYouOrder), changed = order.join() !== PICK_ORDER.join();
  return {places, sig: JSON.stringify([settings.limit, [...(settings.forYouOff ?? [])].sort(), places, ...(settings.forYouOn?.length ? [[...settings.forYouOn].sort().join()] : []), ...(changed ? [order, 'lately'] : []), ['picks', PICKS_VERSION]])};
}
// Only what fills the places counts: a score, a reason or a place kept changes nothing in the apps.
const bare = (picks: Record<string, Pick>) => JSON.stringify(Object.entries(picks).map(([place, {score: _, parts: _p, why: _w, seed: _s, keep: _k, ...pick}]) => [place, pick]));
const same = (a: Record<string, Pick>, b: Record<string, Pick>) => bare(a) === bare(b);
interface Kept {day: string; sig: string; picks: string; before: string; never: string; fresh: string; at?: number; roll?: number | null}
/* Whether someone is to be picked for: not yet today (before HOUR, not since the day they were last), or what their picks depend on
   has changed since. */
const isDue = (before: {day: string; sig: string} | undefined, sig: string, day: string, picking: boolean) => !(before?.day === (picking || !before ? day : before.day) && before.sig === sig);
/* How far the picks are for one hub, for the site: the Homes with a place to pick for, and those with nothing left to pick. */
export function homesOf(env: Env, hub: string, groups: {id: string; data: string}[], people: {id: string; grp: string; data: string}[], kept: {person: string; day: string; sig: string}[]): {picked: number; everyone: number} {
  const date = new Date(now() * 1000), day = date.toISOString().slice(0, 10), picking = date.getUTCHours() >= pickHour(env), top = JSON.parse(hub) as {rows: Row[]; defaults: Settings}, had = new Map(kept.map(row => [row.person, row]));
  const of = new Map(groups.map(row => [row.id, JSON.parse(row.data) as Level & {settings: Partial<Settings>}])), out = {picked: 0, everyone: 0}, above = aboves();
  for (const row of people) {
    const theirs = of.get(row.grp), own = JSON.parse(row.data) as PersonData;
    if (!theirs) continue;
    const {places, sig} = placesOf(own, above(row.grp, top, theirs), settingsOf(top.defaults, theirs.settings, own.settings));
    if (places.length) {out.everyone++; if (!isDue(had.get(row.id), sig, day, picking)) out.picked++;}
  }
  return out;
}
/* `review`: their year in review while it is on Home (year.ts, yearPick), held in their first daily row place (stayOf). */
interface Due {hub: string; person: string; places: string[]; sig: string; settings: Settings; before?: Kept; day: string; due: boolean; changed: boolean; review?: Pick}
type HubRow = {id: string; data: string}; type GroupRow = {hub: string; id: string; data: string}; type PersonRow = {hub: string; id: string; grp: string; data: string}; type KeptRow = Kept & {hub: string; person: string};
/* These people as the day's step sees them at `time` (ms): their places that are on, what their picks depend on, and whether they are
   due, by a change of theirs (`changed`: never picked for, or their places, kinds of pick or limit changed since) or by the day's turn. */
function homesIn(env: Env, time: number, hubs: HubRow[], groups: GroupRow[], people: PersonRow[], kept: KeptRow[], years?: D1Result): Due[] {
  // Picking starts at HOUR (UTC); someone never picked for (just added), someone whose places, kinds of pick or limit changed, and a
  // hub's setups still waiting to be brought in step are seen to at any hour. A change before HOUR is picked for as of the day it
  // was last picked, so the day's own picking still comes at HOUR.
  const date = new Date(time), day = date.toISOString().slice(0, 10), picking = date.getUTCHours() >= pickHour(env);
  const hubData = new Map(hubs.map(row => [row.id, row])), had = new Map(kept.map(row => [`${row.hub}/${row.person}`, row])), above = aboves(), held = heldYears((years?.results ?? []) as {hub: string; person: string; facts: string}[]);
  return people.flatMap(row => {
    const hub = hubData.get(row.hub), group = groups.find(item => item.hub === row.hub && item.id === row.grp);
    if (!hub || !group) return [];
    const top = JSON.parse(hub.data) as {rows: Row[]; defaults: Settings}, theirs = JSON.parse(group.data) as Level & {settings: Partial<Settings>}, own = JSON.parse(row.data) as PersonData;
    const settings = settingsOf(top.defaults, theirs.settings, own.settings), {places, sig} = placesOf(own, above(`${row.hub}/${row.grp}`, top, theirs), settings), before = had.get(`${row.hub}/${row.id}`);
    const due = isDue(before, sig, day, picking);
    const review = held.get(`${row.hub}/${row.id}`);
    return [{hub: row.hub, person: row.id, places, sig, settings, before, day: picking || !before ? day : before.day, due, changed: due && (!before || before.sig !== sig), ...(review ? {review} : {})}];
  });
}
/* ---------- a change, picked for at once ---------- */
/* A change waiting for its pick is noted by hub and person (rows_cache, CHANGED) by the save that made it (noteChanges, from api.ts),
   or by the day's step for one no save noted: `at`, when; in it `by`, when the site first said it would be ready, and `now`, a Right
   now row waits on it. It goes with the pick, or when the change is put back as it was. Changes are picked oldest first (the same
   second: by hub and person), one a run, by their own step (pickChanged), ahead of every step but the setups owed (index.ts). */
const CHANGED = 'foryou_changed', PASSED_FOR = 3600;
/* The step's name (index.ts; its faults are runs `failed:changed`), and the run it last took (runs `changed`: its scheduled time, unix
   seconds). TRIES: the runs a change may take in all (their Trakt read, what is going on looked up twice, the pick), whatever came of
   them; then its note goes, and the day's step picks for it among the rest. */
export const PICK_STEP = 'changed';
const TRIES = 4;
const unnoted = (env: Env, hub: string, person: string) => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, CHANGED);
const noted = (env: Env, item: Due, at: number, by: number) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO NOTHING')
  .bind(item.hub, item.person, CHANGED, at, JSON.stringify({by, ...(item.places.length ? {now: 1} : {})}));
/* The changes waiting, in the order they are picked: by their notes (`notes`, oldest first), then any not noted, in hub order. */
const queueOf = (homes: Due[], notes: {hub: string; person: string}[]) => {
  const order = new Map(notes.map((note, n) => [`${note.hub}/${note.person}`, n])), at = (item: Due) => order.get(`${item.hub}/${item.person}`) ?? notes.length;
  return homes.filter(item => item.changed && item.places.length).sort((a, b) => at(a) - at(b));
};
/* What a change's time goes on, for one person: whether their turn reads their Trakt again first (seen.ts, seenDue), whether a Right
   now row of theirs waits on it, when they were last passed over (their watching could not be read), and the time first said. */
export interface Waiter {hub: string; seen: boolean; now: boolean; tried?: number | null; by?: number}
/* When each change waiting is ready by (unix seconds), at `time`, in the order they are picked, and whether that is later than first
   said (`late`). An upper bound: a run the step leaves may still pick (the day's step takes changes first when it has the run).
   - From the first run after `time`, or the first once the step's rest after a fault is over (`rest`; `failed`: it threw when last
     tried, index.ts). Ahead of it, the hubs' setups owed (resend, `owed`: a run each).
   - The step never takes two runs in a row: the run after each of its own is left to the other steps (`after`: it took the run
     before the next). That run is where the picked hub's setups are saved too (resend), before someone of another hub is picked.
   - Each change ahead takes a run of the step, and so do their Trakt read first and, before a Right now row's pick, the runs their
     hub's look at what is going on still needs today (moments.ts, `going`; once a hub).
   - Someone passed over (their watching could not be read) is tried PASSED_FOR later; those after go first meanwhile.
   Whatever else takes a run (the setups after an update, a long MDBList list read over several runs) moves a time on, said as later. */
export function readyBy(time: number, queue: Waiter[], {rest = 0, failed = false, owed = 0, after = false, going = () => 0}: {rest?: number; failed?: boolean; owed?: number; after?: boolean; going?: (hub: string) => number} = {}): {at: number; late: boolean}[] {
  const start = Math.max(runAfter(time), runFrom(rest)), looked = new Set<string>();
  let slot = Math.max(owed, after ? 1 : 0);
  return queue.map(one => {
    const own = (one.seen ? 1 : 0) + (one.now && !looked.has(one.hub) ? going(one.hub) : 0);
    if (one.tried && one.tried + PASSED_FOR > time) return {at: Math.max(start + slot * PICK_RUN, runFrom(one.tried + PASSED_FOR)) + own * 2 * PICK_RUN + PICK_MARGIN, late: true};
    if (one.now) looked.add(one.hub);
    slot += own * 2; const at = start + slot * PICK_RUN + PICK_MARGIN; slot += 2;
    return {at, late: failed || (one.by !== undefined && at > one.by)};
  });
}
// The runs a hub's look at what is going on still needs today (moments.ts: films, then people), from its kept `next` and `half`. One
// that cannot be read is let be (its step fails on its own), and a look TMDB did not answer is not waited for (`next` an hour on).
interface Look {hub: string; next: number | null; half: string | null}
const lookLeft = (env: Env, looks: Look[], hub: string, time: number) => {const row = looks.find(item => item.hub === hub); return env.MOMENTS === 'off' ? 0 : !row ? 2 : row.next === null || row.next > time ? 0 : row.half === 'people' ? 1 : 2;};
const lookAsk = (env: Env, hubs = '') => env.DB.prepare(`SELECT hub, CASE WHEN json_valid(items) THEN coalesce(json_extract(items, '$.next'), 0) END AS next, CASE WHEN json_valid(items) THEN json_extract(items, '$.half') END AS half
  FROM rows_cache WHERE person = ? AND kind = ?${hubs}`).bind(HUB, MOMENTS);
/* For a Waiter: someone's seen kept (seen.ts), whether their Trakt is connected, and when they were last passed over. */
const waiterColumns = (hub: string, person: string) => `s.at AS seenAt, CASE WHEN json_valid(s.items) THEN json_type(s.items, '$.trakt') END AS whole, CASE WHEN json_valid(s.items) THEN json_type(s.items, '$.read') END AS reading,
  CASE WHEN json_valid(s.items) THEN json_extract(s.items, '$.tried') END AS refused, EXISTS (SELECT 1 FROM secrets k WHERE k.hub = ${hub} AND k.owner = ${person} AND k.kind = '${LINK}') AS linked,
  (SELECT t.at FROM rows_cache t WHERE t.hub = ${hub} AND t.person = ${person} AND t.kind = '${TRIED}') AS tried FROM`;
const seenJoin = (hub: string, person: string) => `LEFT JOIN rows_cache s ON s.hub = ${hub} AND s.person = ${person} AND s.kind = '${SEEN_KIND}'`;
interface WaiterRow {hub: string; person: string; at?: number; items?: string; seenAt: number | null; whole: string | null; reading: string | null; refused: number | null; linked: number; tried: number | null}
/* What readyBy goes on, as statements for a batch: every change noted on the site, oldest first; the same of a hub's people (`person`
   alone, or all); the hubs' looks at what is going on; the hubs' setups owed; the step's last fault and the last run it took. */
export const queueAsk = (env: Env, hub: string, person: string | null) => [
  env.DB.prepare(`SELECT c.hub, c.person, c.at, c.items, ${waiterColumns('c.hub', 'c.person')} rows_cache c ${seenJoin('c.hub', 'c.person')} WHERE c.kind = ? ORDER BY c.at, c.hub, c.person`).bind(CHANGED),
  env.DB.prepare(`SELECT p.hub, p.id AS person, ${waiterColumns('p.hub', 'p.id')} people p ${seenJoin('p.hub', 'p.id')} WHERE p.hub = ? AND p.id = coalesce(?, p.id)`).bind(hub, person),
  lookAsk(env),
  env.DB.prepare('SELECT s.hub, s.at FROM foryou_sync s LEFT JOIN rows_cache r ON r.hub = s.hub AND r.person = ? AND r.kind = ? WHERE s.tries = 0 AND coalesce(r.at, 0) <= ?').bind(SETUPS_OWNER, RESTING, now()),
  env.DB.prepare('SELECT job, at, count FROM runs WHERE job IN (?, ?)').bind(`${FAILED}${PICK_STEP}`, PICK_STEP),
];
/* For the site (data.ts, Picking): of each of `homes` (one hub's people, as homesIn sees them at `time`, unix seconds), whether a
   change of theirs waits and when it is ready by, or when one made now would be; from queueAsk's answers. A note of someone here
   whose change is gone counts for nothing. */
export function pickingOf(env: Env, time: number, homes: Due[], [notes, theirs, looks, owing, fault]: D1Result[]): Map<string, Picking> {
  const here = new Map(homes.map(item => [item.person, item])), waiting = (item?: Due) => !!item && item.changed && item.places.length > 0;
  const noted = (notes.results as WaiterRow[]).filter(row => row.hub !== homes[0]?.hub || !here.has(row.person) || waiting(here.get(row.person)));
  const rows = new Map((theirs.results as WaiterRow[]).map(row => [row.person, row])), had = new Set(noted.filter(row => row.hub === homes[0]?.hub).map(row => row.person));
  const waiter = (row: WaiterRow | undefined, now: boolean, by?: number): Waiter => ({hub: row?.hub ?? '', seen: !!env.TRAKT_CLIENT_ID && !!row?.linked && seenDue(time, row.seenAt ?? 0, {trakt: row.whole, read: row.reading, tried: row.refused}, true), now, tried: row?.tried, by});
  const queue = [...noted.map(row => ({person: row.hub === homes[0]?.hub ? row.person : '', one: waiter(row, !!read<{now?: number}>(row.items, {}).now, read<{by?: number}>(row.items, {}).by)})),
    ...homes.filter(item => waiting(item) && !had.has(item.person)).map(item => ({person: item.person, one: waiter(rows.get(item.person), item.places.length > 0)}))];
  // A hub's setups owed go first, but one flagged lately waits for its own people's picks (resend, WAITS).
  const hubs = new Set(queue.map(item => item.one.hub)), owed = (owing.results as {hub: string; at: number}[]).filter(row => time - row.at >= WAITS || !hubs.has(row.hub)).length;
  const runs = fault.results as {job: string; at: number; count: number}[], last = runs.find(row => row.job !== PICK_STEP), took = runs.find(row => row.job === PICK_STEP)?.at ?? 0;
  const rest = last ? last.at + STEP_RESTS[Math.min(last.count, STEP_RESTS.length) - 1] : 0;
  const how = {rest, failed: !!last, owed, after: runAfter(time) - took <= PICK_RUN, going: (hub: string) => lookLeft(env, looks.results as Look[], hub, time)}, times = readyBy(time, queue.map(item => item.one), how);
  const out = new Map<string, Picking>();
  for (const item of homes) {
    // (The places their last pick was made for are in what it depended on: placesOf.)
    const places = (read<unknown[]>(item.before?.sig, [])[2] as string[] | undefined) ?? [], at = queue.findIndex(each => each.person === item.person);
    if (at >= 0) {out.set(item.person, {due: true, at: times[at].at, ...(times[at].late ? {late: true} : {}), places}); continue;}
    const [fill, now] = [false, true].map(going => readyBy(time, [...queue.map(each => each.one), waiter(rows.get(item.person), going)], how).at(-1)!.at);
    out.set(item.person, {at: fill, ...(now !== fill ? {now} : {}), places});
  }
  return out;
}
/* The same for the site's state (api.ts), from one hub's rows as it reads them, and queueAsk's answers. */
export function pickingFor(env: Env, hub: HubRow, groups: {id: string; data: string}[], people: {id: string; grp: string; data: string}[], kept: {person: string; day: string; sig: string}[], got: D1Result[]) {
  const time = now(), homes = homesIn(env, time * 1000, [hub], groups.map(row => ({hub: hub.id, id: row.id, data: row.data})), people.map(row => ({hub: hub.id, id: row.id, grp: row.grp, data: row.data})), kept.map(row => ({...row, hub: hub.id}) as KeptRow));
  return pickingOf(env, time, homes, got);
}
/* After a save to a hub's Homes (api.ts, as its setups are flagged): whoever it left with a change to pick for is noted, with when and
   the time the site says it is ready by; a note already there stays (the change is as old as it is), and one whose change was put
   back as it was goes. */
export async function noteChanges(env: Env, hub: string) {
  const time = now(), got = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs WHERE id = ?').bind(hub), env.DB.prepare('SELECT hub, id, data FROM groups WHERE hub = ?').bind(hub),
    env.DB.prepare('SELECT hub, id, grp, data FROM people WHERE hub = ? ORDER BY created, id').bind(hub), env.DB.prepare('SELECT hub, person, day, sig FROM foryou WHERE hub = ?').bind(hub), ...queueAsk(env, hub, null)]);
  const homes = homesIn(env, time * 1000, got[0].results as HubRow[], got[1].results as GroupRow[], got[2].results as PersonRow[], got[3].results as KeptRow[]), picking = pickingOf(env, time, homes, got.slice(4));
  const notes = new Set((got[4].results as WaiterRow[]).filter(row => row.hub === hub).map(row => row.person)), waits = (item: Due) => item.changed && item.places.length > 0;
  const writes = [...homes.filter(item => waits(item) && !notes.has(item.person)).map(item => noted(env, item, time, picking.get(item.person)!.at)),
    ...[...notes].filter(person => !homes.some(item => item.person === person && waits(item))).map(person => unnoted(env, hub, person))];
  if (writes.length) await env.DB.batch(writes);
}
/* The step for a change (index.ts: ahead of every step but the setups owed): the oldest change waiting is picked for in this run.
   Right now takes from what is going on, so someone with a Right now row waits for their hub's look at it when that is due today
   (moments.ts: two runs at most, films then people; it is not waited for once TMDB failed it, as it is tried again an hour later).
   Their Trakt read first when due (seenTurn) takes a run too. Someone whose watching could not be read is passed over for an hour, as
   at the day's pick. Never two runs in a row: the run after one it took is left to the other steps. A change has TRIES runs in all,
   counted before each, so one that keeps failing gives the runs back (and the step rests after a fault: index.ts). True when it took
   the run. One query when nothing waits. */
export async function pickChanged(env: Env, time: number): Promise<boolean> {
  // (Nobody who left: their change waits, as it was, until they are back.)
  const notes = (await env.DB.prepare(`SELECT c.hub, c.person, c.items, (SELECT at FROM runs WHERE job = ?2) AS took FROM rows_cache c WHERE c.kind = ?1 AND ${stayed('c.hub', 'c.person')} ORDER BY c.at, c.hub, c.person`).bind(CHANGED, PICK_STEP)
    .all<{hub: string; person: string; items: string; took: number | null}>()).results, run = Math.floor(time / 1000);
  if (!notes.length || (notes[0].took !== null && run > notes[0].took && run - notes[0].took <= PICK_RUN)) return false;
  const started = now(), of = `IN (SELECT hub FROM rows_cache WHERE kind = '${CHANGED}')`, tries = (note: {items: string}) => read<{tries?: number}>(note.items, {}).tries ?? 0;
  const [hubs, groups, people, kept, tried, looks, years] = await env.DB.batch([env.DB.prepare(`SELECT id, data FROM hubs WHERE id ${of}`), env.DB.prepare(`SELECT hub, id, data FROM groups WHERE hub ${of}`),
    env.DB.prepare('SELECT p.hub, p.id, p.grp, p.data FROM people p JOIN rows_cache c ON c.hub = p.hub AND c.person = p.id AND c.kind = ? WHERE p.left_at = 0 ORDER BY c.at, c.hub, c.person').bind(CHANGED),
    env.DB.prepare('SELECT f.hub, f.person, f.day, f.sig, f.picks, f.before, f.never, f.fresh FROM foryou f JOIN rows_cache c ON c.hub = f.hub AND c.person = f.person AND c.kind = ?').bind(CHANGED),
    env.DB.prepare('SELECT hub, person FROM rows_cache WHERE kind = ? AND at > ?').bind(TRIED, started - PASSED_FOR), lookAsk(env, ` AND hub ${of}`), yearsOnHome(env, time)]);
  // A change that had its runs goes (the day's step picks for it), as does one put back as it was.
  const spent = new Set(notes.filter(note => tries(note) >= TRIES).map(note => `${note.hub}/${note.person}`)), key = (item: {hub: string; person: string}) => `${item.hub}/${item.person}`;
  const queue = queueOf(homesIn(env, time, hubs.results as HubRow[], groups.results as GroupRow[], people.results as PersonRow[], kept.results as KeptRow[], years), notes).filter(item => !spent.has(key(item)));
  const over = new Set((tried.results as {hub: string; person: string}[]).map(key)), waiting = queue.filter(item => !over.has(key(item)));
  const stale = notes.filter(note => !queue.some(item => key(item) === key(note))).map(note => unnoted(env, note.hub, note.person)), first = waiting[0];
  if (!first) {if (stale.length) await env.DB.batch(stale); return false;}
  // This run counts against their change before anything is tried, so a run that throws counts too.
  await env.DB.prepare("UPDATE rows_cache SET items = json_set(CASE WHEN json_valid(items) THEN items ELSE '{}' END, '$.tries', ?) WHERE hub = ? AND person = ? AND kind = ?").bind(tries(notes.find(note => key(note) === key(first))!) + 1, first.hub, first.person, CHANGED).run();
  const took = env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(PICK_STEP, run);
  if (first.places.length && lookLeft(env, looks.results as Look[], first.hub, started) && await moments(env, first.hub).catch(error => {console.error('moments', plain(error)); return false;})) {
    await env.DB.batch([...stale, took]);
    return true;
  }
  if (await pickFor(env, waiting, time, [...stale, took], started)) return true;
  if (stale.length) await env.DB.batch(stale);
  return false;
}
/* ---------- the day's turn ---------- */
const keepOf = (env: Env) => (item: Due, picks: Record<string, Pick>, pool: Pool = {}, recent = lately(item.before, item.day)) => env.DB.prepare(`INSERT INTO foryou (hub, person, day, sig, picks, before, pool, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (hub, person) DO UPDATE SET
  day = excluded.day, sig = excluded.sig, picks = excluded.picks, before = excluded.before, pool = excluded.pool, at = excluded.at`).bind(item.hub, item.person, item.day, item.sig, JSON.stringify(picks), JSON.stringify(recent), JSON.stringify(pool), now());
const differs = (item: Due, picks: Record<string, Pick>) => !same(JSON.parse(item.before?.picks ?? '{}'), picks);
/* One step, from the cron. `time` is when the run was due. True when it did something (it then had the run to itself). */
export async function forYou(env: Env, time: number): Promise<boolean> {
  const started = now();
  const [hubs, groups, people, kept, notes, years] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs ORDER BY id'), env.DB.prepare('SELECT hub, id, data FROM groups'), env.DB.prepare('SELECT hub, id, grp, data FROM people WHERE left_at = 0 ORDER BY hub, created, id'),
    env.DB.prepare("SELECT hub, person, day, sig, picks, before, never, fresh, at, CASE WHEN json_valid(pool) THEN json_extract(pool, '$.roll') END AS roll FROM foryou"), env.DB.prepare(`SELECT c.hub, c.person FROM rows_cache c WHERE c.kind = ? AND ${stayed('c.hub', 'c.person')} ORDER BY c.at, c.hub, c.person`).bind(CHANGED), yearsOnHome(env, time)]);
  const everyone = homesIn(env, time, hubs.results as HubRow[], groups.results as GroupRow[], people.results as PersonRow[], kept.results as KeptRow[], years), due = everyone.filter(item => item.due);
  // A hub whose setups are still to be saved again after a try that failed (resend, below; a first try has had its run already,
  // ahead of everything, unless it waits for someone due here, whom this run then picks for).
  if (await resend(env, time, false)) return true;
  // Someone's My lists row, worked out again (shelf.ts): one person a run, before the picks.
  if (await refreshShelf(env, people.results as {hub: string; id: string; data: string}[])) return true;
  // Whoever has no place on is done at once; then one person a run is picked for: a change first, oldest first (as pickChanged takes
  // them, when it could not: its rest after a fault), then the day's turns, whoever was picked for longest ago first, whatever their
  // hub (`at`, when their picks were last kept; ties in hub order), so on a day with more turns than runs everyone slips a little
  // and nobody is left out every day; then, with nobody due, one person who just finished something (finished, below), the one
  // waiting longest first.
  // Someone whose watching cannot be read is passed over for the next one, PASSED of them a run, and tried again an hour later (noted
  // by hub and person, as a run remembers nothing), so they never hold up whoever comes after them.
  const over = new Set((await env.DB.prepare('SELECT hub, person FROM rows_cache WHERE kind = ? AND at > ?').bind(TRIED, now() - PASSED_FOR).all<{hub: string; person: string}>()).results.map(row => `${row.hub}/${row.person}`)), open = (item: Due) => item.places.length > 0 && !over.has(`${item.hub}/${item.person}`);
  const idle = due.filter(item => !item.places.length), waiting = [...queueOf(everyone, notes.results as {hub: string; person: string}[]), ...oldestFirst(due.filter(item => !item.changed), item => item.before?.at ?? 0)].filter(open);
  // (One a request is working out at once is left to it while it holds it: pickNow.)
  const fresh = waiting.length ? [] : oldestFirst(everyone.filter(item => {const one = read<Fresh>(item.before?.fresh, {}); return open(item) && one.due && !((one.held ?? 0) > now());}), item => read<Fresh>(item.before?.fresh, {}).due ?? 0);
  // The titles they left out for good are theirs to change, from their Home: never written here.
  const keep = keepOf(env), writes = idle.flatMap(item => [keep(item, {}), ...(differs(item, {}) ? marks(env, 'picks', {hub: item.hub}) : [])]);
  for (const item of fresh.slice(0, PASSED)) if (await again(env, item, time, writes, keep, differs)) return true;
  if (await pickFor(env, waiting, time, writes, started)) return true;
  // Then, with nobody else to see to, one person whose day comes out otherwise by now as its time parts roll on has it laid out again
  // (roll: the day's pool alone, nothing asked of anyone), the one due longest first. Only those whose last layout said so (`roll`,
  // kept with their pool and read with their row): nobody else is looked at. It takes the run only when their places changed (their
  // setups are then to be saved).
  const rolls = waiting.length || fresh.length ? [] : oldestFirst(everyone.filter(item => open(item) && !item.due && (item.before?.roll ?? 0) > 0 && item.before!.roll! <= Math.floor(time / 1000)), item => item.before?.roll ?? 0);
  if (rolls.length) {const had = writes.length; if (await roll(env, rolls[0], time, writes) || had) return true; writes.length = 0;}
  if (writes.length) await env.DB.batch(writes);
  return writes.length > 0 || (!waiting.length && !fresh.length && await lookMore(env));
}
/* Places kept from a Home stay as they are, whatever the day, while their pick may still be used there (a kind switched off, a
   content limit or a title left out lets it go, and the place is picked for as any other). By place.
   While their year in review is on Home (year.ts, yearPick; learned:D-YR-1), it is held as a kept pick is, in their first daily row place
   that holds no pick they kept: it never competes on score, and the other places are filled as ever. Taken off Home by them (its seed
   left out for good, as any pick's title), it is not. A kept pick from a show they dropped since goes too (`stopped`: stoppedOf). */
export function stayOf(item: {places: string[]; settings: Settings; review?: Pick}, held: Record<string, Pick>, never: string[], stopped: Set<string> = new Set()): Record<string, Pick> {
  const {limit} = item.settings, off = offOf(item.settings);
  const out: Record<string, Pick> = Object.fromEntries(item.places.flatMap(place => {const pick = held[place]; return pick?.keep && allowed(pick, limit, off) && stillSeeds(pick, never, stopped) ? [[place, pick]] : [];}));
  const first = item.review && !never.includes(item.review.seed ?? '') ? item.places.find(place => !out[place]) : undefined;
  if (first) out[first] = item.review!;
  return out;
}
/* Whether a pick's title still seeds rows: not one left out for good (`never`), nor a show they dropped since (`stopped`: stoppedOf). */
const stillSeeds = (pick: Pick, never: string[], stopped: Set<string>) => !(pick.seed && (never.includes(pick.seed) || stopped.has(pick.seed)));
/* The day's picks as kept, for stoppedOf: the places', then the options. */
const keptPicks = (held: Record<string, Pick>, pool: Pool) => [...Object.values(held), ...pool.options ?? []];
/* The pick itself, for the first of `waiting` whose watching can be read (PASSED of them tried): what they have seen brought up to
   date first, once a day (seen.ts: a run that asked anyone for it leaves the pick to the next), then their places filled and kept,
   with `writes`, and the note of their change let go. True when it did something; with nobody to pick for, `writes` are the
   caller's. */
async function pickFor(env: Env, waiting: Due[], time: number, writes: D1PreparedStatement[], started: number): Promise<boolean> {
  let next: Due | undefined, got: Awaited<ReturnType<typeof gather>> = null;
  for (const item of waiting.slice(0, PASSED)) {
    if (await seenTurn(env, item.hub, item.person)) {if (writes.length) await env.DB.batch(writes); return true;}
    if ((got = await gather(env, item, time))) {next = item; break;}
  }
  if (got === 'reading') {if (writes.length) await env.DB.batch(writes); return true;}
  if (!next || !got) return false;
  const {limit, forYouOrder: order} = next.settings, off = offOf(next.settings), {ask, found, none, never, dropped, went, shown} = got;
  const held = read<Record<string, Pick>>(next.before?.picks, {}), stay = stayOf(next, held, never, await stoppedOf(Object.values(held), dropped, async id => (await show(ask, id))?.last));
  const chosen = choose(found, next.places, shown, stay, order, [], Math.floor(time / 1000), nextPick(env, Math.floor(time / 1000)));
  const picks: Record<string, Pick> = Object.fromEntries(next.places.flatMap(place => {const pick = stay[place] ?? chosen.picks[place]; return pick ? [[place, pick]] : [];}));
  // The rows of the places picked anew, to be made ahead as kept copies once their setup is saved (kept.ts, picked): never at the cost
  // of the pick. What a place was is its pick as it was sent, before any kind they switched off since (`off` only for the new picks).
  const catalogs = (of: Record<string, Pick>, without: string[]) => Object.fromEntries(next!.places.map(place => [place, placeCatalog(place, of, limit, without)]));
  const ahead = await picked(env, next.hub, next.person, catalogs(held, []), catalogs(picks, off)).catch(error => {console.error('picked', plain(error)); return null;});
  await env.DB.batch([...writes, ...ask.writes, keepOf(env)(next, picks, {options: chosen.pool, none, went, time, ...(chosen.next ? {roll: chosen.next} : {})}), logged(env, next, picks, chosen.all), ...(differs(next, picks) ? marks(env, 'picks', {hub: next.hub}) : []), unnoted(env, next.hub, next.person),
    // A finished watch noted before their watching was read is in these picks already.
    env.DB.prepare("UPDATE foryou SET fresh = json_set(fresh, '$.due', 0) WHERE hub = ? AND person = ? AND json_extract(fresh, '$.due') BETWEEN 1 AND ?").bind(next.hub, next.person, started),
    // What was kept under rows_cache is let go after three days (answers past their keep go once a day: forget.ts).
    env.DB.prepare('DELETE FROM rows_cache WHERE (hub = ? AND person = ? AND at < ?) OR (kind = ? AND at < ?)').bind(next.hub, TMDB_OWNER, now() - 3 * DAY, TRIED, now() - DAY)]);
  // (After the pick, on its own: a note that fails never takes the pick with it.)
  if (ahead) await ahead.run().catch(error => console.error('picked', plain(error)));
  return true;
}
/* A hub whose setups are to be saved again (flag, below: its picks changed, an account was
   connected or removed with no page left open to send it): they are brought in step, in a run of its own. One hub a run, the one
   waiting longest.
   - Its first try comes ahead of every cron step that works a person or a hub at a time (index.ts, `early`), so none of them can
     hold it up. A try that failed is tried again from the day's For you step instead (forYou, below), behind those steps, so
     AIOMetadata not answering never holds them up in turn.
   - It never waits on picking for longer than WAITS (a little over one run): a hub flagged within that time, with someone still
     to pick for, is left for the run after their pick (the day's picking, a person a run, flags it again as each is picked), so
     a day's picks reach the apps in one go; any other is seen to now. So a flagged hub is in step by the next run or the one
     after, whoever is still to be picked for.
   - With no flagged hub to see to, the early step takes a hub whose setups are from before an update instead (catchUp, below).
   - A try that fails (AIOMetadata down, no debrid key yet) rests the hub, longer each time it fails in a row (RESTS, as a step that
     throws does: index.ts), whatever flags it meanwhile: a flag made again sets `tries` back, so the rest is kept beside it
     (rows_cache, SETUPS_OWNER, RESTING: when it may be tried again, and how many failed). Until 4 Dec 2026 such a hub took a run every
     time it came round, about thirty a day. A sync from the site is never held back by it.
   True when it did (it then had the run to itself). */
const WAITS = 420, RESTS = [600, 1800, 3600, 10800, 21600], RESTING = 'resend_rest';
/* A hub's setups saved, here or from the site: any rest is over. */
export const unrested = (env: Env, hub: string) => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, SETUPS_OWNER, RESTING);
export async function resend(env: Env, time: number, early: boolean): Promise<boolean> {
  const waiting = (await env.DB.prepare(`SELECT s.hub, s.tries, s.at, h.data, r.items AS rest FROM foryou_sync s LEFT JOIN hubs h ON h.id = s.hub LEFT JOIN rows_cache r ON r.hub = s.hub AND r.person = ?1 AND r.kind = ?2
    WHERE coalesce(r.at, 0) <= ?3${early ? ' AND s.tries = 0' : ''} ORDER BY s.at`).bind(SETUPS_OWNER, RESTING, now()).all<Pending>()).results;
  if (!waiting.length) return early && await catchUp(env);
  const lately = waiting.filter(row => now() - row.at < WAITS), picking = lately.length ? await dueHubs(env, time) : new Set<string>();
  const pending = waiting.find(row => !(now() - row.at < WAITS && picking.has(row.hub)));
  if (!pending) return early && await catchUp(env);
  await sendOne(env, pending);
  return true;
}
interface Pending {hub: string; tries: number; at: number; data: string | null; rest: string | null}
/* A flagged hub's setups saved (resend, above; at once after a finish: sendNow, below). False when other work on them was under way,
   which leaves the flag for the next run. */
async function sendOne(env: Env, pending: Pending): Promise<boolean> {
  // (Other work on its setups under way, a page's or the hub's own: left for the next run.)
  const got: Synced | null = pending.data ? await syncInTurn(env, {id: pending.hub, data: pending.data}, '', SYNC_BUDGET).catch(error => ({state: 'error', message: (error as Error).message})) : {state: 'ok'};
  if (!got) return false;
  // A change that reached the apps is told to the address the hub's manager set, if any (notice.ts).
  if (pending.data) await homeChanged(env, pending.hub, got);
  if (got.state !== 'ok') console.error('foryou sync', got.state, got.more ? 'more' : '', plain((got as {message?: string}).message));
  // Still more to do (a few setups a run) is not a failed try; anything else short of done is, and is let go after a few. A flag
  // made again meanwhile (`at` moved on) stays for the next run.
  const failed = got.state !== 'ok' && !got.more, rests = failed ? Math.min(RESTS.length, read<{n?: number}>(pending.rest, {}).n ?? 0) + 1 : 0;
  await env.DB.batch([got.state === 'ok' || (failed && pending.tries + 1 >= SYNC_TRIES) ? env.DB.prepare('DELETE FROM foryou_sync WHERE hub = ? AND at = ?').bind(pending.hub, pending.at)
    : env.DB.prepare('UPDATE foryou_sync SET tries = tries + ? WHERE hub = ? AND at = ?').bind(failed ? 1 : 0, pending.hub, pending.at),
  failed ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(pending.hub, SETUPS_OWNER, RESTING, now() + RESTS[rests - 1], JSON.stringify({n: rests}))
    : unrested(env, pending.hub)]);
  return got.state === 'ok';
}
/* After a finish worked out at once (pickNow), the hub's setups saved at once too, as the cron's next run would (resend), unless the hub
   rests after a try that failed or other work on its setups is under way: the cron then takes it as ever. Never held back for someone
   still to be picked for (WAITS): a finish is one person's, and their own Home is what they are looking at. True when saved. */
async function sendNow(env: Env, hub: string): Promise<boolean> {
  const pending = await env.DB.prepare(`SELECT s.hub, s.tries, s.at, h.data, r.items AS rest FROM foryou_sync s LEFT JOIN hubs h ON h.id = s.hub LEFT JOIN rows_cache r ON r.hub = s.hub AND r.person = ?1 AND r.kind = ?2
    WHERE s.hub = ?3 AND coalesce(r.at, 0) <= ?4`).bind(SETUPS_OWNER, RESTING, hub, now()).first<Pending>();
  return !!pending && await sendOne(env, pending);
}
/* Setups catch up by themselves after an update. A new version can change what the hub writes to people's setups with nobody's
   stored settings changing (native.ts, SETUPS_VERSION); a hub nobody touches would keep the old setups until something else
   synced it. So: one hub whose noted number differs from this version has its setups saved again, with the budget a flagged
   resend has, in a run of its own.
   - Behind every hub flagged for a real change: only a run with none of those to see to takes one, and never a hub that is
     flagged itself (its own resend brings it in step, and notes the number).
   - Never two runs in a row (PACE): each such resend takes a run from the steps after it (index.ts), and the first run after
     an update finds every hub differing. Every other run at most, so that work goes on between them: N hubs are all in step
     about N x 10 minutes after the update, the oldest hub first.
   - A hub that needs several goes (`more`) carries on at its next turn. One that cannot be brought in step (no debrid key
     yet, or stuck) is let go at once: its next sync from the site notes the number. One whose servers did not answer is tried
     again an hour later, CATCH_TRIES times in all, then let go the same way.
   True when it took the run. */
const PACE = 540, CATCH_TRIES = 6, CATCH_AGAIN = 3600;
async function catchUp(env: Env): Promise<boolean> {
  const at = now(), hub = await env.DB.prepare(`SELECT h.id, h.data, c.items FROM hubs h LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ?1 AND c.kind = ?2
    WHERE coalesce(c.at, -1) != ?3 AND coalesce(json_extract(nullif(c.items, ''), '$.next'), 0) <= ?4 AND NOT EXISTS (SELECT 1 FROM foryou_sync s WHERE s.hub = h.id)
      AND coalesce((SELECT at FROM runs WHERE job = 'setups'), 0) <= ?4 - ?5 ORDER BY h.created, h.id LIMIT 1`).bind(SETUPS_OWNER, SETUPS, SETUPS_VERSION, at, PACE).first<{id: string; data: string; items: string | null}>();
  if (!hub) return false;
  await env.DB.prepare("INSERT INTO runs (job, at, count) VALUES ('setups', ?1, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1").bind(at).run();
  // (Other work on its setups under way: left for its next turn. A sync that finishes notes the number itself: syncInTurn.)
  const got: Synced | null = await syncInTurn(env, hub, '', SYNC_BUDGET).catch(error => ({state: 'error', message: (error as Error).message}));
  if (!got) return true;
  await homeChanged(env, hub.id, got);
  if (got.state === 'ok' || got.more) return true;
  const tries = (read<{tries?: number}>(hub.items || '{}', {}).tries ?? 0) + 1, over = got.state === 'needs-key' || got.state === 'stuck' || tries >= CATCH_TRIES;
  // Why, with any address or id taken out (as the site shows a setup error).
  console.error('setups catch-up', got.state, over ? 'let go' : tries, plain((got as {message?: string}).message));
  if (over) await inStep(env, hub.id).run();
  else await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, -1, ?4) ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items').bind(hub.id, SETUPS_OWNER, SETUPS, JSON.stringify({tries, next: at + CATCH_AGAIN})).run();
  return true;
}
/* The hubs with someone the day's step (forYou) has yet to pick for, as it sees them. */
async function dueHubs(env: Env, time: number): Promise<Set<string>> {
  const date = new Date(time), day = date.toISOString().slice(0, 10), picking = date.getUTCHours() >= pickHour(env);
  const [hubs, groups, people, kept] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs'), env.DB.prepare('SELECT hub, id, data FROM groups'), env.DB.prepare('SELECT hub, id, grp, data FROM people WHERE left_at = 0'), env.DB.prepare('SELECT hub, person, day, sig FROM foryou')]);
  const had = new Map((kept.results as {hub: string; person: string; day: string; sig: string}[]).map(row => [`${row.hub}/${row.person}`, row])), out = new Set<string>();
  for (const row of people.results as {hub: string; id: string; grp: string; data: string}[]) {
    const hub = (hubs.results as {id: string; data: string}[]).find(item => item.id === row.hub), group = (groups.results as {hub: string; id: string; data: string}[]).find(item => item.hub === row.hub && item.id === row.grp);
    if (!hub || !group) continue;
    const top = JSON.parse(hub.data) as {rows: Row[]; defaults: Settings}, theirs = JSON.parse(group.data) as Level & {settings: Partial<Settings>}, own = JSON.parse(row.data) as PersonData;
    const {places, sig} = placesOf(own, homeAbove(top, theirs), settingsOf(top.defaults, theirs.settings, own.settings)), before = had.get(`${row.hub}/${row.id}`);
    // Only someone with a place to pick for: anyone else is done in passing, and changes nothing in the apps.
    if (places.length && isDue(before, sig, day, picking)) out.add(row.hub);
  }
  return out;
}
/* What could fill someone's places now, worked out within the run's calls, and the titles they left out for good. Their downloads
   and ratings are read with the run's other reads, in one batch. null when what they watched could not be read, 'reading' while a long list of it still is (that reading is the run's work): they are
   not picked for this run, rather than picked for as if they had watched nothing. */
const TRIED = 'foryou_tried';
const gather = (env: Env, item: Due, time: number, only?: string[]) => gathered(env, item, time, only).catch(async error => {
  console.error('foryou', plain(error));
  await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '[]') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at").bind(item.hub, item.person, TRIED, now()).run();
  return null;
});
async function gathered(env: Env, item: Due, time: number, only?: string[]) {
  const key = await getSecret<string>(env, item.hub, HUB, 'key:tmdb');
  // (TMDB's answers are read by key as the pick comes to them, a few waves of them: candidates.)
  // (With them, the last days' log of their picks, for fresh first: choose.)
  // (Their latest plays come with what they watched, below: one read of them a pick, learned:L-CO-03.)
  const [downs, ratings, going, days] = await env.DB.batch([downloadsOf(env, item.hub, item.person), ratingsOf(env, item.hub, item.person), env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(item.hub, HUB, MOMENTS),
    env.DB.prepare('SELECT day, picks FROM pick_days WHERE hub = ? AND person = ? AND day < ? ORDER BY day DESC LIMIT ?').bind(item.hub, item.person, item.day, FRESH_DAYS)]);
  const ask = askFor(env, item.hub, key, CALLS), downloads = downs.results as Download[];
  // `only`: just these kinds are worked out (the rest as if switched off: after a finished watch, FINISHED).
  const {limit} = item.settings, off = [...offOf(item.settings), ...only ? FOR_YOU_KINDS.map(kind => kind.id).filter(kind => !only.includes(kind)) : []], never = read<{seed: string}[]>(item.before?.never, []).map(left => left.seed);
  const following = new Set((!off.includes('pickup') ? await upNextOf(env, item.hub, item.person) : []).map(show => show.tmdb ?? 0));
  // Read as far back as DEEP titles, so older watching can seed a row too (a few pages of Trakt history, and every page of MDBList's: rows.ts).
  const watching = await watchedOf(env, item.hub, item.person, DEEP, undefined, ask.calls), watched: Item[] = watching.items;
  // What they played part of here seeds picks too, by how far (rows.ts, partlyOf; learned:D-PK-5).
  const interest = interestOf(watched, downloads, partlyOf(watching.here.plays));
  // A long MDBList list never read whole yet: the next runs read on, and they are picked for once it is (rows.ts, fromMdblist).
  if (watching.unfinished) return 'reading' as const;
  // An account of theirs that has never answered: what they watched is not known, so they are passed over (gather) and tried again.
  if (!watching.known) throw new Error('what they watched is not known yet');
  // Their latest plays here, as read with what they watched (rows.ts, HERE).
  const played = watching.here.plays.map(play => {
    let ids: {show?: {ids?: {tmdb?: number}}} | null = null; try {ids = play.ids ? JSON.parse(play.ids) : null;} catch {ids = null;}
    return {item: ids?.show?.ids?.tmdb ? `tmdb:${ids.show.ids.tmdb}` : play.item, detail: play.detail, at: play.updated, place: play.place ?? ''};
  });
  // Their country: where they last played something, else where they last downloaded something (countryOf).
  const codeOf = (place?: string) => /, ([A-Z]{2})$/.exec(place ?? '')?.[1];
  const country = codeOf(played.find(play => play.place)?.place) ?? codeOf(downloads.find(down => down.place)?.place) ?? '';
  // The shows they dropped or hid from their progress on Trakt, with when, with Trakt connected (kept a day: rows.ts, droppedShows).
  const hidden = watching.trakt ? await droppedShows(env, item.hub, item.person, ask.calls).catch(() => null) ?? undefined : undefined;
  // Their watchlist (candidates): a page of each of Trakt's and MDBList's at most, kept ten minutes (rows.ts), counted against the
  // run's calls.
  const saved = async () => {ask.calls.left -= 2; return listedOf(env, item.hub, item.person).catch(() => [] as Item[]);};
  const rated = limit === 'all' ? undefined : ratedBy(ratings.results as {kind: string; items: string}[], limit);
  const seen = await seenOf(env, item.hub, item.person), went = {seen: seen.keys.size, whole: seen.whole};
  const their: Their = {interest, seen: seen.keys, plays: played, next: following, country, saved, rated, hidden, moments: momentsOf((going.results[0] as {items?: string} | undefined)?.items)};
  const {found, none} = await candidates(ask, their, limit, off, time, never).catch(error => {console.error('foryou', plain(error)); return {found: [] as Candidate[], none: {}};});
  // Titles not rated yet, for the cron step to look up (limit.ts, rate), written with the run's other writes.
  const want = rated && wanting(env, item.hub, item.person, rated.want);
  if (want) ask.writes.push(want);
  return {ask, found, none, never, dropped: hidden, went, shown: shownOf(days.results as {day: string; picks: string}[], item.before, item.day)};
}

/* ---------- after a finished watch ---------- */
/* `seen`: the titles finished lately (newest first), each of which counts once; `due`: when one was finished and not yet picked
   from; `at`: when their places were worked out again for one, so it happens at most FRESH times a day; `held`: the request that
   noted the finish is working it out at once (pickNow, below) until then, so the cron leaves it alone meanwhile. FINISHED: the kinds
   a title they watched seeds (a pick's `seed`; data.ts, SEEDED), the ones a finish can bring or change. */
interface Fresh {seen?: string[]; due?: number; at?: number[]; held?: number}
const FRESH = NODES.picks.edges.find(edge => edge.on === 'finished')!.most!, SEEN = 30, FINISHED = SEEDED;
/* HOLD: how long a finish worked out at once is left to the request (its background work has 30 seconds at most). SEND_BY: the setups
   are saved at once only when the pick was done within this long of the finish (ms); later, the cron's next run saves them. */
const HOLD = 60, SEND_BY = 15_000;
/* A title someone played to the end (front.ts): their places are worked out again (again, below), so what they just watched can come
   up at once. Only for someone picked for already; a title finished again counts no more. Over what was read only, so a run or
   another report meanwhile is never undone. `when` (ms): when it was finished. `later`: work to go on in the background of the
   request that reported it; with it, the re-pick and the save of the setups are done there at once (pickNow), and without it, or
   when that cannot be done, the next run of the cron does them, as it always did (learned:D-PK-7). */
export async function finished(env: Env, hub: string, person: string, title: string, when = Date.now(), later?: (work: Promise<unknown>) => void) {
  const row = await env.DB.prepare('SELECT fresh FROM foryou WHERE hub = ? AND person = ?').bind(hub, person).first<{fresh: string}>();
  const was = read<Fresh>(row?.fresh, {});
  if (!row || was.seen?.includes(title)) return;
  const noted = await env.DB.prepare('UPDATE foryou SET fresh = ? WHERE hub = ? AND person = ? AND fresh = ?').bind(JSON.stringify({...was, seen: [title, ...was.seen ?? []].slice(0, SEEN), due: now()}), hub, person, row.fresh).run();
  if (later && noted.meta.changes) later(pickNow(env, hub, person, when));
}
/* A title marked unwatched in an app (front.ts, unmarked): it no longer counts as finished lately, so finishing it again counts
   again; and when it was the latest finish, the pick it had coming is let go. Over what was read only, as above. */
export async function unfinished(env: Env, hub: string, person: string, title: string) {
  const row = await env.DB.prepare('SELECT fresh FROM foryou WHERE hub = ? AND person = ?').bind(hub, person).first<{fresh: string}>();
  const was = read<Fresh>(row?.fresh, {});
  if (!row || !was.seen?.includes(title)) return;
  await env.DB.prepare('UPDATE foryou SET fresh = ? WHERE hub = ? AND person = ? AND fresh = ?').bind(JSON.stringify({...was, seen: was.seen.filter(seen => seen !== title), ...(was.seen[0] === title ? {due: 0} : {})}), hub, person, row.fresh).run();
}
/* A finish worked out at once, in the background of the request that reported it (learned:D-PK-7): the re-pick a run of the cron would
   make (again), then, when it changed what the apps see, the hub's setups saved, as the cron's next run would (sendNow). Only the
   narrow re-pick, over the day's pool: someone due for the day's pick or a change, with no day's pool for today (the whole pool to
   work out, every kind's reads), passed over lately, or with the finish before the pick hour (their places are still the day
   before's), is left to the cron, as is everything a request cut off at its limits leaves undone (the finish stays due, and `held`
   runs out). What it did: 'sent' (picked, and the setups saved), 'picked' (the setups left to the cron), 'same' (nothing the apps see
   changed), 'cron' (left to the cron). */
export async function pickNow(env: Env, hub: string, person: string, time: number): Promise<'sent' | 'picked' | 'same' | 'cron'> {
  const began = Date.now(), [hubs, groups, people, kept, tried, years] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs WHERE id = ?').bind(hub), env.DB.prepare('SELECT hub, id, data FROM groups WHERE hub = ?').bind(hub),
    env.DB.prepare('SELECT hub, id, grp, data FROM people WHERE hub = ? AND id = ? AND left_at = 0').bind(hub, person),
    env.DB.prepare('SELECT hub, person, day, sig, picks, before, never, fresh, at FROM foryou WHERE hub = ? AND person = ?').bind(hub, person),
    env.DB.prepare('SELECT 1 FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND at > ?').bind(hub, person, TRIED, now() - PASSED_FOR), yearsOnHome(env, time)]);
  const [item] = homesIn(env, time, hubs.results as HubRow[], groups.results as GroupRow[], people.results as PersonRow[], kept.results as KeptRow[], years);
  const fresh = read<Fresh>(item?.before?.fresh, {});
  if (!item?.before || item.due || !item.places.length || tried.results.length || !fresh.due || (fresh.held ?? 0) > now() || item.day !== new Date(time).toISOString().slice(0, 10)) return 'cron';
  // Claimed, over what was read: a run that took it meanwhile wins.
  const claimed = JSON.stringify({...fresh, held: now() + HOLD});
  if (!(await env.DB.prepare('UPDATE foryou SET fresh = ? WHERE hub = ? AND person = ? AND fresh = ?').bind(claimed, hub, person, item.before.fresh).run()).meta.changes) return 'cron';
  const mine: Due = {...item, before: {...item.before, fresh: claimed}};
  let flagged = false;
  const got = await again(env, mine, time, [], keepOf(env), (one, picks) => (flagged = differs(one, picks)), true).catch(error => {console.error('foryou now', plain(error)); return false;});
  // Not done here (the whole pool to work out, or what they watched could not be read): the cron's next run takes it.
  if (got !== true) {
    await env.DB.prepare("UPDATE foryou SET fresh = json_remove(fresh, '$.held') WHERE hub = ? AND person = ? AND fresh = ?").bind(hub, person, claimed).run();
    return 'cron';
  }
  if (!flagged) return 'same';
  return Date.now() - began <= SEND_BY && await sendNow(env, hub) ? 'sent' : 'picked';
}
/* The step for someone who finished something (the cron's, or at once from the request: pickNow): their places are filled again by
   the daily pick's own rule (choose; data.ts,
   arrange) over the day's pool and what the finish brings, so each place takes the best left, kept places stay, and a row still among
   the best keeps its order (what scores the same comes as it did). Only the kinds a title they watched seeds are worked out again
   (FINISHED: its new candidates, such as "Because you watched" it, and what it changes of theirs already in the pool), as of when the
   day's pool was (`time`; a pool kept before 11 Dec 2026 has none: when their places were last filled), so nothing else moves for
   the hours since; the rest is the day's pool as kept. A row from a title they just finished is timely as of the run (`time`: choose,
   and data.ts, timelyAt), so it can take the top place. Without the day's pool (none kept, or kept for another day than the one their
   places were last filled for), the run works the whole pool out again, as the daily pick does and as a finish did before: the same
   rule, at the cost of every kind's reads (never `atOnce`: false, for the cron). What leaves their Home counts as lately picked
   (learned:D-PK-6). At most FRESH a day; past that, or with every place kept, the finish is let go. False when what they
   watched could not be read: nothing is written, and they are looked at again the next run. */
async function again(env: Env, item: Due, time: number, writes: D1PreparedStatement[], keep: (item: Due, picks: Record<string, Pick>, pool?: Pool, recent?: string[]) => D1PreparedStatement, changed: (item: Due, picks: Record<string, Pick>) => boolean, atOnce = false): Promise<boolean> {
  const {held: _, ...was} = read<Fresh>(item.before!.fresh, {}), today = (was.at ?? []).filter(at => at > now() - DAY), held = read<Record<string, Pick>>(item.before!.picks, {});
  const {limit, forYouOrder: order} = item.settings, off = offOf(item.settings);
  const go = item.places.some(place => !(held[place]?.keep && allowed(held[place], limit, off))) && today.length < FRESH;
  const done = env.DB.prepare('UPDATE foryou SET fresh = ? WHERE hub = ? AND person = ? AND fresh = ?').bind(JSON.stringify({...was, due: 0, at: go ? [now(), ...today] : today}), item.hub, item.person, item.before!.fresh);
  if (!go) {await env.DB.batch([...writes, done]); return true;}
  // The day's pool: the places' picks, in Home order, then the options, as the day's pick (or a finish since) kept them.
  const kept = await env.DB.prepare('SELECT day, pool FROM foryou WHERE hub = ? AND person = ?').bind(item.hub, item.person).first<{day: string; pool: string}>();
  const pool = read<Pool>(kept?.pool, {}), whole = kept?.day !== item.day || !pool.options, from = whole ? time : pool.time ?? (item.before!.at ? item.before!.at * 1000 : time);
  if (whole && atOnce) return false;
  const got = await gather(env, item, from, whole ? undefined : FINISHED);
  if (got === 'reading') {if (writes.length) await env.DB.batch(writes); return !atOnce;}
  if (!got) return false;
  const {ask, found, never, dropped, went, shown} = got, stopped = await stoppedOf(keptPicks(held, pool), dropped, async id => (await show(ask, id))?.last);
  const stay = stayOf(item, held, never, stopped), recent = lately(item.before, item.day);
  const chosen = choose(found, item.places, shown, stay, order, dayOf(item, held, pool, never, whole, stopped), Math.floor(time / 1000), nextPick(env, Math.floor(time / 1000)));
  const picks: Record<string, Pick> = Object.fromEntries(item.places.flatMap(place => {const pick = stay[place] ?? chosen.picks[place]; return pick ? [[place, pick]] : [];}));
  // Why a kind has nothing: as worked out now for the kinds worked out again, else as the day's pick found; none for a kind with any.
  const lacked: Record<string, string> = got.none, none = Object.fromEntries(Object.entries<string>(whole ? lacked : {...pool.none, ...Object.fromEntries(Object.entries(lacked).filter(([kind]) => FINISHED.includes(kind)))}).filter(([kind]) => !chosen.all.some(pick => pick.kind === kind)));
  await env.DB.batch([...writes, ...ask.writes, keep(item, picks, {options: chosen.pool, none, went, time: from, ...(chosen.next ? {roll: chosen.next} : {})}, wentOff(held, picks, recent)), logged(env, item, picks, chosen.all), done, ...(changed(item, picks) ? marks(env, 'picks', {hub: item.hub}) : [])]);
  return true;
}
/* The day's pool as kept (the places' picks, in Home order, then the options), less a title left out for good since or a show dropped
   since (stillSeeds), or a kind switched off or barred by their limit (and their year in review, which is held, never picked: stayOf);
   none when the whole pool is worked out again. */
const dayOf = (item: Due, held: Record<string, Pick>, pool: Pool, never: string[], whole = false, stopped: Set<string> = new Set()): Pick[] => whole ? [] : [...item.places.flatMap(place => held[place] ? [held[place]] : []), ...pool.options ?? []]
  .map(({keep: _, ...pick}) => pick).filter(pick => pick.kind !== REVIEW_KIND && allowed(pick, item.settings.limit, offOf(item.settings)) && stillSeeds(pick, never, stopped));
/* What leaves their Home counts as lately picked, first. */
const wentOff = (held: Record<string, Pick>, picks: Record<string, Pick>, recent: string[]) => {
  const on = new Set(Object.values(picks).map(pick => pick.key)), gone = Object.values(held).map(pick => pick.key).filter(key => !on.has(key));
  return [...gone, ...recent.filter(key => !gone.includes(key))].slice(0, REMEMBER);
};
/* The day laid out again as its time parts roll on (learned:D-PK-7: picked once a day, its time parts roll). The day's candidates and
   their other parts are found once a day (and at a finish); T moves with the clock (a row from a title just finished fades, a big
   release comes nearer, the season's heart begins), so when a day's layout said its places would come out otherwise by now (`roll`,
   Pool), they are filled again from the day's pool by the same rule (choose) at the run's time: nothing asked of anyone, no read but
   the day's pool and the shows they dropped as kept (rows.ts, droppedIn: a row from one dropped since goes, stoppedOf; a show newly
   dropped asks for this at once: relayout). Only a show dropped within a day after the furthest episode of it they had finished is
   looked up, its last episode out (TMDB's, kept a day or more: a call at most, and only then). Written whatever came of it, with when it next comes out otherwise (none when it would not before the next day's
   pick, so nobody else is looked at), and the setups flagged only when what the apps see changed. Without a day's pool for the day
   their places were last filled for, nothing is done: the day's pick comes first. True when the places changed. */
async function roll(env: Env, item: Due, time: number, writes: D1PreparedStatement[]): Promise<boolean> {
  const [day, hid, hidAt] = await env.DB.batch([env.DB.prepare('SELECT day, pool FROM foryou WHERE hub = ? AND person = ?').bind(item.hub, item.person), hiddenKept(env, item.hub, item.person), hiddenAtKept(env, item.hub, item.person)]);
  const kept = day.results[0] as {day: string; pool: string} | undefined, dropped = droppedIn((hid.results[0] as {items: string} | undefined)?.items, (hidAt.results[0] as {items: string} | undefined)?.items);
  const pool = read<Pool>(kept?.pool, {}), held = read<Record<string, Pick>>(item.before!.picks, {}), never = read<{seed: string}[]>(item.before!.never, []).map(left => left.seed), at = Math.floor(time / 1000);
  if (kept?.day !== item.day || !pool.options) {await env.DB.batch([...writes, env.DB.prepare("UPDATE foryou SET pool = json_remove(pool, '$.roll') WHERE hub = ? AND person = ? AND pool = ?").bind(item.hub, item.person, kept?.pool ?? '')]); return false;}
  let ask: Ask | undefined;
  const stopped = await stoppedOf(keptPicks(held, pool), dropped, async id => (await show(ask ??= askFor(env, item.hub, await getSecret<string>(env, item.hub, HUB, 'key:tmdb'), DROP_CALLS), id))?.last);
  const stay = stayOf(item, held, never, stopped), chosen = choose([], item.places, new Map(), stay, item.settings.forYouOrder, dayOf(item, held, pool, never, false, stopped), at, nextPick(env, at));
  const picks: Record<string, Pick> = Object.fromEntries(item.places.flatMap(place => {const pick = stay[place] ?? chosen.picks[place]; return pick ? [[place, pick]] : [];}));
  const moved = differs(item, picks), {roll: _, ...rest} = pool;
  // (Only over what was read: a finish or a pick meanwhile is never undone.)
  const write = env.DB.prepare('UPDATE foryou SET picks = ?, pool = ?, before = ?, at = ? WHERE hub = ? AND person = ? AND picks = ? AND pool = ?')
    .bind(JSON.stringify(picks), JSON.stringify({...rest, options: chosen.pool, ...(chosen.next ? {roll: chosen.next} : {})}), JSON.stringify(wentOff(held, picks, lately(item.before, item.day))), now(), item.hub, item.person, item.before!.picks, kept.pool);
  await env.DB.batch([...writes, ...ask?.writes ?? [], write, ...(moved ? [logged(env, item, picks, chosen.all), ...marks(env, 'picks', {hub: item.hub})] : [])]);
  return moved;
}
const keysOf = (picks: string) => Object.values(read<Record<string, Pick>>(picks, {})).map(pick => pick.key);
/* The keys of the latest days' picks, newest first, for rotation (choose): a new day puts the last day's in front of what was kept;
   picking again on the same day keeps what was kept. */
function lately(before: {day: string; picks: string; before: string} | undefined, day: string): string[] {
  if (!before) return [];
  const kept = read<string[]>(before.before || '[]', []);
  return before.day === day ? kept : [...new Set([...keysOf(before.picks), ...kept])].slice(0, REMEMBER);
}
/* A hub's setups are to be saved again by the cron (forYou, above), in the first run with nothing else to do. Also asked by
   api.ts when someone's accounts change, so their setup follows even if the page was closed before it synced.
   A flag made again always moves `at` on, even within the second: a save that read the setups lets go only of the flag as it read
   it (`at` no later), so one made while it was saving stays for the next (a pick made in the second a push began was lost so). */
export const flag = (env: Env, hub: string) => env.DB.prepare('INSERT INTO foryou_sync (hub, at, tries) VALUES (?1, ?2, 0) ON CONFLICT (hub) DO UPDATE SET at = max(excluded.at, foryou_sync.at + 1), tries = 0').bind(hub, now());

/* ---------- from a Home ---------- */
/* Asked from a For you row's Edit sheet (api.ts), by the person or their manager. `use`: one of the day's other options goes in this
   place at once (nothing is asked of TMDB; what it held goes back among the options and counts as lately picked). `keep`: the place
   keeps its pick at the daily pick, or lets it change again. `never`: the title this pick came from is never picked from again,
   and the place takes the best option not from it. A change to what fills a place brings the hub's setups in step, as a day's
   picking does. Only over the picks and options it read, so a run that picked meanwhile is not undone. An error to show, or ''. */
export async function placeAsked(env: Env, hub: string, person: string, place: string, asked: {use?: string; keep?: boolean; never?: boolean}): Promise<string> {
  const row = await env.DB.prepare('SELECT picks, before, pool, never FROM foryou WHERE hub = ? AND person = ?').bind(hub, person).first<{picks: string; before: string; pool: string; never: string}>();
  const picks = read<Record<string, Pick>>(row?.picks, {}), pick = picks[place], pool = read<Pool>(row?.pool, {}), options = pool.options ?? [];
  if (!row || !pick) return 'Nothing is picked here yet.';
  const elsewhere = (key: string) => Object.entries(picks).some(([other, item]) => other !== place && item.key === key);
  let never = read<{seed: string; title: string}[]>(row.never, []), next: Pick | undefined = pick, rest = options;
  if (asked.keep !== undefined) {const {keep: _, ...bare} = pick; next = asked.keep ? {...bare, keep: true} : bare;}
  else if (asked.use !== undefined) {
    const option = options.find(item => item.key === asked.use);
    if (!option) return 'That option is gone. The page has been refreshed.';
    if (elsewhere(option.key)) return 'That one is on another row already.';
    // A place kept stays kept with what it holds now.
    next = {...option, ...(pick.keep ? {keep: true} : {})}; rest = options.filter(item => item.key !== option.key);
  } else if (asked.never) {
    if (!pick.seed) return 'This row isn’t worked out from a title.';
    never = [{seed: pick.seed, title: pick.why?.title ?? pick.name}, ...never.filter(item => item.seed !== pick.seed)].slice(0, NEVER);
    rest = options.filter(item => item.seed !== pick.seed);
    // The best option left; with none, the place holds its stand-in (placePick) until the next pick.
    next = rest.find(item => !elsewhere(item.key)); rest = rest.filter(item => item !== next);
  }
  // What a place held goes back among the options, first (it came before them in the day's order), unless it is not to be picked
  // from again.
  const back = next?.key !== pick.key && !(asked.never && pick.seed) ? [(({keep: _, ...item}) => item)(pick)] : [];
  const out = {...picks}; if (next) out[place] = next; else delete out[place];
  const recent = next?.key !== pick.key ? [pick.key, ...read<string[]>(row.before, []).filter(key => key !== pick.key)].slice(0, REMEMBER) : read<string[]>(row.before, []);
  const done = await env.DB.prepare('UPDATE foryou SET picks = ?, pool = ?, never = ?, before = ? WHERE hub = ? AND person = ? AND picks = ? AND pool = ?')
    .bind(JSON.stringify(out), JSON.stringify({...(asked.use !== undefined ? unrolled(pool) : pool), options: [...back, ...rest]}), JSON.stringify(never), JSON.stringify(recent), hub, person, row.picks, row.pool).run();
  if (!done.meta.changes) return 'This changed meanwhile. Try again.';
  if (!same(picks, out)) await env.DB.batch(marks(env, 'picks', {hub}));
  return '';
}
/* A show newly dropped or hidden on Trakt (rows.ts, hiddenOf): their day is laid out again from the day's pool on the next run of the
   cron (roll), so a row it seeds leaves their Home then rather than at the next day's pick (learned:D-PK-13). As a finish does, it
   lays out over an option put in a place by hand. Nothing for someone with no day's pool. */
export const relayout = (env: Env, hub: string, person: string, at: number) => env.DB.prepare("UPDATE foryou SET pool = json_set(pool, '$.roll', ?) WHERE hub = ? AND person = ? AND json_valid(pool) AND json_type(pool, '$.options') = 'array'").bind(at, hub, person);
/* An option put in a place by hand stays there until the next pick (the day's, or a finish's): the day is not laid out again over
   it as its time parts roll (roll). */
const unrolled = ({roll: _, ...pool}: Pool): Pool => pool;
/* A title left out for good counts again, from the next daily pick. */
export async function pickFromAgain(env: Env, hub: string, person: string, seed: string) {
  const row = await env.DB.prepare('SELECT never FROM foryou WHERE hub = ? AND person = ?').bind(hub, person).first<{never: string}>();
  if (row) await env.DB.prepare('UPDATE foryou SET never = ? WHERE hub = ? AND person = ? AND never = ?').bind(JSON.stringify(read<{seed: string}[]>(row.never, []).filter(item => item.seed !== seed)), hub, person, row.never).run();
}
