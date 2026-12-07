/* Each public AIOMetadata and AIOStreams server's uptime over the last 30 days, for the manager choosing one and reading their lists (Hub,
   General, Servers: each listed server's row, and Add a server; the first-time setup: src/pages.tsx, PublicServers). From the IbbyLabs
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
   - SERVER_UPTIME 'off': never asked; the picker shows the servers' addresses as typed and no figure. */
import type {Env} from './util';
import {TESTING, now} from './util';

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
/* Each server whose AIOMetadata says Jellyfin is off there (GET /api/config, `jellyfinEnabled` false) marked `players: false`, in
   place: the best ASK by uptime, side by side. A plain GET, as the tracker's; nothing of the hub is sent. (SERVERS_VIA: the test
   run's stand-in for every server, read only there.) */
async function playersIn(env: Env, servers: Uptime[]) {
  const asked = servers.filter(server => !server.streams).sort((a, b) => b.d30 - a.d30).slice(0, ASK);
  await Promise.all(asked.map(async server => {
    const at = TESTING(env) && env.SERVERS_VIA ? `${env.SERVERS_VIA}/${server.host}` : `https://${server.host}`;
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
