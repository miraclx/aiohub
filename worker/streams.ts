/* A person's streams, through the hub (docs/dev/failover.md, Streams). Each person's AIOMetadata setup asks the hub for streams at an address
   of their own, `/api/streams/<token>`, as it asks for their rows at `/api/rows/<token>` (rows.ts), and the hub asks the Streams servers
   listed for them, the one in use first and the next when it fails (race, below), each with the hub's setup there and the person's
   variant, and passes the answer back as it came (but a subtitles answer holding SubSource's tracks, put in order first: SUBSOURCE_AT, below).
   What AIOMetadata asks of the address (4.2.3, read from its source 7 Dec): it appends paths to the whole string, so the token is in the
   path and never in a query; GET <address>/stream/<type>/<id>.json for a title's versions, <address>/manifest.json to learn whether it
   gives subtitles, <address>/subtitles/<type>/<id>[/<extras>].json when it does, and Live TV's /catalog and /meta. One 15 s limit for
   everything, no retries. AIOStreams gives streamData only to a user agent starting "AIO", so the user agent goes on unchanged.
   The token is the person's own, apart from their rows token: a leaked one opens their streams and nothing else. It is kept in the vault
   (STREAMS, by hub and person) with whether they have a variant; only a hash of it is kept to find whose it is (rows_keys, as
   `streams/<token>` so it can never be read as a rows token, nor a rows token as this). A wrong token is answered from the database
   alone, with no call anywhere.
   Never kept, cached or logged: a stream answer, or any address in it (they carry links to files). Kept: the last good manifest of each
   Streams server, by hub (MANIFEST, below), as one failed manifest read turns AIOStreams' subtitles off in AIOMetadata for an hour; and,
   for a quarter of an hour, where each version comes from as AIOStreams says it, by a hash of its address alone (HEARD, below).
   Counted: whether the first server failed the lookup, by person and minute, as AIOMetadata's failures are (servers.ts, tally: a keyed mark,
   never a name). Logged: a server's host, the status's class and how long it took, only when it failed (never one the hub called off itself
   because another answered first: failure).
   Counted too, a day at a time by hub and source: what each stream source did on each lookup of a title's versions (SOURCE_COUNTS).
   Cost: one Worker request and one outside call per lookup (two when the first fails or is slow); two queries (whose token, and the
   hub's setups), and a title's versions one write more (HEARD, with the counts in the same batch) and one row read (WARM, in the same
   trip as the setups); a manifest younger than a day is answered from the hub with no outside call.
   The hub's own lookups (askOwn: available.ts, and the next episode's versions asked ahead, warm.ts) go through here as an app's server's
   do, but none is a Worker request, none is counted as a person's (HEARD, SOURCE_COUNTS, or a person's mark in a failed minute), and
   none asks the next server while the one in use is only slow (HEDGE): nobody is waiting on them. */
import type {Env} from './util';
import {downAnswer, isDown} from './down';
import {TESTING, getSecret, logged, newToken, now, putSecret, sha, unseal} from './util';
import {askOf, tally, type Attempt} from './servers';
import {sourceNames, sourcesOn} from './native';

export const STREAMS = 'streams';
/* What the vault holds for a person (STREAMS): their token, whether their streams go through their variant (native.ts: written once
   AIOStreams has it, so the address never names one the server does not hold yet), and which stream sources are on for them there
   (`on`, by the ids Sources lists them by, written with it), for what each source did on their lookups (SOURCE_COUNTS, below). */
export interface Streamed {token: string; variant?: boolean; on?: string[]}
const keyOf = (token: string) => sha(`streams/${token}`);
// (newToken('s'): 's' and 32 characters.)
const TOKEN = /^s[A-Za-z0-9_-]{32}$/;
/* A person's stream address, made once and kept: the same every time, so a sync with nothing changed sends nothing. */
export async function streamsOf(env: Env, hub: string, person: string, origin: string, kept: Streamed | null) {
  if (kept?.token) return {address: `${origin}/api/streams/${kept.token}/manifest.json`, kept, writes: []};
  const made: Streamed = {token: newToken('s')};
  return {address: `${origin}/api/streams/${made.token}/manifest.json`, kept: made, writes: [await putSecret(env, hub, person, STREAMS, made), env.DB.prepare('INSERT INTO rows_keys (id, hub, person) VALUES (?, ?, ?)').bind(await keyOf(made.token), hub, person)]};
}
/* The variant id a person's streams go through, as native.ts names it. */
export const variantOf = (person: string) => `hub-c-${person}`;

/* A setup of the hub's on one Streams server, as the vault holds it: on the server in use ('players'), or on another listed one
   (`players@<host>`, native.ts, READY). */
interface Setup {uuid: string; password: string; at?: string; enc?: string}
export const READY = 'players@';
/* The servers asked, in the order listed: the one in use first. When it errs (no answer, 5xx, 429, or an answer that is AIOStreams' own
   error) the next is asked at once; when it has not answered in HEDGE, the next is asked too, and the first good answer is taken. All of
   it within WITHIN, as AIOMetadata gives up at 15 s and never asks again. Nothing is moved: the next lookup asks the first again. */
const HEDGE = 6_000, WITHIN = 14_000;
// AIOStreams says its own errors as a 200 whose streams' ids start `aiostreamserror.`. Looked for only in an answer this small (a list
// of real versions is larger, and is never parsed: a Worker has 10 ms).
const SMALL = 32_768;
type Tried = {status: number; type: string; body: ArrayBuffer} | null;
export function erred(body: ArrayBuffer) {
  if (body.byteLength > SMALL) return false;
  const text = new TextDecoder().decode(body);
  if (!text.includes('aiostreamserror.')) return false;
  try {const found = (JSON.parse(text) as {streams?: unknown}).streams; return Array.isArray(found) && found.length > 0 && found.every(one => JSON.stringify(one).includes('"aiostreamserror.'));}
  catch {return false;}
}
// 401 and 403: the hub's setup there is lost or refused (AIOStreams answers a setup it does not know so), which another listed server
// may well not share; a 404 or another 4xx is an answer about what was asked.
const answered = (got: Tried) => !!got && got.status < 500 && got.status !== 429 && got.status !== 401 && got.status !== 403 && !(got.status === 200 && erred(got.body));
// Why a server still being asked was called off: another answered first (race). Its fetch then ends with no answer, which is no failure.
export const OUTRUN = 'another server answered';
/* How a server's answer to a lookup failed, for the log: its status's class, 'no answer' (none in time, or none at all), or null when it
   answered well, or when the hub itself called it off as another answered first (OUTRUN). */
export const failure = (tried: Tried, signal: AbortSignal) => answered(tried) ? null : tried ? `${Math.floor(tried.status / 100)}xx` : signal.aborted && signal.reason === OUTRUN ? null : 'no answer';
/* The first good answer of the servers, asked as above: which one gave it (`from`), or, none good, the first that answered at all, from
   -1 (null: none did). Also Home's, per request (front.ts, step 5): its own `good`, a `hedge` of its own, no limit (`within` 0) and the
   one in use asked before the race began (`first`: how long until the next is asked too). */
export function race<T, R>(servers: T[], ask: (server: T, signal: AbortSignal) => Promise<R | null>, good: (got: R | null) => boolean, hedge = HEDGE, within = WITHIN, first = hedge): Promise<{got: R | null; from: number}> {
  const stops = servers.map(() => new AbortController()), tried: (R | null)[] = [];
  return new Promise(done => {
    let next = 0, running = 0, over = false, hedged: ReturnType<typeof setTimeout> | null = null;
    const finish = (from: number) => {
      if (over) return; over = true; if (hedged) clearTimeout(hedged); if (end) clearTimeout(end);
      // (Those still asked are called off: OUTRUN when another answered, so they are not said to have failed.)
      stops.forEach((stop, at) => {if (at !== from) stop.abort(from >= 0 ? OUTRUN : undefined);});
      const answered = from >= 0 ? from : tried.findIndex(one => !!one);
      done({got: answered >= 0 ? tried[answered] : null, from});
    };
    const start = (): boolean => {
      if (over || next >= servers.length) return false;
      const at = next++; running++;
      if (hedged) clearTimeout(hedged); hedged = setTimeout(start, at ? hedge : first);
      void ask(servers[at], stops[at].signal).catch(() => null).then(got => {
        running--; tried[at] = got;
        if (over) return;
        if (good(got)) return finish(at);
        if (!start() && !running) finish(-1);
      });
      return true;
    };
    const end = within ? setTimeout(() => finish(-1), within) : null;
    start();
  });
}
// The last good manifest, per server (by host), kept a day before it is asked again; by the person when their variant changes it.
export const MANIFEST = 'manifest@', MANIFEST_FOR = 86_400, MANIFEST_MOST = 64_000;
// When it was asked: now, or in the test run as long ago as x-test-ago says (as front.ts reads it).
const whenOf = (request: Request, env: Env) => Date.now() - (TESTING(env) ? Number(request.headers.get('x-test-ago')) * 1000 || 0 : 0);
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
const said = (status: number, body: unknown, manifest = false) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
const kept = (text: string) => new Response(text, {status: 200, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*'}});
// Only these go on to AIOStreams: the user agent (streamData depends on it) and the two AIOMetadata names the app by.
const PASSED = ['user-agent', 'x-jellyfin-client', 'x-jellyfin-device'];

/* SubSource (native.ts, SUBSOURCE): its add-on server, which the hub's setup names for it, so the key goes there and nowhere else, and its
   tracks are told apart by the address of their files. AIOStreams answers a subtitles ask with every source's tracks in one list, in the
   order the sources answered (v2.38.1, getSubtitles), and AIOMetadata keeps the first few of each language (4.2.3, pickSubtitles: 10 of
   the language the person's apps prefer, 3 of each other, 40 in all), so SubSource answering first would push OpenSubtitles' best
   match out (learned:D-SS-1). The hub puts SubSource's after everyone else's and keeps at most SUBSOURCE_EACH of each language, so it
   only ever takes room OpenSubtitles left; and it names each of them first in its label ("SubSource", or "SubSource · <release>"), the
   one field of a subtitle that reaches the apps (front.ts reads it back, trackNamed). Nothing else is changed; an answer without
   SubSource's tracks is passed on byte for byte. */
export const SUBSOURCE_AT = 'https://subsource.strem.top', SUBSOURCE_EACH = 2, SUBSOURCE_MARK = 'SubSource';
const SUBSOURCE_HOST = new URL(SUBSOURCE_AT).host;
const fromSubSource = (one: {url?: unknown}) => {try {const host = new URL(String(one?.url)).host; return host === SUBSOURCE_HOST || host.endsWith(`.${SUBSOURCE_HOST}`);} catch {return false;}};
type Sub = {url?: unknown; lang?: unknown; label?: unknown; title?: unknown; subtitleFileName?: unknown; movieReleaseName?: unknown};
const named = (one: Sub) => [one.label, one.title, typeof one.subtitleFileName === 'string' ? one.subtitleFileName.replace(/(\.(srt|vtt|ass|ssa|sub|smi|txt))+$/i, '') : '', one.movieReleaseName]
  .find(value => typeof value === 'string' && value.trim()) as string | undefined;
export function arranged(text: string): string | null {
  if (!text.includes(SUBSOURCE_HOST)) return null;
  let answer: {subtitles?: unknown}; try {answer = JSON.parse(text);} catch {return null;}
  if (!Array.isArray(answer?.subtitles)) return null;
  const list = answer.subtitles as Sub[], each = new Map<string, number>(), theirs: Sub[] = [];
  for (const one of list) {
    if (!fromSubSource(one)) continue;
    const lang = String(one.lang ?? '').trim().toLowerCase(), n = each.get(lang) ?? 0; each.set(lang, n + 1);
    if (n < SUBSOURCE_EACH) {const own = named(one)?.trim(); theirs.push({...one, label: own ? `${SUBSOURCE_MARK} · ${own}` : SUBSOURCE_MARK});}
  }
  return JSON.stringify({...answer, subtitles: [...list.filter(one => !fromSubSource(one)), ...theirs]});
}
// A subtitles answer larger than this is passed on as it came (a list of 40 tracks is a few kilobytes).
const SUBTITLES_MOST = 512_000;

/* Where each version comes from, as AIOStreams says it in its answer (streamData: the addon that found it, the service that serves it,
   its type, and the resolution it read from the file's name; given as the user agent starts "AIO"), for the version record (front.ts,
   offered; learned:D-VR-2). AIOMetadata gives each version's address to the apps as its Path: the stream's `url`, else for a torrent
   with none `magnet:?xt=urn:btih:<hash>`, else its nzb (4.3.2, streams.ts, toPlayable), so the two answers are joined by that
   address. Only a hash of it is kept (addressKey: the hub and the address together, 16 hex characters), never the address itself (a
   debrid one carries the key), nor the label (people write their own label formats: nothing is read from it), nor any file's name.
   Kept in one rows_cache row a person (HEARD), each entry with when it was heard (`t`); each write drops those older than HEARD_KEEP,
   and forget.ts the rows of people heard from no more. AIOMetadata keeps a title's streams three minutes by default
   (JELLYFIN_STREAM_CACHE_TTL) and answers the app from them, so a quarter of an hour is ample. Written before the answer goes on (at
   most HEARD_WAIT, and within the 15 s AIOMetadata gives a lookup), so it is there when AIOMetadata's answer to the app passes through
   the hub a moment later. Only an answer of HEARD_MOST or fewer bytes is read: parsing is the request's own CPU (about 0.4 ms for 100
   versions, 190 KB, on an M-series Mac; learned:L-CF-03). A stream that says none of these (an error, a statistic, an addon that gives
   no streamData) leaves nothing. */
export const HEARD = 'heard', HEARD_KEEP = 900, HEARD_MOST = 512_000;
const HEARD_WAIT = 1000;
export const addressKey = async (hub: string, address: string) => (await sha(`${hub}/${address}`)).slice(0, 16);
/* What is kept of one: `s` the service's id ("torbox"), `a` the addon's name ("Torrentio", "Pithos"), `k` its type ("debrid", "http"),
   `q` the resolution ("1080p"), `t` when it was heard. A stream with no address that a listed source sent (an error stream naming it,
   or its own trouble message: SOURCE_COUNTS) is kept too, by noticeKey, as `n`: that source's id, so a placeholder AIOMetadata makes
   of it can be told for that source's (servers.ts, countStreams; noticesNamed, below). */
export interface Heard {s?: string; a?: string; k?: string; q?: string; n?: string; t: number}
const NOT_VERSIONS = new Set(['error', 'statistic', 'info', 'external']);
/* A stream AIOMetadata shows as a placeholder rather than a version (4.3.2, jellyfin/streams.ts, toNotice): one with none of these, and
   the placeholder's name, its name and its title (else its description) on two lines. The hub passes AIOStreams' answer on as it came,
   so the name is the same here as there. Only a hash of it is kept (noticeKey), with the hub. */
const PLAYABLE = ['url', 'infoHash', 'ytId', 'nzbUrl', 'rarUrls', 'zipUrls', '7zipUrls', 'tgzUrls', 'tarUrls'];
const linkless = (stream: Record<string, unknown>) => !PLAYABLE.some(key => {const value = stream[key]; return Array.isArray(value) ? value.length > 0 : !!value;});
export const noticeName = (stream: {name?: unknown; title?: unknown; description?: unknown}) => [stream.name, stream.title || stream.description].filter(Boolean).join('\n').trim();
export const noticeKey = (hub: string, name: string) => addressKey(hub, `notice:${name}`);
const word = (value: unknown, most: number, shape = /^[\w.+-]+$/) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= most && shape.test(value.trim()) ? value.trim() : undefined;

/* What each stream source did on a lookup of a title's versions, a day (UTC) at a time by hub and source (source_counts,
   migrations/0122; learned:D-AD-5), for Hub, Sources (found.ts), read from the answer heardOf reads anyway:
   - asked: it was on for whoever looked: the sources their setup there has on (`on` in the vault, written as AIOStreams takes their
     setup: native.ts), else, with no variant of their own, the hub's; less those the server that answered does not offer. A source
     the answer names that the list did not hold was asked all the same, and counts as asked.
   - had: the answer held at least one version AIOStreams says it found (streamData.addon). AIOStreams keeps one copy of a file
     several sources found (learned:D-VR-2), so this is whose copy was offered.
   - failed, or late: AIOStreams added an error stream naming it ("[❌] Torrentio TB": its name, and the debrid service's short name
     for a built-in; it adds one for each source that failed unless hideErrors, which the hub's setup never sets), `late` when the
     error says the source timed out; or the source sent its own trouble message, a stream with no address to play and a page to open
     instead (AIOStreams' type 'external', with the source's name as streamData.addon: v2.38.1, parser/streams.ts getStreamType and
     transformers/stremio.ts), as Pithos does when it can't reach Proteus (amended 29 Dec, learned:D-AD-5). Only which of the two is
     kept, never the error's or the message's words: a source added by link can put its link, and the key in it, there.
   A source that answered with neither is only asked: on Balanced and Fast, AIOStreams stops waiting once it has enough and drops any
   source not back by then without a word, so an absent source was often just not needed; absence is never counted as late.
   A lookup whose every source failed counts like any. Not counted: the hub's own lookups (available.ts), an answer no server gave
   well (stream_counts counts those: servers.ts), an answer over HEARD_MOST, someone whose sources are not known yet (a variant of
   their own and no `on` yet: their setup's next save writes it), and the same person's lookup of the same title again in the same
   attempt (servers.ts, askOf: each within ATTEMPT_GAP of the answer to the one before, as an app asks again on its own; held in this
   copy's memory, by hub, person and title; another copy may count one once more), but that a source counted then without streams
   that has them now is moved to had (off failed or late), once, and counted under `retried` too (migrations/0126): it had streams
   only on the app's own second ask. A person's lookup again after that is another attempt, counted on its own (learned:D-AD-5).
   One upsert a lookup, in HEARD's batch, with the days past SOURCE_COUNTS_KEEP let go in it; a repeat writes only such a move. */
export const SOURCE_COUNTS_KEEP = 35;
interface Counting {on: string[]; day: string; gone: string}
type Names = [string, string][];
type Listed = {id: string; name: string; custom?: unknown; url?: unknown};
// Each name a source goes by in AIOStreams' answer (native.ts, sourceNames), the longest first, so "StremThru Store TB" is never
// taken for a shorter name it starts with; the first source in the hub's list takes a name two share (as found.ts does).
const namesOf = (addons: Listed[]): Names => {
  const seen = new Map<string, string>();
  for (const addon of addons) for (const name of sourceNames({id: addon.id, name: addon.name, custom: !!addon.custom})) if (name && !seen.has(name)) seen.set(name, addon.id);
  return [...seen].sort((a, b) => b[0].length - a[0].length);
};
const MARK = /^(\s*\[❌\]\s*)+/, TIMED_OUT = /timed? ?out/i;
/* The source a name in the answer is, by the whole name or a name and what follows a space ("Torrentio TB"). */
export const sourceIn = (names: [string, string][], said: unknown) => {
  if (typeof said !== 'string') return undefined;
  const text = said.replace(MARK, '').trim();
  return text ? names.find(([name]) => text === name || text.startsWith(`${name} `))?.[1] : undefined;
};
const read = <T>(text: string | null, none: T): T => {try {return (JSON.parse(text ?? 'null') as T) ?? none;} catch {return none;}};
const listedOf = (hubRow: {addons: string | null}) => read<Listed[]>(hubRow.addons, []).filter(addon => typeof addon?.id === 'string');
/* Who looked had these on, by the server that answered (`at`), or null when that is not known. */
// (`keyed`: the hub's default debrid account is connected, so the built-ins are on with it: learned:D-AD-6.)
function countingOf(hubRow: {addons: string | null; sources: string | null; missing: string | null; keyed: number | null}, mine: Streamed, at: string, first: string, also: {url?: string; missing?: string[]}[], when: number): Counting | null {
  const addons = listedOf(hubRow), missing = read<string[]>(hubRow.missing, []);
  const on = mine.on ?? (mine.variant ? null : sourcesOn(read<string[]>(hubRow.sources, []), addons, missing, !!hubRow.keyed));
  if (!on) return null;
  const without = at === first ? missing : also.find(one => one.url === at)?.missing ?? [];
  return {on: on.filter(id => !without.includes(id)), day: new Date(when).toISOString().slice(0, 10), gone: new Date(when - SOURCE_COUNTS_KEEP * 86_400_000).toISOString().slice(0, 10)};
}
type Said = {url?: unknown; infoHash?: unknown; nzbUrl?: unknown; name?: unknown; title?: unknown; description?: unknown; streamData?: {type?: unknown; service?: {id?: unknown}; addon?: unknown; parsedFile?: {resolution?: unknown}; error?: {title?: unknown; description?: unknown}}};
async function heardOf(env: Env, hub: string, person: string, body: ArrayBuffer, names: Names, counting: Counting | null, ask: {fresh: boolean; attempt: Attempt} | null = null) {
  const again = ask && !ask.fresh ? ask.attempt : null;
  if (body.byteLength > HEARD_MOST) return;
  let streams: unknown; try {streams = (JSON.parse(new TextDecoder().decode(body)) as {streams?: unknown}).streams;} catch {return;}
  if (!Array.isArray(streams)) return;
  const at = now(), found: Record<string, Heard> = {}, had = new Set<string>(), failed = new Set<string>(), late = new Set<string>();
  for (const stream of streams as Said[]) {
    const data = stream?.streamData;
    if (!data || typeof data !== 'object') continue;
    // An error stream naming a source, or a source's own trouble message: that source failed (or was late), and the placeholder
    // AIOMetadata makes of it is noted as that source's (Heard, `n`).
    if ((data.type === 'error' || data.type === 'external') && linkless(stream as Record<string, unknown>)) {
      const id = data.type === 'error' ? sourceIn(names, data.error?.title ?? stream.name) : sourceIn(names, data.addon);
      if (!id) continue;
      if (counting) (data.type === 'error' && TIMED_OUT.test(String(data.error?.description ?? stream.description ?? '')) ? late : failed).add(id);
      const name = noticeName(stream);
      if (name) found[await noticeKey(hub, name)] = {n: id, t: at};
      continue;
    }
    if (NOT_VERSIONS.has(String(data.type))) continue;
    const address = typeof stream.url === 'string' && stream.url ? stream.url : typeof stream.infoHash === 'string' && stream.infoHash ? `magnet:?xt=urn:btih:${stream.infoHash.toLowerCase()}` : typeof stream.nzbUrl === 'string' ? stream.nzbUrl : '';
    const s = word(data.service?.id, 40), a = typeof data.addon === 'string' && data.addon.trim() ? data.addon.trim().slice(0, 60) : undefined, k = word(data.type, 20), q = word(data.parsedFile?.resolution, 6, /^\d{3,4}p$/);
    if (!address || !(s || a || k)) continue;
    found[await addressKey(hub, address)] = {...(s ? {s} : {}), ...(a ? {a} : {}), ...(k ? {k} : {}), ...(q ? {q} : {}), t: at};
    const by = (counting || again?.sources) && a ? sourceIn(names, a) : undefined;
    if (by) had.add(by);
  }
  // (A source that failed and found something too, from a second instance, is counted as having had streams.)
  for (const id of had) {failed.delete(id); late.delete(id);}
  for (const id of late) failed.delete(id);
  const asked = counting ? [...new Set([...counting.on, ...had, ...failed, ...late])].slice(0, 98) : [];
  // Asked again in the attempt: a source its count said had nothing that has streams now is moved to had, off failed or late, and
  // counted as needing the app's second ask (`retried`).
  const was = again?.sources, up = was ? was.asked.filter(id => had.has(id) && !was.had.includes(id)) : [];
  const moved = (ids: string[], set: string) => ids.length ? [env.DB.prepare(`UPDATE source_counts SET ${set} WHERE hub = ? AND day = ? AND source IN (${ids.map(() => '?').join(', ')})`).bind(hub, again!.day!, ...ids)] : [];
  const writes = [
    ...(up.length ? [...moved(up, 'had = had + 1, retried = retried + 1'), ...moved(up.filter(id => was!.failed.includes(id)), 'failed = max(0, failed - 1)'), ...moved(up.filter(id => was!.late.includes(id)), 'late = max(0, late - 1)')] : []),
    // (What was there and is still fresh, with what was just heard over it.)
    ...(Object.keys(found).length ? [env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, '${HEARD}', ?3, ?4) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at,
    items = json_patch(coalesce((SELECT json_group_object(key, json(value)) FROM json_each(rows_cache.items) WHERE json_extract(value, '$.t') > ?5), '{}'), excluded.items)`).bind(hub, person, at, JSON.stringify(found), at - HEARD_KEEP)] : []),
    // (The counts are only ever 0 or 1 here, so they are written in; the hub, the day and each source's id are bound.)
    ...(counting && asked.length ? [env.DB.prepare(`INSERT INTO source_counts (hub, day, source, asked, had, failed, late) VALUES ${asked.map((id, n) => `(?1, ?2, ?${n + 3}, 1, ${had.has(id) ? 1 : 0}, ${failed.has(id) ? 1 : 0}, ${late.has(id) ? 1 : 0})`).join(', ')}
      ON CONFLICT (hub, day, source) DO UPDATE SET asked = asked + 1, had = had + excluded.had, failed = failed + excluded.failed, late = late + excluded.late`).bind(hub, counting.day, ...asked),
      env.DB.prepare('DELETE FROM source_counts WHERE hub = ? AND day < ?').bind(hub, counting.gone)] : []),
  ];
  if (writes.length) await env.DB.batch(writes);
  // (Noted once written: what this attempt's count said, or what it says after the move.)
  if (counting && asked.length && ask?.fresh) {ask.attempt.day = counting.day; ask.attempt.sources = {asked, had: [...had], failed: [...failed], late: [...late]};}
  if (was && up.length) {was.had.push(...up); was.failed = was.failed.filter(id => !up.includes(id)); was.late = was.late.filter(id => !up.includes(id));}
}
/* What was heard of the addresses asked (by their keys), for this hub and person: one row read, every key looked up in it at once
   (json_extract with several paths gives them as one list). Keys are only ever addressKey's hex. */
export async function heardAt(env: Env, hub: string, person: string, keys: string[]): Promise<Record<string, Heard>> {
  const wanted = [...new Set(keys)].filter(key => /^[0-9a-f]{16}$/.test(key));
  if (!wanted.length) return {};
  const row = await env.DB.prepare(`SELECT json_extract(items, ${[...wanted, '~'].map(key => `'$."${key}"'`).join(', ')}) AS got FROM rows_cache WHERE hub = ? AND person = ? AND kind = '${HEARD}' AND at > ?`)
    .bind(hub, person, now() - HEARD_KEEP).first<{got: string | null}>();
  let got: unknown[] = []; try {got = JSON.parse(row?.got ?? '[]') as unknown[];} catch {got = [];}
  return Object.fromEntries(wanted.map((key, n) => [key, got[n]] as const).filter((pair): pair is [string, Heard] => !!pair[1] && typeof pair[1] === 'object'));
}
/* Whether a stream source can be named for any of these placeholders (their names, as AIOMetadata gave them to an app): heardOf noted
   it as it passed through (Heard, `n`), for this hub and person, within HEARD_KEEP. One row read (heardAt). */
export async function noticesNamed(env: Env, hub: string, person: string, notices: string[]): Promise<boolean> {
  const keys = await Promise.all([...new Set(notices)].slice(0, 20).map(name => noticeKey(hub, name.trim())));
  return Object.values(await heardAt(env, hub, person, keys)).some(heard => typeof heard.n === 'string' && !!heard.n);
}
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));

/* The next episode's versions asked for ahead (warm.ts, learned:D-AD-7): each lookup the hub made ahead, kept in one rows_cache row a
   person (WARM), by a fingerprint of the hub and what was asked (warmKey: never the title), with when; each write lets those older than
   WARM_KEEP go, and forget.ts the rows nobody wrote to since. An app's lookup of a title's versions reads its own fingerprint in the
   trip that reads the hub's setups, and when the hub asked for the same ahead within WARM_KEEP says so in one log line, with how long
   after and how long this lookup took (`warm: 'used'`), so the log shows whether asking ahead made the app's lookup quick. */
export const WARM = 'warm', WARM_KEEP = 3600;
// (Of the path as AIOStreams reads it, decoded, so `tt1:2:3` and `tt1%3A2%3A3` are one.)
const decoded = (rest: string) => {try {return decodeURIComponent(rest);} catch {return rest;}};
export const warmKey = async (hub: string, rest: string) => (await sha(`${hub}/warm${decoded(rest)}`)).slice(0, 16);

/* GET /api/streams/<token><rest>: `rest` as it came, never decoded (ids arrive percent-encoded, a subtitle's extras carry = and & and
   encoded file names). `heard`: told the hub, so the request is counted as that hub's (requests.ts). `own`: asked by the hub itself
   (available.ts), not by an app's server: nothing is kept of where its versions come from (HEARD). */
export async function streams(request: Request, env: Env, ctx: ExecutionContext, url: URL, heard?: (hub: string) => void, own = false): Promise<Response> {
  const asked = Date.now(), path = url.pathname.slice('/api/streams/'.length), cut = path.indexOf('/'), token = cut < 0 ? path : path.slice(0, cut), rest = cut < 0 ? '' : path.slice(cut);
  if (request.method !== 'GET' || !TOKEN.test(token) || !rest || rest === '/') return said(404, {err: 'Not found'});
  // (With the hub's row, read anyway: its sources by id and name, and which are on by default, for what each did on a lookup: SOURCE_COUNTS.)
  const owner = await env.DB.prepare(`SELECT k.hub, k.person, json_extract(h.data, '$.hostUrl') AS up, json_extract(h.data, '$.streamsAlso') AS also, h.down, json_extract(h.data, '$.missing') AS missing,
    json_extract(h.data, '$.defaults.sources') AS sources, EXISTS (SELECT 1 FROM json_each(h.data, '$.services') v WHERE v.value = json_extract(h.data, '$.defaults.debrid')) AS keyed, (SELECT json_group_array(json_object('id', json_extract(e.value, '$.id'), 'name', json_extract(e.value, '$.name'), 'custom', json_extract(e.value, '$.custom'), 'url', json_extract(e.value, '$.url') IS NOT NULL)) FROM json_each(h.data, '$.addons') e) AS addons
    FROM rows_keys k JOIN hubs h ON h.id = k.hub WHERE k.id = ?`)
    .bind(await keyOf(token)).first<{hub: string; person: string; up: string | null; also: string | null; down: number; missing: string | null; sources: string | null; keyed: number | null; addons: string | null}>();
  if (!owner) return said(404, {err: 'Not found'});
  // The hub's maintenance switch on (down.ts): asked again in a moment.
  if (isDown(owner.down)) return downAnswer(true);
  heard?.(owner.hub);
  const manifest = rest === '/manifest.json', versions = !own && rest.startsWith('/stream/'), key = versions ? await warmKey(owner.hub, rest) : '';
  // The hub's setups on the listed servers and the person's own record, with the manifests kept (only when one is asked for), or for an
  // app's lookup of a title's versions when the hub asked for the same ahead (WARM), in one trip.
  const [vault, copies] = await env.DB.batch([
    env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE (hub = ?1 AND owner = '#hub' AND kind = 'players') OR (hub = ?1 AND owner = '#hub' AND kind >= ?4 AND kind < ?5) OR (hub = ?1 AND owner = ?2 AND kind = ?3) ORDER BY owner, kind").bind(owner.hub, owner.person, STREAMS, READY, `${READY}~`),
    manifest ? env.DB.prepare('SELECT person, kind, at, items FROM rows_cache WHERE hub = ?1 AND person IN (?2, ?3) AND kind >= ?4 AND kind < ?5').bind(owner.hub, '#hub', owner.person, MANIFEST, `${MANIFEST}~`)
      : versions ? env.DB.prepare(`SELECT json_extract(items, '$."' || ?4 || '"') AS warmed FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind = ?3`).bind(owner.hub, owner.person, WARM, key) : env.DB.prepare('SELECT 1 WHERE 0'),
  ]);
  const rows = vault.results as {owner: string; kind: string; value: string}[], open = <T>(who: string, kind: string) => unseal<T>(env, `${owner.hub}/${who}/${kind}`, rows.find(row => row.owner === who && row.kind === kind)?.value);
  const mine = await open<Streamed>(owner.person, STREAMS);
  // (Only the token that is kept now opens it.)
  if (!mine || mine.token !== token) return said(404, {err: 'Not found'});
  // The one in use, then the others in the order listed: each that has a setup there and the form of its password an address carries. A
  // setup is found by the server it is on, so a pick of another listed one (Use this one now) counts at once, before a sync has moved it
  // ('players'); and the setup in use while the hub moves to a server not listed is asked first until it has.
  let also: {url?: string; missing?: string[]}[] = []; try {also = JSON.parse(owner.also ?? '[]') ?? [];} catch {/* none */}
  const inUse = await open<Setup>('#hub', 'players'), was = inUse ? inUse.at || owner.up || env.UP_ORIGIN : '';
  const listed = [...new Set([owner.up || env.UP_ORIGIN, ...also.map(one => String(one.url ?? '')).filter(Boolean)])];
  const servers = [...(inUse && !listed.includes(was) ? [{...inUse, at: was}] : []), ...await Promise.all(listed.map(async at => ({...(inUse && was === at ? inUse : await open<Setup>('#hub', `${READY}${hostOf(at)}`)), at})))]
    .filter((one): one is Setup & {at: string} => !!one.uuid && !!one.enc);
  if (!servers.length) return said(503, {err: 'The hub’s streams are not set up yet'}, manifest);
  const whose = mine.variant ? owner.person : '#hub', variant = mine.variant ? `/v/${variantOf(owner.person)}` : '';
  const held = manifest ? (copies.results as {person: string; kind: string; at: number; items: string}[]).filter(row => row.person === whose) : [], copyOf = (at: string) => held.find(row => row.kind === `${MANIFEST}${hostOf(at)}`);
  const warmed = versions ? Number((copies.results[0] as {warmed?: unknown} | undefined)?.warmed) || 0 : 0;
  // A manifest of the first server kept less than a day: answered from here.
  const fresh = copyOf(servers[0].at);
  if (manifest && fresh && now() - fresh.at < MANIFEST_FOR) return kept(fresh.items);
  const headers: Record<string, string> = {};
  for (const name of PASSED) {const value = request.headers.get(name); if (value !== null) headers[name] = value;}
  const {got, from} = await race<Setup & {at: string}, NonNullable<Tried>>(servers, async (server, signal) => {
    const began = Date.now(), tried = await fetch(`${server.at}/stremio/${server.uuid}/${encodeURIComponent(server.enc!)}${variant}${rest}${url.search}`, {headers, signal})
      .then(async answer => ({status: answer.status, type: answer.headers.get('content-type') ?? 'application/json', body: await answer.arrayBuffer()}), () => null);
    const failed = failure(tried, signal);
    if (failed) console.error('streams', hostOf(server.at), failed, Date.now() - began);
    return tried;
  // (The hub's own: the next server only when the one in use fails, never while it is merely slow.)
  }, answered, own ? WITHIN : HEDGE);
  // Counted after the answer, never slowing it: whether the first server failed the lookup (it erred, or another answered first). The hub's
  // own lookups count for the server, never as a person's failure.
  const counted = tally(env, owner.hub, 'aiostreams', whenOf(request, env), from === 0 ? 'ok' : 'failed', own ? undefined : owner.person);
  if (counted) ctx.waitUntil(logged('streams tally', counted));
  if (manifest && from >= 0 && got!.status === 200 && got!.body.byteLength <= MANIFEST_MOST) ctx.waitUntil(logged('manifest kept', env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(owner.hub, whose, `${MANIFEST}${hostOf(servers[from].at)}`, now(), new TextDecoder().decode(got!.body)).run()));
  // Every server failed a manifest: the one kept of the first that has one, however old.
  if (manifest && from < 0) {const copy = servers.map(server => copyOf(server.at)).find(Boolean); if (copy) return kept(copy.items);}
  if (!got) return said(504, {err: 'The Stream servers did not answer'}, manifest);
  // A title's versions: where each comes from, kept before the answer goes on (see HEARD), waited for HEARD_WAIT at most and never past
  // what AIOMetadata gives the lookup; the rest of the write goes on behind.
  if (!own && got.status === 200 && rest.startsWith('/stream/')) {
    // (What each source did is counted only from a good answer: from none, the server failed, and none of them was asked; and once an
    // attempt, the same person's lookups of the same title each within ATTEMPT_GAP of the last's answer, moved to had for a source that
    // has streams on a later one in it.)
    const when = whenOf(request, env), ask = from >= 0 ? askOf(`${owner.hub}/${owner.person}/sources${rest}`, when, when - (Date.now() - asked)) : null;
    const counting = ask?.fresh ? countingOf(owner, mine, servers[from].at, owner.up || env.UP_ORIGIN, also, when) : null;
    const keeping = logged('heard', heardOf(env, owner.hub, owner.person, got.body, namesOf(listedOf(owner)), counting, ask));
    ctx.waitUntil(keeping); await Promise.race([keeping, pause(Math.max(0, Math.min(HEARD_WAIT, WITHIN - (Date.now() - asked))))]);
  }
  // Asked for ahead (WARM): how long after, and how long this lookup took. Only the fingerprint's first characters, nothing of the title.
  if (warmed && now() - warmed <= WARM_KEEP) console.log(JSON.stringify({warm: 'used', key: key.slice(0, 8), after: now() - warmed, ms: Date.now() - asked, status: got.status}));
  const subtitles = got.status === 200 && rest.startsWith('/subtitles/') && got.body.byteLength <= SUBTITLES_MOST ? arranged(new TextDecoder().decode(got.body)) : null;
  return new Response(subtitles ?? got.body, {status: got.status, headers: {'content-type': got.type, 'cache-control': 'no-store', ...(manifest ? {'access-control-allow-origin': '*'} : {})}});
}
/* The manifests kept for a hub are asked again next time: its setup on the server in use was just saved, and what it offers may differ. */
export const manifestsStale = (env: Env, hub: string) => env.DB.prepare('UPDATE rows_cache SET at = 0 WHERE hub = ? AND kind >= ? AND kind < ?').bind(hub, MANIFEST, `${MANIFEST}~`);
/* A lookup the hub makes itself, through the person's own streams address as their apps' server asks it (streams, `own`): their token,
   their variant, the same path, so it reaches the same answers AIOStreams and its sources keep. `agent`: the user agent it goes with,
   the hub's own ("AIOHub/1.0 (…)"), which starts "AIO" as AIOMetadata's does. In this request's own work: no Worker request is made.
   null when there is no address yet. */
export async function askOwn(env: Env, hub: string, person: string, rest: string, agent: string): Promise<Response | null> {
  const mine = await getSecret<Streamed>(env, hub, person, STREAMS);
  if (!mine?.token) return null;
  const url = new URL(`https://hub.invalid/api/streams/${mine.token}${rest}`), later: Promise<unknown>[] = [];
  const ctx = {waitUntil: (promise: Promise<unknown>) => {later.push(promise);}, passThroughOnException: () => {}, props: {}} as unknown as ExecutionContext;
  const answer = await streams(new Request(url, {headers: {'user-agent': agent}}), env, ctx, url, undefined, true);
  await Promise.allSettled(later);
  return answer;
}
