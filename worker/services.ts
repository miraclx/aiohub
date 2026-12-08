/* The folders the hub makes, of the Services row (one for each service) and the Genres row (one for each genre or theme): a list of
   films and one of shows for each folder, worked out once a day for the hub (never for a person, and from public data alone), kept in
   rows_cache (hub, '#hub', 'service:<country>:<service>' or 'genre:<genre>') and handed to everyone's setup (rows.ts).
   Films and shows of most services are a blend (blend.ts) of sixty, then the list the folder always had ("today's list": its part in
   collections.json, an MDBList list or a TMDB search), repeats left out. The rest are today's list as it is: the blend was no better
   there (Paramount+ and K-Drama+ whole, and the shows of Netflix, Apple TV and Crunchyroll), and a service with neither kind blended is
   not touched at all.
   Nothing it rests on is the only way. For each kind, in order: the blend made today; the last good one, up to KEEP old; today's list
   as the hub last read it (as old at most); and AIOMetadata's own today's lists, which stay in the folder after the hub's (native.ts,
   homeOf): they take over when the hub's is empty or does not answer. A list one leg is missing from is made without it; a Top 10 older
   than CHARTED counts as missing. A hub no service was ever made for has the folders as they always were (`made`).
   Nobody who is under a content limit gets any of it: their folders are TMDB's rated searches, as they were (data.ts, serviceOf).
   One country for a hub, and no hub has one of its own (Top 10 and New to stream go by where each person plays), so it is COUNTRY
   (data.ts, SERVICE_COUNTRY), the one a limit's searches ask for too.
   From the cron (index.ts), after the picks, the day's rows and bringing places level: CALLS outside calls a run at most, a service
   whole at a time, the rest on the next run. What all services share (the Top 10 file, the week's trending) is read once a round and
   kept in the round's own row (rows_cache, 'services'), with what TMDB said of a Top 10's older titles (PLACED; a no, NOT_PLACED).
   Nothing is asked for a service no Home without a limit shows.
   A genre's films and its shows are each a blend (blend.ts, themed) of the folder's list (an MDBList list, read from MDBList's site
   once a day) and TMDB's most popular of its genre or theme, rated (`theme` in collections.json, asked once a WEEK), then the list,
   repeats left out; a kind without a theme is its list as it is. A theme counts only with THEME rated titles or more: the genres
   study's rule (a genre, else the keyword of the theme's own name with thirty voted titles) is where collections.json has one, and
   where a theme was judged no better there is none (docs/rows.md says which and why). A folder none of whose themes counts is not
   made, and its lists are not read. Zombie-O-Rama's films are a TMDB search already: the plain zombie search comes after it (`tail`).
   Fallbacks as a service's: a list that does not answer is the last read (KEEP), a theme the last asked (LATE); with no theme the
   kind is its list alone, with no list the theme alone. A TMDB answer is kept by what was asked (rows_cache, 'leg:<path>'), so
   folders that ask the same (Kids and Family Movie Night) ask once; the round notes when each was asked (`asked`). Under a limit, and
   for a Home without MDBList, every Genres folder is as it was. */
import type {Env} from './util';
import {getSecret, now} from './util';
import {NODES, hourOf} from '../src/graph';
import {SERVICE_COUNTRY, current, rowsOf} from '../src/data';
import type {Limit, Row, Settings} from '../src/data';
import {blend, followed, inTurns, legOf, themed, unsure} from './blend';
import type {Charted, Kind, Leg, Placed} from './blend';
import {CHARTS_OF, askFor, flag, flix, readAhead, searchPath, tmdb} from './foryou';
import type {Ask} from './foryou';
import {publicList} from './mdblist';
import type {Item} from './rows';
import shipped from './collections.json';

const HUB = '#hub', ROUND = 'services', ROW = 'movies-by-service', GENRES = 'movies-by-genre', COUNTRY = SERVICE_COUNTRY, SLUG = 'united-states', DAY = 86400;
// HOUR: when a day's round begins (UTC; its clock, src/graph.ts): hours before the day's other work (4:00), so it meets nothing it would wait behind.
const CALLS = NODES.services.calls, CLAIM = 600, HOUR = hourOf('services'), KEEP = 7 * DAY, CHARTED = 4 * DAY, PLACED = 7 * DAY, NOT_PLACED = 20 * 3600, AGAIN = 3600, TRIES = 3;
// PAGES: of popular and of new, each. TREND: of the week's trending. LIST: how much of today's list is kept; SEARCH: its pages, where it is a search.
// A genre's: THEMED pages of its theme (its first sixty count), DEEP of a search (its first two hundred, as the study read them).
// WEEK: a genre's TMDB answers are asked again after it, and used up to LATE old meanwhile. THEME: how many titles a theme needs.
const PAGES = 2, TREND = 5, LIST = 200, SEARCH = 5, THEMED = 3, DEEP = 10, WEEK = 7 * DAY, LATE = 2 * WEEK, THEME = 30, GENRES_RUN = 12;
const KINDS: Kind[] = ['movie', 'series'], TALK = '10767,10763,10766';
/* A service by its folder's picture: `ask`, the id TMDB's search takes for it; `has`, every id that is it (with ads, through another);
   `flix`, FlixPatrol's; `overall`: it has one Top 10 of both kinds; `blend`, the kinds made here. Ids as TMDB gave them for the US. */
interface Service {image: string; ask: string; has: number[]; flix: string; blend: Kind[]; overall?: boolean; reality?: boolean}
// (A folder's picture by its name, as it is named by its content: scripts/covers.py.)
const SERVICE = (title: string) => (shipped as unknown as {row: string; folders: {title: string; image: string}[]}[]).find(item => item.row === ROW)!.folders.find(folder => folder.title === title)!.image;
const SERVICES: Record<string, Service> = {
  apple: {image: SERVICE('Apple TV'), ask: '350', has: [350, 2243], flix: 'apple-tv', blend: ['movie']},
  netflix: {image: SERVICE('Netflix'), ask: '8', has: [8], flix: 'netflix', blend: ['movie']},
  disney: {image: SERVICE('Disney+'), ask: '337', has: [337], flix: 'disney', blend: ['movie', 'series']},
  hbo: {image: SERVICE('HBO Max'), ask: '1899', has: [1899, 1825], flix: 'hbo-max', blend: ['movie', 'series']},
  prime: {image: SERVICE('Prime Video'), ask: '9', has: [9, 2100], flix: 'amazon-prime', blend: ['movie', 'series']},
  crunchyroll: {image: SERVICE('Crunchyroll'), ask: '283', has: [283, 1968], flix: 'crunchyroll', blend: ['movie'], overall: true},
  discovery: {image: SERVICE('Discovery+'), ask: '520', has: [520, 584], flix: 'discovery-plus', blend: ['series'], overall: true, reality: true},
};
// `slug`: an MDBList list's on its site, which the hub reads it by. `theme`, `tail`: a genre's TMDB search, as above.
interface Opened {catalog?: {type: string}; slug?: string; part?: {type: string; params: Record<string, string>}; theme?: Record<string, string>; tail?: Record<string, string>}
interface Folder {image: string; title: string; parts: Opened[]}
const folders = (row: string) => (shipped as unknown as {row: string; folders: Folder[]}[]).find(item => item.row === row)!.folders;
/* The Genres folders the hub can make, by their names as ids: a theme on a part, and every part one it reads (a Letterboxd list it
   can't leaves the folder as it is). */
const GENRE: Record<string, Folder> = Object.fromEntries(folders(GENRES).filter(folder => folder.parts.some(part => part.theme || part.tail) && folder.parts.every(part => part.slug || part.part))
  .map(folder => [folder.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), folder]));
const isGenre = (id: string) => Object.hasOwn(GENRE, id);
const folderOf = (id: string) => isGenre(id) ? GENRE[id] : folders(ROW).find(folder => folder.image === SERVICES[id].image)!;
const partsOf = (id: string) => new Map(folderOf(id).parts.map(part => [(part.part ?? part.catalog)!.type as Kind, part]));

/* ---------- what a setup is sent, and what it reads (native.ts, rows.ts) ---------- */
/* The service or genre a folder is, for a Home that gets the hub's: where it was made at least once. */
export const serviceFor = (row: string, image: string, made: Set<string> | undefined) => {
  const id = row === ROW ? Object.keys(SERVICES).find(one => SERVICES[one].image === image) : row === GENRES ? Object.keys(GENRE).find(one => GENRE[one].image === image) : undefined;
  return id && made?.has(id) ? id : undefined;
};
export const serviceCatalog = (id: string) => isGenre(id) ? `genre_${id}` : `service_${COUNTRY.toLowerCase()}_${id}`;
const CATALOG = /^(?:service_([a-z]{2})_([a-z]{2,20})|genre_([a-z0-9-]{2,40}))$/;
const keptAs = (country: string, id: string) => isGenre(id) ? `genre:${id}` : `service:${country.toUpperCase()}:${id}`;
/* What a folder's catalog id is kept as; undefined for one that is not the hub's. */
const keptOf = (catalog: string) => {const [, country, service, genre] = CATALOG.exec(catalog) ?? []; return service ? Object.hasOwn(SERVICES, service) ? keptAs(country, service) : undefined : genre && isGenre(genre) ? keptAs('', genre) : undefined;};
export const isService = (catalog: string) => !!keptOf(catalog);
/* Kept: for each kind its blend (`b`) and today's list (`l`), each with when it was made and its titles. A genre's TMDB answer, kept
   by what was asked: when, its titles (with a picture, not adult) and how many TMDB has in all (`n`). */
type Titles = [number, string][];
interface Made {at: number; of: Titles}
interface Asked extends Made {n: number}
type Kept = Partial<Record<Kind, {b?: Made; l?: Made}>>;
const read = <T>(text: string | null | undefined, or: T): T => {try {return (JSON.parse(text ?? '') as T) ?? or;} catch {return or;}};
const fresh = (made: Made | undefined, at: number) => made && at - made.at < KEEP ? made.of.map(([id, t]) => ({id, t})) : [];
/* A service's titles, films and shows in turn. Empty when nothing kept is recent enough: the folder's other lists are then all of it. */
export async function serviceTitles(env: Env, hub: string, catalog: string, at = now()): Promise<Item[]> {
  const row = await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB, keptOf(catalog) ?? '').first<{items: string}>(), kept = read<Kept>(row?.items, {});
  const [films, shows] = KINDS.map(kind => followed(fresh(kept[kind]?.b, at), fresh(kept[kind]?.l, at)).map(({id: n, t}): Item => ({id: `tmdb:${n}`, type: kind, name: t})));
  return inTurns(films, shows);
}
/* The round: `todo` is what is left of it, `of` how many folders it is for, `short` those something did not answer for (tried again
   in an hour, TRIES times), `made` the folders there to be handed out, `shared` what all services take from (`down`: part of it did not
   answer), `asked` when each of a genre's TMDB answers kept was asked. */
// `again`: kept from the try before, for a try again, which reads only what is missing from it.
interface Shared {chart: Record<string, Charted[]> | null; world: Record<string, Charted[]> | null; trending: Partial<Record<Kind, number[]>>; down?: boolean; again?: true}
// `missed`: the services the last whole round left short after its last try, by their folders' names (Background work says them).
interface Round {next?: number; todo?: string[]; of?: number; short?: string[]; missed?: string[]; tries?: number; made?: string[]; shared?: Shared; placed?: Record<string, Placed & {at: number}>; asked?: Record<string, number>; ran?: number}
export const SERVICES_ROUND = ROUND;
export const madeIn = (text: string | null | undefined) => new Set(read<Round>(text, {}).made ?? []);

/* ---------- which are wanted ---------- */
/* The services and genres whose folder some Home without a limit shows: on, not hidden there, and MDBList readable for it (without, a
   Home has neither row: native.ts). */
async function wanted(env: Env, hub: string, data: string): Promise<string[]> {
  const top = JSON.parse(data) as {rows: Row[]; defaults: Settings};
  const [groups, people, keys] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM groups WHERE hub = ?').bind(hub), env.DB.prepare('SELECT id, grp, data FROM people WHERE hub = ?').bind(hub), env.DB.prepare("SELECT owner FROM secrets WHERE hub = ? AND kind IN ('mdblist', 'key:mdblist')").bind(hub)]);
  const of = new Map((groups.results as {id: string; data: string}[]).map(row => [row.id, JSON.parse(row.data) as {rows: Row[] | null; settings?: Partial<Settings>}])), readers = new Set((keys.results as {owner: string}[]).map(row => row.owner)), on = new Set<string>();
  for (const row of people.results as {id: string; grp: string; data: string}[]) {
    const own = JSON.parse(row.data) as {rows: Row[] | null; settings?: Partial<Settings>; picks?: Record<string, boolean>}, theirs = of.get(row.grp), limit: Limit = own.settings?.limit ?? theirs?.settings?.limit ?? top.defaults.limit ?? 'all';
    if (limit !== 'all' || !(readers.has(HUB) || readers.has(row.id))) continue;
    const rows = current(rowsOf(own.rows, theirs?.rows ?? top.rows, {trakt: false, lists: false, watched: false}, own.picks));
    for (const [id, of] of [[ROW, SERVICES], [GENRES, GENRE]] as [string, Record<string, {image: string}>][]) {
      const home = rows.find(item => item.id === id && item.on), hidden = new Set((home?.covers ?? []).filter(cover => cover.hidden).map(cover => cover.image));
      for (const one of home ? Object.keys(of) : []) if (!hidden.has(of[one].image)) on.add(one);
    }
  }
  return [...Object.keys(SERVICES), ...Object.keys(GENRE)].filter(id => on.has(id));
}

/* ---------- what is asked ---------- */
const iso = (at: number) => new Date(at * 1000).toISOString().slice(0, 10), TRENDING = (kind: Kind) => `trending/${kind === 'movie' ? 'movie' : 'tv'}/week`;
type Found = Parameters<typeof legOf>[1];
const resultsOf = (body: unknown) => {const b = body as {results?: Found[]; total_pages?: number; total_results?: number}; return {of: (b.results ?? []).filter(item => Number(item.id) > 0), pages: Number(b.total_pages) || 1, n: Number(b.total_results) || 0};};
/* `most` pages of a TMDB path, until it has no more. null when its first does not answer; a later one that does not is done without.
   `told.n`: how many titles TMDB has for it in all. */
const pageOf = (path: string, page: number) => `${path}${path.includes('?') ? '&' : '?'}${new URLSearchParams({page: String(page)})}`;
/* Every page `paged` may ask, as kept answers to read by key in one wave before it does (foryou.ts, readAhead). */
const pagesOf = (shape: string, path: string, most: number) => Array.from({length: most}, (_, n) => [shape, pageOf(path, n + 1)] as const);
/* The week's trending of a kind, its first `most` pages, as TMDB ids: what the round reads (as `shared.trending`), and Trending's
   stand-in (everyone.ts), so one answer serves both. trendingPage: what each page asks. */
export const trendingPage = (kind: Kind, page: number) => pageOf(TRENDING(kind), page);
export const trendingOf = (ask: Ask, kind: Kind, most: number) => paged(ask, 'trending', TRENDING(kind), most, item => Number(item.id));
async function paged<T>(ask: Ask, shape: string, path: string, most: number, take: (item: Found) => T, told = {n: 0}): Promise<T[] | null> {
  const out: T[] = [];
  for (let page = 1; page <= most; page++) {
    const got = await tmdb(ask, shape, pageOf(path, page), body => {const {of, pages, n} = resultsOf(body); return {of: of.map(take), pages, n};});
    if (!got) return page > 1 ? out : null;
    if (page === 1) told.n = Number(got.n) || 0;
    out.push(...got.of); if (page >= got.pages) break;
  }
  return out;
}
/* Popular on a service (`newer`: among what is new there). */
function legPath(kind: Kind, ask: string, newer: boolean, at: number) {
  const film = kind === 'movie', votes = newer ? (film ? '50' : '20') : film ? '100' : '50';
  return searchPath(kind, {watch_region: COUNTRY, with_watch_providers: ask, with_watch_monetization_types: 'flatrate', sort_by: 'popularity.desc', 'vote_count.gte': votes, 'vote_average.gte': '6', ...(film ? {} : {without_genres: TALK}),
    ...(newer ? {[film ? 'primary_release_date.gte' : 'first_air_date.gte']: iso(at - (film ? 730 : 1826) * DAY)} : {})}, iso(at));
}
/* A country's Top 10s (`slug`: 'global' for the world's), those of the services asked for and nothing more; null when it does not answer
   (`down`) or is too old (by the older of the two days it gives). */
async function charts(ask: Ask, slug: string, ids: string[], at: number): Promise<{of: Record<string, Charted[]> | null; down: boolean}> {
  const got = await flix(ask, slug, CHARTS_OF(slug)[1], body => {
    const b = body as {date?: string; scraped_at_utc?: string; charts?: {catalog_id?: string; entries?: {title?: string; tmdb?: {id?: number; media_type?: string; release_date?: string} | null}[]}[]};
    const days = [b.scraped_at_utc, b.date].map(day => Date.parse(`${day ?? ''}`)).filter(day => day > 0), of: Record<string, Charted[]> = {};
    for (const chart of b.charts ?? []) {
      const [, service, what] = /^([a-z0-9-]+)\.(movies|series|overall)$/.exec(chart.catalog_id ?? '') ?? [];
      if (!ids.includes(service)) continue;
      for (const kind of KINDS) if (what === 'overall' || (what === 'movies') === (kind === 'movie')) of[`${service}.${what === 'overall' ? 'overall.' : ''}${kind}`] = (chart.entries ?? []).filter(({tmdb: of}) => Number(of?.id) > 0 && (of!.media_type === 'tv') === (kind === 'series')).slice(0, 10)
        .map(entry => ({id: Number(entry.tmdb!.id), t: String(entry.title ?? '').slice(0, 120), d: String(entry.tmdb!.release_date ?? '')}));
    }
    return {at: days.length ? Math.min(...days) / 1000 : 0, of};
  });
  return {of: got && at - got.at < CHARTED ? got.of : null, down: !got};
}
const chartIn = (file: Record<string, Charted[]> | null | undefined, service: Service, kind: Kind) => file ? file[`${service.flix}.${service.overall ? 'overall.' : ''}${kind}`] ?? [] : null;
const key = (kind: Kind, id: number) => `${kind === 'movie' ? 'm' : 's'}${id}`;
const knows = (had: Placed & {at: number} | undefined, has: number[], at: number) => !!had && at - had.at < (had.on.some(one => has.includes(one)) ? PLACED : NOT_PLACED);
async function place(ask: Ask, kind: Kind, id: number, at: number) {
  const got = await tmdb(ask, 'placed', `${kind === 'movie' ? 'movie' : 'tv'}/${id}?append_to_response=watch/providers`, (body): Placed => {
    const b = body as {release_date?: string; first_air_date?: string; genres?: {id: number}[]; 'watch/providers'?: {results?: Record<string, {flatrate?: {provider_id: number}[]}>}};
    return {d: String((kind === 'movie' ? b.release_date : b.first_air_date) ?? ''), g: (b.genres ?? []).map(genre => genre.id), on: (b['watch/providers']?.results?.[COUNTRY]?.flatrate ?? []).map(one => one.provider_id)};
  });
  return got && {...got, at};
}
/* Today's list of a kind, as its folder has it. */
async function today(ask: Ask, id: string, kind: Kind, at: number): Promise<Titles | null> {
  const part = partsOf(id).get(kind);
  if (part?.part) return paged(ask, 'whole', searchPath(kind, part.part.params, iso(at)), SEARCH, (item): [number, string] => [Number(item.id), String(item.title ?? item.name ?? '').slice(0, 120)]);
  if (!part?.slug || ask.calls.left-- <= 0) return null;
  const got = await publicList(ask.env, part.slug, LIST);
  return got && got.items.filter(item => Number(item.id) > 0 && (item.mediatype === 'show') === (kind === 'series')).slice(0, LIST).map(item => [Number(item.id), String(item.title ?? '').slice(0, 120)]);
}
/* What a genre's folder asks TMDB: for a part that is a search, the search (DEEP pages of it, as it comes); for one with a theme, the
   theme, rated (THEMED pages); after a search, the plain one (DEEP). */
const themeOf = (kind: Kind, part: Opened, at: number) => part.theme ? searchPath(kind, {...part.theme, sort_by: 'popularity.desc', 'vote_average.gte': '6'}, iso(at)) : part.tail ? searchPath(kind, {...part.tail, sort_by: 'popularity.desc'}, iso(at)) : undefined;
const searchOf = (kind: Kind, part: Opened, at: number) => part.part ? searchPath(kind, part.part.params, iso(at)) : undefined;
const asksOf = (id: string, at: number) => [...partsOf(id)].flatMap(([kind, part]) => [[searchOf(kind, part, at), DEEP, true], [themeOf(kind, part, at), part.theme ? THEMED : DEEP, false]].filter(([path]) => path).map(([path, pages, all]) => ({kind, path: path as string, pages: pages as number, all: all as boolean})));
/* The most a folder can take: so it is begun only where it can be finished. A genre's TMDB answers count only when due. */
function costOf(id: string, round: Round, at: number): number {
  if (isGenre(id)) return [...partsOf(id).values()].filter(part => part.slug).length + asksOf(id, at).filter(item => !(at - (round.asked?.[item.path] ?? 0) < WEEK)).reduce((sum, item) => sum + item.pages, 0);
  const service = SERVICES[id];
  return [...partsOf(id)].reduce((sum, [kind, part]) => sum + (part.part ? SEARCH : 1) + (service.blend.includes(kind) ? 2 * PAGES + (chartIn(round.shared!.chart, service, kind) ?? []).filter(item => !knows(round.placed?.[key(kind, item.id)], service.has, at)).length : 0), 0);
}
/* What a service asks TMDB for its searches, as kept answers to read ahead (pagesOf). */
const wantsOf = (id: string, at: number) => [...partsOf(id)].flatMap(([kind, part]) => [...(part.part ? pagesOf('whole', searchPath(kind, part.part.params, iso(at)), SEARCH) : []),
  ...(SERVICES[id].blend.includes(kind) ? [false, true].flatMap(newer => pagesOf('leg', legPath(kind, SERVICES[id].ask, newer, at), PAGES)) : [])]);
/* One service made again, from what answers: a kind with nothing new keeps what it had. `short`: something it goes on did not answer. */
async function make(ask: Ask, id: string, round: Round, before: Kept, at: number): Promise<{kept: Kept; short: boolean; made: boolean}> {
  const service = SERVICES[id], kept: Kept = {...before}, shared = round.shared!, placed = round.placed ??= {};
  let short = !!shared.down;
  for (const kind of partsOf(id).keys()) {
    const list = await today(ask, id, kind, at), had = before[kind] ?? {};
    kept[kind] = {...had, ...(list?.length ? {l: {at, of: list}} : {})};
    if (!list?.length) short = true;
    if (!service.blend.includes(kind)) continue;
    const take = (item: Found): Leg => legOf(kind, item), popular = await paged(ask, 'leg', legPath(kind, service.ask, false, at), PAGES, take), newer = await paged(ask, 'leg', legPath(kind, service.ask, true, at), PAGES, take);
    const legs = {kind, day: iso(at), reality: !!service.reality, has: service.has, chart: chartIn(shared.chart, service, kind), world: chartIn(shared.world, service, kind), popular, fresh: newer, trending: shared.trending[kind] ?? null};
    for (const item of unsure(legs)) if (!knows(placed[key(kind, item.id)], service.has, at)) {const got = await place(ask, kind, item.id, at); if (got) placed[key(kind, item.id)] = got;}
    const of = blend({...legs, placed: one => placed[key(kind, one)]});
    if (of?.length) kept[kind]!.b = {at, of: of.map(({id: n, t}) => [n, t])};
    if (!of?.length || !popular || !newer) short = true;
  }
  return {kept, short, made: whole(id, kept, at)};
}
/* A folder is there to hand out while each of its kinds has a blend or a list recent enough. */
const whole = (id: string, kept: Kept, at: number) => [...partsOf(id).keys()].every(kind => fresh(kept[kind]?.b, at).length || fresh(kept[kind]?.l, at).length);
const ids = (of: Titles | undefined) => (of ?? []).map(([id]) => id);
/* One genre's folder made again: its TMDB answers first, from `legs` (what was asked, by any folder, kept by what was asked), each
   asked again a WEEK on; then, if a theme counts, its lists. `short`: something it goes on did not answer. */
async function makeGenre(ask: Ask, id: string, before: Kept, legs: Map<string, Asked>, round: Round, at: number): Promise<{kept: Kept; short: boolean; made: boolean}> {
  const kept: Kept = {};
  let short = false;
  for (const {kind, path, pages, all} of asksOf(id, at)) {
    const had = legs.get(path);
    if (had && at - had.at < WEEK) continue;
    const told = {n: 0}, got = await paged(ask, 'theme', path, pages, item => legOf(kind, item, []), told);
    if (got) {legs.set(path, {at, n: told.n, of: got.filter(item => all || item.ok).map(item => [item.id, item.t])}); round.asked![path] = at;}
    else {short = true; if (had && !(at - had.at < LATE)) legs.delete(path);}
  }
  // A theme counts with enough titles; the plain search after a search, with any.
  const theme = new Map([...partsOf(id)].flatMap(([kind, part]) => {const leg = legs.get(themeOf(kind, part, at) ?? ''); return leg?.of.length && (part.tail || leg.n >= THEME) ? [[kind, leg]] : [];}));
  if (!theme.size) return {kept: before, short, made: false};
  for (const [kind, part] of partsOf(id)) {
    const leg = theme.get(kind);
    if (part.part) {
      // A search, then what the one after it adds.
      const of = followed([...legs.get(searchOf(kind, part, at)!)?.of ?? []].map(([n, t]) => ({id: n, t})), (leg?.of ?? []).map(([n, t]) => ({id: n, t})));
      kept[kind] = of.length ? {b: {at, of: of.map(({id: n, t}) => [n, t])}} : {};
      continue;
    }
    // Today's list as just read, else as last read (KEEP); blended with the theme, or alone without one; the theme alone without it.
    const list = await today(ask, id, kind, at), had = before[kind]?.l, l = list?.length ? {at, of: list} : had && at - had.at < KEEP ? had : undefined;
    if (!list?.length) short = true;
    const name = new Map([...leg?.of ?? [], ...l?.of ?? []]);
    kept[kind] = {...l ? {l} : {}, ...leg ? {b: {at, of: themed(ids(l?.of), ids(leg.of)).map((n): [number, string] => [n, name.get(n) ?? ''])}} : {}};
  }
  return {kept, short, made: whole(id, kept, at)};
}

/* One hub's next part of its round, from the cron. True when it took the run. */
export async function services(env: Env): Promise<boolean> {
  const at = now(), due = await env.DB.prepare(`SELECT h.id, h.data, c.items FROM hubs h LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ?1 AND c.kind = ?2
    WHERE coalesce(json_extract(CASE WHEN json_valid(c.items) THEN c.items END, '$.next'), ?4) <= ?3 ORDER BY coalesce(c.at, 0), h.created, h.id LIMIT 1`).bind(HUB, ROUND, at, env.SERVICES === 'off' ? at + 1 : 0).first<{id: string; data: string; items: string | null}>();
  if (!due) return false;
  // The round is this run's (CLAIM seconds at most: a run that ends early writes its own next), so a run that starts while another is
  // still at it never does the same work, and calls, again.
  const claimed = await env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, 0, json_object('next', ?5))
    ON CONFLICT (hub, person, kind) DO UPDATE SET items = CASE WHEN json_valid(rows_cache.items) THEN json_set(rows_cache.items, '$.next', ?5) ELSE excluded.items END
    WHERE coalesce(json_extract(CASE WHEN json_valid(rows_cache.items) THEN rows_cache.items END, '$.next'), 0) <= ?4`).bind(due.id, HUB, ROUND, at, at + CLAIM).run();
  if (!claimed.meta.changes) return false;
  const day = Math.floor(at / DAY) * DAY, tomorrow = day + HOUR * 3600 > at ? day + HOUR * 3600 : day + DAY + HOUR * 3600, round = read<Round>(due.items, {}), secret = await getSecret<string>(env, due.id, HUB, 'key:tmdb');
  const store = (kind: string, value: unknown) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(due.id, HUB, kind, at, JSON.stringify(value));
  if (!round.todo?.length) {
    round.todo = secret ? await wanted(env, due.id, due.data) : [];
    // (One no Home shows any more is made again before it is next on one.)
    round.made = (round.made ?? []).filter(id => round.todo!.includes(id));
    // (Nothing to make: nothing is short of anything either.)
    if (!round.todo.length) {await store(ROUND, {...round, next: tomorrow, of: 0, missed: []}).run(); return false;}
    Object.assign(round, {of: round.todo.length, short: [], tries: 0, shared: undefined});
  }
  if (!secret) {await store(ROUND, {...round, next: tomorrow, missed: []}).run(); return false;}
  // (No answer is read on its own: what a run wants is read in its waves, below, and anything else is asked as before.)
  const ask = {...askFor(env, due.id, secret, CALLS), reads: {left: 0}}, todo = round.todo.filter(id => SERVICES[id] || isGenre(id));
  // What was found of a title goes with its days, and when a genre's answer was asked with it; what the round shares is read at its
  // start, and a try again reads only the part of it that did not answer.
  round.placed = Object.fromEntries(Object.entries(round.placed ?? {}).filter(([, item]) => at - item.at < PLACED));
  round.asked = Object.fromEntries(Object.entries(round.asked ?? {}).filter(([, when]) => at - when < LATE));
  if (!round.shared || round.shared.again) {
    // (Nothing of it for a round of genres alone.)
    const was = round.shared, of = todo.filter(id => SERVICES[id]).map(id => SERVICES[id]), ids = of.map(item => item.flix);
    await readAhead(ask, of.length ? [CHARTS_OF(SLUG), CHARTS_OF('global'), ...KINDS.flatMap(kind => pagesOf('trending', TRENDING(kind), TREND))] : []);
    const chart = was?.chart ? {of: was.chart, down: false} : of.length ? await charts(ask, SLUG, ids, at) : {of: null, down: false};
    const world = was?.world ? {of: was.world, down: false} : of.some(item => !item.overall && item.blend.some(kind => !chartIn(chart.of, item, kind)?.length)) ? await charts(ask, 'global', ids, at) : null;
    round.shared = {chart: chart.of, world: world?.of ?? null, trending: {...was?.trending}, down: chart.down || !!world?.down};
    for (const kind of KINDS) if (!round.shared.trending[kind] && of.some(item => item.blend.includes(kind))) {
      const got = await trendingOf(ask, kind, TREND);
      if (got) round.shared.trending[kind] = got; else round.shared.down = true;
    }
  }
  // Read in one trip: every service still to make, the genres this run can take after them by the most each could cost (one at
  // least, GENRES_RUN at most: what is read stays small), those genres' TMDB answers kept, and the TMDB answers the services' searches
  // and the genres' due ones were kept as (by key: source.ts; where a title streams is asked as before, by what the round knows).
  const genres: string[] = [];
  for (let left = ask.calls.left, n = 0; n < todo.length && genres.length < GENRES_RUN; n++) {const cost = costOf(todo[n], round, at); if (isGenre(todo[n])) {if (cost > left && (genres.length || left < ask.calls.left)) break; genres.push(todo[n]);} left -= cost;}
  const paths = [...new Set(genres.flatMap(id => asksOf(id, at).map(item => item.path)))];
  const kinds = [...todo.filter(id => SERVICES[id]), ...genres].map(id => keptAs(COUNTRY, id)), [trip] = await readAhead(ask, [...todo.filter(id => SERVICES[id]).flatMap(id => wantsOf(id, at)),
    ...genres.flatMap(id => asksOf(id, at)).filter(item => !(at - (round.asked?.[item.path] ?? 0) < WEEK)).flatMap(item => pagesOf('theme', item.path, item.pages))],
  [env.DB.prepare(`SELECT kind, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (${[...kinds, ...paths].map(() => '?').join(', ')})`).bind(due.id, HUB, ...kinds, ...paths.map(path => `leg:${path}`))]), rows = trip.results as {kind: string; items: string}[];
  const before = new Map(rows.map(row => [row.kind, read<Kept>(row.items, {})])), writes: D1PreparedStatement[] = [], made = new Set(round.made ?? []);
  const legs = new Map(rows.filter(row => row.kind.startsWith('leg:')).map(row => [row.kind.slice(4), read<Asked | null>(row.items, null)] as const).filter((item): item is [string, Asked] => !!item[1]?.of));
  let changed = false;
  while (todo.length && (SERVICES[todo[0]] || genres.includes(todo[0])) && (ask.calls.left >= costOf(todo[0], round, at) || ask.calls.left === CALLS)) {
    const id = todo.shift()!, had = before.get(keptAs(COUNTRY, id)) ?? {}, got = isGenre(id) ? await makeGenre(ask, id, had, legs, round, at) : await make(ask, id, round, had, at);
    writes.push(store(keptAs(COUNTRY, id), got.kept));
    if (got.short) (round.short ??= []).push(id);
    if (made.has(id) !== got.made) {changed = true; if (!made.delete(id)) made.add(id);}
  }
  // A genre's TMDB answers asked in this run, each once whoever asked.
  for (const [path, leg] of legs) if (leg.at === at) writes.push(store(`leg:${path}`, leg));
  // Done: those something was missing for are tried again in an hour, a few times; then tomorrow.
  // A try again goes on what the round shares as it was read, all but what did not answer (until 4 Dec 2026 each try read it all
  // again: one list missing took the week's trending 40 times a day).
  let next = at;
  if (!todo.length) {
    const again = round.short?.length && (round.tries ?? 0) < TRIES ? round.short : [];
    todo.push(...again); next = again.length ? at + AGAIN : tomorrow;
    if (!again.length) round.missed = (round.short ?? []).map(id => folderOf(id).title);
    Object.assign(round, {short: [], tries: again.length ? (round.tries ?? 0) + 1 : 0, shared: again.length ? {...round.shared, again: true} : undefined});
  }
  // One made for the first time, or not to be had any more, changes what Homes are sent (native.ts): the next sync is asked for.
  await env.DB.batch([...writes, store(ROUND, {...round, todo, next, made: [...made], ran: at}), ...(changed ? [flag(env, due.id)] : [])]);
  return true;
}
