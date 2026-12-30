/* Where each person watches (learned:D-RC-2): the country the world's Trending rows are filled and named for (everyone.ts, placeOf),
   and that their ratings, Top 10 and New to stream picks go by (limit.ts, countryOf). Worked out each night for every person in a hub,
   beside the night's measuring of its Homes (credits.ts), from what the hub already keeps: no call outside.
   - Their country: where most of their plays came from over the last 30 days (each sitting and each download, by the country
     Cloudflare placed it in: front.ts, whereOf; a tick in an app is no play), else where most of their devices are.
   - It changes only when that majority changes: on a tie, the country they had stays; with none held, the one seen latest wins; with
     nothing to go on in the 30 days, the one they had stays. So a weekend away, a VPN for a night or a quiet month moves nothing,
     and every screen of theirs gets the same Home. Someone never placed has none kept, and goes by their last play's or
     download's country until they are (limit.ts, whereSql: their picks and Trending alike), else the world.
   - Kept by hub and person (rows_cache, WHERE: the two-letter code; `at`, when it last changed), gone with them. A change brings the
     hub's setups in step (graph.ts, the `country` change), so their apps get the row's new name.
   - Someone with a country chosen for them (learned:D-RC-3: "Where you watch", limit.ts) goes by that one: theirs is still worked out
     and kept, what their page offers as automatic, but its change is no change of where they watch, so it is neither counted nor
     brings the setups in step. */
import type {Env} from './util';
import {now} from './util';
import {WHERE, codeIn} from './limit';
import {marks} from './graph';

const DAY = 86400, WINDOW = 30 * DAY;
interface Seen {person: string; place: string | null; n: number; last: number}
/* The country most of these came from, by the two-letter code each place ends with; on a tie the one held (`had`) when it is among
   them, else the one seen latest. '' for none. */
export function mostOf(seen: {place: string | null; n: number; last: number}[], had = ''): string {
  const by = new Map<string, {n: number; last: number}>();
  for (const one of seen) {
    const code = codeIn(one.place);
    if (!code) continue;
    const got = by.get(code) ?? {n: 0, last: 0};
    by.set(code, {n: got.n + one.n, last: Math.max(got.last, one.last)});
  }
  const most = Math.max(0, ...[...by.values()].map(one => one.n)), tied = [...by].filter(([, one]) => one.n === most && most > 0);
  if (!tied.length) return '';
  if (tied.some(([code]) => code === had)) return had;
  return tied.sort((a, b) => b[1].last - a[1].last)[0][0];
}
/* A person's country now: their plays' over the last 30 days, else their devices', else none (above). */
export const placeOf = (plays: Seen[], devices: Seen[], had = '') => mostOf(plays, had) || mostOf(devices, had);
/* Everyone's in one hub, worked out again and kept where it changed. How many people, and how many had one that changed (a first is
   not a change). */
export async function whereTheyWatch(env: Env, hub: string, time = now()): Promise<{people: number; changed: number}> {
  const [sat, devs, held] = await env.DB.batch([
    env.DB.prepare(`SELECT person, place, sum(n) AS n, max(last) AS last FROM (SELECT person, place, count(*) AS n, max(started) AS last FROM sittings WHERE hub = ?1 AND started >= ?2 AND undone = 0 AND coalesce(parts, '') <> 'marked' AND place IS NOT NULL GROUP BY person, place
      UNION ALL SELECT person, place, count(*) AS n, max(at) AS last FROM fetches WHERE hub = ?1 AND last >= ?2 AND at >= ?2 AND place IS NOT NULL GROUP BY person, place) GROUP BY person, place`).bind(hub, time - WINDOW),
    env.DB.prepare("SELECT person, place, count(*) AS n, max(seen) AS last FROM devices WHERE hub = ? AND place != '' GROUP BY person, place").bind(hub),
    env.DB.prepare(`SELECT p.id, r.items, nullif(json_extract(p.data, '$.country'), '') AS chosen FROM people p LEFT JOIN rows_cache r ON r.hub = p.hub AND r.person = p.id AND r.kind = ? WHERE p.hub = ? AND p.left_at = 0`).bind(WHERE, hub)]);
  const people = held, of = (rows: Seen[], person: string) => rows.filter(row => row.person === person);
  const had = new Map((held.results as {id: string; items: string | null}[]).flatMap(row => row.items === null ? [] : [[row.id, row.items] as const]));
  let changed = 0, moved = false;
  const writes = (people.results as {id: string; chosen: string | null}[]).flatMap(({id, chosen}) => {
    const was = had.get(id), next = placeOf(of(sat.results as Seen[], id), of(devs.results as Seen[], id), was ?? '');
    if (!next || next === was) return [];
    // (A first is a change for the setups, which named the world's until now; a country chosen holds either way.)
    if (!chosen) {moved = true; if (was !== undefined) changed++;}
    return [env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, id, WHERE, now(), next)];
  });
  if (writes.length) await env.DB.batch([...writes, ...moved ? marks(env, 'country', {hub}) : []]);
  return {people: people.results.length, changed};
}
