/* Check now (the Servers card; docs/failover.md, What the manager sees): the checks the hub would make before moving, made now, acting on
   nothing, and what it would do and why, in one plain line for Home and one for Streams. Moving by itself (step 4) is not built: this only
   says what the rule would do.
   - Home: each listed AIOMetadata server, the one in use first, has its own check: the hub opening a setup of its own there directly, as a
     player app's first call does (GET <server>/jellyfin/<setup>/System/Info/Public, no sign-in), a person's own (the one in use there, or
     the one kept ready on another: native.ts, homesReady). One with none there yet is not ready, and does not pass. The apps: how many
     people's apps failed on the one in use in the last few minutes (servers.ts, server_people: the most in any one minute, as keyed marks,
     never who).
   - The rule (failover.md, When it moves): the apps fail (two people or more, or the only person on a one-person hub; with nobody using it
     lately, its own check alone) and its own check fails too; then it would move to the first listed server that passes. Its own check
     passing says the trouble is between, not at the server: it stays.
   - Streams: each listed AIOStreams server's own check, the manifest asked with the hub's setup there (as streams.ts asks it). A lookup is
     answered by the first that answers, so nothing moves: the line says where streams would come from.
   Cost: one call per listed server, side by side, each given WAIT; one trip to the database (three queries). Nothing is written. */
import type {Env} from './util';
import {MOUNT, hosted, now, unseal} from './util';

const WAIT = 8000, LATELY = 300, USED = 1200;
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
type Setup = {uuid: string; password?: string; at?: string; enc?: string};
export interface Checked {host: string; passed: boolean; why?: 'not ready' | 'no answer' | 'refused'}
interface HubData {hostUrl?: string; metaUrl?: string; homesAlso?: {url: string}[]; streamsAlso?: {url: string}[]}
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
const names = (all: Checked[]) => all.map(one => one.host).join(' and ');
/* One server's own check: a call that answers 200 with what `good` looks for passes. */
async function checked(url: string, setup: Setup | null, path: (setup: Setup) => string, good: (body: Record<string, unknown>) => boolean): Promise<Checked> {
  if (!setup) return {host: hostOf(url), passed: false, why: 'not ready'};
  const answer = await fetch(`${url}${path(setup)}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  const body = answer?.status === 200 ? await answer.json().catch(() => null) as Record<string, unknown> | null : (await answer?.body?.cancel().catch(() => undefined), null);
  return body && good(body) ? {host: hostOf(url), passed: true} : {host: hostOf(url), passed: false, why: answer ? 'refused' : 'no answer'};
}
/* What the hub would do with its Home, from each server's check and the apps' failures. */
export function homeLine(all: Checked[], failing: number, count: number, used: boolean): string {
  const [first, ...rest] = all, enough = failing >= (count === 1 ? 1 : 2), fallen = rest.filter(one => !one.passed);
  if (first.passed) {
    if (enough) return `Would stay: ${people(failing)} failing, but the hub reached ${first.host} directly, so the trouble is between them and it.`;
    return fallen.length ? `Would stay: ${first.host} passes its check. ${names(fallen)} didn’t pass, so it couldn’t move there.` : 'Would stay: every check passes.';
  }
  if (!enough && used) return `Would stay: ${first.host} didn’t pass its check, but nobody’s apps are failing.`;
  const next = rest.find(one => one.passed), why = enough ? `${people(failing)} failing, and ${first.host} didn’t pass its check` : `nobody is using it now, and ${first.host} didn’t pass its check`;
  return next ? `Would move to ${next.host}: ${why}.` : rest.length ? 'Nowhere to move: no other Home server passed.' : 'Nowhere to move: no other Home server is listed.';
}
/* Where streams would come from, from each Streams server's check. */
export function streamsLine(all: Checked[]): string {
  const [first, ...rest] = all, fallen = rest.filter(one => !one.passed);
  if (first.passed) return fallen.length ? `Would stay: ${first.host} passes its check. ${names(fallen)} didn’t pass, so it couldn’t stand in.` : 'Would stay: every check passes.';
  const next = rest.find(one => one.passed);
  return next ? `Streams would come from ${next.host}: ${first.host} didn’t pass its check.` : rest.length ? 'Nowhere to move: no other Streams server passed.' : 'Nowhere to move: no other Streams server is listed.';
}
export async function checkNow(site: Env, hub: {id: string; data: string}) {
  const data = JSON.parse(hub.data) as HubData, env = hosted(site, data), meta = env.AIOM_ORIGIN ?? '', up = env.UP_ORIGIN ?? '';
  const homes = meta ? [meta, ...(data.homesAlso ?? []).map(one => one.url).filter(url => url !== meta)] : [], streams = up ? [up, ...(data.streamsAlso ?? []).map(one => one.url).filter(url => url !== up)] : [];
  const time = now(), minute = Math.floor(time / 60) * 60;
  const [vault, failed, used] = await env.DB.batch([
    env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE hub = ?1 AND (kind = 'aiom' OR (kind >= 'aiom@' AND kind < 'aiom@~') OR (owner = '#hub' AND (kind IN ('catalogs', 'players') OR (kind >= 'players@' AND kind < 'players@~')))) ORDER BY owner = '#hub'").bind(hub.id),
    env.DB.prepare("SELECT coalesce(max(n), 0) AS n FROM (SELECT count(*) AS n FROM server_people WHERE hub = ?1 AND server = 'aiometadata' AND minute >= ?2 GROUP BY minute)").bind(hub.id, minute - LATELY),
    env.DB.prepare("SELECT (SELECT count(*) FROM secrets WHERE hub = ?1 AND kind = 'aiom') AS people, EXISTS (SELECT 1 FROM devices WHERE hub = ?1 AND seen >= ?2) AS used").bind(hub.id, time - USED),
  ]);
  const rows = vault.results as {owner: string; kind: string; value: string}[];
  // The first setup of the hub's on a server that opens: a person's own in use there or kept ready (Home; the hub's own in use with nobody
  // yet), or the hub's (Streams).
  const first = async (kinds: (row: {owner: string; kind: string}) => boolean, at: string, origin: string) => {
    for (const row of rows.filter(kinds)) {const one = await unseal<Setup>(env, `${hub.id}/${row.owner}/${row.kind}`, row.value); if (one?.uuid && (one.at ?? origin) === at) return one;}
    return null;
  };
  const [home, stream] = await Promise.all([
    Promise.all(homes.map(async (url, at) => checked(url, await first(row => at ? row.kind === `aiom@${hostOf(url)}` : row.kind === 'aiom' || (row.owner === '#hub' && row.kind === 'catalogs'), url, meta), one => `${MOUNT}/${one.uuid}/System/Info/Public`, body => typeof body.Id === 'string'))),
    Promise.all(streams.map(async (url, at) => checked(url, await first(row => row.owner === '#hub' && (at ? row.kind === `players@${hostOf(url)}` : row.kind === 'players'), url, up).then(one => one?.enc ? one : null), one => `/stremio/${one.uuid}/${encodeURIComponent(one.enc!)}/manifest.json`, body => typeof body.id === 'string'))),
  ]);
  const counts = used.results[0] as {people: number; used: number}, failing = Number((failed.results[0] as {n?: number} | undefined)?.n) || 0;
  return {
    ...(home.length ? {home: {line: homeLine(home, failing, Number(counts.people) || 0, !!counts.used), failing, servers: home}} : {}),
    ...(stream.length ? {streams: {line: streamsLine(stream), servers: stream}} : {}),
  };
}
