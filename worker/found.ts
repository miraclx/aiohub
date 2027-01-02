/* What each stream source did for the hub (learned:D-AD-4, D-AD-5): on Hub, Sources, one bar of the hub's plays by source over the list
   and a sentence on each source, "Played 38 times, 45% of plays. 9 of them nothing else had.", "Never played. It had streams on 230 of
   412 lookups, …", "No streams on any of 148 lookups.", and a warning only when it failed (src/data.ts, playsBar, sourceSaid).
   Counted for the whole hub together, never a person's own. Read when the manager opens Sources (api.ts, GET /api/sources); nobody
   else is answered.
   - Played: plays and downloads whose version came from it. A play is a sitting heard playing (`played`), not taken back (`undone`),
     and not one carrying on a cut one (`follows`: the same play across the cut), with its `source` known; a download, or a play the
     app did not report, is a fetch Activity lists (rows.ts, interestRule), with its `source`. Both keep the word Activity says
     (front.ts, sourceWord), which native.ts, sourceNames, maps back to the source. `plays`: all of them, whichever source found them
     (one no longer listed too), which each source's share is of.
   - Only it had: of those, the ones whose person and title's version record holds no version from any other source. A version the
     record knows no source for counts as another's, so the number never claims more than is known; with no record (the person's
     app didn't go through their AIOMetadata), none is claimed.
   - Lookups (streams.ts, SOURCE_COUNTS): asked, while it was on for whoever looked; had streams; failed; late (it said it timed out).
     A source switched on partway through the window counts only the lookups after: nothing is written for one that is off.
   - Switched away from (learned:D-VR-3): versions of it a sitting started and left for another in the same sitting (`tried`, front.ts
     note), by the word kept with each; `early`, of those, the ones left before the app said they moved on from where they started (the
     position last heard on it no further than where it began). A version from a sitting from before `tried` was kept, with no position
     of its own, is counted, never as early. Whether the person or the app moved on can't be told from the reports, so both count:
     either way someone saw it fail them. In the same window as plays, from the same sittings.
   AIOStreams keeps one copy of a file several sources found (D-VR-2), so the credit goes to the source whose copy it kept.
   The window: the last COUNTED days. Plays are counted since COUNTED_FROM, the day the version record shipped, or the hub's own
   creation when later (`since`, for "since 25 Dec" until then); lookups since the first day counted for the hub, of the days kept
   (`looked`, until that is before the window), and with none counted yet, from today.
   - Subtitles OpenSubtitles couldn't give (learned:D-SS-2): the subtitle files someone picked in the last SUBTITLES_FAILED_DAYS that came
     back as the add-on's error (front.ts, unfetched), for the whole hub, said under Subtitles when there were any (`subtitlesFailed`).
   Cost: one batch, five statements (the last: the hub's subtitle counts of the last week by subtitles_hub_hour, a row a person an hour); the hub's created; the window's sittings by sittings_hub_started and fetches by
   fetches_titled_at, each with its own record row by key; the lookup counts kept by their key (hub, day), a row a source a day, 35 days at
   most; the window's sittings again by sittings_hub_started, for the versions left (only those that switched are opened). */
import type {Env} from './util';
import {now} from './util';
import {sourceNames} from './native';
import {SOURCE_COUNTS_KEEP} from './streams';
import {interestRule} from './rows';
import type {SourcesFound} from '../src/data';

export const SUBTITLES_FAILED_DAYS = 7;
export const COUNTED = 30, COUNTED_FROM = Date.UTC(2026, 11, 25) / 1000;
// (The addons named in a record row's versions, '' for one with none known: a JSON array, by SQLite.)
const named = (person: string, item: string) => `(SELECT json_group_array(DISTINCT coalesce(json_extract(e.value, '$.a'), '')) FROM versions v, json_each(v.items, '$.v') e WHERE v.hub = ?1 AND v.person = ${person} AND v.item = ${item})`;
const dayOf = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
export async function sourcesFound(env: Env, hub: string, addons: {id: string; name: string; custom?: boolean}[], time = now()): Promise<SourcesFound> {
  const from = Math.max(time - COUNTED * 86400, COUNTED_FROM), first = dayOf(time - (COUNTED - 1) * 86400);
  const [made, found, looked, left, subtitles] = await env.DB.batch([
    env.DB.prepare('SELECT created FROM hubs WHERE id = ?').bind(hub),
    env.DB.prepare(`SELECT source, named, count(*) AS n FROM (
      SELECT s.source AS source, ${named('s.person', "replace(lower(s.item), '-', '')")} AS named FROM sittings s WHERE s.hub = ?1 AND s.started > ?2 AND s.source IS NOT NULL AND s.played > 0 AND s.undone = 0 AND s.follows = 0
      UNION ALL SELECT f.source, ${named('f.person', 'f.item')} FROM fetches f WHERE f.hub = ?1 AND f.at > ?2 AND f.at <= ?3 AND f.title IS NOT NULL AND f.source IS NOT NULL AND ${interestRule('?3')}
    ) GROUP BY source, named`).bind(hub, from, time - 120),
    // (Every day kept, a few more than the window, so a hub counting for longer than it is told apart from one that began inside it.)
    env.DB.prepare(`SELECT source, sum(iif(day >= ?2, asked, 0)) AS asked, sum(iif(day >= ?2, had, 0)) AS had, sum(iif(day >= ?2, failed, 0)) AS failed, sum(iif(day >= ?2, late, 0)) AS late, sum(iif(day >= ?2, retried, 0)) AS retried, min(day) AS first
      FROM source_counts WHERE hub = ?1 AND day >= ?3 GROUP BY source`).bind(hub, first, dayOf(time - SOURCE_COUNTS_KEEP * 86400)),
    // (Every entry of `tried` but the last, the version the sitting ended on.)
    env.DB.prepare(`SELECT json_extract(e.value, '$.w') AS source, count(*) AS n, sum(iif(json_extract(e.value, '$.e') <= json_extract(e.value, '$.p'), 1, 0)) AS early
      FROM sittings s, json_each(s.tried) e WHERE s.hub = ?1 AND s.started > ?2 AND s.tried IS NOT NULL AND s.undone = 0 AND e.key < json_array_length(s.tried) - 1 AND json_extract(e.value, '$.w') IS NOT NULL
      GROUP BY 1`).bind(hub, from),
    // (The subtitles OpenSubtitles couldn't give that someone picked, the last SUBTITLES_FAILED_DAYS: by subtitles_hub_hour.)
    env.DB.prepare('SELECT coalesce(sum(opensubtitles_failed), 0) AS n FROM subtitles WHERE hub = ? AND hour >= ?').bind(hub, Math.floor(time / 3600) - SUBTITLES_FAILED_DAYS * 24),
  ]);
  // Each name to its source, the first in the list's order taking a name two share.
  const by = new Map<string, string>(), counts: SourcesFound['counts'] = {};
  for (const addon of addons) {counts[addon.id] = {found: 0, only: 0, asked: 0, had: 0, failed: 0, late: 0, retried: 0, switched: 0, early: 0}; for (const name of sourceNames(addon)) if (!by.has(name)) by.set(name, addon.id);}
  let plays = 0;
  for (const row of found.results as {source: string; named: string | null; n: number}[]) {
    plays += row.n;
    const id = by.get(row.source); if (!id) continue;
    let names: string[] = []; try {names = JSON.parse(row.named ?? '[]') as string[];} catch {names = [];}
    counts[id].found += row.n;
    if (names.length && names.every(name => by.get(name) === id)) counts[id].only += row.n;
  }
  for (const row of left.results as {source: string; n: number; early: number | null}[]) {
    const id = by.get(row.source); if (!id) continue;
    counts[id].switched += row.n; counts[id].early += row.early ?? 0;
  }
  let began = '';
  for (const row of looked.results as {source: string; asked: number; had: number; failed: number; late: number; retried: number; first: string}[]) {
    if (!began || row.first < began) began = row.first;
    const count = counts[row.source]; if (!count) continue;
    Object.assign(count, {asked: row.asked, had: row.had, failed: row.failed, late: row.late, retried: row.retried});
  }
  const since = Math.max(COUNTED_FROM, (made.results[0] as {created?: number} | undefined)?.created ?? 0), lookups = began ? Date.parse(`${began}T00:00:00Z`) / 1000 : Date.parse(`${dayOf(time)}T00:00:00Z`) / 1000;
  const refused = (subtitles.results[0] as {n?: number} | undefined)?.n ?? 0;
  return {counts, plays, ...(refused ? {subtitlesFailed: refused} : {}), ...(time - since < COUNTED * 86400 ? {since} : {}), ...(!began || began > first ? {looked: lookups} : {})};
}
