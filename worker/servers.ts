/* How the two outside servers behind a hub are doing, for the Servers card (Hub, Status) and the line on People: worked out
   from the app calls already passing through the hub (front.ts), never a call of its own to either server.
   Which server: the one the call went to. An app signed in to a person's own AIOMetadata setup goes to AIOMetadata; anything else
   (an app whose person has no setup there yet, a request before sign-in) goes to AIOStreams.

   The rule is plain functions over plain values, nothing read or kept, so saved traffic can be tried against it (spansOf):
   - judge: how one call went. Pictures, video files and live connections are not looked at, nor a sign-in refused (401).
     Sure routes are ones every such server answers with nothing that can be gone: the libraries, Continue Watching, the newest
     added, Next Up, server and user info. "Not found" (404; learned:L-AM-02), an error of the server's own (5xx), no answer or more than SLOW fails.
     Lists of titles fail the same way but for a 404. That 404, a sure route's 404 when it was asked for by something that can be
     gone (NAMED: a show, a row), and any such failure on every other route (a title, its versions, a play report) is put aside: a
     title can be gone, and a player can go on reporting one for hours. Any other answer is fine.
   - settle: a minute's counts. What was put aside counts, as failures, only with SURE failures beside it in the minute.
   - bad: a bad minute, at least CALLS calls passed on and a third or more of them failed.
   - joins: a bad minute starts a span of trouble, or extends one that ended QUIET or less before it.
   - shown: a span is said (the card, People) from its SAID-th bad minute; one bad minute alone is kept and says nothing.
   Replayed over real traffic: an hour's outage (2 Dec, 17 bad minutes) is one span with QUIET at ten minutes, five at five; a busy
   midday (2,155 calls) has no bad minute.

   Each running copy of the Worker counts in memory, by hub, server and minute. When a minute is over (the copy's first call in a
   later minute) it is written only if that copy saw at least SURE failures in it (server_minutes, migrations/0061_servers.sql,
   adding to what other copies wrote for the same minute). A clean minute writes nothing.
   Writes: none on a clean day, one for each minute a copy saw two or more failures, and about three a copy for each bad minute (an
   hour of trouble, under 200). Kept: the minutes an hour, the spans three days. Counts and times only.
   With such a minute, a mark for each person whose app had a failure in it (server_people, migrations/0074): how many people, for moving
   to another server by itself (docs/dev/failover.md), whose trigger counts people so one person's broken app never moves a hub. A mark is a
   keyed hash (VAULT_KEY) of the hub, server, minute and person: it names nobody and differs every minute. Kept eight days, so a week of
   real trouble can be replayed against the trigger before it is built; an hour of it with ten people is at most 600 rows. */
import type {Env} from './util';

export type Server = 'aiostreams' | 'aiometadata';
export type Verdict = 'ok' | 'failed' | 'aside';
export interface Tally {calls: number; failed: number; aside: number}
export interface Span {since: number; until: number; failed: number; total: number; minutes: number}
// QUIET is also the page's (src/data.ts, TROUBLE_QUIET): how long after its last bad minute trouble counts as still going.
export const CALLS = 10, SURE = 2, SLOW = 10_000, QUIET = 600, SAID = 2, KEEP_SPANS = 3 * 86_400, KEEP_MINUTES = 3600, KEEP_PEOPLE = 8 * 86_400;

/* ---------- the rule ---------- */
const SURE_ROUTES = /^\/(system\/info(\/public)?|userviews|users\/[^/]+(\/views)?|(users\/[^/]+\/)?items\/(latest|resume)|useritems\/resume|shows\/nextup)$/;
const LISTS = /^\/(users\/[^/]+\/)?items$/, NAMED = /[?&](parentid|seriesid|seasonid|ids)=/;
const UNSEEN = /\/images(\/|$)|^\/(videos|audio|socket|embywebsocket)(\/|$)|^\/items\/[^/]+\/(download|file)$/;
/* How a call went: `path` as the app sent it, with the hub's own /h/<code> or not, with its query or not, in any case. `status`: 0
   for no answer at all. `ms`: how long the answer took. null: not one that is looked at. */
export function judge(method: string, path: string, status: number, ms: number): Verdict | null {
  const asked = path.toLowerCase().replace(/^\/h\/[^/?]+/, ''), route = asked.split('?')[0].replace(/(.)\/+$/, '$1');
  if (status === 401 || status === 101 || UNSEEN.test(route)) return null;
  if (status !== 0 && status !== 404 && status < 500 && ms <= SLOW) return 'ok';
  const reading = method === 'GET' || method === 'HEAD', sure = reading && SURE_ROUTES.test(route), list = reading && LISTS.test(route);
  return (sure && !(status === 404 && NAMED.test(asked))) || (list && status !== 404) ? 'failed' : 'aside';
}
/* The minute (unix seconds at its start) a moment is in, and one call added to its counts. */
export const minuteOf = (ms: number) => Math.floor(ms / 60_000) * 60;
export const add = (minute: Tally, verdict: Verdict): Tally => ({calls: minute.calls + (verdict === 'aside' ? 0 : 1), failed: minute.failed + (verdict === 'failed' ? 1 : 0), aside: minute.aside + (verdict === 'aside' ? 1 : 0)});
/* A minute's counts, as they stand when it is over. */
export const settle = (minute: Tally) => minute.failed >= SURE ? {calls: minute.calls + minute.aside, failed: minute.failed + minute.aside} : {calls: minute.calls, failed: minute.failed};
export const bad = (calls: number, failed: number) => calls >= CALLS && failed * 3 >= calls;
/* Whether the bad minute that starts at `minute` (unix seconds) belongs to a span. */
export const joins = (span: {since: number; until: number}, minute: number) => span.until >= minute - QUIET && span.since <= minute + 60 + QUIET;
export const shown = (span: {minutes: number}) => span.minutes >= SAID;
/* The spans of trouble in one server's calls, in any order, as one running copy would have kept them. `at`: when each was answered
   (ms). The Worker never runs it: for saved traffic, and the tests. */
export function spansOf(calls: {at: number; method: string; path: string; status: number; ms: number}[]): Span[] {
  const minutes = new Map<number, Tally>(), spans: Span[] = [];
  for (const call of calls) {
    const verdict = judge(call.method, call.path, call.status, call.ms), minute = minuteOf(call.at);
    if (verdict) minutes.set(minute, add(minutes.get(minute) ?? {calls: 0, failed: 0, aside: 0}, verdict));
  }
  for (const [minute, counted] of [...minutes].sort((a, b) => a[0] - b[0])) {
    const whole = settle(counted), last = spans[spans.length - 1];
    if (!bad(whole.calls, whole.failed)) continue;
    if (last && joins(last, minute)) {last.until = minute + 60; last.failed += whole.failed; last.total += whole.calls; last.minutes++;}
    else spans.push({since: minute, until: minute + 60, failed: whole.failed, total: whole.calls, minutes: 1});
  }
  return spans;
}

/* ---------- keeping it ---------- */
// This copy's counts. Each is let go once its minute is over, written or not.
// `who`: the people whose apps had a failure in it.
interface Count extends Tally {hub: string; server: Server; minute: number; who: string[]}
const counts = new Map<string, Count>();
/* One call counted. `at`: when it was answered (ms). Minutes now over are written, if they need to be: what is returned, to wait
   for after the answer, each written whatever becomes of the others (one that could not be is the caller's to log: front.ts, util.ts's
   logged, as nothing here is read from another file). Never slows the call. */
export function tally(env: Env, hub: string, server: Server, at: number, verdict: Verdict, person?: string): Promise<unknown> | null {
  const minute = minuteOf(at), key = `${hub}/${server}/${minute}`, over: Count[] = [];
  for (const [name, kept] of counts) if (kept.minute < minute) {counts.delete(name); if (kept.failed >= SURE) over.push({...kept, ...settle(kept)});}
  if (counts.size > 5000) counts.clear();
  const count = counts.get(key) ?? {hub, server, minute, calls: 0, failed: 0, aside: 0, who: []};
  counts.set(key, {...count, ...add(count, verdict), who: verdict === 'failed' && person && !count.who.includes(person) ? [...count.who, person] : count.who});
  return over.length ? Promise.allSettled(over.map(kept => write(env, kept))).then(all => {const lost = all.find(one => one.status === 'rejected'); if (lost) throw lost.reason;}) : null;
}
/* A minute over with failures in it: added to that minute's row, and if that makes it a bad one, to its span of trouble. What a
   span adds is this copy's own counts once the minute was already bad, else the minute's whole (it just turned bad with these). */
// (The key kept once made, never its making: learned:L-CF-03.)
let marking: {key: CryptoKey; of: string} | null = null;
async function mark(env: Env, count: Count, person: string) {
  if (marking?.of !== env.VAULT_KEY) {const of = env.VAULT_KEY; marking = {key: await crypto.subtle.importKey('raw', new TextEncoder().encode(`server-people/${of}`), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']), of};}
  const signed = new Uint8Array(await crypto.subtle.sign('HMAC', marking.key, new TextEncoder().encode(`${count.hub}/${count.server}/${count.minute}/${person}`)));
  return [...signed.subarray(0, 8)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
async function write(env: Env, count: Count) {
  const marks = env.VAULT_KEY ? await Promise.all(count.who.map(person => mark(env, count, person))) : [];
  const [row] = await env.DB.batch([
    env.DB.prepare('INSERT INTO server_minutes (hub, server, minute, calls, failed) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, server, minute) DO UPDATE SET calls = server_minutes.calls + excluded.calls, failed = server_minutes.failed + excluded.failed RETURNING calls, failed')
      .bind(count.hub, count.server, count.minute, count.calls, count.failed),
    env.DB.prepare('DELETE FROM server_minutes WHERE minute < ?').bind(count.minute - KEEP_MINUTES),
    ...marks.map(one => env.DB.prepare('INSERT OR IGNORE INTO server_people (hub, server, minute, mark) VALUES (?, ?, ?, ?)').bind(count.hub, count.server, count.minute, one)),
    ...(marks.length ? [env.DB.prepare('DELETE FROM server_people WHERE minute < ?').bind(count.minute - KEEP_PEOPLE)] : []),
  ]);
  const whole = row.results[0] as {calls: number; failed: number} | undefined;
  if (!whole || !bad(whole.calls, whole.failed)) return;
  const more = bad(whole.calls - count.calls, whole.failed - count.failed) ? count : whole, start = count.minute, end = count.minute + 60, turned = more === whole ? 1 : 0;
  // The span this minute belongs to, as `joins` has it: the latest.
  const near = await env.DB.prepare(`UPDATE server_trouble SET started = min(started, ?3), ended = max(ended, ?4), failed = failed + ?5, total = total + ?6, minutes = minutes + ?8
    WHERE rowid = (SELECT rowid FROM server_trouble WHERE hub = ?1 AND server = ?2 AND ended >= ?3 - ?7 AND started <= ?4 + ?7 ORDER BY ended DESC LIMIT 1) RETURNING 1`)
    .bind(count.hub, count.server, start, end, more.failed, more.calls, QUIET, turned).first();
  if (near) return;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1) ON CONFLICT (hub, server, started) DO UPDATE SET ended = max(server_trouble.ended, excluded.ended), failed = server_trouble.failed + excluded.failed, total = server_trouble.total + excluded.total, minutes = server_trouble.minutes + ?7')
      .bind(count.hub, count.server, start, end, more.failed, more.calls, turned),
    env.DB.prepare('DELETE FROM server_trouble WHERE ended < ?').bind(start - KEEP_SPANS),
  ]);
}
/* For the manager's page (api.ts, state): this hub's spans to say (shown) that ended in the last two days, oldest first. Whether one is still
   going is the page's to say (it is, until QUIET after it ended), in the viewer's own time. */
export const troubleQuery = (env: Env, hub: string, at = Math.floor(Date.now() / 1000)) => env.DB.prepare('SELECT server, started AS since, ended AS until, failed, total FROM server_trouble WHERE hub = ? AND ended > ? AND minutes >= ? ORDER BY started').bind(hub, at - 2 * 86_400, SAID);
export type Trouble = Omit<Span, 'minutes'> & {server: Server};

/* ---------- AIOStreams, counted from what plays ---------- */
/* Each person's apps reach AIOStreams only through their own AIOMetadata setup, so the rule above never sees it fail: the app's versions
   (PlaybackInfo) come back a 200 whatever AIOStreams did. What AIOMetadata 4.3.2 answers (read from its source, tag v4.3.2, 29 Dec:
   jellyfin/index.ts, resolveSourcesFor and attachSources; jellyfin/streams.ts, toNotice and fetchStreams):
   - the versions, with a placeholder (Type 'Placeholder', Path /jellyfin/placeholder.mp4) after them for each stream that has no
     address to play (toNotice: no url, infoHash, nzb or the like), named by that stream's own name and title (or description) on two
     lines: an AIOStreams error stream ("[❌] Torrentio TB"), or a source's own trouble message (Pithos says it can't reach Proteus);
   - only such placeholders, when every stream was one;
   - none at all (MediaSources [] with NoCompatibleStream), when AIOStreams gave nothing or failed; why is said only on a title's details,
     as a placeholder ("Stream addon not reachable", "did not answer within", "answered 5xx" or 429: streams.ts, fetchStreams), which is
     read here too should one come.
   So what each such answer held is counted, a day at a time by hub (stream_counts, migrations/0067): a version to play ('found'); none,
   AIOStreams' failure ('failed': said so, or a title someone here has played, which has versions); none for a title nobody here has played
   ('none': an obscure title may truly have none, so it is counted apart, never as trouble). Placeholders alone that a stream source sent
   (named: AIOStreams' answer passing through the hub on its way to AIOMetadata says whose each is, streams.ts, heardOf) are that source
   failing, counted for it on Sources (source_counts), and the server only asked: it answered. A title's other placeholders ("No streams
   found", a notice nobody can be named for) say nothing of AIOStreams being down, and count as before. Two weeks of counts decide
   whether a second AIOStreams is worth it.
   A person asking again for the same title within ASKED_AGAIN (an app retrying every few seconds, a person pressing play again) is
   counted once (askOf), by the best that came of it: a later ask that found versions moves the window's one count from failed or none
   to found, once. */
export const STREAMS_KEEP = 14;
const PLACEHOLDER = /\/jellyfin\/placeholder\.mp4$/, DOWN = /^stream addon (not reachable|did not answer|answered (5\d\d|429)\b)/i;
/* What one PlaybackInfo answer held: 'found', 'failed', or 'empty' (none, and nothing said of why: whether the title is known decides),
   with the names of the placeholders it held when it held nothing else (`notices`, as AIOMetadata gave them), but AIOMetadata's own
   failure placeholders. */
export function answerOf(text: string): {got: 'found' | 'failed' | 'empty'; notices: string[]} | null {
  let sources: {Type?: string; Path?: string; Name?: string}[];
  try {sources = (JSON.parse(text) as {MediaSources?: typeof sources}).MediaSources ?? [];} catch {return null;}
  if (!Array.isArray(sources)) return null;
  const real = sources.filter(source => source?.Type !== 'Placeholder' && !PLACEHOLDER.test(source?.Path ?? ''));
  if (real.length) return {got: 'found', notices: []};
  const names = sources.map(source => String(source?.Name ?? ''));
  return names.some(name => DOWN.test(name.trim())) ? {got: 'failed', notices: []} : {got: 'empty', notices: names.filter(Boolean)};
}
export const streamed = (text: string) => answerOf(text)?.got ?? null;
/* Whether this ask is the first of its kind (`key`: always the hub's id, the person's and the title's) in ASKED_AGAIN, as this running
   copy of the Worker saw it, and that window's own record (Window: what its one count said, filled by whoever counted it), so a later
   ask that did better can move the count, once. Held in memory, never read or written anywhere, so another copy may count a repeat
   once more. */
export const ASKED_AGAIN = 600_000;
/* `at` when the window began; `day` the day its count went to; `got` what the Stream server's count said (countStreams; 'asked' for
   a source's own trouble alone); `sources` what each source's said (streams.ts, heardOf): asked, had, failed and late, by id. */
export interface Window {at: number; day?: string; got?: 'found' | 'failed' | 'none' | 'asked'; sources?: {asked: string[]; had: string[]; failed: string[]; late: string[]}}
const asks = new Map<string, Window>();
export function askOf(key: string, at = Date.now()): {first: boolean; window: Window} {
  const was = asks.get(key);
  if (was && at >= was.at && at - was.at < ASKED_AGAIN) return {first: false, window: was};
  if (asks.size >= 5000) {for (const [one, window] of asks) if (at - window.at >= ASKED_AGAIN) asks.delete(one); if (asks.size >= 5000) asks.clear();}
  const window: Window = {at}; asks.set(key, window);
  return {first: true, window};
}
/* One answer counted, after it was given: an empty one is AIOStreams' failure when someone in the hub played or downloaded the title.
   Asked of each person with the people, by their own plays' and fetches' keys (hub, person, item): two looks a person, a few rows
   each answer however many plays the hub has. By the title alone (`WHERE hub = ? AND item = ?`, no index has it) a title nobody
   here has read every play and fetch of the hub (learned:L-CO-03); an index on it would cost a row written with every new play and
   every title opened, for an answer that only comes when a title has no versions.
   `named`: whether a stream source can be named for any of the placeholders an answer held alone (streams.ts, noticesNamed: one row
   read, only for such an answer, and in place of the look above when one can). A repeat within ASKED_AGAIN reads and writes nothing,
   but the one that first finds versions after a count of failed or none: one write, moving that count to found. */
export async function countStreams(env: Env, hub: string, person: string, item: string, text: string, at = Date.now(), named?: (notices: string[]) => Promise<boolean>) {
  const read = answerOf(text); if (!read) return;
  const {first, window} = askOf(`${hub}/${person}/${item}`, at);
  if (!first) {
    // (Asked again: only versions found where the window's count said failed or none change anything.)
    const was = window.got;
    if (read.got !== 'found' || (was !== 'failed' && was !== 'none') || !window.day) return;
    window.got = 'found';
    await env.DB.prepare(`UPDATE stream_counts SET ${was} = max(0, ${was} - 1) WHERE hub = ? AND day = ?`).bind(hub, window.day).run();
    return;
  }
  // (A source's own trouble, and the server answered: asked, and nothing more.)
  const theirs = read.got === 'empty' && read.notices.length > 0 && !!named && await named(read.notices).catch(() => false);
  // (`item` in its one form, as plays keep it; fetches keep the same without dashes: versions.ts, canonical.)
  const title = item, flat = item.toLowerCase().replace(/-/g, '');
  const known = read.got === 'empty' && !theirs && !!await env.DB.prepare(`SELECT 1 FROM people p WHERE p.hub = ?1 AND (EXISTS (SELECT 1 FROM plays WHERE hub = ?1 AND person = p.id AND item = ?2)
    OR EXISTS (SELECT 1 FROM fetches WHERE hub = ?1 AND person = p.id AND item = ?3)) LIMIT 1`).bind(hub, title, flat).first();
  const failed = read.got === 'failed' || known ? 1 : 0, none = read.got === 'empty' && !theirs && !known ? 1 : 0, day = new Date(at).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO stream_counts (hub, day, asked, failed, none) VALUES (?, ?, 1, ?, ?) ON CONFLICT (hub, day) DO UPDATE SET asked = asked + 1, failed = failed + excluded.failed, none = none + excluded.none').bind(hub, day, failed, none),
    env.DB.prepare('DELETE FROM stream_counts WHERE hub = ? AND day < ?').bind(hub, new Date(at - STREAMS_KEEP * 86_400_000).toISOString().slice(0, 10)),
  ]);
  // (Noted once written, so a later ask that did better moves what is there.)
  window.day = day; window.got = failed ? 'failed' : none ? 'none' : read.got === 'found' ? 'found' : 'asked';
}
/* For the manager's page (api.ts, state): the last two weeks' counts, together. */
export const streamsQuery = (env: Env, hub: string) => env.DB.prepare('SELECT coalesce(sum(asked), 0) AS asked, coalesce(sum(failed), 0) AS failed, coalesce(sum(none), 0) AS none, min(day) AS since FROM stream_counts WHERE hub = ?').bind(hub);
