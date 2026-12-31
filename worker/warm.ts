/* The next episode's versions, asked for ahead (owner, 31 Dec: learned:D-AD-7). When an episode ends, the app asks for the next one's
   versions, and AIOStreams takes 4 to 10 seconds to gather them from its sources the first time; Nuvio on a TV gives up after 3 and shows
   the versions list instead of playing on. Asked again within about two and a half minutes, the same lookup takes well under a second,
   as AIOStreams' sources keep what they found that long, and no longer (learned:L-AD-01). So as an episode nears its end the hub makes
   the lookup the app is about to make, as the person, and the app's own finds it ready.
   - When: a report of the episode playing (never paused) with WARM_LEAD seconds or less of it left, among those the hub notes (front.ts,
     note: once a minute), so 60 to 120 seconds before the end; the app asks a few seconds after the end (learned:L-AD-01), within the
     time the answer is kept. Earlier (at 90%, about three minutes before the end on a half-hour episode, five on an hour's) would be
     gone by then more often than not.
   - What: the next episode as the person's own server lists it, the next in its season or the first of the next season, never one not
     out yet (front.ts, nextEpisode); asked at the same address their apps' server asks (streams.ts, askOwn: their token, their variant,
     the same path as AIOMetadata sends it), so it reaches what the app's lookup will reach. The app's own headers (user agent, app
     name) are not sent and need not be: the same title asked by one app and then another within the time is answered quickly
     (learned:L-AD-01).
   - Who: only someone whose apps sign in through their own AIOMetadata setup (front.ts, VIA: their lookups come through the hub), never
     while they or their group are paused, past their daily limit, or the hub past its budget (a play finishing then, learned:D-CO-5 and
     D-CO-8, has no next one to play), nor for a report a watch session's gate holds (front.ts, apart). Never for a film.
   - Once: a person and episode once in WARM_AGAIN (rows_cache WARM, streams.ts: one row a person, the lookup by a fingerprint with when),
     taken by the one write that records it, so two reports, devices or running copies at once ask once.
   - Said: one log line a lookup made ahead (`warm: 'asked'`: the fingerprint's first characters, the seconds left, how long it took and
     its status), and one when the app's own lookup of it comes (streams.ts, `warm: 'used'`); nothing of the title or the person.
   Cost: per episode that reaches its end, one row written (the record) and the reads to take it, and one lookup at the person's Streams
   server, made in the work of the report that set it off: no Worker request, nothing on anyone's count; with their season's list asked of
   their own server when this running copy does not hold it already (front.ts, lookUp), and the next season's at a season's end. */
import type {Env} from './util';
import {now} from './util';
import {WARM, WARM_KEEP, askOwn, warmKey} from './streams';

export const WARM_LEAD = 120, WARM_AGAIN = 900;
/* Whether a report with this much of its episode left (seconds; undefined: not one to go by) calls for the next one's versions. */
export const warmDue = (left: number | undefined): left is number => left !== undefined && left > 0 && left <= WARM_LEAD;

/* The id AIOMetadata asks a stream source for, for an episode of its packed id (here.ts): the show's id as AIOMetadata writes it, then the
   season and the episode, or the episode alone when it has no season (AIOMetadata 4.3.2, idsCodec.ts: stremioIdFor, buildVideoId,
   rebuildBase). null for anything but an episode. */
const PREFIXES: Record<number, string> = {1: 'tt', 2: 'tmdb:', 3: 'tvdb:', 4: 'kitsu:', 5: 'mal:', 6: 'anilist:', 7: 'anidb:', 8: 'tvmaze:'};
export function streamIdOf(id: string): string | null {
  const hex = id.toLowerCase().replace(/-/g, '');
  if (!/^a1[0-9a-f]{30}$/.test(hex) || parseInt(hex[2], 16) !== 4) return null;
  const from = parseInt(hex[3], 16), numeric = parseInt(hex.slice(6, 18), 16), season = parseInt(hex.slice(18, 22), 16), episode = parseInt(hex.slice(22, 26), 16);
  if (!PREFIXES[from] || !(numeric > 0) || episode === 0xffff) return null;
  const base = from === 1 ? `tt${String(numeric).padStart(7, '0')}` : `${PREFIXES[from]}${numeric}`;
  return season === 0xffff ? `${base}:${episode}` : `${base}:${season}:${episode}`;
}
/* Its versions' path, as AIOMetadata asks it (4.3.2, streams.ts fetchStreams: the id percent-encoded). */
export const versionsPath = (streamId: string) => `/stream/series/${encodeURIComponent(streamId)}.json`;

/* The next episode (`next`, its packed id) asked for ahead, for this person, once in WARM_AGAIN; `left`: what was left of the one playing,
   for the log line. */
export async function warmNext(env: Env, hub: string, person: string, next: string, left: number): Promise<void> {
  const id = streamIdOf(next);
  if (!id) return;
  const rest = versionsPath(id), key = await warmKey(hub, rest), time = now();
  // Taken, or not, by the write that records it: what is there and still kept, with this one over it, unless it was asked in WARM_AGAIN.
  const taken = await env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, json_object(?5, ?4))
    ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = json_set(coalesce((SELECT json_group_object(key, value) FROM json_each(rows_cache.items) WHERE value > ?6), '{}'), '$."' || ?5 || '"', ?4)
    WHERE coalesce(json_extract(rows_cache.items, '$."' || ?5 || '"'), 0) <= ?7`).bind(hub, person, WARM, time, key, time - WARM_KEEP, time - WARM_AGAIN).run();
  if (!taken.meta.changes) return;
  const began = Date.now(), answer = await askOwn(env, hub, person, rest, 'AIOHub/1.0 (next episode)');
  await answer?.body?.cancel().catch(() => null);
  console.log(JSON.stringify({warm: 'asked', key: key.slice(0, 8), left: Math.round(left), ms: Date.now() - began, status: answer?.status ?? 0}));
}
