/* Moving by itself (docs/dev/failover.md, step 4): Home moved to the next listed server when the one in use fails, Streams reported when lookups
   come from another, and the manager told, in one line, when the hub acted or needs them.
   - Home moves only when all three hold (check.ts, appsFail and each server's own check): the apps fail (two people or more in one
     minute lately, from server_people's keyed marks, servers.ts; the only person on a one-person hub; with nobody using it, its own check
     alone); its own check fails twice, at least APART apart, with no pass between (an answer means the trouble is between: nothing moves);
     and the next listed server passes its own check, else the one after. None passes: nothing moves, and the manager is told.
   - The switch is Use this one now's (api.ts, setHost): the hub's data with the listed server in use and the one it was on at the top of the
     list (homesAfter, which setHost uses too), its setups flagged and the changes to pick for noted, then the sync, at once, in the same
     run (native.ts: takeUp switches everyone kept there in step in one batch, then each one's history is filled). Never back by itself: it
     moves again only when the one it is on fails, to the next on the list, which may be the one it left.
   - Streams: lookups already go to the next per request (streams.ts). With lookups failing on the first lately, its own check failing twice
     the same way says lookups have come from the first listed one that passes: said once. Nothing is moved.
   - Each listed server besides the ones in use has its own check once an hour, once for the whole site however many hubs list it
     (servers, below; tiers.ts): the next in line its setup's own check, a server standing by a lighter one. One failing two in a row is
     failing: it sinks below the first that passes, the next in line is made ready if that changed, and it is less cover than the card shows:
     said once. A server that stopped being the next in line keeps its setups a week, then they are left behind (standing).
   Where it runs: the cron only. An app's call through the hub adds nothing to what it did (its failure is noted as a keyed mark, written a
   minute late as the minute is over: servers.ts). Every run (every five minutes) looks at each hub with a list, HUBS a run when all is well:
   the Home server in use's own check, one call, nothing written. Between the fifth minutes a run reads one thing, whether any app failed
   lately (one query, server_people by minute), and only then looks at those hubs. So the first failures are seen the minute after their
   marks land, checked that minute and the next, and everyone switched in that run: about three minutes from the first failures, at
   either pace. Nothing heavy is done in an app's call.
   What is kept, by hub (rows_cache, '#hub', FAILOVER), written only when something failed or was said: each side's own check failing in a
   row (`home`, `streams`: the server, the first and last failure, how many), where streams come from now (`streams.from`), the last move
   (`moved`, for the card), since when no other server passed (`nowhere`), each side's next in line as last made ready (`next`), since when
   each other listed server has stood by (`standing`) and those whose setups were left behind after a week (`cleared`), a server taken off
   the list while its setups go (`leaving`, by side and address: how many there were), and what was said when (`told`), and how the last
   line sent to the address went, whatever it said (`sent`: written as it is sent, sentKept). Each listed
   server's own checks are the site's (tiers.ts), not the hub's.
   Notifications (send, below): to the manager's devices (Web Push, push.ts: each device they turned notifications on at), and to one address
   they may paste besides (the vault, the hub's own, NOTIFY: an ntfy topic is a capability). ntfy, a Discord webhook and a Slack webhook are
   sent their own shape; anything else gets the line as plain text. Two kinds: Switched servers
   (it acted), Needs a look (it needs the manager). The same line is not sent again within QUIET, so a server failing on and off cannot send a burst. A line names servers and
   counts people; never who, never what they watch. The address is never logged; a failure is logged as its status's class. */
import type {Env} from './util';
import {TESTING, getSecret, hosted, logged, now, plain} from './util';
import {HUB_OWNER, readyNext, syncInTurn, unlisted, unlistedHome} from './native';
import {follow, marks} from './graph';
import {changed as homeChanged} from './notice';
import {USED, appsFail, checks, light, vaultQuery} from './check';
import type {Checked} from './check';
import {KEEP, failingOf, healthKey, healthQuery, healthWrite, healthsOf, nextOf, sunk} from './tiers';
import {noteSent, pushTo} from './push';
import type {Note} from './push';
import type {Healths, Side} from './tiers';

export const FAILOVER = 'failover', NOTIFY = 'key:notify';
// LATELY: the marks looked at, from minutes that began this long before the run (they land a minute late: "within two minutes"). APART: the
// two checks' least distance (runs come on the minute). FRESH: a run of failed checks older than this starts again. (USED, as appsFail has
// it: nobody's app seen for that long is nobody using it.) HUBS: hubs looked at a run when all is well. CHECKS: the checks' calls a run, at
// most. HOURLY: how often each listed server is checked (seconds); SERVERS: how many of them a run at most. QUIET: the same line not sent
// again within it. MOVE_CALLS: the calls the sync after a switch may make, as the cron's resend has (foryou.ts). CANDIDATES: the listed
// servers checked at a switch, side by side.
const LATELY = 180, APART = 50, FRESH = 600, HUBS = 6, CHECKS = 12, HOURLY = 3600, SERVERS = 6, QUIET = 6 * 3600, WAIT = 5000, MOVE_CALLS = 16, CANDIDATES = 3;
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
interface Streak {at: string; first: number; last: number; n: number}
export interface Kept {
  home?: Streak; streams?: Streak & {from?: string};
  moved?: {at: number; from: string; to: string; people: number};
  nowhere?: {home?: number; streams?: number};
  next?: {home?: string; streams?: string};
  standing?: Record<string, number>;
  cleared?: string[];
  leaving?: Record<string, {of: number; at: number}>;
  told?: Record<string, number>;
  sent?: {at: number; result: string};
}
export const keptOf = (items: unknown): Kept => {try {const got = JSON.parse(String(items ?? '{}')) as Kept; return got && typeof got === 'object' ? got : {};} catch {return {};}};
const write = (env: Env, hub: string, kept: Kept) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, HUB_OWNER, FAILOVER, now(), JSON.stringify(kept));
/* The Home servers listed after a listed one is put in use (Use this one now, by hand or by itself): the one it was on goes to the top. */
export const homesAfter = (homes: {url: string}[], was: string, to: string) => to === was ? homes : [...(homes.some(one => one.url === to) && was ? [{url: was}] : []), ...homes.filter(one => one.url !== to)];

/* ---------- what is said ---------- */
interface HubData {metaUrl?: string; hostUrl?: string; homesAlso?: {url: string}[]; streamsAlso?: {url: string; missing?: string[]}[]; hostNames?: Record<string, string>}
const listsOf = (env: Env, data: HubData) => {
  const meta = env.AIOM_ORIGIN ?? '', up = env.UP_ORIGIN ?? '';
  return {meta, up, homes: meta ? (data.homesAlso ?? []).map(one => one.url).filter(url => url !== meta) : [], streams: up ? (data.streamsAlso ?? []).map(one => one.url).filter(url => url !== up) : []};
};
/* Servers are named as the manager named them (the hub's `hostNames`, by host: api.ts, setHostName), else as the uptime tracker names them
   (uptime.ts, kept by hub when the Servers card last asked), else by their host. */
export const namesQuery = (env: Env, hub: string) => env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = 'uptime'").bind(hub);
export function namer(items: unknown, own?: Record<string, string>): (url: string) => string {
  const names = new Map<string, string>();
  try {for (const one of JSON.parse(String(items ?? '[]')) as {host?: string; name?: string}[]) if (one?.host && one.name) names.set(one.host, one.name);} catch {/* none */}
  for (const [host, name] of Object.entries(own ?? {})) if (typeof name === 'string' && name.trim()) names.set(host, name.trim());
  return url => {const host = hostOf(url); return names.get(host.toLowerCase()) ?? host;};
}
/* Needs a look, for the card and its notification alike: only what the manager can do something about. */
const nowhereLine = (side: Side, inUse: string) => side === 'home' ? `No other Home server answered, so everyone is still on ${inUse}. Add another one to the list.`
  : `No other Stream server answered, and ${inUse} isn’t answering either. Add another one to the list.`;
const coverLine = (side: Side, name: string, left: number) => `${name} isn’t working: ${side === 'home' ? 'Home has' : 'Streams have'} ${left ? 'one backup fewer' : 'no backup left'}.`;
export function needsOf(site: Env, data: HubData, kept: Kept, healths: Healths, name: (url: string) => string = hostOf): string[] {
  const {meta, up, homes, streams} = listsOf(hosted(site, data), data), out: string[] = [];
  if (kept.nowhere?.home && homes.length) out.push(nowhereLine('home', name(meta)));
  if (kept.nowhere?.streams && streams.length) out.push(nowhereLine('streams', name(up)));
  for (const [side, list] of [['home', homes], ['streams', streams]] as const) {
    // (With no other server answering, that line says it for them all.)
    if (kept.nowhere?.[side]) continue;
    const fallen = list.filter(url => failingOf(healths, side, url));
    for (const url of fallen) out.push(coverLine(side, name(url), list.length - fallen.length));
  }
  return out;
}

/* ---------- notifications ---------- */
/* The request for a line, in the shape the address takes: ntfy (the line, its kind as a Title), a Discord webhook ({content}), a Slack
   webhook ({text}); anything else, the line as plain text. */
export function shaped(address: string, title: string, line: string): {headers: Record<string, string>; body: string} {
  const url = new URL(address), host = url.hostname.toLowerCase();
  if (/^((ptb|canary)\.)?discord(app)?\.com$/.test(host) && url.pathname.startsWith('/api/webhooks/')) return {headers: {'content-type': 'application/json'}, body: JSON.stringify({content: line})};
  if (host === 'hooks.slack.com') return {headers: {'content-type': 'application/json'}, body: JSON.stringify({text: line})};
  if (host === 'ntfy.sh' || host.startsWith('ntfy.')) return {headers: {'content-type': 'text/plain; charset=utf-8', title}, body: line};
  return {headers: {'content-type': 'text/plain; charset=utf-8'}, body: line};
}
// Titles in title case, as notifications are titled (owner, 11 Dec: learned:D-UI-1); their lines stay sentence case.
const TITLES = {acted: 'AIOHub: Switched Servers', needs: 'AIOHub: Needs a Look', test: 'AIOHub: A Test', code: 'AIOHub: Your Code'};
/* On a device (push.ts) each kind is titled as it is elsewhere, without the site's name (the device shows whose it is), opens Hub, Status
   (Needs a look is on top there), and waits a day for a device that is off; Needs a look wakes one sooner. */
const PUSHED: Record<'acted' | 'needs', Omit<Note, 'body'>> = {acted: {title: 'Switched Servers', open: '#/hub/status', ttl: 86400, urgency: 'normal'}, needs: {title: 'Needs a Look', open: '#/hub/status', ttl: 86400, urgency: 'high'}};
/* How the last line sent to the hub's address went (`sent` on the hub's FAILOVER row: the Notifications card's status line, api.ts,
   failoverShown), whatever line it was (a server switch, Needs a look, a test): written beside what is kept as sent, in the same batch,
   so the card shows the latest and the page reads nothing more for it. By hub. */
export const sentKept = (env: Env, hub: string, result: string, at = now()) => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, json_object('sent', json_object('at', ?4, 'result', ?5))) ON CONFLICT (hub, person, kind) DO UPDATE SET items = json_set(CASE WHEN json_valid(rows_cache.items) THEN rows_cache.items ELSE '{}' END, '$.sent', json_object('at', ?4, 'result', ?5))")
  .bind(hub, HUB_OWNER, FAILOVER, at, result);
/* One line sent to the manager: to each of their devices with notifications on (push.ts), and to the hub's address if they set one. What
   the address answered ('ok', the status's class: '4xx', or 'none': no answer); with no address, 'push' when a device was sent it; 'off'
   with neither. Never throws, and says nothing of the address or the devices. (NOTIFY_VIA: only the local test run sets it, and only there
   is it read: the request goes to that stand-in, as <NOTIFY_VIA>/<host><path>.) */
export async function send(env: Env, hub: string, kind: 'acted' | 'needs', line: string, key = '', gate: string | null = 'servers'): Promise<string> {
  // (`gate`: which of the manager's kinds it is, src/data.ts, HUB_KINDS, sent only to their devices with it on; a server's line is
  // 'servers'; none, every device. The address takes every line.)
  const [address, devices] = await Promise.all([getSecret<string>(env, hub, HUB_OWNER, NOTIFY).catch(() => null), pushTo(env, hub, HUB_OWNER, {...PUSHED[kind], body: line}, undefined, gate ?? undefined, false)]);
  const result = address ? await sendTo(env, address, kind, line) : devices.length ? 'push' : 'off';
  // Kept as sent (push.ts, noteSent), the address's answer beside the devices': `key`, the line it told. The address's answer is its
  // latest too (sentKept).
  const note = noteSent(env, hub, HUB_OWNER, kind, key, {title: PUSHED[kind].title, body: line}, [...devices, ...(address ? [result] : [])]);
  if (address) await env.DB.batch([note, sentKept(env, hub, result)]).catch(() => null); else if (devices.length) await note.run().catch(() => null);
  return result;
}
/* The hub's address alone (Send a test, beside it on the card): as above. */
export async function sendAddress(env: Env, hub: string, kind: keyof typeof TITLES, line: string): Promise<string> {
  const address = await getSecret<string>(env, hub, HUB_OWNER, NOTIFY).catch(() => null);
  if (!address) return 'off';
  const result = await sendTo(env, address, kind, line);
  if (kind !== 'code') await env.DB.batch([noteSent(env, hub, HUB_OWNER, kind, '', {title: TITLES[kind].replace(/^AIOHub: /, ''), body: line}, [result]), sentKept(env, hub, result)]).catch(() => null);
  return result;
}
/* The same, to an address given: the code that proves one before it is kept (api.ts, notifyCode). */
export async function sendTo(env: Env, address: string, kind: keyof typeof TITLES, line: string): Promise<string> {
  try {
    const {headers, body} = shaped(address, TITLES[kind], line), url = new URL(address);
    const answer = await fetch(TESTING(env) && env.NOTIFY_VIA ? `${env.NOTIFY_VIA}/${url.host}${url.pathname}` : address, {method: 'POST', redirect: 'manual', headers: {...headers, 'user-agent': 'AIOHub/1.0'}, body, signal: AbortSignal.timeout(WAIT)});
    await answer.body?.cancel().catch(() => null);
    const result = answer.status >= 200 && answer.status < 300 ? 'ok' : `${Math.floor(answer.status / 100)}xx`;
    if (result !== 'ok') console.error('notify', result);
    return result;
  } catch {console.error('notify', 'none'); return 'none';}
}
/* A line said once: not again within QUIET under the same key. What was sent, and when, kept. With nowhere to send it, nothing is noted. */
async function tell(env: Env, hub: string, kept: Kept, at: number, kind: 'acted' | 'needs', key: string, line: string) {
  const told = kept.told ?? {};
  for (const [name, when] of Object.entries(told)) if (at - when >= QUIET) delete told[name];
  if (told[key]) return;
  const result = await send(env, hub, kind, line, key);
  if (result === 'off') return;
  // (`sent` as send wrote it, so this run's write of what is kept leaves it as it is: only the address's answer.)
  kept.told = {...told, [key]: at}; if (result !== 'push') kept.sent = {at, result};
}

/* ---------- the trigger ---------- */
/* A failed check added to its side's run of them; one on another server, or long after the last, starts a new run. */
const failed = (streak: Streak | undefined, url: string, at: number): Streak => streak?.at === url && at - streak.last <= FRESH ? {...streak, last: at, n: streak.n + 1} : {at: url, first: at, last: at, n: 1};
const twice = (streak: Streak) => streak.n >= 2 && streak.last - streak.first >= APART;
type HubRow = {id: string; data: string; version: number; items: string | null; people: number; used: number};
type Marks = {hub: string; server: string; minute: number; n: number}[];
type VaultRow = {owner: string; kind: string; value: string};
/* A listed server's check, noted for the site (tiers.ts): a pass lets everything go; a failure adds to its run, and the second in a row, or
   one `now` (asked at a switch), makes it failing from the first. Those that became failing are added to `fell`. */
function noted(healths: Healths, side: Side, url: string, one: Checked, at: number, fell: Set<string>, now_ = false) {
  const key = healthKey(side, url), was = healths[key];
  if (one.passed) {healths[key] = {n: 0, first: 0, at}; return;}
  const n = (was?.n ?? 0) + 1, first = was?.n ? was.first : at, failing = was?.failing ?? (n >= 2 || now_ ? first : 0);
  healths[key] = {n, first, at, why: one.why === 'refused' ? 'refused' : 'no answer', ...(failing ? {failing} : {})};
  if (failing && !was?.failing) fell.add(key);
}
/* The listed servers at a switch, in order, side by side: each its setup's own check where the hub has one there, else the lighter one. */
async function candidates(env: Env, hub: string, rows: VaultRow[], side: Side, list: string[], meta: string, up: string): Promise<Checked[]> {
  const full = await checks(env, hub, rows, side === 'home' ? list : [], side === 'streams' ? list : [], meta, up), got = side === 'home' ? full.home : full.stream;
  return Promise.all(got.map((one, at) => one.why === 'not ready' ? light(side, list[at]) : one));
}
/* The cron's step (index.ts): `full`, a run on the fifth minute (or every run, every minute); else only hubs whose apps failed lately.
   `time`: the run's (ms); `every`: how often full runs come (ms). True when it moved a hub (the run is then taken). */
export async function failover(site: Env, time: number, every: number, full: boolean): Promise<boolean> {
  const at = Math.floor(time / 1000), minute = Math.floor(at / 60) * 60;
  const marks = site.DB.prepare('SELECT hub, server, minute, count(*) AS n FROM server_people WHERE minute >= ? GROUP BY hub, server, minute').bind(minute - LATELY);
  const listed = (only: string) => site.DB.prepare(`SELECT h.id, h.data, h.version, k.items, (SELECT count(*) FROM secrets s WHERE s.hub = h.id AND s.kind = 'aiom') AS people, EXISTS (SELECT 1 FROM devices d WHERE d.hub = h.id AND d.seen >= ?1) AS used
    FROM hubs h LEFT JOIN rows_cache k ON k.hub = h.id AND k.person = ?2 AND k.kind = ?3 WHERE (json_extract(h.data, '$.homesAlso[0].url') IS NOT NULL OR json_extract(h.data, '$.streamsAlso[0].url') IS NOT NULL) AND h.down <= unixepoch()${only} ORDER BY h.id`);
  let found: Marks, hubs: HubRow[], healths: Healths;
  if (full) {
    const [one, two, three] = await site.DB.batch([marks, listed('').bind(at - USED, HUB_OWNER, FAILOVER), healthQuery(site)]);
    found = one.results as Marks; hubs = two.results as HubRow[]; healths = healthsOf((three.results[0] as {items?: string} | undefined)?.items);
  } else {
    found = (await marks.all<Marks[number]>()).results;
    if (!found.length) return false;
    const [two, three] = await site.DB.batch([listed(' AND h.id IN (SELECT value FROM json_each(?4))').bind(at - USED, HUB_OWNER, FAILOVER, JSON.stringify([...new Set(found.map(row => row.hub))])), healthQuery(site)]);
    hubs = two.results as HubRow[]; healths = healthsOf((three.results[0] as {items?: string} | undefined)?.items);
  }
  const before = JSON.stringify(healths), budget = {left: CHECKS}, fell = new Set<string>();
  // Each listed server's own check, once an hour, once for the site (servers): on full runs, before the hubs are looked at.
  if (full) await servers(site, hubs, healths, at, every, budget, fell);
  // Looked at: any hub with marks lately, something under way, or a server it lists that became failing, first; then, on a full run, HUBS a
  // run in turn by the clock (each hub every run while there are HUBS or fewer). All within CHECKS calls.
  const turns = Math.ceil(hubs.length / HUBS) || 1, run = Math.floor(time / every);
  const listing = (hub: HubRow) => {try {const data = JSON.parse(hub.data) as HubData; return [...(data.homesAlso ?? []).map(one => healthKey('home', one.url)), ...(data.streamsAlso ?? []).map(one => healthKey('streams', one.url))].some(key => fell.has(key));} catch {return false;}};
  const order = hubs.map((hub, n) => {const kept = keptOf(hub.items); return {hub, kept, busy: found.some(row => row.hub === hub.id) || !!(kept.home || kept.streams || kept.nowhere) || listing(hub), turn: full && Math.floor(n / HUBS) === run % turns};})
    .filter(one => one.busy || one.turn).sort((a, b) => Number(b.busy) - Number(a.busy));
  let moved = false;
  for (const one of order) if (await look(site, one.hub, one.kept, found.filter(row => row.hub === one.hub.id), at, full, budget, healths, fell)) {moved = true; break;}
  // What the site found of its listed servers, written when it changed: servers no longer listed by any hub forgotten on a full run.
  if (full) {
    // (The servers in use count as listed: one just left by a switch is listed under its new top only in the data written since.)
    const kept = new Set(hubs.flatMap(hub => {try {const data = JSON.parse(hub.data) as HubData, {meta, up} = listsOf(hosted(site, data), data); return [healthKey('home', meta), healthKey('streams', up), ...(data.homesAlso ?? []).map(one => healthKey('home', one.url)), ...(data.streamsAlso ?? []).map(one => healthKey('streams', one.url))];} catch {return [];}}));
    for (const key of Object.keys(healths)) if (!kept.has(key)) delete healths[key];
  }
  if (JSON.stringify(healths) !== before) await healthWrite(site, healths, at).run();
  return moved;
}
/* Each server listed under the top of any hub's list, checked once an hour (HOURLY, less half a run so a run on the hour is not missed by
   seconds), the longest unchecked first, SERVERS a run at most within the run's calls: once for the site however many hubs list it. The next
   in line of some hub gets its setup's own check, opening that hub's setup there (as the trigger checks a server in use); one standing by,
   or with no setup of the hub's there yet, the lighter one (check.ts, light). Side by side; nothing of any hub is written here. */
async function servers(site: Env, hubs: HubRow[], healths: Healths, at: number, every: number, budget: {left: number}, fell: Set<string>) {
  const all = new Map<string, {side: Side; url: string; hub?: HubRow; env?: Env}>();
  for (const hub of hubs) {
    let data: HubData; try {data = JSON.parse(hub.data) as HubData;} catch {continue;}
    const env = hosted(site, data), lists = listsOf(env, data);
    for (const [side, list] of [['home', lists.homes], ['streams', lists.streams]] as const) {
      const next = nextOf(healths, side, list);
      for (const url of list) {const key = healthKey(side, url); if (!all.has(key) || (url === next && !all.get(key)!.hub)) all.set(key, {side, url, ...(url === next ? {hub, env} : {})});}
    }
  }
  const due = [...all.entries()].filter(([key]) => at - (healths[key]?.at ?? 0) >= HOURLY - every / 2000).sort(([a], [b]) => (healths[a]?.at ?? 0) - (healths[b]?.at ?? 0)).slice(0, Math.min(SERVERS, budget.left));
  if (!due.length) return;
  budget.left -= due.length;
  const vaults = new Map<string, Promise<VaultRow[]>>();
  const vault = (hub: HubRow, env: Env) => {let got = vaults.get(hub.id); if (!got) vaults.set(hub.id, got = vaultQuery(env, hub.id).all<VaultRow>().then(found => found.results)); return got;};
  const got = await Promise.all(due.map(async ([, one]) => {
    if (!one.hub || !one.env) return light(one.side, one.url);
    const [checked] = await candidates(one.env, one.hub.id, await vault(one.hub, one.env), one.side, [one.url], one.env.AIOM_ORIGIN ?? '', one.env.UP_ORIGIN ?? '');
    return checked;
  }));
  due.forEach(([, one], n) => noted(healths, one.side, one.url, got[n], at, fell));
}
type Say = {kind: 'acted' | 'needs'; key: string; line: string};
/* One hub: its servers in use checked (Home on every full run while it has a list, else while its apps fail; Streams while its lookups failed
   lately, or on a full run while something is under way), then its lists' tiers (tiers.ts), and what follows. True when it moved. */
async function look(site: Env, hub: HubRow, kept: Kept, marks: Marks, at: number, full: boolean, budget: {left: number}, healths: Healths, fell: Set<string>): Promise<boolean> {
  const data = JSON.parse(hub.data) as HubData, env = hosted(site, data), {meta, up, homes, streams} = listsOf(env, data), count = Number(hub.people) || 0, used = !!hub.used;
  // The most people failing in one minute lately, on each side; for Home, never from before the last move (the marks name the kind of
  // server, not which).
  const most = (server: string, since = 0) => Math.max(0, ...marks.filter(row => row.server === server && row.minute >= since).map(row => row.n));
  const failing = most('aiometadata', kept.moved?.to === hostOf(meta) ? kept.moved.at : 0), lookups = most('aiostreams');
  const home = homes.length > 0 && (full || appsFail(failing, count, true)), stream = streams.length > 0 && (lookups > 0 || (full && !!kept.streams));
  const calls = Number(home) + Number(stream), says: Say[] = [], before = JSON.stringify(kept);
  let rows: VaultRow[] = [], got: {home: Checked[]; stream: Checked[]} = {home: [], stream: []};
  if (calls && calls <= budget.left) {
    budget.left -= calls;
    rows = (await vaultQuery(env, hub.id).all<VaultRow>()).results;
    got = await checks(env, hub.id, rows, home ? [meta] : [], stream ? [up] : [], meta, up);
  }
  const of = (all: Checked[], url: string) => all.find(one => one.host === hostOf(url));
  let names: ((url: string) => string) | null = null;
  const named = async () => names ??= namer((await namesQuery(env, hub.id).first<{items: string}>().catch(() => null))?.items, data.hostNames);
  // Home: the server in use's own check. Not ready there (no setup of the hub's to open): nothing to say.
  // (`asked`: the servers that failed when asked at a switch: what is said then is the switch's, or that nowhere answered.)
  let moved = '';
  const own = of(got.home, meta), asked = new Set<string>();
  if (own && own.why !== 'not ready') {
    if (own.passed) {delete kept.home; if (kept.nowhere) delete kept.nowhere.home;}
    else {
      kept.home = failed(kept.home, meta, at);
      if (twice(kept.home) && appsFail(failing, count, used)) {
        // The listed ones in order, each checked now, side by side (CANDIDATES at most): the first that passes. Each that fails now counts as
        // failing (tiers.ts), and so does the one in use once it is left.
        const list = homes.slice(0, CANDIDATES), tried = await candidates(env, hub.id, rows, 'home', list, meta, up);
        tried.forEach((one, n) => {if (!one.passed) {noted(healths, 'home', list[n], one, at, fell, true); asked.add(healthKey('home', list[n]));}});
        const to = list.find((_, n) => tried[n].passed) ?? '', name = await named();
        if (to) {
          moved = await switchTo(env, hub, data, to);
          if (moved) {
            healths[healthKey('home', meta)] = {n: kept.home.n, first: kept.home.first, at, why: own.why === 'refused' ? 'refused' : 'no answer', failing: kept.home.first}; fell.add(healthKey('home', meta));
            delete kept.home; if (kept.nowhere) delete kept.nowhere.home;
            kept.moved = {at, from: hostOf(meta), to: hostOf(to), people: used ? failing : 0};
            says.push({kind: 'acted', key: `moved ${to}`, line: `${name(to)} is now in use for Home: ${name(meta)} stopped answering${used ? ` for ${people(failing)}` : ''}.`});
          }
        } else {
          (kept.nowhere ??= {}).home ??= at;
          says.push({kind: 'needs', key: `nowhere home ${meta}`, line: nowhereLine('home', name(meta))});
        }
      }
    }
  }
  // Streams: the first server's own check. Nothing is moved; where lookups come from is said once.
  const first = of(got.stream, up);
  if (first && first.why !== 'not ready') {
    if (first.passed) {delete kept.streams; if (kept.nowhere) delete kept.nowhere.streams;}
    else {
      const from = kept.streams?.at === up ? kept.streams.from : undefined;
      kept.streams = {...failed(kept.streams, up, at), ...(from ? {from} : {})};
      if (!from && !kept.nowhere?.streams && twice(kept.streams)) {
        // (Lookups go only where the hub's setup is: those with none are not asked. Nothing moves, so this is no switch: what it finds of
        // them counts for nothing more.)
        const list = streams.slice(0, CANDIDATES), tried = (await checks(env, hub.id, rows, [], list, meta, up)).stream;
        const next = list.find((_, n) => tried[n].passed), name = await named();
        if (next) {
          kept.streams.from = hostOf(next);
          says.push({kind: 'acted', key: `streams ${hostOf(next)}`, line: `${name(next)} is now in use for streams: ${name(up)} stopped answering.`});
        } else {
          (kept.nowhere ??= {}).streams ??= at;
          says.push({kind: 'needs', key: `nowhere streams ${up}`, line: nowhereLine('streams', name(up))});
        }
      }
    }
  }
  if (kept.nowhere && !kept.nowhere.home && !kept.nowhere.streams) delete kept.nowhere;
  // The lists' tiers (tiers.ts). A server that became failing sinks below the first that passes, and is less cover than the card shows: said
  // once. (Not in the run that moved: the one left goes right below the new top, the order is the switch's, and the move is what is said;
  // the card says the rest.)
  const after: Partial<Record<Side, string[]>> = {};
  for (const [side, list] of [['home', homes], ['streams', streams]] as const) {
    const fallen = list.filter(url => fell.has(healthKey(side, url)) && !asked.has(healthKey(side, url)));
    if (!list.some(url => fell.has(healthKey(side, url)))) continue;
    const name = await named(), left = list.filter(url => !failingOf(healths, side, url)).length;
    if (!moved) for (const url of fallen) says.push({kind: 'needs', key: `cover ${healthKey(side, url)}`, line: coverLine(side, name(url), left)});
    const sank = moved && side === 'home' ? list : sunk(healths, side, list);
    if (sank.join(' ') !== list.join(' ')) after[side] = sank;
  }
  const now_ = moved || (after.home || after.streams ? await reorder(env, hub, data, after) : '');
  const lists = now_ ? listsOf(hosted(site, JSON.parse(now_) as HubData), JSON.parse(now_) as HubData) : {homes, streams};
  // Each side's next in line made ready when it changed (native.ts, readyNext: everyone not in step there is behind on it); each other
  // listed server standing by since when, and its setups left behind after KEEP (unlistedHome, unlisted: as a server taken off the list,
  // a person's own held until its history is read).
  const writes: D1PreparedStatement[] = [], standing = kept.standing ?? {}, cleared = new Set(kept.cleared ?? []), all = new Set<string>();
  for (const [side, list] of [['home', lists.homes], ['streams', lists.streams]] as const) {
    const next = nextOf(healths, side, list);
    if ((kept.next?.[side] ?? '') !== next) {
      if (next) writes.push(...await readyNext(env, hub.id, side, next));
      kept.next = {...kept.next, [side]: next || undefined};
    }
    for (const url of list) {
      const key = healthKey(side, url); all.add(key);
      if (url === next) {delete standing[key]; cleared.delete(key); continue;}
      standing[key] ??= at;
      if (standing[key] <= at - KEEP && !cleared.has(key)) {writes.push(...await (side === 'home' ? unlistedHome(env, hub.id, url) : unlisted(env, hub.id, url))); cleared.add(key);}
    }
  }
  for (const key of Object.keys(standing)) if (!all.has(key)) delete standing[key];
  for (const key of cleared) if (!all.has(key)) cleared.delete(key);
  if (Object.keys(standing).length) kept.standing = standing; else delete kept.standing;
  if (cleared.size) kept.cleared = [...cleared]; else delete kept.cleared;
  if (kept.next && !kept.next.home && !kept.next.streams) delete kept.next;
  if (writes.length) await env.DB.batch(writes);
  let wrote = before;
  const save = async () => {const now_ = JSON.stringify(kept); if (now_ !== wrote) {await write(env, hub.id, kept).run(); wrote = now_;}};
  // Everyone switched at once, in this run, as the sync begins (takeUp); then their history filled a few people a pass, the cron's resend
  // carrying on with the flag until it is done. As a page's sync is answered (api.ts), the flag goes once it is all done.
  if (moved) {
    await save();
    const flagged = (await env.DB.prepare('SELECT at FROM foryou_sync WHERE hub = ?').bind(hub.id).first<{at: number}>())?.at ?? 0;
    const synced = await syncInTurn(env, {id: hub.id, data: moved}, '', MOVE_CALLS).catch(error => {console.error('failover sync', plain(error)); return null;});
    if (synced?.state === 'ok' && !synced.more) await env.DB.prepare('DELETE FROM foryou_sync WHERE hub = ? AND at <= ?').bind(hub.id, flagged).run();
    if (synced) await logged('notice', homeChanged(env, hub.id, synced));
  }
  // Then each line, once (the address's call, five seconds at most each).
  for (const say of says) await tell(env, hub.id, kept, at, say.kind, say.key, say.line);
  await save();
  return !!moved;
}
/* A list under the top reordered by the hub (a server that failed sank: tiers.ts), written only over the data that was read, as switchTo is.
   The data as written, or ''. */
async function reorder(env: Env, hub: HubRow, data: HubData, after: Partial<Record<Side, string[]>>): Promise<string> {
  const pick = <T extends {url: string}>(list: T[] | undefined, urls?: string[]) => urls && list ? urls.map(url => list.find(one => one.url === url)!).filter(Boolean) : list;
  const next = JSON.stringify({...data, homesAlso: pick(data.homesAlso, after.home), streamsAlso: pick(data.streamsAlso, after.streams)});
  const done = await env.DB.prepare('UPDATE hubs SET data = ?1, version = version + 1 WHERE id = ?2 AND version = ?3').bind(next, hub.id, hub.version).run();
  return done.meta.changes ? next : '';
}
/* Use this one now, by the hub itself (api.ts, setHost, does the same by hand): the listed server in use from now on, the one it was on at the
   top of the list, its setups flagged for the sync and the changes to pick for noted. Not asked what it is (it was when it was listed, and
   just passed its own check). Written only over the data that was read: a save meanwhile wins, and the next run looks again. The data as
   written, or '' when it was not. */
async function switchTo(env: Env, hub: HubRow, data: HubData, to: string): Promise<string> {
  const was = data.metaUrl || env.AIOM_ORIGIN || '', homesAlso = homesAfter(data.homesAlso ?? [], was, to), next = JSON.stringify({...data, metaUrl: to, homesAlso: homesAlso.length ? homesAlso : undefined});
  const [done] = await env.DB.batch([env.DB.prepare('UPDATE hubs SET data = ?1, version = version + 1 WHERE id = ?2 AND version = ?3').bind(next, hub.id, hub.version), ...marks(env, 'rows', {hub: hub.id})]);
  if (!done.meta.changes) return '';
  await follow(env, 'rows', {hub: hub.id});
  return next;
}
