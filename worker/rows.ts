/* A person's own rows (their watchlist, what they watched lately, recommendations, what's next and what's new), served by the
   hub itself from its own Trakt connection (trakt.ts) and their own MDBList key, as a small Stremio addon that only lists titles. Their AIOMetadata setup reads it as imported catalogs and fills in
   the rest itself (details, art, ratings, the content limit), so AIOMetadata needs no Trakt connection of its own.
   The address carries a random token per person. The token is kept in the vault; only its hash is kept here to find whose it is.
   Each page of their Trakt and MDBList lists is kept in the database by hub, person and list. A row asked for is answered from
   those pages at once, however old, and one past its time (a few minutes) is read again behind (Opened, below), so opening a row
   never waits on Trakt or MDBList, and Trakt is asked rarely. Their setup keeps none of a row something they do in an app changes
   at once (setupTtl, below): it is asked of the hub at every open and answered from those pages, so the pages' own ages alone say
   how often Trakt and MDBList are read for it. While Trakt is not answering (it turns away the shared addresses Workers call from for a while at times), the last list
   it gave stays. MDBList is read the same way, only when a row of theirs is asked for.
   What a person watched is one list, whoever asks (watchedOf, below): their Trakt history when Trakt is connected to the hub,
   their MDBList's when they keep a key of their own, and what they finished or ticked here, newest first, each title once.
   Recently Watched is that list. For you and Recommended start from it; Up Next and New for you follow its shows. (What they leave
   out goes further back than a list newest first needs to: seen.ts.)
   The Watchlist is one row too: Trakt's, MDBList's, or both as one list, led by their see-now list if they chose one. Recommended is worked out ahead from what they watched
   (recs.ts), with Trakt's own recommendations mixed in when Trakt is connected. A list someone else in the hub shared is read
   with the sharer's Trakt, not the reader's (shared.ts). Up Next and New for you are Trakt's when it is connected, with the shows only their MDBList or
   their watching here knows of added after (ahead.ts); without Trakt they come from the same list, looked up ahead (ahead.ts). */
import type {Env} from './util';
import {downAnswer, isDown} from './down';
import type {Limit} from '../src/data';
import {PARTLY} from '../src/data';
import {FINISHED} from './finished';
import {getSecret, logged, newToken, now, putSecret, sha} from './util';
import {LINK, read, readPages} from './trakt';
import {mdblist, watchedPage, watchlistPage} from './mdblist';
import {unpacked} from './here';
import {FRESH, keeping} from './kept';
import {FOR_YOU_SERVED, limitOf, relayout, served as forYouServed} from './foryou';
import {AHEAD, recommendedOf} from './recs';
import {fitting} from './limit';
import {freshExtra, freshHere, nextHere} from './ahead';
import {shuffled, turnKey, turnTime, turned} from './turn';
import {shareOf} from './shared';
import {marks} from './graph';
import {isService, serviceTitles} from './services';
import {everyoneRow, everyoneTitles} from './everyone';
import {YEAR_CATALOG, yearTitles} from './year';

export const ROWS = 'rows';
const MANIFEST = 'aiohub.rows', PAGE = 20;
type Kind = 'watchlist' | 'movies' | 'shows' | 'next' | 'fresh' | 'history' | 'list' | 'mdb_watchlist' | 'mdb_history' | 'review';
// `ask` and `cache`: for one of their Trakt lists, where Trakt has it and what it is kept as here (by list); `list`, the list as
// their lists rows know it. `shared`: a list someone in the hub shared (shared.ts), by its served id, read as the sharer's own.
// `ttl`: how long a page read from Trakt or MDBList stays good here (the hub's own page age: readAge); `reads`: the same, where it is
// longer than that: what Trakt changes slowly is asked for less, as every call to Trakt can draw a wait for the whole site
// (learned:L-TR-02). What is done here with it (their plays, their limit) still counts at each page. `follows`: something the
// person does in an app changes the row at once, so their setup keeps none of it (setupTtl); any other row is kept for its `ttl`.
export interface Served {id: string; type: 'movie' | 'series' | 'all'; name: string; ttl: number; kind: Kind; ask?: string; cache?: string; list?: string; shared?: string; reads?: number; follows?: true}
const readAge = (row: Served) => row.reads ?? row.ttl;
// Each Home row the hub can serve, by the site's row id. Names are only defaults; the person's own row titles are what AIOMetadata shows.
// AIOMetadata leaves watched titles in any row whose id says watchlist, up next or history, as it does with its own Trakt rows.
// New for you says upnext for that: a show they are part way through is what it is for.
export const SERVED: Record<string, Served> = {
  'watchlist': {id: 'watchlist', type: 'all', name: 'Watchlist', ttl: 600, kind: 'watchlist', follows: true},
  'recently-watched': {id: 'history', type: 'all', name: 'Recently Watched', ttl: 300, kind: 'history', follows: true},
  // Trakt's recommendations change as their history does, slowly: read every six hours. Its calendars, for New for you: hourly.
  'recommended-movies': {id: 'recommended', type: 'movie', name: 'Recommended Movies', ttl: 900, kind: 'movies', reads: 6 * 3600},
  'recommended-series': {id: 'recommended', type: 'series', name: 'Recommended Shows', ttl: 900, kind: 'shows', reads: 6 * 3600},
  'up-next': {id: 'up_next', type: 'series', name: 'Up Next', ttl: 300, kind: 'next', follows: true},
  'new-for-you': {id: 'upnext_new', type: 'all', name: 'New for you', ttl: 900, kind: 'fresh', reads: 3600},
};
/* Their own lists: what fills these moves by itself, so they are never answered from a copy while their server answers (kept.ts). */
export const OWN_LISTS = ['watchlist', 'recently-watched', 'up-next', 'new-for-you'].map(id => SERVED[id]);
// Their MDBList watchlist on its own: one side of the Watchlist, kept apart from Trakt's pages.
const MDB_WATCHLIST: Served = {id: 'mdblist_watchlist', type: 'all', name: 'Watchlist', ttl: 600, kind: 'mdb_watchlist', follows: true};
/* One of the person's own Trakt lists, or one they liked, as a row: `trakt-mine.<Trakt list id>` or `trakt-liked.<id>`. Their own
   are read through their login, so a private list works too; a liked list is someone else's public one. In list order. */
export const LIST_ROW = /^trakt-(mine|liked)\.(\d{1,12})$/;
const listServed = (whose: string, id: string): Served => ({id: `list_${whose}_${id}`, type: 'all', name: 'Trakt list', ttl: 900, kind: 'list', cache: `list_${whose}_${id}`,
  ask: whose === 'mine' ? `/users/me/lists/${id}/items` : `/lists/${id}/items`, list: `trakt-${whose}.${id}`});
/* A list someone else in the hub shared (shared.ts: a tile of their "Shared by" row), as the catalog `list_shared_<id>`. What fills
   it is found by the hub and that id together when it is asked for (fill, below): the id alone says nothing of whose it is or
   which list. */
export const sharedServed = (id: string): Served => ({id: `list_shared_${id}`, type: 'all', name: 'Shared list', ttl: 900, kind: 'list', shared: id});
/* Whether the hub serves a row to someone's setup, with their Trakt connected to it (`trakt`) or their MDBList key kept (`lists`):
   everyone has a Watchlist, a Recently Watched, the Recommended rows, Up Next and New for you, whether or not anything fills it for
   them yet: one with nothing in it is left out of their libraries (EMPTY, below) and comes on by itself once it has something,
   with no setup saved (learned:D-RW-4). The Watchlist answers nothing until they connect Trakt or MDBList. One of their Trakt lists
   needs Trakt. (Lists others in the hub shared, a collection or a row each, are native.ts's: read with the sharer's Trakt.) */
const EVERYONE = new Set(['watchlist', 'recently-watched', 'recommended-movies', 'recommended-series', 'up-next', 'new-for-you']);
export const fills = (rowId: string, has: {trakt: boolean; lists: boolean}) => has.trakt || EVERYONE.has(rowId);
/* Up Next and New for you: off until switched on, for someone without Trakt (native.ts). */
export const hubMade = (rowId: string) => rowId === 'up-next' || rowId === 'new-for-you';
/* A For you pick the hub fills itself (foryou.ts). Its catalog id carries what fills it, so a row's name and its titles always
   come from the same write of the setup. (Its titles are worked out at each ask from what is kept: foryou.ts, served. `ttl` is
   no page age here, and their setup keeps none of it, as a finish reworks the place at once: setupTtl.) */
export const forYouRow = (id: string, type: string): Served | undefined => FOR_YOU_SERVED.test(id) && (type === 'movie' || type === 'series') ? {id, type, name: 'For you', ttl: 3600, kind: 'history', follows: true} : undefined;
/* A Services folder, as the hub lists it (services.ts): films and shows in turn, the same for everyone in the hub. AIOMetadata hides
   watched titles from it as from any everybody's row, so its id says none of the words that stop that. */
export const serviceRow = (id: string, type: string): Served | undefined => type === 'all' && isService(id) ? {id, type, name: 'Services', ttl: 3600, kind: 'list'} : undefined;
/* Their year in review in their first daily row place (year.ts; learned:D-YR-1): `history_review_<year>`, films and shows together. Its id
   says history, so AIOMetadata hides nothing they watched from it; worked out once a day at most, so their setup keeps it an hour. */
export const yearRow = (id: string, type: string): Served | undefined => type === 'all' && YEAR_CATALOG.test(id) ? {id, type: 'all', name: 'Your year', ttl: 3600, kind: 'review'} : undefined;
/* What the hub serves for a Home row, if it does. */
export function servedOf(rowId: string): Served | undefined {
  const list = LIST_ROW.exec(rowId);
  return list ? listServed(list[1], list[2]) : SERVED[rowId];
}
/* The id AIOMetadata gives a catalog imported from another addon: custom.<addon id>.<type>.<catalog id>, anything else as _. */
export const customId = (row: Pick<Served, 'type' | 'id'>) => `custom.${MANIFEST.replace(/[^a-zA-Z0-9]/g, '_')}.${row.type}.${row.id}`;
export const CUSTOM = new RegExp(`^custom\\.${MANIFEST.replace(/[^a-zA-Z0-9]/g, '_')}\\.`);
/* How long their setup keeps a row's answer before asking the hub again: the catalog's `cacheTTL` (learned:L-AM-08). A row gets 0
   only when something the person does in an app changes it at once (`follows`): the Watchlist and its MDBList side (adding from an
   app), Recently Watched (a watch), Up Next (a finish; its page is read right after: nextAgain), a For you or Right now place (a
   finish reworks it at once). With 0 AIOMetadata 4.2.3 keeps nothing and asks the hub at every ask, so the next open has it, as
   the hub's own answer already does. A row whose inputs are themselves on a clock keeps its `ttl`: Recommended (Trakt's read every
   6 hours, its seeds from the nightly and marked runs), New for you (calendars, hourly), their Trakt lists (pages 15 minutes
   old at most), and everything everybody's or shared. This is not the hub's own page age between it and Trakt or MDBList
   (readAge), which stays as it is. A change here reaches the setups only when they are saved again: bump SETUPS_VERSION
   (native.ts). */
export const setupTtl = (row: Served) => row.follows ? 0 : row.ttl;
/* One row as AIOMetadata stores an imported catalog (the shape its own import makes), kept by their setup as setupTtl says. */
export const catalogOf = (address: string, rowId: string, name: string, on: boolean, shuffle = false) => catalogFor(address, servedOf(rowId)!, name, on, shuffle);
/* A row shown shuffled on the Home it is on (learned:D-RW-2) is asked for under this part of its address, before `catalog`:
   `<rows address>/shuffled/catalog/<type>/<id>.json`. The setup says it, so serving a page reads nothing to know it, and the
   same catalog id keeps everything known by it (kept.ts, the empty-row notes, everybody's rows). AIOMetadata keeps a page of
   another addon's catalog by its address (learned:L-AM-06), so switching it is seen at the next page asked. */
export const SHUFFLED = 'shuffled';
/* AIOMetadata (4.1.0, addon/index.ts, artSettings) leaves the rating posters off any catalog whose id contains `upnext` or
   `up_next`, unless the catalog says `metadata.useShowPosterForUpNext`: its own Up Next lists episodes, whose art is a still. The
   hub's rows with such ids (Up Next, New for you, a For you "Pick back up") list whole titles, and keep those ids because that
   is also what keeps watched titles in them, so they carry the flag and get rating posters like every other row. Only those:
   every other catalog is as it was, to the byte, so no other setup is written again for it. */
const upNextId = (id: string) => id.includes('upnext') || id.includes('up_next');
export function catalogFor(address: string, row: Served, name: string, on: boolean, shuffle = false) {
  return {id: customId(row), type: row.type, name, enabled: on, showInHome: true, source: 'custom', sourceUrl: `${address}${shuffle ? `/${SHUFFLED}` : ''}/catalog/${row.type}/${row.id}.json`,
    genres: ['None'], cacheTTL: setupTtl(row), enableRatingPosters: true, manifestData: {type: row.type, id: row.id, name, extra: [{name: 'skip'}], idPrefixes: ['tt', 'tmdb']},
    ...(upNextId(row.id) ? {metadata: {useShowPosterForUpNext: true}} : {})};
}

/* A person's rows address, made once and kept: the same address every time, so a sync with nothing changed sends nothing. */
export async function addressOf(env: Env, hub: string, person: string, origin: string, kept: string | null) {
  if (kept) return {address: `${origin}/api/rows/${kept}`, writes: []};
  const token = newToken('r');
  return {address: `${origin}/api/rows/${token}`, writes: [await putSecret(env, hub, person, ROWS, token), env.DB.prepare('INSERT INTO rows_keys (id, hub, person) VALUES (?, ?, ?)').bind(await sha(token), hub, person)]};
}

/* ---------- reading Trakt ---------- */
// `tmdb` and `at` (when it was watched, for what was watched) are kept for For you (foryou.ts); a row lists only id, type and name.
// For a show someone watched outside Trakt: `ep`, the furthest episode they finished as one number (nth, below), and `epAt`,
// when they last finished one (else `at`). `told`: Trakt was told of that furthest finish as it happened here.
// `eps`, for a show in what they watched: the distinct episodes of it they finished (a special never counts), each as one number
// (nth), SEED_EPISODES at most, which is as many as anything asks (foryou.ts, seeding).
// `fits`: a title a TMDB search asked to be rated for this limit found (everyone.ts), which passes it until its own rating is known (limit.ts).
export interface Item {id: string; type: 'movie' | 'series'; name: string; tmdb?: number; at?: number; ep?: number; epAt?: number; told?: boolean; eps?: number[]; fits?: Limit}
interface Media {title?: string; ids?: {imdb?: string | null; tmdb?: number | null}}
const itemOf = (media: Media | undefined, type: Item['type'], when?: string): Item | null => {
  const ids = media?.ids ?? {}, id = /^tt\d+$/.test(ids.imdb ?? '') ? ids.imdb! : Number(ids.tmdb) > 0 ? `tmdb:${ids.tmdb}` : '', at = Math.floor(Date.parse(when ?? '') / 1000);
  return id ? {id, type, name: String(media?.title ?? '').slice(0, 200), ...(Number(ids.tmdb) > 0 ? {tmdb: Number(ids.tmdb)} : {}), ...(at > 0 ? {at} : {})} : null;
};
/* Each title once, where it first comes; a show's finished episodes from every place it comes (eps), and the furthest of them (ep). */
const once = (items: (Item | null)[]) => {
  const out: Item[] = [], where = new Map<string, number>();
  for (const item of items) {
    if (!item) continue;
    const n = where.get(item.id);
    if (n === undefined) {where.set(item.id, out.length); out.push(item); continue;}
    const had = out[n];
    out[n] = {...had, ...(item.eps ? {eps: episodes(had.eps, item.eps)} : {}), ...(item.ep !== undefined && item.ep > (had.ep ?? -1) ? {ep: item.ep} : {})};
  }
  return out;
};
/* A show seeds "because" once this many of its episodes were finished (foryou.ts, seeding). */
export const SEED_EPISODES = 3;
/* Two sets of finished episodes as one, SEED_EPISODES at most. */
const episodes = (a: number[] = [], b: number[] = []) => [...new Set([...a, ...b])].slice(0, SEED_EPISODES);
/* A show's episode, as one of its finished episodes (eps): none for a special or one not numbered. */
const finishedEp = (item: Item | null, season?: number, episode?: number) => item && Number(season) > 0 && Number(episode) > 0 ? {...item, eps: [nth(Number(season), Number(episode))]} : item;
// Long lists are read a hundred at a time, a further page only once someone scrolls that far, up to this many pages.
const PAGE_OF = 100, PAGES: Partial<Record<Kind, number>> = {watchlist: 10, history: 10, list: 10, mdb_watchlist: 10};
const ASK: Record<Exclude<Kind, 'list' | 'fresh' | 'mdb_watchlist' | 'mdb_history' | 'review'>, string> = {
  // Newest first, as AIOMetadata's own Trakt watchlist row was set up. An episode or season on the list stands for its show.
  watchlist: '/sync/watchlist/all/added/desc',
  // What was watched, newest first: a show once, where its latest episode puts it.
  history: '/sync/history',
  // Titles already on the watchlist or in the collection are left out: the watchlist has its own row.
  movies: '/recommendations/movies?limit=50&ignore_collected=true&ignore_watchlisted=true',
  shows: '/recommendations/shows?limit=50&ignore_collected=true&ignore_watchlisted=true',
  // Shows with an episode still to watch, the ones watched most lately first.
  next: '/sync/progress/up_next?page=1&limit=50',
};
// `at`: when it was watched, or for a watchlist when it was added.
type Answer = (Media & {type?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number}; watched_at?: string; listed_at?: string})[];
const titles = (got: Answer) => once(got.map(entry => entry.type === 'movie' ? itemOf(entry.movie, 'movie', entry.watched_at ?? entry.listed_at) : itemOf(entry.show, 'series', entry.watched_at ?? entry.listed_at)));
// What was watched: the same, each show with the distinct episodes of it on the page (eps).
const watchedTitles = (got: Answer) => once(got.map(entry => entry.type === 'movie' ? itemOf(entry.movie, 'movie', entry.watched_at) : finishedEp(itemOf(entry.show, 'series', entry.watched_at), entry.episode?.season, entry.episode?.number)));
const ITEMS: Record<Exclude<Kind, 'fresh' | 'mdb_watchlist' | 'mdb_history' | 'review'>, (got: Answer) => Item[]> = {
  watchlist: titles, history: watchedTitles, list: titles,
  movies: got => once(got.map(media => itemOf(media, 'movie'))),
  shows: got => once(got.map(media => itemOf(media, 'series'))),
  next: got => once(got.map(entry => itemOf(entry.show, 'series'))),
};
const RETRY = 60, READS = 4;
// part: what has been read of a list that takes several looks, for want of any whole one (MDBList's watched list).
interface Held {at: number; items: Item[]; part?: boolean; read?: number}
/* The first `want` titles of a row (the whole of a short one), from what was read lately; Trakt is asked for a page only when it is
   needed and what was kept of it is older than the row's time (`opened`: behind, the kept page answering meanwhile; a page never
   read, at once). Each page is kept on its own: `watchlist`, `watchlist.2`, …
   `told`, when given, hears whether what came back is the whole list (every page of it kept, up to the empty page that ends
   it), how many pages were asked for just now, and whether a page it needed could not be read just now (`short`: never read and
   not answering, not answering now, or past the pages one look may ask for). */
interface Told {whole: boolean; reads: number; short?: boolean}
async function itemsOf(env: Env, hub: string, person: string, row: Served, want: number, key = '', told?: Told, had?: Map<string, Held>, opened?: Opened): Promise<Item[]> {
  const base = row.cache ?? row.kind, most = PAGES[row.kind] ?? 1, kinds = Array.from({length: most}, (_, n) => n ? `${base}.${n + 1}` : base);
  // `had`: the pages kept, read already by whoever asks (watchedOf); what is read now is put in it.
  const held = had ?? heldOf((await env.DB.prepare(`SELECT kind, at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (${kinds.map(() => '?').join(', ')})`).bind(hub, person, ...kinds).all<{kind: string; at: number; items: string}>()).results);
  const out: Item[] = [], seen = new Set<string>(), late: number[] = [];
  let reads = READS;
  for (let n = 0; n < most && (!n || out.length < want); n++) {
    let page = held.get(kinds[n]), failed = false;
    // An empty page after the first marks the end of the list. It stays until the page before it is read again.
    if (!page || (now() - page.at >= readAge(row) && (!n || page.items.length))) {
      // A row opened: the page kept stands in, however old, and is read again behind (Opened, below). Not known fresh: short.
      if (page && opened) {late.push(n); if (told) told.short = true;}
      else {
        if (!reads--) {if (told) told.short = true; break;}
        if (told) told.reads++;
        const got = await readPage(env, hub, person, row, n + 1, kinds, page, key);
        if (!got) {if (told) told.short = true; break;}
        page = got; failed = !got.ok; if (told && failed) told.short = true; held.set(kinds[n], got); if (got.end) held.set(kinds[n + 1], {at: got.at, items: []});
      }
    }
    for (const item of page.items) if (!seen.has(item.id)) {seen.add(item.id); out.push(item);}
    // Past an empty page, or one Trakt did not answer for just now, nothing more is asked this time.
    // An empty page after the first is the list's end (an empty first page may be a read that failed: never taken as the whole).
    // A list longer than every page kept is never whole either.
    if (told && !failed && n > 0 && !page.items.length) told.whole = true;
    if (!page.items.length || failed) break;
  }
  if (late.length) opened!.behind(`${hub}/${person}/${base}`, async () => {for (const n of late) if (!(await readPage(env, hub, person, row, n + 1, kinds, held.get(kinds[n]), key))?.ok) break;});
  return out;
}
const heldOf = (pages: {kind: string; at: number; items: string}[]) => new Map<string, Held>(pages.flatMap(page => {try {return [[page.kind, {at: page.at, items: JSON.parse(page.items) as Item[]}]];} catch {return [];}}));
/* One page from Trakt or MDBList, kept. When it does not answer: the last it gave, however old, kept to ask again in a minute rather
   than on every scroll; null for a page never read, and nothing is kept for it, so a list that was never answered for is never
   taken for an empty one (watchedOf). */
async function readPage(env: Env, hub: string, person: string, row: Served, page: number, kinds: string[], last?: Held, key = ''): Promise<Held & {ok: boolean; end: boolean} | null> {
  const next = kinds[page], all = await fetchPage(env, hub, person, row, page, key), got = all?.part ? null : all, read = all?.read;
  // Still being read: the whole list it last gave stands in meanwhile, asked again in a minute; with none, what there is of it,
  // which is not kept (so it is never taken for the whole).
  if (all?.part && !last) return {at: now(), items: all.items, ok: false, end: false, part: true, read};
  if (!got && !last) return null;
  // One that took several calls to read (MDBList's watched list) is kept that many times as long, so a long one asks no more of
  // their daily allowance than a short one. (What they watch here is never waited for: it counts as it is played.)
  const ok = !!got, at = ok ? now() + ((got.pages ?? 1) - 1) * readAge(row) : now() - readAge(row) + RETRY, items = got ? got.items : last?.items ?? [];
  const keep = (kind: string, list: Item[]) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(hub, person, kind, at, JSON.stringify(list));
  // The last page: an empty one is kept after it. Otherwise any such end after it goes, so the list can grow.
  const end = ok && !!next && !!items.length && got!.end;
  const after = !ok || !next ? [] : end ? [keep(next, [])] : [env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND items = '[]'").bind(hub, person, next)];
  await env.DB.batch([keep(kinds[page - 1], items), ...after]);
  return {at, items, ok, end, read};
}
/* A page as its service gives it: the titles, and whether it is the last. null when it did not answer. */
async function fetchPage(env: Env, hub: string, person: string, row: Served, page: number, key: string): Promise<Fetched | null> {
  if (row.kind === 'mdb_watchlist' || row.kind === 'mdb_history') return key ? fromMdblist(env, hub, person, key, row.kind, page) : null;
  const heard = {status: 0}, ask = row.ask ?? ASK[row.kind as keyof typeof ASK], part = PAGES[row.kind] ? await readPages<Answer[number]>(env, hub, person, ask, {limit: PAGE_OF, pages: 1, from: page}, heard) : null;
  const got = PAGES[row.kind] ? part?.items : await read<Answer>(env, hub, person, ask);
  // One of their lists Trakt says is not there (deleted, or a liked list made private) is an empty list. The read only notes it (GONE)
  // and has their lists read again soon: the cron unshares it hub-wide and lets their see-now pick go if it was that (shelf.ts,
  // followed). It changes nothing of the hub's itself.
  if (!Array.isArray(got) && row.list && heard.status === 404) {
    await env.DB.batch([env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '1') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at").bind(hub, person, `${GONE}${row.list}`, now()), ...marks(env, 'mylists', {hub, person})]);
    return {items: [], end: true};
  }
  if (!Array.isArray(got)) return null;
  // Trakt says this is its last page.
  return {items: ITEMS[row.kind as keyof typeof ITEMS](got), end: !!part && !part.more};
}

/* ---------- reading MDBList, with the person's own key ---------- */
interface Watched {last_watched_at?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number; show?: Media}}
// MDB_READS: how many pages of MDBList's watched list one look reads; MDB_PAGES: how many are read of it in all (about 10,000
// entries). MDB_PART: where a look that did not reach the end left it, for the next to carry on from within PART_KEPT.
const MDB_PAGE = 100, MDB_KEPT = 2000, MDB_READS = 4, MDB_PAGES = 20, MDB_PART = 'mdb_part', PART_KEPT = 3600;
/* Their watchlist, newest added first, a hundred at a time (a page short of that is the last); or what they watched, newest first,
   a show once where its latest episode puts it, with that episode (`ep`: Up Next goes by it, ahead.ts). MDBList lists what was
   watched by kind, so every page of it is read and put in order here, MDB_READS pages a look: a long list takes several looks,
   each carrying on where the last left off (a call each, and a run or request may make only so many). `pages`: how many the
   whole took, once read; `part`: not all of it yet. `read`: the calls this look made. */
interface Part {next: string; items: Item[]; pages: number}
interface Fetched {items: Item[]; end: boolean; pages?: number; part?: boolean; read?: number}
async function fromMdblist(env: Env, hub: string, person: string, key: string, kind: 'mdb_watchlist' | 'mdb_history', page: number): Promise<Fetched | null> {
  const ask = mdblist(env, key);
  if (kind === 'mdb_watchlist') {
    const got = await watchlistPage(ask, page - 1, MDB_PAGE);
    if (!got) return null;
    return {items: once(got.items.map(item => itemOf({title: item.title, ids: {imdb: item.ids?.imdb ?? item.imdb_id, tmdb: item.ids?.tmdb ?? item.id}}, item.mediatype === 'movie' ? 'movie' : 'series', item.watchlist_at ?? item.added_at))), end: !got.more};
  }
  const row = await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND at > ?').bind(hub, person, MDB_PART, now() - PART_KEPT).first<{items: string}>();
  let part: Part = {next: '', items: [], pages: 0};
  try {if (row) part = JSON.parse(row.items) as Part;} catch {/* from the start */}
  const body = {movies: [] as Watched[], shows: [] as Watched[], episodes: [] as Watched[]}, began = part.pages;
  let failed = false;
  for (let n = 0; n < MDB_READS && (part.next || !part.pages); n++) {
    const got = await watchedPage<Watched, Watched>(ask, {}, part.next);
    if (!got) {failed = true; break;}
    body.movies.push(...got.movies); body.shows.push(...got.shows); body.episodes.push(...got.episodes);
    part.pages++; part.next = part.pages < MDB_PAGES ? got.next : '';
  }
  // MDBList did not answer: what was read before stays to carry on from. (A cursor it no longer takes goes with the hour.)
  if (failed && part.pages === began) return null;
  const all = [...body.movies.map(entry => ({at: entry.last_watched_at, item: itemOf(entry.movie, 'movie', entry.last_watched_at)})), ...body.shows.map(entry => ({at: entry.last_watched_at, item: itemOf(entry.show, 'series', entry.last_watched_at)})),
    ...body.episodes.map(entry => {
      const item = itemOf(entry.episode?.show, 'series', entry.last_watched_at), season = Number(entry.episode?.season) || 0;
      return {at: entry.last_watched_at, item: finishedEp(item && season > 0 ? {...item, ep: nth(season, Number(entry.episode?.number) || 0)} : item, season, entry.episode?.number)};
    })];
  const when = (at?: string) => Date.parse(at ?? '') || 0;
  // What the looks before gave goes in by its own dates, so a title is where its latest watch puts it, with every episode seen of it.
  const items = once([...all, ...part.items.map(item => ({at: new Date((item.at ?? 0) * 1000).toISOString(), item}))].sort((a, b) => when(b.at) - when(a.at)).map(entry => entry.item)).slice(0, MDB_KEPT), read = part.pages - began + Number(failed);
  if (part.next) await store(env, hub, person, MDB_PART, now(), {next: part.next, items, pages: part.pages} satisfies Part).run();
  else if (row) await env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, MDB_PART).run();
  return part.next ? {items, end: false, part: true, read} : {items, end: true, pages: part.pages, read};
}

/* ---------- what they played here ---------- */
/* A title (a row of `plays`) finished here, in SQL: played to the end (finished.ts), or ticked as watched in an app. */
export const DONE = `(${FINISHED} OR EXISTS (SELECT 1 FROM sittings s WHERE s.hub = plays.hub AND s.person = plays.person AND s.item = plays.item AND s.parts LIKE '%marked%'))`;
/* What someone played here, from one read of their latest 300 plays, less any marked unwatched in an app since (front.ts,
   unmarked). A title is known by what Trakt was told it is, or else by its id on their own server, which carries its IMDb or
   TMDB id (here.ts); a play on any other server that Trakt was never told about is left out.
   - `watched`: what they finished (played to FINISHED_AT, 80%, or more, as Activity says finished: learned:D-MK-1; finished.ts, for a file that runs
     longer than listed) or ticked as watched in an app, newest first, a show once where its latest episode puts it.
   - `shows`: the shows they played, the one played most lately first, each once: `at` when it was last played, `done` the furthest
     episode finished (a special never counts) as one number, -1 for none, `doneAt` when an episode was last finished, and `told`
     whether Trakt was told of the furthest one's finish as it happened.
   - `started`: what they started (startedHere, below).
   - `plays`: the plays as read, newest first, for a reader that wants more of them (For you: where they watch, Pick back up, and
     what they played part of: partlyOf).
   (The read is by the index plays_person_recent, their 300 latest plays alone, never the hub's: migration 0085, learned:L-CO-03.) */
export interface Followed extends Item {at: number; done: number; doneAt: number; told: boolean}
export interface Here {watched: Item[]; shows: Followed[]; started: Started; plays: Play[]}
// `share`: how far it was played, of its length (of the furthest it was played, for one that runs longer than listed), 0 to 1.
export type Play = {item: string; ids: string | null; title: string; detail: string; position: number; parts: string | null; updated: number; scrobbled: string | null; place: string | null; done: number; share: number};
const HERE = `SELECT item, ids, title, detail, position, parts, updated, scrobbled, place, ${DONE} AS done, CASE WHEN duration > 0 THEN MIN(1.0, position * 1.0 / MAX(duration, over)) ELSE 0 END AS share FROM plays WHERE hub = ? AND person = ? AND unwatched = 0 ORDER BY updated DESC LIMIT 300`;
type Target = {movie?: Media; show?: Media; episode?: {season?: number; number?: number}} | null;
/* The title a play is of (a show for an episode), as Trakt was told it, else by its id on their own server; null for neither. */
function titleOf(play: Play): {title: Item | null; target: Target; said: RegExpExecArray | null} {
  let target: Target = null;
  try {target = play.ids ? JSON.parse(play.ids) : null;} catch {target = null;}
  const known = unpacked(play.item), tmdb = /^tmdb:(\d+)$/.exec(known?.id ?? ''), said = /Season (\d+) · Episode (\d+)/.exec(play.detail), told = target?.movie || target?.show;
  return {title: told ? itemOf({...told, title: play.title}, target!.movie ? 'movie' : 'series') : known ? {...known, name: play.title.slice(0, 200), ...(tmdb ? {tmdb: Number(tmdb[1])} : {})} : null, target, said};
}
function hereOf(plays: Play[]): Here {
  const shows = new Map<string, Followed & {seen: number}>(), films: Item[] = [], had = new Set<string>();
  for (const play of plays) {
    const {title, target, said} = titleOf(play);
    if (!title) continue;
    if (title.type === 'movie') {if (play.done && !had.has(title.id)) {had.add(title.id); films.push({...title, at: play.updated});} continue;}
    const entry = shows.get(title.id) ?? {...title, at: play.updated, done: -1, doneAt: 0, told: false, seen: 0}, season = Number(target?.episode?.season ?? said?.[1] ?? 0), episode = Number(target?.episode?.number ?? said?.[2] ?? 0);
    if (play.done && !entry.seen) entry.seen = play.updated;
    // The furthest episode finished, so a rewatch of an early one never takes Up Next back there; `doneAt` stays the latest finish, for order.
    if (play.done && season > 0) {entry.doneAt ||= play.updated; if (nth(season, episode) > entry.done) {entry.done = nth(season, episode); entry.told = play.scrobbled === 'watched' || play.scrobbled === 'held-watched';}}
    if (play.done && season > 0 && episode > 0) entry.eps = episodes(entry.eps, [nth(season, episode)]);
    shows.set(title.id, entry);
  }
  const all = [...shows.values()], watched = [...films, ...all.filter(show => show.seen).map(({seen, done, doneAt, told, ...show}) => ({...show, at: seen, ...(done >= 0 ? {ep: done, epAt: doneAt, told} : {})}))];
  return {watched: watched.sort((a, b) => b.at! - a.at!), shows: all.map(({seen: _, ...show}) => show), started: startedHere(plays), plays};
}
/* What they started here, alone (New for you leaves those out as it is read: ahead.ts). */
export const startedOf = async (env: Env, hub: string, person: string) => startedHere((await env.DB.prepare('SELECT item, ids, detail, position, parts FROM plays WHERE hub = ? AND person = ? AND unwatched = 0 ORDER BY updated DESC LIMIT 300').bind(hub, person).all<Parameters<typeof startedHere>[0][number]>()).results);

/* ---------- what they watched: one list, for every reader ---------- */
/* What a person watched, newest first, each title once: their Trakt history when their Trakt is connected to the hub, their
   MDBList's when they keep a key of their own (never the hub's key), and what they finished or ticked here. This is the only
   place the three are put together, and every reader asks here: Recently Watched lists it, For you and Recommended start
   from it (foryou.ts, recs.ts), Up Next and New for you follow its shows (ahead.ts). What a row that suggests something leaves out is
   one set of its own (seen.ts), as all of it counts there and not its order.
   - It is put together when asked for, from what is kept of each account (rows_cache: `history` and its further pages,
     `mdb_history`) and their plays (read then, so a finish or an un-mark here counts at once). No copy of the whole is kept:
     a copy would have to be made again at every play, tick, un-mark and account change, and a missed one would be a wrong row.
   - One rule for how fresh: an account's list is read again, as far as its first `want` titles, where what is kept of it is
     older than Recently Watched's time (five minutes; MDBList's that time for each page it took, readPage), READS pages of Trakt's at
     most, and MDB_READS of MDBList's; while it does not answer, the last it gave stays.
   - `known`: every account they have has answered at some time. An account never read (just connected, or what was kept of it
     cleared) that does not answer now leaves it false: what is here is then not all they watched, and a reader that leaves
     watched titles out must not take it for that (foryou.ts, served; recs.ts).
   - A title in more than one place is listed once, where its latest watch puts it, as Trakt names it, else MDBList, else here
     (Trakt names a title by its IMDb id and the others sometimes only by TMDB's, so both count). `by` says which have it.
   - `since`: Trakt's history is read a page at a time, MDBList's every page of it (a few a look: fromMdblist; the newest
     MDB_KEPT titles kept) and what was played here from one read, so while Trakt has more to give than was read
     (fewer than `want` titles and no end yet), nothing older than this is in its place for sure (Recently Watched stops there). */
export type Source = 'trakt' | 'mdblist' | 'here';
export interface Seen extends Item {at: number; by: Source[]}
// `unfinished`: their MDBList list is long, has never been read whole, and is being read (a few pages each time it is asked for).
// `short`: a page of an account's list that was needed could not be read just now (itemsOf), so what was kept of it stands in.
export interface Watching {items: Seen[]; known: boolean; unfinished: boolean; short: boolean; trakt: boolean; mdblist: boolean; here: Here; since: number}
const MDB_HISTORY: Served = {...SERVED['recently-watched'], kind: 'mdb_history'};
/* The kept pages of someone's history (`history`, `history.2`, …, and `mdb_history`; ?1 the hub, ?2 the person), by the table's key: each
   kind with the hub and person beside it and the numbered ones as a range, which SQLite looks up one by one. A LIKE, or the hub and
   person said once outside the kinds, reads every row kept for the person instead (learned:L-CO-02). */
export const HISTORY_OF = "(hub = ?1 AND person = ?2 AND kind = 'history') OR (hub = ?1 AND person = ?2 AND kind >= 'history.' AND kind < 'history/') OR (hub = ?1 AND person = ?2 AND kind = 'mdb_history')";
export async function watchedOf(env: Env, hub: string, person: string, want = PAGE, link?: {again?: boolean} | null, calls?: {left: number}, opened?: Opened): Promise<Watching> {
  const mine = link === undefined ? await linkOf(env, hub, person) : link, trakt = !!mine && !mine.again, key = (await getSecret<{key?: string}>(env, hub, person, 'mdblist'))?.key ?? '';
  const [kept, plays] = await env.DB.batch([env.DB.prepare(`SELECT kind, at, items FROM rows_cache WHERE ${HISTORY_OF}`).bind(hub, person), env.DB.prepare(HERE).bind(hub, person)]);
  const held = heldOf(kept.results as {kind: string; at: number; items: string}[]), here = hereOf(plays.results as Play[]), told: Told = {whole: false, reads: 0}, apart: Told = {whole: false, reads: 0};
  // Trakt wanting to be connected again cannot be read: what was kept of it still counts. Not connected: nothing of Trakt's.
  const first = trakt ? await itemsOf(env, hub, person, SERVED['recently-watched'], want, '', told, held, opened) : [];
  const further = mine ? [...held].filter(([kind]) => kind === 'history' || kind.startsWith('history.')).sort((a, b) => Number(a[0].slice(8) || 1) - Number(b[0].slice(8) || 1)).flatMap(([, page]) => page.items) : [];
  const theirs = key ? await itemsOf(env, hub, person, MDB_HISTORY, want, key, apart, held, opened) : [];
  // The calls that took past the one a short list takes are charged to the run that asked, where it says what it may make.
  const lists = held.get('mdb_history');
  if (calls) calls.left -= Math.max(0, (lists?.read ?? 0) - 1);
  const since = trakt && first.length && first.length < want && !told.whole ? first[first.length - 1].at ?? 0 : 0;
  return {items: stream([['trakt', once([...first, ...further])], ['mdblist', theirs], ['here', here.watched]]), known: (!trakt || held.has('history')) && (!key || (!!lists && !lists.part)), unfinished: !!lists?.part, short: !!(told.short || apart.short), trakt, mdblist: !!key, here, since};
}
/* The lists as one, newest first (a list's own order where two share a moment, Trakt's first). */
function stream(lists: [Source, Item[]][]): Seen[] {
  const all = lists.flatMap(([by, items], rank) => items.map(item => ({item, by, rank, at: item.at ?? 0}))).sort((a, b) => b.at - a.at), out: (Seen & {rank: number})[] = [], where = new Map<string, number>();
  for (const {item, by, rank, at} of all) {
    const keys = keysOf(item), n = keys.map(key => where.get(key)).find(found => found !== undefined);
    if (n === undefined) {for (const key of keys) where.set(key, out.length); out.push({...item, at, by: [by], rank}); continue;}
    // The furthest episode any list has finished (with whether Trakt was told of it), and when one was last finished.
    const had = out[n], further = item.ep !== undefined && (had.ep === undefined || item.ep > had.ep), epAt = Math.max(had.ep !== undefined ? had.epAt ?? had.at : 0, item.ep !== undefined ? item.epAt ?? at : 0);
    const episode = further ? {ep: item.ep, epAt, told: item.told} : had.ep !== undefined ? {ep: had.ep, epAt, told: had.told} : {};
    // Its finished episodes, from every list that has it: one in two lists counts once.
    const eps = had.eps || item.eps ? {eps: episodes(had.eps, item.eps)} : {};
    out[n] = {...(rank < had.rank ? item : had), at: had.at, by: had.by.includes(by) ? had.by : [...had.by, by], rank: Math.min(rank, had.rank), ...episode, ...eps};
    for (const key of keys) where.set(key, n);
  }
  return out.map(({rank: _, ...item}) => item);
}

/* ---------- what they downloaded, or played with no report: interest, never watched ---------- */
/* A title's file fetched (front.ts, fetched) with no play heard around it, in SQL over `fetches f`: Activity (api.ts) and every
   reader of interest go by these. No play heard: no sitting of theirs with that title, however short, from ten minutes before
   the fetch to ten after. One just made waits until `fresh` (two minutes ago: a play's first report can come after its file was
   asked for, learned:L-DL-08).
   - A download (DOWNLOADED, learned:D-DL-4): asked for at the download address itself, played or not; or, no play heard, asked for
     plainly (`bare`, migration 0130: no Range and no Icy-MetaData, with no read that had a Range within a minute of it), and not the
     same device's player opened (it asked for the title's intro and credits times, front.ts, opened) within a minute of that plain
     read, which was a play closed before it began. By how the file was asked for, from any app, never by the app's name: a download
     wants the file from its start to its end and asks plainly (Strand's, learned:L-DL-01); a player needs to seek, so it asks with a
     Range (`bytes=0-` from a browser, Nuvio Web's, learned:L-DL-10; peeks and mid-file reads, Strand's player, Odin and Nuvio,
     learned:L-DL-02, L-DL-07), or opens plainly and reads with a Range within seconds (Nuvio on Android TV, learned:L-DL-11).
     How many reads it took says nothing (learned:D-DL-1): a Strand play reads mid-file every few minutes (learned:L-DL-04), and one
     it did not report looks like nothing else (learned:L-DL-05). Which version was asked for (PlaybackInfo) decides nothing: a
     downloader asks that too (learned:D-DL-A). A fetch from before reads were counted (`reads` 0) keeps the rule it was made under,
     and so does one from before `bare` (keepBare, below).
   - A play the app did not report (`played`, learned:D-DL-2): no play heard, not a download, read SILENT_READS times or more
     over SILENT_SPAN seconds or more. A player opened around it is no matter here: one that opened a title and read it for that
     long played it. Interest as a download is, never watched.
   - A play that went on unreported (PLAYED_ON, learned:D-DL-2 as widened 11 Dec): an app reported the title, then went on reading its
     file SILENT_READS times or more over SILENT_SPAN seconds or more after that last report, with no report since (front.ts, fetched:
     `after_at`, `after_reads`). The report around it does not hide it, as it hides the rest. A play, interest only, as above: never
     a finish, never sent anywhere. (Strand on a Mac, 11 Dec: a stop and a tick 7 s in, then 9 reads over 45 minutes to 97% of the file.)
   Anything else with no play heard was a player getting a title ready (learned:L-DL-03) or opening one, and is not listed. */
export const SILENT_READS = 3, SILENT_SPAN = 300;
export const PLAYED_ON = `(f.after_reads >= ${SILENT_READS} AND f.last - f.after_at >= ${SILENT_SPAN})`;
// (`bare` NULL, from before it, reads as none: NOT of a NULL is NULL, which would make PLAYED none of a play's fetch.)
export const DOWNLOADED = '(f.reads = 0 OR ifnull(f.bare, 0) > 0)';
export const SILENT = `(f.reads >= ${SILENT_READS} AND f.last - f.at >= ${SILENT_SPAN})`;
// (The title as the index sittings_title has it, CAST and all, so the check reads that title's sittings alone: migration 0081,
// learned:L-CO-02.)
export const UNHEARD = "NOT EXISTS (SELECT 1 FROM sittings s WHERE s.hub = f.hub AND s.person = f.person AND CAST(replace(lower(s.item), '-', '') AS TEXT) = f.item AND s.undone = 0 AND s.started <= f.last + 600 AND s.updated >= f.at - 600)";
/* The same device's player opened (front.ts, opened) within a minute of the fetch: of its plain read, when it has one (a player opened
   minutes before is no matter to a download made since: say, a version tried in the player and then downloaded), else of its reads. */
const OPENED = 'EXISTS (SELECT 1 FROM fetches o WHERE o.hub = f.hub AND o.person = f.person AND o.device = f.device AND o.opened BETWEEN CASE WHEN f.bare > 0 THEN f.bare ELSE f.at END - 60 AND CASE WHEN f.bare > 0 THEN f.bare ELSE f.last END + 60)';
/* A fetch that is interest: a download, or a play the app did not report. PLAYED, as a column: which of those was the play. */
// (The columns first, then each look-up, the dearer last: a fetch that is neither long enough for a play nor a download, as most of a
// player's are, asks nothing more of the database; nor is a play's player looked for. learned:L-CO-02.)
export const interestRule = (fresh: string) => `(f.asked = 1 OR (f.at < ${fresh} AND (((${SILENT} OR (${DOWNLOADED} AND NOT ${OPENED})) AND ${UNHEARD}) OR ${PLAYED_ON})))`;
export const PLAYED = `(f.asked = 0 AND (NOT ${DOWNLOADED} OR ${PLAYED_ON} OR ${OPENED}))`;
/* Each fetch from before `bare` (migration 0130, 31 Dec 2026) given it, once (BARE_KEPT in `runs`, from the hourly look in forget.ts),
   from what the rule it was made under said, so each stays what it was: until then a read from the start that was no peek (`whole`)
   with no play heard was a download only from Strand (learned:D-DL-3), measured to download so (learned:L-DL-01), so such a read of
   Strand's is taken for its plain read, at the fetch's start, and every other fetch had none. The app's name is read here and nowhere
   else, of rows that are all made; every fetch since is told by how it was asked for (DOWNLOADED). Until this has run (an hour at
   most) such a fetch is no download. By the hub, as its fetches are kept; in one batch with its marker, so it never runs again: run
   again, it would find none. Migrations only add, so this is done here and not in one. */
export const BARE_KEPT = 'once:fetches-bare';
export async function keepBare(env: Env, at = now()) {
  const strand = "lower(substr(device, 1, 6)) = 'strand' AND substr(device, 7, 1) NOT GLOB '[a-z]'";
  const [kept] = await env.DB.batch([env.DB.prepare(`UPDATE fetches SET bare = CASE WHEN whole = 1 AND reads > 0 AND at > 0 AND ${strand} THEN at ELSE 0 END WHERE hub IN (SELECT id FROM hubs) AND bare IS NULL`),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(BARE_KEPT, at)]);
  console.log(JSON.stringify({bare: {kept: kept.meta.changes}}));
  return kept.meta.changes;
}
/* How far back a download counts as interest (fetches go after half a year too: front.ts). */
export const INTEREST = 180 * 86400;
/* A fetch that is interest; `played` 1 for a play the app did not report, else a download. */
export interface Download {item: string; title: string; detail: string; at: number; place: string; played?: number}
/* Someone's downloads and unreported plays of the last INTEREST seconds, newest first: one statement, to go in the batch a reader
   makes anyway. */
export const downloadsOf = (env: Env, hub: string, person: string, time = now()) => env.DB.prepare(`SELECT f.item, f.title, f.detail, f.at, f.place, ${PLAYED} AS played FROM fetches f WHERE f.hub = ?1 AND f.person = ?2 AND f.at > ?3 AND f.title IS NOT NULL
  AND ${interestRule('?4')} ORDER BY f.at DESC LIMIT 200`).bind(hub, person, time - INTEREST, time - 120);
/* A title they showed interest in: one they watched, or one they downloaded or played with no report and have not watched (`how`:
   'downloaded', 'played'), or for For you alone one on their watchlist ('saved'). `ep`, for a show downloaded or played so, is the
   latest episode of those (nth). `fetched`: one they watched and also downloaded or played so, and which (a show watched too
   little to seed "because" still seeds as that: foryou.ts, seeding). `share`: one they played part of here and nothing more
   (partlyOf), how far; `partly`: a show watched too little to seed with an episode played part of since, how far that went. */
export interface Interest extends Item {at: number; how?: 'downloaded' | 'played' | 'saved'; fetched?: 'downloaded' | 'played'; share?: number; partly?: number}
/* What they watched (watchedOf) and what they downloaded, as one list, newest first, each title once: a title both watched and
   downloaded counts as watched. A download's id on their own server carries its IMDb or TMDB id (here.ts, unpacked); an episode
   stands for its show. Downloads and unreported plays only ever add interest: nothing here is watched, so none of it reaches
   Recently Watched, the hiding of watched titles, Up Next, Pick back up, or Trakt or MDBList. */
export function interestOf(watched: Item[], downloads: Download[], partly: (Item & {at: number; share: number})[] = []): Interest[] {
  const out: Interest[] = watched.map(item => ({...item, at: item.at ?? 0})), where = new Map<string, number>();
  out.forEach((item, n) => {for (const key of keysOf(item)) where.set(key, n);});
  for (const down of downloads) {
    const known = unpacked(down.item), tmdb = /^tmdb:(\d+)$/.exec(known?.id ?? ''), said = /Season (\d+) · Episode (\d+)/.exec(down.detail ?? '');
    if (!known) continue;
    const item: Interest = {...known, name: String(down.title ?? '').slice(0, 200), at: down.at, how: down.played ? 'played' : 'downloaded', ...(tmdb ? {tmdb: Number(tmdb[1])} : {}), ...(said ? {ep: nth(Number(said[1]), Number(said[2]))} : {})};
    const n = keysOf(item).map(key => where.get(key)).find(found => found !== undefined);
    // Fetched again, or another episode of a show fetched: once, as its newest fetch was, with the latest episode.
    if (n !== undefined) {const had = out[n]; if (had.how && item.ep !== undefined && item.ep > (had.ep ?? -1)) out[n] = {...had, ep: item.ep}; else if (!had.how && !had.fetched) out[n] = {...had, fetched: down.played ? 'played' : 'downloaded'}; continue;}
    for (const key of keysOf(item)) where.set(key, out.length);
    out.push(item);
  }
  // Played part of here (For you alone: partlyOf): a title not there already, by how far; a show watched too little to seed keeps how
  // far its latest episode went. Watched or downloaded, it stays as that.
  for (const part of partly) {
    const n = keysOf(part).map(key => where.get(key)).find(found => found !== undefined);
    if (n !== undefined) {const had = out[n]; if (had.type === 'series' && !had.how && !had.fetched && had.partly === undefined) out[n] = {...had, partly: part.share}; continue;}
    for (const key of keysOf(part)) where.set(key, out.length);
    out.push(part);
  }
  return out.sort((a, b) => b.at - a.at);
}
/* What they played part of here and have not finished: a film or an episode played to PARTLY of its length or more (data.ts), newest
   first, each title once (a show by its latest such episode), with how far (`share`). For picks alone (foryou.ts, gathered;
   learned:D-PK-5): it seeds them as watched, by how far, and is watched nowhere else (not in Recently Watched, what they have seen,
   Up Next, Pick back up or a tracker). A film they finished here is not in it; a show is whatever they finished of it (interestOf). */
export function partlyOf(plays: Play[]): (Item & {at: number; share: number})[] {
  const out = new Map<string, Item & {at: number; share: number}>(), done = new Set<string>();
  for (const play of plays) {
    const {title} = titleOf(play);
    if (!title) continue;
    if (play.done) {if (title.type === 'movie') done.add(title.id); continue;}
    if (play.share >= PARTLY && !out.has(title.id)) out.set(title.id, {...title, at: play.updated, share: Math.round(play.share * 100) / 100});
  }
  return [...out.values()].filter(item => !done.has(item.id));
}

/* Shows with an episode still to watch, as Trakt has them (Up Next), when their Trakt is connected to the hub: Trakt's alone,
   never what the hub adds or works out itself (For you's Pick back up asks TMDB about those shows itself). */
export const upNextOf = async (env: Env, hub: string, person: string) => await linkOf(env, hub, person) ? itemsOf(env, hub, person, SERVED['up-next'], 50) : [];
/* Their Up Next read again now, after Trakt took an episode as finished (worker/graph.ts, `played` on their pages; learned:D-GR-1):
   one call, read after every call of the try that sent the finish (trakt.ts, nextReads), never sharing a read begun before it
   (trakt.ts, read: `fresh`), so the first open after the finish has it, where it used to answer what was kept and read Trakt
   behind (and AIOMetadata then kept that old answer for the row's time). Only a page kept already: someone whose Up Next was never
   asked for has nothing read for a row they may not have. Kept as read AGAIN seconds before it is past its age, so the next ask
   after that reads it behind once more: should Trakt's Up Next lag its own answer to the finish (not known: learned:D-GR-1), that
   is put right within a minute, not five. Trakt not answering, waiting, or wanting connecting again: the page and its time stay
   exactly as they were. */
const AGAIN = 60;
export async function nextAgain(env: Env, hub: string, person: string) {
  const row = SERVED['up-next'], kind = row.cache ?? row.kind;
  if (!await env.DB.prepare('SELECT 1 FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, kind).first()) return;
  const got = await read<Answer>(env, hub, person, ASK.next, {pages: 0, fresh: true});
  if (!Array.isArray(got)) return;
  await env.DB.prepare('UPDATE rows_cache SET at = ?, items = ? WHERE hub = ? AND person = ? AND kind = ?').bind(now() - readAge(row) + AGAIN, JSON.stringify(ITEMS.next(got)), hub, person, kind).run();
}
/* A page of theirs a change made here moved, due to be read again on the next ask (worker/graph.ts, `played` on their pages): their
   hidden shows, after a show dropped or un-dropped (front.ts, listmoves.ts) or one Trakt says changed (sync.ts); their history, after
   plays taken off it (front.ts, trakt.ts, undo), never one kept empty. Marked due, never deleted: what is kept of their history is
   what For you leaves watched titles out by (foryou.ts, served), and a reader that finds none kept must not take it for nothing watched. */
export const pageDue = (env: Env, hub: string, person: string, page: 'hidden' | 'history') => page === 'hidden'
  ? env.DB.prepare("UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND kind = 'hidden'").bind(hub, person)
  : env.DB.prepare("UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND (kind = 'history' OR kind LIKE 'history.%') AND items != '[]'").bind(hub, person);
/* What is on their watchlist, read again where what was kept is older than its time (recs.ts leaves these out). Their watchlist
   alone: the see-now list leads the row (fill) and is no part of it. */
export async function listedOf(env: Env, hub: string, person: string): Promise<Item[]> {
  const {mine, theirs} = await watchlists(env, hub, person, await linkOf(env, hub, person), 100);
  return both(mine, theirs);
}
/* The titles only their MDBList watchlist has (all of it, without Trakt): what New for you adds to Trakt's own (ahead.ts). */
export async function listedApart(env: Env, hub: string, person: string): Promise<Item[]> {
  const {mine, theirs} = await watchlists(env, hub, person, await linkOf(env, hub, person), 100), held = new Set(mine.flatMap(keysOf));
  return theirs.filter(item => !keysOf(item).some(key => held.has(key)));
}

/* Their whole Trakt watchlist, newest added first, for Favorites (hearts.ts): the same kept pages the Watchlist row reads, through
   the same reader. A page is read again here only once it is half an hour old (the row itself reads one again after ten minutes,
   and a heart in an app clears them all), so the cron step asks Trakt for a page at most every half hour per person, and a long
   list (four pages a run at most) is whole again within a few runs rather than never. While Trakt does not answer, the last it
   gave stays. `whole` only when every page is kept up to the list's end and no read of it failed just now: anything less is
   never taken as a title having left. `reads`: the pages asked for just now. */
const HEARTS_TTL = 1800;
export async function traktWatchlist(env: Env, hub: string, person: string): Promise<{items: Item[]; whole: boolean; reads: number}> {
  const told = {whole: false, reads: 0}, items = await itemsOf(env, hub, person, {...SERVED.watchlist, ttl: HEARTS_TTL}, Infinity, '', told);
  return {items, whole: told.whole && items.length > 0, reads: told.reads};
}
/* The kept Watchlist goes, so it is read again the next time it is asked for (a heart in an app just changed it). */
export const forgetWatchlist = (env: Env, hub: string, person: string) => env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND (kind = 'watchlist' OR kind LIKE 'watchlist.%')").bind(hub, person);

/* ---------- the see-now list (learned:D-RW-3) ---------- */
/* One of their own Trakt lists, chosen on their own page (seenow.ts), whose titles lead their Watchlist row (fill, below), kept by
   hub and person as `seenow`: {list: its Trakt id, name, count: its titles as Trakt counted them when chosen}. It goes with their
   Trakt (trakt.ts, forgetTrakt: it is none of the kinds kept), and when Trakt says the list is not there (fetchPage). Its titles
   are read as that list as a row of theirs is (listServed): the same kept pages (`list_mine_<id>`), the same fifteen minutes, a
   page read again behind while the kept one answers, a further page only once the row reaches it. So it costs what that list on
   their Home as a row of its own would: one call to Trakt a quarter of an hour at most, and only while their Watchlist is opened. */
export const SEE_NOW = 'seenow';
/* A list of theirs Trakt answered 404 for, noted by hub, person and list (`gone:<list>`) for the cron to act on (shelf.ts, followed). */
export const GONE = 'gone:';
export interface SeeNow {list: number; name: string; count: number}
export function seeNowIn(text: string | null | undefined): SeeNow | null {
  try {const got = JSON.parse(text ?? '') as SeeNow | null; return got && Number.isInteger(got.list) && got.list > 0 ? got : null;} catch {return null;}
}
/* The list as the row reads it, and the kinds its kept pages go by. */
export const seeNowRow = (list: number) => listServed('mine', String(list));

/* ---------- one Watchlist from two ---------- */
/* Trakt's and MDBList's as one list, newest added first, a title on both once. Trakt is the one that knows when a title was
   added: MDBList stamps a title with the moment it arrived there, so a watchlist copied over in one go has hundreds of titles
   sharing one moment, later than anything on Trakt. So:
   - a title on both is Trakt's entry, at Trakt's date (MDBList's copy is dropped before anything is ordered);
   - Trakt's titles keep Trakt's own order;
   - a title only MDBList has is placed among them by its own date (MDBList's watchlist_at), unless more than BULK of MDBList's
     titles share that very date (a bulk import, which says nothing of when each was added): those go after everything dated, in
     MDBList's own order.
   Where some title has no date at all, each list keeps its own order and they take turns, which keeps the newest of both near
   the top. */
const BULK = 5;
function merged(mine: Item[], theirs: Item[]): Item[] {
  // Trakt names a title by its IMDb id and MDBList sometimes only by TMDB's, so both count.
  const held = new Set(mine.flatMap(keysOf)), only = theirs.filter(item => !keysOf(item).some(key => held.has(key)));
  if (![...mine, ...only].every(item => item.at)) return Array.from({length: Math.max(mine.length, only.length)}, (_, n) => [mine[n], only[n]]).flat().filter(Boolean);
  const sharing = new Map<number, number>();
  for (const item of theirs) if (item.at) sharing.set(item.at, (sharing.get(item.at) ?? 0) + 1);
  const bulk = (item: Item) => (sharing.get(item.at!) ?? 0) > BULK, dated = only.filter(item => !bulk(item)).sort((a, b) => b.at! - a.at!), out: Item[] = [];
  // Each dated title of MDBList's goes in just ahead of the first of Trakt's that was added before it.
  let next = 0;
  for (const item of mine) {while (next < dated.length && dated[next].at! > item.at!) out.push(dated[next++]); out.push(item);}
  return [...out, ...dated.slice(next), ...only.filter(bulk)];
}
export const keysOf = (item: Item) => [item.id, ...(item.tmdb ? [`${item.type}:${item.tmdb}`] : [])];

/* ---------- New for you ---------- */
/* New episodes of the shows they watch and movies on their watchlist that can be watched at home now, newest first: Trakt's own
   calendars of each for this person (my/shows, which leaves out shows they hid from it, and my/dvd). Trakt gives a calendar about
   a month at a time, so what it gave is kept and added to (by hub and person): a title stays, however long ago it came out,
   until they start it or NEW_MOST newer ones push it out. The first time, and after a long gap, as many months back as BACK
   are read (counted from the last time every calendar asked for answered: `full`). A show is listed once, by its newest
   episode out.
   A title leaves once they started it: STARTED seconds or more of it played here (that episode or a later one, for a show), or
   Trakt has it watched (their plays since the earliest day read, the latest hundred, and up to PLAYS hundreds when more than one
   calendar is read). What left is remembered (`gone`) for as long as a
   calendar could bring it back. Shows they dropped or hid from their progress on Trakt never come (read once a day). */
const NEW = 'new', HIDDEN = 'hidden', NEW_MOST = 50, WINDOW = 33, BACK = 3, PLAYS = 3, DAY = 86400, HIDDEN_PAGES = 4;
/* Started: this many seconds played here (the parts played), or ticked. Also a sitting's, for the see-now list (front.ts, note). */
export const STARTED = 120;
export interface Fresh extends Item {at: number; season?: number; episode?: number}
interface Kept {list: Fresh[]; gone: Record<string, number>; full?: number}
interface Aired {first_aired?: string; released?: string; episode?: {season?: number; number?: number}; show?: Media; movie?: Media}
type Raw = {type?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number}}[];
// An episode as one number, so "that one or a later one" is a comparison.
export const nth = (season = 0, episode = 0) => season * 10000 + episode;
export const goneKey = (item: Fresh) => item.type === 'movie' ? item.id : `${item.id}@${nth(item.season, item.episode)}`;
/* What they started: movies, and for each show the latest episode. */
export interface Started {movies: Set<string>; shows: Map<string, number>}
export const startedIn = (found: Started, item: Fresh) => item.type === 'movie' ? keysOf(item).some(key => found.movies.has(key)) : keysOf(item).some(key => (found.shows.get(key) ?? -1) >= nth(item.season, item.episode));
function note(found: Started, type: Item['type'], ids: {imdb?: string | null; tmdb?: number | null} | undefined, season?: number, episode?: number) {
  const keys = [...(/^tt\d+$/.test(ids?.imdb ?? '') ? [ids!.imdb!] : []), ...(Number(ids?.tmdb) > 0 ? [`tmdb:${ids!.tmdb}`, `${type}:${ids!.tmdb}`] : [])];
  for (const key of keys) if (type === 'movie') found.movies.add(key); else found.shows.set(key, Math.max(found.shows.get(key) ?? -1, nth(season, episode)));
}
/* From what they played here: only a title with STARTED seconds or more played (the parts played, front.ts; a spot it was picked
   up from with no parts noted counts as started before), or ticked as watched. */
export function startedHere(plays: {item: string; ids: string | null; detail: string; position: number; parts: string | null}[]): Started {
  const found: Started = {movies: new Set(), shows: new Map()};
  for (const play of plays) {
    const parts = (play.parts ?? '').split(' ').filter(Boolean), spans = parts.map(part => part.split('-').map(Number)).filter(([a, b]) => b > a);
    if (!parts.includes('marked') && (spans.length ? spans.reduce((sum, [a, b]) => sum + b - a, 0) : play.position) < STARTED) continue;
    let target: {movie?: Media; show?: Media; episode?: {season?: number; number?: number}} | null = null;
    try {target = play.ids ? JSON.parse(play.ids) : null;} catch {target = null;}
    const said = /Season (\d+) · Episode (\d+)/.exec(play.detail), known = unpacked(play.item), tmdb = /^tmdb:(\d+)$/.exec(known?.id ?? '');
    if (target?.movie) note(found, 'movie', target.movie.ids);
    else if (target?.show) note(found, 'series', target.show.ids, target.episode?.season ?? Number(said?.[1] ?? 0), target.episode?.number ?? Number(said?.[2] ?? 0));
    else if (known) note(found, known.type, tmdb ? {tmdb: Number(tmdb[1])} : {imdb: known.id}, Number(said?.[1] ?? 0), Number(said?.[2] ?? 0));
  }
  return found;
}
/* With Trakt connected: Trakt's own calendars, then what the hub found for the titles Trakt does not know of (ahead.ts, kept
   by hub and person and read with the rest), each title once, newest first. With nothing found it is Trakt's list as it is.
   `told.short`: not every calendar asked for answered just now, or what is kept was never made from all of them (`full`). */
async function freshOf(env: Env, hub: string, person: string, row: Served, told?: {short?: boolean}, opened?: Opened): Promise<Fresh[]> {
  const [had, hid, plays, more] = await env.DB.batch([env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, NEW),
    env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, HIDDEN),
    env.DB.prepare('SELECT item, ids, detail, position, parts FROM plays WHERE hub = ? AND person = ? AND unwatched = 0 ORDER BY updated DESC LIMIT 300').bind(hub, person),
    env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, AHEAD)]);
  const before = had.results[0] as {at: number; items: string} | undefined, time = now(), here = startedHere(plays.results as Parameters<typeof startedHere>[0]);
  const extra = freshExtra((more.results[0] as {items: string} | undefined)?.items).filter(item => !startedIn(here, item));
  const added = (list: Fresh[]): Fresh[] => {
    if (!extra.length) return list;
    const held = new Set(list.flatMap(keysOf));
    return [...list, ...extra.filter(item => !keysOf(item).some(key => held.has(key)))].sort((a, b) => b.at - a.at);
  };
  let kept: Kept = {list: [], gone: {}};
  try {kept = before ? JSON.parse(before.items) as Kept : kept;} catch { /* kept as nothing */ }
  if (before && time - before.at < readAge(row)) {if (told && !kept.full) told.short = true; return added(kept.list.filter(item => !startedIn(here, item)));}
  // Read again: as many calendars back as the time since the last look needs, then her latest plays and what she hid.
  const renew = async (): Promise<Fresh[]> => {
    const months = Math.min(BACK, kept.full ? Math.max(1, Math.ceil((time - kept.full) / (WINDOW * DAY))) : BACK), found = new Map(kept.list.map(item => [item.id, item]));
    let answered = 0;
    for (let n = 0; n < months; n++) {
      const from = new Date((time - ((n + 1) * WINDOW - 1) * DAY) * 1000).toISOString().slice(0, 10);
      const shows = await read<Aired[]>(env, hub, person, `/calendars/my/shows/${from}/${WINDOW}`), movies = Array.isArray(shows) ? await read<Aired[]>(env, hub, person, `/calendars/my/dvd/${from}/${WINDOW}`) : null;
      // Trakt not answering: what was kept stays, and it is asked again in a minute rather than on every look.
      if (!Array.isArray(shows)) break;
      answered++;
      const out = [...shows.map(entry => ({entry, item: itemOf(entry.show, 'series', entry.first_aired)})), ...(Array.isArray(movies) ? movies : []).map(entry => ({entry, item: itemOf(entry.movie, 'movie', entry.released)}))];
      for (const {entry, item} of out) {
        // Only what is out already; a special is not a new episode.
        if (!item?.at || item.at > time || (item.type === 'series' && !(Number(entry.episode?.season) > 0))) continue;
        const fresh: Fresh = {...item, at: item.at, ...(item.type === 'series' ? {season: Number(entry.episode!.season), episode: Number(entry.episode!.number) || 0} : {})};
        if (!found.has(item.id) || found.get(item.id)!.at < fresh.at) found.set(item.id, fresh);
      }
    }
    if (!answered) {
      if (told) told.short = true;
      await store(env, hub, person, NEW, time - readAge(row) + RETRY, kept).run();
      return added(kept.list.filter(item => !startedIn(here, item)));
    }
    // What Trakt has them as having watched lately, and the shows they dropped or hid there.
    const there: Started = {movies: new Set(), shows: new Map()}, since = new Date((time - months * WINDOW * DAY) * 1000).toISOString();
    const watched = await readPages<Raw[number]>(env, hub, person, `/sync/history?start_at=${encodeURIComponent(since)}`, {limit: 100, pages: months > 1 ? PLAYS : 1});
    for (const entry of watched?.items ?? []) if (entry.type === 'movie') note(there, 'movie', entry.movie?.ids); else note(there, 'series', entry.show?.ids, entry.episode?.season, entry.episode?.number);
    const hidden = new Set((await hiddenOf(env, hub, person, hid.results[0] as {at: number; items: string} | undefined, time)).keys);
    const gone = Object.fromEntries(Object.entries(kept.gone ?? {}).filter(([, at]) => at > time - (BACK * WINDOW + 7) * DAY));
    const list = [...found.values()].filter(item => {
      if (keysOf(item).some(key => hidden.has(key)) || gone[goneKey(item)]) return false;
      if (startedIn(there, item) || startedIn(here, item)) {gone[goneKey(item)] = item.at; return false;}
      return true;
    }).sort((a, b) => b.at - a.at).slice(0, NEW_MOST);
    // Every calendar asked for answered: the next look needs only what came out since. Else the same ones are asked for again.
    if (told && answered < months) told.short = true;
    await store(env, hub, person, NEW, time, {list, gone, full: answered === months ? time : kept.full}).run();
    return added(list);
  };
  // A row opened: what was kept stands in once every calendar asked for has answered at some time (`full`), and is read again behind.
  if (opened && kept.full) {
    opened.behind(`${hub}/${person}/${NEW}`, renew);
    if (told) told.short = true;
    return added(kept.list.filter(item => !startedIn(here, item)));
  }
  return renew();
}
const store = (env: Env, hub: string, person: string, kind: string, at: number, value: unknown) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
  .bind(hub, person, kind, at, JSON.stringify(value));
/* The shows they dropped, or hid from their progress, on Trakt (its two lists of them), by every id a title goes by here. Kept a
   day by hub and person; while Trakt does not answer for all of it, what it gave or what was kept, asked again in an hour. `known`: Trakt has answered at
   some time, so an empty list means none are hidden rather than nobody was asked (kept as null until it has).
   A show they dropped seeds no picks, unless they had finished it (foryou.ts, stopsSeeding; learned:D-PK-13). A show newly dropped or
   hidden has their day laid out again from the day's pool on the next run of the cron (foryou.ts, relayout), so a row it seeds
   leaves their Home at once. */
async function hiddenOf(env: Env, hub: string, person: string, had: {at: number; items: string} | undefined, time: number, calls?: {left: number}): Promise<{keys: string[]; known: boolean}> {
  let before: string[] | null = null;
  try {before = had ? JSON.parse(had.items) as string[] | null : null;} catch {before = null;}
  if (had && time - had.at < DAY) return {keys: before ?? [], known: !!before};
  const hidden = (list: string) => readPages<{show?: Media}>(env, hub, person, `/users/hidden/${list}?type=show`, {limit: 250, pages: HIDDEN_PAGES}), lists = [await hidden('progress_watched'), await hidden('dropped')];
  if (calls) calls.left -= Math.max(0, lists.reduce((sum, list) => sum + (list?.read ?? 1), 0) - 2);
  const got = lists.some(Boolean), out = got ? [...new Set(lists.flatMap(list => list?.items ?? []).flatMap(entry => {const item = itemOf(entry.show, 'series'); return item ? keysOf(item) : [];}))] : before;
  const added = !!before && (out ?? []).some(key => !before!.includes(key)), stamp = lists.every(list => list && !list.failed) ? time : time - DAY + 3600;
  await env.DB.batch([store(env, hub, person, HIDDEN, stamp, out), ...(added ? [relayout(env, hub, person, time)] : [])]);
  return {keys: out ?? [], known: !!out};
}
/* The same as it is kept, with nothing asked of Trakt: a statement, and what it gives (recs.ts, as a row is read). */
export const hiddenKept = (env: Env, hub: string, person: string) => env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, HIDDEN);
export const hiddenIn = (text: string | null | undefined): Set<string> => {try {return new Set((JSON.parse(text ?? '') as string[] | null) ?? []);} catch {return new Set();}};
export async function hiddenShows(env: Env, hub: string, person: string, calls?: {left: number}): Promise<Set<string> | null> {
  const had = await env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, HIDDEN).first<{at: number; items: string}>();
  const got = await hiddenOf(env, hub, person, had ?? undefined, now(), calls);
  return got.known ? new Set(got.keys) : null;
}

/* ---------- a row opened: from what is kept ---------- */
/* A row AIOMetadata asks for (rows, below) is answered from the pages kept of Trakt's and MDBList's lists, however old, so opening
   it never waits on either (docs/dev/graph.md, step 2): Watchlist, Recently Watched, Up Next, New for you, a Trakt list, Recommended's
   Trakt side, and For you's look at what they watched. A page past its time is read again behind, after the answer (`behind`: the
   request's waitUntil), with the same reads and writes the request made before it, at most one at a time for a hub, person and list
   in a running copy; the next ask has it. A page never read (just connected; a further page, read for the first time) is still read
   while asked: nothing kept can stand in. The kept.ts recheck and the cron's readers (recs.ts, ahead.ts, hearts.ts) read as before.
   (One read behind holds the next off RENEWING at most, should the request it runs in be cut off: learned:L-CF-03.) */
export interface Opened {behind: (key: string, work: () => Promise<unknown>) => void}
const renewing = new Map<string, number>(), RENEWING = 60_000;
const openedBy = (later: (work: Promise<unknown>) => void): Opened => ({behind: (key, work) => {
  if ((renewing.get(key) ?? 0) > Date.now()) return;
  if (renewing.size > 2000) renewing.clear();
  renewing.set(key, Date.now() + RENEWING); later(logged('rows behind', work()).finally(() => renewing.delete(key)));
}});

/* ---------- the addon ---------- */
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}});
/* The rows whose first page turns four times a day (turn.ts): Recommended Movies and Shows, and For you's "Because you watched,
   downloaded or saved" rows. Every For you row is of kind history, so those go by their id. A row shown shuffled does not turn:
   its order is the day's already. */
const turns = (row: Served, mine: boolean) => row.kind === 'movies' || row.kind === 'shows' || (mine && row.id.startsWith('foryou_because_'));
/* /api/rows/<token>/manifest.json and /api/rows/<token>[/shuffled]/catalog/<type>/<id>[/skip=N].json. Whose rows they are comes only from the token.
   `ago`: the request's x-test-ago, read only in the local test run (turn.ts, turnTime). */
/* `heard`: told the hub the rows are for, so the request is counted as that hub's (requests.ts). `later`: the request's waitUntil,
   for what is read again behind (Opened). */
export async function rows(env: Env, path: string[], ago: string | null = null, heard?: (hub: string) => void, later: (work: Promise<unknown>) => void = () => {}): Promise<Response> {
  const mixed = path[1] === SHUFFLED && path[2] === 'catalog', [token, what, type, id, extra] = mixed ? [path[0], ...path.slice(2)] : path;
  if (!token) return answer(404, {err: 'Not found'});
  const owner = await env.DB.prepare('SELECT k.hub, k.person, h.down FROM rows_keys k JOIN hubs h ON h.id = k.hub WHERE k.id = ?').bind(await sha(token)).first<{hub: string; person: string; down: number}>();
  if (!owner) return answer(404, {err: 'Not found'});
  // The hub's maintenance switch on (down.ts): asked again in a moment.
  if (isDown(owner.down)) return downAnswer(true);
  heard?.(owner.hub);
  if (what === 'manifest.json' && !type) return answer(200, {id: MANIFEST, version: '1.0.0', name: 'AIOHub rows', description: 'Your watchlist, what you watched lately, recommendations, what’s next and what’s new, from the hub.',
    resources: ['catalog'], types: ['movie', 'series'], idPrefixes: ['tt', 'tmdb'], catalogs: Object.values(SERVED).map(row => ({type: row.type, id: row.id, name: row.name, extra: [{name: 'skip'}]}))});
  return rowOf(env, owner, what, type, id, extra, ago, openedBy(later), mixed);
}
/* Their own rows, by catalog (`type/id`, as their setup asks the addon for it): the ones whose emptiness is noted (EMPTY, below),
   so the list of their libraries can leave an empty one out (kept.ts, shown). One rule for every row the hub fills from what it keeps
   for them (learned:D-RW-4): their Watchlist (and its MDBList side on its own), Recently Watched, Up Next, New for you (and the
   addresses from before), Recommended Movies and Shows (since 25 Dec 2026: before, an empty one stayed on their Home, as a member
   who has only watched shows found with Recommended Movies), and their own or liked Trakt lists. A daily row place is the same rule
   by its own way: one with nothing picked is not sent at all (native.ts, forYouOf), as what it holds changes daily. Never a list
   someone else shared, a Services folder, or any row of everybody's (everyone.ts, or AIOMetadata's own). A row that can't be filled
   for them yet (no account for the Watchlist, nothing watched or downloaded: src/data.ts, reaches) is in their setup the same way, and
   noted empty before their setup is saved with it (waitingNoted, below), so no app lists it empty first. */
const OWN_KINDS = new Set<Kind>(['watchlist', 'mdb_watchlist', 'history', 'next', 'fresh', 'movies', 'shows']);
export function ownCatalog(type: string, id: string) {
  const row = Object.values(SERVED).find(item => item.type === type && item.id === id);
  return row ? OWN_KINDS.has(row.kind) : type === 'all' && /^list_(mine|liked)_\d{1,12}$/.test(id);
}
/* A note, by hub and person (rows_cache, EMPTY), of their own rows whose first page last came back empty from a whole read:
   `type/id` to when it was so (seconds). Marked as such a page is answered, and let go as one with titles is: written only when
   that changes, or to say an empty one is still so once it is FRESH old (kept.ts looks at an older one again).
   Unknown is never empty (learned:D-RW-4): a read short just now, or a row not worked out whole, notes nothing, so a failure can only
   leave a row where it is. Nothing here touches their setup: the row stays in it, and the list of their libraries alone leaves it
   out, so a row that empties and fills again saves nothing, and their Home in the apps never waits on a setup saved for it. */
export const EMPTY = 'empty';
/* The rows of their Home a note holds (EMPTY), by the site's row ids, for their Home on the site to say why one is on none of their
   apps (worker/api.ts, state; src/home.tsx, EMPTY_SAID). The addresses from before name no row of today's. */
export function emptyRows(items: string | null | undefined): string[] {
  let notes: Record<string, unknown>;
  try {notes = JSON.parse(items ?? '{}') as Record<string, unknown>;} catch {return [];}
  return Object.keys(notes ?? {}).flatMap(at => {
    const [type, id] = at.split('/'), list = /^list_(mine|liked)_(\d{1,12})$/.exec(id ?? ''), row = Object.entries(SERVED).find(([, item]) => item.type === type && item.id === id)?.[0];
    return row ? [row] : list && type === 'all' ? [`trakt-${list[1]}.${list[2]}`] : [];
  });
}
const noted = (env: Env, hub: string, person: string, at: string, empty: boolean, time = now()) => empty
  ? env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?5, json_object(?4, ?5)) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at,
      items = json_set(CASE WHEN json_valid(rows_cache.items) THEN rows_cache.items ELSE '{}' END, ?6, ?5) WHERE NOT json_valid(rows_cache.items) OR coalesce(json_extract(rows_cache.items, ?6), 0) <= ?5 - ?7`)
    .bind(hub, person, EMPTY, at, time, `$."${at}"`, FRESH / 1000)
  : env.DB.prepare('UPDATE rows_cache SET at = ?4, items = json_remove(items, ?5) WHERE hub = ?1 AND person = ?2 AND kind = ?3 AND json_valid(items) AND json_extract(items, ?5) IS NOT NULL').bind(hub, person, EMPTY, time, `$."${at}"`);
/* Their own rows that can't be filled for them yet (no account for the Watchlist, nothing watched or downloaded for the rest: src/data.ts,
   reaches), noted empty at each sync of the setups (native.ts, setups), before their setup is saved with them: known so from what they
   have, as their Home on the site says it, so no app lists one empty before its first page is asked for (learned:D-RW-4). One noted
   already keeps its time and writes nothing.
   Let go as any note is: its first page answered with titles, looked at again behind as their libraries are listed (recheck, below). */
export const waitingNoted = (env: Env, hub: string, person: string, catalogs: string[], time = now()) => keeping(env) ? catalogs.filter(at => {const [type, id] = at.split('/'); return ownCatalog(type, id);})
  .map(at => env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?5, json_object(?4, ?5)) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at,
      items = json_set(CASE WHEN json_valid(rows_cache.items) THEN rows_cache.items ELSE '{}' END, ?6, ?5) WHERE NOT json_valid(rows_cache.items) OR json_extract(rows_cache.items, ?6) IS NULL`).bind(hub, person, EMPTY, at, time, `$."${at}"`)) : [];
/* Every note of theirs let go, as an account is connected (api.ts: Trakt to the hub, an MDBList key): what fills their rows changed, so
   none is known empty any more, and a row that waited for it is not taken for empty until it is answered (unknown is never empty). Those
   that still can't be filled are noted again at the sync that follows (waitingNoted). */
export const forgetEmpty = (env: Env, hub: string, person: string) => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, EMPTY);
/* Their own rows noted as empty that a list of their libraries left out, answered again here as AIOMetadata asks for a first
   page, so the note is made again or let go (kept.ts, shown): an app never asks for a library it cannot see. One at a time. */
export async function recheck(env: Env, hub: string, person: string, catalogs: string[]) {
  for (const at of catalogs) {const [type, id] = at.split('/'); if (ownCatalog(type, id)) await rowOf(env, {hub, person}, 'catalog', type, `${id}.json`, undefined, null);}
}
/* One row, of someone's. `mixed`: shown shuffled on their Home (SHUFFLED, its address says so). */
async function rowOf(env: Env, owner: {hub: string; person: string}, what: string, type: string, id: string, extra: string | undefined, ago: string | null, opened?: Opened, mixed = false): Promise<Response> {
  const name = (extra ?? id ?? '').replace(/\.json$/, ''), catalog = extra ? id : name;
  const list = /^list_(mine|liked)_(\d{1,12})$/.exec(catalog ?? ''), shared = /^list_shared_([a-f0-9]{12})$/.exec(catalog ?? '');
  const mine = what === 'catalog' && forYouRow(catalog ?? '', type ?? '');
  const service = what === 'catalog' && serviceRow(catalog ?? '', type ?? ''), year = what === 'catalog' && yearRow(catalog ?? '', type ?? '');
  // Everybody's rows the hub makes in place of their setup (everyone.ts): Trending, Top Rated, Popular, a Mixed Genre folder.
  const everyone = what === 'catalog' && !service && everyoneRow(catalog ?? '', type ?? '');
  const row = what !== 'catalog' ? undefined : year ? year : service ? service : everyone ? everyone : list ? (type === 'all' ? listServed(list[1], list[2]) : undefined) : shared ? (type === 'all' ? sharedServed(shared[1]) : undefined)
    : mine || Object.values(SERVED).find(item => item.type === type && item.id === catalog);
  if (!row) return answer(404, {err: 'Not found'});
  const asked = new URLSearchParams(extra ? name : ''), skip = Math.max(0, Number(asked.get('skip') ?? 0) || 0);
  // Their content limit as it stands now (their own, else their group's, else the hub's). Someone removed has no rows.
  const limit = await limitOf(env, owner.hub, owner.person);
  if (!limit) return answer(200, {metas: []});
  // A row of one type lists only that type.
  // `sure.short`: something one of their own rows is made from could not be read whole just now (fill).
  const own = !mine && !service && !everyone && !year && ownCatalog(type, catalog), sure: Told = {whole: false, reads: 0};
  const listed = async (want: number) => {
    const all = year ? await yearTitles(env, owner.hub, owner.person, Number(YEAR_CATALOG.exec(row.id)![1])) : service ? await serviceTitles(env, owner.hub, row.id) : everyone ? await everyoneTitles(env, owner.hub, limit, everyone, opened) : mine ? await forYouServed(env, owner.hub, owner.person, row.id, row.type as 'movie' | 'series', opened) : await fill(env, owner.hub, owner.person, row, want, sure, opened);
    return row.type === 'all' ? all : all.filter(item => item.type === row.type);
  };
  /* THE ONE WAY OUT: every list the hub hands to a person's apps is filtered here by their content limit (limit.ts), whatever
     row it is and however it was made. Nothing kept is filtered, so a limit changed a moment ago counts now. Under a limit a
     long list is read further when what fits of its start does not fill the page asked for (twice at most), but only once
     every title read so far is rated: while some still wait to be looked up, the start of the list is what gets looked up
     first, and nothing further is read or noted. */
  const told = {unknown: 0};
  // A row shown shuffled: read whole (a long list as far as its kept pages go: PAGES), so the order is the whole row's, not its first
  // pages'. Every other row the hub serves is made whole already (Recommended, Up Next, New for you, a pick, everybody's, a service).
  let want = mixed ? (PAGES[row.kind] ?? 1) * PAGE_OF : skip + PAGE, all = await listed(want), items = await fitting(env, owner.hub, owner.person, limit, all, told);
  for (let deeper = 0; deeper < 2 && limit !== 'all' && !mine && !service && !everyone && PAGES[row.kind] && !told.unknown && items.length < skip + PAGE && all.length >= want; deeper++) {
    want = all.length + 200; all = await listed(want); items = await fitting(env, owner.hub, owner.person, limit, all, told);
  }
  if (mixed) items = shuffled(items, turnKey(owner.hub, owner.person, row.type, row.id), turnTime(env, ago) ?? now());
  // The first page of a row that turns, after the limit (turn.ts): the same titles, a different block of them first.
  const page = items.slice(skip, skip + PAGE), shown = !skip && !mixed && turns(row, !!mine) ? turned(page, turnKey(owner.hub, owner.person, row.type, row.id), turnTime(env, ago)) : page;
  // One of their own rows, its first page as AIOMetadata asks for it: noted empty when nothing came of a whole read (nothing short
  // just now, and the list read to its end, or every title of it rated and none within their limit), the note let go when titles
  // came. An empty first page that may be a read that failed notes nothing. Not made with kept copies off, as nothing reads it then.
  // (A failed write is only a note not made.)
  const whole = !sure.short && (!all.length || (!told.unknown && (all.length < want || !PAGES[row.kind])));
  if (own && keeping(env) && !skip && [...asked.keys()].every(key => key === 'skip') && (page.length || whole)) await noted(env, owner.hub, owner.person, `${type}/${catalog}`, !page.length).run().catch(() => null);
  return answer(200, {metas: shown.map(item => ({id: item.id, type: item.type, name: item.name}))});
}
/* A row's titles, whole (their content limit is applied where the row is handed over: rows, above), from this person's own accounts and watching only. Trakt disconnected from the hub, or MDBList's key removed: nothing of
   that account's, even if it was read a moment ago. Never an error, which AIOMetadata would keep. `told.short`, for one of their own
   rows (ownCatalog): something it is made from could not be read just now, or is not known whole, so what came may be less than
   there is. */
const linkOf = async (env: Env, hub: string, person: string) => env.TRAKT_CLIENT_ID ? getSecret<{again?: boolean}>(env, hub, person, LINK) : null;
async function fill(env: Env, hub: string, person: string, row: Served, want: number, told?: Told, opened?: Opened): Promise<Item[]> {
  // A list someone in their hub shared: found by this hub and its id (never another hub's), and read as the sharer's own list,
  // with the sharer's login, from the one copy kept of it for them (shared.ts). Nothing of the sharer's goes out but its titles.
  if (row.shared) {const found = await shareOf(env, hub, row.shared), list = LIST_ROW.exec(found?.list ?? ''); return found && list ? itemsOf(env, hub, found.person, listServed(list[1], list[2]), want, '', undefined, undefined, opened) : [];}
  const link = await linkOf(env, hub, person);
  // Recommended: what was worked out for them, with Trakt's own mixed in when it is connected (recs.ts), one way under a limit or not.
  // Short (`told`) while either part is not known whole: Trakt's page not read just now, or what was worked out not worked out whole.
  if (row.kind === 'movies' || row.kind === 'shows') return recommendedOf(env, hub, person, row.type as 'movie' | 'series', link ? await itemsOf(env, hub, person, row, want, '', told, undefined, opened) : [], told);
  // New for you and Up Next: Trakt's when it is connected, and what the hub found for the shows Trakt does not know of after;
  // without Trakt, all of it from what they watched and what was looked up ahead (ahead.ts).
  if (row.kind === 'fresh') return link ? freshOf(env, hub, person, row, told, opened) : freshHere(env, hub, person);
  if (row.kind === 'next') return nextHere(env, hub, person, link ?? null, link ? await itemsOf(env, hub, person, row, want, '', told, undefined, opened) : [], told, opened);
  if (row.kind === 'list') return link ? itemsOf(env, hub, person, row, want, '', told, undefined, opened) : [];
  // Recently Watched: what they watched, wherever it is known from (watchedOf), as far as it is in order for sure.
  if (row.kind === 'history') {
    const watched = await watchedOf(env, hub, person, want, link ?? null, undefined, opened);
    if (told && (!watched.known || watched.unfinished || watched.short)) told.short = true;
    return watched.since ? watched.items.filter(item => item.at >= watched.since) : watched.items;
  }
  // Their MDBList watchlist alone (an address from before), or the Watchlist: Trakt's, MDBList's, or both as one.
  const {mine, theirs} = await watchlists(env, hub, person, row.kind === 'mdb_watchlist' ? null : link, want, told, opened), watchlist = both(mine, theirs);
  // Led by their see-now list, with Trakt connected (SeeNow, above): its titles first, in its own order, then the watchlist less them.
  if (row.kind !== 'watchlist' || !link) return watchlist;
  const chosen = seeNowIn((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SEE_NOW).first<{items: string}>())?.items);
  const first = chosen ? await itemsOf(env, hub, person, seeNowRow(chosen.list), want, '', told, undefined, opened) : [], held = new Set(first.flatMap(keysOf));
  return first.length ? [...first, ...watchlist.filter(item => !keysOf(item).some(key => held.has(key)))] : watchlist;
}
const both = (mine: Item[], theirs: Item[]) => mine.length && theirs.length ? merged(mine, theirs) : mine.length ? mine : theirs;
/* The films on someone's watchlists (Trakt's when connected, MDBList's with their own key), each once, as far as the first `want` titles
   of each, for "<title> Is Now Available" (available.ts). `whole`: both lists read as far as they go just now, with no page missing or
   failed, so a film not in them has left; anything less is never taken as a film having left. `none`: they keep neither list. */
export async function watchlistFilms(env: Env, hub: string, person: string, want: number): Promise<{films: Item[]; whole: boolean; none: boolean}> {
  const link = await linkOf(env, hub, person), key = (await getSecret<{key?: string}>(env, hub, person, 'mdblist'))?.key ?? '';
  if (!link && !key) return {films: [], whole: true, none: true};
  const toldMine: Told = {whole: false, reads: 0}, toldTheirs: Told = {whole: false, reads: 0};
  const mine = link ? await itemsOf(env, hub, person, SERVED.watchlist, want, '', toldMine) : [], theirs = key ? await itemsOf(env, hub, person, MDB_WATCHLIST, want, key, toldTheirs) : [];
  const seen = new Set<string>(), films: Item[] = [];
  for (const item of [...mine, ...theirs]) if (item.type === 'movie' && !keysOf(item).some(each => seen.has(each))) {for (const each of keysOf(item)) seen.add(each); films.push(item);}
  return {films, whole: (!link || !toldMine.short) && (!key || !toldTheirs.short), none: false};
}
/* The two watchlists, each as far as its first `want` titles: Trakt's when it is connected, MDBList's with their own key. */
async function watchlists(env: Env, hub: string, person: string, link: unknown, want: number, told?: Told, opened?: Opened): Promise<{mine: Item[]; theirs: Item[]}> {
  const key = (await getSecret<{key?: string}>(env, hub, person, 'mdblist'))?.key ?? '';
  return {mine: link ? await itemsOf(env, hub, person, SERVED.watchlist, want, '', told, undefined, opened) : [], theirs: key ? await itemsOf(env, hub, person, MDB_WATCHLIST, want, key, told, undefined, opened) : []};
}
