/* Every Home is kept as its changes to the Home above since 13 Dec 2026 (learned:D-HM-1; src/data.ts, HomeChange). Until then a
   group's or person's Home was a whole copy once anything on it changed (and before 3 Dec a person's was the rows they switched,
   `picks`), the hub's a copy of the starting Home, and an order of the kinds of pick a whole order at each level (forYouOrder).

   Each is turned into its changes once, here, against the Home above as it is then (changesFrom, placesFrom): what is the same follows
   from then on, what differs is kept as changed, so nothing anyone's apps get differs on the day. Until it is kept, every read works
   it out the same way from the copy (the site and the Worker alike), with the same answer, so nothing waits for this. It is kept
   before the first save of anything in the hub after that, all of the hub's Homes at once: a change above must reach whoever follows
   that part, and a copy not yet turned into its changes would still hold it as it was. No migration can do it: the database cannot put
   two Homes side by side, so it is done here, once. The copy is kept beside the changes as it was (add-only), and no version moves:
   what each level means is the same, so a page open meanwhile can still save.
   A read-only list of each Home's changed parts, for the manager to go through once (data.ts, changedParts), is scripts/homes.mjs. */
import type {Env} from './util';
import {PICK_ORDER, START, changesFrom, groupHome, homeAt, hubHome, ordered, personBase, placesFrom, settingsOf, sharesFor, withKids} from '../src/data';
import type {HomeChange, Kept, Row, Settings} from '../src/data';
import {sharesFrom, sharesQuery} from './shared';

export type Level = Kept & {settings?: Partial<Settings>; defaults?: Partial<Settings>; trakt?: boolean; lists?: boolean};
const parsed = (data: string) => JSON.parse(data) as Level & Record<string, unknown>;
/* A level's settings with its order of kinds kept as places, where it still has the whole order it kept before. */
function placed(settings: Partial<Settings> | undefined, above: string[]): Partial<Settings> | null {
  if (!settings || settings.forYouPlaces || settings.forYouOrder === undefined) return null;
  return {...settings, forYouPlaces: placesFrom(settings, above)};
}
/* Whether a level still holds a Home or an order of kinds kept whole, not yet kept as its changes (the hub's settings are `defaults`). */
export const unsettled = (data: string) => {const level = parsed(data), settings = level.settings ?? level.defaults; return !level.home || !!settings && !settings.forYouPlaces && settings.forYouOrder !== undefined;};
/* Whether any level in the hub is still to be kept as its changes, in one small read: settle reads everything only then. */
const WHOLE = (table: string) => `SELECT count(*) FROM ${table} WHERE hub = ?1 AND (json_type(data, '$.home') IS NULL OR (json_type(data, '$.settings.forYouOrder') IS NOT NULL AND json_type(data, '$.settings.forYouPlaces') IS NULL))`;
export const unsettledIn = async (env: Env, hub: string, data: string) => unsettled(data) || !!(await env.DB.prepare(`SELECT (${WHOLE('groups')}) + (${WHOLE('people')}) AS n`).bind(hub).first<{n: number}>())?.n;
/* The hub's Homes, each kept as its changes where it was not yet. Everything is read afresh here, and each row written only while it is
   as it was read (`AND data = ?`), so a save or the cron writing the same row meanwhile is never undone: then it is all read and worked
   out again, a few times at most. Returns the hub's data as it now is, for a save to go on from. */
export async function settle(env: Env, hub: string): Promise<string> {
  for (let round = 0; ; round++) {
    const [hubRows, groupRows, personRows] = await env.DB.batch([env.DB.prepare('SELECT data FROM hubs WHERE id = ?').bind(hub), env.DB.prepare('SELECT id, data FROM groups WHERE hub = ?').bind(hub), env.DB.prepare('SELECT id, grp, data FROM people WHERE hub = ?').bind(hub)]);
    const data = (hubRows.results[0] as {data: string}).data, writes = await settled(env, hub, data, groupRows.results as {id: string; data: string}[], personRows.results as {id: string; grp: string; data: string}[]);
    if (!writes.length) return data;
    const done = await env.DB.batch(writes.map(write => write.statement));
    if (done.every(result => result.meta.changes === 1)) return writes.find(write => write.hub)?.data ?? data;
    if (round === 2) return (await env.DB.prepare('SELECT data FROM hubs WHERE id = ?').bind(hub).first<{data: string}>())!.data;
  }
}
/* What settle writes, from the rows as read: each level not kept as its changes yet, worked out above first, before anything is written. */
async function settled(env: Env, hub: string, data: string, groupRows: {id: string; data: string}[], personRows: {id: string; grp: string; data: string}[]) {
  const top = parsed(data), groups = groupRows.map(row => ({...row, level: parsed(row.data)})), people = personRows.map(row => ({...row, level: parsed(row.data)}));
  if (!unsettled(data) && !groups.some(group => unsettled(group.data)) && !people.some(person => unsettled(person.data))) return [];
  const shares = sharesFor(sharesFrom((await sharesQuery(env, hub).all()).results)), writes: {statement: D1PreparedStatement; hub?: true; data?: string}[] = [];
  const start = START(), hubChanges = changesFrom(top, start), hubRows = homeAt(start, hubChanges), hubOrder = ordered([...PICK_ORDER], placesFrom(top.defaults, [...PICK_ORDER]));
  const above = new Map(groups.map(group => {const settings = settingsOf(top.defaults, group.level.settings), kids = settings.limit === 'kids';
    return [group.id, {rows: groupHome(group.level, hubRows, kids), base: withKids(hubRows, kids), kids, order: settings.forYouOrder ?? [], settings: group.level.settings}];}));
  for (const group of groups) {
    if (!unsettled(group.data)) continue;
    const it = above.get(group.id)!, settings = placed(group.level.settings, hubOrder);
    writes.push({statement: env.DB.prepare('UPDATE groups SET data = ? WHERE hub = ? AND id = ? AND data = ?').bind(JSON.stringify({...group.level, ...(group.level.home ? {} : {home: changesFrom(group.level, it.base, {kids: it.kids})}), ...(settings ? {settings} : {})}), hub, group.id, group.data)});
  }
  for (const person of people) {
    if (!unsettled(person.data)) continue;
    const it = above.get(person.grp), rows: Row[] = it?.rows ?? hubRows, settings = settingsOf(top.defaults, it?.settings, person.level.settings), kids = settings.limit === 'kids';
    const home: HomeChange[] = person.level.home ?? changesFrom(person.level, personBase(rows, kids), {kids, own: true, has: {trakt: !!person.level.trakt, lists: !!person.level.lists, watched: false}, shares});
    const own = placed(person.level.settings, it?.order ?? hubOrder);
    writes.push({statement: env.DB.prepare('UPDATE people SET data = ? WHERE hub = ? AND id = ? AND data = ?').bind(JSON.stringify({...person.level, home, ...(own ? {settings: own} : {})}), hub, person.id, person.data)});
  }
  const next = JSON.stringify({...top, ...(top.home ? {} : {home: hubChanges}), ...(placed(top.defaults, [...PICK_ORDER]) ? {defaults: placed(top.defaults, [...PICK_ORDER])} : {})});
  if (next !== data) writes.push({statement: env.DB.prepare('UPDATE hubs SET data = ? WHERE id = ? AND data = ?').bind(next, hub, data), hub: true, data: next});
  return writes;
}
/* The Home above a person, put together (src/data.ts, groupHome): their group's on the hub's, under the group's Kids limit with the rows
   for children. `aboves` keeps each group's for one pass over many people. */
export const homeAbove = (top: Level, group: Level | null | undefined) => groupHome(group, hubHome(top), settingsOf(top.defaults, group?.settings).limit === 'kids');
export function aboves() {
  const made = new Map<string, Row[]>();
  return (key: string, top: Level, group: Level | null | undefined) => {let rows = made.get(key); if (!rows) made.set(key, rows = homeAbove(top, group)); return rows;};
}
