/* A change, spread along the edges declared in src/graph.ts (docs/graph.md, step 4). Whatever changed names the change, never the
   nodes: "they finished a title", "a Home was saved". Each node an edge marks (`mark`) is marked by its own way of being stale, the one
   it always had; a node that compares what it was made from (a stamp, a setting) finds the change as it looks for who is due; one
   that waits for its clock is left alone. No table of its own and nothing read: the marks are the statements the triggers wrote by
   hand before.
   - `marks`: the statements a change writes, for the caller's own batch (its stamp, and each node's mark that is a statement).
   - `follow`: the marks that read before they write (a pick's note, a finish), each on its own; one that fails is logged and never
     fails what changed.
   - `spread`: both, the statements first (a save flags the setups before the picks note when they will be ready, which counts them). */
import type {Change, NodeId} from '../src/graph';
import {reached} from '../src/graph';
import type {Env} from './util';
import {plain} from './util';
import {finished, flag, noteChanges} from './foryou';
import {watchedMore} from './ahead';
import {moved, voided} from './kept';

/* Where it changed: the hub; whose (`person`), and what (`title`, a title finished); `traktHears`: their Trakt sync takes their plays,
   so Trakt's own Up Next has the finish. `when` (ms): when a title was finished; `later`: work to go on in the background of the request
   that reported it (a finish's picks, worked out at once: foryou.ts, pickNow). */
export interface Where {hub: string; person?: string; title?: string; traktHears?: boolean; when?: number; later?: (work: Promise<unknown>) => void}
type Statements = (env: Env, at: Where) => D1PreparedStatement[];
type Follow = (env: Env, at: Where) => Promise<unknown> | null;
/* A change's own stamp, which the nodes that compare read: something they did moves their activity (kept_people.moved, and `changed`
   for the history copy: kept.ts, moved). A finish comes with the report that moved it already. */
const STAMPS: Partial<Record<Change, Statements>> = {
  played: (env, at) => at.person ? [moved(env, at.hub, at.person)] : [],
  watchlist: (env, at) => at.person ? [moved(env, at.hub, at.person)] : [],
};
/* Each node's mark, for the edges that say `mark`: a statement, or a follow when it reads first. */
const MARKS: Partial<Record<NodeId, Partial<Record<Change, {write?: Statements; follow?: Follow}>>>> = {
  // A finish: every place not kept filled again by the daily rule (foryou.ts, finished and again: `fresh.due`, `most` a day, a title
  // once), at once in the background of the request that reported it (pickNow), else by the cron; every place at a change of what
  // they depend on (noteChanges: only those whose sig changed).
  picks: {finished: {follow: (env, at) => at.person && at.title ? finished(env, at.hub, at.person, at.title, at.when, at.later) : null}, rows: {follow: (env, at) => noteChanges(env, at.hub)}},
  // Up Next and New for you looked up again on the next run (ahead.ts, watchedMore), unless Trakt hears of it.
  ahead: {finished: {follow: (env, at) => at.person && !at.traktHears ? watchedMore(env, at.hub, at.person) : null}},
  // The hub's setups flagged (foryou.ts, flag): saved by the page, else by the cron. Someone brought back has theirs made again with them.
  setups: {rows: {write: flagged}, accounts: {write: flagged}, shared: {write: flagged}, unshared: {write: flagged}, back: {write: flagged}},
  // A list no longer shared: every copy of the hub's goes now (kept.ts, voided), as one may hold it.
  kept: {unshared: {write: (env, at) => voided(env, at.hub)}},
};
function flagged(env: Env, at: Where) {return [flag(env, at.hub)];}
/* The statements a change writes: its stamp, then each node's mark that is one, in the declaration's order. */
export function marks(env: Env, change: Change, at: Where): D1PreparedStatement[] {
  return [...STAMPS[change]?.(env, at) ?? [], ...reached(change).flatMap(([id, edge]) => edge.mark ? MARKS[id]?.[change]?.write?.(env, at) ?? [] : [])];
}
/* The marks that read before they write, one after another. */
export async function follow(env: Env, change: Change, at: Where): Promise<void> {
  for (const [id, edge] of reached(change)) {
    const work = edge.mark ? MARKS[id]?.[change]?.follow?.(env, at) : null;
    if (work) await work.catch(error => console.error(`${change} ${id}`, plain(error)));
  }
}
export async function spread(env: Env, change: Change, at: Where): Promise<void> {
  const writes = marks(env, change, at);
  if (writes.length) await env.DB.batch(writes);
  await follow(env, change, at);
}
/* Every edge that says `mark` has its mark here (tests/api.test.mjs reads it). */
export const marked = (id: NodeId, change: Change) => !!(MARKS[id]?.[change]?.write || MARKS[id]?.[change]?.follow);
