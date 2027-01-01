/* Home freshness: the first page of a row with no order of its own to keep shows a different part of itself four times a day.
   Those rows are Recommended Movies, Recommended Shows and For you's "Because you watched, downloaded or saved" rows (rows.ts,
   turns). Nothing is added or taken out: the page's titles go round in three blocks (seven, seven and six on a full page),
   each in its own order, so a different block leads in each six hours of the day (UTC), and which one leads differs by hub,
   person and row. Only the first page turns, so no title moves to another page, and it turns after the content limit, so it
   never brings back what that left out. Every other row keeps its own order: Up Next, New for you, Recently Watched, the
   Watchlist, their lists, a Top 10, a series, Pick back up, and every row AIOMetadata makes itself. A row shown shuffled
   (shuffled, below) takes the day's order instead, and does not turn.
   Their setup keeps Recommended 15 minutes and a For you place not at all (rows.ts, setupTtl: it asks at every open), so the turn
   goes by the six hours, never by the open, and a row looks the same from one open to the next. Nothing here is read or kept: the
   time and who it is are all it needs.
   No module is imported here (a type is not), so the tests read these as they are. */
import type {Env} from './util';

const PART = 6 * 3600, BLOCK = 7, BLOCKS = 3, FULL = 20, FEWEST = 6;
/* A number for a text, the same every time (FNV-1a, 32 bits): which block leads, by hub, person and row. */
export function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash;
}
/* What a row is known by for its turn: its hub, its person, and the row (a type with it, as both Recommended rows are `recommended`). */
export const turnKey = (hub: string, person: string, type: string, id: string) => `${hub}\n${person}\n${type}/${id}`;
/* Where a first page of `length` titles starts at `time` (seconds): blocks of seven on a full page; on a shorter one a third of
   it, so three blocks still fit; and not at all under six titles. */
export function startOf(length: number, key: string, time: number): number {
  if (length < FEWEST) return 0;
  const block = length >= FULL ? BLOCK : Math.min(BLOCK, Math.floor(length / BLOCKS));
  return block * ((Math.floor(time / PART) + hashOf(key) % BLOCKS) % BLOCKS);
}
/* The page as it is shown at `time`: from its start to its end, then what came before the start. null: as it is. */
export function turned<T>(page: T[], key: string, time: number | null): T[] {
  const start = time === null ? 0 : startOf(page.length, key, time);
  return start ? [...page.slice(start), ...page.slice(0, start)] : page;
}
/* The time a page turns by: now. Only in the local test run (TEST_WHERE, util.ts) is it the request's own x-test-ago (seconds
   ago, as with a playback report: front.ts, whenOf), so the tests can play through a day; there, without that header, nothing
   turns, so every other test reads a row in its own order. A real site never reads the header. */
export function turnTime(env: Env, ago: string | null): number | null {
  const time = Math.floor(Date.now() / 1000);
  if (env.TEST_WHERE !== '1') return time;
  return ago !== null && /^-?\d{1,12}$/.test(ago.trim()) ? time - Number(ago) : null;
}
/* The hash's bits stirred (murmur3's last step): FNV-1a alone stirs a text's last characters into its low bits only, so
   ids that differ only at the end (tt9000240, tt9000241) kept their places side by side in a shuffle, about 13 such pairs in 45
   titles where chance gives 2, and some days came out in the day before's order (1 Jan 2027). */
const mixed = (hash: number) => {hash ^= hash >>> 16; hash = Math.imul(hash, 0x85ebca6b); hash ^= hash >>> 13; hash = Math.imul(hash, 0xc2b2ae35); return (hash ^ hash >>> 16) >>> 0;};
/* A row the hub serves, shown shuffled on the Home it is on (learned:D-RW-2; rows.ts, SHUFFLED): the whole row in an order of its own
   for the day (UTC), by hub, person and row, the same at every page and every read that day, so no title moves between pages within
   it; a new order the next day. Each title's place is a number made of the day, the row and its id, so a title added to the row
   falls in among the rest. */
export function shuffled<T extends {id: string}>(items: T[], key: string, time: number): T[] {
  const day = Math.floor(time / 86400), place = new Map(items.map(item => [item.id, mixed(hashOf(`${day}\n${key}\n${item.id}`))]));
  return [...items].sort((a, b) => place.get(a.id)! - place.get(b.id)! || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
