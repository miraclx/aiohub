// AIOHub Worker: the site, its API, and the sign-in front that player apps talk to.
import {api} from './api';
import {front} from './front';
import {drift} from './drift';
import {leftovers, match} from './sync';
import {level} from './level';
import {hearts} from './hearts';
import {forYou, resend} from './foryou';
import {due} from './notice';
import {nightly} from './ahead';
import {titles} from './suggest';
import {moments} from './moments';
import {rate} from './limit';
import {sweep, waitOut} from './trakt';
import {count, pick} from './requests';
import type {Env} from './util';
import {logged, named, now, plain} from './util';
import {GATE_CLIP, gateClip} from './front';

export default {
  async fetch(request: Request, site: Env, ctx: ExecutionContext): Promise<Response> {
    // AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN, or their earlier names: read once here (util.ts, named).
    const env = named(site);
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
      if (url.pathname === GATE_CLIP) return await gateClip(request, env);
      if (url.pathname.startsWith('/api/')) return await api(request, env, url, ctx);
      return await env.ASSETS.fetch(request);
    } finally {
      ctx.waitUntil(logged('count', count(env, request)));
    }
  },
  // Every five minutes: Trakt calls still waiting are tried again, and plays whose player went quiet without saying stop are
  // stopped on Trakt for it. Then a hub whose Home changes are waiting to reach the apps has its setups saved again (foryou.ts, resend):
  // first of the steps that take a run to themselves, so none of them can hold it up. Then a hub whose manager set an address to call when Home changes, with a call waiting its turn, has it made (notice.ts, due): one call. Then one person's Trakt is synced with their progress (sync.ts): one cheap look at what changed,
  // and a few writes only when something did. A run that step left alone
  // hearts a few titles from one person's Trakt watchlist on their own server, if they turned that on (hearts.ts). A run that left alone too takes a step of the day's look at whether Trakt and MDBList
  // agree (drift.ts), each on its own so it never holds those up. A run those left alone takes a step of the day's For you picks
  // (foryou.ts): each makes a few dozen calls, and a run may make only about fifty. A run with none of that to do sends one
  // person's MDBList what was watched here and it lacks (sync.ts, leftovers), once a day each: after those, so it never holds a pick
  // up. A run with none of that to do works out one person's Recommended rows (recs.ts), once a day each, from 4:00 UTC,
  // or with none of those to do looks up one person's Up Next and New for you (ahead.ts: for someone without Trakt), once a day each.
  // Then a step of bringing one person's places level (level.ts: after a sync was turned on or their setup moved), a little each run
  // until it is done, three runs in four.
  // A run with none of that either looks up the ratings a person's content limit is waiting for (limit.ts, rate), at any hour; and
  // one run in six does that ahead of the day's picks.
  async scheduled(event: ScheduledController, site: Env, ctx: ExecutionContext) {
    const env = named(site);
    // Each run is counted, for the Hub page. Every job below has its own row under Hub, General, Background work (Background in
    // src/pages.tsx): a job added here gets one there too.
    const counted = env.DB.prepare("INSERT INTO runs (job, at, count, since) VALUES ('cron', ?1, 1, ?1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = CASE WHEN runs.since IS NULL THEN 1 ELSE runs.count + 1 END, since = coalesce(runs.since, excluded.at)").bind(now()).run().catch(() => null);
    ctx.waitUntil(counted.then(() => sweep(env)).catch(error => console.error('sweep', plain(error)))
      .then(() => resend(env, event.scheduledTime, true)).catch(error => {console.error('resend', plain(error)); return true;})
      // (One call at most, so it shares the run with whatever follows.)
      .then(async busy => {await due(env); return busy;})
      .then(busy => busy || match(env, event.scheduledTime)).catch(error => {console.error('match', plain(error)); return true;})
      .then(busy => busy || hearts(env)).catch(error => {console.error('hearts', plain(error)); return true;})
      .then(busy => busy || drift(env, event.scheduledTime)).catch(error => {console.error('drift', plain(error)); return true;})
      // One run in six (every half hour) the ratings a content limit waits for go ahead of the day's picks and rows, so a limited
      // person's rows fill on a busy day too: twenty look-ups, only while a title waits. Every other run they come last (below).
      .then(busy => busy || (Math.floor(event.scheduledTime / 300_000) % 6 === 5 && rate(env))).catch(error => {console.error('rate', plain(error)); return true;})
      // Once a day what is going on in film is looked up, for Right now (moments.ts), ahead of the picks that take from it.
      .then(busy => busy || moments(env)).catch(error => {console.error('moments', plain(error)); return true;})
      .then(busy => busy || forYou(env, event.scheduledTime)).catch(error => {console.error('foryou', plain(error)); return true;})
      .then(busy => busy || leftovers(env, event.scheduledTime)).catch(error => {console.error('leftovers', plain(error)); return true;})
      // The day's rows come before bringing places level (a few runs a day), and that sits out one run in four, so a long one (a big
      // history going to someone's own server can take most of a day) never holds up anyone's Recommended, Up Next or ratings.
      .then(busy => busy || nightly(env, event.scheduledTime)).catch(error => {console.error('nightly', plain(error)); return true;})
      .then(busy => busy || (Math.floor(event.scheduledTime / 300_000) % 4 === 3 ? false : level(env))).catch(error => {console.error('level', plain(error)); return true;})
      // Once a week a hub's ready-made rows have their titles learnt, for "Because you watched" (suggest.ts).
      .then(busy => busy || titles(env)).catch(error => {console.error('titles', plain(error)); return true;})
      .then(busy => busy ? null : rate(env)).catch(error => console.error('rate', plain(error)))
      // Last, with everything else done: a start, pause or stop Trakt asked the hub to wait a few minutes with goes when that wait ends.
      .then(() => waitOut(env)).catch(error => console.error('wait out', plain(error))));
  },
} satisfies ExportedHandler<Env>;
