/* The rows the player puts first on a person's Home, from the three lists their server keeps: Continue Watching, Next Up and
   Upcoming (learned:D-HM-4; the apps can show Next Up inside Continue Watching, a setting in Odin; Upcoming is its own row): the player makes them
   itself, from what their own server holds, so the hub cannot arrange them, only show them. Read when a person's Home opens on the site and when
   the entry is opened (src/home.tsx, AppRow), as that person, with the sign-in the hub keeps for them as their apps' seat uses it (front.ts, seatOf):
   none is made, so their sign-ins' brake and the vault are untouched, and a refused one is said, not renewed. Three GETs, the lists as
   the apps ask for them (/Users/{id}/Items/Resume, /Shows/NextUp and /Shows/Upcoming, LISTED each); nothing is kept, written or logged. A list
   their server didn't give just then (no answer in WAIT, refused, or anything but JSON) is the copy their apps' own asks left of it, if
   one may still stand in (kept.ts, keptLists), where they got to brought up to the hub's own record, and said with when it was asked
   for (`kept`), so the site never shows an old list as today's. The answer
   holds each title's name, which episode, how far in, the day it comes out (Upcoming), and the id of its picture (a show's for an episode, as Activity draws it):
   never a token, an address or a setup. Whose: a person's own, or the manager's for anyone in their hub (api.ts, 'firstrows'). */
import type {Env} from './util';
import {MOUNT, unseal} from './util';
import {keptLists} from './kept';
import type {SiteList} from './kept';

export const VIA = 'upstream-aiom';
// How long a read may take, and how many of each row are asked for: as many as the apps ask for (tests/aiom.test.mjs, pagesOf).
const WAIT = 10_000, LISTED = 20, SAFE = /^[\w-]{1,80}$/;
interface Kept {base?: string; auth?: string}
export interface Item {Id?: string; Name?: string; Type?: string; SeriesId?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; PremiereDate?: string;
  UserData?: {Played?: boolean; PlayedPercentage?: number; PlaybackPositionTicks?: number; LastPlayedDate?: string; PlayCount?: number}}
export interface Person {id: string; name: string; jf: string; value: string | null; via: string | null}
// A person of the hub with the sign-ins kept for them, by any condition on `p` (look.ts: by id or name; here: by id).
export const personQuery = (where: string) => `SELECT p.id, p.name, p.jf, s.value, m.value AS via FROM people p LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'upstream'
  LEFT JOIN secrets m ON m.hub = p.hub AND m.owner = p.id AND m.kind = '${VIA}' WHERE p.hub = ?1 AND (${where}) LIMIT 2`;
/* Their server as their apps reach it (`where`: their own AIOMetadata, or AIOStreams before it), read as them. `ask` gets one GET's
   answer, or null, noting its status under `name`. No sign-in kept: `ask` is undefined. */
export interface Seat {where: 'their own' | 'AIOStreams'; user?: string; ask?: <T>(name: string, path: string) => Promise<T | null>; statuses: Record<string, number>}
export async function seatOf(env: Env, hub: string, who: Person): Promise<Seat> {
  const kind = who.via ? VIA : 'upstream', where = who.via ? 'their own' : 'AIOStreams', statuses: Record<string, number> = {};
  const kept = await unseal<Kept>(env, `${hub}/${who.id}/${kind}`, who.via ?? who.value);
  const auth = kept?.auth ? JSON.parse(kept.auth) as {AccessToken?: string; User?: {Id?: string}} : null;
  if (!auth?.AccessToken || !auth.User?.Id) return {where, statuses};
  const server = kept!.base ?? env.UP_ORIGIN + MOUNT, head = {accept: 'application/json', authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${who.jf}", Version="1", Token="${auth.AccessToken}"`};
  const ask = async <T>(name: string, path: string): Promise<T | null> => {
    const got = await fetch(`${server}${path}`, {headers: head, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
    statuses[name] = got?.status ?? 0;
    if (!got?.ok) {await got?.body?.cancel(); return null;}
    return await got.json().catch(() => null) as T | null;
  };
  return {where, user: auth.User.Id, ask, statuses};
}

/* One title of a row: its name (an episode's show), which episode and its own name, how far in (seconds) and how long, the day it
   comes out (`out`, YYYY-MM-DD, from its PremiereDate: for Upcoming), and its picture's id. */
export interface Shown {name: string; season?: number; episode?: number; title?: string; at?: number; runTime?: number; out?: string; art?: string}
/* `signedIn` false: no sign-in kept for them, so nothing could be read. `refused`: their server turned the kept one away. A row that
   could not be read is null (one refused or failed alone), else what it holds, in its own order. */
/* `kept`: a list shown from its copy, and when that was asked for (milliseconds), its own read having failed. */
export type AppList = 'continueWatching' | 'nextUp' | 'upcoming';
export interface AppRows {signedIn: boolean; refused?: true; continueWatching: Shown[] | null; nextUp: Shown[] | null; upcoming: Shown[] | null; kept?: Partial<Record<AppList, number>>}
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined;
function shown(item: Item, dated = false): Shown | null {
  const episode = item.Type === 'Episode', name = text(episode ? item.SeriesName : item.Name) ?? text(item.Name);
  if (!name) return null;
  const at = number(item.UserData?.PlaybackPositionTicks), length = number(item.RunTimeTicks), out = dated ? /^\d{4}-\d{2}-\d{2}/.exec(text(item.PremiereDate) ?? '')?.[0] : undefined, art = [episode ? item.SeriesId : undefined, item.Id].find(id => typeof id === 'string' && SAFE.test(id));
  return {name, ...(episode ? {season: number(item.ParentIndexNumber), episode: number(item.IndexNumber), title: text(item.Name)} : {}),
    ...(at ? {at: Math.round(at / 1e7)} : {}), ...(length ? {runTime: Math.round(length / 1e7)} : {}), ...(out ? {out} : {}), ...(art ? {art} : {})};
}
/* null: nobody in this hub by that id. */
export async function appRows(env: Env, hub: string, person: string): Promise<AppRows | null> {
  const found = (await env.DB.prepare(personQuery('p.id = ?2')).bind(hub, person).all<Person>()).results;
  if (found.length !== 1) return null;
  const seat = await seatOf(env, hub, found[0]);
  if (!seat.ask) return {signedIn: false, continueWatching: null, nextUp: null, upcoming: null};
  const user = encodeURIComponent(seat.user!);
  const [resume, next, soon] = await Promise.all([
    seat.ask<{Items?: Item[]}>('continueWatching', `/Users/${user}/Items/Resume?${new URLSearchParams({Limit: String(LISTED), IncludeItemTypes: 'Movie,Episode', EnableUserData: 'true'})}`),
    seat.ask<{Items?: Item[]}>('nextUp', `/Shows/NextUp?${new URLSearchParams({UserId: seat.user!, Limit: String(LISTED), EnableUserData: 'true'})}`),
    seat.ask<{Items?: Item[]}>('upcoming', `/Shows/Upcoming?${new URLSearchParams({UserId: seat.user!, Limit: String(LISTED), EnableUserData: 'true'})}`)]);
  const listOf = (got: {Items?: Item[]} | null, dated = false) => Array.isArray(got?.Items) ? got!.Items.map(item => shown(item, dated)).filter((item): item is Shown => !!item) : null;
  const lists: Record<AppList, Shown[] | null> = {continueWatching: listOf(resume), nextUp: listOf(next), upcoming: listOf(soon, true)}, kept: Partial<Record<AppList, number>> = {};
  // A list not read stands in from its copy. One the hub heard finished since (resumed: watched, at the start) is no longer under way.
  if (Object.values(lists).some(list => !list)) {
    const copies = await keptLists(env, hub, person).catch(() => ({} as Partial<Record<SiteList, {body: string; at: number}>>));
    for (const [id, from] of [['continueWatching', 'resume'], ['nextUp', 'nextup'], ['upcoming', 'upcoming']] as const) {
      const copy = copies[from]; if (lists[id] || !copy) continue;
      let page: {Items?: Item[]} | null = null; try {page = JSON.parse(copy.body);} catch {continue;}
      if (!Array.isArray(page?.Items)) continue;
      const left = from === 'upcoming' ? page : {Items: page.Items.filter(item => !(item?.UserData?.Played && !item.UserData.PlaybackPositionTicks))};
      lists[id] = listOf(left, from === 'upcoming'); kept[id] = copy.at;
    }
  }
  return {signedIn: true, ...(Object.values(seat.statuses).every(status => status === 401) ? {refused: true as const} : {}), ...lists, ...(Object.keys(kept).length ? {kept} : {})};
}
