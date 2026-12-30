/* Kept copies: what a person's Home is made of, answered at once from the last good answer their own AIOMetadata setup gave, and
   asked for again behind (docs/dev/flows.md, 1). For an app signed in to such a setup, and only for the requests a Home is made of
   (ticketOf): the libraries, a library's or a folder's titles, all films and shows, the newest of a library, what's coming up.
   Never a search, anything filtered by watched or favourite, a stream. Pages past Home (Continue Watching, Next Up, a title, a show's
   seasons and episodes: `kind`) are kept too, but only ever stand in while the server is down (Pages past Home, below).

   - The copy: one a person and request (the hub, the person, the request as AIOMetadata reads it, the app's name, as AIOMetadata
     answers some apps differently by it). Kept with the marks BASE and PERSON where the hub's address and the person's id go, so
     it holds no setup's id or address and no sign-in, and is right whatever the hub's address becomes. An answer that still holds
     any of those is not kept.
   - Used at once: while it is under AGE old, was made by this version (RECIPE) under the setup and content limit they have now, and
     nothing of theirs moved since that it follows (below). One over FRESH old is asked for again behind. Their own lists (OWN:
     Watchlist, Recently Watched, Up Next, New for you) are never answered from a copy while the server answers: they are asked for,
     as ever.
   - Moved: something they watched, marked, saved, dropped or otherwise changed from an app, or the hub ticked for them
     (kept_people.moved, in milliseconds). A copy that follows what they do, asked for before that or within SETTLE after
     (AIOMetadata takes up to half a minute to take in a tracker's change), is not used at once: the app waits for the answer, as it
     did before copies were kept.
   - What follows what they do (`acts`, noted with the copy as it is kept: acting): their own lists, the rows the hub makes from their
     watching (Recommended, For you and Right now places), all their films and shows, what's coming up, and any row not known to be
     everybody's; and every row while their Watched titles leaves watched titles out everywhere (HIDES, read as the copy is looked
     at). Everybody's rows (Trending, Top Rated, Popular, the Services, Genres and Mixed Genre folders: native.ts, everybodys) and
     the libraries are the same whatever they watch: after something moved they are still used at once, and asked for again behind
     (`behind`) so the marks on their titles catch up by the next open, and they are not made again for it (remake). docs/dev/graph.md,
     step 1. A copy from before the note is taken to follow, as every copy did.
   - A setup saved anew or another content limit: no copy from before is used for anything. `void`: a list no longer shared, an
     account disconnected: copies are deleted, and one asked for before that is never written.
   - Down (no answer, nothing in PATIENCE, or anything but a 200 of JSON, a 404 too: an outage of AIOMetadata's answers every row with
     one): the copy stands in, moved or not, their own lists too. A row that is really gone is let go (missing, below).
   - The database: a request waits WAIT at most to hear of a copy. While it takes no writes, what moved here is remembered, and copies only
     stand in (unwritten, below).
   - An empty answer, or fewer libraries than kept, replaces a copy only if it comes back so over a minute later (`doubt`): AIOMetadata
     answers an empty list when it cannot read its own catalogs. An empty one is never kept.
   - A list of the libraries, from a copy or not, leaves out their own rows the hub serves that are empty (their empty rows, below).
   - Made again behind (remake, the cron): after something moved or a setup was saved, once it has been quiet, the copies a person's
     apps used in the last two days: after a setup saved, all of them; after something moved alone, those that follow what they do.
     Otherwise every evening's watching and every day's picks would leave the next Home to wait.

   `at` is when the answer was asked for, so one under way when something moves is never taken for newer than it is.

   Pages past Home (`kind`, `down` in the database). They change with every play (where someone got to, what is watched), so the
   server is always asked and its answer is what the app gets. The copy only stands in when it fails: no answer in PATIENCE, anything
   but a 200 of JSON, or a 200 that says nothing (an error said as a 200; a show with no seasons or episodes, or a title not found
   among the ids asked for, which is how AIOMetadata 4.2.3 answers when it cannot read the title). A 404 is said by AIOMetadata 4.2.3
   only of a title (its handlers for Continue Watching, Next Up, seasons and episodes answer an empty list instead), and of a title
   it is also how a title that is really gone is said: so a title's copy stands in for a 404 only within FOUND of being made, by
   the same setup (a setup made anew, as on a move to another server, is another), and is let go as any other (missing). In the
   2 Dec outage every route had 404s, in about 20 ms where a 200 took a second or more, which suggests something in front of their
   server answered (the logs hold no bodies, and a title remembered as having none would be as quick).
   - Continue Watching or Next Up that comes back empty is passed on as so; its copy goes once something of theirs moved since it
     was made (empty with nothing moved is also how AIOMetadata 4.2.3 answers when it cannot read their setup).
   - Kept as a 200 came, with the versions and their tracks taken out (MediaSources, MediaStreams: a version's address carries
     their AIOStreams setup; the stream stand-in has its own, sealed, front.ts). Written only when the answer changed, or to say it
     is still so after REFRESH: one read of a title an hour writes nothing.
   - What it says of where they got to is the hub's own when the hub heard of a play since (resumed): never an older spot.
   - Each person's are a few: at most DOWN_COPIES and a third of their share of bytes, the ones used longest ago going; and
     theirs go before any of their Home's when the share is full. */
import type {Env} from './util';
import {FIVE_MINUTES, MOUNT, borrowed, firstIn, hex, inTurn, now, outwardPairs, pausedSql, serverIdFor, sha, swapAll, unseal} from './util';
import {EMPTY, OWN_LISTS, customId, ownCatalog} from './rows';
import {everybodys} from './native';
import {NODES} from '../src/graph';
import {reportedId} from './versions';
import {FINISHED_AT, NEAR_END} from '../src/data';
import {spotAfter} from './finished';

/* RECIPE: raised when what is kept, or how it is made from an answer, changes: a copy from before is asked for anew, never used.
   Times in milliseconds. MOST: the most bytes of one answer (a row of the database holds 2 MB, and AIOMetadata gives 50 titles
   of a list asked for in hundreds, 500 at most of all films and shows). COPIES, EACH_PERSON: the most one person may have kept, in copies
   and bytes, seen to as each is written; less when a hub has many people using it: SITE (siteOf) shared out among those who did something in
   the last AGE (kept_people). SITE is also the most the whole site keeps, seen to once an hour (prune): the database holds 500 MB. WAIT: how long a
   request waits to hear of a copy. SETTLE: how long AIOMetadata may still answer from a person's setup as it was before a change
   (each running copy of it keeps a setup half a minute: learned:L-AM-09), doubled; the site's previews of their rows wait the same
   (native.ts, previews). */
export const RECIPE = 2, FRESH = 5 * 60_000, AGE = 3 * 86_400_000, SETTLE = 60_000, PATIENCE = 20_000, MOST = 1_800_000, WAIT = 1000;
const BASE = '{{aiohub:base}}', PERSON = '{{aiohub:person}}', LIVES = 60_000, COPIES = 150, EACH_PERSON = 8_000_000, GONE = 3 * 3_600_000, DEAD = 600_000, RECENT = 15 * 60_000;
/* Pages past Home (see the top): REFRESH, how long an answer that did not change goes without being written again; FOUND, how long
   a title's copy may stand in for a 404; DOWN_COPIES, DOWN_SHARE: the most of them one person keeps, in copies and as a part of
   their share of bytes. */
const REFRESH = 6 * 3_600_000, FOUND = 86_400_000, DOWN_COPIES = 60, DOWN_SHARE = 3;
export const keeping = (env: Env) => env.KEPT !== 'off';
/* SITE: the most the whole site keeps (KEPT_MB, else 300 MB of the database's 500). */
const siteOf = (env: Env) => (Number(env.KEPT_MB) > 0 ? Number(env.KEPT_MB) : 300) * 1_000_000;
/* How many people of a hub kept or moved anything in the last AGE, among whom SITE is shared out: read by each running copy once in
   KEEPERS, not in each write's statements, where it read every person's row of the hub once a statement, four statements a copy
   written (27 Dec 2026, prod's 18 people: about 90,000 rows a day, and growing as people times their writes: learned:L-CO-05). The
   number moves only as someone starts or stops using the hub, and the whole site's bytes are still seen to (prune). */
const keepers = new Map<string, {n: number; at: number}>(), KEEPERS = 10 * 60_000;
async function keepersOf(env: Env, hub: string) {
  const had = keepers.get(hub), time = Date.now();
  if (had && had.at > time - KEEPERS) return had.n;
  const n = (await env.DB.prepare("SELECT count(*) AS n FROM kept_people WHERE hub = ? AND person != '' AND max(moved, made) > ?").bind(hub, time - AGE).first<{n: number}>())?.n ?? 0;
  if (keepers.size > 1000) keepers.clear();
  keepers.set(hub, {n, at: time});
  return n;
}
/* One person's share of SITE (a `part` of it, for pages past Home), and no more than `most`: in whole bytes, as the database divided it. */
const shareOf = (env: Env, among: number, most: number, part: number) => Math.min(most, Math.trunc(Math.trunc(siteOf(env) / part) / Math.max(1, among)));
const bareId = (id: string) => id.replace(/-/g, '').toLowerCase(), dashed = (id: string) => id.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');

/* ---------- which requests ---------- */
// `parent`: the library or folder asked for, '' for none. `setup`: the setup's version as the sign-in asked with was read.
// `deep`: a page past the first few (StartIndex over 200), never kept: only where its list ends is learnt from it (ended, below).
// `kind`: a page past Home, '' for what a Home is made of.
export type Kind = '' | 'resume' | 'nextup' | 'title' | 'seasons' | 'episodes';
// `acts`: what it holds may follow what they do (acting, below).
export interface Ticket {hub: string; person: string; setup: string; id: string; ask: string; app: string; parent: string; own: boolean; acts: boolean; views: boolean; deep: boolean; kind: Kind}
const ROUTE = /^\/(?:users\/([^/]+)\/(views|items|items\/latest)|(userviews|items|items\/latest|shows\/upcoming))$/;
// Pages past Home, by either address apps use: Continue Watching, Next Up, a title (or one by Ids, below), a show's seasons or episodes.
const PAGES = /^\/(?:(?:users\/([^/]+)\/items|useritems)\/(resume)|shows\/(nextup)|(?:users\/([^/]+)\/)?items\/([0-9a-f-]{32,36})|shows\/([0-9a-f-]{32,36})\/(seasons|episodes))$/;
const ASKS: Record<string, string> = {views: '/UserViews', userviews: '/UserViews', items: '/Items', 'items/latest': '/Items/Latest', 'shows/upcoming': '/Shows/Upcoming'};
// Said for the app's sake: AIOMetadata does not read them. (A key in the address is the sign-in.)
const CUTOFF = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const ASIDE = /^(api_?key|userid|deviceid|device|client|version|playsessionid|_|t|ts|cb|nocache|cachebuster|timestamp)$|^x-/;
/* Everything a request may name besides, as the apps were seen to (docs/dev/players.md), and what it may say there: what a Home's lists are
   asked with, and nothing that is anyone's own text, so a person's apps can only ever ask for so many. Any other name or value, and
   the request is only passed on. A value comes out one way however it was put: null is one that is not kept. */
const set = (text: string) => new Map(text.split(' ').map(word => [word.toLowerCase(), word]));
// A list of words, all known: in order where their order says nothing. `exact`: as AIOMetadata reads them, capitals and all.
const list = (known: Map<string, string>, exact = false, sorted = true) => (value: string) => {
  const all = [...new Set(value.split(',').map(word => word.trim()).filter(Boolean))];
  if (all.length > 12 || !all.every(word => exact ? known.get(word.toLowerCase()) === word : known.has(word.toLowerCase()))) return null;
  const out = exact ? all : all.map(word => word.toLowerCase()); return (sorted ? out.sort() : out).join(',');
};
const yes = (value: string) => /^(true|false)$/i.test(value) ? value.toLowerCase() : null;
const upTo = (most: number, cut = false) => (value: string) => !/^\d{1,5}$/.test(value) ? null : Number(value) <= most ? String(Number(value)) : cut ? String(most) : null;
const IMAGES = set('primary backdrop thumb logo banner art disc box screenshot menu chapter boxrear profile'), PLACES = set('virtual filesystem remote offline');
const FIELDS = set('airtime candelete candownload channelinfo chapters childcount communityrating criticrating cumulativeruntimeticks customrating datecreated datelastmediaadded datelastrefreshed datelastsaved displaypreferencesid enddate etag externalurls extraids genres height ishd itemcounts localtrailercount mediasourcecount mediasources mediastreams officialrating originaltitle overview parentid path people playaccess premieredate primaryimageaspectratio productionlocations productionyear providerids recursiveitemcount remotetrailers runtimeticks settings seasonuserdata seriesstudio sortname specialepisodenumbers specialfeaturecount status studios taglines tags trickplay userdata width');
const NAMES: Record<string, (value: string) => string | null> = {
  includeitemtypes: list(set('Movie Series Video MusicVideo BoxSet CollectionFolder Folder UserView'), true), excludeitemtypes: list(set('Movie Series Video MusicVideo BoxSet Episode Season CollectionFolder Folder UserView'), true),
  mediatypes: list(set('Video Audio Photo Book Unknown'), true), filters: list(set('IsFolder IsNotFolder'), true),
  // (AIOMetadata reads of them only whether people are asked for. A name that is not one is as not said.)
  fields: value => [...new Set(value.toLowerCase().split(',').map(word => word.trim()).filter(word => FIELDS.has(word)))].sort().join(','),
  sortby: list(set('sortname name seriessortname datecreated datelastcontentadded premieredate productionyear startdate communityrating criticrating officialrating runtime dateplayed playcount airtime indexnumber parentindexnumber isfolder studio default'), false, false),
  sortorder: list(set('ascending descending asc desc'), false, false), enableimagetypes: list(IMAGES), imagetypes: list(IMAGES), locationtypes: list(PLACES), excludelocationtypes: list(PLACES),
  // AIOMetadata gives 500 at most, however many are asked for. Of a list's pages the first few are kept (DEEP).
  limit: upTo(500, true), startindex: upTo(99999), imagetypelimit: upTo(9),
  ...Object.fromEntries('recursive enableimages enableuserdata enabletotalrecordcount collapseboxsetitems groupitems includeexternalcontent includehidden ismissing isunaired isvirtualunaired isfolder'.split(' ').map(name => [name, yes])),
};
/* What a page past Home may name besides, as the apps were seen to ask (Strand, Odin, Nuvio, Streamyfin, 1 to 4 Dec): one title's id
   where an id goes, never a list of them or a date. */
const oneId = (value: string) => {const id = bareId(value); return /^[0-9a-f]{32}$/.test(id) ? id : null;};
const PAGE_NAMES: Record<string, (value: string) => string | null> = {...NAMES,
  includeitemtypes: list(set('Movie Series Episode Video MusicVideo'), true), ids: oneId, seriesid: oneId, seasonid: oneId, startitemid: oneId, adjacentto: oneId, itemid: oneId,
  season: upTo(9999), seasonnumber: upTo(9999), enableresumable: yes, enablerewatching: yes, disablefirstepisode: yes};
// Where the person's own id goes in a request (some apps ask for what is under it).
const ME = 'aiohub-me', DEEP = 200;
/* The id AIOMetadata gives a catalog as a library (4.2.3, addon/lib/jellyfin/idsCodec.ts: the MD5 of view|type|id, its first byte 0xb2).
   Should a later version name them otherwise, their own lists are used from copies as any other row is. */
export const viewId = (type: string, catalog: string) => hashedId(`view|${type}|${catalog}`);
// (A collection is `collection|<its id>`, and a folder in it `boxset|<the collection's id>|<the folder's id>`, the same way.)
async function hashedId(said: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('MD5', new TextEncoder().encode(said))); bytes[0] = 0xb2;
  return hex(bytes);
}
/* Their own lists, as libraries: the hub's (rows.ts), and AIOMetadata's for someone whose Trakt is connected there. Each set is
   kept once made, never the making: a request cut off while making it would leave it unsettled for every later one (learned:L-CF-03);
   requests that come before one is made each make it (a few dozen hashes). */
let own: Set<string> | undefined;
const ownViews = async () => own ??= new Set(await Promise.all([...OWN_LISTS.map(row => viewId(row.type, customId(row))), viewId('all', 'trakt.watchlist'), viewId('series', 'trakt.upnext'), viewId('series', 'trakt.unwatched')]));
/* Everybody's rows, as libraries and folders (native.ts, everybodys): the same whatever someone watches. */
let shared: Set<string> | undefined;
const sharedViews = async () => {
  if (shared) return shared;
  const {catalogs, collections} = everybodys();
  return shared = new Set(await Promise.all([...catalogs.map(row => viewId(row.type, row.id)), ...collections.flatMap(item => [hashedId(`collection|${item.id}`), ...item.folders.map(folder => hashedId(`boxset|${item.id}|${folder}`))])]));
};
/* Whether what a request is answered with may follow what the person does (`acts`, kept with the copy): one of their own lists, a row
   the hub makes from their watching (Recommended, For you and Right now places), anything of all their films and shows, the newest
   of everything, what's coming up, and anything not known to be everybody's. Not the libraries (AIOMetadata 4.2.3 lists them from the
   setup alone, views.ts), nor everybody's rows and their folders (sharedViews), nor the newest of one of those. */
async function acting(parent: string, views: boolean, own: boolean, kind: Kind) {
  return !!kind || own || !(views || (!!parent && (await sharedViews()).has(bareId(parent))));
}
/* What AIOMetadata answers differently for (4.2.3): some apps by their name, and an Apple TV by its app's or its own. */
export const appOf = (client: {app: string; name: string}) => `${client.app.toLowerCase().replace(/[^a-z0-9 ._+()-]/g, '').trim().slice(0, 40)}${/tvos|apple ?tv/i.test(`${client.app} ${client.name}`) ? '|appletv' : ''}`;
/* The request as AIOMetadata reads it, and its id here; null for one that is only passed on. `lower`: its path, in lower case. */
export async function ticketOf(env: Env, url: URL, lower: string, seat: {hub: string; person: string; jf: string; setup: string}, client: {app: string; name: string}): Promise<Ticket | null> {
  const found = keeping(env) ? ROUTE.exec(lower) : null, page = keeping(env) && !found ? PAGES.exec(lower) : null, whose = (id: string) => bareId(id) === bareId(seat.jf);
  if ((!found && !page) || !seat.setup || (found?.[1] && !whose(found[1])) || ((page?.[1] ?? page?.[4]) && !whose(page[1] ?? page[4]))) return null;
  // A title asked for by its id alone among the titles (`/Items?Ids=`, as Odin and the web app open one) is a title's page too.
  const byIds = !!found && (found[2] ?? found[3]) === 'items' && [...url.searchParams.keys()].some(name => name.toLowerCase() === 'ids');
  const kind: Kind = page ? (page[2] ? 'resume' : page[3] ? 'nextup' : page[5] ? 'title' : page[7] as Kind) : byIds ? 'title' : '', names = kind ? PAGE_NAMES : NAMES;
  const said = new Map<string, {name: string; values: string[]}>();
  for (const [name, value] of url.searchParams) {
    const key = name.toLowerCase();
    if (key === 'userid' && value && !whose(value)) return null;
    if (!value || ASIDE.test(key)) continue;
    // Plezy's Next Up names a moment a year back (NextUpDateCutoff), new to the microsecond at every ask: AIOMetadata does not read it
    // (4.2.3 to 4.3.2), so it is left out of the copy's name, as an aside is; a value that is no date is only passed on.
    if (kind === 'nextup' && key === 'nextupdatecutoff') {if (!CUTOFF.test(value)) return null; continue;}
    // AIOMetadata reads a name with its first letter either way, and no other spelling of it.
    const as = name[0].toUpperCase() + name.slice(1), had = said.get(key);
    if (had && had.name !== as) return null;
    if (had) had.values.push(value); else said.set(key, {name: as, values: [value]});
  }
  const pairs: [string, string][] = [];
  let parent = '';
  for (const [key, {name, values}] of said) {
    if (key === 'parentid') {
      const id = bareId(values[0]); if (values.length > 1 || !/^[0-9a-f]{32}$/.test(id)) return null;
      // A show, a season or a film (a packed id): never. (A show under an id that says nothing: told by its answer, `bared` below.)
      if (id.startsWith('a1')) return null;
      if (!whose(id)) parent = dashed(id);
      pairs.push([name, parent || ME]); continue;
    }
    const value = names[key]?.(values.join(','));
    if (value === undefined || value === null) return null;
    if (value && !(key === 'startindex' && value === '0')) pairs.push([name, value]);
  }
  // A page past Home under one address whichever an app used (their server answers both the same).
  const of = page?.[5] ?? page?.[6], at = of ? oneId(of) : null;
  if (of && !at) return null;
  const path = page ? (page[2] ? '/UserItems/Resume' : page[3] ? '/Shows/NextUp' : page[5] ? `/Items/${at}` : `/Shows/${at}/${page[7] === 'seasons' ? 'Seasons' : 'Episodes'}`) : ASKS[found![2] ?? found![3]];
  const recursive = said.get('recursive')?.values[0].toLowerCase() === 'true';
  pairs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const query = new URLSearchParams(pairs).toString(), ask = query ? `${path}?${query}` : path, app = appOf(client);
  const own = !kind && !!parent && (await ownViews()).has(bareId(parent)), views = !kind && (path === '/UserViews' || (path === '/Items' && !parent && !recursive));
  return {hub: seat.hub, person: seat.person, setup: seat.setup, id: (await sha(`${app}\n${ask}`)).slice(0, 32), ask, app, parent, own, acts: await acting(parent, views, own, kind), views, deep: Number(said.get('startindex')?.values[0] ?? 0) > DEEP, kind};
}

/* A copy of Continue Watching, Next Up or Upcoming as a whole list, in SQL, of the copy `k`: never one show's, one season's or one
   library's, nor a page past the first. What stands in for the apps when their server is down and what the site shows then
   (keptLists), so they are kept before anything else of a person's (keep: they are small, one per app and list). */
const wholeList = (k: string) => `((${k}.ask LIKE '/UserItems/Resume%' OR ${k}.ask LIKE '/Shows/NextUp%' OR ${k}.ask LIKE '/Shows/Upcoming%')
  AND ${k}.ask NOT LIKE '%ParentId=%' AND ${k}.ask NOT LIKE '%SeriesId=%' AND ${k}.ask NOT LIKE '%SeasonId=%' AND ${k}.ask NOT LIKE '%StartIndex=%')`;
/* ---------- the copy ---------- */
/* What is kept for a request, and what decides whether it may be used: read in one go as the request comes, so it goes by what is
   so now. `body`: only of a copy that may be used at once. `stands`: the copy may stand in while the server is down. `behind`: a copy
   used at once though something of theirs moved since (its row is the same whatever they do), asked for again behind however fresh,
   so the marks on its titles catch up by the next open. */
// `had.gone`: when their server last said there is no such thing (missing); `had.moved`: when something of theirs last moved.
// `empty`: for a list of the libraries, their own rows noted as empty (rows.ts, EMPTY; shown, below), null when none are.
export interface Look {setup: string; lim: string; had: {at: number; hash: string; titles: number; doubt: number; used: number; gone: number; moved: number} | null; same: boolean; body: string | null; stands: boolean; behind: boolean; empty: string | null}
// A setup's version: the start of what the vault keeps of it, made anew (its random part) each time the setup is saved (native.ts, syncHome).
const SETUP = "substr(s.value, 4, 16)", LIMIT = "coalesce(json_extract(p.data, '$.settings.limit'), json_extract(g.data, '$.settings.limit'), json_extract(h.data, '$.defaults.limit'), 'all')";
/* Their Watched titles leaves watched titles out everywhere (theirs, else their group's, else the hub's; true is that too: src/data.ts,
   watchedTitles): then every row follows what they do, as AIOMetadata leaves out of each what they watched (native.ts, hideWatched*).
   Read as a copy is looked at and as copies are made again, so a change of it counts at once. */
const HIDES = "coalesce(json_extract(p.data, '$.settings.hideWatched'), json_extract(g.data, '$.settings.hideWatched'), json_extract(h.data, '$.defaults.hideWatched'), 0) IN (1, 'everywhere')";
// 'old': their setup was saved since the sign-in this is asked with was read, so an answer may be the old one's.
export async function look(env: Env, ticket: Ticket, time = Date.now()): Promise<Look | 'old' | null> {
  // (A copy whose row is the same whatever they do, while watched titles are not left out everywhere, is used whatever moved: `acts`.)
  const row = await env.DB.prepare(`SELECT ${SETUP} AS setup, ${LIMIT} AS lim, CASE WHEN ?7 = 1 THEN e.items END AS empty, k.setup AS was, k.lim AS under, k.v, k.at, k.hash, k.titles, k.doubt, k.used, k.gone, coalesce(m.moved, 0) AS moved, max(coalesce(m.void, 0), coalesce(a.void, 0)) AS void, coalesce(k.acts, 1) = 1 OR ${HIDES} AS acts,
      CASE WHEN k.own = 0 AND k.down = 0 AND k.v = ?4 AND k.setup = ${SETUP} AND k.lim = ${LIMIT} AND k.at > ?5 AND k.at > max(coalesce(m.void, 0), coalesce(a.void, 0)) AND (k.at > coalesce(m.moved, 0) + ?6 OR (k.acts = 0 AND NOT ${HIDES})) THEN k.body END AS body
    FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
      LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id LEFT JOIN kept_people a ON a.hub = p.hub AND a.person = '' LEFT JOIN kept k ON k.hub = p.hub AND k.person = p.id AND k.id = ?3
      LEFT JOIN rows_cache e ON e.hub = p.hub AND e.person = p.id AND e.kind = '${EMPTY}'
    WHERE p.hub = ?1 AND p.id = ?2`).bind(ticket.hub, ticket.person, ticket.id, RECIPE, time - AGE, SETTLE, ticket.views ? 1 : 0).first<{setup: string | null; lim: string; empty: string | null; was: string | null; under: string; v: number; at: number; hash: string; titles: number; doubt: number; used: number; gone: number; moved: number; void: number; acts: number; body: string | null}>();
  if (!row?.setup) return null;
  if (row.setup !== ticket.setup) return 'old';
  const same = row.was === row.setup && row.under === row.lim && row.v === RECIPE && row.at > row.void, acts = row.acts !== 0, here = movedHere.get(`${ticket.hub}/${ticket.person}`)?.at ?? 0;
  return {setup: row.setup, lim: row.lim, had: row.was === null ? null : {at: row.at, hash: row.hash, titles: row.titles, doubt: row.doubt, used: row.used, gone: row.gone, moved: row.moved}, same, body: time < deadUntil || (acts && row.at <= here + SETTLE) ? null : row.body, stands: same && row.at > time - AGE, behind: !acts && row.at <= Math.max(row.moved, here) + SETTLE, empty: row.empty && row.empty !== '{}' ? row.empty : null};
}
/* A copy to stand in, if it still may as it is read (their server may have taken long not to answer). `why`: how their server answered,
   0 for not at all: a title's copy stands in for a 404 only within FOUND (see the top). `first`: writes made in the same trip, before it
   is read (missing); should they fail, it is read alone. */
export async function standIn(env: Env, ticket: Ticket, was: Look, why = 0, first: D1PreparedStatement[] = []): Promise<string | null> {
  const read = env.DB.prepare(`SELECT k.body FROM kept k JOIN people p ON p.hub = k.hub AND p.id = k.person JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
  WHERE k.hub = ?1 AND k.person = ?2 AND k.id = ?3 AND k.v = ?4 AND k.setup = ?5 AND ${SETUP} = ?5 AND k.lim = ?6 AND ${LIMIT} = ?6 AND k.at > ?7 AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= k.at)`)
  .bind(ticket.hub, ticket.person, ticket.id, RECIPE, was.setup, was.lim, Date.now() - (ticket.kind === 'title' && why === 404 ? FOUND : AGE));
  const got = first.length ? await env.DB.batch<{body: string}>([...first, read]).then(all => all.at(-1)!.results[0], () => read.first<{body: string}>()) : await read.first<{body: string}>();
  return got?.body ?? null;
}
/* A copy as the app gets it: exactly the bytes the answer itself would have been (front.ts). */
export const filled = (body: string, base: string, jf: string) => swapAll(body, [[BASE, base], [PERSON, jf]]);
/* An answer as it is kept, without the setup's id and address. null: one that is not kept at all, as it holds a sign-in, or is a
   show's seasons or episodes or a playlist (a show can be asked for under an id that does not say what it is), or is longer than one
   copy may be (MOST): that is seen to first, before anything is done to it, as its length in characters is never more than its bytes.
   One with versions to take out is read whole for that only up to STRIP_MOST: an unpaged episode list of a long show, with versions,
   can be over 10 MB, and read into objects it took a request past its memory (learned:L-CF-03). */
const STRIP_MOST = 2 * MOST;
export function bared(text: string, ticket: Ticket, seat: {base: string; upId: string; up: string}, server: string, streams: string): string | null {
  // A page past Home: a show's seasons and episodes are what it is, and its versions are taken out (see the top). Never live TV or a playlist.
  const versions = !!ticket.kind && /"Media(Sources|Streams)"/.test(text);
  if (text.length > (versions ? STRIP_MOST : MOST)) return null;
  if (versions) {const plain = versionless(text); if (plain === null || plain.length > MOST) return null; text = plain;}
  const never = ticket.kind ? /"Type":"(Program|TvChannel|Playlist)"/ : ticket.ask.startsWith('/Shows/Upcoming') ? null : /"Type":"(Season|Episode|Program|TvChannel|Playlist)"/;
  if ((seat.up && text.includes(seat.up)) || text.includes('{{aiohub:') || never?.test(text)) return null;
  return swapAll(text, [[seat.base, BASE], ...outwardPairs(seat.upId, PERSON, server, false), [seat.upId, PERSON], [streams + MOUNT, BASE]]);
}

/* An answer without its versions and their tracks, wherever they are; null for one that is not JSON. (Read only for an answer that
   has them: a show's episodes can be megabytes. Left out as it is written again, with no second copy of it made: on 1,500 episodes
   with versions, 13 MB, two thirds of the time and memory of copying it first.) */
function versionless(text: string): string | null {
  try {return JSON.stringify(JSON.parse(text), (name, value) => name === 'MediaSources' || name === 'MediaStreams' ? undefined : value);} catch {return null;}
}

/* ---------- keeping it ---------- */
/* Whether an answer is a list, by its start: with something in it, or empty. null: something else (an error said as a 200). */
export function listed(text: string): 'some' | 'empty' | null {
  const first = /^\s*\[\s*(\S)/.exec(text)?.[1] ?? (/^\s*\{/.test(text) ? /"Items"\s*:\s*\[\s*(\S)/.exec(text)?.[1] : undefined);
  return first === '{' ? 'some' : first === ']' ? 'empty' : null;
}
/* Whether an answer says what was asked: a list (listed), or a title asked for at its own address, one with an id. */
export const answered = (ticket: Ticket, text: string) => ticket.kind === 'title' && ticket.ask.startsWith('/Items/') ? (/^\s*\{/.test(text) && /"Id"\s*:\s*"/.test(text) ? 'some' : null) : listed(text);
/* Whether an answer that came is their server failing, for a page past Home (see the top): one that says nothing, or a show with no seasons
   or episodes, or none of the titles asked for. Continue Watching and Next Up may really be empty. */
export const saysNothing = (ticket: Ticket, text: string) => {const what = answered(ticket, text); return !what || (what === 'empty' && ticket.kind !== 'resume' && ticket.kind !== 'nextup');};
/* A person's copies with their counts (migration 0082) ahead of them, `c` and `k`, for a look that reads the copies only when the counts say
   it must: a condition on `c` alone is tried once, before any copy is read (a constant one beside a scan is not: SQLite reads every row
   and tries it on each: learned:L-CO-02). With no row for them, `c` is null and the copies are read. */
const PAST = '(SELECT 1) one LEFT JOIN kept_people c ON c.hub = ?1 AND c.person = ?2 CROSS JOIN kept k';
/* An answer kept, as statements (none when there is nothing to do). `text`: as kept (bared), null for one that is not kept: a copy of
   that request from before then goes, as nothing would make it anew. `asked`: when it was asked for. `used`: an app asked. */
export async function keep(env: Env, ticket: Ticket, was: Look, asked: number, text: string | null, used: boolean): Promise<D1PreparedStatement[]> {
  const {hub, person, id, kind} = ticket, {had} = was, drop = () => had ? [env.DB.prepare('DELETE FROM kept WHERE hub = ? AND person = ? AND id = ? AND at <= ?').bind(hub, person, id, asked)] : [];
  if (text === null) return drop();
  const what = answered(ticket, text), empty = what === 'empty', titles = ticket.views ? text.split('"Id":"').length - 1 : 0;
  // Not a list at all: nothing to keep, and nothing said of what is kept.
  if (!what) return [];
  // A page past Home with nothing in it: so for Continue Watching and Next Up, their server failing for the rest (saysNothing). Continue
  // Watching or Next Up empty with nothing of theirs moved since the copy (AIOMetadata 4.2.3 answers empty when it cannot read their
  // setup) is passed on, but the copy stays for an outage; once something moved, it goes.
  if (kind && empty && (saysNothing(ticket, text) || (had && had.moved < had.at))) return [];
  if (!kind && had && was.same && (empty || titles < had.titles)) {
    if (!had.doubt) return [env.DB.prepare('UPDATE kept SET doubt = ? WHERE hub = ? AND person = ? AND id = ?').bind(asked, hub, person, id)];
    if (asked - had.doubt < LIVES) return [];
  }
  if (empty) return drop();
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength > MOST) return drop();
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).slice(0, 32), at = used ? asked : had?.used ?? asked;
  // The same answer: said to be still so. A page past Home, only once it is REFRESH old (one write, not one an open), or when their
  // server had said there is no such thing (missing): that is over.
  if (had && was.same && had.hash === hash) return kind && had.at > asked - REFRESH && !had.gone ? [] : [env.DB.prepare('UPDATE kept SET at = max(at, ?4), used = max(used, ?5), doubt = 0, gone = 0, acts = ?9 WHERE hub = ?1 AND person = ?2 AND id = ?3 AND setup = ?6 AND lim = ?7 AND hash = ?8').bind(hub, person, id, asked, at, was.setup, was.lim, hash, ticket.acts ? 1 : 0)];
  // What one person may keep (their share of the site's bytes, SITE among those who did something lately; a third of it for pages past Home):
  // for this copy (`mine`), for their copies of Home (`home`) and for their pages past Home (`down`).
  const part = kind ? DOWN_SHARE : 1, most = kind ? EACH_PERSON / DOWN_SHARE : EACH_PERSON, among = await keepersOf(env, hub);
  const mine = shareOf(env, among, most, part), home = shareOf(env, among, EACH_PERSON, 1), down = shareOf(env, among, most, DOWN_SHARE);
  // Not when the setup was saved meanwhile, or a list went (void), or they left; and never over one asked for later.
  return [env.DB.prepare(`INSERT INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, doubt, body, lib, down, acts) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0, ?15, ?16 != '' AND EXISTS (SELECT 1 FROM kept v WHERE v.hub = ?1 AND v.person = ?2 AND v.views = 1 AND v.app = ?5 AND v.ask NOT LIKE '%Limit=%' AND v.ask NOT LIKE '%StartIndex=%' AND instr(v.body, ?16) > 0), ?18, ?19
      WHERE octet_length(?15) <= ?17 AND EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2) AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = ?1 AND s.owner = ?2 AND s.kind = 'aiom' AND ${SETUP} = ?8) AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= ?11)
      ON CONFLICT (hub, person, id) DO UPDATE SET setup = excluded.setup, lim = excluded.lim, v = excluded.v, at = excluded.at, used = max(kept.used, excluded.used), hash = excluded.hash, titles = excluded.titles, doubt = 0, body = excluded.body, lib = excluded.lib, gone = 0, down = excluded.down, acts = excluded.acts WHERE excluded.at >= kept.at`)
    .bind(hub, person, id, ticket.ask, ticket.app, ticket.own ? 1 : 0, ticket.views ? 1 : 0, was.setup, was.lim, RECIPE, asked, at, hash, titles, text, ticket.parent, mine, kind ? 1 : 0, ticket.acts ? 1 : 0),
    // Their row in kept_people with their first copy, as it stands with nothing noted yet: what the copies are made again by (DUE).
    env.DB.prepare('INSERT INTO kept_people (hub, person) SELECT ?1, ?2 WHERE EXISTS (SELECT 1 FROM kept WHERE hub = ?1 AND person = ?2 AND id = ?3) ON CONFLICT (hub, person) DO NOTHING').bind(hub, person, id),
    // Larger than their share: not kept, and one from before goes rather than be shown for days. Else the ones used longest ago, past the
    // most they may keep: never one used in the last RECENT (a Home being opened now) for this one, which then waits for room. (A Home
    // larger than their share is then kept as far as it fits, not lost whole each time it is opened, as it would be in order of use.)
    // Continue Watching, Next Up and Upcoming as whole lists stay above all (wholeList). Then pages past Home go first, before any of their Home's. (A page past Home kept already changes little in size from one answer to
    // the next: the two that read all their copies run for a new one only.) Each of those two reads their copies only when they are
    // past what they may keep, by the counts kept with their row (migration 0082; PAST): under it, none would go. (No row: it reads them.)
    env.DB.prepare('DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id = ?3 AND at < ?4 AND ?5 > ?6').bind(hub, person, id, asked, bytes.byteLength, mine),
    ...(kind && had ? [] : [env.DB.prepare(`DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id IN (SELECT id FROM (SELECT id, row_number() OVER w AS n, sum(size) OVER (w ROWS UNBOUNDED PRECEDING) AS total
      FROM (SELECT k.id, k.used, k.at, k.down, octet_length(k.body) AS size, CASE WHEN k.id = ?5 THEN 1 WHEN k.used > ?6 THEN 0 ELSE 2 END AS rank, ${wholeList('k')} AS whole FROM ${PAST} WHERE k.hub = ?1 AND k.person = ?2 AND (c.person IS NULL OR NOT (c.copies <= ?3 AND c.bytes <= ?4))) WINDOW w AS (ORDER BY whole DESC, down, rank, used DESC, at DESC, id)) WHERE (n > ?3 OR total > ?4))`).bind(hub, person, COPIES, home, id, Date.now() - RECENT)]),
    // And of the pages past Home, at most DOWN_COPIES and a third of the share: whole lists first (wholeList), then this one, then the ones used last.
    ...(kind && !had ? [env.DB.prepare(`DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND down = 1 AND id IN (SELECT id FROM (SELECT id, row_number() OVER w AS n, sum(size) OVER (w ROWS UNBOUNDED PRECEDING) AS total
      FROM (SELECT k.id, k.used, k.at, octet_length(k.body) AS size, ${wholeList('k')} AS whole FROM ${PAST} WHERE k.hub = ?1 AND k.person = ?2 AND k.down = 1 AND (c.person IS NULL OR NOT (c.down_copies <= ?3 AND c.down_bytes <= ?4))) WINDOW w AS (ORDER BY whole DESC, id != ?5, used DESC, at DESC, id)) WHERE (n > ?3 OR total > ?4))`).bind(hub, person, DOWN_COPIES, down, id)] : [])];
}
/* Their server says there is no such thing (a 404, as it does of every row in some of its outages) of something kept: noted, and the
   copy stands in. Let go once it is gone for good: a library no longer among their libraries, as they answered since it was kept; or
   said again GONE later while the libraries answer. */
export const missing = (env: Env, ticket: Ticket, asked: number) => [env.DB.prepare('UPDATE kept SET gone = ?4 WHERE hub = ?1 AND person = ?2 AND id = ?3 AND gone = 0').bind(ticket.hub, ticket.person, ticket.id, asked),
  env.DB.prepare(`DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id = ?3 AND gone > 0 AND views = 0 AND ((lib = 1 AND ?5 != '' AND EXISTS (SELECT 1 FROM kept v WHERE v.hub = ?1 AND v.person = ?2 AND v.views = 1 AND v.app = kept.app AND v.ask NOT LIKE '%Limit=%' AND v.ask NOT LIKE '%StartIndex=%' AND v.setup = kept.setup AND v.at > kept.at AND instr(v.body, ?5) = 0) AND NOT EXISTS (SELECT 1 FROM kept v WHERE v.hub = ?1 AND v.person = ?2 AND v.views = 1 AND v.at > kept.at AND instr(v.body, ?5) > 0))
    OR (gone < ?4 - ?6 AND EXISTS (SELECT 1 FROM kept v WHERE v.hub = ?1 AND v.person = ?2 AND v.views = 1 AND v.setup = kept.setup AND v.at > ?4 - ?7)))`).bind(ticket.hub, ticket.person, ticket.id, asked, ticket.parent, GONE, FRESH)];
export const refuses = (status: number) => status >= 400 && status < 500 && status !== 401 && status !== 429;
/* Asked for again behind, once at a time in this running copy of the Worker, and not again for a while after a try that failed. (No
   claim in the database: two running copies asking the same at once is one more read, and a claim would cost a write each time.) */
const under = new Map<string, number>();
export function renewing(ticket: Ticket, time = Date.now()) {
  const key = `${ticket.hub}/${ticket.person}/${ticket.id}`;
  if ((under.get(key) ?? 0) > time) return null;
  if (under.size > 2000) under.clear();
  under.set(key, time + LIVES);
  return (done: boolean) => {if (done) under.delete(key); else under.set(key, Date.now() + LIVES / 2);};
}

/* ---------- asked once at a time ---------- */
/* The same request of a person's asked again while the first is on its way (Odin asks for the libraries two or three times as it
   opens, and for the newest films and shows twice): one call to their server, its answer shared (docs/dev/players.md). Never one begun
   before something of theirs moved here, as a tick could look undone. In this running copy of the Worker only. The call goes on
   if the app that asked first hangs up, and one that joins it asks on its own should it fail or take over PATIENCE from its start
   (as when the request that began it was cut off: learned:L-CF-03), and its own call is the one joined from then on. What is shared
   is their server's answer as it came, so each app's own sign-in and address go into its own (front.ts). A search's call for its
   titles is shared the same way (search.ts, hydrated). */
export interface Reached<L> {live: L; upstream: Response}
interface Held {live: unknown; status: number; headers: [string, string][]; text: string}
const flying = new Map<string, {began: number; answer: Promise<Held>}>(), BODILESS = new Set([204, 205, 304]);
export function together<L>(ticket: Pick<Ticket, 'hub' | 'person' | 'setup' | 'id'>, go: () => Promise<Reached<L>>, behind: (work: Promise<unknown>) => void): {reaching: Promise<Reached<L>>; joined: boolean} {
  const key = `${ticket.hub}/${ticket.person}/${ticket.setup}/${ticket.id}`, had = flying.get(key);
  const open = (held: Held): Reached<L> => ({live: held.live as L, upstream: new Response(BODILESS.has(held.status) ? null : held.text, {status: held.status, headers: held.headers})});
  const mine = () => {
    const answer: Promise<Held> = go().then(async ({live, upstream}) => ({live, status: upstream.status, headers: [...upstream.headers].filter(([name]) => !/^content-(encoding|length)$/i.test(name)), text: await upstream.text()}));
    if (flying.size > 2000) flying.clear();
    flying.set(key, {began: Date.now(), answer});
    behind(answer.then(() => undefined, () => undefined).finally(() => {if (flying.get(key)?.answer === answer) flying.delete(key);}));
    return answer;
  };
  const time = Date.now();
  if (had && time - had.began < PATIENCE && had.began > (movedHere.get(`${ticket.hub}/${ticket.person}`)?.at ?? 0)) {
    // (Its answer is opened anew for each request that joins it: an answer's body is read once.)
    return {joined: true, reaching: borrowed(had.answer, had.began + PATIENCE - time).then(held => {
      if (held) return open(held.value);
      if (flying.get(key) === had) flying.delete(key);
      return mine().then(open);
    })};
  }
  return {joined: false, reaching: mine().then(open)};
}

/* ---------- where a list ends ---------- */
/* AIOMetadata (4.2.3, listTotal; learned:L-AM-01) counts a list (TotalRecordCount) as "one more page" on every page but the one it ends on, which
   says exactly where it ends; and reads Limit=0, a count alone, as 1, so counts anything longer as 2 unless it knows the length.
   An app that pages until a page comes back empty (Strand) asks once more past the end. Where a list ends, as their server said,
   is remembered ENDS long in this running copy of the Worker, by person, setup, app and list (the request but for which page and
   what each title carries, which AIOMetadata does not list by): a page past it is answered at once, and a count that says only that
   more follow says where it ends. Not their own lists (they are asked for as ever), not once something of theirs moved here (a tick
   can take a title out of a row), never from an empty page; a page that says otherwise wins. Read only where it can matter: a
   count that says more follow, with nothing remembered, is passed on unread. */
const ENDS = 10 * 60_000, PAGING = /^(startindex|limit|enabletotalrecordcount|fields|enableimages|enableimagetypes|imagetypes|imagetypelimit|enableuserdata)$/i;
const ends = new Map<string, {end: number; at: number}>();
const listOf = (ticket: Ticket) => {const [path, query = ''] = ticket.ask.split('?'); return `${ticket.hub}/${ticket.person}/${ticket.setup}/${ticket.app}\n${path}?${query.split('&').filter(pair => !PAGING.test(pair.split('=')[0])).join('&')}`;};
// A list of titles (not the libraries, not their own lists); and the page asked for, as AIOMetadata reads it (more than 100 is 50).
const paged = (ticket: Ticket) => ticket.ask.split('?')[0] === '/Items' && !ticket.views && !ticket.own && !ticket.kind;
function pageOf(ticket: Ticket) {
  const query = [...new URLSearchParams(ticket.ask.split('?')[1] ?? '')], get = (name: string) => query.find(([key]) => key.toLowerCase() === name)?.[1];
  const asked = Math.min(Math.max(1, Number(get('limit') ?? 100)), 500);
  return {start: Number(get('startindex') ?? 0), size: asked > 100 ? 50 : asked};
}
function endOf(ticket: Ticket, time: number) {
  const key = listOf(ticket), had = ends.get(key);
  if (had && (time - had.at > ENDS || had.at <= (movedHere.get(`${ticket.hub}/${ticket.person}`)?.at ?? 0))) {ends.delete(key); return null;}
  return had?.end ?? null;
}
/* A page past where its list ends, as it is answered; null: one to ask for. */
export function pastEnd(ticket: Ticket, time = Date.now()) {
  if (!paged(ticket)) return null;
  const {start} = pageOf(ticket), end = endOf(ticket, time);
  return end !== null && start >= end ? JSON.stringify({Items: [], TotalRecordCount: end, StartIndex: start}) : null;
}
/* A page as the app gets it (fresh or a copy): where its list ends learnt from it, or its count made that. */
export function ended(ticket: Ticket, text: string, time = Date.now()) {
  if (!paged(ticket)) return text;
  const at = text.lastIndexOf('"TotalRecordCount":'), said = at < 0 ? null : /^"TotalRecordCount":(\d+)/.exec(text.slice(at, at + 40));
  if (!said) return text;
  const total = Number(said[1]), {start, size} = pageOf(ticket), end = endOf(ticket, time);
  if (total === end || (end === null && total > start + size)) return text;
  let count: number;
  try {const items = (JSON.parse(text) as {Items?: unknown}).Items; if (!Array.isArray(items)) return text; count = items.length;} catch {return text;}
  if (count && total === start + count) {
    if (ends.size > 5000) ends.clear();
    ends.set(listOf(ticket), {end: total, at: time}); return text;
  }
  if (end === null || total <= start + count) return text;
  // Longer than it was: what is remembered is let go.
  if (end < start + count) {ends.delete(listOf(ticket)); return text;}
  return text.slice(0, at) + `"TotalRecordCount":${end}` + text.slice(at + said[0].length);
}

/* ---------- their empty rows ---------- */
/* A list of their libraries (`views`: UserViews, or /Items with no library), from a copy or as their server gave it, leaves out
   any of their own rows the hub serves (rows.ts, ownCatalog) whose first page last came back empty from a whole read (rows.ts,
   EMPTY, read with the copy: look), and its count says so: a library with nothing in it is an empty tile or row in every app. By
   hub and person, as noted; nothing is left out of anything else, nor any row of everybody's, nor when the notes could not be
   read. What is kept is the whole answer, so a row is back as soon as its note goes.
   An app never asks for a library it cannot see, so a note over FRESH old of one left out is looked at again behind: `again`
   is handed RECHECK at most an answer (each one once a minute at most here), for the hub to answer that row again itself
   (rows.ts, recheck), which notes it anew or lets the note go; a row that has filled is there at the next list of libraries. */
const RECHECK = 2, checking = new Map<string, number>();
export async function shown(ticket: Ticket, was: Look | null, text: string, again: (catalogs: string[]) => void, time = Date.now()): Promise<string> {
  if (!ticket.views || !was?.empty) return text;
  let notes: Record<string, unknown>, page: {Items?: unknown; TotalRecordCount?: unknown};
  try {notes = JSON.parse(was.empty); page = JSON.parse(text);} catch {return text;}
  if (!Array.isArray(page.Items)) return text;
  const views = new Map<string, {at: string; when: number}>();
  for (const [at, when] of Object.entries(notes)) {
    const [type, id] = at.split('/');
    if (typeof when === 'number' && id && ownCatalog(type, id)) views.set(await viewId(type, customId({type: type as 'all', id})), {at, when});
  }
  const left: {at: string; when: number}[] = [], items = (page.Items as {Id?: unknown}[]).filter(item => {const note = typeof item?.Id === 'string' ? views.get(bareId(item.Id)) : undefined; if (note) left.push(note); return !note;});
  if (!left.length) return text;
  page.Items = items;
  if (typeof page.TotalRecordCount === 'number') page.TotalRecordCount = Math.max(0, page.TotalRecordCount - left.length);
  const due = left.filter(note => time - note.when * 1000 > FRESH && (checking.get(`${ticket.hub}/${ticket.person}/${note.at}`) ?? 0) <= time).slice(0, RECHECK);
  if (checking.size > 2000) checking.clear();
  for (const note of due) checking.set(`${ticket.hub}/${ticket.person}/${note.at}`, time + LIVES);
  if (due.length) again(due.map(note => note.at));
  return JSON.stringify(page);
}

/* ---------- what empties it ---------- */
// Someone's line, for a person (or the hub, '') that is still here: a request answered as they are removed leaves none behind.
// (`also`: another field set to the same.)
const line = (field: string, also = '') => `INSERT INTO kept_people (hub, person, ${field}${also && `, ${also}`}) SELECT ?1, ?2, ?3${also && ', ?3'} WHERE EXISTS (SELECT 1 FROM hubs WHERE id = ?1) AND (?2 = '' OR EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2)) ON CONFLICT (hub, person) DO UPDATE SET ${field} = max(kept_people.${field}, excluded.${field})${also && `, ${also} = max(kept_people.${also}, excluded.${also})`}`;
/* Something of theirs moved (see the top). It changed their history too (`changed`: the copy of it kept here, history.ts, is due). */
export const moved = (env: Env, hub: string, person: string, at = Date.now()) => env.DB.prepare(line('moved', 'changed')).bind(hub, person, at);
/* Their setup was saved. AIOMetadata may answer by the old one for half a minute (it keeps a setup that long, each running copy of it),
   so for SETTLE nothing it says is kept at all. (Not a change of their history: For you saves setups every day.) */
export const saved = (env: Env, hub: string, person: string, at = Date.now()) => [env.DB.prepare(line('moved')).bind(hub, person, at), env.DB.prepare(line('void')).bind(hub, person, at + SETTLE)];
/* What moved, as this running copy of the Worker knows it, whether or not it could be written: the last time, and the write of it. And
   until when no copy is answered from at once here: a write failed, so what other running copies noted may be missing. */
const movedHere = new Map<string, {at: number; write: Promise<unknown>; wrote: number}>();
let deadUntil = 0, wroteAt = 0;
export {wrote};
export const unwritten = () => {deadUntil = Date.now() + DEAD;};
const wrote = () => {wroteAt = Date.now();};
/* Whether a copy may be used at once here: writes are taken. Another running copy may have failed to note something moved; this one
   finds out by writing (one row) when it has written nothing for PROBE. (The Cache API, to tell every copy, does nothing on a
   workers.dev address; a running copy can learn only by trying.) */
const PROBE = 5 * 60_000;
export async function writable(env: Env, hub: string, time = Date.now()) {
  if (time < deadUntil) return false;
  if (time - wroteAt < PROBE) return true;
  const tried = await Promise.race([env.DB.prepare(line('stood')).bind(hub, '', 0).run().then(() => true, () => false), new Promise<boolean>(done => setTimeout(() => done(false), WAIT))]);
  if (tried) wroteAt = time; else deadUntil = time + DEAD;
  return tried;
}
/* Something of theirs moved, from an app: written once a second at most. A request within that second waits for the write another
   began WAIT at most (borrowed, util.ts: that request may have been cut off, learned:L-CF-03); should it fail or not come by then,
   the next change writes again. */
export async function movedNow(env: Env, hub: string, person: string, time = Date.now()) {
  const key = `${hub}/${person}`, had = movedHere.get(key);
  if (had && time - had.wrote < 1000) {had.at = time; if (!await borrowed(had.write, WAIT)) had.wrote = 0; return;}
  if (movedHere.size > 5000) movedHere.clear();
  const write = moved(env, hub, person, time).run().then(wrote).catch(error => {unwritten(); const here = movedHere.get(key); if (here) here.wrote = 0; throw error;});
  movedHere.set(key, {at: time, write, wrote: time});
  return write;
}
/* While something plays, at most once a minute (a copy of the Worker): an app that is closed never says it stopped. Not while it stands
   still: paused, or left open. */
const told = new Map<string, number>(), spots = new Map<string, string>();
export function playing(env: Env, hub: string, person: string, device: string, text: string, time = Date.now()) {
  const key = `${hub}/${person}`, where = `${key}/${device}`;
  let spot = '';
  try {const report = JSON.parse(text) as {PositionTicks?: unknown}; spot = `${reportedId(report)} ${Math.floor((Number(report.PositionTicks) || 0) / 1e7)}`;} catch {spot = '';}
  // (By device: two players standing still are two things standing still.)
  if (spot && spots.get(where) === spot) return null;
  if (spots.size > 2000) spots.clear();
  spots.set(where, spot);
  if (time - (told.get(key) ?? 0) < LIVES) return null;
  if (told.size > 2000) told.clear();
  told.set(key, time); return movedNow(env, hub, person, time);
}
/* Every copy of someone's, or of everyone's in the hub, gone, with any under way. */
export const voided = (env: Env, hub: string, person = '') => [person ? env.DB.prepare('DELETE FROM kept WHERE hub = ? AND person = ?').bind(hub, person) : env.DB.prepare('DELETE FROM kept WHERE hub = ?').bind(hub),
  env.DB.prepare(line('void')).bind(hub, person, Date.now())];
/* A copy stood in for the server: noted for the Servers card, at most once a minute (a copy of the Worker). */
const noted = new Map<string, number>();
export function stood(env: Env, hub: string) {
  const time = Date.now();
  if (time - (noted.get(hub) ?? 0) < LIVES) return null;
  if (noted.size > 2000) noted.clear();
  noted.set(hub, time); return env.DB.prepare(line('stood')).bind(hub, '', now()).run();
}
/* A page past Home stood in: noted for the Servers card as `opened`, the same way. */
const openedAt = new Map<string, number>();
export function stoodPage(env: Env, hub: string) {
  const time = Date.now();
  if (time - (openedAt.get(hub) ?? 0) < LIVES) return null;
  if (openedAt.size > 2000) openedAt.clear();
  openedAt.set(hub, time); return env.DB.prepare(line('opened')).bind(hub, '', now()).run();
}
/* A page past Home as it stands in: where they got to in each title the hub heard them play since the copy was made (`at`), from the
   hub's own record (plays: the last report through the hub, noted at least once a minute while playing); a title finished by the one
   line is watched (FINISHED_AT of its listed length, or NEAR_END of the furthest any report of a longer file reached: learned:D-MK-1;
   it was 100% before, so a title left at 95% stood in as still under way), and keeps its place where it was left well before its end
   (learned:D-MK-2; finished.ts, spotAfter), as their server has it. Nothing else of it is changed: a title begun since is not added, nor is anything done outside the hub's apps. */
export async function resumed(env: Env, ticket: Pick<Ticket, 'hub' | 'person'>, body: string, at: number): Promise<string> {
  const plays = (await env.DB.prepare('SELECT item, position, duration, over, updated FROM plays WHERE hub = ? AND person = ? AND updated * 1000 > ?').bind(ticket.hub, ticket.person, at).all<{item: string; position: number; duration: number; over: number; updated: number}>()).results;
  if (!plays.length) return body;
  const heard = new Map(plays.map(play => [bareId(play.item), play]));
  let page: {Items?: unknown} | Record<string, unknown>;
  try {page = JSON.parse(body);} catch {return body;}
  const items = (Array.isArray(page) ? page : Array.isArray((page as {Items?: unknown}).Items) ? (page as {Items: unknown[]}).Items : [page]) as Record<string, unknown>[];
  let changed = false;
  for (const item of items) {
    const play = item && typeof item.Id === 'string' ? heard.get(bareId(item.Id)) : undefined;
    if (!play) continue;
    const done = play.over ? play.position >= play.over * NEAR_END : play.duration > 0 && play.position >= play.duration * FINISHED_AT, data = {...(item.UserData && typeof item.UserData === 'object' ? item.UserData as Record<string, unknown> : {})};
    const spot = done ? await spotAfter(env, play.item, play.position, play.over || play.duration) : play.position;
    data.PlaybackPositionTicks = spot * 1e7;
    if (done) data.Played = true;
    if (play.duration > 0 && (!done || spot)) data.PlayedPercentage = Math.min(100, spot / play.duration * 100); else delete data.PlayedPercentage;
    data.LastPlayedDate = new Date(play.updated * 1000).toISOString(); item.UserData = data; changed = true;
  }
  return changed ? JSON.stringify(page) : body;
}
/* The site's stand-ins (approws.ts; learned:D-HM-4): a person's Continue Watching, Next Up and Upcoming as their apps last got them, for
   the site to show when their server can't be read just then. Of each list as a whole (never one show's Next Up, one season's, one
   library's, nor a page past the first), the newest copy their apps' own asks left, of those made in the last hour of it the one
   with the most titles (an app may ask for only a few): one that could stand in for an app now (made by this version under the setup
   and content limit they have now, within AGE, not let go: standIn), with where they got to brought up to the hub's own record
   (resumed). `at`: when it was asked for. Read only; nothing here is written. */
export type SiteList = 'resume' | 'nextup' | 'upcoming';
export async function keptLists(env: Env, hub: string, person: string, time = Date.now()): Promise<Partial<Record<SiteList, {body: string; at: number}>>> {
  const which = "CASE WHEN k.ask LIKE '/UserItems/Resume%' THEN 'resume' WHEN k.ask LIKE '/Shows/NextUp%' THEN 'nextup' ELSE 'upcoming' END";
  const rows = (await env.DB.prepare(`SELECT which, body, at FROM (SELECT which, body, at, row_number() OVER (PARTITION BY which ORDER BY at > newest - 3600000 DESC, titles DESC, at DESC) AS n
    FROM (SELECT ${which} AS which, k.body, k.at, k.titles, max(k.at) OVER (PARTITION BY ${which}) AS newest
      FROM kept k JOIN people p ON p.hub = k.hub AND p.id = k.person JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
      WHERE k.hub = ?1 AND k.person = ?2 AND ${wholeList('k')}
        AND k.v = ?3 AND k.setup = ${SETUP} AND k.lim = ${LIMIT} AND k.at > ?4 AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= k.at))) WHERE n = 1`)
    .bind(hub, person, RECIPE, time - AGE).all<{which: SiteList; body: string; at: number}>()).results;
  const out: Partial<Record<SiteList, {body: string; at: number}>> = {};
  for (const row of rows) out[row.which] = {body: row.which === 'upcoming' ? row.body : await resumed(env, {hub, person}, row.body, row.at), at: row.at};
  return out;
}
/* The tests change the database behind the Worker's back (tests/entry.ts). */
export const forgetKept = () => {keepers.clear(); under.clear(); checking.clear(); told.clear(); spots.clear(); noted.clear(); openedAt.clear(); movedHere.clear(); flying.clear(); ends.clear(); deadUntil = 0; wroteAt = 0;};

/* ---------- made again behind: a cron step ---------- */
/* Whose copies are due: something of theirs moved, or their setup was saved, since they were last made again (kept_people.made,
   .setup), it has been quiet for QUIET, and an app of theirs used one in the last USED that is to be made again (EVERY): after a
   setup saved (or their copies let go, `void`), any; after something they did alone, only one that follows what they do (`acts`),
   unless their Watched titles leaves watched titles out everywhere. So a play makes again their Recommended and For you rows, not
   Trending or the folders, which go on being asked for again behind as they age. Read from kept_people, never every person: everyone
   with a copy has a row there (keep writes it with the copy, and prune lets it go only with the last of them), and a row as it is first
   written (made 0, setup '') is due, as no row at all was before. */
const QUIET = NODES.kept.edges.find(edge => edge.on === 'played')!.after! * 1000, BACK = 1_800_000, TRIES = 3, USED = 2 * 86_400_000, EACH = 24, CALLS = NODES.kept.calls, AT_ONCE = 5;
const EVERY = `(m.setup != ${SETUP} OR m.void > m.made OR ${HIDES})`;
const DUE = `FROM kept_people m CROSS JOIN secrets s ON s.hub = m.hub AND s.owner = m.person AND s.kind = 'aiom' CROSS JOIN people p ON p.hub = m.hub AND p.id = m.person JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp
  WHERE (m.moved > m.made OR m.setup != ${SETUP}) AND NOT ${pausedSql('p', 'g')} AND m.moved < ?1 AND m.again < ?1 + ${QUIET} AND EXISTS (SELECT 1 FROM kept k WHERE k.hub = p.hub AND k.person = p.id AND k.down = 0 AND k.used > ?2 AND (k.acts = 1 OR ${EVERY}))`;
export const dueQuery = (env: Env, hub: string, time = Date.now()) => env.DB.prepare(`SELECT (SELECT max(made) FROM kept_people WHERE hub = ?3) AS made, (SELECT stood FROM kept_people WHERE hub = ?3 AND person = '') AS stood, (SELECT opened FROM kept_people WHERE hub = ?3 AND person = '') AS opened, (SELECT count(*) ${DUE} AND m.hub = ?3) AS due`).bind(time - QUIET, time - USED, hub);
/* Copies past their age go, whosever they are, once an hour (the first run of it, every minute or every five: `every`): in every run of
   the cron, whatever else it has to do. */
export async function prune(env: Env, at: number, every = FIVE_MINUTES) {
  if (!firstIn(at, 3_600_000, every)) return;
  const old = Date.now() - AGE;
  await env.DB.batch([env.DB.prepare('DELETE FROM kept WHERE at < ?1 OR used < ?1').bind(old),
    // What moved of someone long since: nothing to go by any more, once no copy of theirs is left (one left is made again by it: DUE).
    env.DB.prepare("DELETE FROM kept_people WHERE person != '' AND max(moved, made, void, again) < ? AND NOT EXISTS (SELECT 1 FROM kept k WHERE k.hub = kept_people.hub AND k.person = kept_people.person)").bind(old),
    // A new pick's note never made ahead (remake, PICKED): nothing to go by any more.
    env.DB.prepare('DELETE FROM rows_cache WHERE kind = ? AND at < ?').bind(PICKED, Math.floor(old / 1000)),
    // The whole site past SITE: the ones used longest ago, whosever. Looked at only once it is past (everyone's bytes, kept with their
    // rows: migration 0082), not by reading every copy each hour.
    env.DB.prepare('DELETE FROM kept WHERE rowid IN (SELECT rowid FROM (SELECT rowid, sum(size) OVER (ORDER BY used DESC, rowid ROWS UNBOUNDED PRECEDING) AS total FROM (SELECT k.rowid AS rowid, k.used AS used, octet_length(k.body) AS size FROM (SELECT coalesce(sum(bytes), 0) AS bytes FROM kept_people) g CROSS JOIN kept k WHERE g.bytes > ?1)) WHERE total > ?1)').bind(siteOf(env))]);
}
/* ---------- a new pick's row, made ahead ---------- */
/* A For you or Right now place picked anew (foryou.ts, pickFor) is another catalog in their setup, so another library to their apps,
   under an id no app has asked for yet: made again behind (remake) only redoes what an app asked for, so its first open would wait for
   their server. So the pick notes, by hub and person (rows_cache, PICKED: `from`, the libraries its places were; `to`, by place, what
   they are now), and once the pick's setup is saved and has settled (saved, then QUIET: the person is due) remake makes those first:
   each as the same app asked for a library it replaced, with the new one in its place, SHAPES of an app's at most. A later pick
   before then adds to the note (json_patch); remake lets it go once it made theirs, and prune after AGE. Nothing of the pick waits on it. */
export const PICKED = 'kept_picked';
const SHAPES = 2, AHEAD = 6;
export async function picked(env: Env, hub: string, person: string, was: Record<string, {id: string; type: string} | null>, now_: Record<string, {id: string; type: string} | null>): Promise<D1PreparedStatement | null> {
  const from: Record<string, 1> = {}, to: Record<string, string> = {};
  for (const [place, after] of Object.entries(now_)) {
    const before = was[place];
    if (!after || (before && before.id === after.id && before.type === after.type)) continue;
    if (before) from[dashed(await viewId(before.type, before.id))] = 1;
    to[place] = dashed(await viewId(after.type, after.id));
  }
  if (!Object.keys(to).length) return null;
  return env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = json_patch(rows_cache.items, excluded.items)')
    .bind(hub, person, PICKED, now(), JSON.stringify({from, to}));
}
interface Remade {id: string; ask: string; app: string; views: number; same: number; at: number; hash: string; titles: number; doubt: number; used: number}
/* The requests a note asks for (above): for each library now in a place, the requests their apps made of the ones replaced (`rows`,
   what remake would ask again), with the new one where the old one was; none already kept. Each is kept as last used when the one it
   replaced was (`used`), never now: an app that has not opened them stays as unused as it was, so after two days of that nothing of
   theirs is made again or ahead (DUE, USED), whatever is picked for them. */
async function ahead(note: string | null, rows: Remade[]): Promise<Remade[]> {
  let read: {from?: Record<string, number>; to?: Record<string, string>} = {};
  try {read = JSON.parse(note ?? '{}');} catch {/* nothing to make */}
  const froms = Object.keys(read.from ?? {}), tos = [...new Set(Object.values(read.to ?? {}))].filter(id => !froms.includes(id)), shapes = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const old = froms.find(id => row.ask.includes(`ParentId=${id}`)), mine = shapes.get(row.app) ?? new Map<string, number>(), shape = old && row.ask.replace(`ParentId=${old}`, 'ParentId=\u0000');
    if (!shape || row.views || (mine.size >= SHAPES && !mine.has(shape))) continue;
    mine.set(shape, Math.max(mine.get(shape) ?? 0, row.used)); shapes.set(row.app, mine);
  }
  const out: Remade[] = [];
  for (const id of tos) for (const [app, asks] of shapes) for (const [shape, used] of asks) {
    const ask = shape.replace('\u0000', id), key = (await sha(`${app}\n${ask}`)).slice(0, 32);
    if (!rows.some(row => row.id === key) && !out.some(row => row.id === key)) out.push({id: key, ask, app, views: 0, same: 0, at: 0, hash: '', titles: 0, doubt: 0, used});
  }
  return out;
}
export async function remake(env: Env): Promise<boolean> {
  const time = Date.now();
  if (!keeping(env)) return false;
  // Someone with a new pick to make ahead first (PICKED), then whoever was made again longest ago.
  const people = (await env.DB.prepare(`SELECT p.hub, p.id AS person, p.jf, ${SETUP} AS setup, ${LIMIT} AS lim, ${EVERY} AS every, json_extract(h.data, '$.hostUrl') AS host, v.value AS via, n.items AS picked, n.at AS pickedAt
    ${DUE.replace('LEFT JOIN groups', `JOIN secrets v ON v.hub = p.hub AND v.owner = p.id AND v.kind = 'upstream-aiom' LEFT JOIN rows_cache n ON n.hub = p.hub AND n.person = p.id AND n.kind = '${PICKED}' LEFT JOIN groups`)} ORDER BY n.items IS NULL, coalesce(m.made, 0) LIMIT 8`)
    .bind(time - QUIET, time - USED).all<{hub: string; person: string; jf: string; setup: string; lim: string; every: number; host: string | null; via: string; picked: string | null; pickedAt: number | null}>()).results;
  let calls = 0, worked = false;
  for (const who of people) {
    if (calls + EACH > CALLS && calls) break;
    const {hub, person, setup, lim} = who, start = Date.now(), streams = who.host || env.UP_ORIGIN, done = env.DB.prepare('INSERT INTO kept_people (hub, person, made, setup) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2) ON CONFLICT (hub, person) DO UPDATE SET made = excluded.made, setup = excluded.setup').bind(hub, person, start, setup);
    const via = await unseal<{auth?: string; base?: string}>(env, `${hub}/${person}/upstream-aiom`, who.via), auth = via?.auth ? JSON.parse(via.auth) as {AccessToken: string; User: {Id: string}} : null;
    // Only those that follow what they do, unless every copy is due (EVERY).
    const had = (await env.DB.prepare("SELECT id, ask, app, views, setup = ?4 AND lim = ?5 AND v = ?6 AS same, at, hash, titles, doubt, used FROM kept WHERE hub = ?1 AND person = ?2 AND own = 0 AND down = 0 AND used > ?3 AND ask NOT LIKE '%StartIndex=%' AND (acts = 1 OR ?8 = 1) ORDER BY used DESC LIMIT ?7")
      .bind(hub, person, time - USED, setup, lim, RECIPE, EACH, who.every ? 1 : 0).all<Remade>()).results;
    // A new pick's rows first: AHEAD at most, beside the EACH made again (so within a run's CALLS).
    const rows = who.picked ? [...(await ahead(who.picked, had)).slice(0, AHEAD), ...had] : had;
    const server = auth && via?.base && rows.length ? await serverIdFor({...env, UP_ORIGIN: streams}, hub) : '';
    // Not signed in there (an app's next request does it), or nothing to make: looked at again when something moves.
    if (!auth || !via?.base || !server) {await done.run(); continue;}
    const seat = {base: via.base, upId: auth.User.Id, up: auth.AccessToken}, later = env.DB.prepare(line('again')).bind(hub, person, start + BACK), writes: D1PreparedStatement[] = [];
    let failed = 0, came = 0, refused = false;
    await inTurn(rows.map(row => async () => {
      // A row that does not answer is that row's; three and nothing yet, and it is their server's.
      if (refused || (!came && failed >= TRIES)) return;
      const [app, tv] = row.app.split('|'), asked = Date.now(), parent = /[?&]ParentId=([0-9a-f-]{36})/.exec(row.ask)?.[1] ?? '', ticket: Ticket = {hub, person, setup, id: row.id, ask: row.ask, app: row.app, parent, own: false, acts: await acting(parent, !!row.views, false, ''), views: !!row.views, deep: false, kind: ''}; calls++;
      try {
        const got = await fetch(seat.base + row.ask.replace(`ParentId=${ME}`, `ParentId=${encodeURIComponent(seat.upId)}`), {headers: {accept: 'application/json', authorization: `MediaBrowser Client="${app.replace(/[^a-z0-9 ._+()-]/g, '')}", Device="${tv ? 'Apple TV' : 'AIOHub'}", DeviceId="hub-${who.jf}", Version="1", Token="${seat.up}"`}, signal: AbortSignal.timeout(PATIENCE)});
        if (got.status === 401) {refused = true; await got.body?.cancel(); return;}
        if (failing(got)) {failed++; await got.body?.cancel(); if (refuses(got.status)) writes.push(...missing(env, ticket, asked)); return;}
        const text = bared(await got.text(), ticket, seat, server, streams); came++;
        // (A row made ahead has nothing kept yet: `had` only brings its `used` along, ahead.)
        writes.push(...await keep(env, ticket, {setup, lim, had: {...row, gone: 0, moved: 0}, same: !!row.same, body: null, stands: false, behind: false, empty: null}, asked, text, false));
      } catch {failed++;}
    }), AT_ONCE);
    // Nothing of theirs answered: they are passed over for a while, and the run goes on to the next.
    writes.push(failed && !came ? later : done);
    // Their new pick's rows made (or nothing of theirs to make them from): the note goes, unless a later pick added to it meanwhile.
    if (who.picked && !(failed && !came)) writes.push(env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND at <= ?').bind(hub, person, PICKED, who.pickedAt ?? 0));
    for (let n = 0; n < writes.length; n += 8) await env.DB.batch(writes.slice(n, n + 8));
    worked ||= calls > 0;
  }
  return worked;
}
/* Whether a server's answer to one of these requests is no answer: anything but a 200 of JSON, or a sign-in refused (which is made anew). */
export const failing = (answer: Response) => answer.status === 200 ? !(answer.headers.get('content-type') ?? '').includes('json') : answer.status !== 401;
