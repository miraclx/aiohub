/* A change, spread along the edges declared in src/graph.ts (docs/dev/graph.md, step 4). Whatever changed names the change, never the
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
import {nextAgain, pageDue} from './rows';
import {limitsMoved, recsDue} from './recs';
import {shelfAgain, shelfDue} from './shelf';

/* Where it changed: the hub; whose (`person`), and what (`title`, a title finished); `traktHears`: their Trakt sync takes their plays,
   so Trakt's own Up Next has the finish. `when` (ms): when a title was finished; `later`: work to go on in the background of the request
   that reported it (a finish's picks, worked out at once: foryou.ts, pickNow).
   Something done here that moved a Trakt page of theirs (`played`): `page`, the page it moved (their hidden shows, their history),
   marked due; `finish`, an episode Trakt just took as finished, so its Up Next is read again now (learned:D-GR-1); `stamp` false, their
   activity is not stamped for it (the app's own report stamped it, or nothing a row reads moved: trakt.ts, LISTED).
   `asked`: their own lists, asked for by their page (Check now, or a list it saw change): a My lists row never made is made due too. */
export interface Where {hub: string; person?: string; title?: string; traktHears?: boolean; when?: number; later?: (work: Promise<unknown>) => void; page?: 'hidden' | 'history'; finish?: boolean; stamp?: false; asked?: true}
type Statements = (env: Env, at: Where) => D1PreparedStatement[];
type Follow = (env: Env, at: Where) => Promise<unknown> | null;
/* A change's own stamp, which the nodes that compare read: something they did moves their activity (kept_people.moved, and `changed`
   for the history copy: kept.ts, moved). A finish comes with the report that moved it already. */
const STAMPS: Partial<Record<Change, Statements>> = {
  played: (env, at) => at.person && at.stamp !== false ? [moved(env, at.hub, at.person)] : [],
  watchlist: (env, at) => at.person ? [moved(env, at.hub, at.person)] : [],
};
/* Each node's mark, for the edges that say `mark`: a statement, or a follow when it reads first. Every statement that marks a node
   stale (a kept page or row set due, the hub's setups flagged) is written from here and nowhere else (tests/api.test.mjs). */
const MARKS: Partial<Record<NodeId, Partial<Record<Change, {write?: Statements; follow?: Follow}>>>> = {
  // A page of theirs a change made here moved: due, read again when next asked (rows.ts, pageDue). Up Next after a finish Trakt took:
  // read again now, one call, so the first open after it is right (rows.ts, nextAgain; learned:D-GR-1).
  pages: {played: {write: (env, at) => at.person && at.page ? [pageDue(env, at.hub, at.person, at.page)] : [], follow: (env, at) => at.person && at.finish ? nextAgain(env, at.hub, at.person) : null}},
  // Recommended worked out again on the next run, before the day's hour too, for whoever a save left with another content limit or
  // Watched titles (recs.ts, limitsMoved: read for that hub alone).
  recs: {rows: {follow: async (env, at) => {const due = await limitsMoved(env, at.hub); if (due.length) await env.DB.batch(due.map(person => recsDue(env, at.hub, person)));}}},
  // Their My lists row worked out again on the next run (shelf.ts): one kept already, or, asked by their page, one never made too.
  shelf: {mylists: {write: (env, at) => at.person ? [at.asked ? shelfAgain(env, at.hub, at.person) : shelfDue(env, at.hub, at.person)] : []}},
  // A finish: every place not kept filled again by the daily rule (foryou.ts, finished and again: `fresh.due`, `most` a day, a title
  // once), at once in the background of the request that reported it (pickNow), else by the cron; every place at a change of what
  // they depend on (noteChanges: only those whose sig changed).
  picks: {finished: {follow: (env, at) => at.person && at.title ? finished(env, at.hub, at.person, at.title, at.when, at.later) : null}, rows: {follow: (env, at) => noteChanges(env, at.hub)}},
  // Up Next and New for you looked up again on the next run (ahead.ts, watchedMore), unless Trakt hears of it.
  ahead: {finished: {follow: (env, at) => at.person && !at.traktHears ? watchedMore(env, at.hub, at.person) : null}},
  // The hub's setups flagged (foryou.ts, flag): saved by the page, else by the cron. Someone brought back has theirs made again with them.
  // A pick, a My lists row or a folder made anew that changes what the apps see flags them too (foryou.ts, shelf.ts, services.ts).
  // Where someone watches changed (where.ts): their Trending rows are another country's, under its name.
  setups: {rows: {write: flagged}, accounts: {write: flagged}, shared: {write: flagged}, unshared: {write: flagged}, back: {write: flagged}, picks: {write: flagged}, shelf: {write: flagged}, services: {write: flagged}, country: {write: flagged}},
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
