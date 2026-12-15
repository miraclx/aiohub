/* The servers' own checks, for the trigger (failover.ts, which makes them every run and acts on them; docs/dev/failover.md, When it moves).
   There is no Check now: the hub checks by itself, and the Servers card shows what those checks found (api.ts, failoverShown).
   - Home: each listed AIOMetadata server, the one in use first, has its own check: the hub opening a setup of its own there directly, as a
     player app's first call does (GET <server>/jellyfin/<setup>/System/Info/Public, no sign-in), a person's own (the one in use there, or
     the one kept ready on another: native.ts, homesReady). One with none there yet is not ready, and does not pass.
   - The rule (docs/dev/failover.md, When it moves; appsFail): the apps fail (two people or more, or the only person on a one-person hub; with nobody
     using it lately, its own check alone) and its own check fails too; then it moves to the first listed server that passes. Its own
     check passing says the trouble is between, not at the server: it stays.
   - Streams: each listed AIOStreams server's own check, the manifest asked with the hub's setup there (as streams.ts asks it).
   - A server standing by holds nothing of the hub's (tiers.ts), so its check is lighter (light): asked what it is, with no setup.
   Cost: one call per server checked, side by side, each given WAIT. Nothing is written here. */
import type {Env} from './util';
import {MOUNT, unseal} from './util';

export const USED = 1200;
const WAIT = 8000;
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
type Setup = {uuid: string; password?: string; at?: string; enc?: string};
export interface Checked {host: string; passed: boolean; why?: 'not ready' | 'no answer' | 'refused'}
/* One server's own check: a call that answers 200 with what `good` looks for passes. */
async function checked(url: string, setup: Setup | null, path: (setup: Setup) => string, good: (body: Record<string, unknown>) => boolean): Promise<Checked> {
  if (!setup) return {host: hostOf(url), passed: false, why: 'not ready'};
  const answer = await fetch(`${url}${path(setup)}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  const body = answer?.status === 200 ? await answer.json().catch(() => null) as Record<string, unknown> | null : (await answer?.body?.cancel().catch(() => undefined), null);
  return body && good(body) ? {host: hostOf(url), passed: true} : {host: hostOf(url), passed: false, why: answer ? 'refused' : 'no answer'};
}
/* A server standing by, with no setup of the hub's to open (tiers.ts): Home, GET /api/config answering as AIOMetadata (its addonVersion)
   with player apps not off there (`jellyfinEnabled`, as uptime.ts reads it); Streams, its own manifest (GET /stremio/manifest.json, an id).
   One call, nothing of the hub's sent. */
export const light = (side: 'home' | 'streams', url: string) => side === 'home'
  ? checked(url, {uuid: ''}, () => '/api/config', body => typeof body.addonVersion === 'string' && body.jellyfinEnabled !== false)
  : checked(url, {uuid: ''}, () => '/stremio/manifest.json', body => typeof body.id === 'string');
/* The apps fail, as the rule counts it: `failing` people in one minute lately, of `count` with a setup; `used`, whether any app was seen
   lately. Two people, or the only one on a one-person hub; with nobody using it, the hub's own check alone stands for them. */
export const appsFail = (failing: number, count: number, used: boolean) => failing >= (count === 1 ? 1 : 2) || !used;
/* The setups of the hub's a check opens, read in one query: each person's in use and kept ready, and the hub's own. By kind (`+hub`: else
   SQLite reads every secret of the hub by the key), in the key's order within the two groups, as before. */
export const vaultQuery = (env: Env, hub: string) => env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE +hub = ?1 AND (kind = 'aiom' OR (kind >= 'aiom@' AND kind < 'aiom@~') OR (owner = '#hub' AND kind IN ('catalogs', 'players')) OR (owner = '#hub' AND kind >= 'players@' AND kind < 'players@~')) ORDER BY owner = '#hub', owner, kind").bind(hub);
type VaultRow = {owner: string; kind: string; value: string};
/* Each server's own check, side by side, in the order given: `homes` against `meta` (the Home server in use) and `streams` against `up`
   (the Streams server in use), each opening the first setup of the hub's there (`rows`: vaultQuery's). One call each. */
export async function checks(env: Env, hub: string, rows: VaultRow[], homes: string[], streams: string[], meta: string, up: string) {
  // The first setup of the hub's on a server that opens: a person's own in use there or kept ready (Home; the hub's own in use with nobody
  // yet), or the hub's (Streams).
  const first = async (kinds: (row: {owner: string; kind: string}) => boolean, at: string, origin: string) => {
    for (const row of rows.filter(kinds)) {const one = await unseal<Setup>(env, `${hub}/${row.owner}/${row.kind}`, row.value); if (one?.uuid && (one.at ?? origin) === at) return one;}
    return null;
  };
  const [home, stream] = await Promise.all([
    Promise.all(homes.map(async url => checked(url, await first(row => url !== meta ? row.kind === `aiom@${hostOf(url)}` : row.kind === 'aiom' || (row.owner === '#hub' && row.kind === 'catalogs'), url, meta), one => `${MOUNT}/${one.uuid}/System/Info/Public`, body => typeof body.Id === 'string'))),
    Promise.all(streams.map(async url => checked(url, await first(row => row.owner === '#hub' && (url !== up ? row.kind === `players@${hostOf(url)}` : row.kind === 'players'), url, up).then(one => one?.enc ? one : null), one => `/stremio/${one.uuid}/${encodeURIComponent(one.enc!)}/manifest.json`, body => typeof body.id === 'string'))),
  ]);
  return {home, stream};
}
