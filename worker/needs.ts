/* Needs a look, told (docs/features.md, Notifications). Each new line of a hub's Needs a look (src/data.ts, needsOf: the one rule the page
   shows, read as the manager's page reads it: api.ts, needsNow) is sent once to the manager's notifications (failover.ts, send): the
   person's name and the line ("Ada: Reached today's limit.", "Banks: Strand on Mac hasn't reported plays since 17 Nov. ..."), a line
   that names them itself as it is ("Ada left the hub.": api.ts, leave), or the hub's
   own line alone ("The hub reached today's budget. Plays wait until midnight UTC.", old setups still there past 30 days, no backup in 30
   days, and a busy day, keyed by the day so it is told once a day: api.ts, needsNow; src/data.ts, hubNeedsOf), never what anyone watched.
   A line is new when it was not there at the hub's
   last look, or not within a day: each line still there has its time kept (by hub, rows_cache '#hub', NEEDS, `told`, by person and what it
   is about, the same however its words change), so it is never sent again while it stays, nor within a day of going if it comes back.
   The first look at a hub (no row yet) notes what is there and sends nothing: those lines are not new, and are on the page already.
   Where it runs: the cron, beside the steps (index.ts), only for hubs whose manager has notifications on (a device of theirs with Web
   Push, push.ts, or a confirmed notification address), a hub's turn every EVERY
   seconds at most, HUBS hubs a run, SENDS lines a hub a look (the rest wait for the next). A look reads the hub as its page would (one
   batch, its people's Trakt sign-ins opened, the week's sittings for its paused players) and writes one row; a line is one call to the
   address and one to each device, side by side, five seconds at most each. */
import type {Env} from './util';
import {hosted} from './util';
import {HUB_OWNER} from './native';
import {NOTIFY, send} from './failover';
import {needsNow} from './api';

export const NEEDS = 'needs';
const EVERY = 900, HUBS = 2, SENDS = 5, DAY = 86400;
interface Told {told?: Record<string, number>}
export async function needsTold(site: Env, time = Date.now()): Promise<boolean> {
  const at = Math.floor(time / 1000);
  const hubs = (await site.DB.prepare(`SELECT h.id, h.data, k.items FROM hubs h LEFT JOIN rows_cache k ON k.hub = h.id AND k.person = ?1 AND k.kind = ?3
    WHERE coalesce(k.at, 0) <= ?4 AND (EXISTS (SELECT 1 FROM secrets s WHERE s.hub = h.id AND s.owner = ?1 AND s.kind = ?2) OR EXISTS (SELECT 1 FROM pushes p JOIN sessions n ON n.id = p.session AND n.expires > ?6 WHERE p.hub = h.id AND p.person = ?1))
    ORDER BY coalesce(k.at, 0), h.id LIMIT ?5`).bind(HUB_OWNER, NOTIFY, NEEDS, at - EVERY, HUBS, at).all<{id: string; data: string; items: string | null}>()).results;
  for (const hub of hubs) {
    const env = hosted(site, JSON.parse(hub.data)), first = hub.items === null;
    let kept: Told = {}; try {kept = JSON.parse(hub.items ?? '{}') as Told;} catch {kept = {};}
    const was = kept.told ?? {}, told: Record<string, number> = {};
    // What went over a day ago is forgotten: back, it is new again.
    for (const [key, when] of Object.entries(was)) if (at - when < DAY) told[key] = when;
    let sends = 0;
    for (const need of await needsNow(env, hub, at)) {
      const key = `${need.person.id} ${need.key}`;
      if (first || told[key]) {told[key] = at; continue;}
      if (sends >= SENDS) continue;
      sends++;
      // (The hub's own line, at its daily budget, names nobody; someone's who left names them itself: "Ada left the hub.")
      const result = await send(env, hub.id, 'needs', need.person.id === HUB_OWNER || need.left ? need.text : `${need.person.name}: ${need.text}`);
      if (result !== 'off') told[key] = at;
    }
    await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub.id, HUB_OWNER, NEEDS, at, JSON.stringify({told})).run();
  }
  return false;
}
