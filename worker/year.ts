/* A year in review (docs/dev/features.md, Your year; learned:D-YR-1). Each person's year, worked out in the background from 19 Dec to
   31 Jan (src/data.ts, yearWorked), one person a run, and kept by hub, person and year (`years`, migrations/0098):
   - Their Trakt history for the year, when Trakt is connected to the hub: /sync/history from 1 January, PAGES pages of PAGE a run
     (with each play's length: extended=full), newest first, between two moments fixed when the read began, so a page never moves under
     it; once whole, topped up from where it ended at each later turn. Kept short (each play's Trakt id, when, which title, season and
     episode, and its length), never on page load. A read Trakt does not answer rests the person AGAIN; Trakt asking the hub to wait holds
     every read (trakt.ts, traktPause).
   - The hub's own record (sittings, watching together, downloads), which begins when they joined, or on 17 Nov 2026 for the first hub:
     richer where both have a play (how long it really played, who it was with), so a Trakt play the hub saw too (the same title, season
     and episode, within HALF_DAY) counts once, as the hub's.
   - Worked out again a day after the last time while the year runs, and once more after it ended: then kept as it was (`frozen`).
   What is kept: the facts (src/data.ts, YearFacts) and the short read. Never sent anywhere: their page, their manager's view of it, their
   own first daily row place (foryou.ts, stayOf) and one notification (yearTold, below) read it. Every key is the hub's and the person's. */
import type {Env} from './util';
import {getSecret, now, pausedSql} from './util';
import {LINK, brief, playedOf, readPages} from './trakt';
import {unpacked} from './here';
import {downloadsOf} from './rows';
import type {Item} from './rows';
import {pushTo} from './push';
import type {Note} from './push';
import {FINISHED_AT, NEAR_END, REVIEW_KIND, realYear, yearLines, yearOnHome, yearSpan, yearWorked} from '../src/data';
import type {YearFacts, YearTitle} from '../src/data';

// PAGE: Trakt history entries a page; PAGES: pages a run; MOST: the longest page parsed (a Worker on the Free plan has about ten
// milliseconds of processor time a run: level.ts says the same). AGAIN: how long a person rests after Trakt did not answer.
const PAGE = 100, PAGES = 2, MOST = 600_000, DAY = 86_400, AGAIN = 3600, HALF_DAY = 43_200;
const read = <T>(text: string | null | undefined, or: T): T => {try {return (JSON.parse(text ?? '') as T) ?? or;} catch {return or;}};
const iso = (at: number) => new Date(at * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');

/* ---------- the hub's time zone ---------- */
/* The hub's time zone: its manager's browser's, as their page last said it (api.ts, the page's state; src/live.ts), kept by hub. What a
   notification's evening and the latest night go by. None known: UTC. */
export const ZONE = 'zone';
export const knownZone = (zone: unknown): string | null => {
  if (typeof zone !== 'string' || !zone || zone.length > 64) return null;
  // (A real IANA zone: one Intl knows, named by its region; never a fixed offset.)
  if (!/^[A-Za-z]+(?:\/[A-Za-z0-9_+-]+){1,2}$/.test(zone) && zone !== 'UTC') return null;
  try {return new Intl.DateTimeFormat('en-US', {timeZone: zone}).resolvedOptions().timeZone;} catch {return null;}
};
/* Kept only when it changed: one write a move. */
export const keepZone = (env: Env, hub: string, zone: string) => env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, '#hub', ?2, ?3, ?4)
  ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items WHERE rows_cache.items <> excluded.items`).bind(hub, ZONE, now(), zone);
/* A moment in a time zone: its day (YYYY-MM-DD) and minutes after midnight there. Each day's offset is found once (at its noon, UTC). */
export function clockIn(zone: string | null) {
  const offsets = new Map<number, number>(), format = zone ? new Intl.DateTimeFormat('en-US', {timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'}) : null;
  const offsetOf = (at: number) => {
    if (!format) return 0;
    const day = Math.floor(at / DAY), kept = offsets.get(day);
    if (kept !== undefined) return kept;
    const noon = day * DAY + HALF_DAY, parts = Object.fromEntries(format.formatToParts(new Date(noon * 1000)).map(part => [part.type, part.value]));
    const offset = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour) % 24, Number(parts.minute)) / 1000 - noon;
    offsets.set(day, offset);
    return offset;
  };
  return (at: number) => {const local = at + offsetOf(at), date = new Date(local * 1000); return {day: date.toISOString().slice(0, 10), minutes: date.getUTCHours() * 60 + date.getUTCMinutes()};};
}

/* ---------- what was watched ---------- */
/* One play, from either place: when it ended (`at`) and began, what it was (`key`: the title as `<type>:<id>`, the id an IMDb id or
   tmdb:<n>), its name, season and episode for an episode, how long it played (minutes), whether it was seen to the end, and whose record
   it came from. */
export interface Played {at: number; start: number; key: string; type: 'movie' | 'series'; name: string; season?: number; episode?: number; minutes: number; finished: boolean; from: 'here' | 'trakt'}
/* Trakt's read, kept short: [Trakt's id, when (unix seconds), title, season (-1 for a film), episode, minutes], and each title once
   (`t`: name, type, IMDb and TMDB ids). `from` and `to`: what the read under way covers; `page`: the next page of it; `whole`: it is read. */
type Short = [number, number, string, number, number, number];
interface TraktTitle {n: string; y: 'movie' | 'series'; i?: string; d?: number}
export interface TraktRead {from: number; to: number; page: number; whole: boolean; e: Short[]; t: Record<string, TraktTitle>}
type Media = {title?: string; runtime?: number; ids?: {trakt?: number; imdb?: string | null; tmdb?: number | null}};
type Entry = {id?: number; watched_at?: string; type?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number; runtime?: number}};
const titleKey = (type: 'movie' | 'series', media: Media | undefined) => {
  const imdb = /^tt\d+$/.test(media?.ids?.imdb ?? '') ? media!.ids!.imdb! : '', tmdb = Number(media?.ids?.tmdb) > 0 ? Number(media!.ids!.tmdb) : 0;
  return imdb ? `${type}:${imdb}` : tmdb ? `${type}:tmdb:${tmdb}` : '';
};
/* Trakt's pages added to the read: each play once (by Trakt's id). */
export function addPage(kept: TraktRead, entries: Entry[]) {
  const had = new Set(kept.e.map(one => one[0]));
  for (const entry of entries) {
    const movie = entry.type === 'movie', type = movie ? 'movie' as const : 'series' as const, media = movie ? entry.movie : entry.show, key = titleKey(type, media), at = Math.floor(Date.parse(entry.watched_at ?? '') / 1000);
    if (!key || !(at > 0) || !entry.id || had.has(entry.id) || (!movie && (entry.episode?.season == null || entry.episode?.number == null))) continue;
    had.add(entry.id);
    kept.t[key] ??= {n: String(media?.title ?? '').slice(0, 200), y: type, ...(/^tt\d+$/.test(media?.ids?.imdb ?? '') ? {i: media!.ids!.imdb!} : {}), ...(Number(media?.ids?.tmdb) > 0 ? {d: Number(media!.ids!.tmdb)} : {})};
    const minutes = Math.max(0, Math.round(Number(movie ? entry.movie?.runtime : entry.episode?.runtime ?? entry.show?.runtime) || 0));
    kept.e.push([entry.id, at, key, movie ? -1 : Number(entry.episode!.season), movie ? -1 : Number(entry.episode!.number), minutes]);
  }
}
/* A step of reading their year from Trakt: 'whole' once it is all read to `until`, 'more' with pages left, 'failed' when Trakt did not
   answer. A read that is whole is topped up from where it ended. */
export async function readTrakt(env: Env, hub: string, person: string, kept: TraktRead | null, year: number, until: number): Promise<{kept: TraktRead; state: 'whole' | 'more' | 'failed'}> {
  const [start, end] = yearSpan(year), to = Math.min(until, end);
  let read: TraktRead = kept ?? {from: start, to, page: 1, whole: false, e: [], t: {}};
  if (read.whole) {if (read.to >= to - 60) return {kept: read, state: 'whole'}; read = {...read, from: read.to, to, page: 1, whole: false};}
  const got = await readPages<Entry>(env, hub, person, `/sync/history?start_at=${iso(read.from)}&end_at=${iso(read.to)}&extended=full`, {limit: PAGE, pages: PAGES, from: read.page, most: MOST});
  if (!got) return {kept: read, state: 'failed'};
  addPage(read, got.items);
  if (got.more) return {kept: {...read, page: read.page + got.read - (got.failed ? 1 : 0)}, state: got.failed ? 'failed' : 'more'};
  return {kept: {...read, whole: true, page: 1}, state: 'whole'};
}
/* Trakt's plays as plays: each seen to the end (that is what Trakt's history holds), its length as Trakt lists it. */
export const traktPlayed = (kept: TraktRead | null): Played[] => (kept?.e ?? []).flatMap(([, at, key, season, episode, minutes]) => {
  const title = kept!.t[key];
  return title ? [{at, start: at - minutes * 60, key, type: title.y, name: title.n, ...(season >= 0 ? {season, episode} : {}), minutes, finished: true, from: 'trakt' as const}] : [];
});
/* An app's id for a title: the title's own id, and for an episode its season and number (AIOMetadata's packed id: here.ts). */
function itemOf(item: string): {key: string; type: 'movie' | 'series'; season?: number; episode?: number} | null {
  const found = unpacked(item);
  if (!found) return null;
  const hex = item.replace(/-/g, ''), season = parseInt(hex.slice(18, 22), 16), episode = parseInt(hex.slice(22, 26), 16);
  return {key: `${found.type}:${found.id}`, type: found.type, ...(found.type === 'series' && season !== 0xffff && episode !== 0xffff ? {season, episode} : {})};
}
/* One sitting of the hub's own record (sittings, with its title's `plays` row): a play, unless it was a peek (trakt.ts, brief) or undone. */
export interface Sitting {item: string; started: number; updated: number; position: number; parts: string | null; reached: number; title: string; duration: number; over: number; carried?: number}
export function herePlayed(rows: Sitting[]): Played[] {
  return rows.flatMap(row => {
    const of = itemOf(row.item), ticked = (row.parts ?? '').split(' ').includes('marked'), played = playedOf(row) ?? 0;
    if (!of || (!ticked && brief(row, row.duration))) return [];
    // (One that picks up a finish where it kept its place is that watch going on: its time counts, its finish was counted. learned:D-MK-2.)
    const finished = !row.carried && (ticked || (row.over > 0 ? row.reached > 0 && row.position >= row.reached * NEAR_END : row.duration > 0 && row.position >= row.duration * FINISHED_AT));
    return [{at: row.updated, start: row.started, key: of.key, type: of.type, name: row.title, ...(of.season !== undefined ? {season: of.season, episode: of.episode} : {}), minutes: played / 60, finished, from: 'here' as const}];
  });
}
/* The two as one: a title known by either of its ids is one title (Trakt's titles say both), and a Trakt play the hub saw finished too
   counts once, as the hub's. */
export function merged(here: Played[], trakt: TraktRead | null): Played[] {
  const alias = new Map<string, string>();
  for (const [key, title] of Object.entries(trakt?.t ?? {})) if (title.i && title.d) alias.set(`${title.y}:tmdb:${title.d}`, key);
  const one = (play: Played): Played => ({...play, key: alias.get(play.key) ?? play.key});
  const ours = here.map(one), seen = ours.filter(play => play.finished);
  const theirs = traktPlayed(trakt).map(one).filter(play => !seen.some(mine => mine.key === play.key && mine.season === play.season && mine.episode === play.episode && Math.abs(mine.at - play.at) < HALF_DAY));
  return [...ours, ...theirs];
}

/* ---------- the year, worked out ---------- */
export interface Extra {together: {id: string; times: number}[]; downloads: number}
/* The facts (src/data.ts, YearFacts) from a year's plays, as `at` (unix seconds). `zone`: the hub's, for the latest night (none: not
   said). Pure. */
export function factsOf(plays: Played[], extra: Extra, how: {year: number; whole: boolean; since?: number; joined?: boolean; at: number; frozen?: boolean; zone: string | null}): YearFacts {
  const [start, end] = yearSpan(how.year), mine = plays.filter(play => play.at >= start && play.at < end).sort((a, b) => a.start - b.start || a.at - b.at);
  const utc = clockIn(null), local = how.zone ? clockIn(how.zone) : null;
  const titles = new Map<string, {type: 'movie' | 'series'; name: string; minutes: number; finishes: number; days: Map<string, number>; months: Set<number>}>();
  const months = new Array(12).fill(0), days = new Set<string>();
  let minutes = 0, films = 0, episodes = 0, late: YearFacts['late'];
  for (const play of mine) {
    const title = titles.get(play.key) ?? {type: play.type, name: play.name, minutes: 0, finishes: 0, days: new Map(), months: new Set<number>()}, day = utc(play.at).day;
    if (play.name) title.name = play.name;
    title.minutes += play.minutes; minutes += play.minutes; months[Number(day.slice(5, 7)) - 1] += play.minutes; title.months.add(Number(day.slice(5, 7)));
    if (play.minutes > 0 || play.finished) days.add(day);
    if (play.finished) {
      title.finishes++;
      if (play.type === 'movie') films++; else {episodes++; title.days.set(day, (title.days.get(day) ?? 0) + 1);}
    }
    titles.set(play.key, title);
    // The latest night: still watching after midnight, before 5 AM, in the hub's own time (the day it was then).
    if (local && play.name) {const end = local(play.at); if (end.minutes < 300 && (!late || end.minutes > late.clock)) late = {day: end.day, clock: end.minutes, name: play.name};}
  }
  // The ten that made the year: hours watched, a film seen to the end (and again), a show binged (three episodes or more in a day), and coming back to it.
  const scored = [...titles].filter(([, title]) => title.finishes > 0 || title.minutes >= 30).map(([key, title]) => {
    const most = Math.max(0, ...title.days.values()), again = title.type === 'movie' ? title.finishes > 1 : title.months.size >= 3;
    const score = title.minutes / 60 + (title.type === 'movie' ? 2 * Math.min(1, title.finishes) + 3 * Math.max(0, title.finishes - 1) : most >= 3 ? most / 2 : 0) + (title.type === 'series' ? title.months.size / 2 : 0);
    const why: YearTitle['why'] = title.type === 'series' && most >= 4 ? 'binged' : again ? 'returned' : title.type === 'movie' && title.finishes ? 'finished' : 'most';
    return {key, title, score, most, top: {id: key.slice(key.indexOf(':') + 1), type: title.type, name: title.name, why, minutes: Math.round(title.minutes), n: title.finishes} as YearTitle};
  }).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  const busiest = months.reduce((best, value, n) => value > months[best] ? n : best, 0);
  const binged = scored.filter(one => one.title.type === 'series' && one.most >= 3).sort((a, b) => b.most - a.most)[0];
  const sorted = [...days].sort();
  let streak: YearFacts['streak'], run = 0, from = '';
  sorted.forEach((day, n) => {
    run = n && Date.parse(day) - Date.parse(sorted[n - 1]) === DAY * 1000 ? run + 1 : 1; if (run === 1) from = day;
    if (!streak || run > streak.days) streak = {days: run, from, to: day};
  });
  const named = mine.filter(play => play.name), first = named[0], last = [...named].sort((a, b) => a.at - b.at).at(-1);
  return {year: how.year, whole: how.whole, ...(how.whole ? {} : {since: Math.max(start, how.since ?? start), ...(how.joined ? {joined: true} : {})}), made: how.at, ...(how.frozen ? {frozen: true} : {}),
    minutes: Math.round(minutes), films, episodes, shows: new Set(mine.filter(play => play.type === 'series' && play.finished).map(play => play.key)).size,
    titles: new Set(mine.filter(play => play.finished).map(play => play.key)).size, top: scored.slice(0, 10).map(one => one.top),
    ...(minutes > 0 ? {month: {month: busiest, minutes: Math.round(months[busiest])}} : {}), ...(streak && streak.days > 1 ? {streak} : {}), ...(late ? {late} : {}),
    ...(binged ? {binge: {name: binged.title.name, episodes: binged.most, day: [...binged.title.days].find(([, n]) => n === binged.most)![0]}} : {}),
    ...(extra.together.length ? {together: extra.together.slice(0, 3)} : {}),
    ...(first ? {first: {name: first.name, day: utc(first.at).day}} : {}), ...(last ? {last: {name: last.name, day: utc(last.at).day}} : {}), downloads: extra.downloads};
}
/* What the hub's own record holds of one person's year to `at`: their sittings, whom they watched together with most (people of this hub,
   each watch session once), and how many titles they downloaded; and from when it holds anything of theirs (`since`): when they joined
   (`joined`), or when the hub's own record begins, if that is later: when the hub was made, and never before RECORD_BEGAN. */
// When the hub's own record of each sitting began: sittings came on 17 Nov 2026 (migrations/0023); before, only each title's latest play.
export const RECORD_BEGAN = Date.UTC(2026, 10, 17) / 1000;
export async function hereOf(env: Env, hub: string, person: string, year: number, at: number): Promise<{here: Played[]; extra: Extra; since: number; joined: boolean}> {
  const [start, end] = yearSpan(year);
  const [sittings, together, downloads, joined] = await env.DB.batch([
    env.DB.prepare(`SELECT s.item, s.started, s.updated, s.position, s.parts, s.reached, p.title, p.duration, p.over, CASE WHEN s.follows > 0 AND EXISTS (SELECT 1 FROM sittings e WHERE e.hub = s.hub AND e.person = s.person AND e.item = s.item AND e.started = s.follows AND e.cut = 0) THEN 1 ELSE 0 END AS carried FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
      WHERE s.hub = ?1 AND s.person = ?2 AND s.undone = 0 AND s.updated >= ?3 AND s.updated < ?4`).bind(hub, person, start, end),
    env.DB.prepare(`SELECT o.person AS id, count(DISTINCT m.together) AS times FROM together_plays m JOIN together_people o ON o.together = m.together AND o.hub = m.hub AND o.person <> m.person AND o.joined > 0
      JOIN people p ON p.hub = o.hub AND p.id = o.person WHERE m.hub = ?1 AND m.person = ?2 AND m.started >= ?3 AND m.started < ?4 GROUP BY o.person ORDER BY times DESC, o.person LIMIT 3`).bind(hub, person, start, end),
    downloadsOf(env, hub, person, at),
    env.DB.prepare('SELECT p.created, h.created AS began FROM people p JOIN hubs h ON h.id = p.hub WHERE p.hub = ?1 AND p.id = ?2').bind(hub, person)]);
  const fetched = (downloads.results as {item: string; at: number; played?: number}[]).filter(row => !row.played && row.at >= start && row.at < end);
  const row = joined.results[0] as {created?: number; began?: number} | undefined, created = Number(row?.created) || start, kept = Math.max(RECORD_BEGAN, Number(row?.began) || 0);
  return {here: herePlayed(sittings.results as Sitting[]), extra: {together: together.results as {id: string; times: number}[], downloads: new Set(fetched.map(row => row.item)).size},
    since: Math.max(created, kept), joined: created >= kept};
}

/* ---------- the background step ---------- */
interface Due {hub: string; person: string; trakt: string; reading: number; at: number}
/* One person's year worked out (index.ts, steps.ts: `year`), at `time` (ms), while it is worked out (src/data.ts, yearWorked): someone with
   none yet this year, or whose read of Trakt is under way, or worked out a day ago or more while the year runs, or not since it ended;
   never someone resting after Trakt did not answer, nor someone who left. The one waited on longest first. True when it did work. */
export async function yearStep(env: Env, time: number): Promise<boolean> {
  const at = Math.floor(time / 1000), year = yearWorked(at);
  if (year === null) return false;
  const [, end] = yearSpan(year), over = at >= end;
  const due = await env.DB.prepare(`SELECT p.hub, p.id AS person, coalesce(y.trakt, '') AS trakt, coalesce(y.reading, 0) AS reading, coalesce(y.at, 0) AS at FROM people p
    LEFT JOIN years y ON y.hub = p.hub AND y.person = p.id AND y.year = ?1 WHERE p.left_at = 0 AND coalesce(y.rest, 0) <= ?2
      AND (y.person IS NULL OR (y.frozen = 0 AND (y.reading = 1 OR y.at <= ?2 - ?3 OR (?4 AND y.at < ?5)))) ORDER BY coalesce(y.at, 0), p.hub, p.id LIMIT 1`).bind(year, at, DAY, over ? 1 : 0, end).first<Due>();
  if (!due) return false;
  await yearFor(env, due.hub, due.person, year, at, due.trakt);
  return true;
}
/* One person's year, worked out at `at` (or the next step of reading their Trakt). */
export async function yearFor(env: Env, hub: string, person: string, year: number, at: number, trakt = ''): Promise<void> {
  const [, end] = yearSpan(year), link = env.TRAKT_CLIENT_ID ? await getSecret<{again?: boolean}>(env, hub, person, LINK) : null, keep = (sets: string, ...values: unknown[]) =>
    env.DB.prepare(`INSERT INTO years (hub, person, year) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING`).bind(hub, person, year).run().then(() => env.DB.prepare(`UPDATE years SET ${sets} WHERE hub = ?1 AND person = ?2 AND year = ?3`).bind(hub, person, year, ...values).run());
  let kept: TraktRead | null = null;
  if (link && !link.again) {
    const got = await readTrakt(env, hub, person, read<TraktRead | null>(trakt, null), year, at);
    if (got.state === 'failed') {await keep('trakt = ?4, rest = ?5', JSON.stringify(got.kept), at + AGAIN); return;}
    if (got.state === 'more') {await keep('trakt = ?4, reading = 1', JSON.stringify(got.kept)); return;}
    kept = got.kept;
  }
  const zone = knownZone((await env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(hub, ZONE).first<{items: string}>())?.items);
  const {here, extra, since, joined} = await hereOf(env, hub, person, year, at);
  const facts = factsOf(merged(here, kept), extra, {year, whole: !!kept, since, joined, at, frozen: at >= end, zone});
  await keep('trakt = ?4, reading = 0, facts = ?5, at = ?6, frozen = ?7, rest = 0', kept ? JSON.stringify(kept) : '', JSON.stringify(facts), at, at >= end ? 1 : 0);
}

/* ---------- read by others ---------- */
/* A person's year as their page reads it (api.ts): the facts, and who in this hub they name, as named now. null: none yet. */
export async function yearOf(env: Env, hub: string, person: string, at: number): Promise<{facts: YearFacts; names: Record<string, string>} | null> {
  const year = yearWorked(at);
  if (year === null) return null;
  const row = await env.DB.prepare('SELECT facts FROM years WHERE hub = ? AND person = ? AND year = ?').bind(hub, person, year).first<{facts: string}>(), facts = read<YearFacts | null>(row?.facts, null);
  if (!facts) return null;
  const ids = (facts.together ?? []).map(one => one.id), names = ids.length ? (await env.DB.prepare(`SELECT id, name FROM people WHERE hub = ? AND id IN (${ids.map(() => '?').join(', ')})`).bind(hub, ...ids).all<{id: string; name: string}>()).results : [];
  return {facts, names: Object.fromEntries(names.map(one => [one.id, one.name]))};
}
/* The ten titles of their year, in order, as their first daily row place lists them (rows.ts: `history_review_<year>`). */
export async function yearTitles(env: Env, hub: string, person: string, year: number): Promise<Item[]> {
  const facts = read<YearFacts | null>((await env.DB.prepare('SELECT facts FROM years WHERE hub = ? AND person = ? AND year = ?').bind(hub, person, year).first<{facts: string}>())?.facts, null);
  return (facts?.top ?? []).map(title => ({id: title.id, type: title.type, name: title.name, ...(title.id.startsWith('tmdb:') ? {tmdb: Number(title.id.slice(5))} : {})}));
}
/* The catalog their first daily row place is sent as (native.ts, forYouOf; rows.ts): every kind of title, and an id that says history, so
   AIOMetadata never hides what they watched from it (rows.ts, SERVED). */
export const yearCatalog = (year: number) => `history_review_${year}`;
export const YEAR_CATALOG = /^history_review_(\d{4})$/;
/* What their first daily row place holds while their year is on Home (src/data.ts, yearOnHome), for someone with a real year: the year's
   own pick, held like a kept one (foryou.ts, stayOf), so it never competes with the rest. Its `seed` lets them take it off Home (Not from
   this again, on the row's sheet), as any pick's title. */
export const yearPick = (facts: YearFacts) => ({kind: REVIEW_KIND, key: `${REVIEW_KIND}:${facts.year}`, name: `Your ${facts.year}`, type: 'movie' as const, serve: yearCatalog(facts.year), seed: `${REVIEW_KIND}:${facts.year}`, why: {title: `Your ${facts.year}`}});
/* The years held on Home at `at` (ms), by hub and person: one statement, for the batch a pick reads anyway (foryou.ts). Outside the window
   it reads nothing. */
export const yearsOnHome = (env: Env, time: number) => env.DB.prepare("SELECT hub, person, facts FROM years WHERE year = ? AND facts <> ''").bind(yearOnHome(Math.floor(time / 1000)) ?? 0);
export function heldYears(rows: {hub: string; person: string; facts: string}[]): Map<string, ReturnType<typeof yearPick>> {
  const out = new Map<string, ReturnType<typeof yearPick>>();
  for (const row of rows) {const facts = read<YearFacts | null>(row.facts, null); if (facts && realYear(facts)) out.set(`${row.hub}/${row.person}`, yearPick(facts));}
  return out;
}

/* ---------- the one notification ---------- */
/* "Your 2026 Is Ready", once for each person with a real year, on 26 Dec from 7 PM in the hub's own time (to midnight), to the devices where
   they turned notifications on and left "Your year in review" on (src/data.ts, MEMBER_KINDS). Its line is the first fact of their year.
   Never while they or their group are paused, or after they left: the rule an app's seat goes by (util.ts, pausedSql; learned:D-NT-2). Each person is looked at once: `told` is when (or -1, nothing to tell).
   A few people a run; it shares the run (steps.ts). True when it sent any. */
export const EVENING = 19, TOLD_AT_ONCE = 20;
export const yearTitle = (year: number) => `Your ${year} Is Ready`;
export async function yearTold(env: Env, time: number): Promise<boolean> {
  const at = Math.floor(time / 1000), year = new Date(time).getUTCFullYear(), [, end] = yearSpan(year), day = `${year}-12-26`;
  // (26 Dec somewhere from 7 PM to midnight: from 05:00 UTC that day to the end of the 27th, UTC, whatever the zone.)
  if (at < Date.parse(`${day}T05:00:00Z`) / 1000 || at >= end) return false;
  const rows = (await env.DB.prepare(`SELECT y.hub, y.person, y.facts, z.items AS zone FROM years y JOIN people p ON p.hub = y.hub AND p.id = y.person
    LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp
    LEFT JOIN rows_cache z ON z.hub = y.hub AND z.person = '#hub' AND z.kind = ?2 WHERE y.year = ?1 AND y.told = 0 AND y.facts <> '' AND NOT ${pausedSql('p', 'g')} ORDER BY y.hub, y.person LIMIT ${TOLD_AT_ONCE}`)
    .bind(year, ZONE).all<{hub: string; person: string; facts: string; zone: string | null}>()).results;
  let sent = false;
  for (const row of rows) {
    const here = clockIn(knownZone(row.zone))(at);
    if (here.day !== day || here.minutes < EVENING * 60) continue;
    const facts = read<YearFacts | null>(row.facts, null), line = facts && realYear(facts) ? yearLines(facts).lines[0] : undefined;
    if (line) {const note: Note = {title: yearTitle(year), body: line, open: '#/me/activity', ttl: 6 * 3600, urgency: 'normal'}; sent = (await pushTo(env, row.hub, row.person, note, undefined, REVIEW_KIND)).length > 0 || sent;}
    await env.DB.prepare('UPDATE years SET told = ? WHERE hub = ? AND person = ? AND year = ? AND told = 0').bind(line ? at : -1, row.hub, row.person, year).run();
  }
  return sent;
}
/* A year past its time goes (forget.ts): from February, every year before this one. */
export const yearsGone = (env: Env, at: number) => env.DB.prepare('DELETE FROM years WHERE year < ?').bind(yearWorked(at) ?? new Date(at * 1000).getUTCFullYear());
