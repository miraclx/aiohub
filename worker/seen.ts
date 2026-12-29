/* What a person has seen: the one set every row that suggests something new leaves out (foryou.ts, picking and serving; recs.ts), or,
   with their Watched titles Shown everywhere, lists after the rest (watchedAsk, below). Nothing else here works out its own.
   Seen is what they watched, anywhere the hub can tell, or downloaded here: a title whole, never an episode of it (a show counts
   from its first finished episode).
   - Trakt, with theirs connected: every film and show it has as watched (/sync/watched/movies and /shows, a page of 100 at a time),
     kept by hub and person (rows_cache, SEEN) as ids alone, and read again once a day at most, in the person's own turn in the cron
     (refreshSeen: ahead of their For you pick, or of their Recommended rows), PAGES pages a run. (Level's reader of the same lists,
     level.ts, takes neither pages nor shows without their seasons, and needs each episode: a show's id is enough here.)
   - What they brought from other apps (brought.ts: Stremio, a file from Letterboxd, Trakt and the like, put into their own setup by an
     import): read back from their setup once each import is done, the titles watched there that nothing else here had, kept by hub
     and person (rows_cache, BROUGHT) as words alone, as Trakt's are, and read beside them. Never plays: not on Activity or a year.
   - The rest is in this database already, so it is read as it stands when asked, never copied: their MDBList history (rows.ts,
     mdb_history) and the pages of their Trakt history read since, every title they finished or ticked here however long ago (one row
     a title, in SQL), and their downloads and the plays their app did not report (rows.ts, downloadsOf). A finish, a tick, an un-mark or an account change counts at once.
   Reading it asks Trakt and MDBList nothing.
   A title is known by its IMDb id and by its TMDB id with its type, whichever are known, and either is enough. One known only by its
   IMDb id (most of what is played here with no Trakt) has its TMDB id found: where another source has both, in TMDB's answers kept
   for the hub, else looked up, LOOKS of them a run (`tmdb`, 0 when TMDB has none), until every one is.
   A film they marked unwatched in an app since it was watched is not seen (carry.ts, unmarks), whatever Trakt's or MDBList's older
   history says of it.
   `whole`: every account of theirs is in it. Trakt connected and its lists not read to the end yet, or an MDBList never read: it is
   not, and a reader that must not list what they watched reads their history first, as it did before there was a set (foryou.ts,
   served); it never takes it for nothing seen. */
import {watchedTitles} from '../src/data';
import type {Watched} from '../src/data';
import type {Env} from './util';
import {getSecret, now, plain, stayed, unseal} from './util';
import {DONE, HISTORY_OF, downloadsOf} from './rows';
import type {Download} from './rows';
import {LINK, readPages} from './trakt';
import type {Link} from './trakt';
import {unpacked} from './here';
import {BROUGHT, broughtIn} from './brought';
import {FIND_OF, askFor, found, peekAnswer, readAhead} from './foryou';

export const SEEN = 'seen';
// PAGES: Trakt pages a run reads at most. MOST: the longest page parsed, in bytes. LOOKS: TMDB look-ups a run makes beside them;
// LOOKING: in a run of its own (lookMore). DUE: how old Trakt's lists are when read again (a little under a day, so a turn that
// comes a few minutes earlier than yesterday's still reads them). A read that stops partway is begun again after a day.
const PAGES = 8, PAGE = 100, MOST = 600_000, LOOKS = 8, LOOKING = 20, DAY = 86400, DUE = 20 * 3600, RETRY = 3600, HUB = '#hub';
type Type = 'movie' | 'series';
interface Ids {imdb?: string | null; tmdb?: number | null}
interface Named {id: string; type: Type; tmdb?: number}
/* Every key a title is known by: its IMDb id, and its type with its TMDB id. (Never a TMDB id alone: films and shows share numbers.) */
export const seenKeys = (item: Named) => {
  const id = typeof item.id === 'string' ? item.id : '', tmdb = item.tmdb || (id.startsWith('tmdb:') && /^tmdb:\d+$/.test(id) ? Number(id.slice(5)) : 0), keys: string[] = [];
  if (id.startsWith('tt') && /^tt\d+$/.test(id)) keys.push(id);
  if (tmdb) keys.push(`${item.type}:${tmdb}`);
  return keys;
};
export const isSeen = (seen: Set<string>, item: Named) => seenKeys(item).some(key => seen.has(key));
/* Their "Watched titles" as it stands now (src/data.ts, watchedTitles): their own, else their group's, else the hub's, as one statement to put
   in a batch a reader makes anyway (the three values alone, never the rest of what is kept for them). With 'shown' a row that suggests
   lists what they have seen too, after what they have not (seenLast); the rows are picked by what they have not seen either way, so a
   row is never named as something new for titles they have watched (foryou.ts, candidates). */
export const watchedAsk = (env: Env, hub: string, person: string) => env.DB.prepare(`SELECT json_extract(p.data, '$.settings.hideWatched') AS mine, json_extract(g.data, '$.settings.hideWatched') AS theirs,
  json_extract(h.data, '$.defaults.hideWatched') AS top FROM people p JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN hubs h ON h.id = p.hub WHERE p.hub = ? AND p.id = ?`).bind(hub, person);
// (A switch saved as true or false comes back from SQL as 1 or 0.)
export const watchedIn = (got: D1Result): Watched => {const row = got.results[0] as {mine?: unknown; theirs?: unknown; top?: unknown} | undefined, said = [row?.mine, row?.theirs, row?.top].find(value => value !== null && value !== undefined); return watchedTitles({hideWatched: said === 1 ? true : said === 0 ? false : said});};
/* A suggestion's titles as they are listed: less what they have seen, `most` of them; or with 'shown' what they have seen after those. */
export const seenLast = <T>(titles: T[], seen: (title: T) => boolean, watched: Watched, most = Infinity) => {const fresh = titles.filter(title => !seen(title)).slice(0, most); return watched === 'shown' ? [...fresh, ...titles.filter(seen)] : fresh;};
/* Kept: `trakt`, a word a title ('m27205tt1375666', 's1396'), missing while never read whole; `read`, a read still under way; `tmdb`,
   the TMDB ids looked up, by IMDb id; `left`, how many are still to look up; `tried`, when Trakt last did not answer. The row's own
   time is when the Trakt lists kept were read (the read's start). */
interface Kept {trakt?: string[]; read?: {list: 'movies' | 'shows'; page: number; ids: string[]; at: number}; tmdb: Record<string, number>; left?: number; tried?: number}
const keptOf = (text: string | null | undefined): Kept => {try {const kept = JSON.parse(text ?? '') as Partial<Kept>; return {...kept, tmdb: kept.tmdb ?? {}};} catch {return {tmdb: {}};}};
export const word = (type: Type, ids: Ids | undefined) => {const tmdb = Number(ids?.tmdb) || 0, imdb = /^tt\d+$/.test(ids?.imdb ?? '') ? ids!.imdb! : ''; return tmdb || imdb ? `${type === 'movie' ? 'm' : 's'}${tmdb || ''}${imdb}` : '';};
export interface Seen {
  keys: Set<string>; whole: boolean;
  // When a show was last watched, as far as is known here, by its keys (Pick back up: foryou.ts).
  last: Map<string, number>;
  // The titles known only by their IMDb id, not looked up yet.
  apart: {id: string; type: Type}[]; kept: Kept; at: number; gone: Map<number, number>; trakt: boolean;
}
/* What it is read from, as statements to put in a batch a reader makes anyway (seenFrom takes their answers, in this order). */
export const seenAsk = (env: Env, hub: string, person: string) => [
  env.DB.prepare("SELECT kind, value FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, 'mdblist')").bind(hub, person, LINK),
  // Trakt's lists kept, and what they brought from other apps (brought.ts): one read, the two rows told apart by their kind.
  env.DB.prepare('SELECT kind, at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (?, ?)').bind(hub, person, SEEN, BROUGHT),
  // The kept pages, each title's ids and day alone: as kept beside each page when it was written (`ids`, migration 0083), else taken
  // out of the page here. By the pages' own keys, never every row kept for them.
  env.DB.prepare(`SELECT kind, coalesce(ids, (SELECT json_group_array(json_array(json_extract(value, '$.id'), json_extract(value, '$.type'), json_extract(value, '$.tmdb'), json_extract(value, '$.at'))) FROM json_each(CASE WHEN json_valid(items) THEN items ELSE '[]' END))) AS items
    FROM rows_cache WHERE ${HISTORY_OF}`).bind(hub, person),
  // Every title finished or ticked here: by what Trakt was told it is, and by its id on their own server (here.ts; an episode's
  // carries its show's, and differs from the show's only in its kind and what follows the id). One row a play, by the index
  // plays_person_recent (migration 0085); each title is taken once in seenFrom (once), not by a GROUP BY, whose sort read every play
  // a second time (learned:L-CO-03).
  env.DB.prepare(`SELECT CASE WHEN json_valid(ids) THEN coalesce(json_extract(ids, '$.movie.ids'), json_extract(ids, '$.show.ids')) END AS ids, CASE WHEN json_valid(ids) THEN json_type(ids, '$.movie') END AS movie,
    substr(replace(lower(item), '-', ''), 1, 18) AS known, updated AS at FROM plays WHERE hub = ? AND person = ? AND unwatched = 0 AND ${DONE}`).bind(hub, person),
  downloadsOf(env, hub, person),
  // The films they marked unwatched in an app, and when.
  env.DB.prepare("SELECT substr(play, 9) AS id, at FROM sent WHERE hub = ? AND person = ? AND place = 'here' AND play >= 'u:movie/' AND play < 'u:movie0'").bind(hub, person),
];
/* A secret of theirs from seenAsk's first answer; their Trakt link only where the site has Trakt. */
const secretIn = <T>(env: Env, hub: string, person: string, got: D1Result, kind: string) => unseal<T>(env, `${hub}/${person}/${kind}`, (got.results as {kind: string; value: string}[]).find(row => row.kind === kind)?.value);
const linkIn = async (env: Env, hub: string, person: string, got: D1Result) => env.TRAKT_CLIENT_ID ? await secretIn<Link>(env, hub, person, got, LINK) : null;
/* Their plays, each title once with its latest play, in the order SQLite's GROUP BY 1, 2, 3 gave them (NULL first, then numbers,
   then text by its bytes), which the rest goes by (which TMDB id an IMDb id is taken to have, and the order titles are looked up in). */
type Played = {ids: string | number | null; movie: string | null; known: string; at: number};
const SURROGATE = /[\ud800-\udfff]/, bytes = new TextEncoder();
const binary = (a: string, b: string) => {
  if (!SURROGATE.test(a) && !SURROGATE.test(b)) return a < b ? -1 : 1;
  const x = bytes.encode(a), y = bytes.encode(b);
  for (let n = 0; n < Math.min(x.length, y.length); n++) if (x[n] !== y[n]) return x[n] - y[n];
  return x.length - y.length;
};
const sqlOrder = (a: string | number | null, b: string | number | null) => a === b ? 0 : a === null ? -1 : b === null ? 1
  : typeof a === 'number' ? (typeof b === 'number' ? a - b : -1) : typeof b === 'number' ? 1 : binary(a, b);
function once(plays: Played[]): Played[] {
  const by = new Map<string, Played>();
  for (const play of plays) {const key = JSON.stringify([play.ids, play.movie, play.known]), had = by.get(key); if (!had) by.set(key, {...play}); else if (play.at > had.at) had.at = play.at;}
  return [...by.values()].sort((a, b) => sqlOrder(a.ids, b.ids) || sqlOrder(a.movie, b.movie) || sqlOrder(a.known, b.known));
}
export async function seenFrom(env: Env, hub: string, person: string, got: D1Result[]): Promise<Seen> {
  const rows = <T>(n: number) => got[n].results as T[];
  const link = await linkIn(env, hub, person, got[0]), lists = !!(await secretIn<{key?: string}>(env, hub, person, got[0], 'mdblist'))?.key;
  const row = keptRow(got[1]), kept = keptOf(row?.items), at = row?.at ?? 0, gone = new Map(rows<{id: string; at: number}>(5).map(item => [Number(item.id), item.at]));
  // `when`: the watch an un-mark since undoes (none for what was finished here, which an un-mark ends by itself, or downloaded);
  // `last`: when it was watched, where that is known.
  const all: {type: Type; tmdb: number; imdb: string; when: number; last: number}[] = [], add = (type: Type, ids: Ids, when = Infinity, last = 0) => {
    const tmdb = Number(ids.tmdb) || 0, imdb = /^tt\d+$/.test(ids.imdb ?? '') ? ids.imdb! : '';
    if (tmdb || imdb) all.push({type, tmdb, imdb, when, last});
  };
  // Trakt's lists kept say nothing of when: one read before the un-mark gives way to it, and one read after had it taken out (refreshSeen).
  if (link) for (const said of kept.trakt ?? []) {const part = /^([ms])(\d*)(tt\d+)?$/.exec(said); if (part) add(part[1] === 'm' ? 'movie' : 'series', {tmdb: Number(part[2]), imdb: part[3]}, at);}
  // What they brought (brought.ts), as of when it was last read back from their setup: an un-mark in an app since then undoes a film.
  const brought = broughtIn((got[1].results as {kind: string; items: string}[]).find(one => one.kind === BROUGHT)?.items);
  for (const said of brought.ids) {const part = /^([ms])(\d*)(tt\d+)?$/.exec(said); if (part) add(part[1] === 'm' ? 'movie' : 'series', {tmdb: Number(part[2]), imdb: part[3]}, brought.read);}
  let listed = false;
  for (const page of rows<{kind: string; items: string | null}>(2)) {
    const theirs = page.kind === 'mdb_history'; if (theirs) listed = true;
    if (theirs ? !lists : !link) continue;
    let items: [string | null, Type | null, number | null, number | null][] = []; try {items = JSON.parse(page.items ?? '[]') as typeof items;} catch {/* nothing in it */}
    for (const [id, type, tmdb, when] of items) if (id && (type === 'movie' || type === 'series')) add(type, {imdb: id, tmdb: tmdb ?? (Number(/^tmdb:(\d+)$/.exec(id)?.[1]) || 0)}, when ?? 0, when ?? 0);
  }
  for (const play of once(rows<Played>(3))) {
    const known = unpacked(play.known.padEnd(32, '0')), told = keptIds(play.ids as string | null);
    if (!told && !known) continue;
    const type = told ? (play.movie ? 'movie' : 'series') : known!.type, same = known?.type === type ? known.id : '';
    add(type, {imdb: told?.imdb ?? (same.startsWith('tt') ? same : ''), tmdb: told?.tmdb ?? (Number(/^tmdb:(\d+)$/.exec(same)?.[1]) || 0)}, Infinity, play.at);
  }
  for (const down of rows<Download>(4)) {const known = unpacked(down.item); if (known) add(known.type, {imdb: known.id, tmdb: Number(/^tmdb:(\d+)$/.exec(known.id)?.[1]) || 0});}
  // Which TMDB id goes with an IMDb id: from whoever names both, what was looked up for them, or TMDB's answers kept for the hub, read
  // by key for those alone (one query, only when there are any: never every answer kept).
  const both = new Map(all.filter(item => item.tmdb && item.imdb).map(item => [`${item.type}${item.imdb}`, item.tmdb])), ask = askFor(env, hub, '', 0);
  await readAhead(ask, [...new Set(all.filter(item => !item.tmdb && item.imdb && both.get(`${item.type}${item.imdb}`) === undefined && kept.tmdb[item.imdb] === undefined).map(item => item.imdb))].map(FIND_OF));
  const found = (type: Type, imdb: string): number | undefined => both.get(`${type}${imdb}`) ?? kept.tmdb[imdb] ?? foundIn(peekAnswer<{m?: number; s?: number}>(ask, ...FIND_OF(imdb)), type);
  const keys = new Set<string>(), last = new Map<string, number>(), apart = new Map<string, Type>();
  for (const item of all) {
    const tmdb = item.tmdb || (item.imdb ? found(item.type, item.imdb) : 0);
    if (tmdb === undefined) apart.set(item.imdb, item.type);
    if (tmdb && item.type === 'movie' && (gone.get(tmdb) ?? 0) >= item.when) continue;
    for (const key of seenKeys({id: item.imdb, type: item.type, tmdb})) {keys.add(key); if (item.type === 'series' && item.last > (last.get(key) ?? 0)) last.set(key, item.last);}
  }
  return {keys, last, whole: (!link || !!link.again || !!kept.trakt) && (!lists || listed), apart: [...apart].map(([id, type]) => ({id, type})), kept, at, gone, trakt: !!link && !link.again};
}
/* Trakt's lists kept, from seenAsk's second answer (which holds what they brought too). */
const keptRow = (got: D1Result) => (got.results as {kind?: string; at: number; items: string}[]).find(one => one.kind === SEEN);
const keptIds = (text: string | null): Ids | null => {try {const ids = JSON.parse(text ?? '') as Ids | null; return ids && (ids.imdb || ids.tmdb) ? ids : null;} catch {return null;}};
const foundIn = (at: {m?: number; s?: number} | null, type: Type): number | undefined => at ? (type === 'movie' ? at.m : at.s) ?? 0 : undefined;
export const seenOf = async (env: Env, hub: string, person: string): Promise<Seen> => seenFrom(env, hub, person, await env.DB.batch(seenAsk(env, hub, person)));

/* ---------- the cron's part ---------- */
const store = (env: Env, hub: string, person: string, at: number, kept: Kept) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, person, SEEN, at, JSON.stringify(kept));
/* The titles known only by their IMDb id, looked up with the hub's TMDB key, `most` of them, in `kept`. How many calls it took. One
   TMDB did not answer for is left for the next day's turn (`left` counts only those not asked yet). */
async function look(env: Env, hub: string, kept: Kept, apart: Seen['apart'], most: number, writes: D1PreparedStatement[]): Promise<number> {
  const key = apart.length ? await getSecret<string>(env, hub, HUB, 'key:tmdb') : null, ask = askFor(env, hub, key, most, writes);
  await readAhead(ask, key ? apart.slice(0, most).map(item => FIND_OF(item.id)) : []);
  for (const item of key ? apart.slice(0, most) : []) {const got = await found(ask, item.id); if (got) kept.tmdb[item.id] = item.type === 'movie' ? got.m : got.s;}
  kept.left = key ? Math.max(0, apart.length - most) : 0;
  return key ? Math.min(apart.length, most) : 0;
}
/* Whether someone's turn is due (refreshSeen), from what is kept: a day since Trakt's lists were read (DUE), a read refused (tried again
   RETRY later) or left partway, or never read whole. With Trakt connected such a turn takes their run (foryou.ts, readyBy, counts it). */
export const seenDue = (time: number, at: number, kept: {trakt?: unknown; read?: unknown; tried?: number | null}, trakt: boolean) => (time - at >= DUE || !!kept.tried || (trakt && (!kept.trakt || !!kept.read))) && !((kept.tried ?? 0) > time - RETRY);
/* Someone's turn: their Trakt lists read again when due, and with them a few titles looked up (with nothing of Trakt's to read those
   are left to lookMore, so nobody's pick waits for them). True when it asked anyone anything (a run's calls are then spent: what
   their turn is for comes on the next run). Trakt not answering: what was kept stays, with what was
   read so far, and it is tried again an hour later (in their turn, or by lookMore). */
async function refreshSeen(env: Env, hub: string, person: string): Promise<boolean> {
  // Whether it is due, from what is kept and their link alone; what they have seen is read whole only then (the pick after reads it
  // again: one read of their plays a pick, learned:L-CO-03).
  const time = now(), asks = seenAsk(env, hub, person), head = await env.DB.batch(asks.slice(0, 2)), row = keptRow(head[1]), link = await linkIn(env, hub, person, head[0]);
  if (!seenDue(time, row?.at ?? 0, keptOf(row?.items), !!link && !link.again)) return false;
  const was = await seenFrom(env, hub, person, [...head, ...await env.DB.batch(asks.slice(2))]), {kept, trakt, gone} = was;
  let calls = 0, at = trakt ? was.at : time;
  const writes: D1PreparedStatement[] = [];
  delete kept.tried;
  if (trakt) {
    let read = kept.read && time - kept.read.at < DAY ? kept.read : {list: 'movies' as 'movies' | 'shows', page: 1, ids: [] as string[], at: time}, done = false;
    const ids = new Set(read.ids);
    while (calls < PAGES && !done) {
      const films = read.list === 'movies', path = films ? '/sync/watched/movies' : '/sync/watched/shows?extended=noseasons', before = ids.size;
      const got = await readPages<{last_watched_at?: string; movie?: {ids?: Ids}; show?: {ids?: Ids}}>(env, hub, person, path, {limit: PAGE, pages: 1, from: read.page, most: MOST}); calls++;
      if (!got) {kept.tried = time; break;}
      for (const entry of got.items) {
        const of = films ? entry.movie?.ids : entry.show?.ids, said = word(films ? 'movie' : 'series', of);
        // A film marked unwatched in an app after its last watch on Trakt: not seen.
        if (said && !(films && (gone.get(Number(of?.tmdb)) ?? 0) >= (Math.floor(Date.parse(entry.last_watched_at ?? '') / 1000) || 1))) ids.add(said);
      }
      // (A page that adds nothing is the end: an answer with no pages comes whole each time.)
      if (got.more && ids.size > before) read = {...read, page: read.page + 1}; else if (films) read = {...read, list: 'shows', page: 1}; else done = true;
    }
    if (done) {kept.trakt = [...ids]; at = read.at; delete kept.read;} else kept.read = {...read, ids: [...ids]};
  } else {delete kept.trakt; delete kept.read;}
  // (Not one Trakt has just named by both ids.)
  const named = new Set((kept.trakt ?? []).flatMap(said => /^[ms]\d+(tt\d+)$/.exec(said)?.[1] ?? []));
  const apart = kept.read ? [] : was.apart.filter(item => !named.has(item.id));
  if (calls && !kept.read) calls += await look(env, hub, kept, apart, LOOKS, writes); else kept.left = apart.length;
  await env.DB.batch([...writes, store(env, hub, person, at, kept)]);
  return calls > 0;
}
/* In a run nobody is to be picked for (foryou.ts, forYou). First whose Trakt lists were refused, RETRY or longer ago, or were
   left partway (PAGES a run): read on, whoever was tried longest ago first (one refused again goes to the back), one person's calls
   a run. Then titles still to look up
   for anyone: one person a run, until done. */
export async function lookMore(env: Env): Promise<boolean> {
  const again = await env.DB.prepare(`SELECT r.hub, r.person FROM rows_cache r WHERE r.kind = ?1 AND (json_extract(r.items, '$.tried') <= ?2 OR (json_extract(r.items, '$.tried') IS NULL AND json_type(r.items, '$.read') IS NOT NULL)) AND ${stayed('r.hub', 'r.person')} ORDER BY coalesce(json_extract(r.items, '$.tried'), 0) LIMIT 3`).bind(SEEN, now() - RETRY).all<{hub: string; person: string}>();
  for (const item of again.results) if (await seenTurn(env, item.hub, item.person)) return true;
  const who = await env.DB.prepare(`SELECT r.hub, r.person FROM rows_cache r WHERE r.kind = ? AND json_extract(r.items, '$.left') > 0 AND ${stayed('r.hub', 'r.person')} ORDER BY r.hub, r.person LIMIT 1`).bind(SEEN).first<{hub: string; person: string}>();
  if (!who) return false;
  const {kept, apart, at} = await seenOf(env, who.hub, who.person), writes: D1PreparedStatement[] = [], calls = await look(env, who.hub, kept, apart, LOOKING, writes);
  await env.DB.batch([...writes, store(env, who.hub, who.person, at, kept)]);
  return calls > 0;
}
/* Their turn, for a step whose run it is: a fault is logged, and the step goes on with what was kept. */
export const seenTurn = (env: Env, hub: string, person: string) => refreshSeen(env, hub, person).catch(error => {console.error('seen', plain(error)); return false;});
