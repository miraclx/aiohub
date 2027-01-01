/* What was played, sitting by sitting, as the hub's Activity reads it: the one read of a week's sittings, and the rules for which of
   them are shown and which finished a title. The site's Activity (api.ts, sittingsOf) and an AIOStreams app's Activity
   (appactivity.ts) read them here, so the two never say different things. */
import {FINISHED_AT, NEAR_END, PAUSED_HEARD, movedOn} from '../src/data';
import {brief} from './trakt';
import type {Env} from './util';

/* Activity's page: a week (api.ts, activity; appactivity.ts, a page of an app's history). */
export const WEEK = 7 * 86400;
/* Whose lines Activity reads (learned:D-AC-2): some people and some groups, everyone in any of them once (a group: the people in it
   now, with all that is kept of each), or, null, the hub's. `within`: that as SQL on a column of person ids, bound at ?n as `whoseOf`
   gives it: one person alone, their id; else one JSON value, {"p": people, "g": groups}, read by json_each, so any number picked is
   one parameter and one query (a group's people by a subquery: D1 binds 100 values at most). */
export type Whose = {people: string[]; groups: string[]} | null;
const alone = (whose: Whose) => !!whose && !whose.groups.length && whose.people.length === 1;
export const within = (whose: Whose, column: string, n: number) => !whose ? '' : alone(whose) ? `AND ${column} = ?${n}`
  : `AND ${column} IN (SELECT value FROM json_each(?${n}, '$.p') UNION SELECT id FROM people WHERE hub = ?1 AND grp IN (SELECT value FROM json_each(?${n}, '$.g')))`;
export const whoseOf = (whose: Whose) => !whose ? '' : alone(whose) ? whose.people[0] : JSON.stringify({p: whose.people, g: whose.groups});
/* Each sitting of the week to `to` as Activity reads it (api.ts, sittingsOf; appactivity.ts), folded and with `moved` (src/data.ts, movedOn), before any
   is left out of the page; the tests ask it as of any moment (tests/entry.ts, /api/__test/heard). */
export async function readSittings(env: Env, hub: string, time: number, to: number, whose: Whose) {
  // The manager sees everyone (`person` unset), or whose they asked for; an invited person sees only themselves. Each sitting of the
  // week to `to` (front.ts), with its title; the week to now with no end (a report's time is the app's request's, never checked
  // against the clock here).
  const upto = to < time ? to : Number.MAX_SAFE_INTEGER;
  // `version`: the version it played, in brief ("1080p · 12.4 GB"; front.ts, versionOf), when known; `source`, where that version came
  // from, in one word ("TorBox"; front.ts, sourceWord), when known; `subtitles`, the subtitle it started with as the hub chose it, said
  // ("English · Full (Always)"; front.ts, subtitlePick), when known. (Its own id, `version_id`, stays in the database.) `before`: the
  // versions it started, in order (`tried`; learned:D-VR-3), and the places it was heard from (`wheres`; learned:D-AC-8), read into its
  // `trail` (trailOf), from which Activity says what changed as it played (momentsOf).
  const rows = await env.DB.prepare(`SELECT s.person, s.item, s.started, p.title, p.detail, s.position, p.duration, s.device, s.playing, s.paused, s.since, s.updated, s.played, p.art, s.place, s.net, s.parts, s.pauses, s.idle, p.over, s.reached, s.undone, s.reports, s.sent, s.pace, s.still, s.version, s.source, s.subtitles, s.tried, s.wheres, s.version_id, s.cut, CASE WHEN s.follows > 0 AND EXISTS (SELECT 1 FROM sittings e WHERE e.hub = s.hub AND e.person = s.person AND e.item = s.item AND e.started = s.follows AND e.cut = 0) THEN 1 ELSE 0 END AS carried, t.together, t.lead, t.lead_started FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item LEFT JOIN together_plays t ON t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started WHERE s.hub = ?1 AND s.updated > ?2 AND s.updated <= ?3 ${within(whose, 's.person', 4)} ORDER BY s.updated DESC LIMIT 1000`).bind(...(whose ? [hub, to - WEEK, upto, whoseOf(whose)] : [hub, to - WEEK, upto])).all();
  // One with too little played is left out once it is over (see brief); while it may still be playing, it shows; and when an app ticked it.
  // A title marked unwatched after it was played is a line of its own (front.ts, unmarked: `undone`), always shown.
  // `carried`: it picks up a finish where that kept its place (front.ts, carriedFrom; learned:D-MK-2): the same watch, said so.
  // A stretch in which nothing was played, the player only opened again where it was left (the app back from sleep, paused on
  // the same spot), is no new viewing: it is folded into the one before it on that title and device, which keeps when it was
  // last heard and says when it was opened again (`reopened`, the latest such).
  // A sitting cut where who was watching together changed (front.ts, note; learned:D-WT-1) is over: never shown as playing, and never
  // folded into, as the next one has other people (or none).
  // (What such a stretch changed is the viewing's: it is last heard from where the later one was, on the version that one played, and
  // the later one's places and versions go on after its own: carriedOn. learned:D-AC-8.)
  type Row = {person: string; item: string; device: string; position: number; playing: number; paused: number; updated: number; played: number; parts: string | null; started: number; duration: number; undone: number; reopened?: number; reports: number; sent: number; pace: number; still: number; since: number; cut: number; trail: Trail} & Kept;
  const idle = (row: Row) => !row.undone && !!row.parts && row.parts.split(' ').every(part => {const [a, b] = part.split('-').map(Number); return !(b - a >= 2);}), folded: Row[] = [], prior = new Map<string, Row>();
  for (const row of [...rows.results as (Row & {tried?: string | null; wheres?: string | null; version_id?: string | null})[]].sort((a, b) => a.started - b.started)) {
    row.trail = trailOf(row); delete row.tried; delete row.wheres; delete row.version_id;
    if (row.cut) Object.assign(row, {playing: 0, paused: 0});
    const key = `${row.person}/${row.item}/${row.device}`, before = prior.get(key);
    if (before && !before.undone && !before.cut && idle(row) && Math.abs(row.position - before.position) <= 5) {Object.assign(before, {updated: Math.max(before.updated, row.updated), played: Math.max(before.played, row.played), playing: row.playing, paused: row.paused, reopened: row.started, reports: before.reports + row.reports, sent: (before.sent ?? 0) + (row.sent ?? 0), pace: row.pace, still: row.still}); carriedOn(before, row); continue;}
    prior.set(key, row); folded.push(row);
  }
  // Which paused ones their person has moved on from (src/data.ts, movedOn: learned:D-ON-1), from all of them, before any is left out.
  movedOn(folded);
  return folded;
}
/* What a sitting kept of where it was heard from and which versions it started, in order (learned:D-AC-8, D-VR-3). `versions`: as
   `tried` keeps them (front.ts, note): `id` its own id, `d` in brief, `w` the source in one word, `t` the seconds into the sitting it
   started, `p` the position it started at, `e` the position last heard on one left; one from before `tried` was kept is its own
   columns, with no position. `places`: as `wheres` keeps them: `l` the place, `n` the network, `t` and `p` likewise; one from before
   `wheres` was kept is its own place and network. */
export interface Trail {versions: {id?: string | null; d?: string | null; w?: string | null; t: number; p?: number; e?: number}[]; places: {l?: string | null; n?: string | null; t: number; p?: number}[]}
type Kept = {place?: string | null; net?: string | null; version?: string | null; source?: string | null; position: number; started: number};
const listOf = <T>(kept: string | null | undefined): T[] => {try {const read = JSON.parse(kept ?? '[]'); return Array.isArray(read) ? read.filter(one => one && typeof one === 'object').map(one => ({...one, t: Number(one.t) || 0})) : [];} catch {return [];}};
export function trailOf(row: Kept & {tried?: string | null; wheres?: string | null; version_id?: string | null}): Trail {
  const versions = listOf<Trail['versions'][number]>(row.tried), places = listOf<Trail['places'][number]>(row.wheres);
  return {versions: versions.length || !(row.version_id || row.version) ? versions : [{id: row.version_id, d: row.version, w: row.source, t: 0}],
    places: places.length || !(row.place || row.net) ? places : [{l: row.place, n: row.net, t: 0}]};
}
/* A stretch folded into the viewing before it (readSittings): that one's places and versions go on with this one's, each at its
   seconds into the viewing, and the viewing is last heard from where this one was, on the version it played. */
function carriedOn(before: Kept & {trail: Trail}, row: Kept & {trail: Trail}) {
  const later = row.started - before.started, last = before.trail.versions[before.trail.versions.length - 1];
  if (row.trail.versions.length && last && last.e === undefined && last.p !== undefined) last.e = before.position;
  before.trail.versions.push(...row.trail.versions.map(one => ({...one, t: one.t + later, p: one.p ?? row.position})));
  before.trail.places.push(...row.trail.places.map(one => ({...one, t: one.t + later, p: one.p ?? row.position})));
  if (row.place || row.net) Object.assign(before, {place: row.place, net: row.net});
  if (row.version || row.source) Object.assign(before, {version: row.version, source: row.source});
}
/* What changed as a sitting played, in the order it happened (learned:D-AC-8), for Activity to say (src/activity.tsx, momentsOf): each
   `t` seconds into the sitting and `at` the position then. `net` and `place`: heard from another network or place than the last one
   known, from and to (one not known is no change). `was` and `now`: another version started (learned:D-VR-3), each in brief with its
   source; `on`, how long the sitting had been on the one left; `unplayed`, that one's position never moved (where it is known). The
   same version started again (its own id: a player opened again on the file it had) is no change. */
export interface Moment {t: number; at?: number; net?: [string, string]; place?: [string, string]; was?: {version?: string; source?: string}; now?: {version?: string; source?: string}; on?: number; unplayed?: 1}
export function momentsOf(trail: Trail): Moment[] {
  const out: Moment[] = [], said = (one: Trail['versions'][number]) => ({...(one.d ? {version: one.d} : {}), ...(one.w ? {source: one.w} : {})});
  let net = '', place = '';
  for (const one of trail.places) {
    const moved: Moment = {t: one.t, ...(one.p === undefined ? {} : {at: one.p}), ...(net && one.n && one.n !== net ? {net: [net, one.n]} : {}), ...(place && one.l && one.l !== place ? {place: [place, one.l]} : {})};
    net = one.n || net; place = one.l || place;
    if (moved.net || moved.place) out.push(moved);
  }
  let on = trail.versions[0];
  for (const one of trail.versions.slice(1)) {
    if (on.id && on.id === one.id) {on = {...on, ...(one.e === undefined ? {} : {e: one.e})}; continue;}
    out.push({t: one.t, ...(one.p === undefined ? {} : {at: one.p}), was: said(on), now: said(one), on: Math.max(0, one.t - on.t), ...(on.p !== undefined && on.e !== undefined && on.e <= on.p ? {unplayed: 1} : {})});
    on = one;
  }
  // (In the order they happened; two in the same second, as they were kept: where it was heard from, then the version.)
  return out.map((one, n) => [one, n] as const).sort((a, b) => a[0].t - b[0].t || a[1] - b[1]).map(([one]) => one);
}
/* Whether Activity shows a sitting (learned:D-AC-1): one with too little played (trakt.ts, brief) is left out once it is over; while it
   may still be playing it shows, and so does one an app ticked as watched (the app said it was finished, owner, 11 Dec) and a title
   marked unwatched after it was played (`undone`). */
export const shown = (row: {undone?: number | null; playing?: number | null; paused?: number | null; updated: number; started: number; parts?: string | null; duration: number}, time: number) =>
  !!row.undone || (!!row.playing && time - row.updated < (row.paused ? PAUSED_HEARD : 900)) || !brief(row, row.duration) || ticked(row);
/* An app ticked the title as watched in this sitting. */
export const ticked = (row: {parts?: string | null}) => (row.parts ?? '').split(' ').includes('marked');
/* Whether a sitting finished its title, as Activity says finished (learned:D-MK-1): ticked as watched in an app, or played to FINISHED_AT
   of its listed length; one known to run longer than listed (`over`), to within 5% of where earlier sittings of it got (`reached`). */
export const finishedIn = (row: {parts?: string | null; over?: number | null; reached?: number | null; position: number; duration: number}) =>
  ticked(row) || (row.over ? (row.reached ?? 0) > 0 && row.position >= row.reached! * NEAR_END : row.duration > 0 && row.position >= row.duration * FINISHED_AT);
