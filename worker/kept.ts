/* Kept copies: what a person's Home is made of, answered at once from the last good answer their own AIOMetadata setup gave, and
   asked for again behind (docs/flows.md, 1). For an app signed in to such a setup, and only for the requests a Home is made of
   (ticketOf): the libraries, a library's or a folder's titles, all films and shows, the newest of a library, what's coming up.
   Never a search, Continue Watching, Next Up, anything filtered by watched or favourite, a title, a season, an episode, a stream.

   - The copy: one a person and request (the hub, the person, the request as AIOMetadata reads it, the app's name, as AIOMetadata
     answers some apps differently by it). Kept with the marks BASE and PERSON where the hub's address and the person's id go, so
     it holds no setup's id or address and no sign-in, and is right whatever the hub's address becomes. An answer that still holds
     any of those is not kept.
   - Used at once: while it is under AGE old, was made by this version (RECIPE) under the setup and content limit they have now, and
     nothing of theirs moved since (below). One over FRESH old is asked for again behind. Their own lists (OWN: Watchlist,
     Recently Watched, Up Next, New for you) are never answered from a copy while the server answers: they are asked for, as ever.
   - Moved: something they watched, marked, saved, dropped or otherwise changed from an app, or the hub ticked for them
     (kept_people.moved, in milliseconds). A copy asked for before that, or within SETTLE after (AIOMetadata takes up to half a
     minute to take in a tracker's change), is not used at once: the app waits for the answer, as it did before copies were kept.
   - A setup saved anew or another content limit: no copy from before is used for anything. `void`: a list no longer shared, an
     account disconnected: copies are deleted, and one asked for before that is never written.
   - Down (no answer, nothing in PATIENCE, or anything but a 200 of JSON, a 404 too: an outage of AIOMetadata's answers every row with
     one): the copy stands in, moved or not, their own lists too. A row that is really gone is let go (missing, below).
   - The database: a request waits WAIT at most to hear of a copy. While it takes no writes, what moved here is remembered, and copies only
     stand in (unwritten, below).
   - An empty answer, or fewer libraries than kept, replaces a copy only if it comes back so over a minute later (`doubt`): AIOMetadata
     answers an empty list when it cannot read its own catalogs. An empty one is never kept.
   - Made again behind (remake, the cron): after something moved or a setup was saved, once it has been quiet, the copies a person's
     apps used in the last two days. Otherwise every evening's watching and every day's picks would leave the next Home to wait.

   `at` is when the answer was asked for, so one under way when something moves is never taken for newer than it is. */
import type {Env} from './util';
import {MOUNT, hex, inTurn, now, outward, serverIdFor, sha, swap, unseal} from './util';
import {OWN_LISTS, customId} from './rows';

/* RECIPE: raised when what is kept, or how it is made from an answer, changes: a copy from before is asked for anew, never used.
   Times in milliseconds. MOST: the most bytes of one answer (a row of the database holds 2 MB, and AIOMetadata gives 50 titles
   of a list asked for in hundreds, 500 at most of all films and shows). COPIES, EACH_PERSON: the most one person may have kept, in copies
   and bytes, seen to as each is written; less when a hub has many people using it: SITE (siteOf) shared out among those who did something in
   the last AGE (kept_people). SITE is also the most the whole site keeps, seen to once an hour (prune): the database holds 500 MB. WAIT: how long a
   request waits to hear of a copy. */
export const RECIPE = 2, FRESH = 5 * 60_000, AGE = 3 * 86_400_000, SETTLE = 60_000, PATIENCE = 20_000, MOST = 1_800_000, WAIT = 1000;
const BASE = '{{aiohub:base}}', PERSON = '{{aiohub:person}}', LIVES = 60_000, COPIES = 150, EACH_PERSON = 8_000_000, GONE = 3 * 3_600_000, DEAD = 600_000, RECENT = 15 * 60_000;
export const keeping = (env: Env) => env.KEPT !== 'off';
/* SITE: the most the whole site keeps (KEPT_MB, else 300 MB of the database's 500). */
const siteOf = (env: Env) => (Number(env.KEPT_MB) > 0 ? Number(env.KEPT_MB) : 300) * 1_000_000;
const bareId = (id: string) => id.replace(/-/g, '').toLowerCase(), dashed = (id: string) => id.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');

/* ---------- which requests ---------- */
// `parent`: the library or folder asked for, '' for none. `setup`: the setup's version as the sign-in asked with was read.
// `deep`: a page past the first few (StartIndex over 200), never kept: only where its list ends is learnt from it (ended, below).
export interface Ticket {hub: string; person: string; setup: string; id: string; ask: string; app: string; parent: string; own: boolean; views: boolean; deep: boolean}
const ROUTE = /^\/(?:users\/([^/]+)\/(views|items|items\/latest)|(userviews|items|items\/latest|shows\/upcoming))$/;
const ASKS: Record<string, string> = {views: '/UserViews', userviews: '/UserViews', items: '/Items', 'items/latest': '/Items/Latest', 'shows/upcoming': '/Shows/Upcoming'};
// Said for the app's sake: AIOMetadata does not read them. (A key in the address is the sign-in.)
const ASIDE = /^(api_?key|userid|deviceid|device|client|version|playsessionid|_|t|ts|cb|nocache|cachebuster|timestamp)$|^x-/;
/* Everything a request may name besides, as the apps were seen to (docs/players.md), and what it may say there: what a Home's lists are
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
// Where the person's own id goes in a request (some apps ask for what is under it).
const ME = 'aiohub-me', DEEP = 200;
/* The id AIOMetadata gives a catalog as a library (4.2.3, addon/lib/jellyfin/idsCodec.ts: the MD5 of view|type|id, its first byte 0xb2).
   Should a later version name them otherwise, their own lists are used from copies as any other row is. */
export async function viewId(type: string, catalog: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest('MD5', new TextEncoder().encode(`view|${type}|${catalog}`))); bytes[0] = 0xb2;
  return hex(bytes);
}
/* Their own lists, as libraries: the hub's (rows.ts), and AIOMetadata's for someone whose Trakt is connected there. */
let own: Promise<Set<string>> | undefined;
const ownViews = () => own ??= Promise.all([...OWN_LISTS.map(row => viewId(row.type, customId(row))), viewId('all', 'trakt.watchlist'), viewId('series', 'trakt.upnext'), viewId('series', 'trakt.unwatched')]).then(ids => new Set(ids));
/* What AIOMetadata answers differently for (4.2.3): some apps by their name, and an Apple TV by its app's or its own. */
export const appOf = (client: {app: string; name: string}) => `${client.app.toLowerCase().replace(/[^a-z0-9 ._+()-]/g, '').trim().slice(0, 40)}${/tvos|apple ?tv/i.test(`${client.app} ${client.name}`) ? '|appletv' : ''}`;
/* The request as AIOMetadata reads it, and its id here; null for one that is only passed on. `lower`: its path, in lower case. */
export async function ticketOf(env: Env, url: URL, lower: string, seat: {hub: string; person: string; jf: string; setup: string}, client: {app: string; name: string}): Promise<Ticket | null> {
  const found = keeping(env) ? ROUTE.exec(lower) : null, whose = (id: string) => bareId(id) === bareId(seat.jf);
  if (!found || !seat.setup || (found[1] && !whose(found[1]))) return null;
  const said = new Map<string, {name: string; values: string[]}>();
  for (const [name, value] of url.searchParams) {
    const key = name.toLowerCase();
    if (key === 'userid' && value && !whose(value)) return null;
    if (!value || ASIDE.test(key)) continue;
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
    const value = NAMES[key]?.(values.join(','));
    if (value === undefined || value === null) return null;
    if (value && !(key === 'startindex' && value === '0')) pairs.push([name, value]);
  }
  const path = ASKS[found[2] ?? found[3]], recursive = said.get('recursive')?.values[0].toLowerCase() === 'true';
  pairs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const query = new URLSearchParams(pairs).toString(), ask = query ? `${path}?${query}` : path, app = appOf(client);
  return {hub: seat.hub, person: seat.person, setup: seat.setup, id: (await sha(`${app}\n${ask}`)).slice(0, 32), ask, app, parent, own: !!parent && (await ownViews()).has(bareId(parent)), views: path === '/UserViews' || (path === '/Items' && !parent && !recursive), deep: Number(said.get('startindex')?.values[0] ?? 0) > DEEP};
}

/* ---------- the copy ---------- */
/* What is kept for a request, and what decides whether it may be used: read in one go as the request comes, so it goes by what is
   so now. `body`: only of a copy that may be used at once. `stands`: the copy may stand in while the server is down. */
export interface Look {setup: string; lim: string; had: {at: number; hash: string; titles: number; doubt: number; used: number} | null; same: boolean; body: string | null; stands: boolean}
// A setup's version: the start of what the vault keeps of it, made anew (its random part) each time the setup is saved (native.ts, syncHome).
const SETUP = "substr(s.value, 4, 16)", LIMIT = "coalesce(json_extract(p.data, '$.settings.limit'), json_extract(g.data, '$.settings.limit'), json_extract(h.data, '$.defaults.limit'), 'all')";
// 'old': their setup was saved since the sign-in this is asked with was read, so an answer may be the old one's.
export async function look(env: Env, ticket: Ticket, time = Date.now()): Promise<Look | 'old' | null> {
  const row = await env.DB.prepare(`SELECT ${SETUP} AS setup, ${LIMIT} AS lim, k.setup AS was, k.lim AS under, k.v, k.at, k.hash, k.titles, k.doubt, k.used, max(coalesce(m.void, 0), coalesce(a.void, 0)) AS void,
      CASE WHEN k.own = 0 AND k.v = ?4 AND k.setup = ${SETUP} AND k.lim = ${LIMIT} AND k.at > ?5 AND k.at > max(coalesce(m.void, 0), coalesce(a.void, 0)) AND k.at > coalesce(m.moved, 0) + ?6 THEN k.body END AS body
    FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
      LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id LEFT JOIN kept_people a ON a.hub = p.hub AND a.person = '' LEFT JOIN kept k ON k.hub = p.hub AND k.person = p.id AND k.id = ?3
    WHERE p.hub = ?1 AND p.id = ?2`).bind(ticket.hub, ticket.person, ticket.id, RECIPE, time - AGE, SETTLE).first<{setup: string | null; lim: string; was: string | null; under: string; v: number; at: number; hash: string; titles: number; doubt: number; used: number; void: number; body: string | null}>();
  if (!row?.setup) return null;
  if (row.setup !== ticket.setup) return 'old';
  const same = row.was === row.setup && row.under === row.lim && row.v === RECIPE && row.at > row.void;
  return {setup: row.setup, lim: row.lim, had: row.was === null ? null : {at: row.at, hash: row.hash, titles: row.titles, doubt: row.doubt, used: row.used}, same, body: time < deadUntil || row.at <= (movedHere.get(`${ticket.hub}/${ticket.person}`)?.at ?? 0) + SETTLE ? null : row.body, stands: same && row.at > time - AGE};
}
/* A copy to stand in, if it still may as it is read (their server may have taken long not to answer). */
export const standIn = async (env: Env, ticket: Ticket, was: Look) => (await env.DB.prepare(`SELECT k.body FROM kept k JOIN people p ON p.hub = k.hub AND p.id = k.person JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
  WHERE k.hub = ?1 AND k.person = ?2 AND k.id = ?3 AND k.v = ?4 AND k.setup = ?5 AND ${SETUP} = ?5 AND k.lim = ?6 AND ${LIMIT} = ?6 AND k.at > ?7 AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= k.at)`)
  .bind(ticket.hub, ticket.person, ticket.id, RECIPE, was.setup, was.lim, Date.now() - AGE).first<{body: string}>())?.body ?? null;
/* A copy as the app gets it: exactly the bytes the answer itself would have been (front.ts). */
export const filled = (body: string, base: string, jf: string) => swap(body, [[BASE, base], [PERSON, jf]]);
/* An answer as it is kept, without the setup's id and address. null: one that is not kept at all, as it holds a sign-in, or is a
   show's seasons or episodes or a playlist (a show can be asked for under an id that does not say what it is). */
export function bared(text: string, ticket: Ticket, seat: {base: string; upId: string; up: string}, server: string, streams: string): string | null {
  if ((seat.up && text.includes(seat.up)) || text.includes('{{aiohub:') || (!ticket.ask.startsWith('/Shows/Upcoming') && /"Type":"(Season|Episode|Program|TvChannel|Playlist)"/.test(text))) return null;
  return swap(outward(swap(text, [[seat.base, BASE]]), seat.upId, PERSON, server, false), [[seat.upId, PERSON], [streams + MOUNT, BASE]]);
}

/* ---------- keeping it ---------- */
/* Whether an answer is a list, by its start: with something in it, or empty. null: something else (an error said as a 200). */
export function listed(text: string): 'some' | 'empty' | null {
  const first = /^\s*\[\s*(\S)/.exec(text)?.[1] ?? (/^\s*\{/.test(text) ? /"Items"\s*:\s*\[\s*(\S)/.exec(text)?.[1] : undefined);
  return first === '{' ? 'some' : first === ']' ? 'empty' : null;
}
/* An answer kept, as statements (none when there is nothing to do). `text`: as kept (bared), null for one that is not kept: a copy of
   that request from before then goes, as nothing would make it anew. `asked`: when it was asked for. `used`: an app asked. */
export async function keep(env: Env, ticket: Ticket, was: Look, asked: number, text: string | null, used: boolean): Promise<D1PreparedStatement[]> {
  const {hub, person, id} = ticket, {had} = was, drop = () => had ? [env.DB.prepare('DELETE FROM kept WHERE hub = ? AND person = ? AND id = ? AND at <= ?').bind(hub, person, id, asked)] : [];
  if (text === null) return drop();
  const what = listed(text), empty = what === 'empty', titles = ticket.views ? text.split('"Id":"').length - 1 : 0;
  // Not a list at all: nothing to keep, and nothing said of what is kept.
  if (!what) return [];
  if (had && was.same && (empty || titles < had.titles)) {
    if (!had.doubt) return [env.DB.prepare('UPDATE kept SET doubt = ? WHERE hub = ? AND person = ? AND id = ?').bind(asked, hub, person, id)];
    if (asked - had.doubt < LIVES) return [];
  }
  if (empty) return drop();
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength > MOST) return drop();
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).slice(0, 32), at = used ? asked : had?.used ?? asked;
  if (had && was.same && had.hash === hash) return [env.DB.prepare('UPDATE kept SET at = max(at, ?4), used = max(used, ?5), doubt = 0, gone = 0 WHERE hub = ?1 AND person = ?2 AND id = ?3 AND setup = ?6 AND lim = ?7 AND hash = ?8').bind(hub, person, id, asked, at, was.setup, was.lim, hash)];
  // Not when the setup was saved meanwhile, or a list went (void), or they left; and never over one asked for later.
  return [env.DB.prepare(`INSERT INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, doubt, body, lib) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0, ?15, ?16 != '' AND EXISTS (SELECT 1 FROM kept v WHERE v.hub = ?1 AND v.person = ?2 AND v.views = 1 AND v.app = ?5 AND v.ask NOT LIKE '%Limit=%' AND v.ask NOT LIKE '%StartIndex=%' AND instr(v.body, ?16) > 0)
      WHERE octet_length(?15) <= min(?17, ?18 / max(1, (SELECT count(*) FROM kept_people WHERE hub = ?1 AND person != '' AND max(moved, made) > ?19))) AND EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2) AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = ?1 AND s.owner = ?2 AND s.kind = 'aiom' AND ${SETUP} = ?8) AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= ?11)
      ON CONFLICT (hub, person, id) DO UPDATE SET setup = excluded.setup, lim = excluded.lim, v = excluded.v, at = excluded.at, used = max(kept.used, excluded.used), hash = excluded.hash, titles = excluded.titles, doubt = 0, body = excluded.body, lib = excluded.lib, gone = 0 WHERE excluded.at >= kept.at`)
    .bind(hub, person, id, ticket.ask, ticket.app, ticket.own ? 1 : 0, ticket.views ? 1 : 0, was.setup, was.lim, RECIPE, asked, at, hash, titles, text, ticket.parent, EACH_PERSON, siteOf(env), Date.now() - AGE),
    // Larger than their share: not kept, and one from before goes rather than be shown for days. Else the ones used longest ago, past the
    // most they may keep: never one used in the last RECENT (a Home being opened now) for this one, which then waits for room. (A Home
    // larger than their share is then kept as far as it fits, not lost whole each time it is opened, as it would be in order of use.)
    env.DB.prepare(`DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id = ?3 AND at < ?4 AND ?5 > min(?6, ?7 / max(1, (SELECT count(*) FROM kept_people WHERE hub = ?1 AND person != '' AND max(moved, made) > ?8)))`).bind(hub, person, id, asked, bytes.byteLength, EACH_PERSON, siteOf(env), Date.now() - AGE),
    env.DB.prepare(`DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id IN (SELECT id FROM (SELECT id, row_number() OVER w AS n, sum(size) OVER (w ROWS UNBOUNDED PRECEDING) AS total
      FROM (SELECT id, used, at, octet_length(body) AS size, CASE WHEN id = ?6 THEN 1 WHEN used > ?8 THEN 0 ELSE 2 END AS rank FROM kept WHERE hub = ?1 AND person = ?2) WINDOW w AS (ORDER BY rank, used DESC, at DESC, id)) WHERE (n > ?3 OR total > min(?4, ?5 / max(1, (SELECT count(*) FROM kept_people WHERE hub = ?1 AND person != '' AND max(moved, made) > ?7)))))`).bind(hub, person, COPIES, EACH_PERSON, siteOf(env), id, Date.now() - AGE, Date.now() - RECENT)];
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
   opens, and for the newest films and shows twice): one call to their server, its answer shared (docs/players.md). Never one begun
   before something of theirs moved here, as a tick could look undone. In this running copy of the Worker only. The call goes on
   if the app that asked first hangs up, and one that joins it asks on its own should it fail or take over PATIENCE. What is shared
   is their server's answer as it came, so each app's own sign-in and address go into its own (front.ts). A search's call for its
   titles is shared the same way (search.ts, hydrated). */
export interface Reached<L> {live: L; upstream: Response}
interface Held {live: unknown; status: number; headers: [string, string][]; text: string}
const flying = new Map<string, {began: number; answer: Promise<Held>}>(), BODILESS = new Set([204, 205, 304]);
export function together<L>(ticket: Pick<Ticket, 'hub' | 'person' | 'setup' | 'id'>, go: () => Promise<Reached<L>>, behind: (work: Promise<unknown>) => void): {reaching: Promise<Reached<L>>; joined: boolean} {
  const key = `${ticket.hub}/${ticket.person}/${ticket.setup}/${ticket.id}`, had = flying.get(key);
  const open = (held: Held): Reached<L> => ({live: held.live as L, upstream: new Response(BODILESS.has(held.status) ? null : held.text, {status: held.status, headers: held.headers})});
  if (had && had.began > (movedHere.get(`${ticket.hub}/${ticket.person}`)?.at ?? 0)) {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const late = new Promise<null>(done => {timer = setTimeout(() => done(null), PATIENCE);});
    return {joined: true, reaching: Promise.race([had.answer, late]).then(held => held ? open(held) : go(), () => go()).finally(() => clearTimeout(timer))};
  }
  const answer: Promise<Held> = go().then(async ({live, upstream}) => ({live, status: upstream.status, headers: [...upstream.headers].filter(([name]) => !/^content-(encoding|length)$/i.test(name)), text: await upstream.text()}));
  if (flying.size > 2000) flying.clear();
  flying.set(key, {began: Date.now(), answer});
  behind(answer.then(() => undefined, () => undefined).finally(() => {if (flying.get(key)?.answer === answer) flying.delete(key);}));
  return {joined: false, reaching: answer.then(open)};
}

/* ---------- where a list ends ---------- */
/* AIOMetadata (4.2.3, listTotal) counts a list (TotalRecordCount) as "one more page" on every page but the one it ends on, which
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
const paged = (ticket: Ticket) => ticket.ask.split('?')[0] === '/Items' && !ticket.views && !ticket.own;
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
/* Something of theirs moved, from an app: written once a second at most. */
export async function movedNow(env: Env, hub: string, person: string, time = Date.now()) {
  const key = `${hub}/${person}`, had = movedHere.get(key);
  if (had && time - had.wrote < 1000) {had.at = time; return had.write;}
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
  try {const report = JSON.parse(text) as {ItemId?: unknown; PositionTicks?: unknown}; spot = `${report.ItemId} ${Math.floor((Number(report.PositionTicks) || 0) / 1e7)}`;} catch {spot = '';}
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
/* The tests change the database behind the Worker's back (tests/entry.ts). */
export const forgetKept = () => {under.clear(); told.clear(); spots.clear(); noted.clear(); movedHere.clear(); flying.clear(); ends.clear(); deadUntil = 0; wroteAt = 0;};

/* ---------- made again behind: a cron step ---------- */
/* Whose copies are due: something of theirs moved, or their setup was saved, since they were last made again (kept_people.made,
   .setup), it has been quiet for QUIET, and an app of theirs used one in the last USED. */
const QUIET = 180_000, BACK = 1_800_000, TRIES = 3, USED = 2 * 86_400_000, EACH = 24, CALLS = 36, AT_ONCE = 5;
const DUE = `FROM people p JOIN hubs h ON h.id = p.hub JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom' LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id
  WHERE p.paused = 0 AND coalesce(json_extract(g.data, '$.paused'), 0) = 0 AND (coalesce(m.moved, 0) > coalesce(m.made, 0) OR coalesce(m.setup, '') != ${SETUP}) AND coalesce(m.moved, 0) < ?1 AND coalesce(m.again, 0) < ?1 + ${QUIET} AND EXISTS (SELECT 1 FROM kept k WHERE k.hub = p.hub AND k.person = p.id AND k.used > ?2)`;
export const dueQuery = (env: Env, hub: string, time = Date.now()) => env.DB.prepare(`SELECT (SELECT max(made) FROM kept_people WHERE hub = ?3) AS made, (SELECT stood FROM kept_people WHERE hub = ?3 AND person = '') AS stood, (SELECT count(*) ${DUE} AND p.hub = ?3) AS due`).bind(time - QUIET, time - USED, hub);
/* Copies past their age go, whosever they are, once an hour: in every run of the cron, whatever else it has to do. */
export async function prune(env: Env, at: number) {
  if (at % 3_600_000 >= 300_000) return;
  const old = Date.now() - AGE;
  await env.DB.batch([env.DB.prepare('DELETE FROM kept WHERE at < ?1 OR used < ?1').bind(old),
    // What moved of someone long since: nothing to go by any more.
    env.DB.prepare("DELETE FROM kept_people WHERE person != '' AND max(moved, made, void, again) < ?").bind(old),
    // The whole site past SITE: the ones used longest ago, whosever.
    env.DB.prepare('DELETE FROM kept WHERE rowid IN (SELECT rowid FROM (SELECT rowid, sum(size) OVER (ORDER BY used DESC, rowid ROWS UNBOUNDED PRECEDING) AS total FROM (SELECT rowid, used, octet_length(body) AS size FROM kept)) WHERE total > ?)').bind(siteOf(env))]);
}
export async function remake(env: Env): Promise<boolean> {
  const time = Date.now();
  if (!keeping(env)) return false;
  const people = (await env.DB.prepare(`SELECT p.hub, p.id AS person, p.jf, ${SETUP} AS setup, ${LIMIT} AS lim, json_extract(h.data, '$.hostUrl') AS host, v.value AS via ${DUE.replace('LEFT JOIN groups', "JOIN secrets v ON v.hub = p.hub AND v.owner = p.id AND v.kind = 'upstream-aiom' LEFT JOIN groups")} ORDER BY coalesce(m.made, 0) LIMIT 8`)
    .bind(time - QUIET, time - USED).all<{hub: string; person: string; jf: string; setup: string; lim: string; host: string | null; via: string}>()).results;
  let calls = 0, worked = false;
  for (const who of people) {
    if (calls + EACH > CALLS && calls) break;
    const {hub, person, setup, lim} = who, start = Date.now(), streams = who.host || env.UP_ORIGIN, done = env.DB.prepare('INSERT INTO kept_people (hub, person, made, setup) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2) ON CONFLICT (hub, person) DO UPDATE SET made = excluded.made, setup = excluded.setup').bind(hub, person, start, setup);
    const via = await unseal<{auth?: string; base?: string}>(env, `${hub}/${person}/upstream-aiom`, who.via), auth = via?.auth ? JSON.parse(via.auth) as {AccessToken: string; User: {Id: string}} : null;
    const rows = (await env.DB.prepare("SELECT id, ask, app, views, setup = ?4 AND lim = ?5 AND v = ?6 AS same, at, hash, titles, doubt, used FROM kept WHERE hub = ?1 AND person = ?2 AND own = 0 AND used > ?3 AND ask NOT LIKE '%StartIndex=%' ORDER BY used DESC LIMIT ?7")
      .bind(hub, person, time - USED, setup, lim, RECIPE, EACH).all<{id: string; ask: string; app: string; views: number; same: number; at: number; hash: string; titles: number; doubt: number; used: number}>()).results;
    const server = auth && via?.base && rows.length ? await serverIdFor({...env, UP_ORIGIN: streams}, hub) : '';
    // Not signed in there (an app's next request does it), or nothing to make: looked at again when something moves.
    if (!auth || !via?.base || !server) {await done.run(); continue;}
    const seat = {base: via.base, upId: auth.User.Id, up: auth.AccessToken}, later = env.DB.prepare(line('again')).bind(hub, person, start + BACK), writes: D1PreparedStatement[] = [];
    let failed = 0, came = 0, refused = false;
    await inTurn(rows.map(row => async () => {
      // A row that does not answer is that row's; three and nothing yet, and it is their server's.
      if (refused || (!came && failed >= TRIES)) return;
      const [app, tv] = row.app.split('|'), asked = Date.now(), ticket: Ticket = {hub, person, setup, id: row.id, ask: row.ask, app: row.app, parent: /[?&]ParentId=([0-9a-f-]{36})/.exec(row.ask)?.[1] ?? '', own: false, views: !!row.views, deep: false}; calls++;
      try {
        const got = await fetch(seat.base + row.ask.replace(`ParentId=${ME}`, `ParentId=${encodeURIComponent(seat.upId)}`), {headers: {accept: 'application/json', authorization: `MediaBrowser Client="${app.replace(/[^a-z0-9 ._+()-]/g, '')}", Device="${tv ? 'Apple TV' : 'AIOHub'}", DeviceId="hub-${who.jf}", Version="1", Token="${seat.up}"`}, signal: AbortSignal.timeout(PATIENCE)});
        if (got.status === 401) {refused = true; await got.body?.cancel(); return;}
        if (failing(got)) {failed++; await got.body?.cancel(); if (refuses(got.status)) writes.push(...missing(env, ticket, asked)); return;}
        const text = bared(await got.text(), ticket, seat, server, streams); came++;
        writes.push(...await keep(env, ticket, {setup, lim, had: row, same: !!row.same, body: null, stands: false}, asked, text, false));
      } catch {failed++;}
    }), AT_ONCE);
    // Nothing of theirs answered: they are passed over for a while, and the run goes on to the next.
    writes.push(failed && !came ? later : done);
    for (let n = 0; n < writes.length; n += 8) await env.DB.batch(writes.slice(n, n + 8));
    worked ||= calls > 0;
  }
  return worked;
}
/* Whether a server's answer to one of these requests is no answer: anything but a 200 of JSON, or a sign-in refused (which is made anew). */
export const failing = (answer: Response) => answer.status === 200 ? !(answer.headers.get('content-type') ?? '').includes('json') : answer.status !== 401;
