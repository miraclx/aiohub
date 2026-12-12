/* TEMPORARY (the owner, 12 Dec 2026): what a person's own server says of one title, as the hub's kept sign-in for them reads it, for the
   manager to see why it marked what it did (a new show's episodes with no listed length; a season ticked whole in one go). Read by the
   manager at GET /api/__look?person=<id or exact name>&title=<part of the name> (api.ts), linked from nowhere on the site.
   The title is found among the person's own plays here (plays.title; an episode's show is plays.art), so nothing is searched for. Then,
   as them, only GETs: the show's episodes with their UserData, Continue Watching (/Users/{id}/Items/Resume) and Next Up (the row as the
   apps ask for it, and for the show alone), or a film's own UserData. Only the sign-in already kept for them is used: none is made, so
   their sign-ins' brake and the vault are untouched, and a refused one is said, not renewed. Nothing is kept, written or logged; the
   answer holds names, numbers and dates only (never an id, a token, an address or a setup).
   Remove after LOOK_UNTIL (15 Jan 2027, with __report-stops): this file, its route in api.ts ('__look'), its word in util.ts
   (API_WORDS), its stand-in answers and its test (tests/api.test.mjs, "a look at a person's own server"). Nothing is stored, so nothing
   is to be deleted. */
import type {Env} from './util';
import {MOUNT, unseal} from './util';
import {canonical} from './versions';

export const LOOK_UNTIL = Date.UTC(2027, 0, 15);
const VIA = 'upstream-aiom', WAIT = 10_000, MOST = 200, SAFE = /^[\w-]{1,80}$/;
interface Kept {base?: string; auth?: string}
interface UserData {Played?: boolean; PlayedPercentage?: number; PlaybackPositionTicks?: number; LastPlayedDate?: string; PlayCount?: number}
interface Item {Id?: string; Name?: string; Type?: string; SeriesId?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; UserData?: UserData}
const key = (id: unknown) => typeof id === 'string' ? canonical(id).toLowerCase().replace(/-/g, '') : '';
const seconds = (ticks: unknown) => typeof ticks === 'number' && Number.isFinite(ticks) ? Math.round(ticks / 1e7) : null;
const word = (text: unknown) => typeof text === 'string' ? text.slice(0, 200) : null;
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const which = (item: Item) => ({season: number(item.ParentIndexNumber), episode: number(item.IndexNumber)});
const marks = (data: UserData | undefined) => ({played: data?.Played === true, playedPercentage: number(data?.PlayedPercentage), position: seconds(data?.PlaybackPositionTicks),
  lastPlayed: word(data?.LastPlayedDate), playCount: number(data?.PlayCount)});

/* The person, by id or exact name (either case); a string says why there is no answer. */
export async function look(env: Env, hub: string, asked: string, title: string): Promise<Record<string, unknown> | string> {
  if (!asked || !title) return 'Say whose (person) and which title (title).';
  const people = (await env.DB.prepare("SELECT p.id, p.name, p.jf, s.value, m.value AS via FROM people p LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'upstream' LEFT JOIN secrets m ON m.hub = p.hub AND m.owner = p.id AND m.kind = ?3 WHERE p.hub = ?1 AND (p.id = ?2 OR lower(p.name) = lower(?2)) LIMIT 2")
    .bind(hub, asked, VIA).all<{id: string; name: string; jf: string; value: string | null; via: string | null}>()).results;
  if (people.length !== 1) return people.length ? 'More than one person goes by that name: use their id.' : 'No one in this hub by that id or name.';
  const [who] = people;
  // The newest of their plays named just that (either case), else the newest whose name holds it: an episode's show (its id is the
  // play's `art`), or a film. Other names it matched are said, by name ("War" also finds "Star Wars").
  const like = `%${title.replace(/[\\%_]/g, char => `\\${char}`)}%`, plays = (await env.DB.prepare("SELECT title, item, art, detail LIKE 'Season %' AS episode FROM plays WHERE hub = ?1 AND person = ?2 AND title LIKE ?3 ESCAPE '\\' ORDER BY updated DESC LIMIT ?4")
    .bind(hub, who.id, like, MOST).all<{title: string; item: string; art: string; episode: number}>()).results;
  const usable = plays.filter(play => play.episode ? SAFE.test(play.art) : SAFE.test(play.item)), found = usable.find(play => play.title.toLowerCase() === title.toLowerCase()) ?? usable[0];
  if (!found) return `Nothing ${who.name} played here is called that.`;
  const others = [...new Set(plays.map(play => play.title))].filter(name => name !== found.title);
  const kind: 'show' | 'film' = found.episode ? 'show' : 'film', id = found.episode ? found.art : found.item;
  const base = {person: who.name, title: found.title, kind, ...(others.length ? {others} : {})};
  // Their kept sign-in, as their apps' seat uses it (front.ts, seatOf), never a new one.
  const where = who.via ? VIA : 'upstream', kept = await unseal<Kept>(env, `${hub}/${who.id}/${where}`, who.via ?? who.value);
  const auth = kept?.auth ? JSON.parse(kept.auth) as {AccessToken?: string; User?: {Id?: string}} : null;
  if (!auth?.AccessToken || !auth.User?.Id) return {...base, server: where === VIA ? 'their own' : 'AIOStreams', signedIn: false};
  const server = kept!.base ?? env.UP_ORIGIN + MOUNT, user = auth.User.Id, head = {accept: 'application/json', authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${who.jf}", Version="1", Token="${auth.AccessToken}"`};
  const statuses: Record<string, number> = {};
  const ask = async <T>(name: string, path: string): Promise<T | null> => {
    const got = await fetch(`${server}${path}`, {headers: head, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
    statuses[name] = got?.status ?? 0;
    if (!got?.ok) {await got?.body?.cancel(); return null;}
    return await got.json().catch(() => null) as T | null;
  };
  const query = (fields: Record<string, string>) => new URLSearchParams({UserId: user, EnableUserData: 'true', ...fields}).toString();
  const mine = (item: Item) => kind === 'show' ? key(item.SeriesId) === key(id) : key(item.Id) === key(id);
  const [listed, resume, row, show] = await Promise.all([
    kind === 'show' ? ask<{Items?: Item[]}>('episodes', `/Shows/${encodeURIComponent(id)}/Episodes?${query({})}`) : ask<Item>('film', `/Users/${encodeURIComponent(user)}/Items/${encodeURIComponent(id)}`),
    ask<{Items?: Item[]}>('continueWatching', `/Users/${encodeURIComponent(user)}/Items/Resume?${new URLSearchParams({Limit: String(MOST), IncludeItemTypes: 'Movie,Episode', EnableUserData: 'true'})}`),
    ask<{Items?: Item[]}>('nextUp', `/Shows/NextUp?${query({Limit: String(MOST)})}`),
    kind === 'show' ? ask<{Items?: Item[]}>('nextUpForShow', `/Shows/NextUp?${query({SeriesId: id})}`) : Promise.resolve(null)]);
  const answer: Record<string, unknown> = {...base, server: where === VIA ? 'their own' : 'AIOStreams', signedIn: true, asked: statuses};
  if (Object.values(statuses).every(status => status === 401)) return {...answer, refused: true};
  const placed = (list: {Items?: Item[]} | null) => Array.isArray(list?.Items) ? list!.Items : null;
  if (kind === 'show') {
    const episodes = placed(listed as {Items?: Item[]} | null);
    answer.show = word(episodes?.find(item => item.SeriesName)?.SeriesName) ?? found.title;
    answer.episodes = episodes?.map(item => ({...which(item), name: word(item.Name), runTime: seconds(item.RunTimeTicks), ...marks(item.UserData)}))
      .sort((a, b) => (a.season ?? -1) - (b.season ?? -1) || (a.episode ?? -1) - (b.episode ?? -1)) ?? null;
  } else answer.film = listed ? {name: word((listed as Item).Name), runTime: seconds((listed as Item).RunTimeTicks), ...marks((listed as Item).UserData)} : null;
  const resumed = placed(resume), nextRow = placed(row), nextShow = placed(show);
  answer.continueWatching = resumed && {listed: resumed.length, at: resumed.map((item, n) => ({item, n})).filter(({item}) => mine(item)).map(({item, n}) => ({place: n + 1, ...which(item), name: word(item.Name), runTime: seconds(item.RunTimeTicks), ...marks(item.UserData)}))};
  answer.nextUp = nextRow && {listed: nextRow.length, at: nextRow.map((item, n) => ({item, n})).filter(({item}) => mine(item)).map(({item, n}) => ({place: n + 1, ...which(item), name: word(item.Name)}))};
  if (kind === 'show') answer.nextUpForShow = nextShow && nextShow.filter(mine).map(item => ({...which(item), name: word(item.Name)}));
  return answer;
}
