/* Needs a look, told (docs/dev/features.md, Notifications). Each new line of a hub's Needs a look (src/data.ts, needsOf: the one rule the page
   shows, read as the manager's page reads it: api.ts, needsNow) is sent once to the manager's notifications (failover.ts, send): the
   person's name and the line ("Ada: Reached today's limit.", "Jonah: Looks like they're watching on Strand on Mac, but it isn't sending their progress ..."), a line
   that names them itself as it is ("Ada left the hub.": api.ts, leave), or the hub's
   own line alone ("The hub reached today's budget. Plays start again in about 2 hours.", or before it, "The hub has used about 32,000 of today's
   40,000, with about 7,600 left. It resets in about 6 hours."; old setups still there past 30 days, no backup in BACKUP_EVERY
   (7 days), the database past 70% of today's reads, by the day too, Trakt refusing the hub's own app: api.ts, needsNow; src/data.ts, hubNear, hubNeedsOf), never what anyone watched.
   A line is new when it was not there at the hub's
   last look, or not within a day: each line still there has its time kept (by hub, rows_cache '#hub', NEEDS, `told`, by person and what it
   is about, the same however its words change), so it is never sent again while it stays, nor within a day of going if it comes back.
   Someone's reached line and the hub's near and reached lines are about the day and the whole they are measured against (`limit <day>
   <whole>`, `near <day> <whole>`, `budget <day> <whole>`: the day today's counts are for, the limit or budget with what was added
   today), so after Add 10% today the new
   whole is told of again, near and reached, once each; never again for one whole (owner, 29 Dec: learned:D-NT-9). A raise that leaves the
   hub past 80% of its new whole tells its near line at once, with what is left.
   The first look at a hub (no row yet) notes what is there and sends nothing: those lines are not new, and are on the page already.
   A member with notifications on a device is told their own lines in the same look (members.ts: their daily limit near or reached,
   Trakt to sign in to again, an app that stopped reporting plays, a player of theirs left on one spot: members.ts), each kind
   at most once a day (their limit's near and reached once for each day and whole, a left player once for each time it is left), to the
   devices with that kind on. Each one sent is kept 30 days
   (push.ts, noteSent: to whom, its kind and key, what it said, how many places it reached).
   Where it runs: the cron, beside the steps (index.ts), only for hubs whose manager has notifications on (a device of theirs with Web
   Push, push.ts, or a confirmed notification address), or a member a device, a hub's turn every EVERY
   seconds at most, HUBS hubs a run, SENDS lines a hub a look (the rest wait for the next). A look reads the hub as its page would (one
   batch, its people's Trakt sign-ins opened, the week's sittings for its paused players) and writes one row; a line is one call to the
   address and one to each device, side by side, five seconds at most each. */
import type {Env} from './util';
import {hosted} from './util';
import {HUB_OWNER} from './native';
import {NOTIFY, send} from './failover';
import {needsNow} from './api';
import type {Usage} from './api';
import {linesOf, pick} from './members';
import type {Told as MembersTold} from './members';
import {pushTo} from './push';
import {hubKindOf} from '../src/data';

export const NEEDS = 'needs';
// MEMBER_SENDS: a member's lines sent a look at most, every member together (the rest wait for the next).
const EVERY = 900, HUBS = 2, SENDS = 5, MEMBER_SENDS = 10, DAY = 86400;
interface Told {told?: Record<string, number>; members?: Partial<MembersTold>}
export async function needsTold(site: Env, time = Date.now()): Promise<boolean> {
  const at = Math.floor(time / 1000), devices = (who: string) => `EXISTS (SELECT 1 FROM pushes p JOIN sessions n ON n.id = p.session AND n.expires > ?6 WHERE p.hub = h.id AND ${who})`;
  // Each hub whose manager has notifications on (`manager`), or with members who have them on a device (`members`).
  const hubs = (await site.DB.prepare(`SELECT * FROM (SELECT h.id, h.data, k.items, k.at, EXISTS (SELECT 1 FROM secrets s WHERE s.hub = h.id AND s.owner = ?1 AND s.kind = ?2) OR ${devices('p.person = ?1')} AS manager,
    (SELECT json_group_array(DISTINCT p.person) FROM pushes p JOIN sessions n ON n.id = p.session AND n.expires > ?6 WHERE p.hub = h.id AND p.person != ?1) AS members
    FROM hubs h LEFT JOIN rows_cache k ON k.hub = h.id AND k.person = ?1 AND k.kind = ?3 WHERE coalesce(k.at, 0) <= ?4) WHERE manager OR members != '[]'
    ORDER BY coalesce(at, 0), id LIMIT ?5`).bind(HUB_OWNER, NOTIFY, NEEDS, at - EVERY, HUBS, at).all<{id: string; data: string; items: string | null; manager: number; members: string}>()).results;
  for (const hub of hubs) {
    // (A manager with nowhere to be told has the lines there now noted, as on a first look: they are not new once they turn it on.)
    const env = hosted(site, JSON.parse(hub.data)), first = hub.items === null || !hub.manager, members = new Set(JSON.parse(hub.members || '[]') as string[]);
    let kept: Told = {}; try {kept = JSON.parse(hub.items ?? '{}') as Told;} catch {kept = {};}
    const was = kept.told ?? {}, told: Record<string, number> = {};
    // What went over a day ago is forgotten: back, it is new again.
    for (const [key, when] of Object.entries(was)) if (at - when < DAY) told[key] = when;
    let sends = 0;
    const usage: Usage[] = [], needs = await needsNow(env, hub, at, usage);
    for (const need of needs) {
      const key = `${need.person.id} ${need.key}`;
      if (first || told[key]) {told[key] = at; continue;}
      if (sends >= SENDS) continue;
      sends++;
      // (The hub's own line, at its daily budget, names nobody; someone's who left names them itself: "Ada left the hub.")
      // (To the manager's devices with its kind on: src/data.ts, hubKindOf; learned:D-NT-6.)
      const result = await send(env, hub.id, 'needs', need.person.id === HUB_OWNER || need.left ? need.text : `${need.person.name}: ${need.text}`, key, hubKindOf(need.person.id === HUB_OWNER, need.key) ?? null);
      if (result !== 'off') told[key] = at;
    }
    // The members with a device on: their own lines (members.ts), each kind to the devices that have it on.
    const lines = usage.filter(one => members.has(one.id)).flatMap(one => linesOf({...one, needs: needs.filter(need => need.person.id === one.id).map(need => need.key)}, at));
    const chosen = pick(lines, kept.members ?? {}, at), sent = chosen.send.slice(0, MEMBER_SENDS);
    for (const line of chosen.send.slice(MEMBER_SENDS)) {delete chosen.kept.told[`${line.person} ${line.key}`]; delete chosen.kept.last[`${line.person} ${line.kind}`];}
    // (The limits' kept six hours, a paused player's one: arriving later, it may be long closed and the line no longer true.)
    for (const line of sent) await pushTo(env, hub.id, line.person, {title: line.title, body: line.body, open: line.open, ttl: line.kind === 'near' || line.kind === 'limit' ? 6 * 3600 : line.kind === 'paused' ? 3600 : DAY, urgency: 'normal'}, undefined, line.kind, {key: line.key});
    const keep = Object.keys(chosen.kept.told).length || Object.keys(chosen.kept.last).length ? {members: chosen.kept} : {};
    await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub.id, HUB_OWNER, NEEDS, at, JSON.stringify({told, ...keep})).run();
  }
  return false;
}
