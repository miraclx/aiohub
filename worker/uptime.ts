/* Each public AIOMetadata server's uptime over the last 30 days, for the manager choosing one (Hub, General, Servers, and the
   first-time setup: src/pages.tsx, PublicServers). From the IbbyLabs Uptime Tracker's public status (UPTIME_API, about 535 KB),
   credited with a link where it is shown.
   - Asked only when the picker opens and nothing is kept, with a plain GET that says nothing about the hub or anyone in it.
   - Kept a day by hub (rows_cache, HUB '#hub', KIND): only the few figures used, each server's address (its host), its name, and its
     30-day percentage; never the rest of the file. No answer, or not as expected, within WAIT: nothing is shown, and it is asked
     again after RETRY.
   - Only the tracker's AIOMetadata group, each by its exact host (the address a hub would use: lower case, no path).
   - Whether each server's Jellyfin side (what player apps talk to) is on: the file says nothing of it, so each server's own public
     GET /api/config is asked (`jellyfinEnabled`), with the file and only then, so once a day at most per hub (the picker waits for it then, as for the file):
     the best ASK of them, side by side, each given CONFIG_WAIT. One that says false is kept as `players: false`, and the picker
     shows it greyed and not to be picked ("Player apps aren't switched on there"); one that does not answer, or says nothing of it,
     is shown as before, and the hub's own try when an address is saved (api.ts, setHost; native.ts, tryServer) still stands.
   - SERVER_UPTIME 'off': never asked; the picker shows the servers' addresses as typed and no figure. */
import type {Env} from './util';
import {TESTING, now} from './util';

export const UPTIME_API = 'https://uptime.ibbylabs.dev/v1/status', UPTIME_NAME = 'IbbyLabs Uptime Tracker';
const HUB = '#hub', KIND = 'uptime', DAY = 86400, RETRY = 900, WAIT = 8000, MOST = 40, ASK = 24, CONFIG_WAIT = 4000;
export interface Uptime {host: string; name: string; d30: number; players?: false}
export interface Uptimes {servers: Uptime[]; from?: {name: string; url: string}}
const off = (env: Env) => (env.SERVER_UPTIME ?? '').trim().toLowerCase() === 'off';
/* The figures from the tracker's file: its AIOMetadata group, by host. */
export function uptimesIn(body: unknown): Uptime[] {
  const services = (body as {services?: unknown} | null)?.services;
  if (!Array.isArray(services)) return [];
  const out = new Map<string, Uptime>();
  for (const service of services as {group?: unknown; url?: unknown; name?: unknown; hoster?: unknown; uptimeWindows?: {d30?: unknown}}[]) {
    if (service?.group !== 'AIOMetadata' || typeof service.url !== 'string') continue;
    let host = ''; try {const url = new URL(service.url); host = url.protocol === 'https:' ? url.host.toLowerCase() : '';} catch {host = '';}
    const d30 = Number(service.uptimeWindows?.d30), name = String(service.hoster || service.name || host).slice(0, 60);
    if (!host || !Number.isFinite(d30) || d30 < 0 || d30 > 100 || out.has(host)) continue;
    out.set(host, {host, name, d30: Math.round(d30 * 100) / 100});
  }
  return [...out.values()].slice(0, MOST);
}
/* Each server whose AIOMetadata says Jellyfin is off there (GET /api/config, `jellyfinEnabled` false) marked `players: false`, in
   place: the best ASK by uptime, side by side. A plain GET, as the tracker's; nothing of the hub is sent. (SERVERS_VIA: the test
   run's stand-in for every server, read only there.) */
async function playersIn(env: Env, servers: Uptime[]) {
  const asked = [...servers].sort((a, b) => b.d30 - a.d30).slice(0, ASK);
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
    try {const servers = JSON.parse(row.items) as Uptime[]; return servers.length ? {servers, from} : {servers: []};} catch {/* asked again */}
  }
  const answer = await fetch(api, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  const servers = answer?.ok ? uptimesIn(await answer.json().catch(() => null)) : [];
  if (answer && !answer.bodyUsed) await answer.body?.cancel().catch(() => undefined);
  await playersIn(env, servers);
  // Nothing usable is kept as nothing, to be asked again after RETRY.
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(hub, HUB, KIND, servers.length ? now() : now() - DAY + RETRY, JSON.stringify(servers)).run().catch(() => null);
  return servers.length ? {servers, from} : {servers: []};
}
