/* The background work's one list (docs/dev/graph.md, step 4): every step of a run, in the order a run tries them, each with the node it
   makes (src/graph.ts; none for the work that is not a node: syncs, checks, upkeep) and when it may run. index.ts walks it.
   - A step that does real work takes the run; one that `shares` it (a call or two at most, or only reads and deletes) runs whatever
     came before, and never takes it.
   - `when`: what goes by the hour or the half hour goes by the clock (util.ts, firstIn), so it comes as often at either pace. A node's
     own clock (its daily hour) is read by its step itself, from src/graph.ts (hourOf), as it looks for who is due.
   - `late`: whether someone waits on the step's work, and how long it may wait for a run before Background work says it came late
     (owner, 25 Dec: learned:D-ST-3). A step with one is time-sensitive: a person or an app is waiting for what it does, so a run spent
     elsewhere while it had work makes them wait. A step with none is a filler: it does what nobody is waiting for, and its place at
     the end (or a turn of its own each half hour) is where spare runs go, so its runs say nothing of the work keeping up. Time-sensitive:
     NOW (minutes: a move, a Home change, a change to someone's picks), SOON (within the hour: the servers kept ready, the syncs),
     TODAY (the day's picks and rows, the day's looks, a film now out: hours). Fillers: the year in review (nobody waits on it until
     its evening), bringing places level (long, with its own bar), the hub's folders, the weekly looks, the kept copies, the history
     copies and the ratings. One that shares the run never takes one, so has none.
   - A time-sensitive step that did only what nobody waits for (the day's picks looking titles up ahead: foryou.ts) answers SPARE
     (util.ts), so its run is counted as spare and its work as caught up.
   Every step has its own row under Hub, Status, Background work (src/pages.tsx): a step added here gets one there too, and a name in
   src/data.ts (STEP_JOBS) for the runs it took. */
import type {NodeId} from '../src/graph';
import type {Env} from './util';
import {firstIn} from './util';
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
import {yearStep, yearTold} from './year';
import {available} from './available';
import {addonChecks} from './addons';
import {creditsStep} from './credits';
import {broughtStep} from './brought';

export interface Step {name: string; node?: NodeId; shares?: true; late?: number; when?: (time: number, every: number) => boolean; run: (env: Env, time: number, every: number) => Promise<unknown>}
/* How long, in seconds, time-sensitive work may wait for a run (`late`, above). */
export const NOW = 600, SOON = 3600, TODAY = 4 * 3600;
export const STEPS: Step[] = [
  // Trakt calls still waiting are tried again, and plays whose player went quiet without saying stop are stopped on Trakt for it.
  {name: 'sweep', shares: true, run: env => sweep(env)},
  // Copies past their age go, once an hour (kept.ts).
  {name: 'prune', node: 'kept', shares: true, run: (env, time, every) => prune(env, time, every)},
  // Once a day what Activity noted over half a year ago goes (forget.ts), beside the kept copies past their age.
  {name: 'forget', shares: true, run: (env, time, every) => forget(env, time, every)},
  // A hub whose Home server in use fails, with the apps failing and its own check failing twice, is moved to the next listed server that
  // passes, and synced at once (failover.ts): ahead of everything else, the move taking the run. Each hub with a list has the server in
  // use checked every run, one call, nothing written; Streams reported; the manager told.
  {name: 'failover', late: NOW, run: (env, time, every) => failover(env, time, every, true)},
  // A hub whose Home changes are waiting to reach the apps has its setups saved again (foryou.ts, resend): first of the steps that take a
  // run to themselves after a move, so none of them can hold it up.
  {name: 'resend', node: 'setups', late: NOW, run: (env, time) => resend(env, time, true)},
  // A hub whose manager set an address to call when Home changes, with a call waiting its turn, has it made (notice.ts, due): one call.
  {name: 'notice', node: 'refresher', shares: true, run: env => due(env)},
  // A new line under a hub's Needs a look told to its manager (needs.ts): two hubs a run, each every quarter hour at most, a few lines
  // each, and only hubs whose manager has notifications on (a device, or an address).
  {name: 'needs', shares: true, run: (env, time) => needsTold(env, time)},
  // Each stream source added by link asked for a well-known film every 15 minutes, and its trouble told once to whoever runs the hub
  // (addons.ts; learned:D-AD-2): three sources a run at most, two calls each, across every hub, the longest unchecked first.
  {name: 'addons', shares: true, run: (env, time, every) => addonChecks(env, time, every)},
  // "Your 2026 Is Ready", once for each person with a real year, on 26 Dec from 7 PM in the hub's own time (year.ts, yearTold): a few people
  // a run, only on that evening somewhere.
  {name: 'year told', shares: true, run: (env, time) => yearTold(env, time)},
  // A setup left on a server the hub moved away from (native.ts, leaving): its removal asked again once a day, four at most a run.
  {name: 'leaving', shares: true, run: env => leaving(env)},
  // A change to someone's For you or Right now rows is picked for now, the oldest change first (foryou.ts, pickChanged): ahead of every
  // step that follows, so the time the site gave holds. Never two runs in a row, and a few runs a change at most.
  {name: PICK_STEP, node: 'picks', late: NOW, run: (env, time) => pickChanged(env, time)},
  // History someone brought from another app whose page closed before it was read back (brought.ts): one person a run, four calls at
  // most, so what they brought is left out of their suggestions within minutes.
  {name: 'brought', late: NOW, run: env => broughtStep(env)},
  // The hub's AIOStreams setup given to the other Streams servers listed (native.ts, ready): one hub a run, two servers at most.
  {name: 'streams', node: 'ready', late: SOON, run: env => ready(env)},
  // Each person's AIOMetadata setup kept on the other Home servers listed (native.ts, homesReady): one hub a run, a few people.
  {name: 'homes', node: 'ready', late: SOON, run: env => homesReady(env)},
  // One person's Trakt synced with their progress (sync.ts): one cheap look at what changed, and a few writes only when something did.
  {name: 'match', late: SOON, run: (env, time) => match(env, time)},
  // A few titles from one person's Trakt watchlist hearted on their own server, if they turned that on (hearts.ts).
  {name: 'hearts', late: SOON, run: env => hearts(env)},
  // A step of the day's look at whether Trakt and MDBList agree (drift.ts).
  {name: 'drift', late: TODAY, run: (env, time) => drift(env, time)},
  // Once every half hour (the run 25 minutes into it) the ratings a content limit waits for go ahead of the day's picks and rows, so a
  // limited person's rows fill on a busy day too. Every other run they come last (below).
  {name: 'rate', node: 'ratings', when: (time, every) => firstIn(time, 1_800_000, every, 1_500_000), run: env => rate(env)},
  // So does a step of copying people's history (history.ts), the run 10 minutes into each half hour, only while someone's is due.
  {name: 'history', node: 'history', when: (time, every) => firstIn(time, 1_800_000, every, 600_000), run: env => copies(env)},
  // What is going on in film (moments.ts), ahead of the picks that take from it.
  {name: 'moments', node: 'moments', late: TODAY, run: env => moments(env)},
  // The day before worked out once after midnight, for every hub: what each start of something new is owed to, and each row's day
  // (credits.ts). One hub every ten minutes, beside the run's own work: no outside call, a few dozen statements. Before the picks,
  // which replace the day's.
  {name: 'credits', shares: true, when: (time, every) => firstIn(time, 600_000, every), run: (env, time) => creditsStep(env, time)},
  // A step of the day's picks (foryou.ts): each makes a few dozen calls, and a run may make only about fifty.
  {name: 'foryou', node: 'picks', late: TODAY, run: (env, time) => forYou(env, time)},
  // One person's MDBList sent what was watched here and it lacks (sync.ts, leftovers), once a day each: after the picks.
  {name: 'leftovers', late: TODAY, run: (env, time) => leftovers(env, time)},
  // One person's Recommended rows (recs.ts), or with none of those to do their Up Next and New for you (ahead.ts), once a day each.
  {name: 'nightly', node: 'recs', late: TODAY, run: (env, time) => nightly(env, time)},
  // One person's year in review (year.ts, yearStep), from 19 Dec to 31 Jan: a step of reading their Trakt history for the year, or the
  // year worked out, once a day each while it runs and once after it ends. After everyone's picks and rows, which do not wait on it.
  {name: 'year', run: (env, time) => yearStep(env, time)},
  // "<title> Is Now Available" (available.ts): one person a run, once a day each, for people with notifications on: the films on their
  // watchlist not out when first seen, and once one's day has come, one look-up a day through their own streams address.
  {name: 'available', late: TODAY, run: (env, time) => available(env, time)},
  // A step of bringing one person's places level (level.ts), sitting out three runs an hour (the run 15 minutes into each 20, at either
  // pace), so a long one never holds up the steps after it.
  {name: 'level', when: (time, every) => !firstIn(time, 1_200_000, every, 900_000), run: env => level(env)},
  // The hub's Services and Genres folders (services.ts), from their hour: after everything that is someone's own.
  {name: 'services', node: 'services', run: env => services(env)},
  // Once a week a hub's ready-made rows have their titles learnt, for "Because you watched" (suggest.ts).
  {name: 'titles', node: 'titles', run: env => titles(env)},
  // Once a week, whether the lists the ready-made folders and rows rest on are still there and hold something (listcheck.ts).
  {name: 'lists', node: 'lists', run: env => listcheck(env)},
  // Someone's kept copies made again behind (kept.ts) once their watching, or a setup just saved, has settled: only in a run nothing
  // else needed, so it never holds up anyone's picks, rows or sync, however many are due.
  {name: 'kept', node: 'kept', run: env => remake(env)},
  // A few people's history on their own server copied here (history.ts).
  {name: 'history', node: 'history', run: env => copies(env)},
  {name: 'rate', node: 'ratings', run: env => rate(env)},
  // Last, with everything else done: a start, pause or stop Trakt asked the hub to wait a few minutes with goes when that wait ends.
  {name: 'wait out', shares: true, run: env => waitOut(env)},
];
