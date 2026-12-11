/* MDBList, read and written with a key (a person's own, or the hub's). Its lists that come in pages (what they watched, their
   watchlist, the lists they liked) are read only here, so no reader takes a first page for the whole list again (one that did
   saw 501 of 4,679 watched: learned:L-MD-01). Each says whether it read everything (`more`): a reader that acts on what is missing only
   does so after a whole read. */
import type {Env} from './util';
import {now, seal, unseal} from './util';

/* One call to MDBList with this key: a GET, or a POST with `body`. status 0 when MDBList did not answer. `last`: the status of the
   last call made with it, so a reader told only that a read failed can tell MDBList refusing the key from it not answering (carry.ts,
   mdblistFailed). */
export function mdblist(env: Env, key: string) {
  const ask = async (path: string, body?: unknown) => {const got = await call(env, key, path, body); ask.last = got.status; return got;};
  ask.last = 0;
  return ask;
}
const call = async (env: Env, key: string, path: string, body?: unknown) => {
  const answer = await fetch(`${env.MDBLIST_API ?? 'https://api.mdblist.com'}${path}${path.includes('?') ? '&' : '?'}apikey=${encodeURIComponent(key)}`,
    {method: body === undefined ? 'GET' : 'POST', headers: {accept: 'application/json', 'content-type': 'application/json', 'user-agent': 'AIOHub/1.0'}, body: body === undefined ? undefined : JSON.stringify(body)}).catch(() => null);
  return {status: answer?.status ?? 0, body: answer ? await answer.json().catch(() => null) as Record<string, unknown> | unknown[] | null : null};
};
export type Mdb = ReturnType<typeof mdblist>;

/* Whether MDBList takes a key, by asking who it belongs to (/user). 'refused' only when MDBList said no; no answer, too many
   calls (429) or a fault on its side is 'unchecked': nothing is known of the key, so it is never called wrong for it. */
export async function checkKey(env: Env, key: string): Promise<{state: 'ok'; username: string} | {state: 'refused' | 'unchecked'}> {
  const got = await mdblist(env, key)('/user');
  if (got.status === 200) return {state: 'ok', username: String((got.body as {username?: unknown} | null)?.username ?? '').slice(0, 80)};
  return {state: !got.status || got.status === 429 || got.status >= 500 ? 'unchecked' : 'refused'};
}

/* The hub's own key (the secret 'key:mdblist', owner '#hub') is kept with the account it belongs to, {key, username}; one saved
   before 4 Dec 2026 is the key alone. Every reader takes the key through keyOf, so both work. */
export type HubKey = string | {key: string; username: string; asked?: number};
export const keyOf = (kept: HubKey | null | undefined) => typeof kept === 'string' ? kept : kept?.key ?? null;
/* Whose the hub's key is, for the manager's own page (never logged): the name kept with it, or for a key kept alone, MDBList's
   answer (/user) asked when the page is opened and kept. While MDBList has not said (it refused, or did not answer in 4 s) it is
   asked again at most once a day, and the page says it didn't say: ''. null with no key. `raw`: the sealed value, as read. */
export async function hubAccount(env: Env, hub: string, raw: string | undefined): Promise<string | null> {
  const where = `${hub}/#hub/key:mdblist`, kept = await unseal<HubKey>(env, where, raw), key = keyOf(kept);
  if (!key) return null;
  if (typeof kept !== 'string' && (kept!.username || (kept!.asked ?? 0) > now() - 86400)) return kept!.username;
  const got = await Promise.race([checkKey(env, key), new Promise<{state: 'unchecked'}>(done => setTimeout(() => done({state: 'unchecked'}), 4000))]), username = got.state === 'ok' ? got.username : '';
  // Only over the value read, so a key saved meanwhile is never put back to this one.
  await env.DB.prepare("UPDATE secrets SET value = ? WHERE hub = ? AND owner = '#hub' AND kind = 'key:mdblist' AND value = ?").bind(await seal(env, where, {key, username, ...(username ? {} : {asked: now()})}), hub, raw).run();
  return username;
}

/* What they watched (/sync/watched) comes a page at a time: about 500 films and episodes however many are asked for (its shows and
   seasons count towards the limit too), with `pagination.has_more`, and a `next_cursor` given back as `cursor` for the next page.
   `since`: only entries changed since then. `watchedPage` reads one page (a reader that spreads its reading over runs keeps
   `next` itself: each page is a call, and a run may make only about fifty); `watchedAll` follows the cursor for up to `pages`, WATCHED_PAGES unless said (about 10,000 entries), and says
   whether there was more (and how many `pages` it read). null when MDBList did not answer. */
export const WATCHED_PAGES = 20, WATCHED_LIMIT = 1000;
type Watched<M, E> = {movies?: M[]; shows?: Whole[]; seasons?: unknown[]; episodes?: E[]; pagination?: {has_more?: boolean; next_cursor?: string}};
// A show or season marked as a whole, listed beside its episodes: `marks` counts them, and the shows come as they are.
interface Whole {last_watched_at?: string; show?: {title?: string; ids?: {tmdb?: number | null; imdb?: string | null}}}
export interface Asked {since?: string; limit?: number}
export async function watchedPage<M, E>(ask: Mdb, {since, limit = WATCHED_LIMIT}: Asked = {}, cursor = '') {
  const query = new URLSearchParams({...(since ? {since} : {}), limit: String(limit), ...(cursor ? {cursor} : {})});
  const got = await ask(`/sync/watched?${query}`), body = got.body as Watched<M, E> | null;
  if (got.status !== 200 || !body || Array.isArray(body)) return null;
  return {movies: body.movies ?? [], shows: body.shows ?? [], marks: (body.shows ?? []).length + (body.seasons ?? []).length, episodes: body.episodes ?? [], next: body.pagination?.has_more && body.pagination.next_cursor ? body.pagination.next_cursor : ''};
}
export async function watchedAll<M, E>(ask: Mdb, asked: Asked = {}, pages = WATCHED_PAGES) {
  const movies: M[] = [], shows: Whole[] = [], episodes: E[] = []; let next = '', read = 0;
  while (read < pages) {
    const page = await watchedPage<M, E>(ask, asked, next); if (!page) return null;
    movies.push(...page.movies); shows.push(...page.shows); episodes.push(...page.episodes); next = page.next; read++;
    if (!next) break;
  }
  return {movies, shows, episodes, more: !!next, pages: read};
}

/* The lists they liked (/lists/liked), LIKED_PAGE at a time by offset while MDBList says there are more, for up to LIKED_PAGES
   pages. The answer is each page's own (a list, or {lists}), put together. null when MDBList did not answer. */
const LIKED_PAGE = 50, LIKED_PAGES = 4;
export async function likedLists(ask: Mdb): Promise<{lists: unknown[]; more: boolean; read: number} | null> {
  const lists: unknown[] = [];
  for (let page = 0; page < LIKED_PAGES; page++) {
    const got = await ask(`/lists/liked?limit=${LIKED_PAGE}&offset=${page * LIKED_PAGE}`), body = got.body as unknown[] | {lists?: unknown[]; pagination?: {has_more?: boolean}} | null;
    if (got.status !== 200 || !body) return null;
    const these = Array.isArray(body) ? body : Array.isArray(body.lists) ? body.lists : [];
    lists.push(...these);
    // An answer without MDBList's paging is all there is.
    if (Array.isArray(body) ? these.length < LIKED_PAGE : !body.pagination?.has_more || !these.length) return {lists, more: false, read: page + 1};
  }
  return {lists, more: true, read: LIKED_PAGES};
}

/* Their watchlist (/watchlist/items), newest added first, as one list of films and shows (unified), `limit` at a time by offset:
   `watchlistPage` reads page `page` (from 0; a short page is the last), `watchlistAll` up to `pages` of them. null when MDBList
   did not answer. */
export type Listed = {id?: number; mediatype?: string; imdb_id?: string | null; title?: string; ids?: {imdb?: string | null; tmdb?: number | null}; watchlist_at?: string; added_at?: string};
export async function watchlistPage(ask: Mdb, page: number, limit: number) {
  const got = await ask(`/watchlist/items?unified=true&sort=added&order=desc&limit=${limit}&offset=${page * limit}`), body = got.body;
  if (got.status !== 200 || !body) return null;
  // (Split into movies and shows, as MDBList's reference also gives it, it is put together.)
  const items = (Array.isArray(body) ? body : Object.values(body).filter(Array.isArray).flat()) as Listed[];
  return {items, more: items.length >= limit};
}
export async function watchlistAll(ask: Mdb, pages: number, limit: number) {
  const items: Listed[] = [];
  for (let page = 0; page < pages; page++) {
    const got = await watchlistPage(ask, page, limit); if (!got) return null;
    items.push(...got.items);
    if (!got.more) return {items, more: false};
  }
  return {items, more: true};
}

/* The shows they dropped since a moment (/sync/dropped), the first `limit`: `more` when MDBList has more than it gave. null when
   MDBList did not answer. */
export async function droppedSince<T>(ask: Mdb, since: string, limit: number) {
  const got = await ask(`/sync/dropped?since=${encodeURIComponent(since)}&limit=${limit}&offset=0`), body = got.body as {shows?: T[]; pagination?: {has_more?: boolean}} | null;
  return got.status === 200 && Array.isArray(body?.shows) ? {shows: body.shows, more: !!body.pagination?.has_more} : null;
}

/* A public list by its name (<user>/<list>), from MDBList's site with no key: its first `most` titles (it gives no pages), and
   whether there may be more. null when it did not answer, within PUBLIC_WAIT (ms). */
const PUBLIC_MOST = 5000, PUBLIC_WAIT = 4000;
export async function publicList(env: Env, slug: string, most = PUBLIC_MOST) {
  const got = await fetch(`${env.MDBLIST_SITE ?? 'https://mdblist.com'}/lists/${slug}/json?limit=${most}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(PUBLIC_WAIT)}).catch(() => null);
  const items = got?.status === 200 ? await got.json().catch(() => null) as {id?: number; imdb_id?: string; mediatype?: string; title?: string}[] | null : null;
  return Array.isArray(items) ? {items, more: items.length >= most} : null;
}
