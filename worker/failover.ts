/* Moving by itself (docs/failover.md, step 4): Home moved to the next listed server when the one in use fails, Streams reported when lookups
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
   - Each listed server besides the ones in use has its own check once an hour (a hub an hour in turn when there are several, in the run forty
     minutes into it); one failing two in a row is less cover than the card shows: said once.
   Where it runs: the cron only. An app's call through the hub adds nothing to what it did (its failure is noted as a keyed mark, written a
   minute late as the minute is over: servers.ts). Every run (every five minutes) looks at each hub with a list, HUBS a run when all is well:
   the Home server in use's own check, one call, nothing written. Between the fifth minutes a run reads one thing, whether any app failed
   lately (one query, server_people by minute), and only then looks at those hubs. So the first failures are seen the minute after their
   marks land, checked that minute and the next, and everyone switched in that run: about three minutes from the first failures, at
   either pace. Nothing heavy is done in an app's call.
   What is kept, by hub (rows_cache, '#hub', FAILOVER), written only when something failed or was said: each side's own check failing in a
   row (`home`, `streams`: the server, the first and last failure, how many), where streams come from now (`streams.from`), the last move
   (`moved`, for the card), since when no other server passed (`nowhere`), each listed server's hourly checks failed in a row (`cover`), and
   what was said when (`told`, `sent`).
   Notifications (notify, below): one address the manager pastes (the vault, the hub's own, NOTIFY: an ntfy topic is a capability), off until
   then. ntfy, a Discord webhook and a Slack webhook are sent their own shape; anything else gets the line as plain text. Two kinds: It acted,
   It needs you. The same line is not sent again within QUIET, so a server failing on and off cannot send a burst. A line names servers and
   counts people; never who, never what they watch. The address is never logged; a failure is logged as its status's class. */
import type {Env} from './util';
import {TESTING, firstIn, getSecret, hosted, logged, now, plain} from './util';
import {HUB_OWNER, syncInTurn} from './native';
import {flag, noteChanges} from './foryou';
import {changed as homeChanged} from './notice';
import {USED, appsFail, checks, vaultQuery} from './check';
import type {Checked} from './check';

export const FAILOVER = 'failover', NOTIFY = 'key:notify';
// LATELY: the marks looked at, from minutes that began this long before the run (they land a minute late: "within two minutes"). APART: the
// two checks' least distance (runs come on the minute). FRESH: a run of failed checks older than this starts again. (USED, as appsFail has
// it: nobody's app seen for that long is nobody using it.) HUBS: hubs looked at a run when all is well. CHECKS: the checks' calls a run, at
// most. COVER, COVER_AT, COVERS: how often (seconds), in which run of that time (ms into it) and for how many hubs at once the listed servers'
// own checks are made (six calls a hub at most). QUIET: the same line not sent again within it. MOVE_CALLS: the calls the sync after a switch
// may make, as the cron's resend has (foryou.ts).
const LATELY = 180, APART = 50, FRESH = 600, HUBS = 6, CHECKS = 12, COVER = 3600, COVER_AT = 2_400_000, COVERS = 1, QUIET = 6 * 3600, WAIT = 5000, MOVE_CALLS = 16;
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;
interface Streak {at: string; first: number; last: number; n: number}
export interface Kept {
  home?: Streak; streams?: Streak & {from?: string};
  moved?: {at: number; from: string; to: string; people: number};
  nowhere?: {home?: number; streams?: number};
  cover?: Record<string, number>;
  told?: Record<string, number>;
  sent?: {at: number; result: string};
}
export const keptOf = (items: unknown): Kept => {try {const got = JSON.parse(String(items ?? '{}')) as Kept; return got && typeof got === 'object' ? got : {};} catch {return {};}};
const write = (env: Env, hub: string, kept: Kept) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, HUB_OWNER, FAILOVER, now(), JSON.stringify(kept));
/* The Home servers listed after a listed one is put in use (Use this one now, by hand or by itself): the one it was on goes to the top. */
export const homesAfter = (homes: {url: string}[], was: string, to: string) => to === was ? homes : [...(homes.some(one => one.url === to) && was ? [{url: was}] : []), ...homes.filter(one => one.url !== to)];

/* ---------- what is said ---------- */
interface HubData {metaUrl?: string; hostUrl?: string; homesAlso?: {url: string}[]; streamsAlso?: {url: string}[]}
const listsOf = (env: Env, data: HubData) => {
  const meta = env.AIOM_ORIGIN ?? '', up = env.UP_ORIGIN ?? '';
  return {meta, up, homes: meta ? (data.homesAlso ?? []).map(one => one.url).filter(url => url !== meta) : [], streams: up ? (data.streamsAlso ?? []).map(one => one.url).filter(url => url !== up) : []};
};
/* Needs a look, for the card and It needs you alike: only what the manager can do something about. */
const nowhereLine = (side: 'home' | 'streams', inUse: string) => side === 'home' ? `No other Home server answered, so everyone is still on ${hostOf(inUse)}. Add another one to the list.`
  : `No other Streams server answered, and ${hostOf(inUse)} isn’t answering either. Add another one to the list.`;
const coverLine = (side: 'home' | 'streams', url: string, left: number) => `${hostOf(url)} no longer passes its check: ${side === 'home' ? 'Home has' : 'Streams have'} ${left ? 'one server fewer to go to' : 'nowhere else to go'}.`;
const coverKey = (side: string, url: string) => `${side} ${url}`;
export function needsOf(site: Env, data: HubData, kept: Kept): string[] {
  const {meta, up, homes, streams} = listsOf(hosted(site, data), data), out: string[] = [];
  if (kept.nowhere?.home && homes.length) out.push(nowhereLine('home', meta));
  if (kept.nowhere?.streams && streams.length) out.push(nowhereLine('streams', up));
  for (const [side, list] of [['home', homes], ['streams', streams]] as const) {
    const fallen = list.filter(url => (kept.cover?.[coverKey(side, url)] ?? 0) >= 2);
    for (const url of fallen) out.push(coverLine(side, url, list.length - fallen.length));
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
const TITLES = {acted: 'AIOHub: It acted', needs: 'AIOHub: It needs you', test: 'AIOHub: A test', code: 'AIOHub: Your code'};
/* One line sent to the hub's address: 'ok', the status's class ('4xx'), 'none' (no answer), or 'off' (no address). Never throws, and says
   nothing of the address. (NOTIFY_VIA: only the local test run sets it, and only there is it read: the request goes to that stand-in, as
   <NOTIFY_VIA>/<host><path>.) */
export async function send(env: Env, hub: string, kind: keyof typeof TITLES, line: string): Promise<string> {
  const address = await getSecret<string>(env, hub, HUB_OWNER, NOTIFY).catch(() => null);
  return address ? sendTo(env, address, kind, line) : 'off';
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
/* A line said once: not again within QUIET under the same key. What was sent, and when, kept. With no address, nothing is noted. */
async function tell(env: Env, hub: string, kept: Kept, at: number, kind: 'acted' | 'needs', key: string, line: string) {
  const told = kept.told ?? {};
  for (const [name, when] of Object.entries(told)) if (at - when >= QUIET) delete told[name];
  if (told[key]) return;
  const result = await send(env, hub, kind, line);
  if (result === 'off') return;
  kept.told = {...told, [key]: at}; kept.sent = {at, result};
}

/* ---------- the trigger ---------- */
/* A failed check added to its side's run of them; one on another server, or long after the last, starts a new run. */
const failed = (streak: Streak | undefined, url: string, at: number): Streak => streak?.at === url && at - streak.last <= FRESH ? {...streak, last: at, n: streak.n + 1} : {at: url, first: at, last: at, n: 1};
const twice = (streak: Streak) => streak.n >= 2 && streak.last - streak.first >= APART;
type HubRow = {id: string; data: string; version: number; items: string | null; people: number; used: number};
type Marks = {hub: string; server: string; minute: number; n: number}[];
/* The cron's step (index.ts): `full`, a run on the fifth minute (or every run, every minute); else only hubs whose apps failed lately.
   `time`: the run's (ms); `every`: how often full runs come (ms). True when it moved a hub (the run is then taken). */
export async function failover(site: Env, time: number, every: number, full: boolean): Promise<boolean> {
  const at = Math.floor(time / 1000), minute = Math.floor(at / 60) * 60;
  const marks = site.DB.prepare('SELECT hub, server, minute, count(*) AS n FROM server_people WHERE minute >= ? GROUP BY hub, server, minute').bind(minute - LATELY);
  const listed = (only: string) => site.DB.prepare(`SELECT h.id, h.data, h.version, k.items, (SELECT count(*) FROM secrets s WHERE s.hub = h.id AND s.kind = 'aiom') AS people, EXISTS (SELECT 1 FROM devices d WHERE d.hub = h.id AND d.seen >= ?1) AS used
    FROM hubs h LEFT JOIN rows_cache k ON k.hub = h.id AND k.person = ?2 AND k.kind = ?3 WHERE (json_extract(h.data, '$.homesAlso[0].url') IS NOT NULL OR json_extract(h.data, '$.streamsAlso[0].url') IS NOT NULL)${only} ORDER BY h.id`);
  let found: Marks, hubs: HubRow[];
  if (full) {
    const [one, two] = await site.DB.batch([marks, listed('').bind(at - USED, HUB_OWNER, FAILOVER)]);
    found = one.results as Marks; hubs = two.results as HubRow[];
  } else {
    found = (await marks.all<Marks[number]>()).results;
    if (!found.length) return false;
    hubs = (await listed(' AND h.id IN (SELECT value FROM json_each(?4))').bind(at - USED, HUB_OWNER, FAILOVER, JSON.stringify([...new Set(found.map(row => row.hub))])).all<HubRow>()).results;
  }
  // Looked at: any hub with marks lately, or something under way, first; then, on a full run, HUBS a run in turn by the clock (each hub every
  // run while there are HUBS or fewer); and in the run forty minutes into each hour, COVERS hubs in turn by the hour have their listed
  // servers checked. All within CHECKS calls.
  const turns = Math.ceil(hubs.length / HUBS) || 1, run = Math.floor(time / every), hour = Math.floor(time / 3_600_000), pages = Math.ceil(hubs.length / COVERS) || 1, budget = {left: CHECKS};
  const covering = full && firstIn(time, COVER * 1000, every, COVER_AT);
  const order = hubs.map((hub, n) => {const kept = keptOf(hub.items); return {hub, kept, busy: found.some(row => row.hub === hub.id) || !!(kept.home || kept.streams || kept.nowhere), turn: full && Math.floor(n / HUBS) === run % turns, cover: covering && Math.floor(n / COVERS) === hour % pages};})
    .filter(one => one.busy || one.turn || one.cover).sort((a, b) => Number(b.busy) - Number(a.busy));
  for (const one of order) if (await look(site, one.hub, one.kept, found.filter(row => row.hub === one.hub.id), at, full, one.cover, budget)) return true;
  return false;
}
type Say = {kind: 'acted' | 'needs'; key: string; line: string};
/* One hub: its servers in use checked (Home on every full run while it has a list, else while its apps fail; Streams while its lookups failed
   lately, or on a full run while something is under way), its listed servers when it is their hour, and what follows. True when it moved. */
async function look(site: Env, hub: HubRow, kept: Kept, marks: Marks, at: number, full: boolean, cover: boolean, budget: {left: number}): Promise<boolean> {
  const data = JSON.parse(hub.data) as HubData, env = hosted(site, data), {meta, up, homes, streams} = listsOf(env, data), count = Number(hub.people) || 0, used = !!hub.used;
  // The most people failing in one minute lately, on each side; for Home, never from before the last move (the marks name the kind of
  // server, not which).
  const most = (server: string, since = 0) => Math.max(0, ...marks.filter(row => row.server === server && row.minute >= since).map(row => row.n));
  const failing = most('aiometadata', kept.moved?.to === hostOf(meta) ? kept.moved.at : 0), lookups = most('aiostreams');
  const home = homes.length > 0 && (full || appsFail(failing, count, true)), stream = streams.length > 0 && (lookups > 0 || (full && !!kept.streams));
  const others = cover ? {homes, streams} : {homes: [], streams: []}, calls = Number(home) + Number(stream) + others.homes.length + others.streams.length;
  if (!calls || calls > budget.left) return false;
  budget.left -= calls;
  const rows = (await vaultQuery(env, hub.id).all<{owner: string; kind: string; value: string}>()).results;
  const got = await checks(env, hub.id, rows, [...(home ? [meta] : []), ...others.homes], [...(stream ? [up] : []), ...others.streams], meta, up);
  const of = (all: Checked[], url: string) => all.find(one => one.host === hostOf(url)), says: Say[] = [], before = JSON.stringify(kept);
  // The listed servers' own checks, once an hour: one failing two in a row (not one still getting ready) is less cover than the card shows.
  if (cover) {
    const was = kept.cover ?? {}, now_: Record<string, number> = {};
    for (const [side, list, all] of [['home', others.homes, got.home], ['streams', others.streams, got.stream]] as const) for (const url of list) {
      const one = of(all, url); if (one && !one.passed && one.why !== 'not ready') now_[coverKey(side, url)] = (was[coverKey(side, url)] ?? 0) + 1;
    }
    for (const [side, list] of [['home', homes], ['streams', streams]] as const) for (const url of list) if (now_[coverKey(side, url)] === 2)
      says.push({kind: 'needs', key: `cover ${coverKey(side, url)}`, line: coverLine(side, url, list.filter(other => (now_[coverKey(side, other)] ?? 0) < 2).length)});
    if (Object.keys(now_).length) kept.cover = now_; else delete kept.cover;
  }
  // Home: the server in use's own check. Not ready there (no setup of the hub's to open): nothing to say.
  let moved = '';
  const own = home ? of(got.home, meta) : undefined;
  if (own && own.why !== 'not ready') {
    if (own.passed) {delete kept.home; if (kept.nowhere) delete kept.nowhere.home;}
    else {
      kept.home = failed(kept.home, meta, at);
      if (twice(kept.home) && appsFail(failing, count, used)) {
        // The next on the list that passes its own check, else the one after (side by side, at most three calls).
        const next = (await checks(env, hub.id, rows, homes, [], meta, up)).home.find(one => one.passed), to = next ? homes.find(url => hostOf(url) === next.host)! : '';
        if (to) {
          moved = await switchTo(env, hub, data, to);
          if (moved) {
            delete kept.home; if (kept.nowhere) delete kept.nowhere.home;
            kept.moved = {at, from: hostOf(meta), to: hostOf(to), people: used ? failing : 0};
            says.push({kind: 'acted', key: `moved ${to}`, line: `Moved to ${hostOf(to)}: ${hostOf(meta)} stopped answering${used ? ` for ${people(failing)}` : ''}.`});
          }
        } else {
          (kept.nowhere ??= {}).home ??= at;
          says.push({kind: 'needs', key: `nowhere home ${meta}`, line: nowhereLine('home', meta)});
        }
      }
    }
  }
  // Streams: the first server's own check. Nothing is moved; where lookups come from is said once.
  const first = stream ? of(got.stream, up) : undefined;
  if (first && first.why !== 'not ready') {
    if (first.passed) {delete kept.streams; if (kept.nowhere) delete kept.nowhere.streams;}
    else {
      const from = kept.streams?.at === up ? kept.streams.from : undefined;
      kept.streams = {...failed(kept.streams, up, at), ...(from ? {from} : {})};
      if (!from && !kept.nowhere?.streams && twice(kept.streams)) {
        const next = (await checks(env, hub.id, rows, [], streams, meta, up)).stream.find(one => one.passed);
        if (next) {
          kept.streams.from = next.host;
          says.push({kind: 'acted', key: `streams ${next.host}`, line: `Streams are coming from ${next.host}: ${hostOf(up)} stopped answering.`});
        } else {
          (kept.nowhere ??= {}).streams ??= at;
          says.push({kind: 'needs', key: `nowhere streams ${up}`, line: nowhereLine('streams', up)});
        }
      }
    }
  }
  if (kept.nowhere && !kept.nowhere.home && !kept.nowhere.streams) delete kept.nowhere;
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
/* Use this one now, by the hub itself (api.ts, setHost, does the same by hand): the listed server in use from now on, the one it was on at the
   top of the list, its setups flagged for the sync and the changes to pick for noted. Not asked what it is (it was when it was listed, and
   just passed its own check). Written only over the data that was read: a save meanwhile wins, and the next run looks again. The data as
   written, or '' when it was not. */
async function switchTo(env: Env, hub: HubRow, data: HubData, to: string): Promise<string> {
  const was = data.metaUrl || env.AIOM_ORIGIN || '', homesAlso = homesAfter(data.homesAlso ?? [], was, to), next = JSON.stringify({...data, metaUrl: to, homesAlso: homesAlso.length ? homesAlso : undefined});
  const [done] = await env.DB.batch([env.DB.prepare('UPDATE hubs SET data = ?1, version = version + 1 WHERE id = ?2 AND version = ?3').bind(next, hub.id, hub.version), flag(env, hub.id)]);
  if (!done.meta.changes) return '';
  await noteChanges(env, hub.id).catch(error => console.error('note changes', plain(error)));
  return next;
}
