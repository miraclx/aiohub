/* The two rows the player puts first on a person's Home, Continue Watching and Next Up (learned:D-HM-4): the player makes them
   itself, from what their own server holds, so the hub cannot arrange them, only show them. Read when someone opens one on the site
   (src/home.tsx, AppRows), as that person, with the sign-in the hub keeps for them as their apps' seat uses it (front.ts, seatOf):
   none is made, so their sign-ins' brake and the vault are untouched, and a refused one is said, not renewed. Two GETs, the rows as
   the apps ask for them (/Users/{id}/Items/Resume and /Shows/NextUp, LISTED each); nothing is kept, written or logged. The answer
   holds each title's name, which episode, how far in, and the id of its picture (a show's for an episode, as Activity draws it):
   never a token, an address or a setup. Whose: a person's own, or the manager's for anyone in their hub (api.ts, 'firstrows'). */
import type {Env} from './util';
import {MOUNT, unseal} from './util';

export const VIA = 'upstream-aiom';
// How long a read may take, and how many of each row are asked for: as many as the apps ask for (tests/aiom.test.mjs, pagesOf).
const WAIT = 10_000, LISTED = 20, SAFE = /^[\w-]{1,80}$/;
interface Kept {base?: string; auth?: string}
export interface Item {Id?: string; Name?: string; Type?: string; SeriesId?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number;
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

/* One title of a row: its name (an episode's show), which episode and its own name, how far in (seconds) and how long, and its picture's id. */
export interface Shown {name: string; season?: number; episode?: number; title?: string; at?: number; runTime?: number; art?: string}
/* `signedIn` false: no sign-in kept for them, so nothing could be read. `refused`: their server turned the kept one away. A row that
   could not be read is null (one refused or failed alone), else what it holds, in its own order. */
export interface AppRows {signedIn: boolean; refused?: true; continueWatching: Shown[] | null; nextUp: Shown[] | null}
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : undefined;
function shown(item: Item): Shown | null {
  const episode = item.Type === 'Episode', name = text(episode ? item.SeriesName : item.Name) ?? text(item.Name);
  if (!name) return null;
  const at = number(item.UserData?.PlaybackPositionTicks), length = number(item.RunTimeTicks), art = [episode ? item.SeriesId : undefined, item.Id].find(id => typeof id === 'string' && SAFE.test(id));
  return {name, ...(episode ? {season: number(item.ParentIndexNumber), episode: number(item.IndexNumber), title: text(item.Name)} : {}),
    ...(at ? {at: Math.round(at / 1e7)} : {}), ...(length ? {runTime: Math.round(length / 1e7)} : {}), ...(art ? {art} : {})};
}
/* null: nobody in this hub by that id. */
export async function appRows(env: Env, hub: string, person: string): Promise<AppRows | null> {
  const found = (await env.DB.prepare(personQuery('p.id = ?2')).bind(hub, person).all<Person>()).results;
  if (found.length !== 1) return null;
  const seat = await seatOf(env, hub, found[0]);
  if (!seat.ask) return {signedIn: false, continueWatching: null, nextUp: null};
  const user = encodeURIComponent(seat.user!);
  const [resume, next] = await Promise.all([
    seat.ask<{Items?: Item[]}>('continueWatching', `/Users/${user}/Items/Resume?${new URLSearchParams({Limit: String(LISTED), IncludeItemTypes: 'Movie,Episode', EnableUserData: 'true'})}`),
    seat.ask<{Items?: Item[]}>('nextUp', `/Shows/NextUp?${new URLSearchParams({UserId: seat.user!, Limit: String(LISTED), EnableUserData: 'true'})}`)]);
  const listOf = (got: {Items?: Item[]} | null) => Array.isArray(got?.Items) ? got!.Items.map(shown).filter((item): item is Shown => !!item) : null;
  return {signedIn: true, ...(Object.values(seat.statuses).every(status => status === 401) ? {refused: true as const} : {}), continueWatching: listOf(resume), nextUp: listOf(next)};
}
