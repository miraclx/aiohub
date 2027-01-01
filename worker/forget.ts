/* What Activity notes of anyone's watching goes after half a year (PRIVACY.md): each viewing (sittings), the starts kept from before them,
   the files fetched (downloads), the watchlist taps and when each person was last on a circle's TV (circle_seen). Once a day from the cron, whatever else the run has to do, so a hub nobody
   plays on any more forgets too. When it last did is kept in `runs`
   (FORGET), for Background work. Times in these tables are in seconds. With it, TMDB's answers past their keep go (source.ts),
   the stream addresses kept for a play past theirs (front.ts, STREAM_KEEP, PLAY_KEEP), and the log of
   each day's picks after PICKS_KEEP (foryou.ts, pick_days), and sign-ins to the site that ended (a sign-in lasts 30 days from its last use: api.ts), with
   their devices' notifications (push.ts; migrations/0088, the trigger), a year in review once its January is over (year.ts, yearsGone),
   the record of notifications sent after NOTES_KEEP (push.ts, noteSent), what was known of the versions offered after VERSIONS_KEEP
   (front.ts, offered), where versions come from after HEARD_KEEP (streams.ts: each write lets its person's older ones go; here, the
   rows of people heard from no more), likewise the next episodes' lookups made ahead after WARM_KEEP (warm.ts), the sizes kept before the version record (rows_cache 'size:', written until 25 Dec 2026, all of them),
   and what was kept of each Home past its keep (shown.ts, credits.ts; migration 0121: what each row listed and each page opened after
   30 days, credits after 180, each row's days after 400; migration 0127: each Home's order and each hub's day of starts after 400).
   And what the apps' own requests once let go now and then, all of it here and nowhere else: watching together's sessions, their people
   and their plays past half a year, the subtitle counts past KEEP_SUBTITLES, the titles' kin past KEEP_KIN and the versions exchanged
   past PAIR_KEEP (front.ts), the clips past CLIP_HOLD, circle sign-ins and Quick Connect codes that ended, and the request counts past
   REQUESTS_KEEP days (requests.ts). Each is read with its own age or end, so one left until the day's run is never used; and each lives
   minutes or a few a day is written, so a day of them is a few rows: none needs the five-minute run.
   Once, at the first of these hourly looks to find it not done (TRACKS_GONE in `runs`): the Track counts deleted (forgetTracks, below).
   And once the same way (TRACK_COUNTS_GONE): the counts of whether apps play the audio and subtitle the hub picked (forgetTrackCounts).
   And once the same way (LINKS_KEPT): each row added by a list's link before 30 Dec 2026 given its list's page (linkrows.ts, keepLinks).
   And once the same way (BARE_KEPT): each fetch from before 31 Dec 2026 told whether it was asked for plainly (rows.ts, keepBare).
   And once the same way (SLEEVE_KEPT): each hub's choice of sleeve kept under its new name, from 1 Jan 2027 (sleeve.ts, keepSleeve). */
import type {Env} from './util';
import {FIVE_MINUTES, firstIn, logged, now} from './util';
import {pruned} from './source';
import {CLIP_HOLD, ENDED_HOLD, ENDED_KIND, KEEP_KIN, KEEP_SUBTITLES, KIN_KIND, PAIR_KEEP, PAIR_KIND, PLAY_KEEP, PLAY_KIND, STREAM_KEEP, STREAM_KIND, VERSIONS_KEEP} from './front';
import {REQUESTS_KEEP, today} from './requests';
import {BARE_KEPT, GONE, keepBare} from './rows';
import {HEARD, HEARD_KEEP, WARM, WARM_KEEP} from './streams';
import {yearsGone} from './year';
import {NOTES_KEEP} from './push';
import {LINKS_KEPT, keepLinks} from './linkrows';
import {SLEEVE_KEPT, keepSleeve} from './sleeve';

export const FORGET = 'forget';
const KEEP = 180 * 86400, DAY = 86400, EARLY = 600, PICKS_KEEP = 60 * DAY;
// (By hub, so each table's own index by hub and time is used.)
const TABLES = [['sittings', 'updated'], ['starts', 'at'], ['fetches', 'last'], ['watchlist_taps', 'at'], ['circle_seen', 'at'], ['together', 'started'], ['together_people', 'invited'], ['together_plays', 'started']];
const SHOWN_KEEP = 30 * DAY, CREDITS_KEEP = 180 * DAY, ROW_DAYS_KEEP = 400 * DAY, dayAgo = (at: number, keep: number) => new Date((at - keep) * 1000).toISOString().slice(0, 10);
/* Looked at once an hour (the run at its start, every minute or every five: `every`), done once a day: a run that was missed leaves it
   to the next hour. */
export async function forget(env: Env, time: number, every = FIVE_MINUTES) {
  if (!firstIn(time, 3_600_000, every)) return;
  // (One read for all six: when this last ran, and whether each of the once-only jobs is done.)
  const at = now(), runs = (await env.DB.prepare('SELECT job, at FROM runs WHERE job IN (?, ?, ?, ?, ?, ?)').bind(FORGET, TRACKS_GONE, TRACK_COUNTS_GONE, LINKS_KEPT, BARE_KEPT, SLEEVE_KEPT).all<{job: string; at: number}>()).results, last = runs.find(row => row.job === FORGET);
  if (!runs.some(row => row.job === TRACKS_GONE)) await logged('tracks', forgetTracks(env, at));
  if (!runs.some(row => row.job === TRACK_COUNTS_GONE)) await logged('track counts', forgetTrackCounts(env, at));
  if (!runs.some(row => row.job === LINKS_KEPT)) await logged('link rows', keepLinks(env, at));
  if (!runs.some(row => row.job === BARE_KEPT)) await logged('bare', keepBare(env, at));
  if (!runs.some(row => row.job === SLEEVE_KEPT)) await logged('sleeve', keepSleeve(env, at));
  if (last && at - last.at < DAY - EARLY) return;
  await env.DB.batch([...TABLES.map(([table, column]) => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND ${column} < ?`).bind(at - KEEP)),
    pruned(env), env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(STREAM_KIND, `${STREAM_KIND}~`, at - STREAM_KEEP),
    // (Where each device's play of a title was sent, and a play ended: front.ts, PLAY_KIND.)
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(PLAY_KIND, `${PLAY_KIND}~`, at - PLAY_KEEP), env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(ENDED_KIND, `${ENDED_KIND}~`, at - ENDED_HOLD),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(at), yearsGone(env, at), env.DB.prepare('DELETE FROM notes_sent WHERE at < ?').bind(at - NOTES_KEEP),
    env.DB.prepare('DELETE FROM versions WHERE at < ?').bind(at - VERSIONS_KEEP), env.DB.prepare('DELETE FROM rows_cache WHERE kind = ? AND at < ?').bind(HEARD, at - HEARD_KEEP),
    env.DB.prepare('DELETE FROM rows_cache WHERE kind = ? AND at < ?').bind(WARM, at - WARM_KEEP),
    // (All of them: nothing reads them since the version record. Once none is left on either copy, this goes too.)
    env.DB.prepare("DELETE FROM rows_cache WHERE kind >= 'size:' AND kind < 'size;'"),
    env.DB.prepare('DELETE FROM subtitles WHERE hub IN (SELECT id FROM hubs) AND hour < ?').bind(Math.floor(at / 3600) - KEEP_SUBTITLES),
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(KIN_KIND, `${KIN_KIND}~`, at - KEEP_KIN),
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(PAIR_KIND, `${PAIR_KIND}~`, at - PAIR_KEEP),
    // (A list noted gone that no step took up, for someone who shares nothing and has no see-now list: a week on, nothing to do with it.)
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(GONE, `${GONE}~`, at - 7 * DAY),
    env.DB.prepare('DELETE FROM clips WHERE at < ?').bind(at - CLIP_HOLD), env.DB.prepare('DELETE FROM circle_gates WHERE expires < ?').bind(at), env.DB.prepare('DELETE FROM quick WHERE expires < ?').bind(at),
    ...['requests', 'requests_people'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(today((at - REQUESTS_KEEP * DAY) * 1000))),
    env.DB.prepare('DELETE FROM pick_days WHERE hub IN (SELECT id FROM hubs) AND day < ?').bind(new Date((at - PICKS_KEEP) * 1000).toISOString().slice(0, 10)),
    ...['shown_lists', 'shown'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND day < ?`).bind(dayAgo(at, SHOWN_KEEP))), env.DB.prepare('DELETE FROM opens WHERE hub IN (SELECT id FROM hubs) AND at < ?').bind(at - SHOWN_KEEP),
    env.DB.prepare('DELETE FROM credits WHERE hub IN (SELECT id FROM hubs) AND day < ?').bind(dayAgo(at, CREDITS_KEEP)), env.DB.prepare('DELETE FROM row_days WHERE hub IN (SELECT id FROM hubs) AND day < ?').bind(dayAgo(at, ROW_DAYS_KEEP)),
    ...['home_days', 'start_days'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND day < ?`).bind(dayAgo(at, ROW_DAYS_KEEP))),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(FORGET, at)]);
}
/* The Track counts deleted, once (owner, 28 Dec: learned:L-PL-10). From 9 to 17 Dec 2026 the hub counted, by hub, day and app, whether
   play reports named their audio and subtitle tracks (rows_cache person 'report-tracks', kind 'tracks:' and the day); the count and its
   route went on 18 Dec, and nothing reads the rows. By their kind first, so the kind index finds them (tests/plans.mjs). In one batch
   with its marker (TRACKS_GONE), so it never runs again; run again, it would find none. Migrations only add, so this is done here and
   not in one. */
export const TRACKS_GONE = 'once:report-tracks';
export async function forgetTracks(env: Env, at = now()) {
  const [gone] = await env.DB.batch([env.DB.prepare("DELETE FROM rows_cache WHERE kind >= 'tracks:' AND kind < 'tracks;' AND person = 'report-tracks'"),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(TRACKS_GONE, at)]);
  console.log(JSON.stringify({tracks: {deleted: gone.meta.changes}}));
  return gone.meta.changes;
}
/* The counts of whether each app plays the audio and subtitle the hub picked deleted, once (owner, 29 Dec: "Remove it?" "Yes";
   learned:D-AU-2). From 29 Dec 2026 the hub counted them by hub, app and day (track_counts, migrations/0124) for a card under Hub,
   Playback, and kept each sitting's marks (sittings.tracks); it repeated what the Track counts had measured (above, learned:L-PL-10),
   and both the card and the counting went the same day. Every count goes, and every mark: the marks only on sittings heard from since
   the counting began (TRACKS_SINCE), as none before it has one, by the hub's sittings by time (sittings_recent). In one batch with its
   marker, so it never runs again; run again, it would find none. The table and the column stay, empty: migrations only add. */
export const TRACK_COUNTS_GONE = 'once:track-counts', TRACKS_SINCE = Date.UTC(2026, 11, 29) / 1000;
export async function forgetTrackCounts(env: Env, at = now()) {
  const [counts, marks] = await env.DB.batch([env.DB.prepare('DELETE FROM track_counts'),
    env.DB.prepare('UPDATE sittings SET tracks = NULL WHERE hub IN (SELECT id FROM hubs) AND updated >= ? AND tracks IS NOT NULL').bind(TRACKS_SINCE),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(TRACK_COUNTS_GONE, at)]);
  console.log(JSON.stringify({trackCounts: {deleted: counts.meta.changes, marks: marks.meta.changes}}));
  return counts.meta.changes + marks.meta.changes;
}
