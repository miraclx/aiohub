/* Each public AIOMetadata and AIOStreams server's uptime over the last 30 days, for the manager choosing one and reading their lists (Hub,
   Status, Servers: each listed server's row, and Add a server; the first-time setup's two lists: src/pages.tsx, PublicServers). From the IbbyLabs
   Uptime Tracker's public status (UPTIME_API, about 535 KB), credited with a link where it is shown.
   - Asked only when the Servers card or the picker opens and nothing is kept, with a plain GET that says nothing about the hub or anyone
     in it.
   - Kept a day by hub (rows_cache, HUB '#hub', KIND): only the few figures used, each server's address (its host), its name, and its
     30-day percentage; never the rest of the file. No answer, or not as expected, within WAIT: nothing is shown, and it is asked
     again after RETRY.
   - Only the tracker's AIOMetadata and AIOStreams groups, each by its exact host (the address a hub would use: lower case, no path), named
     as the tracker names it in brackets ("Midnight Nightly"), else by its host's name; an AIOStreams one kept as `streams: true`.
   - Whether each server's Jellyfin side (what player apps talk to) is on: the file says nothing of it, so each server's own public
     GET /api/config is asked (`jellyfinEnabled`), with the file and only then, so once a day at most per hub (the picker waits for it then, as for the file):
     the best ASK of them, side by side, each given CONFIG_WAIT. One that says false is kept as `players: false`, and the picker
     shows it greyed and not to be picked ("Player apps aren't switched on there"); one that does not answer, or says nothing of it,
     is shown as before, and the hub's own try when an address is saved (api.ts, setHost; native.ts, tryServer) still stands. AIOStreams
     ones are not asked: the hub's own check when one is added (api.ts, setStreams) says what it can't do.
   - Pick for me, at hub setup (api.ts, pickServers), takes its candidates from the same figures (pickableOf, below), or while the tracker
     can't be reached, from the newest figures any hub here kept (knownUptimes).
   - SERVER_UPTIME 'off': never asked; the picker shows the servers' addresses as typed and no figure, and Pick for me is off. */
import type {Env} from './util';
import {TESTING, now} from './util';
import {failingOf} from './tiers';
import type {Healths, Side} from './tiers';

export const UPTIME_API = 'https://uptime.ibbylabs.dev/v1/status', UPTIME_NAME = 'IbbyLabs Uptime Tracker';
const HUB = '#hub', KIND = 'uptime', DAY = 86400, RETRY = 900, WAIT = 8000, MOST = 40, ASK = 24, CONFIG_WAIT = 4000;
export interface Uptime {host: string; name: string; d30: number; players?: false; streams?: true}
// servers: AIOMetadata's; streams: AIOStreams' (only with something to show).
export interface Uptimes {servers: Uptime[]; streams?: Uptime[]; from?: {name: string; url: string}}
const GROUPS: Record<string, boolean> = {AIOMetadata: false, AIOStreams: true};
const off = (env: Env) => (env.SERVER_UPTIME ?? '').trim().toLowerCase() === 'off';
/* The figures from the tracker's file: its AIOMetadata and AIOStreams groups, by host, MOST of each. */
export function uptimesIn(body: unknown): Uptime[] {
  const services = (body as {services?: unknown} | null)?.services;
  if (!Array.isArray(services)) return [];
  const out = new Map<string, Uptime>();
  for (const service of services as {group?: unknown; url?: unknown; name?: unknown; hoster?: unknown; uptimeWindows?: {d30?: unknown}}[]) {
    const streams = GROUPS[String(service?.group)];
    if (streams === undefined || typeof service.url !== 'string' || [...out.values()].filter(one => !!one.streams === streams).length >= MOST) continue;
    let host = ''; try {const url = new URL(service.url); host = url.protocol === 'https:' ? url.host.toLowerCase() : '';} catch {host = '';}
    const d30 = Number(service.uptimeWindows?.d30), name = String(/\(([^)]+)\)\s*$/.exec(String(service.name ?? ''))?.[1] || service.hoster || service.name || host).slice(0, 60);
    if (!host || !Number.isFinite(d30) || d30 < 0 || d30 > 100 || out.has(host)) continue;
    out.set(host, {host, name, d30: Math.round(d30 * 100) / 100, ...(streams ? {streams: true as const} : {})});
  }
  return [...out.values()];
}
const shownOf = (all: Uptime[], from: {name: string; url: string}): Uptimes => {
  const servers = all.filter(one => !one.streams), streams = all.filter(one => one.streams).map(({streams: _, ...one}) => one);
  return all.length ? {servers, ...(streams.length ? {streams} : {}), from} : {servers: []};
};
/* Where a public server is asked from here: its own https address. (SERVERS_VIA: the test run's stand-in for every server, read only
   there.) */
export const reachOf = (env: Env, host: string) => TESTING(env) && env.SERVERS_VIA ? `${env.SERVERS_VIA}/${host}` : `https://${host}`;
/* Each server whose AIOMetadata says Jellyfin is off there (GET /api/config, `jellyfinEnabled` false) marked `players: false`, in
   place: the best ASK by uptime, side by side. A plain GET, as the tracker's; nothing of the hub is sent. */
async function playersIn(env: Env, servers: Uptime[]) {
  const asked = servers.filter(server => !server.streams).sort((a, b) => b.d30 - a.d30).slice(0, ASK);
  await Promise.all(asked.map(async server => {
    const at = reachOf(env, server.host);
    const answer = await fetch(`${at}/api/config`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(CONFIG_WAIT)}).catch(() => null);
    const config = answer?.status === 200 ? await answer.json().catch(() => null) as {jellyfinEnabled?: unknown} | null : null;
    if (answer && !answer.bodyUsed) await answer.body?.cancel().catch(() => undefined);
    if (config?.jellyfinEnabled === false) server.players = false;
  }));
}
/* What the picker shows: kept if under a day old, else asked now. Empty when off, or when the tracker gave nothing usable. */
export async function uptimeOf(env: Env, hub: string): Promise<Uptimes> {
  if (off(env)) return {servers: []};
  const api = env.UPTIME_API || UPTIME_API, from = {name: UPTIME_NAME, url: new URL(api).origin};
  const row = await env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB, KIND).first<{at: number; items: string}>().catch(() => null);
  if (row && now() - row.at < DAY) {
    try {return shownOf(JSON.parse(row.items) as Uptime[], from);} catch {/* asked again */}
  }
  const answer = await fetch(api, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  const servers = answer?.ok ? uptimesIn(await answer.json().catch(() => null)) : [];
  if (answer && !answer.bodyUsed) await answer.body?.cancel().catch(() => undefined);
  await playersIn(env, servers);
  // Nothing usable is kept as nothing, to be asked again after RETRY.
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(hub, HUB, KIND, servers.length ? now() : now() - DAY + RETRY, JSON.stringify(servers)).run().catch(() => null);
  return shownOf(servers, from);
}

/* Pick for me, at hub setup (api.ts, pickServers; learned:D-FO-3), pickableOf: the servers a pick may take for one side, from the tracker's figures.
   Healthy is what the hub already holds usable, a floor of uptime, and a live check now (the check is api.ts's, the one a server added by
   hand gets): here, at least PICK_FLOOR of the last 30 days up, not marked as unusable with player apps (`players: false`), and not
   failing the site's own hourly check where some hub lists it (tiers.ts). PICK_FLOOR: about 14 hours down a month at most; most public
   servers clear it, so a pick still spreads across many volunteers. */
export const PICK_FLOOR = 98;
export const pickableOf = (list: Uptime[], healths: Healths, side: Side) => list.filter(one => one.d30 >= PICK_FLOOR && one.players !== false && !failingOf(healths, side, `https://${one.host}`));
/* The same items in a random order (Fisher-Yates, from crypto's numbers), so new hubs spread across the healthy servers rather than all
   taking the best one. */
export function shuffled<T>(items: T[]): T[] {
  const out = [...items], numbers = crypto.getRandomValues(new Uint32Array(Math.max(1, out.length)));
  for (let at = out.length - 1; at > 0; at--) {const other = numbers[at] % (at + 1); [out[at], out[other]] = [out[other], out[at]];}
  return out;
}
/* When the tracker can't be reached as a hub is set up: the newest figures any hub on this copy kept from it (the tracker's public figures
   only, never anything of that hub), however old; none when no hub ever had any. */
export async function knownUptimes(env: Env): Promise<Uptimes> {
  if (off(env)) return {servers: []};
  const row = await env.DB.prepare("SELECT items FROM rows_cache WHERE person = ? AND kind = ? AND items != '[]' ORDER BY at DESC LIMIT 1").bind(HUB, KIND).first<{items: string}>().catch(() => null);
  let all: Uptime[] = []; try {all = row ? JSON.parse(row.items) as Uptime[] : [];} catch {all = [];}
  return shownOf(Array.isArray(all) ? all : [], {name: UPTIME_NAME, url: new URL(env.UPTIME_API || UPTIME_API).origin});
}
export const uptimeOff = off;
