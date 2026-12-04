/* One way of keeping an answer from outside (TMDB's, FlixPatrol's): a Source says what it is, and `get` is the one way it is had.
   - A Source: its name; its id within the name, never a date (a search asked as of today is kept under how far each of its dates is
     from today: undated, below), so yesterday's still answers while asking can't be done; whose it is (the hub's, or a person's);
     the recipe of what is kept, raised when it keeps something more or differently (what an older one kept is then asked for again,
     and used only when asking fails or may not be done); how long it is good (its age: a number, or worked out from the answer); how
     long the last good one may stand in (keep); and its ways to be made, in order.
   - `get`: read by key, never every answer kept. From what the run has read already (`held`, filled a wave at a time by `read`: one
     query whatever how many), else on its own (a few a run: LONE). Made again when stale and the run has calls left; else the last
     good copy within its keep. It says which way answered: 'kept', a way's name, 'last' (the last good copy), or '' (nothing).
   Kept in `answers` (hub, id, recipe, at, body): one row written an answer, against three under rows_cache (its table, its key's
   index and rows_cache_kind's). A person's are under their hub, their id before the name ('<person>/<name>:<id>'), and go with them
   (forgetAnswers). What was kept before this, under rows_cache (TMDB_OWNER, by `was`), is read second, so nothing is asked again on
   the day the hub is updated; those rows go after the three days they were kept for (the steps' own deletes). */
import type {Env} from './util';
import {TESTING, now} from './util';

/* Whose the TMDB answers kept before were, in rows_cache: still the owner of other public answers kept there (front.ts, search.ts). */
export const TMDB_OWNER = '#tmdb';
export interface Kept {at: number; recipe: number; body: string}
/* What a run reads and makes answers with: its hub (and the person, for a person's), what it has read (null: looked for, not there),
   the calls it may make, the writes it makes in its own batch, `renew`: how many answers an older recipe kept it may ask for again
   with no calls left, `reads`: how many answers it may still read on their own. */
export interface Ctx {env: Env; hub: string; person?: string; held: Map<string, Kept | null>; calls: {left: number}; writes: D1PreparedStatement[]; renew?: {left: number}; reads?: {left: number}}
export interface Way<A, T> {name: string; make: (ctx: Ctx, of: A) => Promise<T | null>}
export interface Source<A, T> {
  name: string; id: (of: A) => string; scope: 'hub' | 'person'; recipe: number;
  age: number | ((kept: T, at: number) => number); keep: number; ways: Way<A, T>[];
  // A kept answer not like this is as none at all; `was`: what it was kept as before, in rows_cache.
  like?: (kept: unknown) => boolean; was?: (of: A) => string;
}
// LONE: answers a run reads on their own, past what it read in waves; RENEW_AFTER: an answer an older recipe kept is asked for again
// at most this often.
const LONE = 6;
export const RENEW_AFTER = 3600;
/* How long each source's answers may stand in, by name, for the delete (pruned): every source says its own when it is made. */
const KEEPS: Record<string, number> = {};
export const source = <A, T>(made: Source<A, T>): Source<A, T> => {KEEPS[made.name] = Math.max(KEEPS[made.name] ?? 0, made.keep); return made;};
/* A path with today's date and those so many days from it as how far each is ('today', 'today-730'): the same every day. */
export const undated = (text: string, at = now()) => text.replace(/\b(\d{4}-\d\d-\d\d)\b/g, day => {
  const off = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${new Date(at * 1000).toISOString().slice(0, 10)}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(off) ? `today${off ? (off > 0 ? '+' : '') + off : ''}` : day;
});
/* The key an answer is kept under. */
export function keyOf(ctx: Ctx, of: {name: string; scope: 'hub' | 'person'}, id: string): string {
  if (TESTING(ctx.env) && /\d{4}-\d\d-\d\d/.test(id)) throw new Error(`a date in a kept answer's id: ${of.name} ${id}`);
  return `${of.scope === 'person' ? `${ctx.person}/` : ''}${of.name}:${id}`;
}
const recipeOf = (body: string) => body.length - body.trimEnd().length;
const parsed = (row: Kept | null | undefined): unknown => {try {return row ? JSON.parse(row.body) as unknown : undefined;} catch {return undefined;}};
/* What the tests read of how many answers were read, and in how many queries (tests/entry.ts). */
export const tally = {queries: 0, rows: 0};
/* Answers read together, by key, in one query, into what the run holds: `[key, what it was kept as before]`. Those held already are
   not read again. `also`: a reader's own statements, in the same batch: their results are what it gives. */
export async function read(ctx: Ctx, keys: (readonly [string, string | undefined])[], also: D1PreparedStatement[] = []): Promise<D1Result[]> {
  const want = [...new Map(keys.filter(([id]) => !ctx.held.has(id))).entries()];
  if (!want.length) return also.length ? await ctx.env.DB.batch(also) : [];
  for (const [id] of want) ctx.held.set(id, null);
  const before = want.filter((item): item is [string, string] => !!item[1]), by = new Map(before.map(([id, was]) => [was, id]));
  const got = await ctx.env.DB.batch([ctx.env.DB.prepare('SELECT id, recipe, at, body FROM answers WHERE hub = ? AND id IN (SELECT value FROM json_each(?))').bind(ctx.hub, JSON.stringify(want.map(([id]) => id))),
    ctx.env.DB.prepare('SELECT kind, at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (SELECT value FROM json_each(?))').bind(ctx.hub, TMDB_OWNER, JSON.stringify(before.map(([, was]) => was))), ...also]);
  tally.queries++; for (const one of got.slice(0, 2)) tally.rows += Number((one.meta as {rows_read?: number}).rows_read ?? one.results.length);
  for (const row of got[1].results as {kind: string; at: number; items: string}[]) if (by.has(row.kind)) ctx.held.set(by.get(row.kind)!, {at: row.at, recipe: recipeOf(row.items), body: row.items});
  for (const row of got[0].results as {id: string; recipe: number; at: number; body: string}[]) ctx.held.set(row.id, {at: row.at, recipe: row.recipe, body: row.body});
  return got.slice(2);
}
const store = (ctx: Ctx, id: string, recipe: number, at: number, body: string) => ctx.env.DB.prepare('INSERT INTO answers (hub, id, recipe, at, body) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, id) DO UPDATE SET recipe = excluded.recipe, at = excluded.at, body = excluded.body').bind(ctx.hub, id, recipe, at, body);
/* What is held of an answer, good or not, and whether it is good now (young enough, by this recipe). */
function heldOf<A, T>(ctx: Ctx, source: Source<A, T>, of: A, time: number) {
  const row = ctx.held.get(keyOf(ctx, source, source.id(of))) ?? null, kept = parsed(row) as T | undefined, had = row && kept !== undefined && (source.like?.(kept) ?? true) && time - row.at < source.keep ? row : null;
  return {had, kept: had ? kept! : null, good: !!had && had.recipe >= source.recipe && time - had.at < (typeof source.age === 'number' ? source.age : source.age(kept!, time))};
}
/* Whether an answer can be had now without a call (held and good). */
export const fresh = <A, T>(ctx: Ctx, source: Source<A, T>, of: A, time = now()) => heldOf(ctx, source, of, time).good;
/* An answer held, good or not, without asking. */
export const peek = <A, T>(ctx: Ctx, source: Source<A, T>, of: A) => heldOf(ctx, source, of, now()).kept;
export async function get<A, T>(ctx: Ctx, source: Source<A, T>, of: A): Promise<{value: T | null; way: string}> {
  const id = keyOf(ctx, source, source.id(of)), reads = ctx.reads ??= {left: LONE};
  if (!ctx.held.has(id) && reads.left-- > 0) await read(ctx, [[id, source.was?.(of)]]);
  const time = now(), {had, kept, good} = heldOf(ctx, source, of, time), last = {value: kept, way: had ? 'last' : ''};
  if (good) return {value: kept, way: 'kept'};
  const again = !!had && had.recipe < source.recipe && time - had.at > RENEW_AFTER && (ctx.renew?.left ?? 0) > 0;
  if (ctx.calls.left-- <= 0 && !(again && ctx.renew!.left--)) return last;
  for (const [n, way] of source.ways.entries()) {
    if (n && ctx.calls.left-- <= 0) break;
    const made = await way.make(ctx, of).catch(() => null);
    if (made === null || made === undefined) continue;
    const body = JSON.stringify(made), at = now();
    ctx.held.set(id, {at, recipe: source.recipe, body}); ctx.writes.push(store(ctx, id, source.recipe, at, body));
    return {value: JSON.parse(body) as T, way: way.name};
  }
  // Not answered: the try is noted on an answer an older recipe kept, so a page that stays open doesn't ask at every look.
  if (again) ctx.writes.push(store(ctx, id, had!.recipe, time, had!.body));
  return last;
}
/* Answers past their source's keep go, every hub's: one statement, once a day (forget.ts), never in a step that reads by key (it
   reads the whole table). (A name no source says, a person's too, by the longest.) */
export const pruned = (env: Env) => env.DB.prepare("DELETE FROM answers WHERE at < ?1 - coalesce((SELECT value FROM json_each(?2) WHERE key = substr(answers.id, 1, instr(answers.id, ':') - 1)), ?3)")
  .bind(now(), JSON.stringify(KEEPS), Math.max(0, ...Object.values(KEEPS)));
/* A person's answers, when they go. */
export const forgetAnswers = (env: Env, hub: string, person: string) => env.DB.prepare('DELETE FROM answers WHERE hub = ? AND id >= ? AND id < ?').bind(hub, `${person}/`, `${person}0`);
