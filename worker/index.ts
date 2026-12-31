// AIOHub Worker: the site, its API, and the sign-in front that player apps talk to.
import {api} from './api';
import {front} from './front';
import {failover} from './failover';
import {STEPS} from './steps';
import {clipCharge, count, countAs, hold, pick} from './requests';
import {READS, flush, tracked} from './reads';
import {streams} from './streams';
import type {Env} from './util';
import {FAILED, FIVE_MINUTES, IDLE_AT, KEEP_DAYS, RESTS, SPARE, TOOK, USED, WAITED, dayOf, everyMinute, logged, named, now, plain, routeOf} from './util';
import {gateClip, isClip} from './front';

export default {
  async fetch(request: Request, site: Env, ctx: ExecutionContext): Promise<Response> {
    // AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN, or their earlier names: read once here (util.ts, named). Every answer of the database
    // counted (reads.ts), for Needs a look past 70% of the day's free reads.
    const env = tracked(named(site));
    const url = new URL(request.url), found = /^\/h\/([^/]+)(\/.*)?$/.exec(url.pathname);
    // Who asked (front.ts sets it, for a signed-in person's app), how the hub answered and how long it took: one line a request, as the
    // answer goes, and nothing else. Cloudflare's own time for a request runs on to the end of what it does behind the answer, and the
    // last request a running copy hears waits QUIET there to write its counts (requests.ts, hold; learned:D-CO-9), so that time says
    // nothing of the answer. The time is to the answer's first byte: a file's bytes never pass through here. A request cut off before
    // its answer leaves no such line.
    const began = Date.now(), said: {person?: string} = {};
    const answered = (answer: Response) => {if (said.person) console.log(JSON.stringify({person: said.person, answered: answer.status, ms: Date.now() - began})); return answer;};
    // Counted for the daily budget and the daily limits (requests.ts), after it is answered: never slowing or failing it.
    pick(env, request, found ? 'other' : 'site');
    try {
      if (found) {
        // (Said of nobody, as it may be the hub's own failing, as on 7 Dec 2026, not its server's: only that trying again is worth it.
        // learned:L-CF-03)
        try {return answered(await front(request, env, ctx, url, found[1], found[2] ?? '/', said));}
        catch (error) {console.error('front', routeOf(found[2] ?? '/'), plain(error)); return answered(new Response(JSON.stringify({Message: 'Something went wrong here. Try again in a moment.'}), {status: 502, headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}}));}
      }
      // The gate's clip (front.ts, gateFor) from here, not as a plain file: the file server answers a request for part of a file
      // with the whole of it, and iPhone players want the part they asked for. 46 KB, so a few requests a play at most.
      // Each read counts on the person it was sent to, from its link (requests.ts, clipCharge; learned:D-CO-6).
      if (isClip(url.pathname)) {clipCharge(env, request, url.searchParams.get('for')); return await gateClip(request, env, url.pathname);}
      // A person's streams (streams.ts), read by their AIOMetadata setup: before the API, which decodes a path, as this one goes on as it came.
      // Counted as the hub's whose streams they are, under AIOMetadata, which asks (requests.ts), as their rows are.
      if (url.pathname.startsWith('/api/streams/')) return await streams(request, env, ctx, url, hub => countAs(request, hub, 'AIOMetadata'));
      if (url.pathname.startsWith('/api/')) return await api(request, env, url, ctx);
      return await env.ASSETS.fetch(request);
    } finally {
      // (Then what this copy still holds of the counts is written once it has been quiet a while, by its last request: requests.ts, hold.)
      ctx.waitUntil(logged('count', count(env, request)).then(() => logged('reads', flush(env))).then(() => logged('count', hold(env))));
    }
  },
  // Every five minutes, or every minute with RUN_EVERY_MINUTE on (util.ts, runEvery; the schedule is every minute either way, and with
  // the setting off a run between the fifth minutes only reads whether any app failed lately, below). One run at a time: each takes
  // the `cron` row of `runs` as its lease for LEASE seconds and lets it go as it ends, so one cut short holds the next ones for LEASE
  // at most, and a run that finds it held does nothing and is not counted. (Each run counted for the day, and whether it had work:
  // util.ts, USED.)
  // The steps are one list (steps.ts), in the order a run tries them, each with the node of the source graph it makes (src/graph.ts,
  // docs/dev/graph.md step 4): the moves and setups owed first, then a change to someone's picks, the servers kept ready, the syncs, the
  // day's picks and rows, the hub's folders, the weekly looks, and with nothing else to do the kept copies, history and ratings. A step
  // that does real work takes the run; a step that throws never holds the later ones up for good (step, below).
  async scheduled(event: ScheduledController, site: Env, ctx: ExecutionContext) {
    const env = tracked(named(site)), time = event.scheduledTime, minutely = EVERY_MINUTE.test(event.cron ?? '');
    // Every minute only with the setting on; else the runs between the fifth minutes end here, having read one thing: whether any app failed
    // lately (failover.ts). Only then do they look at those hubs, so a failing Home server is moved from within minutes at either pace. Never
    // under the lease: the run it would wait for can take minutes.
    const every = minutely && everyMinute(env) ? 60_000 : FIVE_MINUTES;
    if (minutely && every === FIVE_MINUTES && Math.floor(time / 60_000) % 5) {ctx.waitUntil(failover(env, time, every, false).catch(error => console.error('failover', plain(error))).then(() => logged('reads', flush(env)))); return;}
    // Each run is counted, for the Hub page, as it takes the lease: a run that finds it held ends here, uncounted. So does a run while a
    // hub's maintenance switch is on (down.ts): the lease is not taken then. Every step (steps.ts) has
    // its own row under Hub, Status, Background work (Background in src/pages.tsx): a step added to the list gets one there too.
    // With it, which steps threw when they were last tried (`step`, below), and when each time-sensitive step last had nothing waiting
    // (util.ts, IDLE_AT).
    const token = crypto.randomUUID();
    let idle: Record<string, number> = {};
    const counted: Promise<Map<string, {at: number; count: number}> | null> = env.DB.batch([env.DB.prepare(`INSERT INTO runs (job, at, count, since, until, token) SELECT 'cron', ?1, 1, ?1, ?1 + ${LEASE}, ?2 WHERE NOT EXISTS (SELECT 1 FROM hubs WHERE down > ?1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = CASE WHEN runs.since IS NULL THEN 1 ELSE runs.count + 1 END, since = coalesce(runs.since, excluded.at), until = excluded.until, token = excluded.token
      WHERE runs.until < excluded.at AND NOT EXISTS (SELECT 1 FROM hubs WHERE down > excluded.at) RETURNING token`).bind(now(), token),
      env.DB.prepare("SELECT job, at, count FROM runs WHERE job >= ?1 AND job < ?1 || 'zzzz'").bind(FAILED), env.DB.prepare("SELECT items FROM rows_cache WHERE hub = '#site' AND person = '#hub' AND kind = ?").bind(IDLE_AT)]).then(([took, got, stamps]) => {
      if ((took.results as {token: string}[])[0]?.token !== token) return null;
      try {const kept = JSON.parse((stamps.results as {items: string}[])[0]?.items ?? '{}') as unknown; if (kept && typeof kept === 'object') idle = kept as Record<string, number>;} catch {/* none kept */}
      return new Map((got.results as {job: string; at: number; count: number}[]).map(row => [row.job.slice(FAILED.length), row]));
    }, () => new Map());
    ctx.waitUntil((async () => {
      const failing = await counted, loud = (name: string) => (error: unknown) => console.error(name, plain(error));
      if (!failing) return void await logged('reads', flush(env));
      // The lease let go as the run ends, with the day's count (below), or on its own should that fail.
      let held = true;
      const release = () => env.DB.prepare("UPDATE runs SET until = 0 WHERE job = 'cron' AND token = ?").bind(token);
      try {
        // A step that does real work takes the run. One that throws takes it too (its calls are spent), is logged, and is passed over for a
        // while before it is tried again, longer each time it throws (RESTS): the steps after it have the runs in between.
        // Which step took it is counted for the day (`took`, below: util.ts, TOOK), with, for a time-sensitive one (steps.ts, `late`) that
        // had work someone waits on, how long that work waited for a run: since the step last had nothing waiting (IDLE_AT; noted
        // here as each is tried and has none, rests after a fault, or does only spare work: `idled`), or since its work came due when it
        // says (util.ts, dueSince), whichever is later, less the one run anything waits for. A step seen for the first time starts its
        // count now. (learned:D-ST-3)
        let busy = false;
        const took: {step?: {name: string; threw: boolean; spare: boolean; waited: number}} = {};
        const idled: Record<string, number> = {}, pace = every / 1000;
        const step = async (name: string, late: number | undefined, work: () => Promise<unknown>) => {
          const had = failing.get(name), begun = now();
          if (busy) return;
          if (had && begun - had.at < RESTS[Math.min(had.count, RESTS.length) - 1]) {if (late) idled[name] = begun; return;}
          try {
            const got = await work(), spare = got === SPARE;
            busy = !!got;
            if (late && (!busy || spare || idle[name] === undefined)) idled[name] = begun;
            // (A step that knows when the work it did came due answers that moment (util.ts, dueSince), and its wait counts from then.)
            const from = Math.max(typeof got === 'number' ? got : idle[name] ?? begun, idle[name] ?? 0);
            if (busy) took.step = {name, threw: false, spare: !late || spare, waited: late && !spare ? Math.max(0, begun - from - pace) : 0};
            if (had) {failing.delete(name); await env.DB.prepare('DELETE FROM runs WHERE job = ?').bind(`${FAILED}${name}`).run();}
          } catch (error) {
            loud(name)(error); busy = true; took.step = {name, threw: true, spare: !late, waited: 0};
            await env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(`${FAILED}${name}`, now()).run().catch(loud(name));
          }
        };
        // The steps in their order (steps.ts: each with the node it makes, src/graph.ts). One that shares the run is tried whatever came
        // before, and its fault only logged; any other is tried while no step before it took the run.
        for (const one of STEPS) {
          if (one.when && !one.when(time, every)) continue;
          if (one.shares) await one.run(env, time, every).catch(loud(one.name));
          else await step(one.name, one.late, () => one.run(env, time, every));
        }
        // The run counted for the day (util.ts, USED), used if some step had work, and the step that took it (TOOK: its runs, how many it
        // threw in, the longest its work waited), for Background work's "kept up yesterday" and Yesterday's runs; when each time-sensitive
        // step last had nothing waiting (IDLE_AT); the days older than a week go with it (WAITED's and the database's, reads.ts, too), and
        // the lease is let go. One batch.
        const day = dayOf(time / 1000), old = dayOf(time / 1000 - KEEP_DAYS * 86_400), done = took.step;
        await env.DB.batch([env.DB.prepare('INSERT INTO runs (job, at, count, since) VALUES (?1, ?2, ?3, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + excluded.count, since = coalesce(runs.since, 0) + 1').bind(`${USED}${day}`, now(), busy ? 1 : 0),
          ...done ? [env.DB.prepare('INSERT INTO runs (job, at, count, since, until) VALUES (?1, ?2, 1, ?3, ?4) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1, since = coalesce(runs.since, 0) + excluded.since, until = max(runs.until, excluded.until)')
            .bind(`${TOOK}${day}:${done.name}${done.spare && STEPS.some(one => one.name === done.name && one.late) ? ':spare' : ''}`, now(), done.threw ? 1 : 0, done.waited)] : [],
          ...Object.keys(idled).length ? [env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('#site', '#hub', ?1, ?2, ?3) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = json_patch(CASE WHEN json_valid(rows_cache.items) THEN rows_cache.items ELSE '{}' END, excluded.items)")
            .bind(IDLE_AT, now(), JSON.stringify(idled))] : [],
          env.DB.prepare('DELETE FROM runs WHERE (job >= ?1 AND job < ?2) OR (job >= ?3 AND job < ?4) OR (job >= ?5 AND job < ?6) OR (job >= ?7 AND job < ?8)').bind(USED, `${USED}${old}`, WAITED, `${WAITED}${old}`, READS, `${READS}${old}`, TOOK, `${TOOK}${old}`), release()]).then(() => {held = false;}, loud('used'));
      } finally {
        if (held) await release().run().catch(loud('lease'));
        // What this copy's database read and wrote, now and then (reads.ts).
        await logged('reads', flush(env));
      }
    })());
  },
} satisfies ExportedHandler<Env>;
/* The schedule that runs every minute (wrangler.jsonc), told from another a copy may still have (every five minutes: then runs are every
   five whatever the setting). LEASE: how long, in seconds, a run holds the next ones off at most (wall time seen up to 217 s, 1-4 Dec 2026). */
const EVERY_MINUTE = /^\*\s+\*\s+\*\s+\*\s+\*$/, LEASE = 240;
