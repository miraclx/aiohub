/* Bring your history: what someone watched in another app (Stremio, AIOStreams, AIOMetadata, Trakt's export, Letterboxd, a list), put
   into their own AIOMetadata setup by its own import, through the hub (owner, 29 Dec: learned:D-HI-1; docs/dev/features.md).
   - The way in is their setup's import, as their own page there has it (AIOMetadata 4.3.2, historyTransfer.ts, read at tag v4.3.2):
     a session opened with the setup's password (history.ts, session), then the file sent as it came, first without `apply` (it matches
     every title and answers what would change, writing nothing), then with `apply=1` (it starts a job there, and its state is asked).
     It only adds: the newer state of each title wins, a viewing is never added twice, and nothing is sent to Trakt or MDBList.
   - The file passes through: the page sends it, the hub sends it on as it came and keeps none of it (PRIVACY.md). A Stremio library
     is read by the page itself, from Stremio, with the person's sign-in: the hub never sees their email or password (src/bring.tsx).
   - One import goes into one person, theirs alone: every profile the file holds goes into their setup's main profile (`me`) or is
     left out, and the hub makes that choice itself (`map`): nothing the page sends can name anyone else, or another profile.
   - Who: the person, from their own page; their manager only while they have not joined (as their accounts: api.ts, `theirs`).
     After that the manager is told nothing of it: not that it ran, not what came over.
   - Read back: once the job there is done (seen by the page as it waits, else by the cron: brought, below), their history is read once
     (history.ts, exported) and the titles watched there that the hub had not seen otherwise are kept by hub and person (rows_cache,
     BROUGHT) as words alone, read by seen.ts beside Trakt's; the same read is kept as their copy (history.ts, storing), and Home is
     marked as changed (graph.ts, 'played'), so its saved rows are made again. Never plays: not on Activity, nor in their year.
   - Kept (BROUGHT): `ids`, those words; `read`, when (seconds); `last`, the latest import's source, day and counts, for their card;
     `job`, an import started and not read back yet. Nothing of the file, no titles, dates or ratings. With the person, and the hub. */
import type {Env} from './util';
import {dec, hosted, now, stayed, unseal} from './util';
import {exported, session, storing} from './history';
import {seenOf, seenKeys, word} from './seen';
import {marks} from './graph';

export const BROUGHT = 'brought';
export const SOURCES = ['stremio', 'aiostreams', 'aiometadata', 'trakt', 'letterboxd', 'list'] as const;
export type Source = typeof SOURCES[number];
/* MOST: the largest file their setup's own page takes (AIOMetadata 4.3.2, ownPage.ts, ownPageImportMb: 32 MB unless its server says
   otherwise, under the 64 MB any import takes). A three-year Stremio library is a few MB. WAIT: a call's time to answer; SEND: sending the
   file, matching titles by name is slow (a Letterboxd export of 1,500 films takes a couple of minutes there; it answers "still matching"
   and is asked again). LOOK: how long a page waits before the cron finishes an import for it. PAGE: how long a session there is used
   again (its own last 12 or 24 hours). VERSION: the AIOMetadata that has this import (4.3.0). */
export const MOST = 32 * 1_048_576;
const WAIT = 10_000, SEND = 90_000, LOOK = 120, PAGE = 600_000, VERSION = [4, 3];
const HEADERS = {accept: 'application/json', 'user-agent': 'AIOHub/1.0'};
type Setup = {uuid: string; password: string; at?: string};
type Kinds = 'playstate' | 'watches' | 'ratings' | 'watchlist' | 'dropped';
const KINDS: Kinds[] = ['playstate', 'watches', 'ratings', 'watchlist', 'dropped'];
/* What came over, in the card's words: films and episodes (each title once, new or newer than here), viewings, the watchlist, ratings, shows
   stopped. */
export interface Counts {titles: number; viewings: number; watchlist: number; ratings: number; dropped: number}
export interface Kept {ids: string[]; read: number; last?: {from: Source; at: number; counts: Counts; stopped?: {done: number; total: number}}; job?: {from: Source; at: number; counts: Counts}}
export const broughtIn = (text: string | null | undefined): Kept => {
  try {const kept = JSON.parse(text ?? '') as Partial<Kept>; return {...kept, ids: Array.isArray(kept.ids) ? kept.ids.filter(id => typeof id === 'string') : [], read: Number(kept.read) || 0};}
  catch {return {ids: [], read: 0};}
};
const keptOf = async (env: Env, hub: string, person: string) => broughtIn((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, BROUGHT).first<{items: string}>())?.items);
const write = (env: Env, hub: string, person: string, kept: Kept, at = now()) => env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2)
  ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`).bind(hub, person, BROUGHT, at, JSON.stringify(kept));

/* Their setup and where it is: none for someone with no setup of their own (still on the hub's). */
async function setupOf(env: Env, hub: string, person: string, data: string): Promise<{setup: Setup; origin: string} | null> {
  const row = await env.DB.prepare("SELECT value FROM secrets WHERE hub = ? AND owner = ? AND kind = 'aiom'").bind(hub, person).first<{value: string}>();
  const setup = row && await unseal<Setup>(env, `${hub}/${person}/aiom`, row.value);
  return setup?.uuid ? {setup, origin: setup.at || hosted(env, JSON.parse(data) as {metaUrl?: string}).AIOM_ORIGIN!} : null;
}
/* Whether a Home server has the import (4.3 or later), by what it says it is (GET /api/config, its addonVersion: one call). One that has
   it is taken to for an hour by this copy of the Worker; one that has not is asked again each time, so the card shows as soon as it is
   updated. One that does not answer is taken to have it: the import says so itself if it can't be reached. */
const versions = new Map<string, {has: boolean; until: number}>();
async function hasImport(origin: string): Promise<boolean> {
  const was = versions.get(origin); if (was && was.until > Date.now()) return true;
  const got = await fetch(`${origin}/api/config`, {headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(WAIT)}).then(answer => answer.status === 200 ? answer.json() as Promise<{addonVersion?: unknown}> : null, () => null);
  if (typeof got?.addonVersion !== 'string') return true;
  const [major = 0, minor = 0] = got.addonVersion.split('.').map(Number), has = major > VERSION[0] || (major === VERSION[0] && minor >= VERSION[1]);
  if (versions.size > 200) versions.clear();
  if (has) versions.set(origin, {has, until: Date.now() + 3_600_000});
  return has;
}
/* A session there, used again for PAGE by this copy (a page asks how far a job is every 3 seconds: one call each, not two). */
const pages = new Map<string, {token: string; until: number}>();
async function pageOf(hub: string, person: string, origin: string, setup: Setup, fresh = false): Promise<string> {
  const key = `${hub}/${person}/${setup.uuid}`, was = pages.get(key);
  if (!fresh && was && was.until > Date.now()) return was.token;
  const token = await session(origin, setup, WAIT);
  if (token !== 'off' && token !== 'later') {if (pages.size > 200) pages.clear(); pages.set(key, {token, until: Date.now() + PAGE});} else pages.delete(key);
  return token;
}
const board = (origin: string, setup: Setup) => `${origin}/api/dashboard/jellyfin/${setup.uuid}/import`;
type Job = {status?: string; done?: number; total?: number} | null;
/* How the job there is going: its state, 'later' (no answer) or 'off'. One call (two when the session had ended). */
async function jobThere(hub: string, person: string, origin: string, setup: Setup): Promise<Job | 'later' | 'off'> {
  for (const fresh of [false, true]) {
    const page = await pageOf(hub, person, origin, setup, fresh);
    if (page === 'off' || page === 'later') return page;
    const got = await fetch(board(origin, setup), {headers: {...HEADERS, 'x-own-page': page}, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
    if (got?.status === 401 && !fresh) {await got.body?.cancel(); continue;}
    if (!got || got.status === 429 || got.status >= 500) {await got?.body?.cancel(); return 'later';}
    return got.status === 200 ? ((await got.json().catch(() => null)) as {job?: Job} | null)?.job ?? null : (await got.body?.cancel(), 'off');
  }
  return 'later';
}

/* ---------- what is said ---------- */
/* What their setup's import said, in the person's words (src/bring.tsx shows them in place). None names a server. */
export const SAID = {
  unreachable: 'Your hub can’t reach your history right now. Nothing was changed. Try again in a few minutes.',
  big: `This file is too big to bring in one go (over ${MOST / 1_048_576} MB).`,
  zip: 'This zip is too big once opened.',
  newer: 'This file is from a newer AIOMetadata than your hub can read. Your manager can update it.',
  unread: 'This isn’t a file we can read.',
  running: 'You’re already bringing history over. This waits until it’s done.',
  none: 'Your Home can’t bring history in yet. Your manager can update it.',
};
const refusal = (error: string) => /larger than the import limit once unpacked/.test(error) ? SAID.zip : /newer version of AIOMetadata/.test(error) ? SAID.newer : /^That file is over/.test(error) ? SAID.big : SAID.unread;
/* An unmatched title's reason, as the person reads it (AIOMetadata 4.3.2's own words: its history readers). */
export const REASONS: [RegExp, string][] = [
  [/^No match on LumiereDB or TMDB/, 'Not found under this name and year'],
  [/^LumiereDB and TMDB could not be reached/, 'Couldn’t be looked up just now. Try again later to bring it.'],
  [/^No id this server can use/, 'Not a title your apps know'],
  [/^Watched marks saved without a position/, 'Marked watched without saying which episode'],
  [/^Only the last watched episode could be placed/, 'Only the last episode you watched could be placed'],
  [/^No runtime to place the paused position/, 'Its length isn’t known, so where you stopped can’t be placed'],
];
const reasonOf = (reason: string) => REASONS.find(([said]) => said.test(reason))?.[1] ?? 'Couldn’t be read from the file';
type Section = {added?: number; updated?: number; unchanged?: number};
const countsOf = (counts: Partial<Record<Kinds, Section>> | undefined): Counts => {
  const of = (kind: Kinds, updated = true) => (Number(counts?.[kind]?.added) || 0) + (updated ? Number(counts?.[kind]?.updated) || 0 : 0);
  return {titles: of('playstate'), viewings: of('watches', false), watchlist: of('watchlist'), ratings: of('ratings'), dropped: of('dropped', false)};
};
/* The preview as the page shows it: counts by kind (`counts`; `here`, titles already as they are here), each source profile and whether
   it comes into theirs (`profiles`), what couldn't be matched and why (200 at most, `unmatched` the whole count), and the films whose name
   and year fit more than one (`picks`). Nothing else of the answer. */
function previewOf(got: Record<string, unknown>) {
  const counts = got.counts as Partial<Record<Kinds, Section>> | undefined, mapping = (got.mapping ?? {}) as Record<string, string | null>;
  const listed = Array.isArray(got.unmatched) ? got.unmatched as {name?: unknown; reason?: unknown}[] : [], ambiguous = Array.isArray(got.ambiguous) ? got.ambiguous as Record<string, unknown>[] : [];
  return {
    counts: countsOf(counts), here: Number(counts?.playstate?.unchanged) || 0, writes: Number(got.writes) || 0,
    profiles: (Array.isArray(got.sources) ? got.sources as {key?: unknown; name?: unknown}[] : []).map(one => ({key: String(one.key ?? ''), name: String(one.name ?? '').slice(0, 100), me: typeof mapping[String(one.key ?? '')] === 'string'})),
    unmatched: listed.slice(0, 200).map(one => ({name: String(one.name ?? '').slice(0, 160), why: reasonOf(String(one.reason ?? ''))})), unmatchedCount: Number(got.unmatchedCount) || listed.length,
    picks: ambiguous.slice(0, 50).map(one => ({key: String(one.key ?? ''), name: String(one.name ?? '').slice(0, 160), picked: Number(one.picked) || null,
      options: (Array.isArray(one.options) ? one.options as Record<string, unknown>[] : []).slice(0, 6).map(option => ({tmdb: Number(option.tmdb) || 0, title: String(option.title ?? '').slice(0, 160), year: Number(option.year) || null, poster: typeof option.poster === 'string' && /^https:\/\//.test(option.poster) ? option.poster : null, overview: String(option.overview ?? '').slice(0, 300)}))})),
  };
}

/* ---------- the route: /api/people/:id/import ---------- */
export type Answer = {status: number; body: Record<string, unknown>};
const said = (status: number, message: string): Answer => ({status, body: {message}});
/* `asked`: the query the page sent. Only these go on, checked here: `name` (the file's), `picks` (a film for each name and year that fit
   more than one), `skip` (kinds left out), `me` (the file's profiles that are theirs), `apply`. `map` is the hub's own, from `me`. */
function queryOf(asked: URLSearchParams): {query: URLSearchParams; me: string[] | null} | string {
  const query = new URLSearchParams();
  if (asked.has('map')) return 'Choose which profiles are you.';
  const name = (asked.get('name') ?? '').slice(0, 200); if (name && /^[^\u0000-\u001f\u007f]*$/.test(name)) query.set('name', name);
  const skip = (asked.get('skip') ?? '').split(',').filter(kind => (KINDS as string[]).includes(kind)); if (skip.length) query.set('skip', skip.join(','));
  if (asked.has('picks')) {
    let picks: unknown; try {picks = JSON.parse(asked.get('picks')!);} catch {return 'The film choices couldn’t be read.';}
    if (!picks || typeof picks !== 'object' || Array.isArray(picks) || Object.entries(picks).some(([key, tmdb]) => !/^[0-9a-f]{16}$/.test(key) || !(Number.isInteger(tmdb) && (tmdb as number) > 0)) || Object.keys(picks).length > 500) return 'The film choices couldn’t be read.';
    query.set('picks', JSON.stringify(picks));
  }
  let me: string[] | null = null;
  if (asked.has('me')) {
    try {me = JSON.parse(asked.get('me')!) as string[];} catch {return 'Choose which profiles are you.';}
    if (!Array.isArray(me) || me.length > 50 || me.some(key => typeof key !== 'string' || key.length > 64 || !/^[^\u0000-\u001f\u007f]*$/.test(key))) return 'Choose which profiles are you.';
  }
  if (asked.get('apply') === '1') {if (!me?.length) return 'Choose at least one profile that’s you.'; query.set('apply', '1');}
  return {query, me};
}
/* The page's file, sent on to their setup as it came (a preview, or with `apply` the job), and what it said, in the page's terms. */
export async function bring(env: Env, hub: {id: string; data: string}, person: string, request: Request, url: URL): Promise<Answer> {
  const from = (SOURCES as readonly string[]).includes(url.searchParams.get('from') ?? '') ? url.searchParams.get('from') as Source : null;
  if (!from) return said(400, 'Where is it from?');
  const asked = queryOf(url.searchParams);
  if (typeof asked === 'string') return said(400, asked);
  if (Number(request.headers.get('content-length')) > MOST) return said(413, SAID.big);
  if (!request.body) return said(400, SAID.unread);
  const mine = await setupOf(env, hub.id, person, hub.data);
  if (!mine) return said(409, SAID.none);
  const {setup, origin} = mine, {query, me} = asked;
  // The map: every profile named `me` into their main profile; any other the file holds is left out by their setup, which takes a profile
  // the map does not name as left out (historyTransfer.ts, receiveHistoryImport). Without `me` (the first preview), their setup's own
  // first guess: their main profile from the file's main one, or one of the same name.
  if (me) query.set('map', JSON.stringify(Object.fromEntries(me.map(key => [key, '']))));
  // (The session this copy opened lately, if any: a Letterboxd file still matching is sent again every few seconds, and each import
  // there counts toward the 30 an hour their setup takes from one person.)
  const page = await pageOf(hub.id, person, origin, setup);
  if (page === 'later') return said(503, SAID.unreachable);
  if (page === 'off') return said(409, SAID.none);
  const got = await fetch(`${board(origin, setup)}?${query}`, {method: 'POST', headers: {...HEADERS, 'content-type': 'application/octet-stream', 'x-own-page': page}, body: request.body, signal: AbortSignal.timeout(SEND)}).catch(() => null);
  const body = got ? await got.json().catch(() => null) as Record<string, unknown> | null : null;
  if (got?.status === 401) pages.delete(`${hub.id}/${person}/${setup.uuid}`);
  if (!got || got.status === 401 || got.status === 429 || got.status >= 500) return said(503, SAID.unreachable);
  if (got.status === 404) return said(409, SAID.none);
  if (got.status === 413) return said(413, SAID.big);
  if (got.status === 409) return said(409, SAID.running);
  if (got.status === 400) return said(400, refusal(String(body?.error ?? '')));
  // Still matching (a Letterboxd file, or a list without ids): how far, and the page sends it again.
  if (got.status === 202 && body?.matching) {const at = body.matching as {done?: number; total?: number}; return {status: 200, body: {matching: {done: Number(at.done) || 0, total: Number(at.total) || 0}}};}
  if (!body || (got.status !== 200 && got.status !== 202)) return said(503, SAID.unreachable);
  const preview = previewOf(body);
  if (query.get('apply') !== '1') return {status: 200, body: preview};
  // Started: kept as waiting to be read back, with what it is bringing, for the card and the cron. (`job`, as it is there.)
  const kept = await keptOf(env, hub.id, person), job = body.job as Job;
  await write(env, hub.id, person, {...kept, job: {from, at: Date.now(), counts: preview.counts}}).run();
  return {status: 200, body: {...preview, job: {status: 'running', done: Number(job?.done) || 0, total: Number(job?.total) || preview.writes}}};
}
/* The card's state: whether their Home server has the import (`can`), the latest import (`last`), and one under way (`job`, how far:
   asked there each time, and once it is done, read back here, at once). */
export async function broughtState(env: Env, hub: {id: string; data: string}, person: string): Promise<Record<string, unknown>> {
  const [kept, mine] = await Promise.all([keptOf(env, hub.id, person), setupOf(env, hub.id, person, hub.data)]);
  const can = !!mine && await hasImport(mine.origin), shown = {can, ...(kept.last ? {last: kept.last} : {})};
  if (!kept.job || !mine) return shown;
  const job = await jobThere(hub.id, person, mine.origin, mine.setup);
  if (job === 'later' || job === 'off' || job?.status === 'running') return {...shown, job: {status: 'running', from: kept.job.from, done: job && typeof job === 'object' ? Number(job.done) || 0 : 0, total: job && typeof job === 'object' ? Number(job.total) || 0 : 0}};
  const ended = await readBack(env, hub.id, person, mine, kept, job);
  // (Done there, not read back yet: still under way, as the page sees it; the cron reads it back.)
  if (!ended) return {...shown, job: {status: 'running', from: kept.job.from, done: Number(job?.done) || 0, total: Number(job?.total) || 0}};
  return {...shown, ...(ended.last ? {last: ended.last} : {}), job: {status: ended.last?.stopped ? 'stopped' : 'done', from: kept.job.from, done: Number(job?.done) || 0, total: Number(job?.total) || 0}};
}
/* An import there that ended (done, failed or broken off, or no longer known there): their history read once, the titles watched there
   kept as words (each once, under every id it has there: a Stremio title is written under its IMDb and TMDB ids alike), with what it
   brought for their card, the read kept as their copy, and Home marked changed. Its line there is cleared (DELETE: AIOMetadata keeps one
   an import, with its file's name and counts). Three calls, with a session open; none written when their history isn't read. */
async function readBack(env: Env, hub: string, person: string, mine: {setup: Setup; origin: string}, kept: Kept, job: Job): Promise<Kept | null> {
  const {setup, origin} = mine, page = await pageOf(hub, person, origin, setup), asked = Date.now(), open = page === 'off' || page === 'later' ? '' : page;
  // (A session there that ended since: once more with a new one.)
  let file = await exported(origin, setup, WAIT, open);
  if (file === 'off' && open) file = await exported(origin, setup, WAIT);
  if (!(file instanceof Uint8Array)) return null;
  type Rows = Partial<Record<Kinds, {profile?: unknown; videoId?: unknown; played?: unknown}[]>>;
  const history = ((): Rows | null => {try {return JSON.parse(dec.decode(file)) as Rows;} catch {return null;}})();
  if (!history) return null;
  // What is watched there now, in their main profile (the one every import goes into): a film once by each id, a show by its episodes.
  const there = new Set<string>();
  const list = (kind: Kinds) => Array.isArray(history[kind]) ? history[kind]! : [];
  for (const row of [...list('playstate').filter(row => row?.played === true), ...list('watches')]) {
    if (!row || typeof row !== 'object') continue;
    if (row.profile !== '' && row.profile !== undefined) continue;
    const id = /^(tt\d+|tmdb:\d+)(:\d+:\d+)?$/.exec(String(row.videoId ?? '')); if (!id) continue;
    const type = id[2] ? 'series' : 'movie', said = word(type, id[1].startsWith('tt') ? {imdb: id[1]} : {tmdb: Number(id[1].slice(5))});
    if (said) there.add(said);
  }
  // Kept: what was kept before and is still watched there, and what is watched there that nothing else here has.
  const before = new Set(kept.ids), {keys} = await seenOf(env, hub, person), seen = (said: string) => {const part = /^([ms])(\d*)(tt\d+)?$/.exec(said)!; return seenKeys({id: part[3] ?? `tmdb:${part[2]}`, type: part[1] === 'm' ? 'movie' : 'series', tmdb: Number(part[2]) || undefined}).some(key => keys.has(key));};
  const ids = [...there].filter(said => before.has(said) || !seen(said));
  const stopped = job && job.status !== 'done' && Number(job.total) > Number(job.done) ? {done: Number(job.done) || 0, total: Number(job.total) || 0} : undefined;
  const {job: was, ...rest} = kept, next: Kept = {...rest, ids, read: now(), ...(was ? {last: {from: was.from, at: was.at, counts: was.counts, ...(stopped ? {stopped} : {})}} : {})};
  await env.DB.batch([write(env, hub, person, next), await storing(env, hub, person, file, asked), ...marks(env, 'played', {hub, person})]);
  if (page !== 'off' && page !== 'later') await fetch(board(origin, setup), {method: 'DELETE', headers: {...HEADERS, 'x-own-page': page}, signal: AbortSignal.timeout(WAIT)}).then(got => got.body?.cancel(), () => null);
  return next;
}
/* A step of the run (steps.ts): an import whose page closed before it was read back, one a run, the one waiting longest first. A page
   still open asks every 3 seconds and reads it back itself within seconds of it ending, so the run looks at one only once it is LOOK
   old; a job still running there is looked at again LOOK later. (A page and a run reading the same one back at once write the same
   thing twice: no harm.) Four calls at most. Answers whether it called anyone. */
export async function broughtStep(env: Env): Promise<boolean> {
  const time = now(), row = await env.DB.prepare(`SELECT r.hub, r.person, r.items, h.data FROM rows_cache r JOIN hubs h ON h.id = r.hub WHERE r.kind = ?1 AND r.at <= ?2 AND json_type(r.items, '$.job') = 'object'
    AND ${stayed('r.hub', 'r.person')} ORDER BY r.at LIMIT 1`).bind(BROUGHT, time - LOOK).first<{hub: string; person: string; items: string; data: string}>();
  if (!row) return false;
  const kept = broughtIn(row.items), mine = await setupOf(env, row.hub, row.person, row.data);
  // (No setup of their own any more: nothing to read back, and nothing waits.)
  if (!mine || !kept.job) {const {job: _, ...rest} = kept; await write(env, row.hub, row.person, rest as Kept, time).run(); return false;}
  const job = await jobThere(row.hub, row.person, mine.origin, mine.setup);
  if (job === 'later' || job === 'off' || job?.status === 'running' || !(await readBack(env, row.hub, row.person, mine, kept, job))) await env.DB.prepare('UPDATE rows_cache SET at = ?4 WHERE hub = ?1 AND person = ?2 AND kind = ?3').bind(row.hub, row.person, BROUGHT, time).run();
  return true;
}
/* For Background work (api.ts, the state's jobs): when an import was last read back by anyone here, and how many wait to be. */
export const broughtJobs = `(SELECT max(json_extract(items, '$.read')) FROM rows_cache INDEXED BY rows_cache_hub_kind WHERE hub = ?1 AND kind = '${BROUGHT}' AND json_valid(items)) AS broughtAt,
  (SELECT count(*) FROM rows_cache INDEXED BY rows_cache_hub_kind WHERE hub = ?1 AND kind = '${BROUGHT}' AND json_type(items, '$.job') = 'object') AS broughtDue`;
