/* How the two outside servers behind a hub are doing, for the Servers card (Hub, General) and Needs a look (People): worked out
   from the app calls already passing through the hub (front.ts), never a call of its own to either server.
   - Which server: the one the call went to. An app signed in to a person's own AIOMetadata setup goes to AIOMetadata; anything
     else (an app whose person has no setup there yet, a request before sign-in) goes to AIOStreams.
   - What counts: only app reads that every such server answers (STEADY: the libraries, a list of titles, Continue Watching, Next
     Up, server and user info). One fails when the server answers "not found" (404) or with an error of its own (5xx), gives no
     answer at all, or takes more than SLOW. A title's own route (it can be gone), a sign-in refused (401) and anything an app
     writes are never counted. A list asked for by something in it (a show, a row, ids: NAMED) can be gone too, so its 404s are put
     aside, and count only in a minute when the server failed at the rest as well, or answered nothing at all.
   - Each running copy of the Worker counts in memory, by hub, server and minute. When a minute is over (the copy's first call in
     a later minute) it is written only if that copy saw at least WRITE_FROM failures in it (server_minutes,
     migrations/0061_servers.sql, adding to what other copies wrote for the same minute). A clean minute writes nothing.
   - A bad minute: at least CALLS calls passed on, a third or more of them failed. Each one starts a span of trouble or extends one
     that ended less than QUIET before (server_trouble); a span is over once QUIET goes by with no bad minute.
   Writes: none on a clean day, one for each minute a copy saw two or more failures, and about three a copy for each bad minute (an
   hour of trouble, under 200). Kept: the minutes an hour, the spans three days. Counts and times only. */
import {TROUBLE_QUIET as QUIET} from '../src/data';
import type {Env} from './util';

export type Server = 'aiostreams' | 'aiometadata';
export const CALLS = 10, SLOW = 10_000, KEEP_SPANS = 3 * 86_400, KEEP_MINUTES = 3600, WRITE_FROM = 2;
// App reads every such server answers, in lower case: see above. Never one title's own route.
const STEADY = /^\/(system\/info(\/public)?|userviews|users\/[^/]+(\/views)?|(users\/[^/]+\/)?items(\/latest|\/resume)?|useritems\/resume|shows\/nextup)$/;
const NAMED = new Set(['parentid', 'seriesid', 'seasonid', 'ids', 'personids', 'studioids', 'genreids', 'boxsetid']);
/* Whether a list was asked for by something that can be gone, from the request's query. */
export const named = (query: URLSearchParams) => [...query.keys()].some(key => NAMED.has(key.toLowerCase()));
export const steady = (method: string, lower: string) => (method === 'GET' || method === 'HEAD') && STEADY.test(lower);
/* How a call went, from its status (0 for no answer at all), how long it took and whether it was named (above). */
export const went = (status: number, ms: number, byName: boolean) => status === 404 && byName && ms <= SLOW ? 'gone' : status === 0 || status === 404 || status >= 500 || ms > SLOW ? 'failed' : 'ok';
/* Whether one minute's counts make it a bad one. */
export const bad = (calls: number, failed: number) => calls >= CALLS && failed * 3 >= calls;

// This copy's counts, by hub, server and minute (unix seconds at its start): `gone`, the 404s put aside. Each is let go once its
// minute is over, written or not.
interface Count {hub: string; server: Server; minute: number; calls: number; failed: number; gone: number}
const counts = new Map<string, Count>();
/* One call counted. `at`: when it was made (ms). Minutes now over are written, if they need to be: what is returned, to wait for
   after the answer. Never throws, never slows the call. */
export function tally(env: Env, hub: string, server: Server, at: number, answer: 'ok' | 'failed' | 'gone'): Promise<unknown> | null {
  const minute = Math.floor(at / 60_000) * 60, key = `${hub}/${server}/${minute}`;
  const over: Count[] = [];
  for (const [name, kept] of counts) if (kept.minute < minute) {
    counts.delete(name);
    if (kept.failed || !kept.calls) {kept.calls += kept.gone; kept.failed += kept.gone;}
    if (kept.failed >= WRITE_FROM) over.push(kept);
  }
  if (counts.size > 5000) counts.clear();
  const count = counts.get(key) ?? {hub, server, minute, calls: 0, failed: 0, gone: 0}; counts.set(key, count);
  if (answer === 'gone') count.gone++; else {count.calls++; if (answer === 'failed') count.failed++;}
  return over.length ? Promise.all(over.map(kept => write(env, kept).catch(error => console.error('servers', (error as Error).message)))) : null;
}
/* A minute over with failures in it: added to that minute's row, and if that makes it a bad one, to its span of trouble. What a
   span adds is this copy's own counts once the minute was already bad, else the minute's whole (it just turned bad with these). */
async function write(env: Env, count: Count) {
  const [row] = await env.DB.batch([
    env.DB.prepare('INSERT INTO server_minutes (hub, server, minute, calls, failed) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, server, minute) DO UPDATE SET calls = server_minutes.calls + excluded.calls, failed = server_minutes.failed + excluded.failed RETURNING calls, failed')
      .bind(count.hub, count.server, count.minute, count.calls, count.failed),
    env.DB.prepare('DELETE FROM server_minutes WHERE minute < ?').bind(count.minute - KEEP_MINUTES),
  ]);
  const whole = row.results[0] as {calls: number; failed: number} | undefined;
  if (!whole || !bad(whole.calls, whole.failed)) return;
  const add = bad(whole.calls - count.calls, whole.failed - count.failed) ? count : whole, start = count.minute, end = count.minute + 60;
  // The span this minute belongs to: the latest one that ended less than QUIET before it (or starts within QUIET after it).
  const near = await env.DB.prepare(`UPDATE server_trouble SET started = min(started, ?3), ended = max(ended, ?4), failed = failed + ?5, total = total + ?6
    WHERE rowid = (SELECT rowid FROM server_trouble WHERE hub = ?1 AND server = ?2 AND ended >= ?3 - ?7 AND started <= ?4 + ?7 ORDER BY ended DESC LIMIT 1) RETURNING 1`)
    .bind(count.hub, count.server, start, end, add.failed, add.calls, QUIET).first();
  if (near) return;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO server_trouble (hub, server, started, ended, failed, total) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (hub, server, started) DO UPDATE SET ended = max(server_trouble.ended, excluded.ended), failed = server_trouble.failed + excluded.failed, total = server_trouble.total + excluded.total')
      .bind(count.hub, count.server, start, end, add.failed, add.calls),
    env.DB.prepare('DELETE FROM server_trouble WHERE ended < ?').bind(start - KEEP_SPANS),
  ]);
}
/* For the manager's page (api.ts, state): this hub's spans that ended in the last two days, oldest first. Whether one is still
   going is the page's to say (it is, until QUIET after it ended), in the viewer's own time. */
export const troubleQuery = (env: Env, hub: string, at = Math.floor(Date.now() / 1000)) => env.DB.prepare('SELECT server, started AS since, ended AS until, failed, total FROM server_trouble WHERE hub = ? AND ended > ? ORDER BY started').bind(hub, at - 2 * 86_400);
export type Trouble = {server: Server; since: number; until: number; failed: number; total: number};
