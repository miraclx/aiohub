/* What Activity notes of anyone's watching goes after half a year (PRIVACY.md): each viewing (sittings), the starts kept from before them,
   the files fetched (downloads), the watchlist taps and when each person was last on a circle's TV (circle_seen). Once a day from the cron, whatever else the run has to do, so a hub nobody
   plays on any more forgets too. When it last did is kept in `runs`
   (FORGET), for Background work. Times in these tables are in seconds. With it, TMDB's answers past their keep go (source.ts),
   the stream addresses kept for a play past theirs (front.ts, STREAM_KEEP), and the log of
   each day's picks after PICKS_KEEP (foryou.ts, pick_days), and sign-ins to the site that ended (a sign-in lasts 30 days from its last use: api.ts), with
   their devices' notifications (push.ts; migrations/0088, the trigger), a year in review once its January is over (year.ts, yearsGone),
   the record of notifications sent after NOTES_KEEP (push.ts, noteSent), what was known of the versions offered after VERSIONS_KEEP
   (front.ts, offered), where versions come from after HEARD_KEEP (streams.ts: each write lets its person's older ones go; here, the
   rows of people heard from no more), and the sizes kept before the version record (rows_cache 'size:', written until 25 Dec 2026).
   And what the apps' own requests once let go now and then, all of it here and nowhere else: watching together's sessions, their people
   and their plays past half a year, the subtitle counts past KEEP_SUBTITLES, the titles' kin past KEEP_KIN and the versions exchanged
   past PAIR_KEEP (front.ts), the clips past CLIP_HOLD, circle sign-ins and Quick Connect codes that ended, and the request counts past
   REQUESTS_KEEP days (requests.ts). Each is read with its own age or end, so one left until the day's run is never used; and each lives
   minutes or a few a day is written, so a day of them is a few rows: none needs the five-minute run.
   Once, at the first of these hourly looks to find it not done (FOLDED in `runs`): each title kept under two forms of its id folded into
   one (foldIds, below). */
import type {Env} from './util';
import {FIVE_MINUTES, firstIn, now} from './util';
import {pruned} from './source';
import {CLIP_HOLD, KEEP_KIN, KEEP_SUBTITLES, KIN_KIND, PAIR_KEEP, PAIR_KIND, STREAM_KEEP, STREAM_KIND, VERSIONS_KEEP} from './front';
import {REQUESTS_KEEP, today} from './requests';
import {GONE} from './rows';
import {HEARD, HEARD_KEEP} from './streams';
import {canonicalSql} from './here';
import {yearsGone} from './year';
import {NOTES_KEEP} from './push';

export const FORGET = 'forget';
const KEEP = 180 * 86400, DAY = 86400, EARLY = 600, PICKS_KEEP = 60 * DAY;
// (By hub, so each table's own index by hub and time is used.)
const TABLES = [['sittings', 'updated'], ['starts', 'at'], ['fetches', 'last'], ['watchlist_taps', 'at'], ['circle_seen', 'at'], ['together', 'started'], ['together_people', 'invited'], ['together_plays', 'started']];
/* Looked at once an hour (the run at its start, every minute or every five: `every`), done once a day: a run that was missed leaves it
   to the next hour. */
export async function forget(env: Env, time: number, every = FIVE_MINUTES) {
  if (!firstIn(time, 3_600_000, every)) return;
  // (One read for both: when this last ran, and whether the fold below was done.)
  const at = now(), runs = (await env.DB.prepare('SELECT job, at FROM runs WHERE job IN (?, ?)').bind(FORGET, FOLDED).all<{job: string; at: number}>()).results, last = runs.find(row => row.job === FORGET);
  if (!runs.some(row => row.job === FOLDED)) await foldIds(env, at);
  if (last && at - last.at < DAY - EARLY) return;
  await env.DB.batch([...TABLES.map(([table, column]) => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND ${column} < ?`).bind(at - KEEP)),
    pruned(env), env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(STREAM_KIND, `${STREAM_KIND}~`, at - STREAM_KEEP),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(at), yearsGone(env, at), env.DB.prepare('DELETE FROM notes_sent WHERE at < ?').bind(at - NOTES_KEEP),
    env.DB.prepare('DELETE FROM versions WHERE at < ?').bind(at - VERSIONS_KEEP), env.DB.prepare('DELETE FROM rows_cache WHERE kind = ? AND at < ?').bind(HEARD, at - HEARD_KEEP),
    env.DB.prepare("DELETE FROM rows_cache WHERE kind >= 'size:' AND kind < 'size;' AND at < ?").bind(at - 7 * DAY),
    env.DB.prepare('DELETE FROM subtitles WHERE hub IN (SELECT id FROM hubs) AND hour < ?').bind(Math.floor(at / 3600) - KEEP_SUBTITLES),
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(KIN_KIND, `${KIN_KIND}~`, at - KEEP_KIN),
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(PAIR_KIND, `${PAIR_KIND}~`, at - PAIR_KEEP),
    // (A list noted gone that no step took up, for someone who shares nothing and has no see-now list: a week on, nothing to do with it.)
    env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(GONE, `${GONE}~`, at - 7 * DAY),
    env.DB.prepare('DELETE FROM clips WHERE at < ?').bind(at - CLIP_HOLD), env.DB.prepare('DELETE FROM circle_gates WHERE expires < ?').bind(at), env.DB.prepare('DELETE FROM quick WHERE expires < ?').bind(at),
    ...['requests', 'requests_people'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE day < ?`).bind(today((at - REQUESTS_KEEP * DAY) * 1000))),
    env.DB.prepare('DELETE FROM pick_days WHERE hub IN (SELECT id FROM hubs) AND day < ?').bind(new Date((at - PICKS_KEEP) * 1000).toISOString().slice(0, 10)), env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(FORGET, at)]);
}
/* One form per title (learned:L-AM-07; here.ts, canonical): apps sent the same title's id in two forms, and each was its own play here (one
   person had 12 titles twice), so Activity showed two lines for one title. From 9 Dec every id is kept in its one form as it is written;
   this folds what was kept before, once for the whole site, in one batch (all or nothing), then notes it done (FOLDED), so it never runs
   again (and run again, it would find nothing: every statement only touches ids not in their one form). For each title kept twice by one
   person: one play row, with the furthest position, length and point reached, its Trakt ids, title and picture, and from whichever of
   the two was heard from last, the rest (device, place, what Trakt was told); marked unwatched only if that came after the latest play of
   either. Every sitting, watching together line and Trakt call waiting is moved to the one form (each sitting keeps its own start, so
   the earliest start stays); one of two at the very same second is the same sitting twice, and goes. The files fetched (kept without
   dashes) likewise. Migrations only add, so this is done here and not in one. */
export const FOLDED = 'once:ids';
export async function foldIds(env: Env, at = now()) {
  const one = (column: string) => canonicalSql(column), flat = canonicalSql('item', true);
  // A field taken from whichever of the two rows was heard from last (`o`: the row under the other form).
  const newer = (field: string) => `CASE WHEN o.updated > plays.updated THEN o.${field} ELSE plays.${field} END`;
  await env.DB.batch([
    // A title kept only in another form: moved to the one form (where both are kept, it stays as it is, for the next two).
    env.DB.prepare(`UPDATE OR IGNORE plays SET item = ${one('item')} WHERE item <> ${one('item')}`),
    env.DB.prepare(`UPDATE plays SET position = max(plays.position, o.position), duration = max(plays.duration, o.duration), over = max(plays.over, o.over),
      ids = coalesce(plays.ids, o.ids), title = CASE WHEN plays.title = '' THEN o.title ELSE plays.title END, detail = CASE WHEN plays.detail = '' THEN o.detail ELSE plays.detail END,
      art = CASE WHEN plays.art = '' THEN o.art ELSE plays.art END, playing = ${newer('playing')}, paused = ${newer('paused')}, since = ${newer('since')}, device = ${newer('device')},
      place = ${newer('place')}, net = ${newer('net')}, parts = ${newer('parts')}, pauses = ${newer('pauses')}, idle = ${newer('idle')}, scrobbled = ${newer('scrobbled')},
      scrobbled_at = ${newer('scrobbled_at')}, scrobbled_was = ${newer('scrobbled_was')},
      unwatched = CASE WHEN max(plays.unwatched, o.unwatched) > max(plays.updated, o.updated) THEN max(plays.unwatched, o.unwatched) ELSE 0 END, updated = max(plays.updated, o.updated)
      FROM plays o WHERE o.hub = plays.hub AND o.person = plays.person AND o.item <> plays.item AND ${one('o.item')} = plays.item`),
    env.DB.prepare(`DELETE FROM plays WHERE item <> ${one('item')} AND EXISTS (SELECT 1 FROM plays c WHERE c.hub = plays.hub AND c.person = plays.person AND c.item = ${one('plays.item')})`),
    ...['sittings', 'together_plays'].flatMap(table => [env.DB.prepare(`UPDATE OR IGNORE ${table} SET item = ${one('item')} WHERE item <> ${one('item')}`), env.DB.prepare(`DELETE FROM ${table} WHERE item <> ${one('item')}`)]),
    env.DB.prepare(`UPDATE trakt_outbox SET item = ${one('item')} WHERE item <> ${one('item')}`),
    env.DB.prepare(`UPDATE OR IGNORE fetches SET item = ${flat} WHERE item <> ${flat}`), env.DB.prepare(`DELETE FROM fetches WHERE item <> ${flat}`),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(FOLDED, at),
  ]);
}
