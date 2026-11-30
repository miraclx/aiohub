/* Counting the Worker's own requests, so a hub's manager hears about a busy day before the daily allowance runs out.
   The Free plan answers 100,000 requests a day for the whole Cloudflare account, every hub on this copy together, and starts again
   at 00:00 UTC. It never warns before then, and the Worker cannot read its plan or its own count (docs/limits.md). So the Worker
   keeps its own estimate: one request in twenty, picked at random, adds twenty to a row for the UTC day, the hub and the app that
   asked (migrations/0042_requests.sql). The write goes after the answer (waitUntil), and nothing about it can slow or fail one.
   Totals only, per app and day: never who asked, what they asked for or anything they watched.
   (Each person's own share is for a later step: the slot below would carry the person's id beside the app, from the seat in
   front.ts, and the row would gain a `person` column. Not counted now.)
   At 11% of the allowance that is about 550 writes a day, at 60% about 3,000 (of the 100,000 the Free plan allows). */
import type {Env} from './util';
import {TESTING, now} from './util';

export const ALLOWANCE = 100_000, WARN_FROM = 60_000, BIGGER_FROM = 105_000;
/* One request in EVERY is counted, as EVERY. The test run counts every one, as one, so a test can count exactly. */
const every = (env: Env) => TESTING(env) ? 1 : 20;
/* Who a counted request was for, filled in as it is answered: by front.ts (the hub, and the app of the signed-in device) and api.ts
   (the hub of whoever is signed in; the app is this site). Only a request picked for counting has one; for the rest these are no-ops. */
interface Slot {hub: string; app: string}
const slots = new WeakMap<Request, Slot>();
export const counting = (request: Request) => slots.has(request);
export function countAs(request: Request, hub: string, app?: string) {
  const slot = slots.get(request); if (!slot) return;
  slot.hub = hub; if (app !== undefined) slot.app = app.slice(0, 60) || 'other';
}
export const today = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
/* Whether this request is counted: a coin toss, nothing more. `app`: what it counts as until told otherwise. */
export function pick(env: Env, request: Request, app: string) {
  if (Math.random() * every(env) >= 1) return false;
  slots.set(request, {hub: '', app}); return true;
}
// Days are pruned once a day by each running copy of the Worker, with the first count it makes that day (in the test run, with each).
let pruned = '';
/* The count, after the answer: one upsert, and in the same trip the bigger-plan mark if today's estimate has passed 105,000 (a
   statement that writes nothing until then), and once a day the pruning. */
export async function count(env: Env, request: Request) {
  const slot = slots.get(request); if (!slot) return;
  slots.delete(request);
  const day = today(), weight = every(env), statements = [
    env.DB.prepare('INSERT INTO requests (day, hub, app, count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (day, hub, app) DO UPDATE SET count = requests.count + excluded.count').bind(day, slot.hub, slot.app, weight),
    env.DB.prepare('INSERT OR IGNORE INTO requests_plan (id, day, count, at) SELECT 1, ?1, total, ?2 FROM (SELECT sum(count) AS total FROM requests WHERE day = ?1) WHERE total > ?3').bind(day, now(), BIGGER_FROM),
  ];
  if (pruned !== day || TESTING(env)) {pruned = day; statements.push(env.DB.prepare('DELETE FROM requests WHERE day < ?').bind(today(Date.now() - 7 * 86_400_000)));}
  await env.DB.batch(statements);
}

/* For a hub's manager (api.ts, state): today's estimate for the whole copy once it passes 60% of the allowance, unless the copy was
   found to be on a bigger plan. `share`: of the allowance, in whole percent. `top`: the app this hub's own requests came from most
   ('site' for this site's pages, '' when not known). `others`: the other hubs on this copy together, in whole percent, only when
   there are some. Nothing at all below 60%. */
export const busyQuery = (env: Env) => env.DB.prepare("SELECT hub, app, count, 0 AS bigger FROM requests WHERE day = ? UNION ALL SELECT '', '', 0, count(*) FROM requests_plan").bind(today());
export function busyOf(rows: {hub: string; app: string; count: number; bigger: number}[], hub: string) {
  if (rows.some(row => row.bigger)) return null;
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  if (total <= WARN_FROM) return null;
  const apps = new Map<string, number>();
  for (const row of rows) if (row.hub === hub && row.app) apps.set(row.app, (apps.get(row.app) ?? 0) + row.count);
  const top = [...apps].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  const others = rows.filter(row => row.hub && row.hub !== hub).reduce((sum, row) => sum + row.count, 0);
  return {share: Math.round(total / ALLOWANCE * 100), top: top === 'other' ? '' : top, ...(others ? {others: Math.round(others / ALLOWANCE * 100)} : {})};
}
