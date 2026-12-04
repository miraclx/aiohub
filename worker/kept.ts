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
   - Down (no answer, a 5xx, a 429, not JSON, or nothing in PATIENCE): the copy stands in, moved or not, their own lists too.
   - An empty answer, or fewer libraries than kept, replaces a copy only if it comes back so over a minute later (`doubt`): AIOMetadata
     answers an empty list when it cannot read its own catalogs. An empty one is never kept.
   - Made again behind (remake, the cron): after something moved or a setup was saved, once it has been quiet, the copies a person's
     apps used in the last two days. Otherwise every evening's watching and every day's picks would leave the next Home to wait.

   `at` is when the answer was asked for, so one under way when something moves is never taken for newer than it is. */
import type {Env} from './util';
import {MOUNT, hex, inTurn, now, outward, serverIdOf, sha, swap, unseal} from './util';
import {OWN_LISTS, customId} from './rows';

/* RECIPE: raised when what is kept, or how it is made from an answer, changes: a copy from before is asked for anew, never used.
   Times in milliseconds. MOST: the most bytes of one answer (a row of the database holds 2 MB, and AIOMetadata gives 50 titles
   of a list asked for in hundreds, 500 at most of all films and shows). */
export const RECIPE = 1, FRESH = 5 * 60_000, AGE = 3 * 86_400_000, SETTLE = 60_000, PATIENCE = 20_000, MOST = 1_800_000;
const BASE = '{{aiohub:base}}', PERSON = '{{aiohub:person}}', LIVES = 60_000, COPIES = 150;
export const keeping = (env: Env) => env.KEPT !== 'off';
const bareId = (id: string) => id.replace(/-/g, '').toLowerCase();

/* ---------- which requests ---------- */
export interface Ticket {hub: string; person: string; id: string; ask: string; app: string; own: boolean; views: boolean}
const ROUTE = /^\/(?:users\/([^/]+)\/(views|items|items\/latest)|(userviews|items|items\/latest|shows\/upcoming))$/;
const ASKS: Record<string, string> = {views: '/UserViews', userviews: '/UserViews', items: '/Items', 'items/latest': '/Items/Latest', 'shows/upcoming': '/Shows/Upcoming'};
// Said for the app's sake: AIOMetadata does not read them. (A key in the address is the sign-in.)
const ASIDE = /^(api_?key|userid|deviceid|device|client|version|playsessionid|_|t|ts|cb|nocache|cachebuster|timestamp)$|^x-/;
// Everything a request may name besides: what narrows, orders or shapes a list. Any other name, and the request is only passed on.
const NAMES = new Set('parentid includeitemtypes excludeitemtypes recursive startindex limit sortby sortorder fields filters enableimages enableimagetypes imagetypelimit enableuserdata enabletotalrecordcount mediatypes collapseboxsetitems groupitems includeexternalcontent presetviews includehidden genres genre genreids years officialratings tags studios studioids locationtypes excludelocationtypes ismissing isunaired isvirtualunaired isfolder'.split(' '));
const TYPES = new Set('movie series video musicvideo boxset collectionfolder folder userview'.split(' ')), FOLDERS = new Set(['isfolder', 'isnotfolder']);
const words = (value: string) => value.toLowerCase().split(',').map(word => word.trim()).filter(Boolean);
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
export const appOf = (client: {app: string; name: string}) => `${client.app.toLowerCase().slice(0, 40)}${/tvos|apple ?tv/i.test(`${client.app} ${client.name}`) ? '|appletv' : ''}`;
/* The request as AIOMetadata reads it, and its id here; null for one that is only passed on. `lower`: its path, in lower case. */
export async function ticketOf(env: Env, url: URL, lower: string, seat: {hub: string; person: string; jf: string}, client: {app: string; name: string}): Promise<Ticket | null> {
  const found = keeping(env) ? ROUTE.exec(lower) : null, whose = (id: string) => bareId(id) === bareId(seat.jf);
  if (!found || (found[1] && !whose(found[1]))) return null;
  const pairs: [string, string][] = [], of = (name: string) => pairs.filter(([key]) => key.toLowerCase() === name).map(([, value]) => value).join(',');
  for (const [name, value] of url.searchParams) {
    const key = name.toLowerCase();
    if (key === 'userid' && value && !whose(value)) return null;
    if (!value || ASIDE.test(key) || (key === 'startindex' && value === '0')) continue;
    if (!NAMES.has(key)) return null;
    // AIOMetadata reads a name with its first letter either way, and no other spelling of it.
    pairs.push([name[0].toUpperCase() + name.slice(1), value]);
  }
  if (!words(of('filters')).every(word => FOLDERS.has(word)) || !words(of('includeitemtypes')).every(word => TYPES.has(word)) || /random/i.test(of('sortby'))) return null;
  const path = ASKS[found[2] ?? found[3]], parent = bareId(of('parentid'));
  // A show, a season or a film (a packed id): never. (A show under an id that says nothing: told by its answer, `kind` below.)
  if (parent.startsWith('a1')) return null;
  pairs.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  const query = new URLSearchParams(pairs).toString(), ask = query ? `${path}?${query}` : path, app = appOf(client);
  if (ask.length > 2000) return null;
  return {hub: seat.hub, person: seat.person, id: (await sha(`${app}\n${ask}`)).slice(0, 32), ask, app, own: !!parent && (await ownViews()).has(parent), views: path === '/UserViews' || (path === '/Items' && !parent && !/true/i.test(of('recursive')))};
}

/* ---------- the copy ---------- */
/* What is kept for a request, and what decides whether it may be used: read in one go as the request comes, so it goes by what is
   so now. `body`: only of a copy that may be used at once. `stands`: the copy may stand in while the server is down. */
export interface Look {setup: string; lim: string; had: {at: number; hash: string; titles: number; doubt: number; used: number} | null; same: boolean; body: string | null; stands: boolean}
// A setup's version: the start of what the vault keeps of it, made anew (its random part) each time the setup is saved (native.ts, syncHome).
const SETUP = "substr(s.value, 4, 16)", LIMIT = "coalesce(json_extract(p.data, '$.settings.limit'), json_extract(g.data, '$.settings.limit'), json_extract(h.data, '$.defaults.limit'), 'all')";
export async function look(env: Env, ticket: Ticket, time = Date.now()): Promise<Look | null> {
  const row = await env.DB.prepare(`SELECT ${SETUP} AS setup, ${LIMIT} AS lim, k.setup AS was, k.lim AS under, k.v, k.at, k.hash, k.titles, k.doubt, k.used, max(coalesce(m.void, 0), coalesce(a.void, 0)) AS void,
      CASE WHEN k.own = 0 AND k.v = ?4 AND k.setup = ${SETUP} AND k.lim = ${LIMIT} AND k.at > ?5 AND k.at > max(coalesce(m.void, 0), coalesce(a.void, 0)) AND k.at > coalesce(m.moved, 0) + ?6 THEN k.body END AS body
    FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'
      LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id LEFT JOIN kept_people a ON a.hub = p.hub AND a.person = '' LEFT JOIN kept k ON k.hub = p.hub AND k.person = p.id AND k.id = ?3
    WHERE p.hub = ?1 AND p.id = ?2`).bind(ticket.hub, ticket.person, ticket.id, RECIPE, time - AGE, SETTLE).first<{setup: string | null; lim: string; was: string | null; under: string; v: number; at: number; hash: string; titles: number; doubt: number; used: number; void: number; body: string | null}>();
  if (!row?.setup) return null;
  const same = row.was === row.setup && row.under === row.lim && row.v === RECIPE && row.at > row.void;
  return {setup: row.setup, lim: row.lim, had: row.was === null ? null : {at: row.at, hash: row.hash, titles: row.titles, doubt: row.doubt, used: row.used}, same, body: row.body, stands: same && row.at > time - AGE};
}
/* A copy to stand in. */
export const standIn = async (env: Env, ticket: Ticket) => (await env.DB.prepare('SELECT body FROM kept WHERE hub = ? AND person = ? AND id = ?').bind(ticket.hub, ticket.person, ticket.id).first<{body: string}>())?.body ?? null;
/* A copy as the app gets it: exactly the bytes the answer itself would have been (front.ts). */
export const filled = (body: string, base: string, jf: string) => swap(body, [[BASE, base], [PERSON, jf]]);
/* An answer as it is kept, without the setup's id and address. null: one that is not kept at all, as it holds a sign-in, or is a
   show's seasons or episodes or a playlist (a show can be asked for under an id that does not say what it is). */
export function bared(text: string, ticket: Ticket, seat: {base: string; upId: string; up: string}, server: string, streams: string): string | null {
  if ((seat.up && text.includes(seat.up)) || (!ticket.ask.startsWith('/Shows/Upcoming') && /"Type":"(Season|Episode|Program|TvChannel|Playlist)"/.test(text))) return null;
  return swap(outward(swap(text, [[seat.base, BASE]]), seat.upId, PERSON, server, false), [[seat.upId, PERSON], [streams + MOUNT, BASE]]);
}

/* ---------- keeping it ---------- */
const EMPTY = /^\s*(\[\]\s*$|\{"Items":\[\])/;
/* An answer kept, as statements (none when there is nothing to do). `text`: as kept (bared), null for one that is not kept: a copy of
   that request from before then goes, as nothing would make it anew. `asked`: when it was asked for. `used`: an app asked. */
export async function keep(env: Env, ticket: Ticket, was: Look, asked: number, text: string | null, used: boolean): Promise<D1PreparedStatement[]> {
  const {hub, person, id} = ticket, {had} = was, drop = () => had ? [env.DB.prepare('DELETE FROM kept WHERE hub = ? AND person = ? AND id = ? AND at <= ?').bind(hub, person, id, asked)] : [];
  if (text === null) return drop();
  const empty = EMPTY.test(text), titles = ticket.views ? text.split('"Id":"').length - 1 : 0;
  if (had && was.same && (empty || titles < had.titles)) {
    if (!had.doubt) return [env.DB.prepare('UPDATE kept SET doubt = ? WHERE hub = ? AND person = ? AND id = ?').bind(asked, hub, person, id)];
    if (asked - had.doubt < LIVES) return [];
  }
  if (empty) return drop();
  const bytes = new TextEncoder().encode(text);
  if (bytes.byteLength > MOST) return drop();
  const hash = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).slice(0, 32), at = used ? asked : had?.used ?? asked;
  if (had && was.same && had.hash === hash) return [env.DB.prepare('UPDATE kept SET at = max(at, ?4), used = max(used, ?5), doubt = 0 WHERE hub = ?1 AND person = ?2 AND id = ?3 AND setup = ?6 AND lim = ?7').bind(hub, person, id, asked, at, was.setup, was.lim)];
  // Not when the setup was saved meanwhile, or a list went (void), or they left; and never over one asked for later.
  return [env.DB.prepare(`INSERT INTO kept (hub, person, id, ask, app, own, views, setup, lim, v, at, used, hash, titles, doubt, body) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, 0, ?15
      WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2) AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = ?1 AND s.owner = ?2 AND s.kind = 'aiom' AND ${SETUP} = ?8) AND NOT EXISTS (SELECT 1 FROM kept_people WHERE hub = ?1 AND person IN (?2, '') AND void >= ?11)
      ON CONFLICT (hub, person, id) DO UPDATE SET setup = excluded.setup, lim = excluded.lim, v = excluded.v, at = excluded.at, used = max(kept.used, excluded.used), hash = excluded.hash, titles = excluded.titles, doubt = 0, body = excluded.body WHERE excluded.at >= kept.at`)
    .bind(hub, person, id, ticket.ask, ticket.app, ticket.own ? 1 : 0, ticket.views ? 1 : 0, was.setup, was.lim, RECIPE, asked, at, hash, titles, text),
    // Now and then: the ones used longest ago, past the most one person's apps may keep.
    ...(Math.random() < 0.02 ? [env.DB.prepare('DELETE FROM kept WHERE hub = ?1 AND person = ?2 AND id NOT IN (SELECT id FROM kept WHERE hub = ?1 AND person = ?2 ORDER BY used DESC LIMIT ?3)').bind(hub, person, COPIES)] : [])];
}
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

/* ---------- what empties it ---------- */
/* Something of theirs moved (see the top). */
export const moved = (env: Env, hub: string, person: string, at = Date.now()) => env.DB.prepare('INSERT INTO kept_people (hub, person, moved) VALUES (?, ?, ?) ON CONFLICT (hub, person) DO UPDATE SET moved = max(kept_people.moved, excluded.moved)').bind(hub, person, at);
/* While something plays, at most once a minute (a copy of the Worker): an app that is closed never says it stopped. */
const told = new Map<string, number>();
export function playing(env: Env, hub: string, person: string) {
  const key = `${hub}/${person}`, time = Date.now();
  if (time - (told.get(key) ?? 0) < LIVES) return null;
  if (told.size > 2000) told.clear();
  told.set(key, time); return moved(env, hub, person, time).run();
}
/* Every copy of someone's, or of everyone's in the hub, gone, with any under way. */
export const voided = (env: Env, hub: string, person = '') => [person ? env.DB.prepare('DELETE FROM kept WHERE hub = ? AND person = ?').bind(hub, person) : env.DB.prepare('DELETE FROM kept WHERE hub = ?').bind(hub),
  env.DB.prepare('INSERT INTO kept_people (hub, person, void) VALUES (?, ?, ?) ON CONFLICT (hub, person) DO UPDATE SET void = excluded.void').bind(hub, person, Date.now())];
/* A copy stood in for the server: noted for the Servers card, at most once a minute (a copy of the Worker). */
const noted = new Map<string, number>();
export function stood(env: Env, hub: string) {
  const time = Date.now();
  if (time - (noted.get(hub) ?? 0) < LIVES) return null;
  if (noted.size > 2000) noted.clear();
  noted.set(hub, time); return env.DB.prepare("INSERT INTO kept_people (hub, person, stood) VALUES (?, '', ?) ON CONFLICT (hub, person) DO UPDATE SET stood = excluded.stood").bind(hub, now()).run();
}
/* The tests change the database behind the Worker's back (tests/entry.ts). */
export const forgetKept = () => {under.clear(); told.clear(); noted.clear();};

/* ---------- made again behind: a cron step ---------- */
/* Whose copies are due: something of theirs moved, or their setup was saved, since they were last made again (kept_people.made,
   .setup), it has been quiet for QUIET, and an app of theirs used one in the last USED. */
const QUIET = 180_000, USED = 2 * 86_400_000, EACH = 24, CALLS = 36, AT_ONCE = 5;
const DUE = `FROM people p JOIN hubs h ON h.id = p.hub JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom' LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id
  WHERE p.paused = 0 AND coalesce(json_extract(g.data, '$.paused'), 0) = 0 AND (coalesce(m.moved, 0) > coalesce(m.made, 0) OR coalesce(m.setup, '') != ${SETUP}) AND coalesce(m.moved, 0) < ?1 AND EXISTS (SELECT 1 FROM kept k WHERE k.hub = p.hub AND k.person = p.id AND k.used > ?2)`;
export const dueQuery = (env: Env, hub: string, time = Date.now()) => env.DB.prepare(`SELECT (SELECT max(made) FROM kept_people WHERE hub = ?3) AS made, (SELECT stood FROM kept_people WHERE hub = ?3 AND person = '') AS stood, (SELECT count(*) ${DUE} AND p.hub = ?3) AS due`).bind(time - QUIET, time - USED, hub);
export async function remake(env: Env, at: number): Promise<boolean> {
  const time = Date.now();
  // Once an hour: copies past their age go, whosever they are.
  if (at % 3_600_000 < 300_000) await env.DB.prepare('DELETE FROM kept WHERE at < ?').bind(time - AGE).run();
  if (!keeping(env)) return false;
  const people = (await env.DB.prepare(`SELECT p.hub, p.id AS person, p.jf, ${SETUP} AS setup, ${LIMIT} AS lim, json_extract(h.data, '$.hostUrl') AS host, v.value AS via ${DUE.replace('LEFT JOIN groups', "JOIN secrets v ON v.hub = p.hub AND v.owner = p.id AND v.kind = 'upstream-aiom' LEFT JOIN groups")} ORDER BY coalesce(m.made, 0) LIMIT 8`)
    .bind(time - QUIET, time - USED).all<{hub: string; person: string; jf: string; setup: string; lim: string; host: string | null; via: string}>()).results;
  let calls = 0, worked = false;
  for (const who of people) {
    if (calls + EACH > CALLS && calls) break;
    const {hub, person, setup, lim} = who, start = Date.now(), streams = who.host || env.UP_ORIGIN, done = env.DB.prepare('INSERT INTO kept_people (hub, person, made, setup) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (hub, person) DO UPDATE SET made = excluded.made, setup = excluded.setup').bind(hub, person, start, setup);
    const via = await unseal<{auth?: string; base?: string}>(env, `${hub}/${person}/upstream-aiom`, who.via), auth = via?.auth ? JSON.parse(via.auth) as {AccessToken: string; User: {Id: string}} : null;
    const rows = (await env.DB.prepare("SELECT id, ask, app, views, setup = ?4 AND lim = ?5 AND v = ?6 AS same, at, hash, titles, doubt, used FROM kept WHERE hub = ?1 AND person = ?2 AND own = 0 AND used > ?3 AND ask NOT LIKE '%StartIndex=%' ORDER BY used DESC LIMIT ?7")
      .bind(hub, person, time - USED, setup, lim, RECIPE, EACH).all<{id: string; ask: string; app: string; views: number; same: number; at: number; hash: string; titles: number; doubt: number; used: number}>()).results;
    const server = auth && via?.base && rows.length ? await serverIdOf(streams) : '';
    // Not signed in there (an app's next request does it), or nothing to make: looked at again when something moves.
    if (!auth || !via?.base || !server) {await done.run(); continue;}
    const seat = {base: via.base, upId: auth.User.Id, up: auth.AccessToken}, writes: D1PreparedStatement[] = [];
    let down = false, refused = false;
    await inTurn(rows.map(row => async () => {
      if (down || refused) return;
      const [app, tv] = row.app.split('|'), asked = Date.now(); calls++;
      const got = await fetch(seat.base + row.ask, {headers: {accept: 'application/json', authorization: `MediaBrowser Client="${app.replace(/["\\,]/g, '')}", Device="${tv ? 'Apple TV' : 'AIOHub'}", DeviceId="hub-${who.jf}", Version="1", Token="${seat.up}"`}, signal: AbortSignal.timeout(PATIENCE)}).catch(() => null);
      if (got?.status === 401) {refused = true; await got.body?.cancel(); return;}
      if (!got || failing(got)) {down = true; await got?.body?.cancel(); return;}
      const ticket: Ticket = {hub, person, id: row.id, ask: row.ask, app: row.app, own: false, views: !!row.views}, text = got.ok ? bared(await got.text(), ticket, seat, server, streams) : null;
      writes.push(...await keep(env, ticket, {setup, lim, had: row, same: !!row.same, body: null, stands: false}, asked, text, false));
    }), AT_ONCE);
    // Its server did not answer: they stay due, and the runs go on to something else.
    if (!down) writes.push(done);
    for (let n = 0; n < writes.length; n += 8) await env.DB.batch(writes.slice(n, n + 8));
    if (down) break;
    worked ||= calls > 0;
  }
  return worked;
}
/* Whether a server's answer to one of these requests is no answer. */
export const failing = (answer: Response) => answer.status >= 500 || answer.status === 429 || (answer.status === 200 && !(answer.headers.get('content-type') ?? '').includes('json'));
