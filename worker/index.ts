// AIOHub Worker: the site, its API, and the sign-in front that player apps talk to.
import {api} from './api';
import {front} from './front';
import {drift} from './drift';
import {leftovers, match} from './sync';
import {level} from './level';
import {hearts} from './hearts';
import {PICK_STEP, forYou, pickChanged, resend} from './foryou';
import {due} from './notice';
import {nightly} from './ahead';
import {titles} from './suggest';
import {listcheck} from './listcheck';
import {moments} from './moments';
import {services} from './services';
import {prune, remake} from './kept';
import {copies} from './history';
import {forget} from './forget';
import {homesReady, leaving, ready} from './native';
import {failover} from './failover';
import {needsTold} from './needs';
import {rate} from './limit';
import {sweep, waitOut} from './trakt';
import {count, countAs, pick} from './requests';
import {READS, flush, tracked} from './reads';
import {streams} from './streams';
import type {Env} from './util';
import {FAILED, FIVE_MINUTES, KEEP_DAYS, RESTS, USED, WAITED, dayOf, everyMinute, firstIn, logged, named, now, plain} from './util';
import {gateClip, isClip} from './front';

export default {
  async fetch(request: Request, site: Env, ctx: ExecutionContext): Promise<Response> {
    // AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN, or their earlier names: read once here (util.ts, named). Every answer of the database
    // counted (reads.ts), for Needs a look past 70% of the day's free reads.
    const env = tracked(named(site));
    const url = new URL(request.url), found = /^\/h\/([^/]+)(\/.*)?$/.exec(url.pathname);
    // Counted for the busy-day warning and the daily limits (requests.ts), after it is answered: never slowing or failing it.
    pick(env, request, found ? 'other' : 'site');
    try {
      if (found) {
        try {return await front(request, env, ctx, url, found[1], found[2] ?? '/');}
        catch (error) {console.error('front', plain(error)); return new Response(JSON.stringify({Message: 'The server behind this hub did not answer'}), {status: 502, headers: {'content-type': 'application/json', 'access-control-allow-origin': '*'}});}
      }
      // The gate's clip (front.ts, gateFor) from here, not as a plain file: the file server answers a request for part of a file
      // with the whole of it, and iPhone players want the part they asked for. 46 KB, so a few requests a play at most.
      if (isClip(url.pathname)) return await gateClip(request, env, url.pathname);
      // A person's streams (streams.ts), read by their AIOMetadata setup: before the API, which decodes a path, as this one goes on as it came.
      // Counted as the hub's whose streams they are, under AIOMetadata, which asks (requests.ts), as their rows are.
      if (url.pathname.startsWith('/api/streams/')) return await streams(request, env, ctx, url, hub => countAs(request, hub, 'AIOMetadata'));
      if (url.pathname.startsWith('/api/')) return await api(request, env, url, ctx);
      return await env.ASSETS.fetch(request);
    } finally {
      ctx.waitUntil(logged('count', count(env, request)).then(() => logged('reads', flush(env))));
    }
  },
  // Every five minutes, or every minute with RUN_EVERY_MINUTE on (util.ts, runEvery; the schedule is every minute either way, and with
  // the setting off a run between the fifth minutes ends before it reads anything). One run at a time: each takes the `cron` row of
  // `runs` as its lease for LEASE seconds and lets it go as it ends, so one cut short holds the next ones for LEASE at most, and a run
  // that finds it held does nothing and is not counted. (Each run counted for the day, and whether it had work: util.ts, USED.)
  // Trakt calls still waiting are tried again, and plays whose player went quiet without saying stop are
  // stopped on Trakt for it. Then each hub with a server list has the servers in use checked, and one whose Home server fails is moved to
  // the next listed one (failover.ts, which also runs between the fifth minutes when apps failed lately), and a few setups left on a server a hub moved away from are removed (native.ts, leaving). Then a hub whose Home changes are waiting to reach the apps has its setups saved again (foryou.ts, resend):
  // first of the steps that take a run to themselves after a move, so none of them can hold it up. Then a hub whose manager set an address to call when Home changes, with a call waiting its turn, has it made (notice.ts, due): one call.
  // Then the oldest change to someone's For you or Right now rows is picked for (foryou.ts, pickChanged), so it is ready by the time
  // their page said. Then a hub whose AIOStreams setup changed has it given to the other Streams servers it lists (native.ts, ready). Then a
  // few people's AIOMetadata setups are given to the other Home servers their hub lists (native.ts, homesReady). Then one person's Trakt is synced with their progress (sync.ts): one cheap look at what changed,
  // and a few writes only when something did. A run that step left alone
  // hearts a few titles from one person's Trakt watchlist on their own server, if they turned that on (hearts.ts). A run that left alone too takes a step of the day's look at whether Trakt and MDBList
  // agree (drift.ts), each on its own so it never holds those up. A run those left alone takes a step of the day's For you picks
  // (foryou.ts): each makes a few dozen calls, and a run may make only about fifty. A run with none of that to do sends one
  // person's MDBList what was watched here and it lacks (sync.ts, leftovers), once a day each: after those, so it never holds a pick
  // up. A run with none of that to do works out one person's Recommended rows (recs.ts), once a day each, from 4:00 UTC,
  // or with none of those to do looks up one person's Up Next and New for you (ahead.ts: for someone without Trakt), once a day each.
  // Then a step of bringing one person's places level (level.ts: after a sync was turned on or their setup moved), a little each run
  // until it is done, three runs in four. Then the hub's Services folders (services.ts), from 1:00 UTC. Then, once a week, the ready-made
  // rows' titles (suggest.ts) and whether the lists under the ready-made folders are still there (listcheck.ts).
  // A run with none of that either makes a few people's kept copies again (kept.ts), after something of theirs moved or their
  // setup was saved, or copies a few people's history on their own server (history.ts), or looks up the ratings a person's content limit
  // is waiting for (limit.ts, rate), at any hour; and
  // every half hour does each of the last two ahead of the day's picks. A step that throws never holds the later ones up for good (step, below).
  // What goes by the hour or the half hour goes by the clock (firstIn), so it comes as often whether runs come every minute or every five.
  async scheduled(event: ScheduledController, site: Env, ctx: ExecutionContext) {
    const env = tracked(named(site)), time = event.scheduledTime, minutely = EVERY_MINUTE.test(event.cron ?? '');
    // Every minute only with the setting on; else the runs between the fifth minutes end here, having read one thing: whether any app failed
    // lately (failover.ts). Only then do they look at those hubs, so a failing Home server is moved from within minutes at either pace. Never
    // under the lease: the run it would wait for can take minutes.
    const every = minutely && everyMinute(env) ? 60_000 : FIVE_MINUTES;
    if (minutely && every === FIVE_MINUTES && Math.floor(time / 60_000) % 5) {ctx.waitUntil(failover(env, time, every, false).catch(error => console.error('failover', plain(error))).then(() => logged('reads', flush(env)))); return;}
    // Each run is counted, for the Hub page, as it takes the lease: a run that finds it held ends here, uncounted. Every job below has
    // its own row under Hub, Health, Background work (Background in src/pages.tsx): a job added here gets one there too.
    // With it, which steps threw when they were last tried (`step`, below).
    const token = crypto.randomUUID();
    const counted: Promise<Map<string, {at: number; count: number}> | null> = env.DB.batch([env.DB.prepare(`INSERT INTO runs (job, at, count, since, until, token) VALUES ('cron', ?1, 1, ?1, ?1 + ${LEASE}, ?2) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = CASE WHEN runs.since IS NULL THEN 1 ELSE runs.count + 1 END, since = coalesce(runs.since, excluded.at), until = excluded.until, token = excluded.token
      WHERE runs.until < excluded.at RETURNING token`).bind(now(), token),
      env.DB.prepare("SELECT job, at, count FROM runs WHERE job >= ?1 AND job < ?1 || 'zzzz'").bind(FAILED)]).then(([took, got]) => (took.results as {token: string}[])[0]?.token !== token ? null : new Map((got.results as {job: string; at: number; count: number}[]).map(row => [row.job.slice(FAILED.length), row])), () => new Map());
    ctx.waitUntil((async () => {
      const failing = await counted, loud = (name: string) => (error: unknown) => console.error(name, plain(error));
      if (!failing) return void await logged('reads', flush(env));
      // The lease let go as the run ends, with the day's count (below), or on its own should that fail.
      let held = true;
      const release = () => env.DB.prepare("UPDATE runs SET until = 0 WHERE job = 'cron' AND token = ?").bind(token);
      try {
        // A step that does real work takes the run. One that throws takes it too (its calls are spent), is logged, and is passed over for a
        // while before it is tried again, longer each time it throws (RESTS): the steps after it have the runs in between.
        let busy = false;
        const step = async (name: string, work: () => Promise<boolean>) => {
          const had = failing.get(name);
          if (busy || (had && now() - had.at < RESTS[Math.min(had.count, RESTS.length) - 1])) return;
          try {
            busy = await work();
            if (had) {failing.delete(name); await env.DB.prepare('DELETE FROM runs WHERE job = ?').bind(`${FAILED}${name}`).run();}
          } catch (error) {
            loud(name)(error); busy = true;
            await env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(`${FAILED}${name}`, now()).run().catch(loud(name));
          }
        };
        await sweep(env).catch(loud('sweep'));
        await prune(env, time, every).catch(loud('prune'));
        // Once a day what Activity noted over half a year ago goes (forget.ts), beside the kept copies past their age.
        await forget(env, time, every).catch(loud('forget'));
        // A hub whose Home server in use fails, with the apps failing and its own check failing twice, is moved to the next listed server that
        // passes, and synced at once (failover.ts): ahead of everything else, the move taking the run. Each hub with a list has the server in
        // use checked every run, one call, nothing written; Streams reported; the manager told.
        await step('failover', () => failover(env, time, every, true));
        await step('resend', () => resend(env, time, true));
        // (One call at most, so it shares the run with whatever follows.)
        await due(env).catch(loud('notice'));
        // A new line under a hub's Needs a look told to its manager's notification address (needs.ts): two hubs a run, each every quarter
        // hour at most, a few lines each, and only hubs with an address. (A few calls at most, so it shares the run too.)
        await needsTold(env, time).catch(loud('needs'));
        // A setup left on a server the hub moved away from (native.ts, leaving): its removal asked again once a day, four at most a run, for up
        // to thirty days. (A few calls, so it shares the run too.)
        await leaving(env).catch(loud('leaving'));
        // A change to someone's For you or Right now rows is picked for now, the oldest change first (foryou.ts, pickChanged): ahead of
        // every step that follows, so the time the site gave holds. Only the setups owed go first (resend, above; Trakt's own calls
        // owed went at the very start: sweep). Never two runs in a row, and a few runs a change at most, so the steps below always have
        // runs. The day's turns keep their place (foryou, below).
        await step(PICK_STEP, () => pickChanged(env, time));
        // The hub's AIOStreams setup given to the other Streams servers listed, after a change or a hand edit on the one in use (native.ts,
        // ready): one hub a run, two servers at most, so each is ready to answer a stream lookup the first fails (streams.ts).
        await step('streams', () => ready(env));
        // Each person's AIOMetadata setup kept on the other Home servers listed, made and caught up after a change (native.ts, homesReady):
        // one hub a run, a few people, twelve calls at most, so a switch to one finds everyone's there (docs/failover.md, Home).
        await step('homes', () => homesReady(env));
        await step('match', () => match(env, time));
        await step('hearts', () => hearts(env));
        await step('drift', () => drift(env, time));
        // Once every half hour (the run 25 minutes into it) the ratings a content limit waits for go ahead of the day's picks and rows, so a
        // limited person's rows fill on a busy day too: twenty look-ups, only while a title waits. Every other run they come last (below).
        if (firstIn(time, 1_800_000, every, 1_500_000)) await step('rate', () => rate(env));
        // So does a step of copying people's history (history.ts), the run 10 minutes into each half hour, only while someone's is due: a hub
        // too busy for a run with nothing else to do (fifty people at five minutes) still has everyone's copied, and each a week at most.
        if (firstIn(time, 1_800_000, every, 600_000)) await step('history', () => copies(env));
        // Once a day what is going on in film is looked up, for Right now (moments.ts), ahead of the picks that take from it.
        await step('moments', () => moments(env));
        await step('foryou', () => forYou(env, time));
        await step('leftovers', () => leftovers(env, time));
        // The day's rows come before bringing places level (a few runs a day), and that sits out three runs an hour (the run 15 minutes into
        // each 20, at either pace: one run in four every five minutes), so a long one (a big history going to someone's own server can take
        // most of a day) never holds up the steps after it.
        await step('nightly', () => nightly(env, time));
        if (!firstIn(time, 1_200_000, every, 900_000)) await step('level', () => level(env));
        // Once a day a hub's Services folders are worked out (services.ts), a few runs of it, from 1:00 UTC: after everything that is
        // someone's own, so it delays none of it (level sits out three runs an hour, so a long one does not hold this up either).
        await step('services', () => services(env));
        // Once a week a hub's ready-made rows have their titles learnt, for "Because you watched" (suggest.ts).
        await step('titles', () => titles(env));
        // Once a week, whether the lists the ready-made folders and rows rest on are still there and hold something (listcheck.ts).
        await step('lists', () => listcheck(env));
        // Someone's kept copies are made again behind (kept.ts) once their watching, or a setup just saved, has settled: only in a run
        // nothing else needed, so it never holds up anyone's picks, rows or sync, however many are due.
        await step('kept', () => remake(env));
        // Then a few people's history on their own server copied here (history.ts): a first copy for anyone without one, then half an hour
        // after something of theirs changed, and weekly regardless. Two calls each, six people a run at most.
        await step('history', () => copies(env));
        await step('rate', () => rate(env));
        // Last, with everything else done: a start, pause or stop Trakt asked the hub to wait a few minutes with goes when that wait ends.
        await waitOut(env).catch(loud('wait out'));
        // The run counted for the day (util.ts, USED), used if some step had work, for Background work's "kept up yesterday" (212 of 288
        // runs, on hover); the days older than a week go with it (WAITED's and the database's, reads.ts, too), and the lease is let go. One batch.
        const day = dayOf(time / 1000), old = dayOf(time / 1000 - KEEP_DAYS * 86_400);
        await env.DB.batch([env.DB.prepare('INSERT INTO runs (job, at, count, since) VALUES (?1, ?2, ?3, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + excluded.count, since = coalesce(runs.since, 0) + 1').bind(`${USED}${day}`, now(), busy ? 1 : 0),
          env.DB.prepare('DELETE FROM runs WHERE (job >= ?1 AND job < ?2) OR (job >= ?3 AND job < ?4) OR (job >= ?5 AND job < ?6)').bind(USED, `${USED}${old}`, WAITED, `${WAITED}${old}`, READS, `${READS}${old}`), release()]).then(() => {held = false;}, loud('used'));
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
