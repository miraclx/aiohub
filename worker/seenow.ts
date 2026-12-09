/* The see-now list (learned:D-RW-3): one of a person's own Trakt lists, chosen on their own page, whose titles lead their Watchlist
   row in the list's own order (rows.ts, fill), and leave it once they start one.
   - Chosen (api.ts, 'seenow'): theirs alone, from their own page, only with Trakt connected; one of their own lists (never one they
     liked), or one made for it ("See now", private). Off by default. Kept by hub and person (rows.ts, SEE_NOW); the hub's setups are
     brought in step, as their My lists row leaves it out (native.ts, setups: it already leads the Watchlist row).
   - Started (begun, below): a sitting of the title here that comes to STARTED seconds played (front.ts, note), or a tick, takes it off
     the list on Trakt, through the outbox as any call of theirs (trakt.ts, deliver), so a wait Trakt asked for is kept. Only with
     Trakt sync on: deliver asks, and with it off nothing is sent or kept, and the title stays on the list. A show leaves with any of
     its episodes; a rewatch of a title seen before leaves the same way. Continue Watching and Next Up carry it from there.
   - Only a title on the list as far as the hub has read it (the kept pages of the row): nothing is asked of Trakt to know, and
     nothing is sent for a title that was never on it. THE ONLY PLACE the hub takes anything off one of their Trakt lists. */
import type {Env} from './util';
import {now} from './util';
import {deliver, sendFor, soon} from './trakt';
import {SEE_NOW, keysOf, seeNowIn, seeNowRow} from './rows';
import type {Item, SeeNow} from './rows';
import type {Target} from './trakt';
import {unpacked} from './here';
import {marks} from './graph';

/* Their choice kept, or let go (null). With it, the kept copies of their Home follow (kept.ts, as for a watchlist change) and the
   hub's setups are brought in step (their My lists row). */
export function keepSeeNow(env: Env, hub: string, person: string, chosen: SeeNow | null): D1PreparedStatement[] {
  const write = chosen ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(hub, person, SEE_NOW, now(), JSON.stringify(chosen)) : env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SEE_NOW);
  return [write, ...marks(env, 'watchlist', {hub, person}), ...marks(env, 'rows', {hub})];
}

/* "Make one called See now": a private list on their Trakt, made from their own page. `limit`: Trakt says they are at the most
   lists their account may have (420). null when Trakt did not take it (no answer, a wait, not connected). */
export const SEE_NOW_NAME = 'See now';
export async function makeList(env: Env, hub: string, person: string): Promise<{list: number; name: string} | 'limit' | {status: number | null}> {
  const got = await sendFor<{name?: string; ids?: {trakt?: number}}>(env, hub, person, '/users/me/lists', {name: SEE_NOW_NAME, privacy: 'private', display_numbers: false, allow_comments: false, sort_by: 'rank', sort_how: 'asc'});
  if (got.status === 420) return 'limit';
  const id = Number(got.body?.ids?.trakt);
  return Number.isInteger(id) && id > 0 ? {list: id, name: String(got.body?.name || SEE_NOW_NAME).slice(0, 80)} : {status: got.status};
}

/* A title they started here (front.ts, note), as its play row knows it (`ids`, what Trakt was told it is) or else as its id on
   their server packs it: every key it goes by. An episode stands for its show. */
function keysFor(ids: string | null, item: string): Set<string> {
  let target: Target | null = null;
  try {target = ids ? JSON.parse(ids) as Target : null;} catch {target = null;}
  const media = target ? 'movie' in target ? {type: 'movie' as const, ids: target.movie.ids} : {type: 'series' as const, ids: target.show.ids} : null;
  if (media) return new Set([...(/^tt\d+$/.test(media.ids.imdb ?? '') ? [media.ids.imdb!] : []), ...(Number(media.ids.tmdb) > 0 ? [`tmdb:${media.ids.tmdb}`, `${media.type}:${media.ids.tmdb}`] : [])]);
  const known = unpacked(item);
  return new Set(known ? [known.id, ...(/^tmdb:\d+$/.test(known.id) ? [`${known.type}:${known.id.slice(5)}`] : [])] : []);
}
/* The title they just started taken off their see-now list, if it is on it: see above. One read of the database to know (their
   choice and the play), and one of the list's kept pages when they have one. */
export async function begun(env: Env, hub: string, person: string, item: string) {
  const row = await env.DB.prepare('SELECT (SELECT items FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind = ?3) AS chosen, (SELECT ids FROM plays WHERE hub = ?1 AND person = ?2 AND item = ?4) AS ids')
    .bind(hub, person, SEE_NOW, item).first<{chosen: string | null; ids: string | null}>();
  const chosen = seeNowIn(row?.chosen);
  if (!chosen) return;
  const base = seeNowRow(chosen.list).cache!, keys = keysFor(row?.ids ?? null, item);
  const pages = (await env.DB.prepare('SELECT kind, items FROM rows_cache WHERE (hub = ?1 AND person = ?2 AND kind = ?3) OR (hub = ?1 AND person = ?2 AND kind > ?4 AND kind < ?5)')
    .bind(hub, person, base, `${base}.`, `${base}/`).all<{kind: string; items: string}>()).results.flatMap(page => {try {return [{...page, list: JSON.parse(page.items) as Item[]}];} catch {return [];}});
  const on = (one: Item) => keysOf(one).some(key => keys.has(key)), found = pages.flatMap(page => page.list).find(on);
  if (!found) return;
  const ids = {...(found.tmdb ? {tmdb: found.tmdb} : {}), ...(/^tt\d+$/.test(found.id) ? {imdb: found.id} : {})};
  const got = await deliver(env, hub, person, `seenow:${found.type}:${found.id}`, {kind: 'unlist', path: `/users/me/lists/${chosen.list}/items/remove`, body: {[found.type === 'movie' ? 'movies' : 'shows']: [{ids}]}});
  if (got === 'off') return;
  // It stops leading their Watchlist row at once: taken out of the kept pages (written only over what was read), as Trakt has the
  // list now or will once its wait is over (while the hub waits for Trakt nothing is read, so nothing brings it back meanwhile).
  await env.DB.batch([...pages.filter(page => page.list.some(on)).map(page => env.DB.prepare('UPDATE rows_cache SET items = ? WHERE hub = ? AND person = ? AND kind = ? AND items = ?')
    .bind(JSON.stringify(page.list.filter(one => !on(one))), hub, person, page.kind, page.items)), ...marks(env, 'watchlist', {hub, person})]);
  if (got === 'kept') await soon(env, hub, person);
}
