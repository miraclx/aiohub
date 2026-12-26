/* What each Home listed and what was opened from it (learned:D-RC-1), on every hub: the record every row's hit rate and the credit of
   a start (credits.ts) are made from, so a ranker can learn from real starts. The front door (front.ts) already reads every row an
   app lists through someone's own setup (kept.ts, ticketOf: `parent`, the library id the apps know the row by) and every title page
   it opens; this notes them, behind the answer, never slowing or failing it. Nobody sees any of it change.

   - A row listed: its first titles (tags: 'm27205', a film by its TMDB id, or 'mtt0111161' by its IMDb id, as the person's own server
     names it: here.ts, unpacked; an episode is its show) and a hash of them, once a day a list (shown_lists, INSERT OR IGNORE); and for
     the screen (devices.ref, the sign-in it has here, never the id a device sends), the row and that list: when first and last, how
     many loads, the furthest page asked for (shown). One screen, row and list is written at most every EVERY: in between, this running
     copy counts the loads and writes them with the next (a copy that goes takes its few with it).
   - A title's page opened (/Items/<id>, or /Items?Ids=<one>): once in EVERY a screen and title (opens).
   - Every other way to a title the hub hears (WAYS, wayOf): a search (the app's own, /Items?searchTerm= or /Search/Hints: every
     Jellyfin app searches by one of the two), Continue Watching and Next Up, a title's More like this, a person's page, a genre's or
     a studio's. Noted as a row is, under the way's name in place of a library id, one list of titles to a write (a search's each
     answer is its own), so the night's credits can tell a title found on purpose, or carried on with, from one a row offered.
   - Never more than CAP writes a day for a running copy: past it, nothing more that day. The
     room's budget was 12,000 a day for the whole of it (learned:D-RC-1).
   Nothing here is anyone's address, sign-in or anything they typed; it goes with the person (worker/api.ts, the removal) and after its
   keep (forget.ts). */
import type {Env} from './util.ts';
import {dayOf, sha} from './util.ts';
import {unpacked} from './here.ts';

export const EVERY = 1800_000, CAP = 6000, FIRST = 20;
const listed = new Map<string, {written: number; list: string; loads: number; deepest: number}>(), opened = new Map<string, number>();
let today = '', writes = 0;
const spend = (n: number, at: number) => {const day = dayOf(at / 1000); if (day !== today) {today = day; writes = 0;} if (writes + n > CAP) return false; writes += n; return true;};
/* A title as noted: its tag (above), from the id the person's own server gave it; '' for an id that is not one of its titles. */
export const tagOf = (id: string) => {const known = unpacked(id); return !known ? '' : `${known.type === 'movie' ? 'm' : 's'}${known.id.startsWith('tmdb:') ? known.id.slice(5) : known.id}`;};
/* The titles a list answer holds, in order (its items' own ids), the first FIRST: read straight from the text, nothing parsed. */
export function titlesIn(text: string): string[] {
  const out: string[] = [], seen = new Set<string>(), found = /"Id":"([0-9a-fA-F-]{32,36})"/g;
  for (let match = found.exec(text); match && out.length < FIRST; match = found.exec(text)) {const tag = tagOf(match[1]); if (tag && !seen.has(tag)) {seen.add(tag); out.push(tag);}}
  return out;
}
interface Seat {hub: string; person: string; screen: string}
/* The ways to a title other than a row (above), as kept in place of a row's library id: never one, which is 32 hex digits. */
export const WAYS = ['search', 'continue', 'similar', 'person', 'browse'] as const;
export type Way = typeof WAYS[number];
/* The way a request the front door answers leads to titles (above), by its address (`lower`: its path in lower case) and query; '' for
   one that is none of these (a row, a title's page, anything else). */
export function wayOf(lower: string, query: URLSearchParams): Way | '' {
  const has = (name: string) => [...query].some(([key, value]) => key.toLowerCase() === name && value.trim() !== '');
  if (lower === '/search/hints' || has('searchterm')) return 'search';
  if (/^\/(?:(?:users\/[^/]+\/items|useritems)\/resume|shows\/nextup)$/.test(lower)) return 'continue';
  if (/^\/(?:items|movies|shows)\/[\w-]{1,80}\/similar$/.test(lower)) return 'similar';
  if (has('personids') || has('person')) return 'person';
  if (has('genreids') || has('genres') || has('studioids') || has('studios')) return 'browse';
  return '';
}
/* A row listed (`parent`: its library id; `from`: where in it the page starts), or titles listed by another `way` (above, the way in
   place of `parent`), noted as above. */
export async function noteShown(env: Env, seat: Seat, parent: string, from: number, text: string, at = Date.now(), way: Way | '' = '') {
  const row = way || parent.replace(/-/g, '').toLowerCase(), base = `${seat.hub}/${seat.person}/${seat.screen}/${row}`;
  if (!row || !seat.screen) return;
  // (A way's lists are each their own: what one search found is not another's.)
  const found = way ? titlesIn(text) : [], hash = way ? found.length ? (await sha(found.join(','))).slice(0, 16) : '' : '', key = way ? `${base}/${hash}` : base, had = listed.get(key);
  if (way && !hash) return;
  if (had && at - had.written < EVERY && dayOf(had.written / 1000) === dayOf(at / 1000)) {had.loads++; had.deepest = Math.max(had.deepest, from); return;}
  const titles = way ? found : from ? [] : titlesIn(text);
  if (!from && !titles.length) return;
  const list = way ? hash : from && had ? had.list : (await sha(titles.join(','))).slice(0, 16), day = dayOf(at / 1000), stamp = Math.floor(at / 1000), loads = (had?.loads ?? 0) + 1, deepest = Math.max(had?.deepest ?? 0, from);
  if (!list || !spend(titles.length ? 2 : 1, at)) return;
  if (listed.size > 5000) listed.clear();
  listed.set(key, {written: at, list, loads: 0, deepest: 0});
  await env.DB.batch([...titles.length ? [env.DB.prepare('INSERT OR IGNORE INTO shown_lists (hub, person, day, list, row, titles) VALUES (?, ?, ?, ?, ?, ?)').bind(seat.hub, seat.person, day, list, row, JSON.stringify(titles))] : [],
    env.DB.prepare(`INSERT INTO shown (hub, person, day, screen, row, list, first, last, loads, deepest) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?8, ?9)
      ON CONFLICT (hub, person, day, screen, row, list) DO UPDATE SET last = excluded.last, loads = shown.loads + excluded.loads, deepest = max(shown.deepest, excluded.deepest)`).bind(seat.hub, seat.person, day, seat.screen, row, list, stamp, loads, deepest)]);
}
/* A title's page opened (`id`, as the app asked for it), noted as above. */
export async function noteOpen(env: Env, seat: Seat, id: string, at = Date.now()) {
  const title = tagOf(id), key = `${seat.hub}/${seat.person}/${seat.screen}/${title}`;
  if (!title || !seat.screen || at - (opened.get(key) ?? 0) < EVERY || !spend(1, at)) return;
  if (opened.size > 5000) opened.clear();
  opened.set(key, at);
  await env.DB.prepare('INSERT OR IGNORE INTO opens (hub, person, screen, title, at) VALUES (?, ?, ?, ?, ?)').bind(seat.hub, seat.person, seat.screen, title, Math.floor(at / 1000)).run();
}
/* What this running copy remembers, let go (tests/entry.ts, as a copy just started). */
export const forgetShown = () => {listed.clear(); opened.clear(); writes = 0;};
