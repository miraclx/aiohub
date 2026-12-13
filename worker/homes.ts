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
import {PICK_ORDER, START, changesFrom, groupHome, homeAt, hubHome, ordered, placesFrom, settingsOf, sharesFor, withKids} from '../src/data';
import type {HomeChange, Kept, Row, Settings} from '../src/data';
import {sharesFrom, sharesQuery} from './shared';

export type Level = Kept & {settings?: Partial<Settings>; defaults?: Partial<Settings>; trakt?: boolean; lists?: boolean};
const parsed = (data: string) => JSON.parse(data) as Level & Record<string, unknown>;
/* A level's settings with its order of kinds kept as places, where it still has the whole order it kept before. */
function placed(settings: Partial<Settings> | undefined, above: string[]): Partial<Settings> | null {
  if (!settings || settings.forYouPlaces || settings.forYouOrder === undefined) return null;
  return {...settings, forYouPlaces: placesFrom(settings, above)};
}
/* The hub's Homes, each kept as its changes where it was not yet. Returns the hub's data as it now is, for a save to go on from. */
export async function settle(env: Env, hub: string, data: string): Promise<string> {
  const top = parsed(data);
  const [groupRows, personRows] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM groups WHERE hub = ?').bind(hub), env.DB.prepare('SELECT id, grp, data FROM people WHERE hub = ?').bind(hub)]);
  const groups = (groupRows.results as {id: string; data: string}[]).map(row => ({id: row.id, data: parsed(row.data)}));
  const people = (personRows.results as {id: string; grp: string; data: string}[]).map(row => ({id: row.id, grp: row.grp, data: parsed(row.data)}));
  const due = (level: Level, settings?: Partial<Settings>) => !level.home || !!settings && !settings.forYouPlaces && settings.forYouOrder !== undefined;
  if (!due(top, top.defaults) && !groups.some(group => due(group.data, group.data.settings)) && !people.some(person => due(person.data, person.data.settings))) return data;
  const shares = sharesFor(sharesFrom((await sharesQuery(env, hub).all()).results)), writes: D1PreparedStatement[] = [];
  // Everything is worked out from the Homes as they are read now, above first, before anything is written.
  const start = START(), hubChanges = changesFrom(top, start), hubRows = homeAt(start, hubChanges), hubOrder = ordered([...PICK_ORDER], placesFrom(top.defaults, [...PICK_ORDER]));
  const above = new Map(groups.map(group => {const settings = settingsOf(top.defaults, group.data.settings), kids = settings.limit === 'kids';
    return [group.id, {rows: groupHome(group.data, hubRows, kids), base: withKids(hubRows, kids), kids, order: settings.forYouOrder ?? [], settings: group.data.settings}];}));
  const next = {...top, ...(top.home ? {} : {home: hubChanges}), ...(placed(top.defaults, [...PICK_ORDER]) ? {defaults: placed(top.defaults, [...PICK_ORDER])} : {})};
  for (const group of groups) {
    const it = above.get(group.id)!, settings = placed(group.data.settings, hubOrder);
    if (!due(group.data, group.data.settings)) continue;
    writes.push(env.DB.prepare('UPDATE groups SET data = ? WHERE hub = ? AND id = ?').bind(JSON.stringify({...group.data, ...(group.data.home ? {} : {home: changesFrom(group.data, it.base, {kids: it.kids})}), ...(settings ? {settings} : {})}), hub, group.id));
  }
  for (const person of people) {
    if (!due(person.data, person.data.settings)) continue;
    const it = above.get(person.grp), rows: Row[] = it?.rows ?? hubRows, settings = settingsOf(top.defaults, it?.settings, person.data.settings), kids = settings.limit === 'kids';
    const home: HomeChange[] = person.data.home ?? changesFrom(person.data, withKids(rows, kids), {kids, own: true, has: {trakt: !!person.data.trakt, lists: !!person.data.lists, watched: false}, shares});
    const own = placed(person.data.settings, it?.order ?? hubOrder);
    writes.push(env.DB.prepare('UPDATE people SET data = ? WHERE hub = ? AND id = ?').bind(JSON.stringify({...person.data, home, ...(own ? {settings: own} : {})}), hub, person.id));
  }
  const out = JSON.stringify(next);
  if (out !== data) writes.push(env.DB.prepare('UPDATE hubs SET data = ? WHERE id = ?').bind(out, hub));
  if (writes.length) await env.DB.batch(writes);
  return out;
}
/* The Home above a person, put together (src/data.ts, groupHome): their group's on the hub's, under the group's Kids limit with the rows
   for children. `aboves` keeps each group's for one pass over many people. */
export const homeAbove = (top: Level, group: Level | null | undefined) => groupHome(group, hubHome(top), settingsOf(top.defaults, group?.settings).limit === 'kids');
export function aboves() {
  const made = new Map<string, Row[]>();
  return (key: string, top: Level, group: Level | null | undefined) => {let rows = made.get(key); if (!rows) made.set(key, rows = homeAbove(top, group)); return rows;};
}
