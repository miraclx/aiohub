/* Whether each app plays the audio and the subtitle the hub picked (learned:D-AU-2): counts by hub, app and day, for Hub, Playback.
   The hub picks, for every version it answers with, the audio it starts on (front.ts, audioPick: learned:D-AU-1) and the subtitle
   (subtitlePick: learned:L-PL-02), and keeps both with the version (front.ts, offered: `ai`, `si`, -1 for subtitles off). The app's
   play reports say what it plays (Jellyfin's AudioStreamIndex and SubtitleStreamIndex, -1 for subtitles off), when it says (Odin does;
   Strand and Nuvio never did: learned:L-PL-10). Each sitting (a play, as Activity counts them) is counted once in each kind, at the first
   report the hub notes of it, in one of:
   - followed: the track its reports named is the hub's pick for the version it plays;
   - switched: another (for subtitles, off against on counts, either way);
   - unsaid: the hub picked one, and no report of the sitting has named a track yet;
   - nopick: the hub had nothing to compare: it picked none (one audio track, no subtitles, the person's own choice is the file's, no
     original language known), or the version played is not known (yet).
   The last two are provisional: a later report that names the track, or names the version, moves the sitting to where it belongs then
   (its count taken from the one it was in), so a sitting whose first report came before its version was kept, or that named its tracks
   only from its second report, is counted where it ends up. Followed and switched are final: a track named later that differs from the
   last one named counts the sitting once more under `later` (changed partway through: the person, or the app), whatever it changes to.
   Where: front.ts, note, at a noted report (every start and stop, a progress report at most once a minute, a pause or a change at once):
   the pick comes with the version record it reads anyway, the sitting's own marks (`tracks`, migrations/0124) with the sitting it reads
   anyway; what changed is written in the batch that writes the sitting anyway. Not counted: a tick (no report), a report counted for
   someone else in a watch session (the leader's own sitting counts that play), a sitting from before this (no marks: counted as it goes
   from its next noted report, as a fresh one). */
import type {Env} from './util';
import {now} from './util';
import type {TrackCount, TracksFound} from '../src/data';

export const TRACK_COUNTS_KEEP = 35, TRACKS_COUNTED = 30;
type Bucket = 'followed' | 'switched' | 'unsaid' | 'nopick';
/* One kind's mark on a sitting: the count it is in (`b`), the last track its reports named (`i`, none yet: absent), and whether it was
   counted as changed partway (`l`). */
interface Mark {b: Bucket; i?: number; l?: 1}
export interface Marks {a: Mark; s: Mark}
export const KINDS = ['audio', 'subtitle'] as const;
export const BUCKETS = ['followed', 'switched', 'unsaid', 'nopick', 'later'] as const;
const FINAL = new Set<Bucket>(['followed', 'switched']);
/* What a report says it plays: an audio track 0 or more; a subtitle track, or -1 for none. Anything else, nothing said. */
export const saidAudio = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 ? value as number : undefined;
export const saidSubtitle = (value: unknown) => Number.isInteger(value) && (value as number) >= -1 ? value as number : undefined;
const readMarks = (text: string | null | undefined): Marks | null => {
  if (!text) return null;
  try {const marks = JSON.parse(text) as Marks; return marks?.a?.b && marks?.s?.b ? marks : null;} catch {return null;}
};
function step(was: Mark | undefined, said: number | undefined, pick: number | undefined, kind: 'audio' | 'subtitle', delta: Record<string, number>): Mark {
  const named = said ?? was?.i, bucket: Bucket = pick === undefined ? 'nopick' : named === undefined ? 'unsaid' : named === pick ? 'followed' : 'switched';
  const add = (name: string, by: number) => {delta[`${kind}_${name}`] = (delta[`${kind}_${name}`] ?? 0) + by;};
  if (!was) {add(bucket, 1); return {b: bucket, ...(named !== undefined ? {i: named} : {})};}
  if (!FINAL.has(was.b)) {
    if (bucket !== was.b) {add(was.b, -1); add(bucket, 1);}
    return {b: bucket, ...(named !== undefined ? {i: named} : {})};
  }
  if (said === undefined || said === was.i) return was;
  if (!was.l) add('later', 1);
  return {...was, i: said, l: 1};
}
/* A noted report against the sitting's marks (`text`, as the sitting keeps them): the marks it leaves (`text`, unchanged when nothing
   changed) and what that adds to the counts (`delta`, by column; empty when nothing to write). */
export function tracksMarked(text: string | null | undefined, report: {AudioStreamIndex?: unknown; SubtitleStreamIndex?: unknown}, pick: {ai?: number; si?: number} | null) {
  const was = readMarks(text), delta: Record<string, number> = {};
  const marks: Marks = {a: step(was?.a, saidAudio(report.AudioStreamIndex), pick?.ai, 'audio', delta), s: step(was?.s, saidSubtitle(report.SubtitleStreamIndex), pick?.si, 'subtitle', delta)};
  for (const [name, by] of Object.entries(delta)) if (!by) delete delta[name];
  const next = JSON.stringify(marks);
  return {text: was && next === JSON.stringify(was) ? text ?? null : next, delta, first: !was};
}
const COLUMNS = KINDS.flatMap(kind => BUCKETS.map(bucket => `${kind}_${bucket}`));
export const dayOf = (stamp: number) => new Date(stamp * 1000).toISOString().slice(0, 10);
/* The statements that write a sitting's change to the counts, before the statement that writes the sitting: an upsert of the app's row of
   the day the sitting began, made only while `guard` (SQL over ?1 and on, bound to `binds`) holds, the same thing the sitting's own write
   holds by (its marks as read, or for a new one, that it is made), so two reports at once never count one change twice. And with a
   sitting's first count, the hub's days past TRACK_COUNTS_KEEP let go. */
export function tracksCounted(env: Env, hub: string, app: string, began: number, delta: Record<string, number>, first: boolean, guard: string, binds: unknown[]): D1PreparedStatement[] {
  if (!COLUMNS.some(column => delta[column])) return [];
  // (Every column, each by what this adds or takes, bound: one statement however the sitting moved. Never below none.)
  const at = binds.length + 4;
  return [env.DB.prepare(`INSERT INTO track_counts (hub, day, app, ${COLUMNS.join(', ')}) SELECT ?${at - 3}, ?${at - 2}, ?${at - 1}, ${COLUMNS.map((_, n) => `max(0, ?${at + n})`).join(', ')} WHERE ${guard}
    ON CONFLICT (hub, day, app) DO UPDATE SET ${COLUMNS.map((column, n) => `${column} = max(0, track_counts.${column} + ?${at + n})`).join(', ')}`).bind(...binds, hub, dayOf(began), app.slice(0, 60) || 'other', ...COLUMNS.map(column => Math.trunc(delta[column] ?? 0))),
    ...(first ? [env.DB.prepare('DELETE FROM track_counts WHERE hub = ? AND day < ?').bind(hub, dayOf(now() - TRACK_COUNTS_KEEP * 86400))] : [])];
}
/* Hub, Playback's card (src/settings.tsx, TracksCard): each app's counts over the last TRACKS_COUNTED days, the apps with a counted play
   alone, the most plays first, and the first day counted of those (`since`). Counted for the whole hub, never a person's. One statement,
   the hub's rows by their key (hub, day), a row an app a day. */
export async function tracksFound(env: Env, hub: string, time = now()): Promise<TracksFound> {
  const sums = COLUMNS.map(column => `sum(${column}) AS ${column}`).join(', ');
  const rows = (await env.DB.prepare(`SELECT app, min(day) AS first, ${sums} FROM track_counts WHERE hub = ? AND day >= ? GROUP BY app`).bind(hub, dayOf(time - (TRACKS_COUNTED - 1) * 86400)).all<Record<string, number> & {app: string; first: string}>()).results;
  const of = (row: Record<string, number>, kind: string): TrackCount => Object.fromEntries(BUCKETS.map(bucket => [bucket, row[`${kind}_${bucket}`] ?? 0])) as unknown as TrackCount;
  const apps = rows.map(row => ({app: row.app, audio: of(row, 'audio'), subtitle: of(row, 'subtitle')})).map(one => ({...one, plays: one.audio.followed + one.audio.switched + one.audio.unsaid + one.audio.nopick}))
    .filter(one => one.plays > 0).sort((a, b) => b.plays - a.plays || a.app.localeCompare(b.app));
  const first = rows.filter(row => apps.some(one => one.app === row.app)).map(row => row.first).sort()[0];
  return {apps, ...(first ? {since: Date.parse(`${first}T00:00:00Z`) / 1000} : {})};
}
