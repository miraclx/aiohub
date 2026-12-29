/* Stream sources checked (learned:D-AD-2). Every stream source a hub added by its link (a custom source: data.addons, `custom` with a
   `url`) that is on for someone (the hub's sources, a group's or a person's still in the hub) is asked, every ADDON_EVERY seconds (15
   minutes), what a player app would ask it: its manifest, then its streams for one well-known title (PROBE). Built-in sources have no
   link of the hub's: AIOStreams asks them itself, and its own server is watched as the hub's servers are (failover.ts).
   - Each check is one of: ok (it answered with streams; or its manifest says it serves nothing the check asks for, so the manifest is
     all there is to ask); none (it answered with no playable stream for the title and never had one for it: "no streams for this title",
     not a problem); failed (no answer within WAIT for the manifest or STREAMS_WAIT for the streams, a status that isn't 2xx, a redirect, or an answer that isn't JSON or has no `streams`);
     empty (it answered with no playable stream where its last good answer had some: the case of 25 Dec 2026, when MovieBox answered play
     with a 23-second stand-in clip and Pithos returned nothing, unseen for about 15 hours). A stream with no link to play but words saying
     why (an error stream, as Pithos sends) gives its own words as the reason: trimmed, links taken out, cut to SAID_MOST characters.
   - Two problem checks in a row (failed or empty, TROUBLE) is trouble, since the first of them. Then whoever runs the hub is told once
     (failover.ts, send: their devices with "A stream source having trouble" on, src/data.ts HUB_KINDS, and their address; kept in
     notes_sent as the hub's own Needs a look line, keyed "#hub addon <id> <since>", so Recent names its kind), and not again until it
     recovers and has trouble anew. A line off on every device is not noted as told, so it goes once a switch is on again while it
     stands. Trouble ends only at the second good check in a row (ok or none, RECOVER; owner, 29 Dec): one good check keeps it, its
     line and its "since", and sends nothing, and a problem check between starts the count again, so a computer that wakes for a
     moment while it sleeps no longer ends its source's trouble (and sends a new notice at the next sleep) each time. Recovering says
     nothing (owner's default, 25 Dec): the line on its row and on Status just goes. A new link (Configure) starts its run of checks
     again; whether it ever had streams stays, as it is the same source.
   - What is kept: one row a source (addon_checks, migrations/0113 and 0125), its latest check and what "since" and "had streams" need; no history.
     Keyed by the hub and the source's id in its list, never its link: the link can hold the source's setup and keys, so it is never
     written to that table (only a short hash, to see a new one), logged, shown to anyone but the manager (who set it), or put in a
     notice. Only the manager's page reads it (api.ts, the state's addonTrouble).
   Where it runs: the cron, sharing each run (steps.ts), riding the runs the Worker is woken for anyway, so it adds no request to the
   day's count. The sources of a run are asked side by side, so the step waits WAIT + STREAMS_WAIT (23 seconds) at most for them, and
   then SENDS notices at most one after the other (each its devices, then its address, five seconds each at most): 43 seconds in all. Workers Free allows about fifty outside calls a run, shared with the step that takes it, so a run checks CALLS / 2
   sources at most (two calls each, side by side), the longest unchecked first, across every hub: at the five-minute pace that is
   nine sources each quarter hour, at every minute 45; a hub with more is checked a little less often, never all at once. At most SENDS
   notices a run (each one call to the address and one to each device); one held back goes at that source's next check if the trouble
   stands. Sources no longer listed, or off for everyone, are forgotten once a quarter hour. */
import type {Env} from './util';
import {TESTING, firstIn, sha} from './util';
import {HUB_OWNER} from './native';
import {send} from './failover';
import {addonToldSaid} from '../src/data';

/* The title asked for: The Shawshank Redemption (1994, tt0111161), first on IMDb's Top 250 for decades and in every general catalogue,
   with releases of every kind, so a general stream source that answers anything answers it; and a film, which most sources serve. A
   source whose manifest takes only shows is asked for Breaking Bad's first episode (tt0903747, season 1, episode 1), as widely held.
   One whose manifest takes neither (other kinds, or ids that are not IMDb's) has its manifest checked alone. */
export const PROBE = {movie: 'tt0111161', series: 'tt0903747:1:1'};
// ADDON_EVERY: seconds between checks of a source. CALLS: outside calls a run at most. WAIT: the manifest's time to answer, as the hub's
// other checks and the manifest read for a new source give (check.ts, api.ts addon-name). STREAMS_WAIT: the streams' time to answer,
// about what AIOStreams and the apps give a source (owner, 29 Dec: a source that looks titles up as it is asked, as Pithos does through
// its tunnel, takes up to 14 seconds and was cut off at 8 while it worked). MOST: the longest answer read (a Worker on the
// Free plan has about ten milliseconds of processor time a run; a longer answer to a streams request counts as streams). SENDS: notices a
// run. SAID_MOST: the longest reason kept. TROUBLE: problem checks in a row that make trouble. RECOVER: good checks in a row that end it.
export const ADDON_EVERY = 900, TROUBLE = 2, RECOVER = 2;
const CALLS = 6, WAIT = 8000, STREAMS_WAIT = 15_000, MOST = 2_000_000, SENDS = 2, SAID_MOST = 160;

/* What one check found: whether it answered as a stream source does, and how many playable streams it gave (null: none asked for). */
export interface Found {answered: boolean; streams: number | null; reason?: string}
/* The latest check of a source, as kept (addon_checks). While trouble stands, `state` and `reason` are its last problem check's, and
   `good` counts the good checks since it (0 otherwise). */
export interface Kept {link: string; at: number; state: 'ok' | 'none' | 'failed' | 'empty'; n: number; since: number | null; reason: string | null; had: number; told: number; good: number}

/* Which streams to ask a manifest's source for: its `stream` resource (a name, or an object with its own types and id prefixes), by
   the types and id prefixes it takes (the resource's own, else the manifest's), the film first. null: nothing the check asks for. A
   manifest naming no resources is read as an old one that serves streams. */
type Resource = string | {name?: unknown; types?: unknown; idPrefixes?: unknown} | null;
export function probeOf(manifest: Record<string, unknown>): string | null {
  const resources = Array.isArray(manifest.resources) ? manifest.resources as Resource[] : null;
  const stream = resources === null ? {} : resources.find(one => one === 'stream' || (!!one && typeof one === 'object' && one.name === 'stream'));
  if (stream === undefined || stream === null) return null;
  const own = typeof stream === 'object' ? stream : {}, list = (value: unknown) => Array.isArray(value) ? value.filter((one): one is string => typeof one === 'string') : null;
  const types = list(own.types) ?? list(manifest.types) ?? [], prefixes = list(own.idPrefixes) ?? list(manifest.idPrefixes);
  const takes = (id: string) => !prefixes?.length || prefixes.some(prefix => id.startsWith(prefix));
  if (types.includes('movie') && takes(PROBE.movie)) return `movie/${PROBE.movie}`;
  if (types.includes('series') && takes(PROBE.series)) return `series/${PROBE.series}`;
  return null;
}
/* A source's own words for its trouble, as kept and said: one line, links and markup taken out, SAID_MOST characters at most. */
export function saidOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  const text = [...value.replace(/\b(?:https?|stremio):\/\/\S+/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim()];
  return text.length > SAID_MOST ? `${text.slice(0, SAID_MOST - 1).join('').trimEnd()}…` : text.join('');
}
/* A streams answer read: its playable streams (a link to play: `url`, `infoHash` or `ytId`), or, with none, the first error stream's
   words (its description, else its title, else its name). An `externalUrl` alone opens a page, not a stream. */
export function streamsOf(body: unknown): Found {
  const list = body && typeof body === 'object' && Array.isArray((body as {streams?: unknown}).streams) ? (body as {streams: unknown[]}).streams : null;
  if (!list) return {answered: false, streams: null};
  const each = list.filter((one): one is Record<string, unknown> => !!one && typeof one === 'object');
  const playable = each.filter(one => ['url', 'infoHash', 'ytId'].some(key => typeof one[key] === 'string' && !!(one[key] as string).trim())).length;
  if (playable) return {answered: true, streams: playable};
  const reason = each.map(one => saidOf(one.description) || saidOf(one.title) || saidOf(one.name)).find(Boolean);
  return {answered: true, streams: 0, ...(reason ? {reason} : {})};
}
/* One check's state from the last (`was`, null for none), the link's hash now, and what it found, at `at` (unix seconds). A good check
   (ok, or none) while trouble stands keeps it, as it was, until RECOVER of them come in a row. */
export function judged(was: Kept | null, link: string, found: Found, at: number): Kept {
  const fresh = !was || was.link !== link, had = was?.had ?? 0, run = fresh ? {n: 0, since: null, told: 0, good: 0} : {n: was.n, since: was.since, told: was.told, good: was.good};
  if (!found.answered) return {link, at, state: 'failed', n: run.n + 1, since: run.since ?? at, reason: null, had, told: run.told, good: 0};
  if (found.streams === 0 && had) return {link, at, state: 'empty', n: run.n + 1, since: run.since ?? at, reason: found.reason ?? null, had, told: run.told, good: 0};
  const now = found.streams === null || found.streams > 0 ? {state: 'ok' as const, had: found.streams ? 1 : had} : {state: 'none' as const, had: 0};
  if (was && run.n >= TROUBLE && run.good + 1 < RECOVER) return {...was, link, at, had: now.had, good: run.good + 1};
  return {link, at, ...now, n: 0, since: null, reason: null, told: 0, good: 0};
}

/* ---------- asking ---------- */
// (ADDONS_VIA: the test run's stand-in for every addon host, read only there, as api.ts, addon-name, reads it.)
const via = (env: Env, url: string) => TESTING(env) && env.ADDONS_VIA ? (at => `${env.ADDONS_VIA}/${at.host}${at.pathname}${at.search}`)(new URL(url)) : url;
const BIG = Symbol('big');
/* One call: its JSON, BIG for an answer past MOST, undefined for no good answer. Its words are never logged. */
async function asked(env: Env, url: string, wait: number): Promise<unknown> {
  try {
    const answer = await fetch(via(env, url), {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(wait)});
    if (answer.status < 200 || answer.status > 299) {await answer.body?.cancel().catch(() => undefined); return undefined;}
    if (Number(answer.headers.get('content-length')) > MOST) {await answer.body?.cancel().catch(() => undefined); return BIG;}
    const text = await answer.text();
    return text.length > MOST ? BIG : JSON.parse(text);
  } catch {return undefined;}
}
/* A source checked: its manifest, then its streams for the title its manifest takes, from the address its link gives (the link with
   /stream/<type>/<id>.json in place of /manifest.json and what follows it, as a player app asks). */
export async function checkOne(env: Env, url: string): Promise<Found> {
  const manifest = await asked(env, url, WAIT);
  if (manifest === BIG) return {answered: true, streams: null};
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) return {answered: false, streams: null};
  const probe = probeOf(manifest as Record<string, unknown>);
  if (!probe) return {answered: true, streams: null};
  const body = await asked(env, `${url.replace(/\/manifest\.json(\?.*)?$/, '')}/stream/${probe}.json`, STREAMS_WAIT);
  return body === BIG ? {answered: true, streams: 1} : streamsOf(body);
}

/* ---------- the step ---------- */
/* Whether a source (`addon`, in hub `hub` whose data is `data`) is on for someone: the hub's sources, a group's, or the sources of a
   person still in the hub. */
const onFor = (hub: string, data: string, addon: string) => `(EXISTS (SELECT 1 FROM json_each(${data}, '$.defaults.sources') s WHERE s.value = ${addon})
  OR EXISTS (SELECT 1 FROM groups g, json_each(g.data, '$.settings.sources') s WHERE g.hub = ${hub} AND s.value = ${addon})
  OR EXISTS (SELECT 1 FROM people p, json_each(p.data, '$.settings.sources') s WHERE p.hub = ${hub} AND p.left_at = 0 AND s.value = ${addon}))`;
const LISTED = "json_extract(a.value, '$.custom') = 1 AND json_extract(a.value, '$.url') LIKE 'https://%'";
/* The sources due a check (none since ?1), the longest unchecked first, ?2 at most, each with its last check. */
const DUE = `SELECT h.id AS hub, json_extract(a.value, '$.id') AS addon, json_extract(a.value, '$.url') AS url, json_extract(a.value, '$.name') AS name,
  c.link, c.at, c.state, c.n, c.since, c.reason, c.had, c.told, c.good FROM hubs h JOIN json_each(h.data, '$.addons') a LEFT JOIN addon_checks c ON c.hub = h.id AND c.addon = json_extract(a.value, '$.id')
  WHERE coalesce(c.at, 0) <= ?1 AND ${LISTED} AND ${onFor('h.id', 'h.data', "json_extract(a.value, '$.id')")} ORDER BY coalesce(c.at, 0), h.id, addon LIMIT ?2`;
/* The rows of sources no longer listed, or off for everyone. */
const GONE = `DELETE FROM addon_checks WHERE NOT EXISTS (SELECT 1 FROM hubs h, json_each(h.data, '$.addons') a WHERE h.id = addon_checks.hub AND json_extract(a.value, '$.id') = addon_checks.addon AND ${LISTED} AND ${onFor('h.id', 'h.data', 'addon_checks.addon')})`;
type Due = {hub: string; addon: string; url: string; name: string | null; link: string | null; at: number | null; state: Kept['state'] | null; n: number | null; since: number | null; reason: string | null; had: number | null; told: number | null; good: number | null};
/* The cron's step (steps.ts): `time`, the run's (ms); `every`, how often runs come (ms). True when it checked any. */
export async function addonChecks(env: Env, time: number, every: number): Promise<boolean> {
  const at = Math.floor(time / 1000), due = at - ADDON_EVERY + Math.floor(every / 2000), writes: D1PreparedStatement[] = [];
  const rows = (await env.DB.prepare(DUE).bind(due, Math.floor(CALLS / 2)).all<Due>()).results;
  if (firstIn(time, ADDON_EVERY * 1000, every)) writes.push(env.DB.prepare(GONE));
  if (rows.length) {
    const found = await Promise.all(rows.map(row => checkOne(env, row.url).catch((): Found => ({answered: false, streams: null}))));
    let sends = 0;
    for (const [n, row] of rows.entries()) {
      const link = (await sha(row.url)).slice(0, 16), was: Kept | null = row.at === null ? null : {link: row.link ?? '', at: row.at, state: row.state ?? 'ok', n: row.n ?? 0, since: row.since, reason: row.reason, had: row.had ?? 0, told: row.told ?? 0, good: row.good ?? 0};
      const kept = judged(was, link, found[n], at);
      // (Told at a problem check alone: one held back is not sent at a good check while the trouble stands.)
      if (kept.n >= TROUBLE && !kept.told && !kept.good && sends < SENDS) {
        sends++;
        const name = (row.name ?? '').trim() || 'A stream source', what = kept.state === 'failed' ? 'answer' as const : 'streams' as const;
        const result = await send(env, row.hub, 'needs', addonToldSaid(name, {what, ...(kept.reason ? {reason: kept.reason} : {})}), `${HUB_OWNER} addon ${row.addon} ${kept.since}`, 'addons');
        if (result !== 'off') kept.told = at;
      }
      writes.push(env.DB.prepare(`INSERT INTO addon_checks (hub, addon, link, at, state, n, since, reason, had, told, good) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (hub, addon) DO UPDATE SET
        link = excluded.link, at = excluded.at, state = excluded.state, n = excluded.n, since = excluded.since, reason = excluded.reason, had = excluded.had, told = excluded.told, good = excluded.good`)
        .bind(row.hub, row.addon, kept.link, kept.at, kept.state, kept.n, kept.since, kept.reason, kept.had, kept.told, kept.good));
    }
  }
  if (writes.length) await env.DB.batch(writes);
  return rows.length > 0;
}
/* The manager's view (api.ts, the state's addonTrouble): the sources in the hub's list having trouble now, in the list's order. */
export const addonTroubleQuery = (env: Env, hub: string) => env.DB.prepare(`SELECT addon, state, since, reason FROM addon_checks WHERE hub = ? AND n >= ${TROUBLE}`).bind(hub);
export function addonTroubleOf(rows: unknown[], addons: {id: string; name: string; custom?: boolean; url?: string}[]) {
  const by = new Map((rows as {addon: string; state: string; since: number | null; reason: string | null}[]).map(row => [row.addon, row]));
  return addons.flatMap(addon => {const row = addon.custom && addon.url ? by.get(addon.id) : undefined; return row && row.since ? [{id: addon.id, name: addon.name, what: row.state === 'failed' ? 'answer' as const : 'streams' as const, since: row.since, ...(row.reason ? {reason: row.reason} : {})}] : [];});
}
