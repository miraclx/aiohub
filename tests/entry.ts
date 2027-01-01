// The Worker as the tests run it: the real one (worker/index.ts), with four routes more for the tests (tests/local.mjs):
// /api/__test/sql reads and changes the local database directly, /api/__test/idle answers once the work the Worker carries on
// with after its answers (waitUntil) is over, and /api/__test/vars sets a few of the Worker's settings (its vars) for the tests that
// follow, over what the run started it with: so one Worker can be tried with a setting and without it; /api/__test/tally says how many
// kept answers it has read (worker/source.ts); /api/__test/reads what every statement since the last look read (worker/reads.ts); /api/__test/counts the request counts a copy holds unwritten, held as a real copy holds them for a test that asks (worker/requests.ts); /api/__test/plans how the database would run each distinct statement sent so far (tests/plans.mjs); /api/__test/graph the source graph as declared (src/graph.ts); /api/__test/errors the errors it logged since the last look; /api/__test/heard whether sittings are on, by the site's rule (src/data.ts, heardNow); /api/__test/step runs one step of the background work alone (`streams`, `homes`, `leaving`, `failover`, `needs`, `addons`, `nightly`, `year`, `year told` or `credits`), so
// a test of it starts no picks or syncs a later test does not expect. Only tests/run.sh starts this file (`wrangler dev tests/entry.ts`). A deploy never
// carries the routes: wrangler.jsonc's main is worker/index.ts, and nothing else names this file. Even run by mistake, they answer
// only with TEST_WHERE on (the local test run's switch, worker/util.ts) and only on this machine's own address. (They sit under
// /api/ because only /api/* and /h/* reach the Worker before the site's files: wrangler.jsonc, run_worker_first.)
import worker from '../worker/index';
import {available} from '../worker/available';
import {nightly} from '../worker/ahead';
import type {Env} from '../worker/util';
import {forgetTallies, settle, testCounts} from '../worker/requests';
import {forgetTrackCounts, forgetTracks} from '../worker/forget';
import {keepLinks} from '../worker/linkrows';
import {keepBare} from '../worker/rows';
import {keepSleeve} from '../worker/sleeve';
import {forgetKept} from '../worker/kept';
import {tally} from '../worker/source';
import {flush as flushReads, log as readsLog, ran, tracked} from '../worker/reads';
import {forgetServerIds, named, runEvery} from '../worker/util';
import {homesReady, leaving, ready} from '../worker/native';
import {failover} from '../worker/failover';
import {needsTold} from '../worker/needs';
import {addonChecks} from '../worker/addons';
import {NODES} from '../src/graph';
import type {NodeId} from '../src/graph';
import {marked} from '../worker/graph';
import {forgetPause} from '../worker/trakt';
import {yearStep, yearTold} from '../worker/year';
import {heardNow} from '../src/data';
import {readSittings} from '../worker/sittings';
import type {Heard} from '../src/data';
import {creditsStep} from '../worker/credits';
import {forgetShown} from '../worker/shown';
// Every error the Worker logs (console.error: worker/util.ts, logged), kept for /api/__test/errors as well as printed, so a test can say
// a run of reports logged none.
const errors: string[] = [], printed = console.error.bind(console);
console.error = (...said: unknown[]) => {if (errors.length < 1000) errors.push(said.map(String).join(' ')); printed(...said);};
// The settings a test set (/api/__test/vars), over the ones the run started the Worker with. Only these names.
// (The two servers chosen in advance, AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN, set to null: a site that sets none, as a new one.)
const SETTABLE = new Set(['DAILY_REQUESTS', 'KEPT', 'KEPT_MB', 'HISTORY_KB', 'SERVER_UPTIME', 'RUN_EVERY_MINUTE', 'AIOSTREAMS_ORIGIN', 'AIOMETADATA_ORIGIN']);
let vars: {DAILY_REQUESTS?: string; KEPT?: string; KEPT_MB?: string; HISTORY_KB?: string; SERVER_UPTIME?: string; RUN_EVERY_MINUTE?: string; AIOSTREAMS_ORIGIN?: string; AIOMETADATA_ORIGIN?: string} = {};

/* SQL split into its statements at each semicolon outside quotes, brackets and comments, as `wrangler d1 execute` splits it. */
function statements(sql: string) {
  const out: string[] = [];
  let start = 0;
  const skipTo = (end: number, from: number) => end < 0 ? sql.length : end + from;
  for (let at = 0; at < sql.length; at++) {
    const char = sql[at];
    if (char === "'" || char === '"' || char === '`') at = skipTo(sql.indexOf(char, at + 1), 0);
    else if (char === '[') at = skipTo(sql.indexOf(']', at + 1), 0);
    else if (char === '-' && sql[at + 1] === '-') at = skipTo(sql.indexOf('\n', at + 2), 0);
    else if (char === '/' && sql[at + 1] === '*') at = skipTo(sql.indexOf('*/', at + 2), 1);
    else if (char === ';') {out.push(sql.slice(start, at)); start = at + 1;}
  }
  out.push(sql.slice(start));
  return out.map(text => text.trim()).filter(Boolean);
}

// The work under way after an answer or a cron run, counted: the Worker's own, passed through as it is.
let busy = 0;
const counted = (ctx: ExecutionContext): ExecutionContext => ({
  waitUntil: (work: Promise<unknown>) => {busy++; ctx.waitUntil(Promise.resolve(work).finally(() => {busy--;}));},
  passThroughOnException: () => ctx.passThroughOnException(),
} as ExecutionContext);
const sleep = (ms: number) => new Promise(done => setTimeout(done, ms));
// The run as if made TEST_SHIFT days later (AIOHUB_TEST_SHIFT, tests/run.sh): the Worker's clock and the database's (unixepoch(), 'now') move
// on together, with the tests' own (tests/local.mjs), while the times a test gives its cron runs stay as written. So a test whose
// stand-in data is dated by the clock but read at a fixed time is seen to fail now, not on the day it would. Unset, nothing changes.
let shift = 0;
function shifted(env: Env): Env {
  const days = Number((env as Env & {TEST_SHIFT?: string}).TEST_SHIFT) || 0;
  if (!days) return env;
  if (!shift) {
    // (In whole seconds: a fraction would make unixepoch() a fraction, and every `at` written with it a fraction of a second off now().)
    shift = Math.round(days * 86_400) * 1000; const Real = Date;
    globalThis.Date = class extends Real {constructor(...args: unknown[]) {if (args.length) super(...(args as [number])); else super(Real.now() + shift);} static now() {return Real.now() + shift;}} as DateConstructor;
  }
  const late = (sql: string) => sql.replaceAll('unixepoch()', `(unixepoch() + ${shift / 1000})`).replaceAll("'now'", `'now', '+${shift / 1000} seconds'`), db = env.DB;
  return {...env, DB: new Proxy(db, {get: (target, name) => name === 'prepare' ? (sql: string) => target.prepare(late(sql)) : name === 'exec' ? (sql: string) => target.exec(late(sql)) : (value => typeof value === 'function' ? value.bind(target) : value)(Reflect.get(target, name))})};
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    env = shifted(env); const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/__test/')) return worker.fetch(request, {...env, ...vars}, counted(ctx));
    if (env.TEST_WHERE !== '1' || !['127.0.0.1', 'localhost'].includes(url.hostname)) return new Response('Not found', {status: 404});
    // Waits for the work under way to be over, up to `most` milliseconds (30 s), and says how long it waited; 503 if it was not.
    if (url.pathname === '/api/__test/idle' && request.method === 'GET') {
      const began = Date.now(), most = Number(url.searchParams.get('most')) || 30_000;
      while (busy > 0 && Date.now() - began < most) await sleep(20);
      return Response.json({waited: Date.now() - began, busy, now: Date.now()}, {status: busy > 0 ? 503 : 200});
    }
    // The errors the Worker logged since the last look; the list goes with the look.
    if (url.pathname === '/api/__test/errors' && request.method === 'GET') return Response.json(errors.splice(0));
    // A person's sittings as Activity reads them as of `at` (seconds; worker/sittings.ts, readSittings), each with whether it is on then by
    // the site's own rule (src/data.ts, heardNow).
    if (url.pathname === '/api/__test/heard' && request.method === 'POST') {
      const {hub, person, at} = await request.json() as {hub: string; person: string; at: number};
      const rows = await readSittings(env, hub, Math.floor(Date.now() / 1000), at, {people: [person], groups: []}) as unknown as (Heard & Record<string, unknown>)[];
      return Response.json(rows.map(row => ({...row, on: heardNow(row, at)})));
    }
    // How many kept answers the Worker has read since it started, and in how many queries (worker/source.ts).
    if (url.pathname === '/api/__test/tally' && request.method === 'GET') return Response.json(tally);
    // Every statement the Worker sent the database since the last look (worker/reads.ts): its SQL's start, the rows it read and wrote.
    // The list goes with the look, so the next says only what came after it.
    if (url.pathname === '/api/__test/reads' && request.method === 'GET') return Response.json(readsLog.splice(0));
    // Every distinct statement the Worker sent the database since it started (worker/reads.ts, ran), with the database's own plan for
    // it (EXPLAIN QUERY PLAN, with the values it was first bound with): its SQL, how often it ran, the most rows one run read.
    if (url.pathname === '/api/__test/plans' && request.method === 'GET') {
      const out = [];
      for (const [sql, {calls, most, args}] of ran) {
        try {out.push({sql, calls, most, plan: (await env.DB.prepare(`EXPLAIN QUERY PLAN ${sql}`).bind(...args).all()).results});}
        catch (error) {out.push({sql, calls, most, error: (error as Error).message});}
      }
      return Response.json(out);
    }
    // The request counts this copy holds and has not yet written (worker/requests.ts), each row's worth: with `hold`, held as a real copy
    // holds them (else each is written at once, as counted), the last request waiting `quiet` ms before it writes what is left (0: never);
    // with `settle` (ms), what is due then written (its hour over, or SAVE_AT), or with `all`, everything.
    if (url.pathname === '/api/__test/counts' && request.method === 'POST') {
      const asked = await request.json() as {hold?: boolean; quiet?: number; settle?: number; all?: boolean};
      if (asked.settle !== undefined || asked.all) await settle(tracked(named({...env, ...vars})), Number(asked.settle) || Date.now(), !!asked.all);
      return Response.json(testCounts('hold' in asked ? asked : undefined));
    }
    // What the Worker counted, written to the day's row now (as it is every 2,000 rows or 5 minutes).
    if (url.pathname === '/api/__test/reads' && request.method === 'POST') {await flushReads(env, true); return Response.json({flushed: true});}
    // The source graph as declared (src/graph.ts), and every edge it says a change marks that has no mark (worker/graph.ts): none.
    if (url.pathname === '/api/__test/graph' && request.method === 'GET') return Response.json({nodes: NODES, unmarked: (Object.keys(NODES) as NodeId[]).flatMap(id => NODES[id].edges.filter(edge => edge.mark && !marked(id, edge.on)).map(edge => `${id} on ${edge.on}`))});
    // One step of the cron alone (worker/index.ts names it the same), and whether it called anyone.
    if (url.pathname === '/api/__test/step' && request.method === 'POST') {
      // (`failover`: at `time` (ms, now when not given), a full run's or, with full=0, one between the fifth minutes'.)
      const at = Number(url.searchParams.get('time')) || Date.now(), full = url.searchParams.get('full') !== '0';
      const step = ({streams: ready, homes: homesReady, leaving, failover: (env: Env) => failover(env, at, runEvery(env), full), needs: (env: Env) => needsTold(env, at), addons: (env: Env) => addonChecks(env, at, runEvery(env)), nightly: (env: Env) => nightly(env, at), year: (env: Env) => yearStep(env, at), available: (env: Env) => available(env, at), 'year told': (env: Env) => yearTold(env, at), credits: (env: Env) => creditsStep(env, at), tracks: async (env: Env) => (await forgetTracks(env, Math.floor(at / 1000))) > 0, 'track counts': async (env: Env) => (await forgetTrackCounts(env, Math.floor(at / 1000))) > 0, 'link rows': (env: Env) => keepLinks(env, Math.floor(at / 1000)), bare: async (env: Env) => (await keepBare(env, Math.floor(at / 1000))) > 0, sleeve: async (env: Env) => (await keepSleeve(env, Math.floor(at / 1000))) > 0} as Record<string, (env: Env) => Promise<boolean>>)[url.searchParams.get('name') ?? ''];
      // (Counted as the cron's own run is, worker/index.ts: so its statements are in the reads and the plans too.)
      return step ? Response.json({worked: await step(tracked(named({...env, ...vars})))}) : new Response('Not found', {status: 404});
    }
    // The settings sent replace the ones set before ({} for none); a value of null leaves it unset.
    if (url.pathname === '/api/__test/vars' && request.method === 'POST') {
      const sent = await request.json() as Record<string, string | null>;
      vars = Object.fromEntries(Object.entries(sent).filter(([name]) => SETTABLE.has(name)).map(([name, value]) => [name, value ?? undefined]));
      return Response.json(vars);
    }
    if (url.pathname !== '/api/__test/sql' || request.method !== 'POST') return new Response('Not found', {status: 404});
    // A change made here, behind the Worker's back, is read again: the daily counts each running copy keeps (worker/requests.ts),
    // which kept copies are being asked for again (worker/kept.ts), the server ids it knows (worker/util.ts), and whether Trakt asked
    // the hub to wait (worker/trakt.ts: a wait a test ended, or began, here holds at once, not seconds later), as a copy just started.
    const sql = statements(await request.text());
    // (A change of the tables themselves, making one read-only and back, is not a change of what is in them: kept copies' tests.)
    if (sql.some(text => !/^(select|alter table \w+ rename to|create view|drop view)\b/i.test(text))) {forgetTallies(); forgetKept(); forgetServerIds(); forgetPause(); forgetShown();}
    // All the statements in one batch, and each one's rows back, as `wrangler d1 execute --json` gives them.
    try {
      const done = await env.DB.batch(sql.map(text => env.DB.prepare(text)));
      return Response.json(done.map(result => ({success: result.success, results: (result.results ?? []).map(row => Object.fromEntries(Object.entries(row as Record<string, unknown>)
        .map(([key, value]) => [key, Array.isArray(value) ? `[${value.join(', ')}]` : value])))})));
    } catch (error) {return new Response((error as Error).message, {status: 500});}
  },
  scheduled: (event: ScheduledController, env: Env, ctx: ExecutionContext) => worker.scheduled(event, {...shifted(env), ...vars}, counted(ctx)),
} satisfies ExportedHandler<Env>;
