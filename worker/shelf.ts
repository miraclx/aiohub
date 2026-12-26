/* A person's own lists as Home rows: the ones they made as one (SHELF_ROW, "My lists") and the ones they liked as another
   (LIKED_ROW, "Lists I liked"), from their Trakt when it is connected to the hub, their MDBList when they have a key of their
   own, or both together. Each row is a collection with a wide tile for each list, pictured by the backdrop (TMDB) of its
   best-known title: for a Trakt list the one most people rated on Trakt, of its first hundred; for an MDBList list the one
   with the most votes on IMDb, as MDBList sorts it. Both rows are worked out together and kept as one (`shelf`); a row holds
   the lists of its kind. Opening a tile shows the list: a Trakt list served by the hub as any of their own lists is (rows.ts),
   an MDBList list read by their own AIOMetadata setup with their own key (native.ts). MDBList is only ever asked with the
   person's own key, never the hub's shared one. Which lists there are, and their pictures, are worked out ahead by the cron
   (refreshShelf, run from foryou.ts) and kept per hub and person, so a sync only reads what was kept and every sync writes the
   same. The same is worked out for anyone who shares lists with the hub: their "Shared by" row's tiles take these pictures
   (shared.ts). Worked out again once a day; a list whose best-known title is unchanged keeps its picture without asking TMDB again.
   MDBList's addresses are as its public API reference gives them (api.mdblist.com/docs, read 2026-11-27): GET /lists/user,
   GET /lists/liked and GET /lists/{id}/items. */
import type {Env} from './util';
import {getSecret, now, oldestFirst} from './util';
import {NODES} from '../src/graph';
import {ownOn} from '../src/data';
import type {Kept} from '../src/data';
import {LINK, read, readPages} from './trakt';
import {likedLists, mdblist} from './mdblist';
import type {Mdb} from './mdblist';
import {marks} from './graph';
import {renamed, unshare, unshareGone} from './shared';
import {GONE, SEE_NOW, seeNowIn} from './rows';

// The rows keep the ids they had when only Trakt filled them.
export const SHELF_ROW = 'trakt-lists', LIKED_ROW = 'trakt-liked-lists', SHELF = 'shelf';
// At most this many lists between the two rows and both accounts, so one run's calls (two for each account's lists, one for
// each list's best-known title, one for each new picture) stay well inside what a Worker may make.
export const MOST = 16;
/* A list on the shelf goes by `trakt-mine.<Trakt list id>`, `trakt-liked.<id>`, `mdblist-mine.<MDBList list id>.<type>` or
   `mdblist-liked.<id>.<type>` (type: movie, series or all, as their own MDBList lists are added one by one). */
export const likedList = (id: string) => /^(trakt|mdblist)-liked\./.test(id);
const MDB = /^mdblist-(mine|liked)\.(\d{1,12})\.(movie|series|all)$/;
/* The MDBList list a shelf id stands for, and the kind of title it holds. null for a Trakt list. */
export const mdbOf = (id: string) => {const got = MDB.exec(id); return got ? {list: got[2], type: got[3]} : null;};
/* One of their lists as Add row offers it (api.ts, ownLists), as the shelf knows it. */
export const shelfId = (list: {id: string; source: string}) => /^trakt-(mine|liked)\./.test(list.id) ? list.id : /^mdblist\.\d{1,12}\.(movie|series|all)$/.test(list.id) ? list.id.replace(/^mdblist/, list.source === 'MDBList · liked' ? 'mdblist-liked' : 'mdblist-mine') : '';
/* The first `most` of two lots, the first lot first, with up to half kept for the second, so many of one never leave the other out. */
const share = <T>(first: T[], second: T[], most: number): T[] => {
  const others = Math.min(second.length, Math.max(most - first.length, Math.floor(most / 2)));
  return [...first.slice(0, most - others), ...second.slice(0, others)];
};
/* Which of their lists the two rows hold, from all of them in each account's own order: their own first, with up to half of
   MOST kept for the ones they liked; and within each, Trakt's first, with up to half kept for MDBList's. */
export function shelved<T extends {id: string}>(lists: T[]): T[] {
  const of = (liked: boolean, from: string) => lists.filter(list => likedList(list.id) === liked && list.id.startsWith(from));
  const mine = [...of(false, 'trakt-'), ...of(false, 'mdblist-')], liked = [...of(true, 'trakt-'), ...of(true, 'mdblist-')], others = Math.min(liked.length, Math.max(MOST - mine.length, MOST / 2));
  return [...share(of(false, 'trakt-'), of(false, 'mdblist-'), MOST - others), ...share(of(true, 'trakt-'), of(true, 'mdblist-'), others)];
}
/* The lists a row holds, of those kept. */
export const shelfOn = (row: string, shelf: Shelf[]) => shelf.filter(list => likedList(list.id) === (row === LIKED_ROW));
const DAY = 86400, RETRY = 3600, CALLS = NODES.shelf.calls, HUB = '#hub';
export interface Shelf {id: string; title: string; first: string; cover: string}
type TraktList = {name?: string; item_count?: number; ids?: {trakt?: number}};
type Media = {ids?: {tmdb?: number | null}; votes?: number};
type Listed = {movie?: Media; show?: Media};

/* The lists as kept: [] when none were worked out yet. */
export function shelfFrom(items: string | null | undefined): Shelf[] {
  try {return items ? JSON.parse(items) as Shelf[] : [];} catch {return [];}
}
/* Whether someone's own Home has either row on: both are only ever added on a person's own Home (src/data.ts, ownOn). */
export const wantsShelf = (kept: Kept | null | undefined) => !!kept && ownOn(kept, [SHELF_ROW, LIKED_ROW]);

/* Lists as MDBList gives them (a bare array from /lists/user; {lists: [...]} from /lists/liked), each with the kind of title it
   holds: `mediatype` movie or show, else both. null when the answer is neither shape. */
export interface MdbList {id: number; name: string; items: number; type: 'movie' | 'series' | 'all'}
export function mdbLists(body: unknown): MdbList[] | null {
  const all = Array.isArray(body) ? body : Array.isArray((body as {lists?: unknown} | null)?.lists) ? (body as {lists: unknown[]}).lists : null;
  return all && (all as {id?: number; name?: string; items?: number; mediatype?: string | null}[]).filter(list => Number.isInteger(list.id) && Number(list.id) > 0)
    .map(list => ({id: Number(list.id), name: String(list.name ?? 'A list').slice(0, 80), items: Number(list.items) || 0, type: list.mediatype === 'movie' ? 'movie' : list.mediatype === 'show' ? 'series' : 'all'}));
}
/* An MDBList list's best-known title, as a TMDB path: the first of the list sorted by votes on IMDb. MDBList gives a film or
   show by its TMDB id (`id`, or `ids.tmdb`), as one list (asked for with unified=true) or split into movies and shows. '' for
   a list with none; null when MDBList did not answer. */
type MdbItem = {id?: number; mediatype?: string; ids?: {tmdb?: number | null}};
async function mdbBest(ask: Mdb, list: string): Promise<string | null> {
  const got = await ask(`/lists/${list}/items?limit=1&sort=imdbvotes&order=desc&unified=true`), body = got.body as MdbItem[] | {movies?: MdbItem[]; shows?: MdbItem[]} | null;
  if (got.status !== 200 || !body) return null;
  const [item, show] = Array.isArray(body) ? [body[0], body[0]?.mediatype === 'show'] : body.movies?.[0] ? [body.movies[0], false] : [body.shows?.[0], true], id = Number(item?.ids?.tmdb ?? item?.id);
  return id > 0 ? `${show ? 'tv' : 'movie'}/${id}` : '';
}

/* Their own lists on Trakt and the ones they liked there (those that are lists, with an id), and whether that is all of them: up
   to LISTS_READ hundreds of each are read. null when Trakt did not answer for either. Read here only, for this row and for Add
   row (api.ts, ownLists). */
const LISTS_READ = 5;
export interface OnTrakt {id: number; name: string; items: number}
export async function traktLists(env: Env, hub: string, person: string): Promise<{mine: OnTrakt[]; liked: OnTrakt[]; whole: boolean; read: number} | null> {
  const mine = await readPages<TraktList>(env, hub, person, '/users/me/lists', {limit: 100, pages: LISTS_READ}); if (!mine || mine.failed) return null;
  const liked = await readPages<{list?: TraktList}>(env, hub, person, '/users/likes/lists', {limit: 100, pages: LISTS_READ}); if (!liked || liked.failed) return null;
  const of = (lists: (TraktList | undefined)[]) => lists.flatMap(list => Number.isInteger(list?.ids?.trakt) ? [{id: list!.ids!.trakt!, name: String(list!.name ?? 'A list').slice(0, 80), items: Number(list!.item_count) || 0}] : []), own = of(mine.items);
  // (A list of their own they liked too is theirs.)
  return {mine: own, liked: of(liked.items.map(like => like.list)).filter(list => !own.some(one => one.id === list.id)), whole: !mine.more && !liked.more, read: mine.read + liked.read};
}
/* The same on their MDBList, with their own key; `liked` null when only that did not answer. null when MDBList did not. */
export async function mdblistLists(ask: Mdb): Promise<{mine: MdbList[]; liked: MdbList[] | null; read: number} | null> {
  const got = await ask('/lists/user'), mine = got.status === 200 ? mdbLists(got.body) : null;
  if (!mine) return null;
  const liked = await likedLists(ask);
  return {mine, liked: liked && mdbLists(liked.lists)!.filter(list => !mine.some(one => one.id === list.id)), read: 1 + (liked?.read ?? 1)};
}

/* Their lists and pictures, worked out again, from each account they have. `ok`: every account asked answered. One that did
   not keeps the lists it had, as they were, and is asked again in an hour; the other is worked out all the same. Someone with
   neither account has no lists. */
export async function shelfOf(env: Env, hub: string, person: string, before: Shelf[]): Promise<{shelf: Shelf[]; ok: boolean; trakt: Awaited<ReturnType<typeof traktLists>>}> {
  const link = env.TRAKT_CLIENT_ID ? await getSecret<{again?: boolean}>(env, hub, person, LINK) : null, own = (await getSecret<{key?: string}>(env, hub, person, 'mdblist'))?.key ?? '';
  // `first`: the list's best-known title as a TMDB path; null when its account did not answer for it. `kept`: a list left as it was.
  const lists: {id: string; title: string; first?: () => Promise<string | null>; kept?: Shelf}[] = [];
  let ok = true, calls = 0, trakt: Awaited<ReturnType<typeof traktLists>> = null;
  // Trakt wanting them to sign in again is not a failure to try again within the hour (each try would ask MDBList for
  // everything again, out of their own daily allowance): the Trakt lists kept stay as they were until they have.
  if (link?.again) {for (const list of before) if (list.id.startsWith('trakt-')) lists.push({id: list.id, title: list.title, kept: list});}
  else if (link) {
    const theirs = trakt = await traktLists(env, hub, person); calls += theirs?.read ?? 1;
    if (theirs) {
      // Its best-known film or show of its first hundred (a person on a list has no picture; the earlier of two as well known).
      const best = (ask: string) => async () => {const items = await read<Listed[]>(env, hub, person, ask); return Array.isArray(items) ? bestOf(items) : null;};
      for (const list of theirs.mine) lists.push({id: `trakt-mine.${list.id}`, title: list.name, first: best(`/users/me/lists/${list.id}/items?limit=100&extended=full`)});
      for (const list of theirs.liked) lists.push({id: `trakt-liked.${list.id}`, title: list.name, first: best(`/lists/${list.id}/items?limit=100&extended=full`)});
    } else {ok = false; for (const list of before) if (list.id.startsWith('trakt-')) lists.push({id: list.id, title: list.title, kept: list});}
  }
  if (own) {
    // With their own key only. The lists they liked are asked for apart: when only that fails, the ones kept stay as they were.
    const ask = mdblist(env, own), theirs = await mdblistLists(ask); calls += theirs?.read ?? 1;
    if (theirs) {
      for (const list of theirs.mine) lists.push({id: `mdblist-mine.${list.id}.${list.type}`, title: list.name, first: () => mdbBest(ask, String(list.id))});
      if (theirs.liked) {for (const list of theirs.liked) lists.push({id: `mdblist-liked.${list.id}.${list.type}`, title: list.name, first: () => mdbBest(ask, String(list.id))});}
      else for (const list of before) if (list.id.startsWith('mdblist-liked.')) lists.push({id: list.id, title: list.title, kept: list});
    } else {ok = false; for (const list of before) if (list.id.startsWith('mdblist-')) lists.push({id: list.id, title: list.title, kept: list});}
  }
  const key = await getSecret<string>(env, hub, HUB, 'key:tmdb'), had = new Map(before.map(item => [item.id, item])), out: Shelf[] = [];
  for (const list of shelved(lists)) {
    if (list.kept) {out.push(list.kept); continue;}
    // A list its account did not answer for keeps what it had.
    const kept = had.get(list.id);
    // A run may make only so many calls (two a list: its best-known title, and that one's picture unless it is as it was). Past
    // them a list keeps what it had, and the row is looked at again in an hour.
    if (calls > CALLS) {ok = false; out.push({id: list.id, title: list.title, first: kept?.first ?? '', cover: kept?.cover ?? ''}); continue;}
    const first = await list.first!() ?? kept?.first ?? '';
    calls += 1 + (kept?.first === first && kept.cover ? 0 : 1);
    const cover = kept && kept.first === first && kept.cover ? kept.cover : first && key ? await backdrop(env, key, first) : '';
    out.push({id: list.id, title: list.title, first, cover});
  }
  return {shelf: out, ok, trakt};
}
const pathOf = (item: Listed) => Number(item.movie?.ids?.tmdb) > 0 ? `movie/${item.movie!.ids!.tmdb}` : Number(item.show?.ids?.tmdb) > 0 ? `tv/${item.show!.ids!.tmdb}` : '';
function bestOf(items: Listed[]) {
  let best = '', most = -1;
  for (const item of items) {const path = pathOf(item), votes = Number((item.movie ?? item.show)?.votes) || 0; if (path && votes > most) {best = path; most = votes;}}
  return best;
}
/* A title's main backdrop on TMDB, as a picture address, or '' when it has none. */
async function backdrop(env: Env, key: string, path: string) {
  const got = await fetch(`${env.TMDB_API ?? 'https://api.themoviedb.org/3'}/${path}?api_key=${encodeURIComponent(key)}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}}).catch(() => null);
  const body = got?.status === 200 ? await got.json().catch(() => null) as {backdrop_path?: string | null} | null : null;
  return body?.backdrop_path && /^\/[\w.-]{1,80}$/.test(body.backdrop_path) ? `https://image.tmdb.org/t/p/w780${body.backdrop_path}` : '';
}

/* A cron step: one person with either row on, who shares lists with the hub, or with a see-now list, whose lists were not worked out
   in the last day (or ever, just added) has them worked out and kept; their hub's setups are flagged to be brought in step when anything
   changed. true when there was one. When Trakt or MDBList does not answer it is tried again in an hour. With their Trakt lists read,
   what follows them is brought in line here, and only here (followed, below). */
export async function refreshShelf(env: Env, people: {hub: string; id: string; data: string}[]): Promise<boolean> {
  // Anyone who shares lists with the hub too: the tiles of their "Shared by" row on others' Homes are pictured from these (shared.ts).
  // And anyone with a see-now list (seenow.ts), which goes when it is gone from their Trakt.
  const [kept, sharing] = await env.DB.batch([env.DB.prepare('SELECT hub, person, at, items FROM rows_cache WHERE kind = ?').bind(SHELF),
    env.DB.prepare('SELECT DISTINCT hub, person FROM shared_lists UNION SELECT hub, person FROM rows_cache WHERE kind = ?').bind(SEE_NOW)]);
  const held = new Map((kept.results as {hub: string; person: string; at: number; items: string}[]).map(row => [`${row.hub}/${row.person}`, row])), time = now();
  const shares = new Set((sharing.results as {hub: string; person: string}[]).map(row => `${row.hub}/${row.person}`));
  // Whoever's lists were worked out longest ago first (never: first), whatever their hub (util.ts, oldestFirst).
  const [next] = oldestFirst(people.filter(row => {
    let kept: Kept | null = null; try {kept = JSON.parse(row.data) as Kept;} catch {kept = null;}
    return (wantsShelf(kept) || shares.has(`${row.hub}/${row.id}`)) && time - (held.get(`${row.hub}/${row.id}`)?.at ?? 0) >= DAY;
  }), row => held.get(`${row.hub}/${row.id}`)?.at ?? 0);
  if (!next) return false;
  const before = shelfFrom(held.get(`${next.hub}/${next.id}`)?.items), got = await shelfOf(env, next.hub, next.id, before).catch(() => null);
  const shelf = got?.shelf ?? before, changed = !!got && JSON.stringify(got.shelf) !== JSON.stringify(before);
  await env.DB.batch([env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(next.hub, next.id, SHELF, got?.ok ? time : time - DAY + RETRY, JSON.stringify(shelf)), ...(changed ? marks(env, 'shelf', {hub: next.hub}) : [])]);
  if (got) await followed(env, next.hub, next.id, got.trakt);
  return true;
}
/* What follows their Trakt lists, by the cron alone (never as a page or an app reads): a list one of their rows found gone (Trakt
   answered 404: rows.ts, GONE) is shared no more and the note goes; from a read of all their lists (traktLists), the lists they shared
   are renamed as Trakt names them now, and one no longer there (deleted, no longer liked, made private, or another Trakt account
   connected since) is shared no more. Either way the hub's setups are brought in step (shared.ts), and their see-now list, gone, leaves
   them with none (seenow.ts), which their page says. Never from a read that is not whole: Trakt having more lists than were read is no
   list gone. */
async function followed(env: Env, hub: string, person: string, trakt: Awaited<ReturnType<typeof traktLists>>) {
  const noted = (await env.DB.prepare('SELECT kind FROM rows_cache WHERE hub = ? AND person = ? AND kind >= ? AND kind < ?').bind(hub, person, GONE, `${GONE.slice(0, -1)};`).all<{kind: string}>()).results.map(row => row.kind.slice(GONE.length));
  const theirs = trakt ? [...trakt.mine.map(list => ({list: `trakt-mine.${list.id}`, name: list.name})), ...trakt.liked.map(list => ({list: `trakt-liked.${list.id}`, name: list.name}))] : [];
  const whole = !!trakt?.whole, gone = (list: string) => noted.includes(list) || (whole && !theirs.some(item => item.list === list));
  const writes = [...(trakt ? [renamed(env, hub, person, theirs)] : []),
    ...(whole ? [unshareGone(env, hub, person, theirs.map(item => item.list).filter(list => !noted.includes(list)))] : noted.map(list => unshare(env, hub, person, list))),
    env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind >= ? AND kind < ?').bind(hub, person, GONE, `${GONE.slice(0, -1)};`)];
  const done = await env.DB.batch(writes), unshared = done.slice(trakt ? 1 : 0, -1).some(one => one.meta.changes);
  if (unshared) await env.DB.batch(marks(env, 'unshared', {hub}));
  const chosen = seeNowIn((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SEE_NOW).first<{items: string}>())?.items);
  if (chosen && gone(`trakt-mine.${chosen.list}`)) await env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SEE_NOW).run();
}
/* Their My lists row worked out again on the next run (refreshShelf takes anything a day old: its time goes to 0), when their own
   lists may have moved (src/graph.ts, `mylists`: worker/graph.ts writes it). What it holds stays until then. `shelfAgain`, when their
   page asked (Check now, or a list it saw change): one with nothing kept yet is made so too, and Background work counts it waiting. */
export const shelfDue = (env: Env, hub: string, person: string) => env.DB.prepare('UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SHELF);
export const shelfAgain = (env: Env, hub: string, person: string) => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, 0, '[]') ON CONFLICT (hub, person, kind) DO UPDATE SET at = 0").bind(hub, person, SHELF);
