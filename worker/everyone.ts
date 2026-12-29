/* Everybody's rows the hub makes in place of each person's AIOMetadata (docs/dev/graph.md, step 3; learned:D-AM-1): Trending, Top Rated,
   Popular, and the one Mixed Genre folder whose list the hub can read (Learning Corner). Each person's setup asks the hub for them at
   their rows address (rows.ts, rowOf), as it asks for Recommended, and goes on giving the apps their posters and details itself.
   - What makes each, the same as their setup made it (AIOMetadata 4.2.3, getCatalog.ts), then a stand-in from another source:
       Trending, no limit:  Trakt's trending chart (read with the site's own Trakt app, as AIOMetadata read it with its own); stand-in
                            TMDB's trending of the week (the Services round reads the same pages: services.ts, trendingOf).
       Trending, a limit:   TMDB, by popularity, recent and rated for it (TRENDING_RATED); stand-in Trakt's trending chart.
       Popular:             TMDB, by popularity among what is new (data.ts, POPULAR); stand-in Trakt's trending chart.
       Top Rated:           TMDB, best rated with 500 votes or more, no documentaries or news (TOP_RATED); stand-in Trakt's popular
                            chart, which Trakt works out from ratings and how many rated.
       Learning Corner:     its MDBList list, from MDBList's site (as services.ts reads a Genres folder's); stand-in AIOMetadata's own
                            read of the list, after the hub's in the folder (native.ts, homeOf: as a Services folder has it).
     Trending, no limit, on a person's own setup, goes by where they watch (placeOf, below; learned:D-RC-2), since 29 Dec 2026.
       Most watched in a country: the Top 10s of the streaming services there (FlixPatrol's file for it, as the Top 10 picks read it:
                            foryou.ts, chartsOf), put together (mostWatched); stand-ins the world's Top 10s, then Trakt's trending chart,
                            then TMDB's trending of the week. With no country known, or none the charts have a file for, the world's
                            Top 10s, then the same two. One catalog a country (`trending_in_<cc>`, `trending_in_world`), so the name
                            their setup gives it and what it lists always go together.
     Under a content limit a search for films asks TMDB for rated ones (as their setup did), so each film it finds counts as fitting
     that limit until its own rating is known (`fits`; limit.ts); shows are rated as every other row of the hub's is (limit.ts, rate).
   - Shared: every answer is kept per hub (source.ts, `answers`, keyed by hub and what was asked), so two people with the same limit
     read one; a search asked under a limit is another question (its ratings and, for Kids, its genres are in what is asked), kept
     apart; Trakt's charts are the same whatever the limit, the limit applied where every row leaves (rows.ts, fitting).
   - Instant: a row asked for is answered from what is kept, however old (within each answer's keep); one past its age is asked again
     behind, on the request's waitUntil, once at a time for a hub, row and limit in a running copy (rows.ts, Opened), and, when that
     kept nothing new (its source down), not again there within RETRY. A row with nothing of its own source kept is made while asked
     the first time a running copy is asked for it; after that a stand-in kept answers at once, and its own source is tried behind.
   - The stand-in is read only while the row's own source has nothing kept within its keep (TMDB's searches a month, Trakt's trending
     chart two days, Trakt's popular a month, the list two weeks): the last good copy answers first. Watched titles stay, as on every
     everybody's row (kept.ts, everybodys in native.ts). */
import type {Limit} from '../src/data';
import {CERTS, PLACED, POPULAR, placedName} from '../src/data';
import type {Env} from './util';
import {getSecret, now} from './util';
import {NODES} from '../src/graph';
import {fresh, get, keyOf, read, source} from './source';
import type {Source} from './source';
import {SEARCH_OF, TOP10_OF, answered, askFor, chartsOf, countryOf, discover, typeOf, wantKey} from './foryou';
import type {Ask, Chart} from './foryou';
import {trendingOf, trendingPage} from './services';
import {lookup} from './trakt';
import {publicList} from './mdblist';
import type {Item, Opened, Served} from './rows';

const DAY = 86400, HOUR = 3600, HUB = '#hub';
// PAGES: of a TMDB search (twenty a page); WEEK_PAGES: of TMDB's trending of the week. CHART: titles asked of a Trakt chart. CALLS:
// the most one making asks (a search's pages and one stand-in). LIST: titles kept of a list. RETRY: see answering, below.
const PAGES = 5, WEEK_PAGES = 2, CHART = 100, LIST = 500, CALLS = NODES.everyone.calls, RETRY = 60;
type Kind = 'movie' | 'series';

/* ---------- what is asked ---------- */
/* Trending under a limit, as their setup asked TMDB for it: recent, by popularity; films of the last year, shows with an episode in
   the last month (native.ts sends the same where the hub does not serve it). */
export const TRENDING_RATED: Record<Kind, Record<string, string>> = {
  movie: {sort_by: 'popularity.desc', 'primary_release_date.gte': '__tmdb_date__:last_year:from', 'primary_release_date.lte': '__tmdb_date__:today:to', 'vote_count.gte': '20'},
  series: {sort_by: 'popularity.desc', 'air_date.gte': '__tmdb_date__:last_month:from', 'vote_count.gte': '10'},
};
/* Top Rated, as AIOMetadata 4.2.3 asks TMDB for `tmdb.top_rated` (learned:L-AM-04). */
const TOP_RATED: Record<string, string> = {sort_by: 'vote_average.desc', 'vote_count.gte': '500', without_genres: '99,10755'};
/* A search's own words under a limit, as native.ts sends them: films rated for it; for Kids only what is made for children (Trending
   and Popular: a mild rating alone lets in talent shows and soaps). */
const limited = (type: Kind, limit: Limit, young: boolean): Record<string, string> => ({
  ...(CERTS[limit] && type === 'movie' ? {certification_country: 'US', certification: CERTS[limit].movie} : {}),
  ...(young && limit === 'kids' ? {with_genres: type === 'movie' ? '16|10751' : '16|10751|10762'} : {})});

/* ---------- the legs a row is made from ---------- */
/* A leg: what it reads (`wants`, as [key, what it was kept as before], for one wave), and its titles from what is kept or, with calls
   left, asked (`titles`: null when nothing is kept or answered; `stale`: something it read is past its age, or never answered). */
interface Leg {wants: (ask: Ask, day: string) => (readonly [string, string | undefined])[]; titles: (ask: Ask, day: string) => Promise<{items: Item[] | null; stale: boolean}>}
type Title = {id: number; t: string};
const asItem = (type: Kind, fits?: Limit) => (title: Title): Item => ({id: `tmdb:${title.id}`, type, name: title.t, tmdb: title.id, ...(fits ? {fits} : {})});
/* A TMDB search, PAGES of it, until a page comes short. `fits`: the limit it asked TMDB to rate for. */
function search(type: Kind, params: Record<string, string>, fits?: Limit): Leg {
  const page = (day: string, n: number) => SEARCH_OF(type, {...params, page: String(n)}, day);
  return {
    wants: (ask, day) => Array.from({length: PAGES}, (_, n) => wantKey(ask, page(day, n + 1))),
    titles: async (ask, day) => {
      const out: Item[] = [];
      let stale = false, any = false;
      for (let n = 1; n <= PAGES; n++) {
        const [, what] = page(day, n);
        if (!answered(ask, 'search', what)) stale = true;
        const got = await discover(ask, type, {...params, page: String(n)}, day);
        if (!got) break;
        any = true; out.push(...got.map(asItem(type, fits)));
        if (got.length < 20) break;
      }
      return {items: any ? once(out) : null, stale};
    },
  };
}
/* TMDB's trending of the week, as TMDB ids: each page kept as the Services round keeps it (services.ts, trendingOf). */
const TRENDING_PAGE = (type: Kind, page: number) => ['trending', trendingPage(type, page)] as const;
function week(type: Kind): Leg {
  return {
    wants: ask => Array.from({length: WEEK_PAGES}, (_, n) => wantKey(ask, TRENDING_PAGE(type, n + 1))),
    titles: async ask => {
      const stale = Array.from({length: WEEK_PAGES}, (_, n) => TRENDING_PAGE(type, n + 1)).some(([shape, what]) => !answered(ask, shape, what));
      const got = await trendingOf(ask, type, WEEK_PAGES);
      return {items: got ? once(got.map(id => asItem(type)({id, t: ''}))) : null, stale};
    },
  };
}
/* One of Trakt's public charts (`/movies/trending`, `/shows/popular`), read with the site's own app (trakt.ts, lookup: under the same
   wait as every call to Trakt). Kept by hub and chart, the same for every limit. */
interface Charted {media?: {title?: string; ids?: {imdb?: string | null; tmdb?: number | null}}}
const traktItem = (type: Kind, media: Charted['media']): Item | null => {
  const ids = media?.ids ?? {}, id = /^tt\d+$/.test(ids.imdb ?? '') ? ids.imdb! : Number(ids.tmdb) > 0 ? `tmdb:${ids.tmdb}` : '';
  return id ? {id, type, name: String(media?.title ?? '').slice(0, 200), ...(Number(ids.tmdb) > 0 ? {tmdb: Number(ids.tmdb)} : {})} : null;
};
const chartSource = (which: 'trending' | 'popular', age: number, keep: number) => source<string, Item[]>({name: `chart-${which}`, id: of => of, scope: 'hub', recipe: 1, age, keep, like: kept => Array.isArray(kept), ways: [{name: 'trakt', make: async (ctx, of) => {
  const [kind] = of.split('/'), type: Kind = kind === 'movies' ? 'movie' : 'series', got = await lookup(ctx.env, `/${of}?limit=${CHART}`);
  if (!Array.isArray(got.body)) return null;
  // A trending chart's entries hold the title (`movie`, `show`); a popular one's are the title itself.
  return once((got.body as Record<string, unknown>[]).map(entry => traktItem(type, (entry[type === 'movie' ? 'movie' : 'show'] ?? entry) as Charted['media'])).filter((item): item is Item => !!item));
}}]});
// A chart past two days is no longer what is trending: TMDB's week stands in. The popular one changes slowly.
const CHARTS = {trending: chartSource('trending', 3 * HOUR, 2 * DAY), popular: chartSource('popular', DAY, 30 * DAY)};
function chart(type: Kind, which: keyof typeof CHARTS): Leg {
  const of = `${type === 'movie' ? 'movies' : 'shows'}/${which}`, from = CHARTS[which];
  return {
    wants: ask => [[keyOf(ask, from, of), undefined]],
    titles: async ask => {const stale = !fresh(ask, from, of), got = await get(ask, from, of); return {items: got.value, stale};},
  };
}
/* A public MDBList list, by its name on MDBList's site, as services.ts reads a folder's. */
const LIST_SOURCE: Source<string, Item[]> = source<string, Item[]>({name: 'mdblist', id: of => of, scope: 'hub', recipe: 1, age: DAY, keep: 14 * DAY, like: kept => Array.isArray(kept), ways: [{name: 'mdblist', make: async (ctx, slug) => {
  const got = await publicList(ctx.env, slug, LIST);
  return got && once(got.items.map(item => {
    const type: Kind = item.mediatype === 'show' ? 'series' : 'movie', id = /^tt\d+$/.test(item.imdb_id ?? '') ? item.imdb_id! : Number(item.id) > 0 ? `tmdb:${item.id}` : '';
    return id ? {id, type, name: String(item.title ?? '').slice(0, 200), ...(Number(item.id) > 0 ? {tmdb: Number(item.id)} : {})} : null;
  }).filter((item): item is Item => !!item));
}}]});
function list(slug: string): Leg {
  return {
    wants: ask => [[keyOf(ask, LIST_SOURCE, slug), undefined]],
    titles: async ask => {const stale = !fresh(ask, LIST_SOURCE, slug), got = await get(ask, LIST_SOURCE, slug); return {items: got.value, stale};},
  };
}
const once = (items: Item[]) => [...new Map(items.map(item => [item.id, item])).values()];
/* The Top 10s of a country's streaming services, of one kind, as one list: each title by the sum of 1 ÷ (20 + its place) over the charts
   it is on, so a title on several comes first, and among the same, the first charted first (the file's own order: Netflix's first).
   Never a kids' chart (a row under a limit is not filled this way) nor a chart of both kinds (an `overall`: chartsOf leaves it). */
export function mostWatched(charts: Chart[], type: Kind): Item[] {
  const by = new Map<number, {item: Item; score: number; first: number}>();
  let n = 0;
  for (const chart of charts) {
    const [, category] = chart.id.split('.');
    if (category.startsWith('kids-') || typeOf(category) !== type) continue;
    chart.e.forEach((title, place) => {
      const had = by.get(title.id) ?? {item: {id: `tmdb:${title.id}`, type, name: title.t, tmdb: title.id}, score: 0, first: n++};
      by.set(title.id, {...had, score: had.score + 1 / (20 + place + 1)});
    });
  }
  return [...by.values()].sort((a, b) => b.score - a.score || a.first - b.first).map(one => one.item);
}
/* A country's Top 10s, as kept for the Top 10 picks (foryou.ts, chartsOf: one file a day, kept per hub four days). */
function top10s(slug: string, type: Kind): Leg {
  return {
    wants: ask => [wantKey(ask, TOP10_OF(slug))],
    titles: async ask => {
      const stale = !answered(ask, ...TOP10_OF(slug)), got = await chartsOf(ask, slug);
      return {items: got ? mostWatched(got, type) : null, stale};
    },
  };
}

/* ---------- the rows ---------- */
/* Each row the hub makes, by the site's row id: what the apps' setups ask for (its catalog, `id` and `type`), how long their setup
   keeps an answer (`ttl`: rows.ts, setupTtl), and its legs under a limit, in order (the first that has titles makes the row). */
interface Everyone extends Served {legs: (limit: Limit) => Leg[]}
const row = (id: string, type: Kind | 'all', name: string, ttl: number, legs: (limit: Limit) => Leg[]): Everyone => ({id, type, name, ttl, kind: 'list', legs});
// A search for films under a limit asked TMDB for that limit's ratings.
const rated = (type: Kind, limit: Limit) => CERTS[limit] && type === 'movie' ? limit : undefined;
const KINDS: [Kind, string, string][] = [['movie', 'movies', 'Movies'], ['series', 'series', 'Shows']];
export const EVERYONE: Record<string, Everyone> = Object.fromEntries(KINDS.flatMap(([type, ids, names]) => [
  [`trending-${ids}`, row('trending', type, `Trending ${names}`, 3 * HOUR, limit => CERTS[limit]
    ? [search(type, {...TRENDING_RATED[type], ...limited(type, limit, true)}, rated(type, limit)), chart(type, 'trending')]
    : [chart(type, 'trending'), week(type)])],
  [`top-${ids}`, row('top_rated', type, `Top Rated ${names}`, DAY, limit => [search(type, {...TOP_RATED, ...limited(type, limit, false)}, rated(type, limit)), chart(type, 'popular')])],
  [`popular-${ids}`, row('popular', type, `Popular ${names}`, 6 * HOUR, limit => [search(type, {...POPULAR[type], ...limited(type, limit, true)}, rated(type, limit)), chart(type, 'trending')])],
]));
/* The Mixed Genre folders the hub makes, by their picture (collections.json): its list's name on MDBList's site. The other four are
   Letterboxd lists, which the hub has no way to read (AIOMetadata reads them through a StremThru server of its own), so they stay
   their setup's. */
const MIXED_ROW = 'mixed-genre';
const MIXED: Record<string, Everyone> = {
  '/art/fusion-starter-kit/learning-corner-93685d68.jpg': row('mixed_learning_corner', 'all', 'Learning Corner', DAY, () => [list('jeor/history-politics')]),
};
/* Trending by where someone watches (above): the row for a country's two-letter code ('' or one with no file: the world's), named
   for it (src/data.ts, placedName). Made when asked for, never kept: a catalog id says which (PLACE_ID). */
const PLACE_ID = /^trending_in_([a-z]{2}|world)$/, PLACE_TTL = 6 * HOUR;
function placeRow(type: Kind, code: string): Everyone {
  const {slug, cc, place} = countryOf(code.toUpperCase()), rowId = type === 'movie' ? 'trending-movies' : 'trending-series';
  const world = (): Leg[] => [chart(type, 'trending'), week(type)];
  return row(`trending_in_${cc}`, type, placedName(rowId, place), PLACE_TTL, () => cc === 'world' ? [top10s('world', type), ...world()] : [top10s(slug, type), top10s('world', type), ...world()]);
}
/* The row a Home's Trending row is for a person whose country is `code` (limit.ts, countryOf; '' for none), and the place it is
   named for; none under a content limit, or for any other row. */
export function placeOf(rowId: string, code: string, limit: Limit): {served: Served; place: string} | undefined {
  const of = PLACED[rowId];
  return of && limit === 'all' ? {served: placeRow(of.type, code), place: countryOf(code.toUpperCase()).place} : undefined;
}
/* Every such row there can be: each country the charts have a file for, and the world's, of both kinds (native.ts: what each
   catalog id is, for the measuring and the kept copies). */
export const placeServed = (codes: string[]): {row: string; served: Served}[] => [...codes, ''].flatMap(code => Object.entries(PLACED).map(([rowId, of]) => ({row: rowId, served: placeRow(of.type, code)})));
/* What a setup is sent for a Home row the hub makes (native.ts, plainOf), and for a folder of one of its collections (homeOf). */
export const everyoneOf = (rowId: string): Served | undefined => EVERYONE[rowId];
export const folderOf = (rowId: string, image: string): Served | undefined => rowId === MIXED_ROW ? MIXED[image] : undefined;
/* Every catalog of these, as their setup names them (kept.ts: everybody's rows, the same whatever someone watches). */
export const everyoneServed = (): Served[] => [...Object.values(EVERYONE), ...Object.values(MIXED)];
const all = new Map(everyoneServed().map(item => [`${item.type}/${item.id}`, item as Everyone]));
/* The row asked for at the rows address, by its catalog (a Trending row by where someone watches is made from its id). */
const rowFor = (id: string, type: string): Everyone | undefined => all.get(`${type}/${id}`) ?? (PLACE_ID.test(id) && (type === 'movie' || type === 'series') ? placeRow(type, PLACE_ID.exec(id)![1]) : undefined);
export const everyoneRow = (id: string, type: string): Served | undefined => rowFor(id, type);

/* ---------- answering ---------- */
/* Rows whose making behind kept nothing new lately, in this running copy, by hub, row and limit: not asked again behind before then
   (a source down is not asked at every look). */
const lately = new Map<string, number>();
/* Rows made at least once in this running copy (their own source tried), by the same key. */
const tried = new Set<string>();
/* A row's titles for a hub and limit, whole (rows.ts hands them on through fitting, by the person's own limit). From what is kept;
   asked again behind when something is past its age; made while asked only when nothing is kept. */
export async function everyoneTitles(env: Env, hub: string, limit: Limit, served: Served, opened?: Opened, time = now()): Promise<Item[]> {
  const made = rowFor(served.id, served.type);
  if (!made) return [];
  const legs = made.legs(limit), day = new Date(time * 1000).toISOString().slice(0, 10), at = `${hub}/everyone/${served.type}/${served.id}/${limit}`;
  // Kept, read in one wave, with no calls.
  const kept = askFor(env, hub, null, 0);
  kept.reads = {left: 0};
  await read(kept, legs.flatMap(leg => leg.wants(kept, day)));
  // `own`: the row's own source answered (the first leg), not a stand-in. `skip`: legs not read (its own source, failed a moment ago).
  const from = async (ask: Ask, skip = 0) => {
    let stale = false;
    for (const [n, leg] of legs.entries()) {
      if (n < skip) continue;
      const got = await leg.titles(ask, day);
      stale ||= got.stale;
      if (got.items?.length) return {items: got.items, stale, own: !n};
    }
    return {items: [] as Item[], stale, own: false};
  };
  const make = async (skip = 0) => {
    if (skip >= legs.length) return [];
    const ask = askFor(env, hub, await getSecret<string>(env, hub, HUB, 'key:tmdb'), CALLS);
    ask.held = kept.held; ask.reads = {left: 0};
    const got = await from(ask, skip);
    if (tried.size > 2000) tried.clear();
    tried.add(at);
    if (ask.writes.length) {await env.DB.batch(ask.writes); lately.delete(at);}
    else {if (lately.size > 2000) lately.clear(); lately.set(at, now() + RETRY);}
    return got.items;
  };
  // Nothing kept of its own source, and never tried in this running copy: made while asked, so a stand-in kept for another row (a
  // chart two rows share) never answers for one whose own source was simply never asked.
  // With nothing kept at all, its own source, when a making kept nothing a moment ago here, is not asked again at once: only the
  // stand-ins are (a row with none is empty meanwhile).
  const got = await from(kept);
  if (!got.items.length) return make((lately.get(at) ?? 0) > time ? 1 : 0);
  if (!got.own && !tried.has(at)) return make();
  if (got.stale && opened && (lately.get(at) ?? 0) <= time) opened.behind(at, () => make());
  return got.items;
}
