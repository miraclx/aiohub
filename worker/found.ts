/* What each stream source did for the hub (learned:D-AD-4): on Hub, Sources, a line under each source that is on, "Last 30 days: offered
   on 214 titles · found 38 plays · 9 no other source had", counted for the whole hub together, never a person's own. Read when the
   manager opens Sources (api.ts, GET /api/sources); nobody else is answered.
   - Offered on: titles someone in the hub opened where the source had at least one version (the version record, front.ts offered: a
     version's `a`, the addon AIOStreams said found it). A title opened by three people is one title.
   - Found: plays and downloads whose version came from it. A play is a sitting heard playing (`played`), not taken back (`undone`), and
     not one carrying on a cut one (`follows`: the same play across the cut), with its `source` known; a download, or a play the app did
     not report, is a fetch Activity lists (rows.ts, interestRule), with its `source`. Both keep the word Activity says (front.ts,
     sourceWord), which native.ts, sourceNames, maps back to the source.
   - No other source had: of those, the ones whose person and title's version record holds no version from any other source. A version
     the record knows no source for counts as another's, so the number never claims more than is known; with no record (the person's
     app didn't go through their AIOMetadata), none is claimed.
   AIOStreams keeps one copy of a file several sources found (D-VR-2), so the credit goes to the source whose copy it kept.
   The window: the last COUNTED days, or since counting began when that is nearer (`since`, for "Since 25 Dec"): COUNTED_FROM, the day
   the version record shipped, or the hub's own creation when later. The record keeps 30 days anyway (front.ts, VERSIONS_KEEP).
   Cost: one batch, three statements. Every version record row of the hub (its key's hub, 30 days of titles opened), each version in it
   read by json_each; the window's sittings by sittings_hub_started and fetches by fetches_titled_at, each with its own record row by key. */
import type {Env} from './util';
import {now} from './util';
import {sourceNames} from './native';
import {interestRule} from './rows';
import type {SourcesFound} from '../src/data';

export const COUNTED = 30, COUNTED_FROM = Date.UTC(2026, 11, 25) / 1000;
// (The addons named in a record row's versions, '' for one with none known: a JSON array, by SQLite.)
const named = (person: string, item: string) => `(SELECT json_group_array(DISTINCT coalesce(json_extract(e.value, '$.a'), '')) FROM versions v, json_each(v.items, '$.v') e WHERE v.hub = ?1 AND v.person = ${person} AND v.item = ${item})`;
export async function sourcesFound(env: Env, hub: string, addons: {id: string; name: string; custom?: boolean}[], time = now()): Promise<SourcesFound> {
  const from = Math.max(time - COUNTED * 86400, COUNTED_FROM);
  const [made, offered, found] = await env.DB.batch([
    env.DB.prepare('SELECT created FROM hubs WHERE id = ?').bind(hub),
    env.DB.prepare("SELECT json_extract(e.value, '$.a') AS a, count(DISTINCT v.item) AS n FROM versions v, json_each(v.items, '$.v') e WHERE v.hub = ?1 AND v.at > ?2 AND json_extract(e.value, '$.a') IS NOT NULL GROUP BY 1").bind(hub, from),
    env.DB.prepare(`SELECT source, named, count(*) AS n FROM (
      SELECT s.source AS source, ${named('s.person', "replace(lower(s.item), '-', '')")} AS named FROM sittings s WHERE s.hub = ?1 AND s.started > ?2 AND s.source IS NOT NULL AND s.played > 0 AND s.undone = 0 AND s.follows = 0
      UNION ALL SELECT f.source, ${named('f.person', 'f.item')} FROM fetches f WHERE f.hub = ?1 AND f.at > ?2 AND f.at <= ?3 AND f.title IS NOT NULL AND f.source IS NOT NULL AND ${interestRule('?3')}
    ) GROUP BY source, named`).bind(hub, from, time - 120),
  ]);
  // Each name to its source, the first in the list's order taking a name two share.
  const by = new Map<string, string>(), counts: SourcesFound['counts'] = {};
  for (const addon of addons) {counts[addon.id] = {offered: 0, found: 0, only: 0}; for (const name of sourceNames(addon)) if (!by.has(name)) by.set(name, addon.id);}
  for (const row of offered.results as {a: string; n: number}[]) {const id = by.get(row.a); if (id) counts[id].offered += row.n;}
  for (const row of found.results as {source: string; named: string | null; n: number}[]) {
    const id = by.get(row.source); if (!id) continue;
    let names: string[] = []; try {names = JSON.parse(row.named ?? '[]') as string[];} catch {names = [];}
    counts[id].found += row.n;
    if (names.length && names.every(name => by.get(name) === id)) counts[id].only += row.n;
  }
  const began = Math.max(COUNTED_FROM, (made.results[0] as {created?: number} | undefined)?.created ?? 0);
  return {counts, ...(time - began < COUNTED * 86400 ? {since: began} : {})};
}
