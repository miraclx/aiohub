/* TEMPORARY (20 Dec 2026, learned:D-AM-2): one show's Next Up, set right where a person's own server gets it wrong.

   An app asks /Shows/NextUp with SeriesId to put one episode on a show's Play button (Plezy, browse.dart fetchItemWithOnDeck, Limit 1).
   Jellyfin answers the first episode not played after the furthest one played, in season and episode order with specials left aside
   (nextByRule). AIOMetadata's server (seen 19 Dec, as it
   says 12.1.0) answers the first episode never marked played instead: a show watched to Season 2 Episode 7, with Episode 8 under way,
   had its Play button say Season 1 Episode 3, an episode nobody had marked. The whole Next Up row and Continue Watching were right.

   So the hub passes the request on as ever and reads the show's episodes, as the person, beside it (asked as the request comes, so the
   app waits no longer). Only when the server's answer differs from the rule's does the hub answer by the rule instead. Left as the server
   gives them: answers asked with EnableRewatching (Jellyfin then goes by the date last played among played episodes; not judged here),
   and an answer that is not one of this show's numbered episodes. Each answer set right is counted by
   hub and day (stream_counts.nextup, migrations/0100) and said in one log line, with no title, id or person.

   Remove (this file, its use in front.ts, the column's writes and its test in tests/aiom.test.mjs) once AIOMetadata answers by
   Jellyfin's rule and the count has stayed at nothing for two weeks (STREAMS_KEEP): looked at by NEXTUP_UNTIL. Never kept for good:
   two places deciding what is next would disagree the day the server is right. (The column stays, as migrations only add.) */
import type {Env} from './util';
import {STREAMS_KEEP} from './servers';

export const NEXTUP_UNTIL = Date.UTC(2027, 0, 31);
interface UserData {Played?: boolean; PlaybackPositionTicks?: number; LastPlayedDate?: string}
interface Episode {Id?: string; Type?: string; SeriesId?: string; ParentIndexNumber?: number; IndexNumber?: number; UserData?: UserData}
interface List {Items?: Episode[]; TotalRecordCount?: number; StartIndex?: number}
/* What the app asked about the show, and the reads to make as the person (`episodes`: the show's episodes with their marks, without
   versions; `one`: an episode as the app asked for it, for an answer set right when the app asked for its versions). */
export interface ShowAsk {series: string; limit: number; resumable: boolean; rewatching: boolean; firstOff: boolean; episodes: string; one: ((id: string) => string) | null}
// Of the app's names, the ones that say how each episode is said (carried to the reads), and none that would make them large.
const CARRIED = /^(fields|enableimages|enableimagetypes|imagetypelimit|enableuserdata)$/, LARGE = /^(mediasources|mediastreams|path|chapters|trickplay)$/;
const MOST = 4_000_000;
const truth = (value: string | undefined) => value === undefined ? undefined : value.toLowerCase() === 'true';
/* A request for one show's Next Up (`lower`: its path in lower case), else null. `user`: the person's id on their server. */
export function showAsked(url: URL, lower: string, user: string): ShowAsk | null {
  if (lower !== '/shows/nextup') return null;
  const said = new Map<string, string>();
  for (const [name, value] of url.searchParams) said.set(name.toLowerCase(), value);
  const series = said.get('seriesid') ?? '';
  if (!/^[0-9a-f-]{32,36}$/i.test(series)) return null;
  const carried: [string, string][] = [], fields = (said.get('fields') ?? '').split(',').map(word => word.trim()).filter(Boolean);
  for (const [name, value] of url.searchParams) if (CARRIED.test(name.toLowerCase()) && name.toLowerCase() !== 'fields') carried.push([name, value]);
  const light = fields.filter(word => !LARGE.test(word.toLowerCase()));
  const episodes = `/Shows/${series}/Episodes?${new URLSearchParams([['UserId', user], ['EnableUserData', 'true'], ...(light.length ? [['Fields', light.join(',')] as [string, string]] : []), ...carried.filter(([name]) => name.toLowerCase() !== 'enableuserdata')])}`;
  const versions = light.length < fields.length;
  const one = versions ? (id: string) => `/Users/${user}/Items/${id}?${new URLSearchParams([['Fields', fields.join(',')], ...carried])}` : null;
  const limit = Number(said.get('limit'));
  return {series, limit: Number.isInteger(limit) && limit > 0 ? limit : 0, resumable: truth(said.get('enableresumable')) !== false, rewatching: truth(said.get('enablerewatching')) === true, firstOff: truth(said.get('disablefirstepisode')) === true, episodes, one};
}

const numbered = (episode: Episode | undefined): episode is Episode & {ParentIndexNumber: number; IndexNumber: number} =>
  !!episode && Number.isInteger(episode.ParentIndexNumber) && Number.isInteger(episode.IndexNumber);
const order = (episode: {ParentIndexNumber: number; IndexNumber: number}) => episode.ParentIndexNumber * 100_000 + episode.IndexNumber;
const played = (episode: Episode) => episode.UserData?.Played === true;
const going = (episode: Episode) => !played(episode) && (episode.UserData?.PlaybackPositionTicks ?? 0) > 0;
const same = (a: Episode | undefined, b: Episode | undefined) => !!a?.Id && !!b?.Id && a.Id.replace(/-/g, '').toLowerCase() === b.Id.replace(/-/g, '').toLowerCase();

/* The episode Jellyfin's rule gives, null for none (Jellyfin 10.x, read from its source: Jellyfin.Server.Implementations/Item/NextUpService.cs
   and Emby.Server.Implementations/TV/TVSeriesManager.cs, DetermineNextEpisode): the furthest episode played, by season then episode,
   specials (season 0) left aside; then the first one after it not played (with nothing played, the first episode, unless
   DisableFirstEpisode). With EnableResumable said off, a next episode already under way means no answer at all, not the one after it. */
export function nextByRule(all: Episode[], ask: Pick<ShowAsk, 'resumable' | 'firstOff'>): Episode | null {
  const listed = all.filter(numbered).filter(episode => episode.ParentIndexNumber > 0 && episode.Type !== 'Season').sort((a, b) => order(a) - order(b));
  const furthest = listed.filter(played).at(-1);
  if (!furthest && ask.firstOff) return null;
  const next = listed.slice(furthest ? listed.indexOf(furthest) + 1 : 0).find(episode => !played(episode)) ?? null;
  return next && !ask.resumable && going(next) ? null : next;
}

/* The server's answer set right (as text), or null when it stands: when it differs from the rule's (see the top). `episodes`: the show's
   episodes as the person's server gave them; `fetchOne`: reads an episode as the app asked for it (used when the app asked for versions). */
export async function setRight(text: string, episodes: string | null, ask: ShowAsk, fetchOne: (path: string) => Promise<string | null>): Promise<string | null> {
  if (ask.rewatching || !episodes || episodes.length > MOST) return null;
  let answer: List, all: List;
  try {answer = JSON.parse(text) as List; all = JSON.parse(episodes) as List;} catch {return null;}
  if (!answer || !Array.isArray(answer.Items) || !Array.isArray(all?.Items) || !all.Items.some(numbered)) return null;
  const given = answer.Items[0];
  // (An answer that is not one of this show's numbered episodes is not judged: the hub cannot tell what it is.)
  if (given && (!numbered(given) || (given.SeriesId && given.SeriesId.replace(/-/g, '').toLowerCase() !== ask.series.replace(/-/g, '').toLowerCase()))) return null;
  const next = nextByRule(all.Items, ask);
  if (next ? same(given, next) : !given) return null;
  let item: Episode | null = next;
  if (next && ask.one && next.Id) {const whole = await fetchOne(ask.one(next.Id)).catch(() => null); try {const read = whole ? JSON.parse(whole) as Episode : null; if (read && same(read, next)) item = read;} catch {/* the listed one */}}
  const items = item ? [item].slice(0, ask.limit || 1) : [];
  return JSON.stringify({...answer, Items: items, TotalRecordCount: items.length, StartIndex: 0});
}

/* One answer set right, counted by hub and day beside the streams' counts (kept as long: STREAMS_KEEP). */
export async function countSetRight(env: Env, hub: string, at = Date.now()) {
  const day = new Date(at).toISOString().slice(0, 10);
  console.log(JSON.stringify({nextup: 'set right'}));
  await env.DB.batch([
    env.DB.prepare('INSERT INTO stream_counts (hub, day, nextup) VALUES (?, ?, 1) ON CONFLICT (hub, day) DO UPDATE SET nextup = nextup + 1').bind(hub, day),
    env.DB.prepare('DELETE FROM stream_counts WHERE hub = ? AND day < ?').bind(hub, new Date(at - STREAMS_KEEP * 86_400_000).toISOString().slice(0, 10)),
  ]);
}
