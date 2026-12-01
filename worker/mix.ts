/* How the two Recommended rows put their sources together (recs.ts), by one rule with or without a content limit:
   - The hub's own list (worked out once a day from what the person watched or downloaded) takes TMDB's recommendations for
     each of their latest titles. A title more of those titles suggest comes first; titles suggested as often keep the order
     of a title from each list in turn, the newest watched first (`blended`).
   - With Trakt connected, Trakt's own recommendations and the hub's list are one row (`mixed`): first the titles both suggest,
     in Trakt's order; then one from Trakt, one from the hub's list, and so on, each title once.
   Both are about order only: what is left out (anything watched, downloaded or on a watchlist) is left out before, and the
   content limit and the turn of the first page (turn.ts) come after, where every row is handed over (rows.ts).
   No module is imported here (a type is not), so the tests read these as they are. */
import type {Item} from './rows';

/* Every id a title goes by: its own (an IMDb id, or tmdb:<id>), and its type with its TMDB id (rows.ts, keysOf, the same rule). */
const keys = (item: Item) => [item.id, ...(item.tmdb ? [`${item.type}:${item.tmdb}`] : [])];
/* The hub's own list from each title's recommendations (`from`, newest watched first; each already less what is left out): the
   first `deep` of each, a title more of them suggest first, ties in turn order, `most` at most. */
export function blended(from: Item[][], most: number, deep = 20): Item[] {
  const order: Item[] = [], at = new Map<string, number>(), count = new Map<string, number>();
  for (let n = 0; n < deep; n++) for (const list of from) {
    const item = list[n];
    if (!item || list.slice(0, n).some(before => before.id === item.id)) continue;
    count.set(item.id, (count.get(item.id) ?? 0) + 1);
    if (!at.has(item.id)) {at.set(item.id, order.length); order.push(item);}
  }
  // A stable sort: titles suggested as often stay in turn order.
  return [...order].sort((a, b) => count.get(b.id)! - count.get(a.id)! || at.get(a.id)! - at.get(b.id)!).slice(0, most);
}
/* Trakt's own recommendations (`theirs`) and the hub's list (`ours`) as one: what both suggest first, in Trakt's order, then one of
   each in turn. A title is the same title in both when any id matches (Trakt names it by its IMDb id, the hub by TMDB's). */
export function mixed(theirs: Item[], ours: Item[]): Item[] {
  const out: Item[] = [], had = new Set<string>(), inOurs = new Set(ours.flatMap(keys));
  const taken = (item: Item) => keys(item).some(key => had.has(key));
  const add = (item: Item | undefined) => {if (!item || taken(item)) return; for (const key of keys(item)) had.add(key); out.push(item);};
  for (const item of theirs) if (keys(item).some(key => inOurs.has(key))) add(item);
  const left = theirs.filter(item => !taken(item)), rest = ours.filter(item => !taken(item));
  for (let n = 0; n < Math.max(left.length, rest.length); n++) {add(left[n]); add(rest[n]);}
  return out;
}
