/* What a service's folder opens with: one list from several, for a service, a country and a kind (services.ts asks for them and
   keeps the answer). score = the sum, over the lists a title is in, of weight / (20 + its place there):
   - the service's own Top 10 in the country (FlixPatrol's): 2. Where the country has none, the world's, those on the service here: 1.
   - popular: the most popular on it (TMDB, part of the subscription), rated 6 or more by enough people: 1
   - fresh: the same among what is new, films of two years and shows first aired within five: 1
   - trending: TMDB's week, its first hundred, counted only for a title another list has: 1
   Left out: what has no picture; talk, news and soap in what is popular or new (a Top 10's is as it comes); reality, but on a service
   that is for it (`reality`); and a Top 10's title older than sixty days that TMDB does not place on the service there (charts name a
   few wrongly). What nobody could say of a title never leaves it out.
   This is the formula measured against the rest on 2026-12-03 (JustWatch's weekly lists, sixteen days of charts) and its answers of
   that day are pinned (tests/service-blends.json).
   A genre's folder (themed, below) is the same sum over two lists. No module is imported here (a type is not), so the tests read it
   as it is. */
export type Kind = 'movie' | 'series';
// `ok`: has a picture, is not adult, and (a show) is not talk, news or soap.
export interface Leg {id: number; t: string; g: number[]; ok: boolean}
export interface Charted {id: number; t: string; d: string}
/* What TMDB says of a title of a chart no list here has: the day it came out, its genres, and who has it as part of a subscription there. */
export interface Placed {d: string; g: number[]; on: number[]}
export interface Legs {
  kind: Kind; day: string; reality: boolean; has: number[];
  // null: no answer. `chart` and `world` in their own order, the others' first pages.
  chart: Charted[] | null; world: Charted[] | null; popular: Leg[] | null; fresh: Leg[] | null; trending: number[] | null;
  placed: (id: number) => Placed | undefined;
}
const K = 20, DEEP = 40, TRENDING = 100, MOST = 60, OLD = 60, REALITY = 10764, TALK = [10767, 10763, 10766];
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const isOld = (d: string, day: string) => !(days(d, day) <= OLD);
const once = <T extends {id: number}>(list: T[]): T[] => {const had = new Set<number>(); return list.filter(item => !had.has(item.id) && had.add(item.id));};
/* A title of TMDB's search, as a leg takes it. `out`: genres it may not have (a genre's search says its own in what it asks). */
export const legOf = (kind: Kind, item: {id?: number; title?: string; name?: string; adult?: boolean; poster_path?: string | null; genre_ids?: number[]}, out = kind === 'series' ? TALK : []): Leg => {
  const g = (item.genre_ids ?? []).map(Number);
  return {id: Number(item.id) || 0, t: String(item.title ?? item.name ?? '').slice(0, 120), g, ok: !item.adult && !!item.poster_path && !g.some(one => out.includes(one))};
};
/* The sum, over lists, of weight / (K + place): best first. (In the lists' order: titles that come out even stay as they are first
   named.) */
function summed(lists: [number[], number][]): number[] {
  const score = new Map<number, number>();
  for (const [ids, worth] of lists) ids.forEach((id, n) => score.set(id, (score.get(id) ?? 0) + worth / (K + n + 1)));
  return [...score].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
/* The Top 10's titles something is still to be asked of: one no list has, that is old (is it there at all?) or a show (is it reality?). */
export function unsure({kind, day, reality, chart, popular, fresh}: Pick<Legs, 'kind' | 'day' | 'reality' | 'chart' | 'popular' | 'fresh'>): Charted[] {
  const known = new Set([...popular ?? [], ...fresh ?? []].map(item => item.id));
  return once(chart ?? []).filter(item => !known.has(item.id) && ((kind === 'series' && !reality) || isOld(item.d, day)));
}
/* The sixty, best first, or null with neither a Top 10 nor what is popular to go on. */
export function blend(of: Legs): {id: number; t: string}[] | null {
  const raw = new Map([...of.fresh ?? [], ...of.popular ?? []].map(item => [item.id, item]));
  const take = (list: Leg[] | null) => once(list ?? []).slice(0, DEEP).filter(item => item.ok), popular = take(of.popular), fresh = take(of.fresh), held = new Set([...popular, ...fresh].map(item => item.id));
  let chart = once(of.chart ?? []), weight = 2;
  if (!chart.length) {chart = once(of.world ?? []).filter(item => held.has(item.id)); weight = 1;}
  chart = chart.filter(item => {const at = raw.has(item.id) ? undefined : of.placed(item.id); return !at || at.on.some(one => of.has.includes(one)) || !isOld(at.d || item.d, of.day);});
  if (!chart.length && !of.popular?.length) return null;
  const among = new Set([...held, ...chart.map(item => item.id)]), trending = [...new Set(of.trending ?? [])].slice(0, TRENDING).filter(id => among.has(id));
  const real = (id: number) => of.kind === 'series' && !of.reality && (raw.get(id)?.g ?? of.placed(id)?.g ?? []).includes(REALITY);
  const name = new Map<number, string>([...chart, ...popular, ...fresh].map(item => [item.id, item.t])), ids = (list: number[]) => list.filter(id => !real(id));
  return summed([[ids(chart.map(item => item.id)), weight], [ids(popular.map(item => item.id)), 1], [ids(fresh.map(item => item.id)), 1], [ids(trending), 1]]).slice(0, MOST).map(id => ({id, t: name.get(id) ?? ''}));
}
/* What a genre's folder opens with: today's list counted twice, its first LISTED, and TMDB's most popular of the genre or theme,
   rated 6 or more, once, its first THEMED (in what it asks: services.ts). Either alone when the other has nothing. This is the
   genres study's (2026-12-04: today's list and a TMDB search for the theme, against public lists found by rule, each alone and other
   weights, judged on held-out folders by Wikipedia's own categories and a blind look), pinned on its saved answers
   (tests/genre-blends.json). Twice keeps today's first twenty within the first forty, and less of what is new above it. */
const LISTED = 100, THEMED = 60;
export const themed = (list: number[], theme: number[]): number[] => summed([[[...new Set(list)].slice(0, LISTED), 2], [[...new Set(theme)].slice(0, THEMED), 1]]);
/* A kind's titles as its folder has them: the sixty, then today's list without those. */
export const followed = <T extends {id: number}>(first: T[], list: T[]): T[] => once([...first, ...list]);
/* Films and shows in turn, one of each, the rest of the longer after. */
export function inTurns<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  for (let n = 0; n < Math.max(a.length, b.length); n++) out.push(...a.slice(n, n + 1), ...b.slice(n, n + 1));
  return out;
}
