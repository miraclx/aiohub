/* What Activity notes of anyone's watching goes after half a year (PRIVACY.md): each viewing (sittings), the starts kept from before them,
   the files fetched (downloads) and the watchlist taps. Once a day from the cron, whatever else the run has to do, so a hub nobody
   plays on any more forgets too (a play report also clears its own hub's now and then: front.ts). When it last did is kept in `runs`
   (FORGET), for Background work. Times in these tables are in seconds. With it, TMDB's answers past their keep go (source.ts),
   the stream addresses kept for a play past theirs (front.ts, STREAM_KEEP: each write lets its person's own go too), and the log of
   each day's picks after PICKS_KEEP (foryou.ts, pick_days), and sign-ins to the site that ended (a sign-in lasts 30 days from its last use: api.ts), with
   their devices' notifications (push.ts; migrations/0088, the trigger). */
import type {Env} from './util';
import {FIVE_MINUTES, firstIn, now} from './util';
import {pruned} from './source';
import {STREAM_KEEP, STREAM_KIND} from './front';

export const FORGET = 'forget';
const KEEP = 180 * 86400, DAY = 86400, EARLY = 600, PICKS_KEEP = 60 * DAY;
// (By hub, so each table's own index by hub and time is used.)
const TABLES = [['sittings', 'updated'], ['starts', 'at'], ['fetches', 'last'], ['watchlist_taps', 'at']];
/* Looked at once an hour (the run at its start, every minute or every five: `every`), done once a day: a run that was missed leaves it
   to the next hour. */
export async function forget(env: Env, time: number, every = FIVE_MINUTES) {
  if (!firstIn(time, 3_600_000, every)) return;
  const at = now(), last = await env.DB.prepare('SELECT at FROM runs WHERE job = ?').bind(FORGET).first<{at: number}>();
  if (last && at - last.at < DAY - EARLY) return;
  await env.DB.batch([...TABLES.map(([table, column]) => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND ${column} < ?`).bind(at - KEEP)),
    pruned(env), env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(STREAM_KIND, `${STREAM_KIND}~`, at - STREAM_KEEP),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(at),
    env.DB.prepare('DELETE FROM pick_days WHERE hub IN (SELECT id FROM hubs) AND day < ?').bind(new Date((at - PICKS_KEEP) * 1000).toISOString().slice(0, 10)), env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(FORGET, at)]);
}
