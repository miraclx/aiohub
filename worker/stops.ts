/* TEMPORARY (the owner, 11 Dec 2026, with the one finished line: learned:D-MK-1): whether 80% is where people finish. For the stops of
   STOPS_FROM to STOPS_TO (four weeks), each sitting that ended between 70% and 95% of its listed length, and what happened next: the next
   episode of the show started within 30 minutes of its last report (finished), or the same title carried on within 7 days (not), or
   neither, or not known yet (under 7 days ago). Counts only, per hub, read by its manager at GET /api/__report-stops (api.ts), linked from
   nowhere on the site. Worked out from the sittings the hub keeps anyway (180 days) as it is read: nothing new is kept, written or sent,
   and no title, time or person leaves this file.
   Counted: a sitting not under way (heard from in the last half hour, still playing), not undone, not ticked by an app (the app said it
   was finished), not brief (trakt.ts: under two minutes played), of a title with a listed length that runs no longer than listed. Ended:
   'stopped' (the app said stop), 'quiet' (it went quiet; Trakt got the sweep's stop). Carried on: a later sitting of the title, not a
   tick alone, that began past its first 10% (one from the start is a rewatch, as front.ts, watched, has it). Next episode: a sitting of
   another episode of the same show (plays.art, the show's picture), not a tick alone, begun after this one and within 30 minutes of
   its last report. Carried on wins: one who moved on and came back had not finished.
   Remove after STOPS_UNTIL (15 Jan 2027, once the last of it has had its 7 days): this file, its route in api.ts ('__report-stops'),
   and its test (tests/api.test.mjs, "where stops land"). Nothing is stored, so nothing is to be deleted. */
import type {Env} from './util';
import {now} from './util';
import {brief} from './trakt';

export const STOPS_FROM = Date.UTC(2026, 11, 11) / 1000, STOPS_TO = Date.UTC(2027, 0, 8) / 1000, STOPS_UNTIL = Date.UTC(2027, 0, 15);
const LOW = 0.7, HIGH = 0.95, NEXT = 1800, BACK = 7 * 86400, QUIET = 1800, FIRST = 0.1;
const startOf = (parts: string) => `CAST(substr(${parts}, 1, instr(${parts}, '-') - 1) AS INTEGER)`;
type Stop = {started: number; updated: number; parts: string | null; position: number; playing: number; duration: number; episode: number; resumed: number; next: number};
export async function reportStops(env: Env, hub: string, time = now()) {
  const rows = (await env.DB.prepare(`SELECT s.started, s.updated, s.parts, s.position, s.playing, p.duration, p.detail LIKE 'Season %' AS episode,
    EXISTS (SELECT 1 FROM sittings r WHERE r.hub = s.hub AND r.person = s.person AND r.item = s.item AND r.undone = 0 AND r.started > s.started AND r.started <= s.updated + ${BACK}
      AND coalesce(r.parts, '') NOT IN ('', 'marked') AND ${startOf('r.parts')} >= p.duration * ${FIRST}) AS resumed,
    EXISTS (SELECT 1 FROM sittings n JOIN plays q ON q.hub = n.hub AND q.person = n.person AND q.item = n.item WHERE p.detail LIKE 'Season %' AND n.hub = s.hub AND n.person = s.person AND n.item <> s.item
      AND q.art = p.art AND p.art <> '' AND q.detail LIKE 'Season %' AND n.undone = 0 AND coalesce(n.parts, '') <> 'marked' AND n.started > s.started AND n.started <= s.updated + ${NEXT}) AS next
    FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE s.hub = ?1 AND s.updated >= ?2 AND s.updated < ?3 AND s.undone = 0 AND p.over = 0 AND p.duration > 0 AND s.position >= p.duration * ${LOW} AND s.position < p.duration * ${HIGH}
      AND (' ' || coalesce(s.parts, '') || ' ') NOT LIKE '% marked %' AND NOT (s.playing = 1 AND s.updated > ?4 - ${QUIET})`).bind(hub, STOPS_FROM, STOPS_TO, time).all<Stop>()).results;
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (brief(row, row.duration)) continue;
    const share = row.position / row.duration, band = share < 0.8 ? '70-80' : share < 0.9 ? '80-90' : '90-95';
    const then = row.resumed ? 'carried on' : row.next ? 'next episode' : time - row.updated < BACK ? 'not known yet' : 'neither';
    const key = [band, row.episode ? 'episode' : 'film', row.playing ? 'quiet' : 'stopped', then].join('|');
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return {from: new Date(STOPS_FROM * 1000).toISOString().slice(0, 10), to: new Date(STOPS_TO * 1000).toISOString().slice(0, 10), until: new Date(STOPS_UNTIL).toISOString().slice(0, 10),
    counts: [...counts].sort(([x], [y]) => x < y ? -1 : 1).map(([key, count]) => {const [band, kind, ended, then] = key.split('|'); return {band, kind, ended, then, count};})};
}
