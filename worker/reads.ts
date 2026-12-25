/* The database's own day: how many rows its queries read and wrote, counted in the Worker. The Free plan's database answers 5,000,000
   rows read a day (FREE_READS), every hub on this copy together, and past it stops answering until 00:00 UTC; nothing warns before
   that (learned:L-CF-01), and the Worker cannot read the account's own count (that takes an account token it does not have, and a call
   out for every look). So each running copy adds up what every answer of the database says it read (`meta.rows_read`, the number the
   plan counts) and writes its sum to the day's row (`runs`, job READS and the day: `count` read, `since` written) now and then: once
   FLUSH_ROWS are waiting, or FLUSH_MS after the last write. A copy stopped between two writes loses what it counted since (at most
   FLUSH_ROWS, or a few minutes of a quiet copy's reads), so the count is a little under the plan's, never over: an estimate, said as
   one. The day's row goes after KEEP_DAYS with the cron's own day rows (index.ts).
   Needs a look says so once the day passes WARN_READS of FREE_READS (src/data.ts, readsSaid; api.ts, needsNow; notified once a day,
   needs.ts). Only on the Free plan: a site whose DAILY_REQUESTS says a larger plan (util.ts, warnedAt) is not warned, nor one with
   warnings off (0).
   Counting costs nothing more than the sums: the meta comes with every answer. A statement's `first()` is asked as `all()`, which the
   database answers the same way (it reads the same rows and gives them all), and its first row taken here as D1 takes it. `raw()` is
   not counted (the code uses none). In the test run each statement is kept too (`log`), so a test can say what a page read, and
   each distinct one once (`ran`), so the tests can ask the database how it would run every query the app sent (tests/plans.mjs). */
import type {Env} from './util';
import {FREE_PLAN, TESTING, dayOf, warnedAt} from './util';

export const READS = 'reads:', FREE_READS = 5_000_000, WARN_READS = 0.7;
const FLUSH_ROWS = 2000, FLUSH_MS = 300_000, LOG_MOST = 5000;
let pending = {day: '', read: 0, written: 0}, flushed = Date.now();
/* The test run's log of every statement: its SQL (the start of it), and the rows it read and wrote. */
export const log: {sql: string; read: number; written: number}[] = [];
/* The test run's every distinct statement, whole: how often it ran, the most rows one run of it read, and the values it was first
   bound with (to ask its plan with). Kept for the whole run, never emptied; at most RAN_MOST. */
export const ran = new Map<string, {calls: number; most: number; args: unknown[]}>();
const RAN_MOST = 5000;
const TRACKED = Symbol('tracked');
type Meta = {rows_read?: number; rows_written?: number} | undefined;
function note(meta: Meta, sql: string | undefined, keep: boolean, args: unknown[] = []) {
  const read = Number(meta?.rows_read) || 0, written = Number(meta?.rows_written) || 0, day = dayOf(Date.now() / 1000);
  if (pending.day !== day) pending = {day, read: 0, written: 0};
  pending.read += read; pending.written += written;
  if (!keep) return;
  if (log.length >= LOG_MOST) log.splice(0, log.length - LOG_MOST + 1);
  log.push({sql: (sql ?? '').replace(/\s+/g, ' ').slice(0, 300), read, written});
  const whole = (sql ?? '').replace(/\s+/g, ' ').trim(), seen = ran.get(whole);
  if (seen) {seen.calls++; seen.most = Math.max(seen.most, read);} else if (whole && ran.size < RAN_MOST) ran.set(whole, {calls: 1, most: read, args});
}
/* The database as the rest of the code uses it, every answer counted. A statement is the database's own, its methods replaced on it,
   so a batch takes it as ever. */
export function tracked(env: Env): Env {
  const db = env.DB as D1Database & {[TRACKED]?: true};
  if (db[TRACKED]) return env;
  const keep = TESTING(env), sqlOf = new WeakMap<D1PreparedStatement, {sql: string; args: unknown[]}>();
  const wrap = (statement: D1PreparedStatement, sql: string, args: unknown[] = []): D1PreparedStatement => {
    const {bind, all, run} = statement;
    sqlOf.set(statement, {sql, args});
    const counted = async <T>(got: Promise<D1Result<T>>) => {const result = await got; note(result.meta as Meta, sql, keep, args); return result;};
    Object.assign(statement, {
      bind: (...values: unknown[]) => wrap(bind.apply(statement, values), sql, values),
      all: () => counted(all.call(statement)),
      run: () => counted(run.call(statement)),
      // As D1's own first(): the first row, or one column of it (which must be there), else null.
      first: async (column?: string) => {
        const row = (await counted(all.call(statement))).results[0] as Record<string, unknown> | undefined;
        if (column === undefined) return row ?? null;
        if (row && row[column] === undefined) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${column})`);
        return row?.[column] ?? null;
      },
    });
    return statement;
  };
  const proxy = new Proxy(db, {get(target, name) {
    if (name === TRACKED) return true;
    if (name === 'prepare') return (sql: string) => wrap(target.prepare(sql), sql);
    if (name === 'batch') return async (statements: D1PreparedStatement[]) => {
      const got = await target.batch(statements);
      got.forEach((result, n) => {const one = sqlOf.get(statements[n]); note(result.meta as Meta, one?.sql, keep, one?.args);});
      return got;
    };
    const value = Reflect.get(target, name) as unknown;
    return typeof value === 'function' ? (value as (...args: unknown[]) => unknown).bind(target) : value;
  }});
  return {...env, DB: proxy};
}
/* What this copy counted, added to the day's row: when enough waits or it has been a while (`force`: whatever waits; the test run
   asks for that through its own route, so its requests write no more than a deploy's). After an answer or a cron run (waitUntil),
   never in its way. */
export async function flush(env: Env, force = false) {
  const waiting = pending;
  if (!waiting.read && !waiting.written) return;
  if (!force && waiting.read < FLUSH_ROWS && Date.now() - flushed < FLUSH_MS) return;
  pending = {day: waiting.day, read: 0, written: 0}; flushed = Date.now();
  await env.DB.prepare('INSERT INTO runs (job, at, count, since) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + excluded.count, since = coalesce(runs.since, 0) + excluded.since')
    .bind(`${READS}${waiting.day}`, Math.floor(Date.now() / 1000), waiting.read, waiting.written).run()
    // Not written: kept for the next time, so nothing counted is lost to one failed write.
    .catch(error => {if (pending.day === waiting.day) {pending.read += waiting.read; pending.written += waiting.written;} throw error;});
}
/* The day's row as a statement, for a page's batch: the rows read so far today on this whole copy (what was written to it; this copy's
   own since its last write is added by readsOf). */
export const readsQuery = (env: Env) => env.DB.prepare('SELECT count AS read FROM runs WHERE job = ?').bind(`${READS}${dayOf(Date.now() / 1000)}`);
/* Today's reads so far against the Free plan's, from that row: `read`, and `share` in whole percent. Only on the Free plan (above): null
   on a larger plan or with warnings off. `past`: past WARN_READS, when Needs a look says so. */
export function readsOf(env: Env, rows: unknown[]) {
  const {at} = warnedAt(env), day = dayOf(Date.now() / 1000), read = (Number((rows[0] as {read?: number} | undefined)?.read) || 0) + (pending.day === day ? pending.read : 0);
  if (!at || at > FREE_PLAN) return null;
  return {read, share: Math.floor(read / FREE_READS * 100), past: read / FREE_READS > WARN_READS};
}
