/* What a person adds to their MDBList watchlist or drops there outside their apps (on MDBList's own site, or another app that
   uses MDBList), copied to Trakt: only with both syncs on (Trakt sync, and MDBList sync with their own key), from the twenty-
   minute look at Trakt (sync.ts, match), about once an hour (EVERY). What their apps do already reaches Trakt as it happens
   (front.ts), and their own server passes it on to MDBList by itself; this is the rest, so the three stay one.
   - Only adds: a title on the watchlist, a show dropped. Nothing is ever removed from Trakt here (a title taken off MDBList's
     watchlist, or a show un-dropped there, stays as it is on Trakt). A show put on hold on MDBList is left alone: Trakt has no hold.
   - Only what changed after the hub first looked (`marks`, migration 0057): nothing from before is copied. The marks are let go,
     so the next look starts again from then, whenever what they would be measured against changes: Trakt sync turned on, MDBList
     sync turned on or off, a new MDBList key, Trakt disconnected (api.ts, forgetMarks; trakt.ts, forgetTrakt).
   - Not what the hub or their apps did themselves: a title or show the hub noted (`hearts`, `drops`) around when MDBList dates
     it is skipped. Turning MDBList sync on copies their saves to MDBList (places.ts, saves) and lets the marks go, so those are
     never taken for changes either. A change is left SETTLE seconds first, so a ledger note on its way is in by then.
   - A batch of more than MOST at once (an import) is left alone, rather than flooding Trakt.
   - Sent only where LIST_MOVES is 'send' (and in the local tests). Elsewhere each look only counts what it would have sent, in
     the marks (`n`), so the count can be read before sending is turned on.
   - One call to Trakt for each kind, through the outbox like any other (deliver), so a wait Trakt asks for holds it too. Each is
     listed under What was synced, and a show dropped is noted as the hub's (`drops`, 'own'), so un-dropping it in an app takes it
     off Trakt's dropped shows again (front.ts, dropped). */
import type {Env} from './util';
import {TESTING, getSecret, now} from './util';
import {deliver} from './trakt';
import {mdblist, remember} from './carry';
import type {Noted} from './carry';
import {heartKey, noteHeart} from './hearts';
import {forgetWatchlist} from './rows';
import {levelling} from './level';
import {packed} from './here';
import type {Ids} from './here';

const EVERY = 3600, SETTLE = 300, MOST = 100;
interface Marks {l: number; d: number; m: number; n?: {l: number; d: number}}
interface Show {title?: string; ids?: {imdb?: string | null; tmdb?: number | null}}
interface Listed {id?: number; mediatype?: string; imdb_id?: string | null; title?: string; ids?: {imdb?: string | null; tmdb?: number | null}; watchlist_at?: string}
const secs = (text?: string | null) => Math.floor(Date.parse(text ?? '') / 1000) || 0;
const idsOf = (imdb?: string | null, tmdb?: number | null): Ids => ({...(/^tt\d+$/.test(imdb ?? '') ? {imdb: imdb!} : {}), ...(Number(tmdb) > 0 ? {tmdb: Number(tmdb)} : {})});
/* The marks let go: the next look starts from then (see above). */
export const forgetMarks = (env: Env, hub: string, person: string) => env.DB.prepare('UPDATE sync SET marks = NULL WHERE hub = ? AND person = ?').bind(hub, person);

/* One look, for someone whose Trakt look is due and whose Trakt answered (match). `kept`: their marks. True when it sent anything. */
export async function listMoves(env: Env, hub: string, person: string, kept: string | null): Promise<boolean> {
  const marks = kept ? JSON.parse(kept) as Marks : null, at = now(), upTo = at - SETTLE;
  if (marks && at - marks.m < EVERY) return false;
  const key = await getSecret<{key: string; moving?: string}>(env, hub, person, 'mdblist');
  if (!key?.key || key.moving) return false;
  if (await env.DB.prepare(`SELECT 1 AS yes WHERE ${levelling('?1', '?2')}`).bind(hub, person).first()) return false;
  const save = (next: Marks) => env.DB.prepare('UPDATE sync SET marks = ? WHERE hub = ? AND person = ?').bind(JSON.stringify(next), hub, person);
  // The first look: from here on.
  if (!marks) {await save({l: at, d: at, m: at}).run(); return false;}
  const ask = mdblist(env, key.key), stamps = await ask('/sync/last_activities'), body = stamps.body as {watchlisted_at?: string; dropped_at?: string} | null;
  if (stamps.status !== 200 || !body || Array.isArray(body)) {await save({...marks, m: at}).run(); return false;}
  const next: Marks = {...marks, m: at}, notes: Noted[] = [], writes: D1PreparedStatement[] = [], saved: {movies: {ids: Ids}[]; shows: {ids: Ids}[]} = {movies: [], shows: []}, dropped: {ids: Ids}[] = [];
  // Noted by the hub around then (an app's heart or drop it passed on, a heart it made from Trakt): theirs already.
  const noted = async (table: 'hearts' | 'drops', keys: string[], when: number) => keys.length && !!await env.DB.prepare(`SELECT 1 FROM ${table} WHERE hub = ? AND person = ? AND key IN (SELECT value FROM json_each(?)) AND at >= ? LIMIT 1`).bind(hub, person, JSON.stringify(keys), when - SETTLE).first();
  if (secs(body.watchlisted_at) > marks.l) {
    const got = await ask(`/watchlist/items?unified=true&sort=added&order=desc&limit=${MOST + 1}&offset=0`);
    const rows = Array.isArray(got.body) ? got.body as Listed[] : null;
    if (got.status === 200 && rows) {
      const fresh = rows.filter(row => secs(row.watchlist_at) > marks.l && secs(row.watchlist_at) <= upTo);
      if (fresh.length <= MOST) for (const row of fresh.reverse()) {
        const type = row.mediatype === 'movie' ? 'movie' as const : 'series' as const, ids = idsOf(row.ids?.imdb ?? row.imdb_id, row.ids?.tmdb ?? row.id), keys = [heartKey(type, ids), heartKey(type, {tmdb: ids.tmdb})].filter(Boolean);
        if (!keys.length || await noted('hearts', keys, secs(row.watchlist_at))) continue;
        (type === 'movie' ? saved.movies : saved.shows).push({ids});
        notes.push({key: `ml:${keys[0]}@${secs(row.watchlist_at)}`, title: String(row.title ?? '').slice(0, 200), detail: 'Saved on MDBList'});
        writes.push(noteHeart(env, hub, person, keys[0], packed(type, ids) ?? '', 'own', at));
      }
      next.l = Math.max(marks.l, upTo);
    }
  }
  if (secs(body.dropped_at) > marks.d) {
    const got = await ask(`/sync/dropped?since=${encodeURIComponent(new Date(marks.d * 1000).toISOString())}&limit=${MOST + 1}&offset=0`);
    const rows = (got.body as {shows?: {dropped_at?: string | null; on_hold?: boolean; show?: Show}[]} | null)?.shows;
    if (got.status === 200 && Array.isArray(rows)) {
      const fresh = rows.filter(row => !row.on_hold && secs(row.dropped_at) > marks.d && secs(row.dropped_at) <= upTo);
      if (fresh.length <= MOST) for (const row of fresh) {
        const ids = idsOf(row.show?.ids?.imdb, row.show?.ids?.tmdb), keys = [heartKey('series', ids), heartKey('series', {tmdb: ids.tmdb})].filter(Boolean);
        if (!keys.length || await noted('drops', keys, secs(row.dropped_at))) continue;
        dropped.push({ids});
        notes.push({key: `md:${keys[0]}@${secs(row.dropped_at)}`, title: String(row.show?.title ?? '').slice(0, 200), detail: 'Dropped on MDBList'});
        writes.push(env.DB.prepare("INSERT INTO drops (hub, person, key, item, state, at) VALUES (?, ?, ?, ?, 'own', ?) ON CONFLICT (hub, person, key) DO UPDATE SET state = 'own', at = excluded.at").bind(hub, person, keys[0], packed('series', ids) ?? '', at));
      }
      next.d = Math.max(marks.d, upTo);
    }
  }
  const saves = saved.movies.length + saved.shows.length;
  if (env.LIST_MOVES !== 'send' && !TESTING(env)) {
    next.n = {l: (marks.n?.l ?? 0) + saves, d: (marks.n?.d ?? 0) + dropped.length};
    await save(next).run(); return false;
  }
  if (saves) {
    const done = await deliver(env, hub, person, 'lists:watchlist', {kind: 'heart', path: '/sync/watchlist', body: {...(saved.movies.length ? {movies: saved.movies} : {}), ...(saved.shows.length ? {shows: saved.shows} : {})}});
    if (done === 'off') return false;
    writes.push(forgetWatchlist(env, hub, person));
  }
  if (dropped.length) {
    const done = await deliver(env, hub, person, 'lists:drop', {kind: 'drop', path: '/users/hidden/dropped', body: {shows: dropped}});
    if (done === 'off') return false;
    writes.push(env.DB.prepare("UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND kind = 'hidden'").bind(hub, person));
  }
  await env.DB.batch([save(next), ...writes, ...remember(env, hub, person, 'trakt', notes)]);
  return saves + dropped.length > 0;
}
