/* What Activity notes of anyone's watching goes after half a year (PRIVACY.md): each viewing (sittings), the starts kept from before them,
   the files fetched (downloads), the watchlist taps and when each person was last on a circle's TV (circle_seen). Once a day from the cron, whatever else the run has to do, so a hub nobody
   plays on any more forgets too. When it last did is kept in `runs`
   (FORGET), for Background work. Times in these tables are in seconds. With it, TMDB's answers past their keep go (source.ts),
   the stream addresses kept for a play past theirs (front.ts, STREAM_KEEP), and the log of
   each day's picks after PICKS_KEEP (foryou.ts, pick_days), and sign-ins to the site that ended (a sign-in lasts 30 days from its last use: api.ts), with
   their devices' notifications (push.ts; migrations/0088, the trigger), a year in review once its January is over (year.ts, yearsGone),
   the record of notifications sent after NOTES_KEEP (push.ts, noteSent), what was known of the versions offered after VERSIONS_KEEP
   (front.ts, offered), where versions come from after HEARD_KEEP (streams.ts: each write lets its person's older ones go; here, the
   rows of people heard from no more), the sizes kept before the version record (rows_cache 'size:', written until 25 Dec 2026, all of them),
   and what was kept of each Home past its keep (shown.ts, credits.ts; migration 0121: what each row listed and each page opened after
   30 days, credits after 180, each row's days after 400).
   And what the apps' own requests once let go now and then, all of it here and nowhere else: watching together's sessions, their people
   and their plays past half a year, the subtitle counts past KEEP_SUBTITLES, the titles' kin past KEEP_KIN and the versions exchanged
   past PAIR_KEEP (front.ts), the clips past CLIP_HOLD, circle sign-ins and Quick Connect codes that ended, and the request counts past
   REQUESTS_KEEP days (requests.ts). Each is read with its own age or end, so one left until the day's run is never used; and each lives
   minutes or a few a day is written, so a day of them is a few rows: none needs the five-minute run.
   Once, at the first of these hourly looks to find it not done (CLEANED in `runs`): every person's and circle's login made again the way
   logins are made now (cleanLogins, below). */
import type {Env} from './util';
import {FIVE_MINUTES, firstIn, logged, now} from './util';
import {pruned} from './source';
import {CLIP_HOLD, KEEP_KIN, KEEP_SUBTITLES, KIN_KIND, PAIR_KEEP, PAIR_KIND, STREAM_KEEP, STREAM_KIND, VERSIONS_KEEP} from './front';
import {REQUESTS_KEEP, today} from './requests';
import {GONE} from './rows';
import {HEARD, HEARD_KEEP} from './streams';
import {yearsGone} from './year';
import {NOTES_KEEP} from './push';
import {circleBase, loginOf} from '../src/data';

export const FORGET = 'forget';
const KEEP = 180 * 86400, DAY = 86400, EARLY = 600, PICKS_KEEP = 60 * DAY;
// (By hub, so each table's own index by hub and time is used.)
const TABLES = [['sittings', 'updated'], ['starts', 'at'], ['fetches', 'last'], ['watchlist_taps', 'at'], ['circle_seen', 'at'], ['together', 'started'], ['together_people', 'invited'], ['together_plays', 'started']];
const SHOWN_KEEP = 30 * DAY, CREDITS_KEEP = 180 * DAY, ROW_DAYS_KEEP = 400 * DAY, dayAgo = (at: number, keep: number) => new Date((at - keep) * 1000).toISOString().slice(0, 10);
/* Looked at once an hour (the run at its start, every minute or every five: `every`), done once a day: a run that was missed leaves it
   to the next hour. */
export async function forget(env: Env, time: number, every = FIVE_MINUTES) {
  if (!firstIn(time, 3_600_000, every)) return;
  // (One read for both: when this last ran, and whether the logins were made clean.)
  const at = now(), runs = (await env.DB.prepare('SELECT job, at FROM runs WHERE job IN (?, ?)').bind(FORGET, CLEANED).all<{job: string; at: number}>()).results, last = runs.find(row => row.job === FORGET);
  if (!runs.some(row => row.job === CLEANED)) await logged('logins', cleanLogins(env, at));
  if (last && at - last.at < DAY - EARLY) return;
  await env.DB.batch([...TABLES.map(([table, column]) => env.DB.prepare(`DELETE FROM ${table} WHERE hub IN (SELECT id FROM hubs) AND ${column} < ?`).bind(at - KEEP)),
    pruned(env), env.DB.prepare('DELETE FROM rows_cache WHERE kind >= ? AND kind < ? AND at < ?').bind(STREAM_KIND, `${STREAM_KIND}~`, at - STREAM_KEEP),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(at), yearsGone(env, at), env.DB.prepare('DELETE FROM notes_sent WHERE at < ?').bind(at - NOTES_KEEP),
    env.DB.prepare('DELETE FROM versions WHERE at < ?').bind(at - VERSIONS_KEEP), env.DB.prepare('DELETE FROM rows_cache WHERE kind = ? AND at < ?').bind(HEARD, at - HEARD_KEEP),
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
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(FORGET, at)]);
}
/* Logins made clean, once (owner, 27 Dec: learned:D-PE-18). Until then a login was a name with every run of what is no letter or digit made
   a dash, so "Ada’s TV" signed in as ada-s-tv and José as jos; from now on loginOf makes them (adas-tv, jose), and sign-in forgives only
   capitals. This makes every person's and circle's login, in every hub, again from their name as it is made now: a circle's is
   `circle-` and its name's (one with a code after it that already fits its name keeps it, as circleLogin keeps it). Two that would come
   out the same in one hub, or one that would take a login another keeps, are both left as they are and said in the log (ids and a
   count, never a name); so is a person's that would begin with `circle-`. The one it had stops working at once, as on a rename: apps
   already signed in hold tokens, never a login, so none is signed out. In one batch (all or nothing) with its marker (CLEANED), so it
   never runs again; run again, it would change nothing. Migrations only add, so this is done here and not in one. */
export const CLEANED = 'once:logins';
interface Held {kind: 'person' | 'circle'; hub: string; id: string; login: string; to: string}
/* What each login becomes: `to` is the login it keeps where it is left as it is. Exported for its test. */
export function cleaned(people: {hub: string; id: string; name: string; login: string}[], circles: {hub: string; id: string; name: string; login: string}[]): {held: Held[]; clashed: Held[]} {
  const held: Held[] = [...people.map(row => {const to = loginOf(row.name); return {kind: 'person' as const, hub: row.hub, id: row.id, login: row.login, to};}),
    ...circles.map(row => {
      const base = circleBase(row.name), near = `circle-${loginOf(row.name)}`.slice(0, 23) + '-';
      const fits = row.login === base || row.login.startsWith(near) && /^[a-z0-9]{1,5}$/.test(row.login.slice(near.length));
      return {kind: 'circle' as const, hub: row.hub, id: row.id, login: row.login, to: fits ? row.login : base};
    })];
  const clashed = new Set<Held>(held.filter(one => one.kind === 'person' && one.to !== one.login && one.to.startsWith('circle-')));
  // Left as it is, a login may take one another wanted: so again, until none comes out twice in a hub.
  for (let again = true; again;) {
    again = false;
    const by = new Map<string, Held[]>();
    for (const one of held) {const key = `${one.hub}\n${clashed.has(one) ? one.login : one.to}`; by.set(key, [...by.get(key) ?? [], one]);}
    for (const same of by.values()) if (same.length > 1) for (const one of same) if (one.to !== one.login && !clashed.has(one)) {clashed.add(one); again = true;}
  }
  return {held: held.map(one => clashed.has(one) ? {...one, to: one.login} : one), clashed: [...clashed]};
}
export async function cleanLogins(env: Env, at = now()) {
  const [people, circles] = await env.DB.batch([env.DB.prepare('SELECT hub, id, name, login FROM people'), env.DB.prepare('SELECT hub, id, name, login FROM circles')]);
  const {held, clashed} = cleaned(people.results as {hub: string; id: string; name: string; login: string}[], circles.results as {hub: string; id: string; name: string; login: string}[]);
  const moving = held.filter(one => one.to !== one.login), table = (one: Held) => one.kind === 'person' ? 'people' : 'circles';
  // In two steps, each guarded by the login it had: first out of the way (no login has a #), then to its new one, so one taking a login
  // another gives up in the same batch never meets it on the unique index.
  const set = (one: Held, from: string, to: string) => env.DB.prepare(`UPDATE ${table(one)} SET login = ? WHERE hub = ? AND id = ? AND login = ?`).bind(to, one.hub, one.id, from);
  await env.DB.batch([...moving.map(one => set(one, one.login, `#${one.id}`)), ...moving.map(one => set(one, `#${one.id}`, one.to)),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(CLEANED, at)]);
  console.log(JSON.stringify({logins: {changed: moving.length, clashed: clashed.map(one => `${one.kind}:${one.id}`)}}));
  return {changed: moving.length, clashed: clashed.length};
}
