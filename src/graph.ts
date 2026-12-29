/* The source graph (docs/dev/graph.md, step 4): every node the hub makes, declared once. A node is a source (docs/vision.md): what it
   needs (its inputs), how a change of each remakes it (its edges), when it is stale (its clock or its age), what it feeds (its
   outputs), and the outside calls it may make in one background run. The Worker reads it (worker/graph.ts: a change spread along the
   edges; worker/steps.ts: the scheduler's one list) and so does the site (Background work says what each node waits for).
   Not a generic engine: each node keeps its own mark of being stale (docs/dev/graph.md says why), and this says which change reaches it.
   Nothing here imports anything: the site and the Worker both read it. */

/* What can change: something of someone's (`finished` a title played to its end; `played` anything else they did, from an app or
   sent to Trakt for them; `watchlist` a save or a heart kept in step; `rows` a Home or someone's settings saved, or the hub moved to
   another Home server; `accounts` an account connected or let go, or a sync switched; `mylists` their own lists may have moved: a list
   added, removed or renamed as their page saw it, an MDBList key saved or removed, or Check now; `shared` a list shared with the hub,
   and `unshared` one no longer shared; `left` they left the hub, and `back` whoever runs it brought them back: worker/api.ts, leave;
   `country` where they watch changed, as worked out each night: worker/where.ts), or a node made anew (its id). */
export type Change = 'finished' | 'played' | 'watchlist' | 'rows' | 'accounts' | 'mylists' | 'shared' | 'unshared' | 'left' | 'back' | 'country' | NodeId;
/* How much of a node a change makes again: `all` of it; `one` part of it; `most`: that many times a day at most, then nothing; `reading` only the parts that
   read what changed; `clock` nothing until its clock (it is read as it is when the node is next made); `stops` none of theirs at all,
   with what is kept of theirs left as it is, until another change lets it go on (someone who left: each step passes them by as it
   looks for who is due, by people.left_at: worker/util.ts, stayed). `after`: once it has been quiet that many seconds. `unless`: when
   it does not (said, for the site and the doc). `mark`: written by the change (worker/graph.ts, spread); else the node compares what it
   was made from with what it reads now (a stamp, a setting) as it looks for who is due.
   `tick`: the change is not the signal, a tick is (learned:D-GR-1): `ask`, it reaches the node only when the app next asks past the
   node's age (a refresh behind an ask); `window`, only in a run every step ahead of it left free (kept.ts, remake: a busy evening
   holds it). None: direct, taken from the next run that may (or at once, by a mark that reads). */
export type Remakes = 'all' | 'one' | 'reading' | 'clock' | 'stops';
export interface Edge {on: Change; remakes: Remakes; most?: number; after?: number; unless?: string; mark?: true; tick?: 'ask' | 'window'}
/* A clock: the UTC hour a daily node is due from, the setting that moves it, or an hour before another node's. */
export interface Clock {hour?: number; env?: 'FORYOU_HOUR' | 'RECS_HOUR'; before?: NodeId}
export interface Node {
  // Its scope (what it is kept by), its inputs in words, its edges, its clock (daily) or age (seconds), what it feeds, its calls a run.
  // `by`: who finds its age passed: an `ask` (read again behind the request that found it), or a `run` of the background work.
  // `cache`: an outside cache between it and an input, which the hub cannot clear: what is made anew waits out its time there too.
  scope: 'hub' | 'hub and limit' | 'person' | 'person and request';
  inputs: string[]; edges: Edge[]; clock?: Clock; age?: number; by?: 'ask' | 'run'; cache?: string; outputs: NodeId[]; calls: number;
  // What its Background work row says it waits for ({hour}: its clock, in the manager's own time). None: no row (made as it is asked).
  waits?: string;
}
export type NodeId = 'answers' | 'pages' | 'seen' | 'moments' | 'services' | 'everyone' | 'recs' | 'ahead' | 'shelf' | 'picks' | 'ratings' | 'setups' | 'kept' | 'history' | 'ready' | 'refresher' | 'titles' | 'lists';

/* The hour (UTC) from which the day's work is done, a person a run: the work that is not a node (Trakt and MDBList compared, drift.ts;
   what never reached either sent, sync.ts), and Recommended's and Up Next's, unless RECS_HOUR moves those alone. The picks have an
   hour of their own. */
export const DAILY_HOUR = 4;
const DAY = 86_400;

export const NODES: Record<NodeId, Node> = {
  // An outside answer (worker/source.ts): TMDB's, FlixPatrol's, a Trakt chart, a list. Its age is per source.
  answers: {scope: 'hub', inputs: [], edges: [], outputs: ['moments', 'services', 'everyone', 'recs', 'ahead', 'picks', 'titles'], calls: 0},
  // Their Trakt and MDBList pages (worker/rows.ts, Opened): read again behind an ask once past their age (5 to 15 minutes). A change
  // made here marks the page it moved (worker/graph.ts): their hidden shows or history due; Up Next read again at once after a finish
  // Trakt took (learned:D-GR-1).
  pages: {scope: 'person', inputs: ['their accounts'], edges: [{on: 'played', remakes: 'one', mark: true}], age: 300, by: 'ask', outputs: ['recs', 'ahead', 'picks', 'shelf'], calls: 0},
  // What they have seen (worker/seen.ts): brought up to date once a day, ahead of their pick or Recommended.
  seen: {scope: 'person', inputs: ['their activity', 'their Trakt history'], edges: [{on: 'played', remakes: 'clock'}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}], age: DAY, by: 'run', outputs: ['picks', 'recs'], calls: 0},
  // What is going on in film (worker/moments.ts): two runs a day per hub, an hour before the day's pick, which reads it.
  moments: {scope: 'hub', inputs: ['outside answers'], edges: [], clock: {before: 'picks'}, outputs: ['picks'], calls: 34,
    waits: 'Waits for {hour} each day, an hour before the daily rows are worked out. From public pages.'},
  // The Services and Genres folders (worker/services.ts): a few folders a run; a genre's TMDB part weekly.
  services: {scope: 'hub', inputs: ['outside answers', 'the Top 10 charts', 'lists'], edges: [], clock: {hour: 1}, outputs: ['setups'], calls: 36,
    waits: 'Waits for {hour} each day, then a few folders at a time, from public pages. A genre’s TMDB part waits a week.'},
  // Everybody's rows (worker/everyone.ts): made behind an ask once an answer is past its age; nothing in the cron.
  everyone: {scope: 'hub and limit', inputs: ['outside answers'], edges: [], outputs: ['kept'], calls: 8},
  // Recommended (worker/recs.ts): from what they watched and downloaded, once a day, and after their limit or Watched titles changed
  // (marked, so it is taken before the day's hour too: learned:D-GR-1).
  recs: {scope: 'person', inputs: ['their activity', 'their downloads', 'their content limit', 'Watched titles', 'outside answers'],
    edges: [{on: 'rows', remakes: 'all', unless: 'their content limit and Watched titles are as they were', mark: true}, {on: 'played', remakes: 'clock'}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}],
    clock: {hour: DAILY_HOUR, env: 'RECS_HOUR'}, outputs: ['kept'], calls: 16,
    waits: 'Waits for {hour} each day, and for a change to someone’s content limit or Watched titles.'},
  // Up Next and New for you as the hub works them out (worker/ahead.ts): once a day, and after a finish Trakt does not hear of (marked,
  // so it is taken before the day's hour too: learned:D-GR-1).
  ahead: {scope: 'person', inputs: ['what they finish here', 'their pages', 'outside answers'],
    edges: [{on: 'finished', remakes: 'all', unless: 'Trakt hears of it (their Trakt sync on)', mark: true}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}],
    clock: {hour: DAILY_HOUR, env: 'RECS_HOUR'}, outputs: ['kept'], calls: 16,
    waits: 'Waits for {hour} each day, and for someone finishing something Trakt doesn’t hear of.'},
  // My lists rows (worker/shelf.ts): a day after the last look, sooner when their lists changed or someone asked.
  shelf: {scope: 'person', inputs: ['their accounts’ lists'], edges: [{on: 'mylists', remakes: 'all', mark: true}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}], age: DAY, by: 'run', outputs: ['setups'], calls: 38,
    waits: 'Waits for a day, a change to someone’s lists, or Check now.'},
  // A person's picks (worker/foryou.ts; learned:D-PK-1): every place from one pool, at the pick hour, and by these edges.
  picks: {scope: 'person', inputs: ['their activity', 'their accounts’ lists', 'their settings and places', 'what is going on', 'outside answers', 'the Top 10 charts'],
    edges: [{on: 'finished', remakes: 'all', most: 3, mark: true}, {on: 'rows', remakes: 'all', unless: 'what their picks depend on is as it was', mark: true},
      {on: 'watchlist', remakes: 'clock'}, {on: 'moments', remakes: 'clock'}, {on: 'played', remakes: 'clock'}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}],
    clock: {hour: 5, env: 'FORYOU_HOUR'}, outputs: ['setups', 'kept'], calls: 22,
    waits: 'Waits for {hour} each day. A finished watch works someone’s daily rows out again right away (3 a day). Through the day, Home is laid out again when something becoming more or less timely changes the order, at most once an hour; a change to someone’s rows, kinds of pick or limit picks all of theirs. A watchlist change or something new going on waits for the daily rows to be worked out.'},
  // The ratings a content limit waits for (worker/limit.ts): twenty a run while a title waits.
  ratings: {scope: 'person', inputs: ['titles a Kids or Teens row is waiting on'], edges: [{on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'all'}], outputs: ['kept'], calls: 20,
    waits: 'Waits for a title a Kids or Teens row can’t show yet. Looked up when nothing else is due, and every half hour on a busy day.'},
  // Everyone's setups (worker/native.ts; worker/foryou.ts, flag and resend): a write on AIOMetadata, the costliest edge, once a hub.
  setups: {scope: 'hub', inputs: ['what the picks fill', 'their rows and settings', 'their accounts', 'shared lists', 'the hub’s version'],
    edges: [{on: 'rows', remakes: 'all', mark: true}, {on: 'accounts', remakes: 'all', mark: true}, {on: 'shared', remakes: 'all', mark: true}, {on: 'unshared', remakes: 'all', mark: true},
      {on: 'picks', remakes: 'all', unless: 'nothing the apps see changed', mark: true}, {on: 'shelf', remakes: 'all', unless: 'their lists are as they were', mark: true}, {on: 'services', remakes: 'all', unless: 'the folders are as they were', mark: true},
      {on: 'country', remakes: 'all', mark: true}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'all', mark: true}],
    outputs: ['kept', 'refresher', 'ready'], calls: 16,
    waits: 'Waits for a change to a Home, a pick or an account, and once after the hub is updated.'},
  // Kept copies (worker/kept.ts): asked again behind an open past five minutes; made again in the cron after something moved, in a run
  // nothing else takes. A row the hub makes anew behind (Recommended, Up Next, everybody's rows, a rating found) reaches a copy only at
  // the next open past its age. AIOMetadata keeps none of a row the hub serves that something they do in an app changes at once
  // (cacheTTL 0), so a remake reads the hub's answer of the moment; a row whose inputs are on a clock it keeps for its cacheTTL
  // (worker/rows.ts, setupTtl).
  kept: {scope: 'person and request', inputs: ['the row as the app asked it', 'their activity, for the copies that read it', 'their setup'],
    edges: [{on: 'played', remakes: 'reading', after: 180, tick: 'window'}, {on: 'watchlist', remakes: 'reading', after: 180, tick: 'window'}, {on: 'setups', remakes: 'all', after: 180, tick: 'window'}, {on: 'picks', remakes: 'one', after: 180, tick: 'window'},
      {on: 'recs', remakes: 'reading', tick: 'ask'}, {on: 'ahead', remakes: 'reading', tick: 'ask'}, {on: 'everyone', remakes: 'reading', tick: 'ask'}, {on: 'ratings', remakes: 'reading', tick: 'ask'},
      {on: 'unshared', remakes: 'all', mark: true}, {on: 'left', remakes: 'stops'}],
    age: 300, by: 'ask', cache: 'AIOMetadata’s cacheTTL on each row the hub serves whose inputs are on a clock (Recommended, New for you, Trakt lists, everybody’s rows, shared lists); 0, none, on a row something they do in an app changes at once: the Watchlist, Recently Watched, Up Next, the For you and Right now places (worker/rows.ts, setupTtl)', outputs: [], calls: 36,
    waits: 'Waits for three quiet minutes after someone watches (the rows that follow what they watch) or their Home changes (all of them), if their apps were used in the last two days. A row just picked is made then too. Copies not used for three days are let go, checked once an hour.'},
  // A copy of their history on their own server (worker/history.ts).
  history: {scope: 'person', inputs: ['their activity'], edges: [{on: 'played', remakes: 'all', after: 1800}, {on: 'watchlist', remakes: 'all', after: 1800}, {on: 'left', remakes: 'stops'}, {on: 'back', remakes: 'clock'}], age: 7 * DAY, by: 'run', outputs: [], calls: 24,
    waits: 'Waits for half an hour after someone watches or saves something, or a week. A few people at a time, at least every half hour while any is due.'},
  // The setups kept ready on the next servers in line (worker/native.ts, ready and homesReady).
  ready: {scope: 'hub', inputs: ['setups'], edges: [{on: 'setups', remakes: 'all'}, {on: 'left', remakes: 'stops'}], age: DAY, by: 'run', outputs: [], calls: 12,
    waits: 'Waits for a change on the server in use, or another server becoming the backup; a person’s Home also once a day. A few at a time.'},
  // The refresher call (worker/notice.ts): one call when a change reached the apps.
  refresher: {scope: 'hub', inputs: ['setups that reached the apps'], edges: [{on: 'setups', remakes: 'all'}], outputs: [], calls: 1,
    waits: 'Waits for a Home change to reach the apps. A call that didn’t go through is tried once more on the next run.'},
  // The ready-made rows' titles (worker/suggest.ts), for Because you watched in Add row.
  titles: {scope: 'hub', inputs: ['ready-made lists'], edges: [], age: 7 * DAY, by: 'run', outputs: [], calls: 20, waits: 'Waits for a week.'},
  // Whether the lists under the ready-made folders are still there (worker/listcheck.ts).
  lists: {scope: 'hub', inputs: ['ready-made lists'], edges: [], age: 7 * DAY, by: 'run', outputs: [], calls: 20, waits: 'Waits for a week, then a few lists at a time, with the hub’s MDBList key.'},
};

/* The UTC hour a node with a clock is due from: its setting when set, else its own, or an hour before the node it comes before. */
export function hourOf(id: NodeId, env: Partial<Record<'FORYOU_HOUR' | 'RECS_HOUR', string>> = {}): number {
  const clock = NODES[id].clock;
  if (!clock) return 0;
  if (clock.before) return (hourOf(clock.before, env) + 23) % 24;
  return Number((clock.env && env[clock.env]) ?? clock.hour ?? 0);
}
/* How a change reaches a node: its edge, or none (the change remakes nothing of it). */
export const edgeOf = (id: NodeId, change: Change): Edge | undefined => NODES[id].edges.find(edge => edge.on === change);
/* Every node a change reaches, with how. */
export const reached = (change: Change): [NodeId, Edge][] => (Object.keys(NODES) as NodeId[]).flatMap(id => {const edge = edgeOf(id, change); return edge ? [[id, edge] as [NodeId, Edge]] : [];});
/* What a node's Background work row says it waits for, its clock as `hour` words it. */
export const waitsOf = (id: NodeId, hour: (utc: number) => string, env: Partial<Record<'FORYOU_HOUR' | 'RECS_HOUR', string>> = {}) => (NODES[id].waits ?? '').replace('{hour}', hour(hourOf(id, env)));
