/* Tiered readiness (docs/dev/failover.md, Tiered readiness): on each side's list the place is the role. The top is in use. The first server
   under it that is not failing is the next in line, the only one kept ready (everyone's setups made and kept current there). Everything
   further down stands by: listed, nothing made there.
   - Failing is a server's own fact, not a hub's: servers are shared, so each listed one is checked once an hour whichever hubs list it
     (failover.ts, servers), and what was found is kept once for the whole site (rows_cache, '#site' '#hub' HEALTH, by side and address):
     its checks failed in a row (`n`), since when (`first`), the last check (`at`), why the last failed (`why`), and since when it counts as
     failing (`failing`): its check failed twice in a row, or it failed when a switch asked it. One pass lets that go.
   - Nothing climbs back by itself: a server that fails sinks below the first that passes (sunk), and stays there when it passes again. Only
     the manager's drag, or a server in use failing, changes the order otherwise.
   - A server that stops being the next in line keeps its setups a week (KEEP), then they are left behind for the cleanup (failover.ts,
     standing). Nothing here calls anyone. */
import type {Env} from './util';

export type Side = 'home' | 'streams';
export const HEALTH_HUB = '#site', HEALTH = 'servers', KEEP = 7 * 86_400;
export interface Health {n: number; first: number; at: number; why?: 'no answer' | 'refused'; failing?: number}
export type Healths = Record<string, Health>;
export const healthKey = (side: Side, url: string) => `${side} ${url}`;
export const healthQuery = (env: Env) => env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(HEALTH_HUB, HEALTH);
export const healthWrite = (env: Env, healths: Healths, at: number) => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, '#hub', ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items").bind(HEALTH_HUB, HEALTH, at, JSON.stringify(healths));
export const healthsOf = (items: unknown): Healths => {try {const got = JSON.parse(String(items ?? '{}')) as Healths; return got && typeof got === 'object' && !Array.isArray(got) ? got : {};} catch {return {};}};
/* One listed server's standing, or null when it is not failing. */
export const failingOf = (healths: Healths, side: Side, url: string) => {const one = healths[healthKey(side, url)]; return one?.failing ? one : null;};
/* The next in line among the servers listed under the top, in order: the first not failing; '' when every one is. */
export const nextOf = (healths: Healths, side: Side, standby: string[]) => standby.find(url => !failingOf(healths, side, url)) ?? '';
/* The list under the top after a server failed: while the first is failing and one further down passes, the first that passes comes up
   above the failing ones, which keep their order. The list as it was when nothing moves. */
export function sunk(healths: Healths, side: Side, standby: string[]): string[] {
  if (!standby.length || !failingOf(healths, side, standby[0])) return standby;
  const up = nextOf(healths, side, standby);
  return up ? [up, ...standby.filter(url => url !== up)] : standby;
}
