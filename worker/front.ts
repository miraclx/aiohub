import {isAvatarUrl} from '../src/avatars';
import {avatarPngBytes} from '../src/avatar';
// The sign-in front. People point any Jellyfin app at  https://<site>/h/<code>  and type their hub username and password.
// Each person's apps are answered by their own AIOMetadata setup (worker/native.ts), or by the hub's AIOStreams setup until
// theirs is made. The hub keeps one sign-in per person there, and gives each app its own token that it can look up and take away.
// An app never sees that sign-in, its token, user id or address. Video links and poster links pass through
// untouched, so video and artwork go straight from the device to where they are kept and never through here. (Some
// poster links point at the AIOStreams host's public image cache; they carry no sign-in.)
// Taking a token away (sign-out, pause) reaches every running copy of the Worker within about twenty seconds.
import {AUDIO_MODES, BEHIND_AFTER, CERTS, LEAD_RATE, FINISHED_AT, FINISHED_PCT, LANGUAGES, MARKS, NEAR_END, PAUSED_HEARD, PAUSED_MOST, PLAYING_HEARD, SUBTITLE_MODES, clockSaid, inAbout, untilReset, waitSaid} from '../src/data';
import type {AudioMode, SubtitleMode} from '../src/data';
import type {Env} from './util';
import {downAnswer, isDown} from './down';
import {FINISHED, endedOver, spotAfter} from './finished';
import {refused, uncued, undrawn} from './cue';
import {MOUNT, TESTING, pausedSql, blocked, borrowed, checkPassword, failed, fence, getSecret, guesses, logged, loggedOn, newId, newToken, now, outward, outwardPairs, pastListed, putSecret, same, seal, serverIdFor, sha, stayed, swap, swapAll, unseal} from './util';
import type {Call, Clear, Quiet, Target, Undo} from './trakt';
import {LINK, brief, briefEnd, briefRun, deliver, history, nextReads, playedOf, progressOf, queue, soon, stopQuiet, syncOn, taking, tooLittle} from './trakt';
import {history as historyOf, remember, unmark} from './carry';
import {heartKey, noteHeart} from './hearts';
import {DOWNLOADED, SILENT_READS, STARTED, UNHEARD, forgetWatchlist, recheck} from './rows';
import {begun} from './seenow';
import {HUB_OWNER, SOURCE_SAID} from './native';
// (A resend made while an app waits only marks a Home change; the cron then makes the call: notice.ts.)
import {TMDB_OWNER, limitOf as contentLimitOf, unfinished} from './foryou';
import {marks, spread} from './graph';
import {where as whereKey} from './places';
import {budgetOf, charge, clipLink, countAs, hubPast, later as whoseLater, limitOf, past, shareOf, today, used} from './requests';
import type {Facts, Kin, Listed, Pair, Source} from './versions';
import {airedYears, arranged, canonical, episodeFacts, exchanged, itemFacts, reportedId, sameId} from './versions';
import {filmMarks, segmentsOf} from './skips';
import {unpacked} from './here';
import made from './clips.json';
import {fitting} from './limit';
import {CARRY_ON, LEAD_QUIET, OWN_SCREEN, claim, free, heldBy, inIt, leads, membersOf, nowPlaying, overLimit, refusedPlay, sessionOf} from './together';
import type {Later, Session} from './together';
import {HEDGE, askedOf, forgetSearch, searchFor, warm} from './search';
import type {Server} from './servers';
import {ATTEMPT_GAP, SLOW, countStreams, judge, openFailed, playOpened, tally} from './servers';
import {countSetRight, setRight, showAsked} from './nextup';
import {addressKey, heardAt, noticesNamed, race} from './streams';
import {warmDue, warmNext} from './warm';
import type {Heard} from './streams';
import type {Look} from './kept';
import {noteOpen, noteShown, wayOf} from './shown';
import {FRESH, PATIENCE, WAIT, writable, wrote, bared, ended, failing, filled, keep, listed, look, missing, movedNow, pastEnd, playing, refuses, renewing, resumed, saysNothing, shown, standIn, stood, stoodPage, ticketOf, together, unwritten} from './kept';
import {pushTo} from './push';
import {lastPlay, lastPlayNote, openedNote, pinTriesNote, signedInNote} from './members';
import {ZONE, clockIn, knownZone} from './year';
import {PREFS_ID, everyoneAsked, everyoneDoc, everyoneOf, withEveryone} from './appdefaults';
import {backOf, guarded, readBy} from './sleeveback';
import type {Back} from './sleeveback';
import {APP_ACTIVITY, APP_CLEAR, APP_EXPORT, APP_HISTORY, activity, exported, forgetCounts, nobodys, ownAsked, pages} from './appactivity';
import {INFO, SHEET_KIND, dressed, settingsOf, sheetOf} from './sleeve';
import type {SleeveKept} from './sleeve';
// (The most titles one Remove from history takes: each is Not me's work for every play of it.)
const CLEAR_AT_ONCE = 100;

const SEEN_EVERY = 600, REMEMBER = 20_000, MOST_DEVICES = 30;
// The headers are named one by one: in a browser, `*` does not cover Authorization.
const CORS = {'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept, range, x-emby-authorization, x-emby-token, x-mediabrowser-token, x-aiostreams-client, x-aiostreams-device, x-aiostreams-platform, x-aiostreams-network, x-aiostreams-purpose', 'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS', 'access-control-max-age': '86400'};
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
/* What a hub's server says of itself with no sign-in (System/Info/Public, System/Ping), as last answered: by hub (rows_cache, `public:`),
   written only when it changed. It stands in while AIOStreams does not answer within PUBLIC_WAIT (front, below). */
const PUBLIC = /^\/system\/(info\/public|ping)$/, PUBLIC_WAIT = 3000, publics = new Map<string, {text: string; type: string}>();
async function publicKept(env: Env, hub: string, lower: string) {
  const key = `${hub}${lower}`, known = publics.get(key); if (known) return known;
  const row = await env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(hub, `public:${lower}`).first<{items: string}>().catch(() => null);
  return row ? JSON.parse(row.items) as {text: string; type: string} : null;
}
async function keepPublic(env: Env, hub: string, lower: string, text: string, type: string) {
  const key = `${hub}${lower}`, known = publics.get(key); if (known?.text === text && known.type === type) return;
  if (publics.size > 5000) publics.clear(); publics.set(key, {text, type});
  await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, '#hub', ?2, ?3, ?4) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items WHERE rows_cache.items != excluded.items").bind(hub, `public:${lower}`, now(), JSON.stringify({text, type})).run();
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...CORS}});
const AUTH_HEADERS = ['authorization', 'x-emby-authorization', 'x-emby-token', 'x-mediabrowser-token'];
function tokenOf(request: Request, url: URL) {
  for (const name of AUTH_HEADERS.slice(0, 2)) {const found = /Token="?([^",\s]+)"?/i.exec(request.headers.get(name) ?? ''); if (found) return found[1];}
  return request.headers.get('x-emby-token') ?? request.headers.get('x-mediabrowser-token') ?? url.searchParams.get('api_key') ?? url.searchParams.get('ApiKey') ?? '';
}
/* The request as an app with no sign-in would send it, at `path` (the part after the hub's code): every sign-in header and address
   parameter taken out. */
function unsigned(request: Request, url: URL, path: string) {
  const headers = new Headers(request.headers), at = new URL(url);
  for (const name of AUTH_HEADERS) headers.delete(name);
  for (const name of [...at.searchParams.keys()]) if (/^api_?key$/i.test(name)) at.searchParams.delete(name);
  const mount = /^\/h\/[^/]+/.exec(at.pathname)?.[0]; if (mount) at.pathname = mount + path;
  return new Request(at, {method: request.method, headers});
}
function clientOf(request: Request) {
  const header = request.headers.get('authorization') ?? request.headers.get('x-emby-authorization') ?? '';
  const part = (name: string) => {const found = new RegExp(`${name}="?([^",]+)"?`, 'i').exec(header)?.[1] ?? ''; try {return decodeURIComponent(found).slice(0, 80);} catch {return found.slice(0, 80);}};
  return {device: part('DeviceId'), name: part('Device'), app: part('Client')};
}
/* Roughly where a request came from, as Cloudflare places it: city and country, and the network's name. The address is not kept.
   The test run (tests/run.sh) sets TEST_WHERE so made-up places can be sent in headers; nothing else sets it. */
function whereOf(request: Request, env: Env) {
  const cf = (env.TEST_WHERE === '1' ? {city: request.headers.get('x-test-city') ?? '', country: request.headers.get('x-test-country') ?? '', asOrganization: request.headers.get('x-test-net') ?? ''} : request.cf ?? {}) as {city?: string; country?: string; asOrganization?: string};
  return {place: [cf.city, cf.country].filter(Boolean).join(', ').slice(0, 60), net: String(cf.asOrganization ?? '').slice(0, 60)};
}
/* When a report was made: now. The test run may say it was made some seconds ago (x-test-ago), to play through an evening in seconds. */
const whenOf = (request: Request, env: Env) => Date.now() - (env.TEST_WHERE === '1' ? Number(request.headers.get('x-test-ago')) * 1000 || 0 : 0);

// Where each picture lives. Asking AIOStreams is slow (learned:L-PX-01), and the answer is a redirect that
// rarely changes, so each running copy of the Worker remembers it for an hour and browsers keep it for a day. Adds no requests.
const pictures = new Map<string, {location: string; until: number}>(), PICTURE = /^\/items\/[^/]+\/images\//, PICTURE_KEEP = 'public, max-age=86400';
interface Upstream {user: string; pass: string; auth?: string; base?: string}
interface Answer {AccessToken: string; User: {Id: string; Name?: string; aiostreams?: {everyone?: unknown}}; SessionInfo?: Record<string, unknown>}
// hub: which hub the sign-in belongs to; a remembered seat answers only for that hub.
// trakt: their Trakt is connected to the hub (its rows, and Favorites if they turned that on). scrobble: their Trakt sync is on
// too, so what they play is passed on to Trakt (see scrobble, below, which asks again each time).
// limit: the daily limit that applies to them, 0 for none (requests.ts: their share of the hub's budget; read with the seat, so a change reaches their apps
// within twenty seconds, as a pause does).
// from: a person's setup kept ready on another listed Home server, answering while the one in use fails (readyFor, below): that server's host.
// everyone: on AIOStreams' own server, the id its sign-in says it keeps everyone's app settings under (appdefaults.ts); none on their own setup.
// back: the person pressed "Use the sleeve’s" and some of their apps have not read their settings since (sleeveback.ts), read with the seat.
// on: the device as people read it (app and name). screen: the device itself, its sign-in as the site shows and removes it by (devices.ref,
// never the token's hash): two devices of one person can have the same name (learned:D-WT-1, amended 14 Dec; learned:D-PB-1).
interface Seat {setup: string; limit: number; cap: number; hub: string; person: string; circle: string; subs: string[]; audio: string[]; mode: SubtitleMode; sound: AudioMode; jf: string; paused: boolean; seen: number; up: string; upId: string; at: number; on: string; screen: string; app: string; base: string; kind: string; trakt: boolean; scrobble: boolean; from?: string; alias?: string; avatar?: string; everyone?: string; back?: Back}
// Kept for a few seconds per running copy of the Worker, so a page of posters is one lookup, not fifty.
// homes: with a Home list (api.ts, setHomes), every Home server of the hub, the one in use first, then the list in order: each person's
// setup is kept ready on each but the one it is on (readyFor). The one in use too, as what a running copy read may be a switch old.
// down: the hub's maintenance switch, until when (down.ts), as this copy last read the hub.
// sheet: the sleeve the hub hands out with server info (sleeve.ts, sheetOf), null for none.
// settings: the app settings that sleeve sets, as the app keeps them (sleeve.ts, settingsOf), for everyone's document.
interface Found {id: string; up: string; at: number; pictures: string; name: string; homes: string[]; down: number; sheet: {css: string; tag: string} | null; settings: Readonly<Record<string, string>>}
const hubs = new Map<string, Found>(), seats = new Map<string, Seat>();
/* A person's top-level libraries on their own server, asked for once and kept ten minutes per running copy. Asked before the app's own
   request goes (a watched list under one of them, below), so given LIBRARIES_WAIT at most: a server that says nothing leaves the request
   to go on as asked, not held with it. */
const libraries = new Map<string, {ids: Set<string>; at: number}>(), LIBRARIES_WAIT = 3000;
async function librariesOf(seat: Seat): Promise<Set<string>> {
  const key = `${seat.base}/${seat.upId}`, known = libraries.get(key);
  if (known && Date.now() - known.at < 600_000) return known.ids;
  const answer = await fetch(`${seat.base}/UserViews?userId=${encodeURIComponent(seat.upId)}`, {headers: {accept: 'application/json', authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${seat.jf}", Version="1", Token="${seat.up}"`}, signal: AbortSignal.timeout(LIBRARIES_WAIT)})
    .then(found => found.ok ? found.json() : null).catch(() => null) as {Items?: {Id?: string}[]} | null;
  const ids = new Set((answer?.Items ?? []).map(item => String(item.Id ?? '')).filter(Boolean));
  if (libraries.size > 2000) libraries.clear();
  if (ids.size) libraries.set(key, {ids, at: Date.now()});
  return ids;
}

/* The hub keeps one AIOMetadata setup per person (see native.ts), and a person with one ('upstream-aiom')
   is served by it; anyone without one yet is served by AIOStreams. Its base is that setup's Jellyfin address. In
   AIOMetadata the setup's id is the owner's user id, the ServerId and the server's Id, so the app gets the person's usual id for the
   user and AIOStreams' server id for the server, and never sees the setup's id. AIOMetadata sends picture bytes itself, so the hub
   sends the app there instead of carrying them: always to the hub's own Home setup, which holds nothing personal, never to a
   person's. Its item ids are dashed, which is how such a picture request is told apart without a token. */
const VIA = 'upstream-aiom', AIOM_ITEM = /^\/items\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/images\//;
/* Suggestions from a search: what is asked of their server instead (null: nothing typed, or no kind of title it can search), whether it
   had none of its own, and its titles as Jellyfin words suggestions. */
const HINTS = 20, HINTED = ['Movie', 'Series'];
export function hintsAsked(url: URL, user: string): string | null {
  const of = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value])), term = (of.get('searchterm') ?? '').trim(), kinds = (of.get('includeitemtypes') ?? '').split(',').map(kind => kind.trim()).filter(Boolean), wanted = kinds.length ? HINTED.filter(kind => kinds.includes(kind)) : HINTED;
  if (!term || !wanted.length) return null;
  return `/Users/${user}/Items?${new URLSearchParams({searchTerm: term, IncludeItemTypes: wanted.join(','), Recursive: 'true', Limit: String(Math.min(50, Math.max(1, Math.floor(Number(of.get('limit'))) || HINTS)))})}`;
}
// HINTLESS: how long a server whose suggestions came back empty while its own search found titles is taken to have none, by its
// address, in this running copy (Odin asks for suggestions at every key or two: one call each, not two).
const HINTLESS = 86_400_000, hintless = new Map<string, number>();
const bare = (text: string) => {try {const had = (JSON.parse(text) as {SearchHints?: unknown[]}).SearchHints; return Array.isArray(had) && !had.length;} catch {return false;}};
export function hinted(text: string): string | null {
  try {
    const items = (JSON.parse(text) as {Items?: {Id: string; Name?: string; Type?: string; MediaType?: string; ProductionYear?: number; ImageTags?: Record<string, string>; BackdropImageTags?: string[]; PrimaryImageAspectRatio?: number; RunTimeTicks?: number}[]}).Items ?? [];
    return JSON.stringify({SearchHints: items.map(item => ({ItemId: item.Id, Id: item.Id, Name: item.Name, Type: item.Type, MediaType: item.MediaType ?? 'Video', ProductionYear: item.ProductionYear, PrimaryImageTag: item.ImageTags?.Primary, ...(item.BackdropImageTags?.[0] ? {BackdropImageTag: item.BackdropImageTags[0], BackdropImageItemId: item.Id} : {}), PrimaryImageAspectRatio: item.PrimaryImageAspectRatio, RunTimeTicks: item.RunTimeTicks, IsFolder: item.Type === 'Series', Artists: []})), TotalRecordCount: items.length});
  } catch {return null;}
}
/* Unwatched titles across every library (Odin's random unwatched row): AIOMetadata (4.2.3) reads "unwatched" only within a library,
   and walks every catalog for these as for any other, so some came ticked (8 of 240 on TEST, 4 Dec 2026) and a title in two catalogs
   came twice. Those are left out here, and the count goes down by as many: only for this request, read once, as the app asked. */
export function unwatchedAcross(url: URL, lower: string) {
  if (!/^\/(users\/[^/]+\/)?items$/.test(lower)) return false;
  const of = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value.toLowerCase()]));
  return !of.get('parentid') && !of.get('searchterm') && !of.get('ids') && of.get('recursive') === 'true' && ((of.get('filters') ?? '').split(',').some(filter => filter.trim() === 'isunplayed') || of.get('isplayed') === 'false');
}
export function unwatchedOnly(text: string): string {
  let answer: {Items?: {Id?: unknown; UserData?: {Played?: unknown}}[]; TotalRecordCount?: unknown};
  try {answer = JSON.parse(text);} catch {return text;}
  if (!Array.isArray(answer?.Items)) return text;
  const ids = new Set<unknown>(), items = answer.Items.filter(item => {if (item?.UserData?.Played === true || (item?.Id && ids.has(item.Id))) return false; ids.add(item?.Id); return true;}), out = answer.Items.length - items.length;
  if (!out) return text;
  return JSON.stringify({...answer, Items: items, ...(typeof answer.TotalRecordCount === 'number' ? {TotalRecordCount: Math.max(0, answer.TotalRecordCount - out)} : {})});
}
const AIOM_PRIVATE = /^\/aiostreams\/(users|activity|history)/;
/* Continue Watching and Next Up asked for under one of the hub's rows (ParentId: a library, or a row or folder within one), as Plezy
   asks on each library's page ("Continue Watching in <row>"): an empty list, answered here. A row is a list of titles to pick from, not
   where what someone is in the middle of lives, and their server answers the whole list under every row (AIOMetadata 4.3.1), so each
   page repeated it. Apps leave an empty section out. Asked without a ParentId, or under a show or a season, it goes on as asked.
   learned:D-CW-1. */
const ROW_SCOPED = /^\/(?:(?:users\/[^/]+\/items|useritems)\/resume|shows\/nextup)$/;
// AIOMetadata's ids for a library, a collection and a folder in one (4.2.3, idsCodec.ts: first byte 0xb2; kept.ts, viewId).
const ROW_ID = /^b2[0-9a-f]{30}$/;
async function rowScoped(seat: Seat, url: URL, lower: string) {
  if (!ROW_SCOPED.test(lower)) return false;
  const parents = [...url.searchParams].filter(([name, value]) => name.toLowerCase() === 'parentid' && value).map(([, value]) => value.replace(/-/g, '').toLowerCase());
  if (parents.length !== 1) return false;
  if (ROW_ID.test(parents[0])) return true;
  // A show, a season or a film (a packed id, kept.ts): theirs to answer, without asking for their libraries first.
  if (parents[0].startsWith('a1')) return false;
  // Should a later version name its libraries otherwise: one of their top-level libraries, as their server lists them.
  return [...await librariesOf(seat)].some(id => id.replace(/-/g, '').toLowerCase() === parents[0]);
}
// What apps and Trakt call the hub. They read it before anyone signs in, so it is the hub's, set under Hub, General.
const DEFAULT_NAME = 'AIOHub';
/* A saved hub is looked up again on its next request here; other running copies catch up within the minute. */
export const forgetHub = (code: string) => hubs.delete(code);
/* Someone's connections or settings changed: their apps here are looked up again on their next request (other copies within twenty
   seconds). With no person, everyone's on the hub (a group's or the hub's settings saved). */
export const forgetSeats = (hub: string, person?: string) => {for (const map of [seats, whose]) for (const [id, seat] of map) if (seat.hub === hub && (person === undefined || seat.person === person)) map.delete(id); for (const key of standbys.keys()) if (key.startsWith(person === undefined ? `${hub}/` : `${hub}/${person}/`)) standbys.delete(key);};
// A hub looked up over a minute ago, but not ten, answers this request and is looked up again beside it, so nobody waits for that.
async function hubOf(env: Env, code: string, ctx: ExecutionContext): Promise<Found | null> {
  const known = hubs.get(code), age = known ? Date.now() - known.at : Infinity;
  if (known && age < 60_000) return known;
  if (!known || age > 600_000) return readHub(env, code);
  known.at = Date.now() - 30_000;
  ctx.waitUntil(logged('hub again', readHub(env, code).then(found => {if (!found && hubs.get(code) === known) hubs.delete(code);})));
  return known;
}
async function readHub(env: Env, code: string): Promise<Found | null> {
  // (With the copy of the sleeve fetched from an address, if the hub uses one: sleeve.ts, sheetOf.)
  const row = await env.DB.prepare("SELECT h.id, h.data, h.down, s.value, t.items AS sheet FROM hubs h LEFT JOIN secrets s ON s.hub = h.id AND s.owner = '#hub' AND s.kind = 'catalogs' LEFT JOIN rows_cache t ON t.hub = h.id AND t.person = '#hub' AND t.kind = ? WHERE h.code = ?").bind(SHEET_KIND, code).first<{id: string; data: string; down: number; value: string | null; sheet: string | null}>();
  if (!row) return null;
  // Each hub can use its own AIOStreams server; everything below talks to that one.
  const data = JSON.parse(row.data) as {hostUrl?: string; metaUrl?: string; serverName?: string; homesAlso?: {url?: string}[]; sleeve?: SleeveKept}, home = await unseal<{uuid: string; at?: string}>(env, `${row.id}/#hub/catalogs`, row.value);
  const pictures = home ? `${home.at ?? data.metaUrl ?? env.AIOM_ORIGIN}/jellyfin/${home.uuid}` : '';
  const also = (data.homesAlso ?? []).map(one => String(one.url ?? '')).filter(Boolean), homes = also.length ? [...new Set([data.metaUrl || env.AIOM_ORIGIN || '', ...also].filter(Boolean))] : [];
  const found = {id: row.id, up: data.hostUrl || env.UP_ORIGIN, at: Date.now(), pictures, name: data.serverName || DEFAULT_NAME, homes, down: row.down ?? 0, sheet: sheetOf(data.sleeve, row.sheet), settings: settingsOf(data.sleeve)};
  hubs.set(code, found); return found;
}
/* Signs in to AIOStreams as this person and keeps the answer, so it happens once and not on every app sign-in. */
async function mint(env: Env, hub: string, person: string, jf: string, upstream: Upstream, kind = 'upstream'): Promise<Answer | null> {
  // A brake: AIOStreams allows only a few sign-ins per address, so one person gets at most two there in ten minutes, however often
  // it says no. Their own AIOMetadata setup has no such limit, so a few more are allowed (each device may need one after a change).
  // (A sign-in to a setup kept ready on another listed server, READY_SIGNIN, counts with theirs: the same six.)
  const brake: [string, number][] = [[`mint:${hub}:${person}`, kind.startsWith(VIA) ? 6 : 2]], own = !kind.startsWith(READY_SIGNIN);
  if (await blocked(env, brake)) {if (own) await signInFailed(env, hub, person); return null;}
  await failed(env, brake);
  const answer = await fetch(`${upstream.base ?? env.UP_ORIGIN + MOUNT}/Users/AuthenticateByName`, {method: 'POST', headers: {'content-type': 'application/json', authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${jf}", Version="1"`}, body: JSON.stringify({Username: upstream.user, Pw: upstream.pass})});
  if (answer.status !== 200) {if (own) await signInFailed(env, hub, person); return null;}
  const auth = await answer.text();
  await env.DB.batch([await putSecret(env, hub, person, kind, {...upstream, auth}), ...(own ? [signedIn(env, hub, person)] : [])]);
  return JSON.parse(auth) as Answer;
}
/* Their apps failing to sign in (mint, above: the server refused this person's sign-in, or the brake held it), kept by hub and person
   (rows_cache SIGNIN_FAILING: `at` the latest failure, `since` the first since the last good sign-in), for the manager's Needs a look
   (src/data.ts, needsOf: only once it keeps failing). Written at most once in SIGNIN_NOTE by each running copy, so an app asking again
   and again costs a write now and then; a good sign-in (their own setup's, not one kept ready on another server) lets it go. Never
   what the server said. */
export const SIGNIN_FAILING = 'signin-failing';
const SIGNIN_NOTE = 300_000, signInNoted = new Map<string, number>();
async function signInFailed(env: Env, hub: string, person: string) {
  const key = `${hub}/${person}`, at = Date.now();
  if (at - (signInNoted.get(key) ?? 0) < SIGNIN_NOTE) return;
  if (signInNoted.size > 2000) signInNoted.clear(); signInNoted.set(key, at);
  await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, json_object('since', ?4)) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at")
    .bind(hub, person, SIGNIN_FAILING, Math.floor(at / 1000)).run().catch(() => null);
}
const signedIn = (env: Env, hub: string, person: string) => {signInNoted.delete(`${hub}/${person}`); return env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, SIGNIN_FAILING);};
/* An app's seat: who it is, and what holds for them now. `paused`: Pause playing, theirs or their group's, or they left the hub (api.ts,
   leave; their apps are signed out then, so this holds only for a seat a running copy still remembers): the gate alone (gateFor). */
async function seatOf(env: Env, hub: string, id: string): Promise<Seat | null> {
  // Circle-scoped tokens stay one token per device across profile switches and are checked live against the circle roster, so a
  // profile switch or leaving a circle takes effect on the next request on every running copy. Other tokens keep the short cache.
  const known = seats.get(id); if (known && known.hub === hub && !known.circle && Date.now() - known.at < REMEMBER) return known;
  const row = await env.DB.prepare(`SELECT d.person, d.ref, d.seen, d.app, d.name, d.circle, coalesce(nullif(json_extract(p.data, '$.alias'), ''), p.name) AS alias, json_extract(p.data, '$.avatar') AS avatar, json_extract(p.data, '$.sleeveBack') AS back, json_extract(p.data, '$.settings.dailyShare') AS own, json_extract(g.data, '$.settings.dailyShare') AS shared, json_extract(h.data, '$.defaults.dailyShare') AS whole, json_extract(h.data, '$.budget') AS budget, coalesce(json_extract(p.data, '$.settings.subtitles'), json_extract(g.data, '$.settings.subtitles'), json_extract(h.data, '$.defaults.subtitles')) AS subs, coalesce(json_extract(p.data, '$.settings.languages'), json_extract(g.data, '$.settings.languages'), json_extract(h.data, '$.defaults.languages')) AS audio, coalesce(json_extract(p.data, '$.settings.subtitleMode'), json_extract(g.data, '$.settings.subtitleMode'), json_extract(h.data, '$.defaults.subtitleMode')) AS mode, coalesce(json_extract(p.data, '$.settings.audioMode'), json_extract(g.data, '$.settings.audioMode'), json_extract(h.data, '$.defaults.audioMode')) AS sound, ${pausedSql('p', 'g')} AS paused, p.jf, s.value, m.value AS via, (SELECT substr(q.value, 4, 16) FROM secrets q WHERE q.hub = d.hub AND q.owner = d.person AND q.kind = 'aiom') AS setup, EXISTS (SELECT 1 FROM secrets t WHERE t.hub = d.hub AND t.owner = d.person AND t.kind = ?) AS trakt, EXISTS (SELECT 1 FROM sync y WHERE y.hub = d.hub AND y.person = d.person AND y.matching = 1) AS synced FROM devices d JOIN people p ON p.hub = d.hub AND p.id = d.person JOIN hubs h ON h.id = d.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN secrets s ON s.hub = d.hub AND s.owner = d.person AND s.kind = 'upstream' LEFT JOIN secrets m ON m.hub = d.hub AND m.owner = d.person AND m.kind = ? WHERE d.id = ? AND d.hub = ? AND (d.circle = '' OR EXISTS (SELECT 1 FROM circles c JOIN circle_members m ON m.hub = c.hub AND m.circle = c.id WHERE c.hub = d.hub AND c.id = d.circle AND m.person = d.person AND p.left_at = 0))`)
    .bind(LINK, VIA, id, hub).first<{person: string; ref: string; seen: number; app: string; name: string; circle: string | null; alias: string | null; avatar: string | null; back: string | null; own: number | null; shared: number | null; whole: number | null; budget: number | null; subs: string | null; audio: string | null; mode: string | null; sound: string | null; paused: number; jf: string; value: string | null; via: string | null; setup: string | null; trakt: number; synced: number}>();
  seats.delete(id); if (!row) return null;
  // A device signed in before its person's sign-in changed (moved to their own AIOMetadata setup, renamed) has no session there
  // yet: one is made now, so the app carries on without being signed out.
  const kind = row.via ? VIA : 'upstream', upstream = await unseal<Upstream>(env, `${hub}/${row.person}/${kind}`, row.via ?? row.value);
  const answer = upstream?.auth ? JSON.parse(upstream.auth) as Answer : upstream ? await mint(env, hub, row.person, row.jf, upstream, kind) : null;
  if (!answer) return null;
  const budget = budgetOf(env, row.budget), seat = {setup: row.setup ?? '', limit: limitOf(shareOf(row.own, row.shared, row.whole), budget), cap: budget, hub, person: row.person, circle: row.circle ?? '', subs: languagesOf(row.subs), audio: languagesOf(row.audio), mode: modeOf(row.mode), sound: soundOf(row.sound), jf: row.jf, paused: !!row.paused, seen: row.seen, up: answer.AccessToken, upId: answer.User.Id, at: Date.now(), on: [row.app, row.name].filter(Boolean).join(' · '), screen: row.ref, app: row.app ?? '', base: upstream?.base ?? env.UP_ORIGIN + MOUNT, kind, trakt: !!row.trakt && !!env.TRAKT_CLIENT_ID, scrobble: !!row.trakt && !!row.synced && !!env.TRAKT_CLIENT_ID, alias: row.alias ?? '', avatar: row.avatar ?? '', everyone: kind === VIA ? '' : upEveryone(answer), back: backOf(row.back, now())};
  if (seats.size > 2000) seats.clear(); if (!row.circle) seats.set(id, seat);
  if (whose.size > 2000) whose.clear(); whose.set(id, seat); return seat;
}
/* AIOStreams' own everyone id, as its sign-in says it (users.ts, userDto), or none. */
const upEveryone = (answer: Answer) => {const id = answer.User.aiostreams?.everyone; return typeof id === 'string' && /^[\w-]{1,64}$/.test(id) ? id : '';};
/* Whose a request answered before its sign-in is looked up is (a poster, an avatar: front, below), when this copy does not remember the
   sign-in (`seats`, held): found after the answer, for their count (learned:D-CO-6). Each copy keeps every seat it looked up WHOSE_KEEP,
   circle ones too (which `seats` never keeps, as they are checked live), for this alone: a profile switched in a circle counts its posters
   on the profile before until the app's next other request here, at most that long. A sign-in not kept is looked up as the rest of the
   path does (seatOf), once at a time however many posters ask together (`whoseAsked`): one read for a page of posters, which the app's next
   request finds kept. */
const WHOSE_KEEP = 600_000, whose = new Map<string, Seat>(), whoseAsked = new Map<string, Promise<Seat | null>>();
async function whoseIs(env: Env, hub: string, id: string) {
  const kept = whose.get(id); if (kept && kept.hub === hub && Date.now() - kept.at < WHOSE_KEEP) return kept;
  let got = whoseAsked.get(id); if (!got) {got = seatOf(env, hub, id).catch(() => null).finally(() => whoseAsked.delete(id)); whoseAsked.set(id, got);}
  return got;
}
/* Home per request (docs/dev/failover.md, step 5). A person's setup kept ready on each other listed Home server (native.ts, homesReady:
   `aiom@<host>`) holds their settings, their Jellyfin user name and their app password (`client`), and gives the apps the same ids as the
   one in use: so a request their server in use fails can be asked of it unchanged but for the address and the sign-in. The sign-in there is
   made only when it is first needed and kept as theirs is (READY_SIGNIN, by hub and person, `upstream-aiom@<host>`), within their sign-ins'
   brake (mint); each running copy remembers it REMEMBER, as it does a seat. One for each of the hub's Home servers (Found.homes) but the one
   their setup is on, in order, each looked up only when it is to be asked (`refused`: the token it just turned away, to sign in anew). One
   vault read for them all, when the first is. Nothing of it logged. */
export const READY_SIGNIN = `${VIA}@`;
const standbys = new Map<string, {seat: Seat; at: number}>();
const hostOf = (url: string) => {try {return new URL(url).host;} catch {return url;}};
function readyFor(env: Env, seat: Seat, homes: string[]): ((refused?: string) => Promise<Seat | null>)[] {
  const own = new URL(seat.base).origin, where = (kind: string) => `${seat.hub}/${seat.person}/${kind}`;
  let rows: Promise<Map<string, string>> | null = null;
  const read = () => rows ??= env.DB.prepare('SELECT kind, value FROM secrets WHERE hub = ?1 AND owner = ?2 AND (kind = ?3 OR (kind >= ?4 AND kind < ?5) OR (kind >= ?6 AND kind < ?7))')
    .bind(seat.hub, seat.person, VIA, 'aiom@', 'aiom@~', READY_SIGNIN, `${READY_SIGNIN}~`).all<{kind: string; value: string}>().then(got => new Map(got.results.map(row => [row.kind, row.value])), () => new Map());
  return homes.filter(url => url !== own).map(url => async (refused?: string) => {
    const host = hostOf(url), key = `${seat.hub}/${seat.person}/${host}`, known = standbys.get(key);
    if (!refused && known && Date.now() - known.at < REMEMBER) return known.seat;
    standbys.delete(key);
    const vault = await read(), ready = await unseal<{uuid?: string; client?: string}>(env, where(`aiom@${host}`), vault.get(`aiom@${host}`));
    // (One still being made there: not ready to answer.)
    if (!ready?.uuid || !ready.client) return null;
    const kind = `${READY_SIGNIN}${host}`, base = `${url}${MOUNT}/${ready.uuid}`, via = await unseal<Upstream>(env, where(VIA), vault.get(VIA)), kept = await unseal<Upstream>(env, where(kind), vault.get(kind));
    if (!via?.user) return null;
    const had = kept?.auth && kept.base === base && kept.pass === ready.client ? JSON.parse(kept.auth) as Answer : null;
    const answer = had && had.AccessToken !== refused ? had : await mint(env, seat.hub, seat.person, seat.jf, {user: via.user, pass: ready.client, base}, kind);
    if (!answer) return null;
    const standby: Seat = {...seat, up: answer.AccessToken, upId: answer.User.Id, base, from: host};
    if (standbys.size > 2000) standbys.clear(); standbys.set(key, {seat: standby, at: Date.now()}); return standby;
  });
}
/* Activity: players report what they are playing and how far in. The hub notes the latest state per person and title as those
   reports pass through: on start, on stop, and at most once a minute in between (once in ten minutes while it sits paused).
   Nothing is sent on a person's behalf unless their Trakt is connected and they turned its sync on (scrobble, below). */
// A title's versions, asked for with a POST: a read all the same (Home per request, step 5, in front).
const PLAYBACK_INFO = /^\/items\/[^/]+\/playbackinfo$/;
/* Sent by apps all the time, and changing nothing a Home shows. */
const QUIET_POSTS = /^\/(sessions\/(capabilities|playing\/ping|viewing|logout)|clientlog|displaypreferences|livestreams|syncplay|quickconnect|items\/[^/]+\/playbackinfo|users\/authenticate)/;
const REPORTS: Record<string, 'start' | 'progress' | 'stop'> = {'/sessions/playing': 'start', '/sessions/playing/progress': 'progress', '/sessions/playing/stopped': 'stop'};
/* A report (these, a Ping, or the older forms below) their server could not take (5xx, no answer, or none within REPORT_WAIT) is
   answered as Jellyfin answers it, 204, and sent once more AGAIN_AFTER later, then let go: the next report carries the position
   anyway. An app told its report failed may stop reporting that play: Strand sent nothing more for a whole play after its start
   came back 502 (learned:L-RP-03), so Activity had a start that went quiet. A progress report or a Ping their server answers 404 (it
   no longer holds the play, as after a restart or a long pause: learned:L-PL-13) is answered 204 too, and not sent again: the hub noted
   it already, and the same report would find the same nothing. Any other refusal (4xx: signed out, say) still goes back as it came. */
const REPORT_WAIT = 5000, AGAIN_AFTER = 2000;
/* The older way of reporting the same (Jellyfin's PlayingItems, with or without /Users/{id} in front): POST to start, POST
   /Progress, DELETE to stop, the title in the address and the rest in the body or the address's query. None was seen from any
   app (30 Nov), but their server takes them, so they are noted as the Sessions reports are: made into one (legacyReport). The
   /Users/{id} form goes on to their server without that part, which is the only form it answers. */
const LEGACY = /^\/(?:users\/[^/]+\/)?playingitems\/([\w-]{1,80})(\/progress)?$/i;
function legacyReport(method: string, found: RegExpExecArray, url: URL, body: string | undefined): {kind: 'start' | 'progress' | 'stop'; text: string} | null {
  const kind = method === 'DELETE' ? (found[2] ? null : 'stop' as const) : method === 'POST' ? found[2] ? 'progress' as const : 'start' as const : null;
  if (!kind) return null;
  let sent: Record<string, unknown> = {};
  try {const parsed = JSON.parse(body || '{}'); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) sent = parsed;} catch {sent = {};}
  const asked = (name: string) => [...url.searchParams].find(([key]) => key.toLowerCase() === name)?.[1];
  return {kind, text: JSON.stringify({...sent, ItemId: found[1], PositionTicks: Number(asked('positionticks') ?? sent.PositionTicks) || 0, IsPaused: asked('ispaused')?.toLowerCase() === 'true' || sent.IsPaused === true, ...(asked('mediasourceid') ? {MediaSourceId: asked('mediasourceid')} : {})})};
}
const noted = new Map<string, number>(), seen = new Map<string, {pos: number; at: number; paused: boolean; screen: string}>(), ends = new Set<string>();
// A paused player that keeps reporting is noted once in ten minutes: still heard on Activity (src/activity.tsx), and well inside the
// half hour after which Trakt is told a quiet play stopped (QUIET in trakt.ts).
const EVERY = 60_000, PAUSED_EVERY = 600_000, APART = 1800;
/* The reports a paused player made since this running copy last noted it, by hub, person, title and device, and when the first came:
   they are added to the sitting (`reports`, `pace`: migrations/0063_paused_reports.sql) with the note made anyway, so a paused
   player that reports every ten seconds is counted whole and costs no write of its own. PACE: `pace` fades over this long.
   So are those of a player saying it plays without moving on (learned:D-NT-2, as widened 25 Dec: a stuck "playing" report is left as a
   paused one is), each within STILL_BY seconds of the one before it, from the second note at that spot (`still`, below). */
const resting = new Map<string, {n: number; at: number}>(), PACE = 900, STILL_BY = 1;
/* How many places a sitting keeps (`wheres`, note; learned:D-AC-8): a phone going between Wi-Fi and its own network all evening stays small. */
const WHERES = 12;
/* Every report a device sent of a title since this running copy last wrote its sitting, playing or paused, by the same key (`tally`):
   added to the sitting's `sent` (migrations/0129_person_hours.sql) by the write the note makes anyway, so a play's own rate (its
   reports over its time: src/data.ts, leadOf; learned:D-CO-7) costs no write of its own. Not for a play counted for someone else in a
   watch session: those reports are the lead's. */
const sents = new Map<string, number>();
/* What a noted report did (for watching together: shared, below): the sitting it went to (`started`), whether that sitting is new, and the
   title or show it finished ('' if none). Nothing when it was not noted. */
/* `spot`: for a stop the hub counts as finished that still keeps its place (learned:D-MK-2; finished.ts, spotAfter), where the title
   picks up again, written back to their own server once it took the stop (keepSpot). */
/* `left`: for a report of the title playing, how many seconds of it are left (its listed length, or how far it is known to run, less
   where it is), for asking the next episode's versions ahead (warm.ts). */
interface Outcome {started: number; fresh: boolean; ended: string; joined?: boolean; spot?: {item: string; at: number}; left?: number}
type Step = '' | 'aside' | 'acted';
/* `step` (stepOf, below): 'aside' for a report of a screen the title no longer follows that only says its player is still open (a
   heartbeat, or its stop): it keeps that screen's own sitting alone (heard on Activity, its 45 minutes, its paused reports counted), and
   touches nothing of the title's (its row, Trakt, finishing it, a watch session's play: only a stop of the screen that has that releases
   it). 'acted': that screen did something, so the title follows it again from this report, noted at once. `behind` (stepOf): a paused
   report from a player whose person was heard playing something else since it was last noted (learned:D-ON-1): noted at once, not at
   the next ten minutes, so a player paused and still open is on again (src/data.ts, movedOn) and only one gone quiet gives way. */
async function note(env: Env, hub: string, seat: Seat, kind: 'start' | 'progress' | 'stop' | 'mark', text: string, where: {place: string; net: string}, origin: string, when = Date.now(), asked?: Called | null, counted = false, later?: (work: Promise<unknown>) => void, step: Step = '', behind = false, carries = 0): Promise<Outcome | undefined> {
  let report: {ItemId?: string; PositionTicks?: number; IsPaused?: boolean; MediaSourceId?: unknown; AudioStreamIndex?: unknown; SubtitleStreamIndex?: unknown};
  try {report = JSON.parse(text);} catch {return;}
  const aside = step === 'aside', item = canonical(reportedId(report).slice(0, 200)), key = `${hub}/${seat.person}/${item}`, paused = report.IsPaused === true;
  // (Reports set aside are noted as often as any, by that screen's own clock: the title's is the screen it follows.)
  const tally = `${key}/${seat.screen || seat.on}`, last = noted.get(aside ? tally : key) ?? 0;
  // For Trakt, a pause (or carrying on after one) counts as it happens, not at the next once-a-minute note.
  const turned = !aside && kind === 'progress' && seat.scrobble && told.get(key) !== (paused ? 'paused' : 'playing');
  // So does a jump forward or back: Trakt counts on from where it was last told, so a skip leaves it behind until told again.
  const at = Math.max(0, Number(report.PositionTicks ?? 0) / 1e7), before = aside ? undefined : seen.get(key);
  const jumped = kind === 'progress' && !!seat.scrobble && !paused && !!before && Math.abs(at - before.pos - (before.paused ? 0 : (when - before.at) / 1000)) > 60;
  if (aside) {/* (What this copy last heard of the title is the screen it follows.) */} else if (kind === 'stop' || kind === 'mark') seen.delete(key); else {if (seen.size > 5000) seen.clear(); seen.set(key, {pos: at, at: when, paused, screen: seat.screen});}
  // A pause or carrying on is noted as it happens too, so Activity knows since when; the reports between still count as heard from.
  const flipped = kind === 'progress' && !!before && before.paused !== paused;
  // So is a report from another screen than the one this copy last heard (learned:D-PB-1): whatever it did, the title follows it now.
  const switched = !!before && before.screen !== seat.screen;
  const rests = kind === 'progress' && (paused || (!!before && !before.paused && Math.abs(at - before.pos) <= STILL_BY));
  if (!rests) resting.delete(tally);
  else {if (resting.size > 5000) resting.clear(); const held = resting.get(tally); resting.set(tally, {n: (held?.n ?? 0) + 1, at: held?.at ?? when});}
  // A report naming no title is passed on (the person's server may know it by more than its id) and said here, by the fields it had,
  // never their values: a play lost so is found in the logs, not guessed at (learned:L-RP-05).
  if (!item) {if (kind !== 'progress' || !noted.has(`none/${hub}/${seat.person}`)) console.log(JSON.stringify({unnoted: 'no item', kind, app: seat.app, fields: Object.keys(report ?? {}).slice(0, 16)})); noted.set(`none/${hub}/${seat.person}`, when); return;}
  if (kind !== 'mark' && !counted) {if (sents.size > 5000) sents.clear(); sents.set(tally, (sents.get(tally) ?? 0) + 1);}
  if (kind === 'progress' && !turned && !jumped && !flipped && !switched && step !== 'acted' && !behind && when - last < (paused ? PAUSED_EVERY : EVERY)) {if (paused && !counted) await stillThere(env, hub, seat, item, when); return;}
  if (noted.size > 5000) noted.clear(); noted.set(aside ? tally : key, when);
  const stamp = Math.floor(when / 1000);
  let started = kind === 'mark';
  // The title as last noted, and this device's latest sitting with it, in one trip.
  // With them, the version record of the title (versionNamed, below), and the exchange that may turn the version the report names into
  // the server's Id, beside the read: what the version is costs no trip of its own between the read and the writes.
  const [[found, sat, record], server] = await Promise.all([env.DB.batch([env.DB.prepare('SELECT title, art, duration, position, playing, paused, since, updated, parts, pauses, idle, over FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, seat.person, item),
    // (A report counted for them by a watch session carries on their latest sitting with the title on any device: their own of it,
    // stopped a moment before, goes on as one, not two: shared, ownNow.)
    // (This device by its sign-in: two of one person's with the same name are two sittings. One with no screen, as a seat with none writes
    // (seatFor: a put-back, a watch session's lead) and rows from before screens were, is carried on.)
    env.DB.prepare(`SELECT started, position, playing, paused, since, updated, parts, pauses, idle, reached, device, cut, still, version_id FROM sittings WHERE hub = ?1 AND person = ?2 AND item = ?3 AND (?5 OR (device = ?4 AND screen IN (?6, ''))) AND undone = 0 ORDER BY started DESC LIMIT 1`).bind(hub, seat.person, item, seat.on, counted ? 1 : 0, seat.screen),recordAt(env, seat, item)]), kind === 'mark' ? Promise.resolve('') : serverOf(env, seat, item, report.MediaSourceId)]);
  const known = (found.results[0] ?? null) as Noted | null, latest = (sat.results[0] ?? null) as (Noted & {started: number; reached: number; device: string; cut: number; still: number; version_id: string | null}) | null;
  // A file that runs longer than its listing (util.ts, pastListed): a report past the listed length by more than the margin says
  // so, and from then on the furthest second any report reached is kept (plays.over) and moved on as later ones go further. The
  // listed length itself stays as stored. `had`: how far it was known to run before this report. A tick is not a position.
  const had = known?.over ?? 0, far = (length: number, at: number) => kind === 'mark' ? had : had || pastListed(length, at) ? Math.max(had, at) : 0;
  // The sitting this report carries on (see sitting, below), and how far the title had been reached before that sitting began:
  // for a new one, as far as it is known to run now. One cut (`after`: a watch session it was counted in had someone leave, or ended;
  // learned:D-WT-1, an entry names exactly who was there for that stretch) is never carried on: the play going on is a new sitting
  // from where that one ended, as reached as that one was.
  // A paused one is carried on by this device's paused reports, and ended by its stop, while it still counts as on (PAUSED_HEARD,
  // learned:D-ON-1), however long the app was quiet before saying it stopped (a phone that put the app to sleep paused). A start or
  // carrying on after half an hour is another sitting, as ever.
  const near = !!latest && stamp - latest.updated <= (latest.paused && (kind === 'stop' || (kind === 'progress' && paused)) ? Math.max(PAUSED_HEARD, APART) : APART);
  const goes = near && !latest!.cut ? latest : null, after = near && latest!.cut ? latest : null, reached = goes ? goes.reached : after ? after.reached : had;
  // The title's listed length as noted (plays.duration), 0 while its listing had none: a new show's later episodes can have no
  // runtime yet when first played (learned:L-MK-02), and with none a sitting is never drawn, nor finished. While it is 0, the listing
  // is read once more by the report that opens a sitting (not a stop, which opens none), and the length kept once it has one. There,
  // and not at the stop: every report after it in that sitting is drawn and finished by it, the credits' ones too, and a stop may
  // never come (an app that goes quiet). Once a sitting at most, and only while 0: a known length is never replaced. A row that will
  // be looked up anyway (`looked` false: first noted, or noted with no picture, below) is not read twice.
  const looked = known && (known.art || kind !== 'start');
  let titled = known?.title ?? '';
  let length = known?.duration ?? 0;
  if (looked && !length && !goes && kind !== 'stop' && !aside) length = Math.round(Number((asked ?? await calledBy(seat, item))?.about.RunTimeTicks ?? 0) / 1e7);
  // The version it plays, as the version record knows it (versionNamed: the one the report names, turned to its own id here, or the
  // title's only one when it names none), read with the title above by every noted report but a tick (nothing asked of their server):
  // the versions are kept as the app is given them, just before it starts, so its first report can come before they are.
  const version = kind === 'mark' ? null : namedIn((record.results[0] as {items?: string} | undefined)?.items, item, server, 'one'), played = version?.known ? {id: version.id, ...version.known} : null;
  // Still none listed: the length of that version, as their server gave it to the app (offered, `r`), the length AIOMetadata itself
  // judges a watch by (learned:L-MK-02).
  const filed = () => played?.r ?? 0;
  if (looked && !length && !aside) length = filed();
  // A tick leaves a title at its end: the listed one, or the furthest point reached for a file that runs longer than listed.
  const position = kind === 'mark' ? known?.over || length : Math.max(0, Math.round(Number(report.PositionTicks ?? 0) / 1e7)), playing = kind === 'stop' || kind === 'mark' ? 0 : 1;
  // Played to FINISHED_AT or more (80%, as Activity says finished, and as Trakt and MDBList count a watch: learned:D-MK-1), a title can
  // bring new For you picks: by its show for an episode (its art).
  // A tick without playing is not a watch here. One that runs longer than listed (`over`) is never finished by its share of the
  // listed length, or a file twice as long would be finished halfway: only from 95% of where earlier sittings got to, and so
  // not at all in the first sitting to pass the listed length, which cannot know where the end is.
  // The hub only learns a file is longer once someone plays past the listed end: until then, a stop between 80% and 100% of the
  // listed length still counts as finished.
  const done = (length: number, at: number, art: string, over: number) => kind !== 'start' && kind !== 'mark' && (over ? reached > 0 && at >= reached * NEAR_END : length > 0 && at >= length * FINISHED_AT) ? art || item : '';
  let ended = '', whole = 0;
  // Since when it has been as it is now: kept while a paused (or playing) title stays so, started again on any change.
  const pausedNow = kind === 'progress' && paused ? 1 : 0, since = known && kind === 'progress' && known.paused === pausedNow && known.since ? known.since : stamp;
  const {parts, pauses, idle} = watched(known && {...known, duration: length, over: far(length, position)}, kind, position, pausedNow, stamp, before && kind !== 'start' ? before : undefined);
  // Activity shows each sitting as its own play: watched last night, again today and again tonight is three. A report carries on
  // this device's latest sitting with the title while that was heard from in the last half hour, whatever came between: jumps
  // around, a stop and a start again a minute later, a start sent twice. A paused player that keeps reporting is heard every ten
  // minutes, so it stays one sitting; so is one on a sleeping Mac, which reports only as that wakes, while it is still paused and no
  // more than PAUSED_HEARD apart. One that goes quiet while paused and carries on hours later starts another. Another device
  // has its own. (Apps make a new PlaySessionId each time the player opens, so it says nothing about a sitting.)
  // The version the app plays (`played`, above), as the sitting keeps it for Activity: its own id (`version_id`), the version in brief
  // (`version`: versionOf), the subtitle it starts with as chosen for them, said (`subtitles`: subtitlePick), and where it comes from in
  // one word (`source`: sourceWord), each as the version record has it, none where it has none; all kept as they were when the version
  // played is not known. Not for a tick.
  const [playedId, playedAs, playedSubs, playedFrom] = played ? [played.id, played.d ?? null, played.u ?? null, played.w ?? null] : [null, null, null, null];
  // Every version the sitting started, in order (`tried`, migrations/0128; learned:D-VR-3): a report naming another version than the
  // sitting's starts it, as an entry after the one before (`id`, `d`, `w` as above; `t` the seconds into the sitting, `p` the position it
  // started at), and the one left gets `e`, the position last heard on it (the row's, before this report). A switch: counted against
  // the one left, by its source (found.ts), and said on Activity. A stop never starts one where one is known: it ends the sitting, and
  // one naming another version is the late stop of the version left (an app stops one and starts the next), so the sitting keeps its
  // version as it is (one naming the sitting's own still fills it in, as any report does). The first, as the version becomes known,
  // alone; one from before `tried` was kept is taken from the row's own columns.
  // A report naming the sitting's own version says it in brief as the record has it now (`d`), as the sitting's `version` is: a first
  // report can come before the record is written (offered), and a size the server gives later was otherwise lost once it was left.
  const tried = (since: number, at: number) => playedId ? JSON.stringify({id: playedId, ...(playedAs ? {d: playedAs} : {}), ...(playedFrom ? {w: playedFrom} : {}), t: Math.max(0, stamp - since), p: Math.round(at)}) : null;
  // Where the sitting was heard from, each time that changed, in order (`wheres`, migrations/0131; learned:D-AC-8): a report from
  // another place or network than the sitting's adds an entry (`l` the place, `n` the network, `t` the seconds into the sitting, `p`
  // the position then); the first is where it began. The same place and network heard again adds nothing, and neither does a report
  // placed nowhere, which leaves the sitting's own as they were. WHERES at most: past that the last is replaced, so the list always
  // ends where it was last heard. One from before `wheres` was kept starts from the row's own place and network.
  const placed = !!(where.place || where.net), whereAt = (since: number, at: number) => placed ? JSON.stringify({...(where.place ? {l: where.place} : {}), ...(where.net ? {n: where.net} : {}), t: Math.max(0, stamp - since), p: Math.round(at)}) : null;
  // (After a cut, a second later at least, as its start is its key.)
  const begins = after ? Math.max(stamp, after.started + 1) : stamp;
  // A play begun (a start report, or the report that opens a sitting), for what the person got of the open of this title within the last
  // 10 minutes (servers.ts, OPENS: playOpened): once an open, in the batch that writes the sitting. Not a play counted for someone else
  // in a watch session, nor a tick.
  const opening = !aside && !counted && (kind === 'start' || (kind === 'progress' && !goes && !after)) ? playOpened(env, hub, seat.person, item, when) : [];
  // When the sitting was last heard playing (`played`, learned:D-ON-1): now, for a start or a report playing; for a pause or a stop,
  // now too when it was playing until then (heard so in the last three minutes, as Activity counts it on), else when it last was.
  const playingNow = (kind === 'start' || kind === 'progress') && !paused ? 1 : 0;
  const sitting = (length: number, at: number, over: number) => {
    if (goes) {
      const got = watched({...goes, duration: length, art: '', over}, kind, at, pausedNow, stamp, before && kind !== 'start' ? before : undefined, true), from = kind === 'progress' && goes.paused === pausedNow && goes.since ? goes.since : stamp;
      // How many of its reports this pause has taken (SQLite reads the row as it was: a pause that has just begun starts from none).
      // Or, saying it plays, at the spot it was last noted at (`same`): since when it has been there (`still`, migrations/0111: from the
      // note that first found it there), and its reports there from this second note on, which a move puts back to none (`carry`).
      const same = kind === 'progress' && !pausedNow && !goes.paused && !!goes.playing && Math.abs(at - goes.position) <= STILL_BY, still = same ? goes.still || stamp : stamp;
      const count = resting.get(tally), carry = pausedNow ? !!goes.paused : same;
      const reports = pausedNow ? goes.paused && count && count.at / 1000 >= goes.since ? count.n : 1 : same ? count?.n ?? 1 : 0; resting.delete(tally);
      const sent = sents.get(tally) ?? 0; sents.delete(tally);
      // Started (rows.ts, STARTED): this sitting came to two minutes played with this report (for their see-now list, below).
      started ||= (playedOf(goes) ?? 0) < STARTED && (playedOf({parts: got.parts, started: goes.started, updated: stamp}) ?? 0) >= STARTED;
      return [env.DB.prepare(`UPDATE sittings SET position = ?1, playing = ?2, sent = sent + ?25, reports = CASE WHEN ?20 THEN reports ELSE 0 END + ?15, pace = CASE WHEN ?20 THEN pace * max(0.0, 1 - (?5 - updated) / ${PACE}.0) ELSE 0 END + ?15, still = ?21,
        played = CASE WHEN ?19 THEN ?5 WHEN playing AND NOT paused THEN CASE WHEN ?5 - updated <= ${PLAYING_HEARD} THEN ?5 ELSE updated END ELSE played END,
        paused = ?3, since = ?4, updated = ?5, parts = ?8, pauses = ?9, idle = ?10,
        place = CASE WHEN ?26 IS NULL THEN place ELSE ?6 END, net = CASE WHEN ?26 IS NULL THEN net ELSE ?7 END,
        wheres = CASE WHEN ?26 IS NULL OR (?6 IS coalesce(place, '') AND ?7 IS coalesce(net, '')) THEN wheres
          WHEN json_array_length(coalesce(wheres, '[]')) >= ${WHERES} THEN json_set(wheres, '$[#-1]', json(?26))
          ELSE json_insert(coalesce(wheres, CASE WHEN coalesce(place, '') = '' AND coalesce(net, '') = '' THEN json_array() ELSE json_array(json_object('l', place, 'n', net, 't', 0)) END), '$[#]', json(?26)) END,
        tried = CASE WHEN ?16 IS NULL THEN tried
          WHEN ?16 IS version_id THEN CASE WHEN ?17 IS NOT NULL AND json_extract(tried, '$[#-1].id') IS ?16 AND json_extract(tried, '$[#-1].d') IS NOT ?17 THEN json_set(tried, '$[#-1].d', ?17) ELSE tried END
          WHEN version_id IS NULL THEN json_array(json(?24))
          ELSE json_insert(json_set(coalesce(tried, json_array(json_object('id', version_id, 'd', version, 'w', source, 't', 0))), '$[#-1].e', position), '$[#]', json(?24)) END,
        version_id = coalesce(?16, version_id), version = CASE WHEN ?16 IS NULL THEN version ELSE ?17 END, subtitles = CASE WHEN ?16 IS NULL THEN subtitles ELSE ?22 END, source = CASE WHEN ?16 IS NULL THEN source ELSE ?23 END,
        screen = CASE WHEN screen = '' THEN ?18 ELSE screen END WHERE hub = ?11 AND person = ?12 AND item = ?13 AND started = ?14`).bind(at, playing, pausedNow, from, stamp, where.place, where.net, kind === 'mark' ? `${got.parts.replace(/ ?marked/g, '')} marked`.trim() : got.parts, got.pauses, got.idle, hub, seat.person, item, goes.started, reports, kind === 'stop' && goes.version_id && goes.version_id !== playedId ? null : playedId, playedAs, seat.screen, playingNow, carry ? 1 : 0, still, playedSubs, playedFrom, tried(goes.started, at), sent, whereAt(goes.started, at))];
    }
    // A stop with no sitting under way opens none: nothing was watched just then. A tick as watched is a line of its own
    // (parts "marked"), so Activity still shows it.
    if (kind === 'stop') return [];
    // A new sitting holds the empty part where it began (see watched). Not if another report opened one since this one looked:
    // two can arrive at once.
    // It keeps how far the title had been reached before it began (`reached`), which is what says whether it got to the end.
    // One carrying on a cut sitting (`after`) begins where that one was last heard, so what played across the cut is this one's, and
    // says which it follows (for Trakt, one play across it: trakt.ts, briefRun).
    const carried = after && kind === 'progress' ? watched({...after, parts: `${after.position}-${after.position}`, duration: length, art: '', over}, kind, at, pausedNow, stamp, before, true).parts : `${at}-${at}`;
    const sent = sents.get(tally) ?? 0; sents.delete(tally);
    return [env.DB.prepare(`INSERT OR IGNORE INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, place, net, parts, reached, version, subtitles, follows, screen, played, still, version_id, source, tried, sent, wheres) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?4, ?4, ?9, ?10, ?11, ?13, ?14, ?15, ?16, ?17, CASE WHEN ?18 THEN ?4 ELSE 0 END, ?4, ?19, ?20, ?21, ?22, ?23 WHERE NOT EXISTS (SELECT 1 FROM sittings WHERE hub = ?1 AND person = ?2 AND item = ?3 AND device = ?5 AND screen IN (?17, '') AND undone = 0 AND started > ?12)`)
      .bind(hub, seat.person, item, begins, seat.on, at, playing, pausedNow, where.place, where.net, kind === 'mark' ? 'marked' : carried, latest?.started ?? -1, reached, playedAs, playedSubs, after?.started ?? carries, seat.screen, playingNow, playedId, playedFrom, playedId ? `[${tried(begins, at)}]` : null, sent, placed ? `[${whereAt(begins, at)}]` : null)];
  };
  // Played or ticked here again, a title marked unwatched before (unmarked, below) is watched again: `unwatched` goes back to 0.
  // A row noted with no picture (their server did not answer then) is looked up once more, on its next start.
  // (`over` only ever grows, whichever of two reports that arrive at once is written last.)
  // (A length is only ever filled in where there was none: `duration` stays whatever two reports at once write.)
  // Set aside (a screen the title no longer follows, only still open): that screen's sitting alone.
  // (Nothing to write, a stop with no sitting of its own under way: no batch, as an empty one is refused.)
  if (aside) {if (!looked) return; const work = sitting(length, position, far(length, position)); if (work.length) await env.DB.batch(work);}
  // (The screen it follows now: this one, `screen`, learned:D-PB-1.)
  // (A play noted with no name, its server not answering then, takes it from the first look-up that does: learned:L-RP-05.)
  else if (looked) {const over = far(length, position), named = known.title ? null : await calledBy(seat, item); await env.DB.batch([...(named ? [env.DB.prepare('UPDATE plays SET title = ?, detail = ?, art = ? WHERE hub = ? AND person = ? AND item = ?').bind(named.title.slice(0, 200), named.detail.slice(0, 120), named.art, hub, seat.person, item)] : []), env.DB.prepare('UPDATE plays SET position = ?, playing = ?, paused = ?, since = ?, device = ?, screen = ?, updated = ?, place = ?, net = ?, parts = ?, pauses = ?, idle = ?, over = max(over, ?), duration = CASE WHEN duration > 0 THEN duration ELSE ? END, unwatched = 0 WHERE hub = ? AND person = ? AND item = ?').bind(position, playing, pausedNow, since, seat.on, seat.screen, stamp, where.place, where.net, parts, pauses, idle, over, length, hub, seat.person, item), ...sitting(length, position, over), ...opening]); ended = done(length, position, known.art, over); whole = over || length;}
  else {
    // First report for this title: ask their server what it is called, as this person. Not told (it did not answer, or knows no such
    // title): the play is noted all the same, under the name its file was noted with if it was, else none until a later report's
    // look-up says it (below), and said in the logs; never lost for a name (learned:L-RP-05).
    const called = asked ?? await calledBy(seat, item) ?? await namedBefore(env, hub, seat.person, item);
    if (!called) console.log(JSON.stringify({unnamed: kind, app: seat.app}));
    const {about, title, detail, art} = called ?? {about: {} as About, title: '', detail: '', art: ''}; titled = title;
    // (A row noted with no picture is not new: its listed length stays, and so does how far it is known to run. One with
    // none yet takes the listing's, or the version's, as above.)
    length ||= Math.round(Number(about.RunTimeTicks ?? 0) / 1e7) || filed(); const at = kind === 'mark' ? length : position, over = far(length, at);
    await env.DB.batch([env.DB.prepare('INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, place, net, paused, since, parts, pauses, idle, over, screen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (hub, person, item) DO UPDATE SET position = excluded.position, playing = excluded.playing, paused = excluded.paused, since = excluded.since, device = excluded.device, screen = excluded.screen, updated = excluded.updated, art = excluded.art, place = excluded.place, net = excluded.net, parts = excluded.parts, pauses = excluded.pauses, idle = excluded.idle, over = max(plays.over, excluded.over), duration = CASE WHEN plays.duration > 0 THEN plays.duration ELSE excluded.duration END, unwatched = 0')
      .bind(hub, seat.person, item, title.slice(0, 200), detail.slice(0, 120), at, length, seat.on, playing, stamp, art, where.place, where.net, pausedNow, stamp, parts, pauses, idle, over, seat.screen), ...sitting(length, at, over), ...opening]);
    ended = done(length, at, art, over); whole = over || length;
  }
  // A tick that comes while a sitting is under way (heard in the last minute) is the app's own, as it moves on to the next.
  if (seat.scrobble && !aside) await scrobble(env, hub, seat, kind, item, position, paused, jumped, !!latest && stamp - latest.updated <= DURING);
  // Started, from their see-now list: it leaves the list, with Trakt sync on (seenow.ts). Once a sitting, so nothing is read before.
  if (started && seat.scrobble && !aside) await logged('see now', begun(env, hub, seat.person, item));
  // Once per title here in each running copy: the credits report every minute past FINISHED_AT.
  if (ended && !ends.has(`${hub}/${seat.person}/${ended}`)) {if (ends.size > 5000) ends.clear(); ends.add(`${hub}/${seat.person}/${ended}`); await spread(env, 'finished', {hub, person: seat.person, title: ended, traktHears: !!seat.trakt && !!seat.scrobble, when, later});}
  // (Their first play saves no setup: their own rows are in it already, waiting, and come onto their apps once they have something:
  // rows.ts, EMPTY; learned:D-RW-4.)
  // A stop counted as finished that keeps its place (learned:D-MK-2): where it picks up again, for their own server (keepSpot). Not
  // for a sitting the app ticked as watched before it stopped: the app moved on from it (spotNow).
  const spot = kind === 'stop' && ended && !(goes?.parts ?? '').split(' ').includes('marked') ? await spotAfter(env, item, position, whole) : 0;
  const outcome: Outcome = {started: goes ? goes.started : begins, fresh: !goes && kind !== 'stop', ended, joined: !!goes && goes.device !== seat.on, ...(spot ? {spot: {item, at: spot}} : {}),
    ...(kind === 'progress' && !paused && !aside && whole > 0 ? {left: whole - position} : {})};
  // A play starting (the report that opens a sitting) that may use up the rest of their daily limit: likely their last today (lastPlayed).
  if (!goes && !after && !aside && !counted && (kind === 'start' || kind === 'progress') && seat.limit > 0) await logged('last play', lastPlayed(env, hub, seat, item, titled, length, position, begins, when));
  // Watching together: this play counted for the others in their session too, when it is the one that counts (shared). Not for a play
  // that is itself counted for someone (`counted`). Set aside, only a stop of the screen that has it, which lets it go.
  if (!counted && (!aside || kind === 'stop')) await shared(env, hub, seat, kind, item, text, where, origin, when, paused, outcome);
  return outcome;
}
/* A play starting that may use up the rest of a person's daily limit (members.ts, lastPlay; owner, 30 Dec: learned:D-CO-7): told to them
   as it starts, on their devices with that kind on, once a play (its key holds the title and when the sitting began). What is left is the
   gate's own count (used: read at most every 20 seconds by this copy, and already read for this request's gate); what it needs, LEAD_RATE
   reports a minute for the rest of the title, to the reset at most (no app's own rate is known before it has played a while). A title of
   no known length says nothing. */
async function lastPlayed(env: Env, hub: string, seat: Seat, item: string, title: string, length: number, position: number, started: number, when: number) {
  if (!(length > 0)) return;
  const got = await used(env, hub, seat.person), left = seat.limit + got.extra - got.count, need = LEAD_RATE * Math.min(Math.max(0, length - position), untilReset(Math.floor(when / 1000))) / 60;
  if (!lastPlay(need, left)) return;
  await pushTo(env, hub, seat.person, {...lastPlayNote(title), ttl: 3600, urgency: 'high'}, undefined, 'last', {key: `last ${item} ${started}`});
}
/* The last screen you used wins (learned:D-PB-1, owner 14 Dec). Where someone is in a title is the last thing they did with it, so the
   title (its row here, Trakt, their own server) follows the screen that last acted on it (plays.screen: a start, a play moving, a pause
   or carrying on, a seek, a tick). A player only still open elsewhere says nothing new: a report from another screen of theirs is, before
   it goes anywhere,
   - 'aside' when it is a heartbeat: paused, within a second of where that screen last said, and paused when it said it (its own
     latest sitting); or its stop, once it has a sitting of the title. The hub answers it itself, 204, as it does a clip's (clipOwn), and it keeps that screen's own sitting
     alone (note): Activity, its 45 minutes, its paused reports counted (A player left paused, the day's requests). The title's row,
     Trakt and their server never hear it, so a phone playing on is never sent back to where a Mac sits paused (their server keeps one
     resume point a title, the newest report's: AIOMetadata 4.2.3, read 13 Dec), and a finish there is never undone by it;
   - 'acted' when that screen did something (a pause or carrying on, a seek, paused or playing): the title follows it again, noted at once;
   - '' from the screen the title follows (with one device, always), or for a title with nothing noted yet: as ever.
   A report playing is an action wherever it comes from, and never read for here (note: `switched`); a start likewise. A peek on another
   screen keeps the brief rule (trakt.ts, brief): the title follows it, its earlier spot put back. Read from the database (the title's row
   and that screen's latest sitting), never one running copy's memory, as two screens can reach two copies: one read, for a paused report
   or a stop only. With one device nothing changes.
   The same read says whether this device's sitting, paused, is `behind`: another of its person's was heard playing BEHIND_AFTER past
   its last note and before this report (learned:D-ON-1; src/data.ts, movedOn), so this report is noted at once and it stays on: a write a minute at most,
   while something else plays. (By the recent sittings' index: only what was heard since it was, a few rows.) */
async function stepOf(env: Env, hub: string, seat: Seat, kind: 'progress' | 'stop', text: string, when = Date.now()): Promise<{step: Step; behind: boolean}> {
  const none = {step: '' as Step, behind: false};
  let report: {PositionTicks?: unknown; IsPaused?: unknown};
  try {report = JSON.parse(text);} catch {return none;}
  if (!report || typeof report !== 'object' || (kind === 'progress' && report.IsPaused !== true)) return none;
  const item = canonical(reportedId(report).slice(0, 200));
  if (!item) return none;
  const row = await env.DB.prepare(`SELECT p.screen, p.device, (SELECT json_array(s.position, s.paused, CASE WHEN s.paused THEN EXISTS (SELECT 1 FROM sittings o WHERE o.hub = s.hub AND o.updated > s.updated + ${BEHIND_AFTER}
      AND o.person = s.person AND o.played > s.updated + ${BEHIND_AFTER} AND o.played <= ?6 AND o.undone = 0) ELSE 0 END) FROM sittings s WHERE s.hub = p.hub AND s.person = p.person AND s.item = p.item AND s.device = ?4 AND s.screen IN (?5, '') AND s.undone = 0 ORDER BY s.started DESC LIMIT 1) AS own
    FROM plays p WHERE p.hub = ?1 AND p.person = ?2 AND p.item = ?3`).bind(hub, seat.person, item, seat.on, seat.screen, Math.floor(when / 1000)).first<{screen: string; device: string; own: string | null}>().catch(() => null);
  const [position, paused, later] = row?.own ? JSON.parse(row.own) as [number, number, number] : [Number.NaN, 0, 0], behind = kind === 'progress' && !!later;
  // (A row with no screen, as a seat with none writes (seatFor), follows the device by its name.)
  if (!row || (row.screen ? row.screen === seat.screen : row.device === seat.on)) return {step: '', behind};
  // (A stop from a device that never had the title open, with no sitting of its own, ends nothing of its own: as ever.)
  if (kind === 'stop') return {step: row.own ? 'aside' : '', behind};
  return {step: paused && Math.abs(Math.max(0, Number(report.PositionTicks ?? 0) / 1e7) - position) <= 1 ? 'aside' : 'acted', behind};
}
/* Which parts of a title were played, as merged "from-to" seconds. Nothing reports a seek or the playback speed, so a position
   that moved on by about the time that passed (up to twice it, plus 20 s, for faster playback and late reports) was played, and
   anything else was a jump forward or back: the next part starts where it landed. The report just before this one, where this
   running copy saw it, is a step in between, so a jump loses at most the seconds between two reports, not a minute.
   On the title's own row (plays), a rewatch starts over: a start near the beginning of a title last left at FINISHED_AT or more, or of one
   not heard from in a week. A sitting (`own`) never does: watching again is a sitting of its own. A start sent again mid-play, as
   some apps do, keeps what is there.
   Parts are kept as far as the reports went, past the listed length too. Activity cuts them off at the listed length for a title
   not known to run longer than listed (api.ts, shown), so a file a few seconds longer than its listing never overruns its bar.
   They used to be cut off here instead, as they were noted: the first sitting to play past the listed length then lost what it
   played between the listed end and the point where the hub learns the file is longer (util.ts, pastListed), and Activity showed
   that hole as a few minutes skipped. Kept whole, that sitting is drawn by the real length as soon as it is known.
   A title known to run longer than listed (`over`, see note) is rewatched when started near the beginning after it was left
   within 5% of the furthest point reached. */
interface Noted {title?: string; art: string; duration: number; position: number; playing: number; paused: number; since: number; updated: number; parts: string; pauses: number; idle: number; over?: number}
const MOST_PARTS = 24, WEEK = 7 * 86400;
function watched(row: Noted | null, kind: string, position: number, pausedNow: number, at: number, before?: {pos: number; at: number; paused: boolean}, own = false) {
  // A title just started holds an empty part where it began ("2290-2290"), so the site knows parts are kept for it before the
  // first one is played; anything played replaces it.
  const begun = `${Math.round(position)}-${Math.round(position)}`;
  if (!row) return {parts: begun, pauses: pausedNow, idle: 0};
  const whole = row.over || row.duration;
  if (!own && kind === 'start' && ((whole > 0 && row.position >= whole * (row.over ? NEAR_END : FINISHED_AT) && position < whole * 0.1) || at - row.updated > WEEK)) return {parts: begun, pauses: 0, idle: 0};
  // A title noted before parts were kept gets its start mark the next time it is started.
  if (kind === 'start' && !row.parts) return {parts: begun, pauses: row.pauses, idle: row.idle};
  let parts = row.parts.split(' ').map(part => part.split('-').map(Number)).filter(([a, b]) => b > a) as [number, number][];
  // A pause ends when the player carries on, stops or goes quiet (no word for fifteen minutes after it was last heard).
  // Only a pause of a minute or more counts: some apps report one for a moment around every jump (Streamyfin does).
  const ended = row.paused && !pausedNow && row.since ? Math.max(0, Math.min(at, row.updated + 900) - row.since) : 0, long = ended >= 60;
  const pauses = row.pauses + (long ? 1 : 0), idle = row.idle + (long ? ended : 0);
  if ((kind === 'progress' || kind === 'stop') && row.playing) {
    const steps = [{pos: row.position, at: row.updated, paused: !!row.paused}];
    if (before && before.at / 1000 > row.updated && before.at / 1000 < at) steps.push({pos: Math.round(before.pos), at: before.at / 1000, paused: before.paused});
    steps.push({pos: position, at, paused: !!pausedNow});
    for (let i = 1; i < steps.length; i++) {
      const from = steps[i - 1], to = steps[i], moved = to.pos - from.pos, took = to.at - from.at;
      if (moved > 0 && took < 900 && moved <= took * 2 + 20 && !(from.paused && to.paused)) parts = merge([...parts, [from.pos, to.pos]]);
    }
  }
  const text = parts.map(([a, b]) => `${a}-${b}`).join(' ');
  // Nothing played yet keeps what was there (the empty part a start left).
  return {parts: text && text.length <= 400 ? text : row.parts, pauses, idle};
}
/* Parts in the order they were first played: one that grows into another, or meets it, keeps the earlier one's place. Past
   MOST_PARTS, the two closest along the title are joined (the gap between them counts as played). */
function merge(parts: [number, number][]) {
  const out: [number, number][] = [], meets = (x: [number, number], y: [number, number]) => x[0] <= y[1] + 1 && y[0] <= x[1] + 1;
  for (const part of parts.filter(([a, b]) => b > a)) {
    let at = out.findIndex(held => meets(held, part));
    if (at < 0) {out.push([...part]); continue;}
    out[at] = [Math.min(out[at][0], part[0]), Math.max(out[at][1], part[1])];
    for (let other = out.findIndex((held, k) => k !== at && meets(held, out[at])); other >= 0; other = out.findIndex((held, k) => k !== at && meets(held, out[at]))) {
      const keep = Math.min(at, other), drop = Math.max(at, other);
      out[keep] = [Math.min(out[at][0], out[other][0]), Math.max(out[at][1], out[other][1])]; out.splice(drop, 1); at = keep;
    }
  }
  while (out.length > MOST_PARTS) {
    const along = out.map((part, k) => ({part, k})).sort((x, y) => x.part[0] - y.part[0]);
    let near = 1; for (let i = 2; i < along.length; i++) if (along[i].part[0] - along[i - 1].part[1] < along[near].part[0] - along[near - 1].part[1]) near = i;
    const [x, y] = [along[near - 1], along[near]], keep = Math.min(x.k, y.k), drop = Math.max(x.k, y.k);
    out[keep] = [x.part[0], y.part[1]]; out.splice(drop, 1);
  }
  return out;
}
const asPerson = (seat: Seat) => `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${seat.jf}", Version="1", Token="${seat.up}"`;
/* AIOStreams' own everyone document of an app's settings (appdefaults.ts), for someone on its server: read as them, within
   EVERYONE_WAIT; null with none (their own setup keeps no such document), or when it does not answer in time, so the hub's own answer
   alone. */
const EVERYONE_WAIT = 2500;
async function keptEveryone(seat: Seat, prefsId: string, client: string): Promise<unknown> {
  if (!seat.everyone) return null;
  const asked = new URLSearchParams({...(client ? {client} : {}), userId: seat.everyone});
  const got = await fetch(`${seat.base}/DisplayPreferences/${encodeURIComponent(prefsId)}?${asked}`, {headers: {accept: 'application/json', authorization: asPerson(seat)}, signal: AbortSignal.timeout(EVERYONE_WAIT)}).catch(() => null);
  return got?.ok ? await got.json().catch(() => null) : (await got?.body?.cancel(), null);
}
/* What is watched here, to Trakt, for a person whose Trakt is connected and whose sync is on (see trakt.ts, sync.ts). With sync
   off none of this runs: the seat says so (kept twenty seconds), the one read below asks the database again (`synced`), so a
   seat remembered from before sync went off sends, holds and notes nothing, and deliver asks a third time.
   Starting, pausing, carrying on, stopping and ticking as watched are
   passed on as they happen, in the background; the app's own request never waits. Progress in between is not sent. A call
   Trakt does not take waits in the outbox; what Trakt was told here counts it as told, so what follows carries on from it.
   A start goes as the title starts, so Trakt shows it as being watched at once, and pauses and carrying on go as they happen.
   What a sitting with too little played to count (brief, in trakt.ts: opened, run to the end and left on seeing it was watched
   already) must never do is count as a watch. So when one ENDS while still brief (a stop, or the app's own tick as it moves
   on), no stop and no tick is sent: Trakt counts a stop from 80% as watched. It ends with a pause instead (briefEnd, in
   trakt.ts), which takes "watching now" away, adds nothing to history, and puts back the spot the title had here before the
   sitting, where there was one (the start wiped Trakt's). A title Trakt had counted as watched before such a sitting is
   remembered as watched again after it (`scrobbled_was`), so a tick straight after is still no second play.
   (Rows from when a brief sitting's start was held back, `scrobbled` 'held' and 'held-watched', are read as nothing told and as
   watched.) */
const told = new Map<string, string>();
async function scrobble(env: Env, hub: string, seat: Seat, kind: 'start' | 'progress' | 'stop' | 'mark', item: string, position: number, paused: boolean, jumped = false, during = false) {
  const key = `${hub}/${seat.person}/${item}`, want = kind === 'start' ? 'playing' : kind === 'progress' ? (paused ? 'paused' : 'playing') : 'stopped';
  if (told.size > 5000) told.clear(); told.set(key, want);
  const row = await env.DB.prepare('SELECT duration, over, ids, scrobbled, scrobbled_at, scrobbled_was, (SELECT matching FROM sync WHERE hub = ?1 AND person = ?2) AS synced FROM plays WHERE hub = ?1 AND person = ?2 AND item = ?3').bind(hub, seat.person, item).first<{duration: number; over: number; ids: string | null; scrobbled: string | null; scrobbled_at: number | null; scrobbled_was: number | null; synced: number | null}>();
  if (!row?.synced) return;
  // What Trakt was last told of this title.
  const state = row.scrobbled === 'held-watched' ? 'watched' : row.scrobbled === 'held' ? null : row.scrobbled;
  // A pause or carrying on only counts inside a play Trakt was told about; a report that arrives after stop starts nothing.
  // A skip while playing is told as a fresh start from the new place.
  const skipped = jumped && want === 'playing' && state === 'playing';
  // `live`: Trakt was told of a play of it that is still going.
  const live = state === 'playing' || state === 'paused';
  if (kind === 'progress' && !skipped && (state === want || !live)) return;
  // The same watch carried on from where a finish kept its place (carriedFrom): Trakt counted it at that stop, so it hears nothing of it (continues).
  if (state === 'watched' && (kind !== 'mark' || during) && await continues(env, hub, seat, item)) return;
  // A stop, or the app's own tick during the sitting (one from the episode list a while later is no sitting), ending this
  // device's sitting with too little played to count: not a watch. Trakt was told it started, so it is told it paused, and where
  // (briefEnd); told of nothing still going, it hears nothing. Either way the title is as Trakt knew it before the sitting.
  let sat: {parts: string | null; started: number; updated: number; reached: number} | null = null;
  if (kind === 'stop' || (kind === 'mark' && during)) {
    sat = await env.DB.prepare("SELECT parts, started, updated, reached, follows FROM sittings WHERE hub = ? AND person = ? AND item = ? AND device = ? AND screen IN (?, '') AND undone = 0 ORDER BY started DESC LIMIT 1").bind(hub, seat.person, item, seat.on, seat.screen).first<{parts: string | null; started: number; updated: number; reached: number; follows: number}>();
    // (With what it carries on from across a watch session's change of who was there: briefRun.)
    if (sat && await briefRun(env, hub, seat.person, item, sat, row.duration)) {
      const again = live && row.scrobbled_was ? row.scrobbled_was : 0, ids = live && row.duration ? row.ids ?? await idsOf(env, hub, seat, item) : null;
      const got = ids ? await deliver(env, hub, seat.person, item, {kind: 'pause', path: '/scrobble/pause', body: {...JSON.parse(ids) as Target, progress: await briefEnd(env, hub, seat.person, item, sat.started, position, row.duration)}}) : 'sent';
      if (got === 'off') return;
      if (live || state !== 'watched') await env.DB.prepare('UPDATE plays SET scrobbled = ?, scrobbled_at = ?, scrobbled_was = NULL WHERE hub = ? AND person = ? AND item = ?').bind(again ? 'watched' : 'stopped', again || now(), hub, seat.person, item).run();
      if (got === 'kept') await soon(env, hub, seat.person);
      return;
    }
  }
  const ids = row.ids ?? await idsOf(env, hub, seat, item);
  if (!ids) return;
  const target = JSON.parse(ids) as Target, progress = row.duration ? progressOf(position, row.duration) : 0;
  // Many apps tick a title as watched right after a stop that Trakt already counted (or has waiting): that would be a second play.
  if (kind === 'mark' && state === 'watched' && now() - (row.scrobbled_at ?? 0) < 12 * 3600) return;
  // Without a length there is no telling how far in; and under 1% there is nothing for Trakt to keep.
  if (kind !== 'mark' && !row.duration) return;
  // Trakt's episode is the listed one, so how far in is always against the listed length, 100 at most. For a title that runs
  // longer than listed (`over`) a start goes as it is; its pause is held under 80% (as carry.ts does for a paused point), where Trakt
  // would take it for a watch: paused partway through a longer file is not one. Its stop is a watch only when the sitting finished it
  // as the site says (finished.ts, endedOver: within 5% of where earlier sittings got to), the same rule as a play gone quiet (trakt.ts,
  // sweep): else it is held under 80% too, so Trakt keeps a spot and counts no watch. One meaning for both (the owner, 9 Dec).
  const held = !!row.over && (want === 'paused' || (kind === 'stop' && !endedOver(sat && {position, reached: sat.reached})));
  const said = held ? Math.min(PAUSED_MOST, progress) : progress;
  const call = kind === 'mark' ? {kind, path: '/sync/history', body: history(target, new Date().toISOString())}
    : kind !== 'stop' || progress >= 1 ? {kind: want === 'playing' ? 'start' as const : want === 'paused' ? 'pause' as const : 'stop' as const, path: `/scrobble/${want === 'playing' ? 'start' : want === 'paused' ? 'pause' : 'stop'}`, body: {...target, progress: said}} : null;
  // (`took`: a finish Trakt took has their Up Next read only once what Trakt was told is noted, below: trakt.ts, Took.)
  const took = taking(), got = call ? await deliver(env, hub, seat.person, item, call, now(), took) : 'sent';
  if (got === 'off') return;
  // A stop at FINISHED_PCT (80%) or more is a watch on Trakt's side, as is a tick: remembered as such, so a tick straight after adds
  // nothing. (The quiet-play sweep records its stop the same way: trakt.ts, sweep.)
  const kept = kind === 'mark' || (kind === 'stop' && said >= FINISHED_PCT) ? 'watched' : want;
  // A start over nothing still going keeps when Trakt last counted the title as watched, if it had (see above); else nothing.
  const fresh = kept === 'playing' && !live;
  await env.DB.prepare(`UPDATE plays SET scrobbled = ?, scrobbled_at = ?${fresh ? ', scrobbled_was = ?' : ''} WHERE hub = ? AND person = ? AND item = ?`).bind(kept, now(), ...(fresh ? [state === 'watched' ? row.scrobbled_at : null] : []), hub, seat.person, item).run();
  if (got === 'kept') await soon(env, hub, seat.person);
  await nextReads(env, took);
}
/* What Trakt knows a title by, asked of the person's own server once and kept with the play ('' when there is nothing usable).
   A film by its own ids; an episode by its show's, with its season and number (AIOMetadata episodes carry no ids of their own). */
const aboutOf = async (seat: Seat, id: string) => (await fetch(`${seat.base}/Users/${seat.upId}/Items?Ids=${encodeURIComponent(id)}&Fields=ProviderIds`, {headers: {accept: 'application/json', authorization: asPerson(seat)}})
  .then(answer => answer.ok ? answer.json() : null).catch(() => null) as {Items?: {Type?: string; Name?: string; SeriesId?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; PremiereDate?: string; ProductionYear?: number; ProviderIds?: Record<string, string>}[]} | null);
const traktIds = (provider: Record<string, string> = {}) => {const tmdb = Number(provider.Tmdb), imdb = /^tt\d+$/.test(provider.Imdb ?? '') ? provider.Imdb : ''; return {...(tmdb > 0 ? {tmdb} : {}), ...(imdb ? {imdb} : {})};};
async function idsOf(env: Env, hub: string, seat: Seat, item: string): Promise<string | null> {
  const ask = (id: string) => aboutOf(seat, id);
  const found = await ask(item);
  if (!found) return null;
  const it = found.Items?.[0], episode = it?.Type === 'Episode', show = episode && it.SeriesId ? await ask(it.SeriesId) : null;
  if (episode && !show) return null;
  const ids = traktIds((episode ? show?.Items?.[0] : it)?.ProviderIds);
  const target: Target | null = !(ids.tmdb || ids.imdb) ? null : it?.Type === 'Movie' ? {movie: {ids}} : episode && it.ParentIndexNumber != null && it.IndexNumber != null ? {show: {ids}, episode: {season: it.ParentIndexNumber, number: it.IndexNumber}} : null;
  const kept = target ? JSON.stringify(target) : '';
  await env.DB.prepare('UPDATE plays SET ids = ? WHERE hub = ? AND person = ? AND item = ?').bind(kept, hub, seat.person, item).run();
  return kept;
}
/* ---------- watching together (together.ts; learned:D-WT-1) ----------
   While someone is in a session, the one play that counts for the group is the first one asked for or playing once it is free (claim and
   free, in together.ts); each report of it that is noted (above: on start, on stop, once a minute between) is noted again as each other
   person in it, as if their own app had sent it (`counted`): their sittings and their title here, their Trakt as theirs goes (scrobble, with their sync on), and the
   same report sent on to their own server, so their resume point and watched marks move (a finish is ticked there, dated when it
   ended). The device it was on is the one it played on. Anything anyone else plays meanwhile is theirs alone, and while it goes it is
   what they watch: the session's play is not counted for them meanwhile (ownNow), whatever the title (of the same title, they
   are counted from their own, once). Someone whose content limit does not let the title
   through is not counted for it, and the starter is told once a session a title (overLimit). Each sitting counted is linked to its
   session and the play it came from (together_plays), so Activity can say who it was with. */
const SESSION_PATHS = {start: '/Sessions/Playing', progress: '/Sessions/Playing/Progress', stop: '/Sessions/Playing/Stopped'} as const;
/* A person as the hub's own sign-in for them (the one kept for their apps), for writing what a session counted: no device of theirs is
   involved. Kept REMEMBER per running copy. Nobody who plays nothing now (util.ts, pausedSql: paused, their group paused, or gone).
   `on`, `app` and `screen`: the device it played on, the lead's (so their title follows that screen: note, stepOf). */
const countedSeats = new Map<string, {seat: Seat; at: number}>();
// `paused`: their sign-in even while they are paused (their own page reading their app settings: prefsAs), not kept for the others.
async function seatFor(env: Env, hub: string, person: string, on: string, app: string, screen = '', paused = false): Promise<Seat | null> {
  const key = `${hub}/${person}`, known = countedSeats.get(key);
  if (known && Date.now() - known.at < REMEMBER) return {...known.seat, on, app, screen};
  const row = await env.DB.prepare(`SELECT p.jf, ${pausedSql('p', 'g')} AS paused, s.value, m.value AS via, EXISTS (SELECT 1 FROM secrets t WHERE t.hub = p.hub AND t.owner = p.id AND t.kind = ?3) AS trakt,
    EXISTS (SELECT 1 FROM sync y WHERE y.hub = p.hub AND y.person = p.id AND y.matching = 1) AS synced FROM people p LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp LEFT JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'upstream'
    LEFT JOIN secrets m ON m.hub = p.hub AND m.owner = p.id AND m.kind = ?4 WHERE p.hub = ?1 AND p.id = ?2`).bind(hub, person, LINK, VIA).first<{jf: string; paused: number; value: string | null; via: string | null; trakt: number; synced: number}>();
  if (!row || (row.paused && !paused)) return null;
  const kind = row.via ? VIA : 'upstream', upstream = await unseal<Upstream>(env, `${hub}/${person}/${kind}`, row.via ?? row.value);
  const answer = upstream?.auth ? JSON.parse(upstream.auth) as Answer : upstream ? await mint(env, hub, person, row.jf, upstream, kind) : null;
  if (!answer) return null;
  const seat: Seat = {setup: '', limit: 0, cap: 0, hub, person, circle: '', subs: [], audio: [], mode: modeOf(null), sound: soundOf(null), jf: row.jf, paused: false, seen: now(), up: answer.AccessToken, upId: answer.User.Id, at: Date.now(), on, screen, app,
    base: upstream?.base ?? env.UP_ORIGIN + MOUNT, kind, trakt: !!row.trakt && !!env.TRAKT_CLIENT_ID, scrobble: !!row.trakt && !!row.synced && !!env.TRAKT_CLIENT_ID};
  if (row.paused) return seat;
  if (countedSeats.size > 500) countedSeats.clear(); countedSeats.set(key, {seat, at: Date.now()}); return seat;
}
/* A person's own AIOStreams app settings (appdefaults.ts, PREFS_ID), read or written as them, for "Use the sleeve’s" on their own page
   (sleeveback.ts; learned:D-TV-8): with their apps' sign-in, to their own setup or AIOStreams' server, as a watched mark is written
   (seatFor). Each within PREFS_WAIT; a read that fails is null, a write that fails false. null for someone with no sign-in to use. */
const PREFS_WAIT = 8000;
export async function prefsAs(env: Env, hub: string, person: string) {
  const seat = await seatFor(env, hub, person, '', '', '', true);
  if (!seat) return null;
  const at = `${seat.base}/DisplayPreferences/${PREFS_ID}?${new URLSearchParams({client: PREFS_ID, userId: seat.upId})}`, head = {accept: 'application/json', authorization: asPerson(seat)};
  return {
    read: async (): Promise<Record<string, unknown> | null> => {
      const got = await fetch(at, {headers: head, signal: AbortSignal.timeout(PREFS_WAIT)}).catch(() => null);
      if (!got?.ok) {await got?.body?.cancel(); return null;}
      const doc = await got.json().catch(() => null) as unknown;
      return doc && typeof doc === 'object' && !Array.isArray(doc) ? doc as Record<string, unknown> : null;
    },
    write: async (doc: Record<string, unknown>) => {
      const got = await fetch(at, {method: 'POST', headers: {...head, 'content-type': 'application/json'}, body: JSON.stringify(doc), signal: AbortSignal.timeout(PREFS_WAIT)}).catch(() => null);
      await got?.body?.cancel(); return !!got?.ok;
    },
  };
}
/* Whether someone's content limit lets a title through, as their rows judge it (limit.ts, fitting: learned:D-LM-1): no limit, yes; a title
   with no rating known yet, no (it is looked up for next time). Kept ten minutes per running copy, by session. */
const fitsKept = new Map<string, {yes: boolean; at: number}>();
export async function fits(env: Env, hub: string, person: string, item: string, session: string) {
  const key = `${session}/${person}/${item}`, known = fitsKept.get(key);
  if (known && Date.now() - known.at < 600_000) return known.yes;
  const limit = await contentLimitOf(env, hub, person) ?? 'all', title = unpacked(item);
  const yes = !CERTS[limit] ? true : !title ? false : (await fitting(env, hub, person, limit, [{id: title.id, type: title.type}])).length > 0;
  if (fitsKept.size > 2000) fitsKept.clear(); fitsKept.set(key, {yes, at: Date.now()}); return yes;
}
/* A sitting of their own (not one counted for them) of this title over this stretch of time. */
const ownOf = (env: Env, hub: string, person: string, item: string, from: number, to: number) => env.DB.prepare(`SELECT 1 FROM sittings s WHERE s.hub = ?1 AND s.person = ?2 AND s.item = ?3 AND s.undone = 0 AND s.updated > ?4 AND s.started < ?5
  AND NOT EXISTS (SELECT 1 FROM together_plays t WHERE t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started AND t.lead != t.person) LIMIT 1`).bind(hub, person, item, from, to).first();
/* Whether someone in a session is on a play of their own as the session's play is reported (owner, 11 Dec, one rule whatever the
   title): a sitting of theirs going, heard in LEAD_QUIET and not stopped, never one a session counted for them. Then they are watching
   that, and the session's play is not counted for them meanwhile; theirs counts for them, as always. Once theirs stops or goes quiet, the
   session's play counts for them again from its next report: of the same title, it carries on their own sitting of it (note, `latest`),
   one sitting, not two, joined to the session from then (`joined`). One read, over the hub's recent sittings. */
const ownNow = (env: Env, hub: string, person: string, at: number) => env.DB.prepare(`SELECT 1 FROM sittings s WHERE s.hub = ?1 AND s.updated > ?3 - ${LEAD_QUIET} AND s.person = ?2 AND s.undone = 0 AND s.playing = 1 AND s.started < ?3 + 1
  AND NOT EXISTS (SELECT 1 FROM together_plays t WHERE t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started AND t.lead != t.person) LIMIT 1`).bind(hub, person, at).first();
const linked = (env: Env, hub: string, person: string, item: string, started: number, session: string, lead: string, leadStarted: number, was: Was = {played: null, at: null}) =>
  env.DB.prepare('INSERT OR IGNORE INTO together_plays (hub, person, item, started, together, lead, lead_started, was_played, was_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(hub, person, item, started, session, lead, leadStarted, was.played, was.at);
/* Their own server's word on a title just before a watch session first writes it for them (`was_played`, `was_at` on the link), so
   their Not me can put it back (notMe): within one session, what an earlier sitting of it found (a split one's: the server was the
   session's by then); else asked of their server once (a failed ask is not known). */
interface Was {played: number | null; at: number | null}
async function wasOf(env: Env, seat: Seat, item: string, session: string): Promise<Was> {
  const kept = await env.DB.prepare('SELECT was_played AS played, was_at AS at FROM together_plays WHERE hub = ? AND person = ? AND item = ? AND together = ? AND lead != person AND was_played IS NOT NULL ORDER BY started LIMIT 1').bind(seat.hub, seat.person, item, session).first<Was>();
  if (kept) return kept;
  // (Its UserData as here.ts reads it back; nothing said of Played is not played, as the server leaves it out then.)
  const data = await fetch(`${seat.base}/Users/${seat.upId}/Items/${encodeURIComponent(item)}/UserData`, {headers: {accept: 'application/json', authorization: asPerson(seat)}})
    .then(answer => answer.status === 200 ? answer.json() : null).catch(() => null) as {Played?: boolean; PlaybackPositionTicks?: number} | null;
  return data && typeof data === 'object' ? {played: data.Played === true ? 1 : 0, at: Math.max(0, Math.round(Number(data.PlaybackPositionTicks ?? 0) / 1e7) || 0)} : {played: null, at: null};
}
/* Their own server told as their app would tell it: the report, a finish ticked as watched with when it ended, and then, for a finish
   that keeps its place (`spot`, learned:D-MK-2), that place (keepSpot). */
const finishedOn = new Set<string>();
async function onTheirServer(seat: Seat, kind: 'start' | 'progress' | 'stop' | 'mark', text: string, item: string, at: number, finished: string, spot = 0) {
  const head = {'content-type': 'application/json', authorization: asPerson(seat)}, done = (answer: Response) => answer.body?.cancel();
  if (kind !== 'mark') await fetch(seat.base + SESSION_PATHS[kind], {method: 'POST', headers: head, body: text}).then(done, () => null);
  const once = `${seat.hub}/${seat.person}/${item}/${finished}`;
  if (kind === 'mark' || (finished && !finishedOn.has(once))) {
    if (finishedOn.size > 5000) finishedOn.clear(); finishedOn.add(once);
    await fetch(`${seat.base}/Users/${seat.upId}/PlayedItems/${encodeURIComponent(item)}?DatePlayed=${encodeURIComponent(new Date(at * 1000).toISOString())}`, {method: 'POST', headers: head}).then(done, () => null);
  }
  if (kind === 'stop' && spot > 0) await keepSpot(seat, item, spot, at);
}
/* The place of an app's own stop (note, `spot`), written once their server took the stop, SPOT_WAIT later, unless the app ticked the
   title in that sitting since: an app that ticks as it stops has moved on from it (Strand at Next, or at a file's end), and the tick
   left it watched with no spot on their server, as the app meant. The tick, passed on and noted (marked), says so on the sitting. */
const SPOT_WAIT = 2000;
async function spotNow(env: Env, hub: string, seat: Seat, got: Outcome, at: number) {
  if (!got.spot) return;
  await pause(SPOT_WAIT);
  const ticked = await env.DB.prepare("SELECT 1 FROM sittings WHERE hub = ? AND person = ? AND item = ? AND started = ? AND ' ' || parts || ' ' LIKE '% marked %'").bind(hub, seat.person, got.spot.item, got.started).first();
  if (!ticked) await keepSpot(seat, got.spot.item, got.spot.at, at);
}
/* Where a finished title picks up again (learned:D-MK-2; finished.ts, spotAfter), written to their own server after it took the stop
   (or the tick), as an app keeps a spot: the position, dated `at` (seconds), and nothing about watched. Their server took the stop
   past its own finished line as watched and its spot as gone (AIOMetadata 4.2.3: played, position 0, playstate.ts writePlaystate); a
   spot written after keeps it watched (a patch with no Played leaves it as it is: database upsertPlaystate) and puts the spot back,
   so its Continue Watching lists the title there, the title's details say where it is, and its Next Up still moves on. Straight to
   their server, never through the hub's own address. */
function keepSpot(seat: Seat, item: string, position: number, at: number) {
  return fetch(`${seat.base}/Users/${seat.upId}/Items/${encodeURIComponent(item)}/UserData`, {method: 'POST', headers: {'content-type': 'application/json', authorization: asPerson(seat)}, body: JSON.stringify({PlaybackPositionTicks: Math.round(position) * 1e7, LastPlayedDate: new Date(at * 1000).toISOString()})})
    .then(answer => answer.body?.cancel(), () => null);
}
/* The same watch carried on (learned:D-MK-2, closed 30 Dec): a start from where a finish kept its place picks that watch up again; it is
   never a second one. Such a start: the title was last left finished (FINISHED_AT, plays) with its place kept (spotAfter), by this person
   on any device, in the last week, with no tick since, and the app starts it at that place or past it (CARRY_BACK before it at most: apps
   step back a few seconds). Its sitting says which one it carries on (`follows`, as a sitting across a cut does, the one it follows not
   cut), so its record is one play: Trakt hears nothing of it (scrobble: it counted the watch at that stop), Activity says it as picked
   up again, not finished again (sittings.ts, readSittings, `carried`), and the year counts its time and no second finish (year.ts).
   Their server already has it watched, so its start and its stop are answered here and never passed on (AIOMetadata tells MDBList
   of a stop past its line as a viewing: playstate.ts, settle): once it stops, the hub writes where it is to their server, as for any
   finish that keeps its place (keepSpot): there, if enough is left (spotAfter), else nothing left (0). Its progress goes on as ever
   (AIOMetadata keeps it in its own table and tells no tracker). Started from the beginning, it is a rewatch, as ever. Not covered: one
   counted for a watch session (shared), and a play that went quiet (its place on their server stays where the progress left it). */
const CARRY_BACK = 120;
async function carriedFrom(env: Env, hub: string, seat: Seat, item: string, position: number, when: number): Promise<{from: number; whole: number} | null> {
  if (!(position > 0)) return null;
  const row = await env.DB.prepare(`SELECT p.position, p.duration, p.over, p.updated, p.playing, (SELECT s.started FROM sittings s WHERE s.hub = p.hub AND s.person = p.person AND s.item = p.item AND s.undone = 0 ORDER BY s.started DESC LIMIT 1) AS last,
    (SELECT ' ' || coalesce(s.parts, '') || ' ' LIKE '% marked %' FROM sittings s WHERE s.hub = p.hub AND s.person = p.person AND s.item = p.item AND s.undone = 0 ORDER BY s.started DESC LIMIT 1) AS ticked,
    (SELECT s.cut FROM sittings s WHERE s.hub = p.hub AND s.person = p.person AND s.item = p.item AND s.undone = 0 ORDER BY s.started DESC LIMIT 1) AS cut
    FROM plays p WHERE p.hub = ? AND p.person = ? AND p.item = ? AND p.unwatched = 0`).bind(hub, seat.person, item)
    .first<{position: number; duration: number; over: number; updated: number; playing: number; last: number | null; ticked: number | null; cut: number | null}>().catch(() => null);
  if (!row || row.over || !row.last || row.ticked || row.cut || row.playing || !(row.duration > 0) || row.position < row.duration * FINISHED_AT || Math.floor(when / 1000) - row.updated > WEEK) return null;
  const spot = await spotAfter(env, item, row.position, row.duration);
  return spot > 0 && position >= spot - CARRY_BACK && position < row.duration ? {from: row.last, whole: row.duration} : null;
}
// Whether this device's latest sitting of the title carries on such a finish (its `follows` names one never cut).
async function continues(env: Env, hub: string, seat: Seat, item: string) {
  return !!await env.DB.prepare(`SELECT 1 FROM sittings s JOIN sittings e ON e.hub = s.hub AND e.person = s.person AND e.item = s.item AND e.started = s.follows AND e.cut = 0
    WHERE s.hub = ?1 AND s.person = ?2 AND s.item = ?3 AND s.follows > 0 AND s.undone = 0 AND s.started = (SELECT max(started) FROM sittings WHERE hub = ?1 AND person = ?2 AND item = ?3 AND device = ?4 AND screen IN (?5, '') AND undone = 0)`)
    .bind(hub, seat.person, item, seat.on, seat.screen).first().catch(() => null);
}
/* A paused play that counts for a watch session keeps it: a pause holds until its screen stops (together.ts, free), and a paused report
   not noted says it is still there and still paused, once a minute at most per screen and title (per running copy), when this screen
   has it, for this title. (A report dated before the last one, as a test's can be, is heard.) */
const alive = new Map<string, number>();
async function stillThere(env: Env, hub: string, seat: Seat, item: string, when: number) {
  const key = `${hub}/${seat.person}/${seat.screen}/${item}`, last = alive.get(key) ?? 0;
  if (when >= last && when - last < EVERY) return;
  if (alive.size > 5000) alive.clear(); alive.set(key, when);
  const session = await sessionOf(env, hub, seat.person, now(), true);
  if (!session || !leads(session, seat.person, seat.screen) || !sameId(item, session.lead_item)) return;
  await claim(env, session, inIt(await membersOf(env, session.id)), seat.person, item, seat.screen, Math.floor(when / 1000), false, false, true);
}
async function shared(env: Env, hub: string, seat: Seat, kind: 'start' | 'progress' | 'stop' | 'mark', item: string, text: string, where: {place: string; net: string}, origin: string, when: number, paused: boolean, own: Outcome) {
  const session = await sessionOf(env, hub, seat.person, now(), true), at = Math.floor(when / 1000);
  if (!session || at < session.started) return;
  // Their own play of a title just counted for them from another screen: theirs counts, once. What was counted of it a moment before goes,
  // when it was too little to count (brief).
  if (own.fresh) {
    const counted = (await env.DB.prepare(`SELECT s.started, s.parts, s.updated FROM sittings s JOIN together_plays t ON t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started AND t.lead != t.person
      WHERE s.hub = ? AND s.person = ? AND s.item = ? AND s.started >= ? AND s.started != ?`).bind(hub, seat.person, item, at - APART, own.started).all<{started: number; parts: string; updated: number}>()).results.filter(row => brief(row, 0));
    if (counted.length) await env.DB.batch(counted.flatMap(row => [env.DB.prepare('DELETE FROM sittings WHERE hub = ? AND person = ? AND item = ? AND started = ?').bind(hub, seat.person, item, row.started), env.DB.prepare('DELETE FROM together_plays WHERE hub = ? AND person = ? AND item = ? AND started = ?').bind(hub, seat.person, item, row.started)]));
  }
  // Only a play started takes the lead (owner, 14 Dec): its start report; a progress report, a stop, a tick, an ask or a file read
  // (apart) never does. So a play already going when someone joins (theirs, or the starter's) never takes the session; the screen playing it
  // keeps it by any report, only it ends it, and a tick counts only for the title it plays. A screen carrying on after another play took
  // the session (apart, carriesOn) is refused here: it plays on, counted for its person alone, and says nothing.
  if (kind !== 'start' && !leads(session, seat.person, seat.screen)) return;
  const members = inIt(await membersOf(env, session.id));
  if (kind === 'mark' ? item !== session.lead_item : !await claim(env, session, members, seat.person, item, seat.screen, at, kind === 'stop', kind === 'start' || (kind === 'progress' && !paused), kind === 'progress' && paused)) return;
  const others = members.filter(person => person !== seat.person), over: string[] = [], fit: string[] = [];
  let any = own.fresh;
  for (const person of others) {
    if (!await fits(env, hub, person, item, session.id)) {over.push(person); continue;}
    fit.push(person);
    if (await ownNow(env, hub, person, at)) continue;
    const theirs = await seatFor(env, hub, person, seat.on, seat.app, seat.screen);
    if (!theirs) continue;
    const got = await note(env, hub, theirs, kind, text, where, origin, when, undefined, true);
    // Both links are written first, before their server is asked anything: their Activity, read at any moment of the play, says whom it
    // is with (api.ts, sharedOf, needs both; owner, 14 Dec: read in its first seconds, it did not). Then, for a sitting new to them, their
    // server's word on the title, noted before this report reaches it (wasOf), kept on their link.
    if (got?.fresh || got?.joined) {
      any = true;
      await env.DB.batch([linked(env, hub, person, item, got.started, session.id, seat.person, own.started), linked(env, hub, seat.person, item, own.started, session.id, seat.person, own.started)]);
      const was = got.fresh ? await wasOf(env, theirs, item, session.id) : null;
      if (was && was.played !== null) await env.DB.prepare('UPDATE together_plays SET was_played = ?, was_at = ? WHERE hub = ? AND person = ? AND item = ? AND started = ? AND was_played IS NULL').bind(was.played, was.at, hub, person, item, got.started).run();
    }
    await onTheirServer(theirs, kind, text, item, at, got?.ended ?? '', got?.spot?.at ?? 0);
  }
  if (any) await linked(env, hub, seat.person, item, own.started, session.id, seat.person, own.started).run();
  // Whose play this is, told to the others when it changed hands or title (together.ts, nowPlaying): not for a stop or a tick.
  if (kind === 'start' || kind === 'progress') await nowPlaying(env, hub, session, seat.person, seat.screen, item, fit);
  if (over.length) await overLimit(env, hub, session, (await env.DB.prepare('SELECT title FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, seat.person, item).first<{title: string}>())?.title ?? '', over);
}
/* What a session counted before someone joined it, theirs too (counted from its start, however late they joined): each sitting it
   counted copied as theirs, as it stands, with the same times. Their own server: a finish
   ticked, dated when it ended; else the spot it was left at, dated then. Their Trakt, with its sync on: a finish added to their history,
   dated when it ended, through the outbox. A sitting with too little played to count (brief) is not copied, unless it is still going. */
interface Led {person: string; item: string; started: number; device: string; position: number; playing: number; paused: number; since: number; updated: number; played: number; place: string | null; net: string | null; parts: string; pauses: number; idle: number; reached: number; version: string | null; subtitles: string | null; cut: number; follows: number; title: string; detail: string; duration: number; art: string; over: number; ids: string | null}
const LED = 's.person, s.item, s.started, s.device, s.position, s.playing, s.paused, s.since, s.updated, s.played, s.place, s.net, s.parts, s.pauses, s.idle, s.reached, s.version, s.subtitles, s.cut, s.follows, p.title, p.detail, p.duration, p.art, p.over, p.ids';
async function countPast(env: Env, hub: string, session: Session, person: string, plays: Led[], quiet = false): Promise<number> {
  let counted = 0; const over = new Map<string, string[]>();
  for (const led of plays) {
    if (led.person === person || (!led.playing && brief(led, led.duration))) continue;
    if (!await fits(env, hub, person, led.item, session.id)) {over.set(led.title, [person]); continue;}
    if (await ownOf(env, hub, person, led.item, led.started, led.updated + 1)) continue;
    const marked = (led.parts ?? '').split(' ').includes('marked'), finished = marked || (led.over ? led.reached > 0 && led.position >= led.reached * NEAR_END : led.duration > 0 && led.position >= led.duration * FINISHED_AT);
    // (Their server's word on it first, before it is written there: wasOf.)
    const theirs = await seatFor(env, hub, person, led.device, ''), was = theirs ? await wasOf(env, theirs, led.item, session.id) : undefined;
    await env.DB.batch([
      // (Cut as the one it copies is, so a play going on after someone left is theirs as a new sitting too: note.)
      env.DB.prepare(`INSERT OR IGNORE INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, place, net, parts, pauses, idle, reached, version, subtitles, cut, follows, played) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)`)
        .bind(hub, person, led.item, led.started, led.device, led.position, led.playing, led.paused, led.since, led.updated, led.place, led.net, led.parts, led.pauses, led.idle, led.reached, led.version, led.subtitles, led.cut, led.follows, led.played),
      env.DB.prepare(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, place, net, paused, since, parts, pauses, idle, over, ids) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20)
        ON CONFLICT (hub, person, item) DO UPDATE SET position = excluded.position, playing = excluded.playing, paused = excluded.paused, since = excluded.since, device = excluded.device, updated = excluded.updated, place = excluded.place, net = excluded.net,
          parts = excluded.parts, pauses = excluded.pauses, idle = excluded.idle, over = max(plays.over, excluded.over), ids = coalesce(plays.ids, excluded.ids), unwatched = 0 WHERE excluded.updated >= plays.updated`)
        .bind(hub, person, led.item, led.title, led.detail, led.position, led.duration, led.device, led.playing, led.updated, led.art, led.place, led.net, led.paused, led.since, led.parts, led.pauses, led.idle, led.over, led.ids),
      linked(env, hub, person, led.item, led.started, session.id, led.person, led.started, was)]);
    counted++;
    const date = new Date(led.updated * 1000).toISOString();
    if (theirs) {
      const head = {'content-type': 'application/json', authorization: asPerson(theirs)}, done = (answer: Response) => answer.body?.cancel();
      if (finished) await fetch(`${theirs.base}/Users/${theirs.upId}/PlayedItems/${encodeURIComponent(led.item)}?DatePlayed=${encodeURIComponent(date)}`, {method: 'POST', headers: head}).then(done, () => null);
      // (A finish that keeps its place, after its tick: learned:D-MK-2, keepSpot.)
      const spot = !finished ? led.position : marked ? 0 : await spotAfter(env, led.item, led.position, led.over || led.duration);
      if (spot > 0) await keepSpot(theirs, led.item, spot, led.updated);
    }
    if (!finished || !theirs?.scrobble) continue;
    const ids = led.ids ?? await idsOf(env, hub, theirs, led.item);
    if (!ids) continue;
    const got = await deliver(env, hub, person, led.item, {kind: 'mark', path: '/sync/history', body: history(JSON.parse(ids) as Target, date)});
    if (got === 'off') continue;
    await env.DB.prepare("UPDATE plays SET ids = coalesce(ids, ?), scrobbled = 'watched', scrobbled_at = ? WHERE hub = ? AND person = ? AND item = ? AND updated = ?").bind(ids, led.updated, hub, person, led.item, led.updated).run();
    if (got === 'kept') await soon(env, hub, person);
  }
  if (!quiet) for (const [title, people] of over) await overLimit(env, hub, session, title, people);
  return counted;
}
/* Someone who just joined: what the session counted so far, from its start. */
export async function copied(env: Env, hub: string, session: Session, person: string) {
  const plays = (await env.DB.prepare(`SELECT ${LED} FROM together_plays t JOIN sittings s ON s.hub = t.hub AND s.person = t.person AND s.item = t.item AND s.started = t.started JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE t.together = ? AND t.person = t.lead AND s.undone = 0 ORDER BY s.started`).bind(session.id).all<Led>()).results;
  return countPast(env, hub, session, person, plays);
}
/* Watched with (together.ts, shareEntry and answerAsk; learned:D-WT-2): the entry asked about (each episode of a burst of ticks), copied
   for someone who said yes (or a guest, at once) as a late joiner's is: the same times and device, a finish ticked on their server dated
   when it ended, their Trakt with its sync on. Nothing is told to the asker: over their content limit (a limit changed since they were
   asked), it is simply not copied. */
export async function copiedWith(env: Env, hub: string, session: Session, person: string) {
  const plays = (await env.DB.prepare(`SELECT ${LED} FROM together_plays t JOIN sittings s ON s.hub = t.hub AND s.person = t.person AND s.item = t.item AND s.started = t.started JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE t.together = ? AND t.person = ? AND s.undone = 0 ORDER BY s.started, s.item`).bind(session.id, session.starter).all<Led>()).results;
  return countPast(env, hub, session, person, plays, true);
}
/* A watch session's copies closed where they were sent, once that session stops counting them (learned:D-WT-1, amended 15 Dec): it
   ended (End, IDLE, LONGEST, or only its starter left: `person` ''), or `person` left (their copies, and the copies of their own play,
   which nobody is counted from now). Closed as their sittings are cut (together.ts, cut), not half an hour later: their own server is
   sent a stop where the copy was last (onTheirServer, as the lead's own stop is sent on, with no tick), and their Trakt, while it was
   told the copy plays, is told it stopped by the one closer the cron's quiet plays use (trakt.ts, stopQuiet: a pause for a copy with too
   little played). Nothing is ticked or added to a history. Only a copy (a sitting counted for them, never the lead's own), and only
   while it is still where the title stands for them (their row last written by that copy, from the lead's screen, and still playing):
   their own play of the title on their own screen is never touched. Their row is written as stopped as it is found, in one statement,
   so a copy is closed once, whoever asks again, and the cron finds nothing of it left to stop. Scoped by hub and session. */
export async function closeCopies(env: Env, hub: string, session: string, person = '') {
  const copies = (await env.DB.prepare(`UPDATE plays SET playing = 0, paused = 0 WHERE hub = ?1 AND playing = 1 AND ${stayed('plays.hub', 'plays.person')}
    AND (person, item) IN (SELECT person, item FROM together_plays WHERE together = ?2 AND hub = ?1 AND person != lead AND (?3 = '' OR person = ?3 OR lead = ?3))
    AND EXISTS (SELECT 1 FROM together_plays t JOIN sittings s ON s.hub = t.hub AND s.person = t.person AND s.item = t.item AND s.started = t.started
      JOIN sittings l ON l.hub = t.hub AND l.person = t.lead AND l.item = t.item AND l.started = t.lead_started
      WHERE t.together = ?2 AND t.hub = plays.hub AND t.person = plays.person AND t.item = plays.item AND t.person != t.lead AND (?3 = '' OR t.person = ?3 OR t.lead = ?3)
        AND s.undone = 0 AND s.updated = plays.updated AND l.screen = plays.screen AND l.device = plays.device)
    RETURNING hub, person, item, position, duration, over, ids, updated, scrobbled, scrobbled_was, device, screen, (SELECT matching FROM sync y WHERE y.hub = plays.hub AND y.person = plays.person) AS synced`)
    .bind(hub, session, person).all<Quiet & {scrobbled: string | null; device: string; screen: string}>()).results;
  const took = taking();
  // (Each on its own: one server or Trakt not answering never keeps the next copy open.)
  for (const copy of copies) await logged('together', (async () => {
    const theirs = await seatFor(env, hub, copy.person, copy.device, '', copy.screen);
    if (theirs) await onTheirServer(theirs, 'stop', JSON.stringify({ItemId: copy.item, PositionTicks: copy.position * 1e7}), copy.item, now(), '');
    if (env.TRAKT_CLIENT_ID && (copy.scrobbled === 'playing' || copy.scrobbled === 'paused')) await stopQuiet(env, copy, took);
  })());
  await nextReads(env, took);
}
/* "Not me", from someone's own Activity: a play counted for them in a session goes from their history here, and, where their Trakt was
   told it was watched, from their Trakt (the one play, found by when it was told: an 'untick', as unmarked does for a tick taken back).
   Their asking is what allows the removal (learned:D-MD-A). Their own server is put back as far as the session changed it there, and no
   further (owner, 11 Dec, a real undo: putBack). Only a play counted for them, never one they played themselves: one that carries on
   their own play of the title (shared: it stays on their own device, not the one the session's play was on) is theirs, and stays
   ('theirs'). False when there is no such play. */
export async function notMe(env: Env, hub: string, person: string, item: string, started: number): Promise<boolean | 'theirs'> {
  const row = await env.DB.prepare(`SELECT s.started, s.updated, s.position, s.parts, s.reached, p.duration, p.over, t.together, t.was_played, t.was_at, p.title, p.detail, p.art, p.ids, p.scrobbled, p.scrobbled_at, (SELECT count(*) FROM sittings o WHERE o.hub = s.hub AND o.person = s.person AND o.item = s.item AND o.started != s.started) AS others,
    (SELECT count(*) FROM sittings o WHERE o.hub = s.hub AND o.person = s.person AND o.item = s.item AND o.started > s.started) AS later,
    s.device != coalesce((SELECT l.device FROM sittings l WHERE l.hub = t.hub AND l.person = t.lead AND l.item = t.item AND l.started = t.lead_started), s.device) AS theirs
    FROM together_plays t JOIN sittings s ON s.hub = t.hub AND s.person = t.person AND s.item = t.item AND s.started = t.started JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE t.hub = ?1 AND t.person = ?2 AND t.item = ?3 AND t.started = ?4 AND t.lead != t.person`).bind(hub, person, item, started).first<Taken & {theirs: number}>();
  if (!row) return false;
  if (row.theirs) return 'theirs';
  return takeOff(env, hub, person, item, started, row);
}
/* "Remove from history" in an AIOStreams app (POST /AIOStreams/History/Clear with the titles named; owner, 31 Dec: learned:D-AC-7): a
   title goes from their history here as Not me takes a play, each of their sittings of it by Not me's own steps (takeOff), their own
   plays too, newest first: Trakt is told to take back the one play it was told of last (an earlier rewatch Trakt was told of stays
   there: the hub keeps no record of which), and on their server the watched mark goes with the last finished play taken and the resume
   point with the last play of all, once nothing of it is left here (putBack). Their asking is what allows
   the removal (learned:D-MD-A). Then the rest the hub keeps of the title: its play (what Recently Watched and their picks read) and its
   file reads (an unreported play, a download). True when there was anything of it. */
export async function forgetTitle(env: Env, hub: string, person: string, item: string): Promise<boolean> {
  const sat = (await env.DB.prepare('SELECT started FROM sittings WHERE hub = ? AND person = ? AND item = ? ORDER BY started DESC').bind(hub, person, item).all<{started: number}>()).results;
  for (const {started} of sat) {
    // A play counted for them in a watch session undoes as far as the session changed their server (was_played, was_at: Not me's); their
    // own, as nothing of it had been there before (an explicit removal, as AIOStreams' Clear takes the watched mark away).
    const row = await env.DB.prepare(`SELECT s.started, s.updated, s.position, s.parts, s.reached, p.duration, p.over, coalesce(t.together, '') AS together, coalesce(t.was_played, 0) AS was_played, t.was_at, p.title, p.detail, p.art, p.ids, p.scrobbled, p.scrobbled_at,
      (SELECT count(*) FROM sittings o WHERE o.hub = s.hub AND o.person = s.person AND o.item = s.item AND o.started != s.started) AS others, (SELECT count(*) FROM sittings o WHERE o.hub = s.hub AND o.person = s.person AND o.item = s.item AND o.started > s.started) AS later
      FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item LEFT JOIN together_plays t ON t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started
      WHERE s.hub = ?1 AND s.person = ?2 AND s.item = ?3 AND s.started = ?4`).bind(hub, person, item, started).first<Taken>();
    if (row) await takeOff(env, hub, person, item, started, row);
    else await env.DB.prepare('DELETE FROM sittings WHERE hub = ? AND person = ? AND item = ? AND started = ?').bind(hub, person, item, started).run();
  }
  const [play, reads] = await env.DB.batch([env.DB.prepare('DELETE FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, person, item), env.DB.prepare('DELETE FROM fetches WHERE hub = ? AND person = ? AND item = ?').bind(hub, person, idOf(item))]);
  // (A title For you counted as just seen is no longer: Not me's step, for one with no sitting left to take it.)
  if (!sat.length && (play.meta.changes || reads.meta.changes)) await unfinished(env, hub, person, item);
  return sat.length > 0 || play.meta.changes > 0 || reads.meta.changes > 0;
}
type Taken = Gone & {title: string; detail: string; art: string; ids: string | null; scrobbled: string | null; scrobbled_at: number | null; others: number; later: number};
/* One play taken from someone's history here (Not me, Remove from history: above), as `row` read it. */
async function takeOff(env: Env, hub: string, person: string, item: string, started: number, row: Taken) {
  // Trakt was told of this play: the title's last word to Trakt was a watch, told since it began, with no sitting of it after this one.
  const told = row.scrobbled === 'watched' && row.scrobbled_at && row.scrobbled_at >= started - 60 && !row.later ? row.scrobbled_at : 0;
  await env.DB.batch([env.DB.prepare('DELETE FROM sittings WHERE hub = ? AND person = ? AND item = ? AND started = ?').bind(hub, person, item, started),
    env.DB.prepare('DELETE FROM together_plays WHERE hub = ? AND person = ? AND item = ? AND started = ?').bind(hub, person, item, started),
    row.others ? env.DB.prepare(`UPDATE plays SET scrobbled = ${told ? 'NULL' : 'scrobbled'} WHERE hub = ? AND person = ? AND item = ?`).bind(hub, person, item) : env.DB.prepare('DELETE FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, person, item)]);
  await unfinished(env, hub, person, row.art || item);
  await logged('not me', putBack(env, hub, person, item, row));
  let target: Target | null = null; try {target = row.ids ? JSON.parse(row.ids) as Target : null;} catch {target = null;}
  if (!told || !target) return true;
  const at = now(), got = await deliver(env, hub, person, `untick:${item}`, {kind: 'untick', path: REMOVE, body: {find: target, tick: told, note: {key: `${keyOf(target) || item}@${at}`, title: row.title || 'Untitled', detail: row.detail}} satisfies Undo});
  if (got === 'kept') await soon(env, hub, person);
  return true;
}
/* Not me on their own server (owner, 11 Dec: a real undo, as their asking allows it; learned:D-MD-A). What the watch session wrote there
   for this play is undone as far as it is known to be the session's, and no further. Only when nothing of the title was played after
   it (`rest`: else their server holds that one's word, and is left alone; so on a split play, Not me on an earlier stretch touches
   nothing there). Its watched mark goes when this play finished it, their server did not have it watched before the session first wrote
   it (`was_played`, noted then: wasOf), and no other play of it left in their history here finished it: a rewatch keeps its mark, and a
   link from before that was noted (not known) keeps it too. Its resume point goes back to where an earlier stretch of the same session
   left it (a split one, still theirs), else to where their server had it before (`was_at`), else to where the latest play of it left
   here stopped, else none. Their MDBList follows their server, as for any change there. Their Trakt: notMe. */
interface Gone {started: number; updated: number; position: number; parts: string | null; reached: number; duration: number; over: number; together: string; was_played: number | null; was_at: number | null}
async function putBack(env: Env, hub: string, person: string, item: string, gone: Gone) {
  // (`+s.updated`: by the key, the title's own sittings, never the hub's newest first: tests/plans.mjs.)
  const rest = (await env.DB.prepare(`SELECT s.updated, s.position, s.parts, s.reached, EXISTS (SELECT 1 FROM together_plays t WHERE t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started AND t.together = ?4) AS same
    FROM sittings s WHERE s.hub = ?1 AND s.person = ?2 AND s.item = ?3 AND s.undone = 0 ORDER BY +s.updated DESC`).bind(hub, person, item, gone.together).all<{updated: number; position: number; parts: string | null; reached: number; same: number}>()).results;
  if (rest.some(one => one.updated > gone.updated)) return;
  const seat = await seatFor(env, hub, person, '', '');
  if (!seat) return;
  const ended = (one: {position: number; parts: string | null; reached: number}) => (one.parts ?? '').split(' ').includes('marked') || (gone.over ? one.reached > 0 && one.position >= one.reached * NEAR_END : gone.duration > 0 && one.position >= gone.duration * FINISHED_AT);
  const head = {'content-type': 'application/json', authorization: asPerson(seat)}, done = (answer: Response) => answer.body?.cancel();
  if (ended(gone) && gone.was_played === 0 && !rest.some(ended)) await fetch(`${seat.base}/Users/${seat.upId}/PlayedItems/${encodeURIComponent(item)}`, {method: 'DELETE', headers: head}).then(done, () => null);
  // (Where a play of it picks up again: its position, or for one that finished it, the place it keeps, if any: learned:D-MK-2.)
  const resumes = async (one: {position: number; parts: string | null; reached: number}) => !ended(one) ? one.position : (one.parts ?? '').split(' ').includes('marked') ? 0 : spotAfter(env, item, one.position, gone.over || gone.duration);
  const sibling = rest.find(one => one.same), latest = rest[0], at = sibling ? await resumes(sibling) : gone.was_at ?? (latest ? await resumes(latest) : 0);
  await fetch(`${seat.base}/Users/${seat.upId}/Items/${encodeURIComponent(item)}/UserData`, {method: 'POST', headers: head, body: JSON.stringify({PlaybackPositionTicks: at * 1e7})}).then(done, () => null);
}
/* The watchlist, for a person whose Trakt sync is on: a title an app added to their watchlist (a favourite, the heart in some
   apps) on a film or a show, once their own server took it, is passed on to Trakt as a watchlist add, and one an app took off as
   a watchlist remove, through the outbox like any other call. A season or an episode is left alone, as their server leaves it.
   Trakt sync is all it takes: "Sync my watchlist too" (hearts.ts) is the other way, and has no say here.
   THE ONLY PLACE the hub ever takes anything off someone's Trakt watchlist (their history has its own one place, unmarked
   below): in answer to their own app's DELETE of a favourite passing through here, with Trakt sync on. Never from comparing
   lists, the cron, the hub's own un-hearting (which goes straight to their server, never through here), a switch going off, a
   disconnect or a removal (tests/aiom.test.mjs holds each of those to no remove).
   Whether sync is on is asked of the database for each one, never remembered (a seat is kept twenty seconds), and deliver asks
   again. Their MDBList is never called from here: with MDBList sync on, their own server has already passed the change on to
   their MDBList watchlist by the time this runs (native.ts), and with it off nothing does. The title's ids are asked of their
   server as scrobbling asks (idsOf); one with none Trakt can use is left alone. What was sent is noted in the ledger: 'own' for
   an add, 'gone' for a remove, dated now and not yet seen on Trakt (the cron confirms an add once the list shows it, and only
   then keeps it in step), so the cron neither takes their heart away nor puts one back that they removed. The kept Watchlist
   row goes, so it is read again with the change. */
const FAVOURITE = /^\/(?:users\/[^/]+\/favoriteitems|userfavoriteitems)\/([\w-]{1,80})$/i;
async function hearted(env: Env, hub: string, seat: Seat, item: string, off: boolean) {
  if (!await syncOn(env, hub, seat.person)) return;
  const it = (await aboutOf(seat, item))?.Items?.[0], type = it?.Type === 'Movie' ? 'movie' as const : it?.Type === 'Series' ? 'series' as const : null;
  const ids = traktIds(it?.ProviderIds), key = type ? heartKey(type, ids) : '';
  if (!type || !key) return;
  const body = {[type === 'movie' ? 'movies' : 'shows']: [{ids}]};
  // Kept under the title's ledger key, never a play's id: a waiting start or pause of the same title is not ended by it.
  const got = await deliver(env, hub, seat.person, `heart:${key}`, off ? {kind: 'unheart', path: '/sync/watchlist/remove', body} : {kind: 'heart', path: '/sync/watchlist', body});
  if (got === 'off') return;
  await env.DB.batch([noteHeart(env, hub, seat.person, key, item, off ? 'gone' : 'own', now()), forgetWatchlist(env, hub, seat.person)]);
  // Kept to try again: once it has gone (or has been tried twice more), the Watchlist row is read afresh once more.
  if (got === 'kept') {await soon(env, hub, seat.person); await forgetWatchlist(env, hub, seat.person).run();}
}
/* A title added to or taken off the watchlist in an app (a favourite, as their server calls it), once their own server took it
   (2xx): noted for the watchlist lines on Activity (migration 0045, api.ts), for everyone, whatever their switches; hearted, above,
   is the separate step that passes it on to Trakt. Only ever from an app's request passing through here: the hub's own changes to
   their server (hearts.ts) go straight there and are never noted. Only a film or a show: their server keeps no watchlist of
   seasons or episodes, so a heart on one changes nothing and is not listed. Named as their server names it; NULL when it does
   not say, and such a tap is not listed. */
const KINDS: Record<string, string> = {Movie: 'Movie', Series: 'Show'};
async function tapped(env: Env, hub: string, seat: Seat, id: string, off: boolean, when: number, where: {place: string; net: string}) {
  const called = await calledBy(seat, id), type = String(called?.about.Type ?? '');
  if (called && !KINDS[type]) return;
  await noteLine(env, hub, seat, {item: idOf(id), what: 'watchlist', off, title: called?.title ?? null, detail: KINDS[type] ?? '', art: called?.art ?? '', kind: type}, when, where);
}
/* One line for Activity of something an app did (migration 0048, `what`): 'watchlist' (tapped, above), 'drop' (dropped, below) or
   'clear' (cleared, below). */
interface Line {item: string; what: 'watchlist' | 'drop' | 'clear' | 'unwatch'; off: boolean; title: string | null; detail: string; art: string; kind: string}
const noteLine = (env: Env, hub: string, seat: Seat, line: Line, when: number, where: {place: string; net: string}) =>
  env.DB.prepare('INSERT INTO watchlist_taps (hub, person, item, at, off, title, detail, art, kind, device, place, net, what) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(hub, seat.person, line.item, Math.floor(when / 1000), line.off ? 1 : 0, line.title?.slice(0, 200) ?? null, line.detail.slice(0, 120), line.art, line.kind.slice(0, 40), seat.on, where.place, where.net, line.what).run();
/* A show dropped in an app (Strand's Drop: POST Rating?Likes=false), or un-dropped (Likes=true, or the rating taken away: DELETE
   Rating), once their own server took it (2xx). Their server drops the show whichever of its episodes or seasons the app named,
   and does nothing for a film; so here too it is the show, and a film is left alone (its id says so, here.ts: unpacked, with
   nothing asked of anyone).
   - Activity: a drop is a line of its own ("dropped"), for everyone, whatever their switches; an un-drop is one ("un-dropped")
     only when the latest such line for that show is a drop. Some apps send Likes=true for a plain Like, which their server takes
     as an un-drop only of a dropped show.
   - Trakt, only with Trakt sync on (deliver asks): a drop goes as POST /users/hidden/dropped, an un-drop as
     /users/hidden/dropped/remove, by the show's ids, through the outbox. Noted in the ledger (migration 0048, `drops`): 'own' for a
     drop sent, 'gone' for an un-drop. An un-drop is sent only for a show whose ledger says 'own', so a show they dropped on
     Trakt's own site is never un-dropped by an app. THE ONLY PLACE the hub takes a show off their dropped list on Trakt.
   Watching a dropped show's episode is no un-drop here (their server's MDBList copy may un-drop it; Trakt keeps it dropped).
   Their hidden shows, kept a day for their rows (rows.ts, hiddenShows), are read afresh once Trakt has the change. */
const RATING = /^\/(?:users\/[^/]+\/items|useritems)\/([\w-]{1,80})\/rating$/i;
async function dropped(env: Env, hub: string, seat: Seat, id: string, off: boolean, when: number, where: {place: string; net: string}) {
  const packed = unpacked(id);
  if (packed?.type === 'movie') return;
  const about = (await aboutOf(seat, id))?.Items?.[0], type = about?.Type ?? '';
  if (about && type !== 'Series' && type !== 'Season' && type !== 'Episode') return;
  const showId = type === 'Series' ? id : String(about?.SeriesId ?? ''), show = type === 'Series' ? about : /^[\w-]{1,80}$/.test(showId) ? (await aboutOf(seat, showId))?.Items?.[0] : undefined;
  if (!about && packed?.type !== 'series') return;
  // What Trakt knows the show by: its ids on their server, else what its id packs (an episode's id packs its show's).
  const fromId = packed ? (/^tt\d+$/.test(packed.id) ? {imdb: packed.id} : {tmdb: Number(packed.id.slice(5))}) : {}, ids = {...fromId, ...traktIds(show?.ProviderIds)};
  const item = idOf(showId || id), title = String(show?.Name || about?.SeriesName || ''), key = heartKey('series', ids);
  const last = off ? await env.DB.prepare("SELECT off FROM watchlist_taps WHERE hub = ? AND person = ? AND item = ? AND what = 'drop' ORDER BY at DESC LIMIT 1").bind(hub, seat.person, item).first<{off: number}>() : null;
  if (title && (!off || (last && !last.off))) await noteLine(env, hub, seat, {item, what: 'drop', off, title, detail: 'Show', art: /^[\w-]{1,80}$/.test(showId) ? showId : '', kind: 'Series'}, when, where);
  if (!key || !seat.trakt || seat.kind !== VIA || !await syncOn(env, hub, seat.person)) return;
  if (off && (await env.DB.prepare('SELECT state FROM drops WHERE hub = ? AND person = ? AND key = ?').bind(hub, seat.person, key).first<{state: string}>())?.state !== 'own') return;
  const body = {shows: [{ids}]}, due = marks(env, 'played', {hub, person: seat.person, page: 'hidden', stamp: false});
  const got = await deliver(env, hub, seat.person, `drop:${key}`, off ? {kind: 'undrop', path: '/users/hidden/dropped/remove', body} : {kind: 'drop', path: '/users/hidden/dropped', body});
  if (got === 'off') return;
  await env.DB.batch([env.DB.prepare('INSERT INTO drops (hub, person, key, item, state, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (hub, person, key) DO UPDATE SET item = excluded.item, state = excluded.state, at = excluded.at').bind(hub, seat.person, key, item, off ? 'gone' : 'own', now()), ...due]);
  if (got === 'kept') {await soon(env, hub, seat.person); await env.DB.batch(due);}
}
/* Something cleared from Continue Watching in an app (POST UserData with PlaybackPositionTicks 0 and no Played), once their own
   server took it: their server forgets the spot (and, with MDBList sync on, clears it on MDBList). Here: a line on Activity
   ("cleared from Continue Watching"), for everyone; and with Trakt sync on, the film's or episode's paused spot on Trakt is
   removed through the outbox ('clear': trakt.ts, unpause, which finds it and removes it by its id), so the hub's own looks at
   Trakt never bring it back. A show or a season is left alone. */
const USERDATA = /^\/(?:users\/[^/]+\/items|useritems)\/([\w-]{1,80})\/userdata$/i;
async function cleared(env: Env, hub: string, seat: Seat, id: string, when: number, where: {place: string; net: string}) {
  const called = await calledBy(seat, id), type = called?.about.Type;
  if (!called || (type !== 'Movie' && type !== 'Episode')) return;
  await noteLine(env, hub, seat, {item: idOf(id), what: 'clear', off: false, title: called.title, detail: called.detail, art: called.art, kind: type}, when, where);
  if (!seat.trakt || seat.kind !== VIA || !await syncOn(env, hub, seat.person)) return;
  const kept = (await env.DB.prepare('SELECT ids FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, seat.person, canonical(id)).first<{ids: string | null}>())?.ids, ids = kept || await idsOf(env, hub, seat, id);
  if (!ids) return;
  const got = await deliver(env, hub, seat.person, `clear:${idOf(id)}`, {kind: 'clear', path: '/sync/playback', body: {find: JSON.parse(ids) as Target} satisfies Clear});
  if (got === 'kept') await soon(env, hub, seat.person);
}
/* What an app's POST UserData says, of what is passed on: Played true or false (a tick, or one taken away: marked and unmarked,
   as PlayedItems), else a position of 0 (cleared from Continue Watching). Only fields that are there count; anything else
   (a rating, another position) is nothing here. Their server takes Played first, so this does too. */
function userData(body: string | undefined): 'played' | 'unplayed' | 'clear' | null {
  let sent: Record<string, unknown>;
  try {sent = JSON.parse(body || '{}');} catch {return null;}
  if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return null;
  const played = sent.Played ?? sent.played, ticks = sent.PlaybackPositionTicks ?? sent.playbackPositionTicks;
  return played === true ? 'played' : played === false ? 'unplayed' : ticks != null && ticks !== '' && Number(ticks) === 0 ? 'clear' : null;
}
/* A tick that ends a play with too little played to count is the app's, never the person's (learned:D-MK-3; owner, 30 Dec): Strand
   ticks the episode it plays as it moves on to the next, at Next, so an episode left 7 seconds in was watched on their server, and its
   app then started it from the beginning. So a tick (PlayedItems, or a UserData saying Played) of a title this device's latest sitting
   of was heard in the last minute (DURING, as Trakt's side reads one: scrobble), when that sitting played too little to count by the
   rule Trakt's side already goes by (trakt.ts, brief and briefRun: under two minutes, under half of anything shorter than four), is
   answered here (204, as a clip's tick is: clipOwn) and goes nowhere: not to their server (nor so to MDBList), Trakt, Activity or the
   hub's record. The app moves on as it does after any answer it took. A tick with nothing playing (from a list or a title's page),
   or after a sitting that played more, goes on as ever. One read, for a tick only. */
const DURING = 60;
// 'brief': the tick ends such a play; 'during': it ends one that played more; 'none': nothing of the title on this device in that minute.
async function briefTick(env: Env, hub: string, seat: Seat, given: string, when: number): Promise<'brief' | 'during' | 'none'> {
  const item = canonical(given), sat = await env.DB.prepare(`SELECT s.parts, s.started, s.updated, s.follows, coalesce(p.duration, 0) AS duration FROM sittings s LEFT JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE s.hub = ?1 AND s.person = ?2 AND s.item = ?3 AND s.device = ?4 AND s.screen IN (?5, '') AND s.undone = 0 ORDER BY s.started DESC LIMIT 1`).bind(hub, seat.person, item, seat.on, seat.screen)
    .first<{parts: string | null; started: number; updated: number; follows: number; duration: number}>().catch(() => null);
  if (!sat || Math.floor(when / 1000) - sat.updated > DURING) return 'none';
  return await briefRun(env, hub, seat.person, item, sat, sat.duration) ? 'brief' : 'during';
}
/* A tick of the episode an app is leaving (learned:D-MK-3, the sweep of 30 Dec): Strand ticks the episode it leaves as it opens the
   next, whether or not it ever reported playing it, so with nothing of it heard in the last half hour the tick comes with no sitting
   open (31 of the 48 ticks with nothing playing in the hub's history, all Strand). Measured on prod (29 Dec): the tick first, the next
   episode's skip markers and file within a second, its start 6 seconds after. So a tick of an episode with nothing of it playing on
   this device (briefTick 'none'), on a device on its show lately (onShowLately), is answered at once, as their server answers a tick
   (its UserData, ticked), and held up to LEAVE_AFTER: when this device started a later episode of the same show, or began reading its
   file, within that time either side of the tick, the tick left that episode, and goes on only if the hub heard more than too little of
   it in all (trakt.ts, tooLittle, the brief rule): every sitting of it together, and how long its file went on being read with nothing
   reported (the play Activity says "kept playing about N min without sending progress" of, rows.ts: read SILENT_READS times or more
   after its last report, or with no sitting around it). Strand on a Mac on 11 Dec stopped and ticked an episode 7 seconds in, went on
   reading its file for 43 minutes, then ticked it again as the next began: that second tick goes on. Nothing heard, or too little: it
   goes nowhere, as a brief tick (their server, and so MDBList, Trakt, Activity, the record). Otherwise it is the person's own tick: it
   goes to their server, and is noted as any tick (marked), once the wait is over. A film's tick, any tick while its episode plays, one
   from a device not on its show lately, and any tick while their server does not answer (tickAnswer) go on at once as ever. What this
   costs (mine, 30 Dec): such a tick reaches their server up to LEAVE_AFTER late, and a server that answers but then refuses the tick is
   no longer seen by the app (it is logged). */
const LEAVE_AFTER = 15_000;
/* Only where an app could be leaving it: this device played an episode of the show, or read one's file, in the last LEAVE_LATELY (a tick
   alone is no play). Any other tick, from a list on a device that has not been on the show lately, goes on at once as always (the owner,
   30 Dec: "Marking a title watched when it isn't playing still works as always"). Why 3 hours (prod, 18 Nov to 30 Dec, read 30 Dec): of
   Strand's 24 ticks that came with a later episode's start, how long since that device was last on the show: 16 under a minute, then
   3, 4, 7, 8, 9, 10, 26 and 76 minutes (a play the app went quiet on can run a whole episode), and one 31 hours (an episode only ever
   heard to start), which 3 hours lets go: a window long enough for that one would hold nearly every tick. */
const LEAVE_LATELY = 3 * 3600;
async function onShowLately(env: Env, hub: string, seat: Seat, item: string, when: number) {
  const {show} = showOf(item)!, of = "substr(replace(lower(item), '-', ''), 1, 18) = ?5", since = Math.floor(when / 1000) - LEAVE_LATELY;
  return !!await env.DB.prepare(`SELECT 1 FROM sittings WHERE hub = ?1 AND person = ?2 AND device = ?3 AND screen IN (?4, '') AND updated >= ?6 AND undone = 0 AND coalesce(parts, '') != 'marked' AND ${of}
    UNION ALL SELECT 1 FROM fetches WHERE hub = ?1 AND person = ?2 AND device = ?3 AND last >= ?6 AND ${of} LIMIT 1`).bind(hub, seat.person, seat.on, seat.screen, show, since).first().catch(() => null);
}
// An episode's show (the packed id's first nine bytes) and its place in it (season and number, the next four), as text that sorts.
export function showOf(id: string): {show: string; place: string} | null {
  const hex = id.replace(/-/g, '').toLowerCase();
  return /^a14[12][0-9a-f]{28}$/.test(hex) ? {show: hex.slice(0, 18), place: hex.slice(18, 26)} : null;
}
// The answer to a tick held (leftTick): their server's UserData for it, ticked. null when their server does not answer it: then the tick
// goes to their server as ever, so a server that is down is seen as down.
async function tickAnswer(seat: Seat, item: string, at: number) {
  const data = await fetch(`${seat.base}/Users/${seat.upId}/Items/${encodeURIComponent(item)}/UserData`, {headers: {accept: 'application/json', authorization: asPerson(seat)}})
    .then(answer => answer.ok ? answer.json() : null).catch(() => null) as Record<string, unknown> | null;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  return JSON.parse(swap(JSON.stringify({...data, Played: true, PlaybackPositionTicks: 0, PlayedPercentage: 100, LastPlayedDate: new Date(at).toISOString()}), [[seat.upId, seat.jf]])) as unknown;
}
async function leftTick(env: Env, hub: string, seat: Seat, given: string, at: number, wait: number, where: {place: string; net: string}, origin: string) {
  const item = canonical(given), {show, place} = showOf(item)!, from = Math.floor((at - wait) / 1000), to = Math.ceil((at + wait) / 1000);
  const later = "substr(replace(lower(item), '-', ''), 1, 18) = ?7 AND substr(replace(lower(item), '-', ''), 19, 8) > ?8";
  // (A tick alone is no start: a season ticked is a row a tick, all at once.)
  const next = () => env.DB.prepare(`SELECT 1 FROM sittings WHERE hub = ?1 AND person = ?2 AND device = ?3 AND screen IN (?4, '') AND started BETWEEN ?5 AND ?6 AND undone = 0 AND coalesce(parts, '') != 'marked' AND ${later}
    UNION ALL SELECT 1 FROM fetches WHERE hub = ?1 AND person = ?2 AND device = ?3 AND at BETWEEN ?5 AND ?6 AND ${later} LIMIT 1`).bind(hub, seat.person, seat.on, seat.screen, from, to, show, place).first();
  // Already started (the app said so before its tick): judged at once; else once the wait is over.
  if (await next() || (await pause(wait), await next())) {
    const [sat, read] = await env.DB.batch([
      env.DB.prepare('SELECT s.parts, s.started, s.updated, coalesce(p.duration, 0) AS duration FROM sittings s LEFT JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item WHERE s.hub = ? AND s.person = ? AND s.item = ? AND s.undone = 0').bind(hub, seat.person, item),
      env.DB.prepare(`SELECT coalesce(max(CASE WHEN f.asked = 0 AND f.after_reads >= ${SILENT_READS} THEN f.last - f.after_at WHEN f.asked = 0 AND NOT ${DOWNLOADED} AND f.reads >= ${SILENT_READS} AND ${UNHEARD} THEN f.last - f.at ELSE 0 END), 0) AS played
        FROM fetches f WHERE f.hub = ? AND f.person = ? AND f.item = ?`).bind(hub, seat.person, idOf(item))]);
    const sittings = sat.results as {parts: string | null; started: number; updated: number; duration: number}[], file = Number((read.results[0] as {played?: number} | undefined)?.played) || 0;
    const played = sittings.reduce((sum, one) => sum + (playedOf(one) ?? 0), 0) + file;
    if (tooLittle(played, sittings[0]?.duration ?? 0)) {console.log(JSON.stringify({tick: 'left', app: seat.app, heard: played ? 'little' : 'none'})); return;}
  }
  // Their server as an app's tick reaches it, signed in anew once if the kept sign-in is refused (as reach does for a request).
  const tick = (as: Seat) => fetch(`${as.base}/Users/${as.upId}/PlayedItems/${encodeURIComponent(given)}`, {method: 'POST', headers: {'content-type': 'application/json', authorization: asPerson(as)}}).catch(() => null);
  let live = seat, got = await tick(live);
  if (got?.status === 401) {
    const kept = await getSecret<Upstream>(env, hub, seat.person, seat.kind), fresh = kept ? await mint(env, hub, seat.person, seat.jf, kept, seat.kind) : null;
    if (fresh) {live = {...seat, up: fresh.AccessToken, upId: fresh.User.Id}; got = await tick(live);}
  }
  await got?.body?.cancel();
  if (!got?.ok) {console.error('left tick', got?.status ?? 'unreachable'); return;}
  await marked(env, hub, live, given, where, origin, at);
  await movedNow(env, hub, seat.person, Date.now());
}
/* A tick as watched from an app (PlayedItems). Apps offer it on an episode or a film, and also on a whole season or show ("Season
   Watched", "Up to Here Watched"); how they send those is not known, so both shapes are taken:
   - one tick per episode, in a burst: each is its own request, noted as any tick is (note, 'mark'), and with Trakt sync on each
     is one history add through the outbox, which sends a person's calls one at a time, a second apart.
   - one tick whose title is a Season or a Series: never one play of that title. Its episodes are asked of their server in one
     read (a season's own, or the whole show's) and each is noted as ticked, in two writes, with one history add for all of
     them when Trakt sync is on. More than EPISODES_MOST, or a show or season the server does not list episodes for:
     nothing is noted (their server still holds the ticks).
   An episode already finished here is left as it was, and so is one the hub itself ticked from Trakt (the `here` ledger): neither
   is new, and Trakt has both. Each episode noted keeps what Trakt knows it by and that Trakt was told (`ids`, `scrobbled`), as a
   single tick does, so a look at Trakt later never brings it back as something watched elsewhere. An episode un-ticked here
   afterwards stays un-ticked, and is un-watched on Trakt too (unmarked, below). */
// EPISODES_MOST: a tick or an un-mark is noted in a handful of writes whatever its size (and goes to Trakt as one add, or as removals
// that are queued: unmarked, below), so this only stops a listing no real show has from being worked through.
const EPISODES_MOST = 3000;
/* The episodes a tick (or an un-mark) on a Season or a Series stands for, asked of their server in one read: by season and number,
   each once; a season's takes only that season, whatever the server sent back. null for more than
   EPISODES_MOST, or for a show or season the server lists none for. `keep`: only the episodes it says yes to count (a
   tick "up to here", below), before the limit is applied. */
async function episodesOf(seat: Seat, item: string, about: About, what: 'mark' | 'unmark', keep: (episode: About) => boolean = () => true) {
  const type = about.Type, series = type === 'Series' ? item : String(about.SeriesId ?? ''), season = type === 'Season' ? about.IndexNumber : undefined;
  if (!/^[\w-]{1,80}$/.test(series) || (type === 'Season' && season == null)) return null;
  const listed = await fetch(`${seat.base}/Shows/${encodeURIComponent(series)}/Episodes?UserId=${encodeURIComponent(seat.upId)}${type === 'Season' ? `&SeasonId=${encodeURIComponent(item)}` : ''}`, {headers: {accept: 'application/json', authorization: asPerson(seat)}})
    .then(answer => answer.ok ? answer.json() : null).catch(() => null) as {Items?: About[]} | null;
  const taken = new Set<string>(), episodes = (listed?.Items ?? []).filter(episode => /^[\w-]{1,80}$/.test(episode.Id ?? '') && (episode.Type ?? 'Episode') === 'Episode' && Number.isInteger(episode.ParentIndexNumber) && Number.isInteger(episode.IndexNumber)
    && (season == null || episode.ParentIndexNumber === season) && keep(episode) && !taken.has(`${episode.ParentIndexNumber}:${episode.IndexNumber}`) && !!taken.add(`${episode.ParentIndexNumber}:${episode.IndexNumber}`));
  // Only how many is noted, never whose or what.
  if (!episodes.length || episodes.length > EPISODES_MOST) {if (episodes.length) console.error(what, 'too many episodes', episodes.length); return null;}
  return {series, season, episodes: episodes.map(episode => ({...episode, Id: canonical(episode.Id!)}))};
}
/* `upTo`: "Up to Here Watched" on an episode (AIOStreams' own /AIOStreams/PlayedUpTo, which their server answers): that episode and
   every one before it in its show, specials left out, as their server marks them. Taken as a tick on the show limited to those
   episodes: the same notes, the same limit, one history add. (On a special, only the special.) */
async function marked(env: Env, hub: string, seat: Seat, given: string, where: {place: string; net: string}, origin: string, when: number, upTo = false) {
  const item = canonical(given);
  const called = await calledBy(seat, item), type = called?.about.Type, which = called?.about, reach = upTo && type === 'Episode' && (which!.ParentIndexNumber ?? 0) >= 1 && which!.IndexNumber != null ? which!.ParentIndexNumber! * 10000 + which!.IndexNumber : 0;
  if (type !== 'Series' && type !== 'Season' && !reach) return note(env, hub, seat, 'mark', JSON.stringify({ItemId: item}), where, origin, when, called);
  const about = called!.about, whole = reach ? await episodesOf(seat, String(about.SeriesId ?? ''), {Type: 'Series'}, 'mark', episode => episode.ParentIndexNumber! >= 1 && episode.ParentIndexNumber! * 10000 + episode.IndexNumber! <= reach)
    : await episodesOf(seat, item, about, 'mark');
  if (!whole) return;
  const {series, season, episodes} = whole;
  const stamp = Math.floor(when / 1000), title = String((type === 'Series' ? about.Name : about.SeriesName) || episodes[0].SeriesName || about.Name || '').slice(0, 200), ids_ = JSON.stringify(episodes.map(episode => episode.Id));
  const had = await env.DB.prepare(`SELECT item, ${FINISHED} AS done, scrobbled FROM plays WHERE hub = ?1 AND person = ?2 AND item IN (SELECT value FROM json_each(?3))`).bind(hub, seat.person, ids_).all();
  const known = new Map((had.results as {item: string; done: number; scrobbled: string | null}[]).map(row => [row.item, row]));
  // Their Trakt, only with sync on (the seat says so, and deliver asks again): the show's ids, and what the hub ticked from Trakt.
  const ids = seat.scrobble ? traktIds((await aboutOf(seat, series))?.Items?.[0]?.ProviderIds) : {}, usable = !!(ids.tmdb || ids.imdb);
  const ticked = usable && ids.tmdb ? new Set((await env.DB.prepare("SELECT play FROM sent WHERE hub = ? AND person = ? AND place = 'here' AND play LIKE ?").bind(hub, seat.person, `i:show/${ids.tmdb}:%`).all<{play: string}>()).results.map(row => row.play)) : new Set<string>();
  const todo = episodes.filter(episode => {const row = known.get(episode.Id!); return !row?.done && !ticked.has(`i:show/${ids.tmdb}:${episode.ParentIndexNumber}:${episode.IndexNumber}`);});
  if (!todo.length) return;
  // One history add for every episode Trakt was not told of before, dated now, as a single tick is.
  const fresh = usable ? todo.filter(episode => !['watched', 'held-watched'].includes(known.get(episode.Id!)?.scrobbled ?? '')) : [], at = new Date().toISOString();
  const got = fresh.length ? await deliver(env, hub, seat.person, `marks:${series}:${reach ? `to:${reach}` : season ?? 'all'}`, {kind: 'mark', path: '/sync/history', body: historyOf(fresh.map(episode => ({kind: 'show' as const, ids, season: episode.ParentIndexNumber, episode: episode.IndexNumber, at})))}) : 'off';
  const told = new Set(got === 'off' ? [] : fresh.map(episode => episode.Id!)), art = /^[\w-]{1,80}$/.test(series) ? series : '';
  const rows = JSON.stringify(todo.map(episode => ({item: episode.Id, detail: `Season ${episode.ParentIndexNumber} · Episode ${episode.IndexNumber}`, length: Math.round(Number(episode.RunTimeTicks ?? 0) / 1e7),
    ...(told.has(episode.Id!) ? {ids: JSON.stringify({show: {ids}, episode: {season: episode.ParentIndexNumber!, number: episode.IndexNumber!}} satisfies Target), told: 1} : {})})));
  // Each as a single tick leaves it: at its end, not playing, with a line of its own on Activity (parts "marked").
  await env.DB.batch([env.DB.prepare(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, place, net, paused, since, parts, pauses, idle, ids, scrobbled, scrobbled_at, screen)
      SELECT ?1, ?2, json_extract(e.value, '$.item'), ?3, json_extract(e.value, '$.detail'), json_extract(e.value, '$.length'), json_extract(e.value, '$.length'), ?4, 0, ?5, ?6, ?7, ?8, 0, ?5, '0-0', 0, 0,
        json_extract(e.value, '$.ids'), CASE WHEN json_extract(e.value, '$.told') = 1 THEN 'watched' END, CASE WHEN json_extract(e.value, '$.told') = 1 THEN ?5 END, ?10 FROM json_each(?9) e WHERE true
      ON CONFLICT (hub, person, item) DO UPDATE SET position = CASE WHEN plays.over > 0 THEN plays.over WHEN plays.duration > 0 THEN plays.duration ELSE excluded.position END, playing = 0, paused = 0, since = excluded.since, device = excluded.device, screen = excluded.screen, updated = excluded.updated, place = excluded.place, net = excluded.net,
        ids = coalesce(excluded.ids, plays.ids), scrobbled = coalesce(excluded.scrobbled, plays.scrobbled), scrobbled_at = coalesce(excluded.scrobbled_at, plays.scrobbled_at), unwatched = 0`).bind(hub, seat.person, title, seat.on, stamp, art, where.place, where.net, rows, seat.screen),
    env.DB.prepare(`INSERT OR IGNORE INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, place, net, parts, screen)
      SELECT ?1, ?2, json_extract(e.value, '$.item'), ?3, ?4, json_extract(e.value, '$.length'), 0, 0, ?3, ?3, ?5, ?6, 'marked', ?8 FROM json_each(?7) e`).bind(hub, seat.person, stamp, seat.on, where.place, where.net, rows, seat.screen)]);
  if (got === 'kept') await soon(env, hub, seat.person);
}
/* A title marked unwatched in an app: the tick taken away (DELETE PlayedItems), once their own server took it. Three things follow,
   all by hub and person:
   - The hub's own record stops counting it as watched, sync or no sync (`plays.unwatched`, migration 0032): Recently Watched, the
     earlier plays offered for Trakt and For you leave it out, and a finish of it counts afresh.
   - Activity shows what happened, and an undo leaves no trace of what it undid: a tick of it made here goes from Activity (a
     sitting that was only a tick is deleted; one that was a play loses the tick and keeps what was played). Where it was
     really played here, the un-mark is a quiet line of its own ("marked unwatched", with the device and time: a sitting with
     `undone` 1), once for each time it was played and then un-marked. Nothing played and nothing ticked here (watched elsewhere):
     a line of its own, "marked unwatched", with the app's lines (noteLine, what 'unwatch').
   - It is noted as un-marked, with when (carry.ts, unmark), so no pass ever ticks it back from Trakt's or MDBList's older history;
     watched again later, it is copied like anything new.
   - With their Trakt sync on, the title's plays are taken off their Trakt history, through the outbox like a tick ('unwatch').
     Trakt takes every play of the title or episode away, not only the latest (its /sync/history/remove).
     One case takes away a single play instead: the latest thing here for a film or an episode was a tick the hub itself sent
     to Trakt (never a play, never a whole season or show). Undoing that tick removes only the play it added, so a play Trakt
     had from before stays: the hub reads that title's kind of history around the moment it sent the tick, finds the play by
     the title's ids and that moment, and sends its history id alone (`ids` in the removal). That read and removal are one
     call in the outbox ('untick': trakt.ts, undo), so when Trakt does not answer the read it is tried again like any other
     write, and dropped like one when sync goes off. A tick still waiting to be sent is simply dropped. When Trakt answers
     and has no play at that moment, nothing is removed and it is not tried again, and their page says so under What was
     synced. Only if the outbox lets the call go after a week of Trakt not answering does their page say that, once; until
     then nothing is said. Not covered: an episode ticked as part
     of a whole season or show whose one history add is still waiting to be sent when it is un-ticked; that add then goes
     out with the episode in it. Each episode is named
     by its show's ids, its season and its number, and nothing is ever sent without them: a show alone would take every episode
     off, a season alone that whole season.
   THE ONLY PLACE the hub takes a play off someone's Trakt: in answer to their own app's DELETE passing through here (and, for a play
   counted for them while watching together, their own Not me: notMe, below, which takes that one play). Never from
   comparing histories, the cron, a sync pass, the switch going off, a disconnect or a removal; the hub itself never un-marks
   anything on anyone's server, but for what a watch session wrote there, on their own Not me (notMe, putBack). With sync off nothing is sent or kept (deliver asks the database), and one still waiting when
   sync goes off is dropped (trakt.ts, stopSending). Un-watching on Trakt's side is not looked for: it would take comparing
   whole histories.
   A Season or a Series un-marked is each of its episodes, as a tick is (episodesOf), however many there are. Here, every
   episode is noted as un-marked at once, in the same few writes whatever the count, so all of them stay unwatched and none is
   brought back while Trakt still lists it. On Trakt, one removal carries up to UNWATCH_EACH episodes (Trakt's
   /sync/history/remove takes many in a call): a show or season of that many or fewer is one removal, sent as it happens; a
   bigger one is several, all kept in the outbox at once (trakt.ts, queue: the first couple tried there and then, the rest by
   the cron, a few each run), each tried again and let go after a week like any other call. With sync off none is kept.
   A burst of single un-marks is a removal each, sent one at a time by the outbox, a second apart.
   A title Trakt's ids cannot be had for (no TMDB or IMDb id on their server) only stops counting here. */
const UNWATCH_EACH = 60, REMOVE = '/sync/history/remove';
const PLAYED = /^\/(?:users\/[^/]+\/playeditems|userplayeditems)\/([\w-]{1,80})$/i, UP_TO = /^\/aiostreams\/playedupto\/([\w-]{1,80})$/i;
/* Titles and episodes as Trakt takes a removal: films by their ids, episodes under their show by season and number, each once. */
function removal(targets: Target[]) {
  const movies = targets.flatMap(target => 'movie' in target ? [{ids: target.movie.ids}] : []), shows = new Map<string, {ids: {tmdb?: number; imdb?: string}; seasons: Map<number, Set<number>>}>();
  for (const target of targets) {
    if (!('show' in target)) continue;
    const name = JSON.stringify(target.show.ids), show = shows.get(name) ?? {ids: target.show.ids, seasons: new Map<number, Set<number>>()}; shows.set(name, show);
    show.seasons.set(target.episode.season, (show.seasons.get(target.episode.season) ?? new Set<number>()).add(target.episode.number));
  }
  return {...(movies.length ? {movies} : {}), ...(shows.size ? {shows: [...shows.values()].map(show => ({ids: show.ids, seasons: [...show.seasons].map(([number, episodes]) => ({number, episodes: [...episodes].map(episode => ({number: episode}))}))}))} : {})};
}
const keyOf = (target: Target) => 'movie' in target ? (target.movie.ids.tmdb ? whereKey('movie', target.movie.ids.tmdb) : '') : target.show.ids.tmdb ? whereKey('show', target.show.ids.tmdb, target.episode.season, target.episode.number) : '';
async function unmarked(env: Env, hub: string, seat: Seat, given: string, when = Date.now(), where = {place: '', net: ''}) {
  const item = canonical(given);
  // With the title: what Trakt was last told of it and when, and the latest thing here for it (a tick alone is parts "marked"). (`+`:
  // by the key, the title's own sittings, never the hub's newest first until one is this title: tests/plans.mjs.)
  const at = now(), row = await env.DB.prepare(`SELECT title, detail, art, ids, scrobbled, scrobbled_at, (SELECT s.parts || '@' || s.updated FROM sittings s WHERE s.hub = plays.hub AND s.person = plays.person AND s.item = plays.item AND s.undone = 0 ORDER BY +s.updated DESC LIMIT 1) AS last
    FROM plays WHERE hub = ? AND person = ? AND item = ?`).bind(hub, seat.person, item).first<{title: string; detail: string; art: string; ids: string | null; scrobbled: string | null; scrobbled_at: number | null; last: string | null}>();
  // A tick the hub sent to Trakt and nothing since: the latest sitting is that tick alone, made as Trakt was told (within a minute).
  // `tick`: when the tick was made here, which is the moment its play on Trakt is dated (the call is made up as the tick is noted).
  const [lastParts, lastAt] = (row?.last ?? '').split('@'), tick = row?.scrobbled === 'watched' && !!row.scrobbled_at && lastParts === 'marked' && Math.abs(Number(lastAt) - row.scrobbled_at) <= 60 ? Number(lastAt) : 0;
  // A title with a play here is a film or an episode; anything else is asked of their server.
  const called = row ? null : await calledBy(seat, item), type = called?.about.Type;
  let items = [item], targets: Target[] = [], title = row?.title ?? called?.title ?? '', detail = row?.detail ?? called?.detail ?? '', art = row?.art ?? called?.art ?? '';
  if (type === 'Series' || type === 'Season') {
    const whole = await episodesOf(seat, item, called!.about, 'unmark');
    if (!whole) return;
    const ids = traktIds((await aboutOf(seat, whole.series))?.Items?.[0]?.ProviderIds);
    items = whole.episodes.map(episode => episode.Id!); art = whole.series;
    if (ids.tmdb || ids.imdb) targets = whole.episodes.map(episode => ({show: {ids}, episode: {season: episode.ParentIndexNumber!, number: episode.IndexNumber!}}));
    title = String((type === 'Series' ? called!.about.Name : called!.about.SeriesName) || whole.episodes[0].SeriesName || called!.about.Name || '').slice(0, 200); detail = type === 'Season' ? `Season ${whole.season}` : 'Every episode';
  } else {
    if (!row && !called) return;
    // What Trakt knows it by: kept with the play, else asked of their server as scrobbling asks.
    const kept = row?.ids ?? await idsOf(env, hub, seat, item);
    try {if (kept) targets = [JSON.parse(kept) as Target];} catch {targets = [];}
  }
  const keys = targets.map(keyOf).filter(Boolean), list = JSON.stringify(items);
  // Nothing of it ever played or ticked here (watched elsewhere): a line of its own on Activity, "marked unwatched", like a drop's.
  if (title && !await env.DB.prepare('SELECT 1 FROM sittings WHERE hub = ?1 AND person = ?2 AND item IN (SELECT value FROM json_each(?3)) LIMIT 1').bind(hub, seat.person, list).first())
    await noteLine(env, hub, seat, {item: idOf(item), what: 'unwatch', off: false, title, detail, art: /^[\w-]{1,80}$/.test(art) ? art : '', kind: type ?? ''}, when, where);
  // Here first: not watched any more, Trakt no longer counted as told of it (so a tick straight after is sent), and the note
  // that holds its older plays back.
  await env.DB.batch([env.DB.prepare('UPDATE plays SET unwatched = ?1, scrobbled = NULL WHERE hub = ?2 AND person = ?3 AND item IN (SELECT value FROM json_each(?4))').bind(at, hub, seat.person, list), ...(keys.length ? unmark(env, hub, seat.person, keys, at) : []),
    // Activity (above): the ticks go, then each title with a play since it was last un-marked gets its line.
    env.DB.prepare("DELETE FROM sittings WHERE hub = ?1 AND person = ?2 AND parts = 'marked' AND item IN (SELECT value FROM json_each(?3))").bind(hub, seat.person, list),
    env.DB.prepare("UPDATE sittings SET parts = trim(replace(parts, 'marked', '')) WHERE hub = ?1 AND person = ?2 AND undone = 0 AND parts LIKE '%marked%' AND item IN (SELECT value FROM json_each(?3))").bind(hub, seat.person, list),
    env.DB.prepare(`INSERT OR IGNORE INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, undone)
      SELECT ?1, ?2, e.value, ?3, ?4, 0, 0, 0, ?3, ?3, '', 1 FROM json_each(?5) e WHERE EXISTS (SELECT 1 FROM sittings s WHERE s.hub = ?1 AND s.person = ?2 AND s.item = e.value AND s.undone = 0
        AND s.updated > coalesce((SELECT max(u.started) FROM sittings u WHERE u.hub = ?1 AND u.person = ?2 AND u.item = e.value AND u.undone = 1), 0))`).bind(hub, seat.person, at, seat.on, list)]);
  const ended = art || item; ends.delete(`${hub}/${seat.person}/${ended}`);
  await unfinished(env, hub, seat.person, ended);
  if (!targets.length) return;
  // A tick made here, undone: only the play it added leaves Trakt (see above). Only with their sync on, asked before anything else.
  const single = !!tick && targets.length === 1, key = `${keys[0] || item}${items.length > 1 ? `:${detail}` : ''}@${at}`;
  if (single) {
    if (!(await env.DB.prepare('SELECT matching FROM sync WHERE hub = ? AND person = ?').bind(hub, seat.person).first<{matching: number}>())?.matching) return;
    // Still waiting to be sent: dropped, and Trakt never hears of it.
    if ((await env.DB.prepare("DELETE FROM trakt_outbox WHERE hub = ? AND person = ? AND item = ? AND kind = 'mark'").bind(hub, seat.person, item).run()).meta.changes) return;
  }
  // Their Trakt, only with sync on: deliver asks, each time. Kept under a key of its own, never a play's id.
  // 'untick': the play is found on Trakt and removed alone as the call is delivered, and tried again if Trakt does not answer;
  // what their page says of it is written there, once it is known (trakt.ts, undo). 'unwatch': every play of each title.
  const to = REMOVE, call: Call = single ? {kind: 'untick', path: to, body: {find: targets[0], tick, note: {key, title: title || 'Untitled', detail}} satisfies Undo} : {kind: 'unwatch', path: to, body: removal(targets)};
  // More episodes than one removal carries: a removal for each UNWATCH_EACH of them, kept together and sent over the next runs.
  const many = targets.length > UNWATCH_EACH, lots = many ? Array.from({length: Math.ceil(targets.length / UNWATCH_EACH)}, (_, n) => targets.slice(n * UNWATCH_EACH, (n + 1) * UNWATCH_EACH)) : [];
  const got = many ? await queue(env, hub, seat.person, 'unwatch', to, lots.map((lot, n) => ({item: `unwatch:${item}:${n + 1}`, body: removal(lot)}))) : await deliver(env, hub, seat.person, `${call.kind}:${item}`, call);
  if (got === 'off') return;
  if (single) {if (got === 'kept') await soon(env, hub, seat.person); return;}
  // Listed under What was synced, and Recently Watched (Trakt's history, kept a few minutes) is read again (rows.ts, pageDue: marked
  // due, never deleted).
  const again = marks(env, 'played', {hub, person: seat.person, page: 'history', stamp: false});
  await env.DB.batch([...remember(env, hub, seat.person, 'trakt', [{key: `r:${key}`, title: title || 'Untitled', detail}]), ...again]);
  // (Queued removals are the cron's from here: trying them all now would be more than one run may do.)
  if (got === 'kept') {if (!many) await soon(env, hub, seat.person); await env.DB.batch(again);}
}
interface About {Id?: string; Name?: string; Type?: string; SeriesName?: string; ParentIndexNumber?: number; IndexNumber?: number; RunTimeTicks?: number; SeriesId?: string}
type Called = NonNullable<Awaited<ReturnType<typeof calledBy>>>;
/* What a title is called, asked of the person's own server as them: its name (the show's, for an episode), which episode or
   "Movie", and the id its picture is under. null when the server does not say. */
async function calledBy(seat: Seat, item: string) {
  const about = await fetch(`${seat.base}/Users/${seat.upId}/Items/${encodeURIComponent(item)}`, {headers: {accept: 'application/json', authorization: asPerson(seat)}}).then(answer => answer.status === 200 ? answer.json() : null).catch(() => null) as About | null;
  if (!about?.Name) return null;
  const episode = about.Type === 'Episode', title = (episode ? about.SeriesName : '') || about.Name, pictured = String((episode && about.SeriesId) || item), art = /^[\w-]{1,80}$/.test(pictured) ? pictured : '';
  const detail = episode ? [about.ParentIndexNumber != null ? `Season ${about.ParentIndexNumber}` : '', about.IndexNumber != null ? `Episode ${about.IndexNumber}` : about.Name].filter(Boolean).join(' · ') : 'Movie';
  return {about, title, detail, art};
}
/* What a title was called when its file was noted (fetched, below, asks once): for a play its server would not name when it was
   reported (note). null when none was. */
async function namedBefore(env: Env, hub: string, person: string, item: string) {
  // (`+last`: by the key, the title's own downloads, never the hub's newest first until one is this title: tests/plans.mjs.)
  const row = await env.DB.prepare("SELECT title, detail, art FROM fetches WHERE hub = ? AND person = ? AND item = ? AND title IS NOT NULL AND title != '' ORDER BY +last DESC LIMIT 1").bind(hub, person, idOf(item)).first<{title: string; detail: string | null; art: string | null}>().catch(() => null);
  return row ? {about: {} as About, title: row.title, detail: row.detail ?? '', art: row.art ?? ''} : null;
}
/* A title's file asked for by an app (migration 0028): noted per person, title and device, in the background. Every play asks for
   the file as well, and so does a player getting a title ready to play (Strand, as the episode before it ends) or carrying on
   from the middle; which fetches were downloads, or plays the app did not report, is worked out when Activity is read (rows.ts,
   interestRule), from whether a sitting goes with it and from how the file was read (migrations 0045, 0130). Each read is a request here
   (answered with a 302 to the file), so the reads are counted (`reads`), and a read that asks for the file plainly, as a download does,
   is noted (`bare`: see plainly and SEEK_WITHIN). How apps read a file: Strand opening a title, learned:L-DL-02; getting the next
   episode ready, learned:L-DL-03; playing, mid-file in reconnects, learned:L-DL-04; Odin and Nuvio, learned:L-DL-07, L-DL-11; a Strand
   download, one plain read, learned:L-DL-01; a Streamyfin download, one `/Download`, learned:L-DL-06; what a read shows the hub,
   learned:L-DL-09. `asked`: the app used the download address itself.
   Writes are held down (NOTED_READS): once a fetch was asked for at the download address or has
   NOTED_READS reads, a read within ten minutes of the last one this copy noted is not noted again (so `last` may lag the last read
   by up to ten minutes); until then each read is one write. A limit on writes, not a rule: how many reads a fetch took says nothing
   of what it was (learned:D-DL-1). The title's name is asked for once.
   How far the file was read (migration 0047): the furthest byte any read asked for (`furthest`, see reachOf), and the file's size
   as the app was told it (`size`, from the version record: offered), so Activity can tell a download that finished from one that
   stopped partway. Both come from what passes through here; the hub never reads the file, nor asks anyone its size. Within those
   ten minutes a read that gets further is still noted, though only once it passes another twentieth of the file or two minutes after
   the last one this copy noted (FOLLOW), so a download that runs on is not taken for one that stopped. `played`: the version the app
   asked for, as
   the version record knows it (versionNamed, turned as the request came in: the one its MediaSourceId names, else the server's first);
   the version in brief (`version`, versionOf) and where it comes from (`source`, sourceWord) are kept from it as a sitting keeps them,
   for Activity.
   The title's name is asked for once at a time (`naming`), held NAMING at most, should the request asking be cut off (learned:L-CF-03). */
const NOTED_READS = 10;
/* A command-line tool, by its user agent (curl, xh, HTTPie, Wget): someone trying the hub by hand with a person's sign-in (checking it,
   say), never one of that person's apps. Each of its requests counts toward their limit and the hub's budget as any request
   does (learned:D-CO-6), but its file reads and opens are not noted (fetched, opened), so it is never a download,
   a play, interest or a line on Activity (learned:D-DL-3: a probe's read of a whole file, 29 Dec, was "started a download"). */
const BY_HAND = /^(?:curl|xh|httpie|wget2?)\//i;
const FETCH = /^\/(?:videos\/([\w-]{1,80})\/stream(?:\.\w{1,8})?|items\/([\w-]{1,80})\/(?:download|file))$/, naming = new Map<string, number>(), NAMING = 60_000, SAME_FETCH = 1800, FOLLOW = 120;
const fetchedAt = new Map<string, {at: number; furthest: number | null; size: number | null; wrote: number}>();
/* A read that asks for the file plainly, as a download does: no Range at all, and no Icy-MetaData (a media player's ask for a stream's
   titles as it plays, which ExoPlayer and ffmpeg send as they open a file, learned:L-DL-11). Any Range is a player's or a part's: a
   browser's video asks `bytes=0-`, ffmpeg and mpv too, and every player's peek and seek names its bytes. A download wants the whole
   file, from its start to its end, and asks for it so (learned:L-DL-01). */
const plainly = (headers: Headers) => headers.get('range') == null && headers.get('icy-metadata') == null;
/* A plain read that a read with a Range comes within this long of (after it, or just before) was a player's: ExoPlayer opens a file
   with no Range, then reads its index with a Range 0.7 to 13.2 s later (learned:L-DL-11; it sends Icy-MetaData too, but a player that
   did not would still seek). A download asks once and goes on from where it was sent; one picked up later (a pause, a dropped line)
   asks again from where it stopped, with a Range, minutes after, and stays a download. */
const SEEK_WITHIN = 60;
/* A read's shape, for the log line each fetch's first SHAPES_LOGGED reads make (fetched): `plain`, `icy` (no Range, a player's
   Icy-MetaData), `from0` (`bytes=0-`), `peek` (`bytes=0-N`), `mid` (`bytes=N-`), `part` (`bytes=N-M`), `suffix` (`bytes=-N`), or
   `other`; and the user agent's first word ("OdinApp", "okhttp", "Mozilla"). */
const SHAPES_LOGGED = 3;
function askOf(headers: Headers) {
  const range = headers.get('range');
  if (range == null) return headers.get('icy-metadata') == null ? 'plain' : 'icy';
  const part = /^bytes=(\d*)-(\d*)$/i.exec(range.replace(/\s+/g, ''));
  return !part ? 'other' : part[1] === '' ? 'suffix' : Number(part[1]) === 0 ? (part[2] === '' ? 'from0' : 'peek') : part[2] === '' ? 'mid' : 'part';
}
const agentWord = (headers: Headers) => (/^[^\s/;()]{1,40}/.exec(headers.get('user-agent') ?? '')?.[0] ?? '');
/* How far one read reaches into the file: its range's end, or for an open-ended one (`bytes=N-`, or no Range at all) its start,
   `open` as how far it really went is not known. Several ranges at once: the furthest of them. A suffix (`bytes=-N`, the last N
   bytes) or anything unreadable says nothing (reach 0). */
function reachOf(range: string | null): {reach: number; open: boolean} {
  if (range == null) return {reach: 0, open: true};
  const spec = /^bytes=(.+)$/i.exec(range.replace(/\s+/g, '')), best = {reach: 0, open: false};
  for (const part of spec ? spec[1].split(',') : []) {
    const got = /^(\d{1,15})-(\d{0,15})$/.exec(part); if (!got) continue;
    const reach = Number(got[2] === '' ? got[1] : got[2]), open = got[2] === '';
    if (reach > best.reach || (reach === best.reach && open)) Object.assign(best, {reach, open});
  }
  return best;
}
/* An id as fetches keep it: lower case, no dashes. A version's id goes in a JSON path (asTitle), so only letters, digits and _. */
// (A title's id in its one form, learned:L-AM-07: here.ts, canonical.)
const idOf = (id: string) => canonical(id).toLowerCase().replace(/-/g, '');
const sourceOf = (id: string) => /^\w{1,80}$/.test(idOf(id)) ? idOf(id) : '';
/* When a title last had a play report from this person, on any device (its latest sitting's last report; a tick alone is no report),
   as SQL over the three parameters named: by the index sittings_title (migration 0081), so it reads that title's sittings alone
   (`+s.updated`: a bare max() would walk the hub's sittings newest first, by sittings_recent, until one is this title: tests/plans.mjs). */
const lastReport = (hub: string, person: string, item: string) => `(SELECT max(+s.updated) FROM sittings s WHERE s.hub = ${hub} AND s.person = ${person} AND CAST(replace(lower(s.item), '-', '') AS TEXT) = CAST(${item} AS TEXT) AND s.undone = 0 AND coalesce(s.parts, '') <> 'marked')`;
async function fetched(env: Env, hub: string, seat: Seat, id: string, asked: boolean, when: number, where: {place: string; net: string}, headers: Headers, played: Promise<Played>) {
  const item = idOf(id), key = `${hub}/${seat.person}/${item}/${seat.on}/${asked ? 1 : 0}`, stamp = Math.floor(when / 1000), range = headers.get('range'), plain = plainly(headers), {reach, open} = reachOf(range);
  const known = fetchedAt.get(key);
  if (known && Math.abs(stamp - known.at) < 600) {
    // Held down (NOTED_READS): only a read that gets further is noted, and only while its size says how far that is.
    if (known.furthest == null || !known.size || reach <= known.furthest) return;
    const step = known.size / 20;
    if (Math.floor(reach / step) === Math.floor(known.furthest / step) && stamp - known.wrote < FOLLOW) return;
    Object.assign(known, {furthest: reach, wrote: stamp});
    const reported = lastReport('?4', '?5', '?6');
    await env.DB.prepare(`UPDATE fetches SET open = CASE WHEN ?1 > furthest THEN ?2 ELSE open END, furthest = max(furthest, ?1), last = max(last, ?3),
      after_at = CASE WHEN ${reported} >= at - 600 AND ?3 > ${reported} THEN CASE WHEN after_at > ${reported} THEN after_at ELSE ?3 END ELSE 0 END,
      after_reads = CASE WHEN ${reported} >= at - 600 AND ?3 > ${reported} THEN CASE WHEN after_at > ${reported} THEN after_reads + 1 ELSE 1 END ELSE 0 END
      WHERE hub = ?4 AND person = ?5 AND item = ?6 AND device = ?7 AND furthest IS NOT NULL`)
      .bind(reach, open ? 1 : 0, stamp, hub, seat.person, item, seat.on).run();
    return;
  }
  // Where it was fetched from (migration 0039), as a play keeps it: the place and network of the fetch that began it. A fetch from
  // before reads were counted (`reads` 0) is left uncounted to its end, so it keeps the rule it began under; one from before how
  // far it was read was noted (`furthest` NULL) likewise. The size is the version asked for, else the server's first or the title's
  // only version, as the app was last told them (offered); one not known as the fetch began is taken from the next read that finds it.
  // Reads after the title's last report (migration 0094; rows.ts, PLAYED_ON): counted from the first read since that report, while it
  // came within this fetch; a report since starts them again, and a read before one, or with none in the fetch, sets them to none.
  // Its plain read (`bare`, migration 0130): the first, when no read with a Range came within SEEK_WITHIN before it (this fetch's last
  // read or open, then, was long enough ago) and none comes within SEEK_WITHIN after; a read with a Range after that is a download picked up
  // again and leaves it. One from before `bare` (NULL) keeps NULL until rows.ts's keepBare gives it its value.
  const fresh = `(excluded.at - fetches.last > ${SAME_FETCH} OR fetches.at = 0)`, reported = lastReport('?1', '?2', '?3');
  const after = `${reported} >= CASE WHEN ${fresh} THEN excluded.at ELSE fetches.at END - 600 AND excluded.last > ${reported}`, still = `NOT ${fresh} AND fetches.after_at > ${reported}`;
  const said = (await played).known;
  const row = await env.DB.prepare(`INSERT INTO fetches (hub, person, item, device, at, last, asked, place, net, reads, bare, furthest, open, size, version, source, after_at, after_reads) VALUES (?1, ?2, ?3, ?4, ?5, ?5, ?6, ?7, ?8, 1, ?9, ?10, ?11,
    ?12, ?13, ?14, CASE WHEN ${reported} >= ?5 - 600 AND ?5 > ${reported} THEN ?5 ELSE 0 END, CASE WHEN ${reported} >= ?5 - 600 AND ?5 > ${reported} THEN 1 ELSE 0 END) ON CONFLICT (hub, person, item, device) DO UPDATE SET
    after_at = CASE WHEN ${after} THEN CASE WHEN ${still} THEN fetches.after_at ELSE excluded.last END ELSE 0 END,
    after_reads = CASE WHEN ${after} THEN CASE WHEN ${still} THEN fetches.after_reads + 1 ELSE 1 END ELSE 0 END,
    version = CASE WHEN ${fresh} THEN excluded.version ELSE coalesce(fetches.version, excluded.version) END, source = CASE WHEN ${fresh} THEN excluded.source ELSE coalesce(fetches.source, excluded.source) END,
    place = CASE WHEN ${fresh} THEN excluded.place ELSE fetches.place END, net = CASE WHEN ${fresh} THEN excluded.net ELSE fetches.net END,
    at = CASE WHEN ${fresh} THEN excluded.at ELSE fetches.at END, asked = CASE WHEN ${fresh} THEN excluded.asked ELSE max(fetches.asked, excluded.asked) END,
    reads = CASE WHEN ${fresh} THEN 1 WHEN fetches.reads = 0 THEN 0 ELSE fetches.reads + 1 END,
    bare = CASE WHEN ${fresh} THEN excluded.bare WHEN fetches.bare IS NULL THEN NULL
      WHEN excluded.bare > 0 THEN CASE WHEN fetches.bare > 0 THEN fetches.bare WHEN excluded.last - fetches.last > ${SEEK_WITHIN} THEN excluded.bare ELSE 0 END
      WHEN fetches.bare > 0 AND excluded.last - fetches.bare <= ${SEEK_WITHIN} THEN 0 ELSE fetches.bare END,
    open = CASE WHEN ${fresh} THEN excluded.open WHEN fetches.furthest IS NULL THEN fetches.open WHEN excluded.furthest > fetches.furthest THEN excluded.open WHEN excluded.furthest = fetches.furthest THEN max(fetches.open, excluded.open) ELSE fetches.open END,
    furthest = CASE WHEN ${fresh} THEN excluded.furthest WHEN fetches.furthest IS NULL THEN NULL ELSE max(fetches.furthest, excluded.furthest) END,
    size = CASE WHEN ${fresh} THEN excluded.size WHEN fetches.furthest IS NULL THEN fetches.size ELSE coalesce(fetches.size, excluded.size) END,
    last = max(fetches.last, excluded.last) RETURNING title, asked, reads, furthest, size`)
    .bind(hub, seat.person, item, seat.on, stamp, asked ? 1 : 0, where.place, where.net, plain ? stamp : 0, reach, open ? 1 : 0, said?.s ?? null, said?.d ?? null, said?.w ?? null).first<{title: string | null; asked: number; reads: number; furthest: number | null; size: number | null}>();
  // How each app asks for a file, as it asks (learned:L-DL-11): the app, and the read's shape, nothing of whose or which. Read back from
  // the logs when an entry is checked again, or an app is new.
  if (row && row.reads > 0 && row.reads <= SHAPES_LOGGED) console.log(JSON.stringify({fileRead: {app: seat.app, n: row.reads, asked: !!asked, ask: askOf(headers), agent: agentWord(headers)}}));
  // Asked for at the download address, read NOTED_READS times, or from before reads were counted: the next ten minutes of reads go
  // unnoted, but for how far they get (above). A plain read is not held so: a read with a Range soon after it must be noted (bare).
  if (row && (row.asked || row.reads === 0 || row.reads >= NOTED_READS)) {if (fetchedAt.size > 5000) fetchedAt.clear(); fetchedAt.set(key, {at: stamp, furthest: row.furthest, size: row.size, wrote: stamp});}
  const named = `${hub}/${seat.person}/${item}/${seat.on}`;
  if (!row || row.title || (naming.get(named) ?? 0) > Date.now()) return;
  if (naming.size > 5000) naming.clear(); naming.set(named, Date.now() + NAMING);
  try {
    const called = await calledBy(seat, id);
    if (called) await env.DB.prepare('UPDATE fetches SET title = ?, detail = ?, art = ? WHERE hub = ? AND person = ? AND item = ? AND device = ?').bind(called.title.slice(0, 200), called.detail.slice(0, 120), called.art, hub, seat.person, item, seat.on).run();
  } finally {naming.delete(named);}
}
/* The version record (versions, migrations/0114; learned:D-VR-2): what is known of each version a person was offered of a title, one
   row a person and title, by hub, each version under its own stable id: AIOMetadata's `aiostreams.id` (an md5 of the service with the
   torrent and file, the nzb or the release key, else of the file's name and size: 4.3.2, streams.ts, mediaSourceIdFor), the same
   whatever Id the app is shown for it, else the server's Id. Every id an app names a version by is turned to it once, as the request
   comes in (versionNamed), and everything after it goes by that id: the sitting and the download that play it (note, fetched), what
   Activity says of them, the address kept for it (keepStreams). Filled from the two answers the hub already sees: the server's answer
   to the app (PlaybackInfo, MediaSources or a title's details) says each version's resolution (its video track's width and height),
   size, length and the subtitle it starts with for them (subtitlePick, as the app was given it); AIOStreams' answer passing through on
   its way to their server (streams.ts, heardOf) says where it comes from, joined by its address (Path), of which only a hash is looked
   up (heardAt). Nothing of a label is read (people write their own label formats), nor a file's name; no address is kept.
   Each entry (Known): `d` the version in brief (versionOf), `s` its size in bytes, `r` its length in seconds (RunTimeTicks: AIOMetadata
   gives the file's own when the stream addon reported one, else the listing's, learned:L-MK-02), `u` the subtitle said, `l` the languages its audio tracks
   name, in the file's order ('und' for one that names none: a dub with one track is ["eng"]; learned:D-AU-3), `w` where it
   comes from in one word (sourceWord: the addon that found it), `by` the service's id, `a` the addon's name, `k` its type, `f` when it was first offered. `ids`:
   a server Id an app may name that is not the version's own (AIOMetadata gives the title's id to its first version: withDefaultSourceId),
   to it; `t` the title's id as the app asked (asTitle); `one` the version, when the latest answer held one alone. Merged into what was
   there (a version offered once stays, with its first `f`); written only when the answer says something this copy has not written in
   the last hour; gone after 30 days (forget.ts, VERSIONS_KEEP). One write a title opened, as the sizes kept before it took. */
export const VERSIONS_KEEP = 30 * 86400;
interface Known {d?: string; s?: number; r?: number; u?: string; l?: string[]; w?: string; by?: string; a?: string; k?: string; f?: number}
interface Offered {v?: Record<string, Known>; ids?: Record<string, string>; t?: string; one?: string}
const offeredAt = new Map<string, {items: string; at: number}>();
/* A version in brief, for Activity: its resolution and its size ("1080p · 12.4 GB", "2160p", "3.1 GB"). The resolution from its
   video track's width and height (a wide film 1920x800 is 1080p), else the one AIOStreams read from the file's name (`read`: its
   parsedFile, streams.ts, heardOf); never anything of the label, and never its file's name or address. '' when neither is known. */
export function versionOf(source: {Size?: unknown; MediaStreams?: unknown}, read = ''): string {
  const video = Array.isArray(source.MediaStreams) ? (source.MediaStreams as {Type?: unknown; Width?: unknown; Height?: unknown}[]).find(stream => stream?.Type === 'Video') : undefined;
  const w = Number(video?.Width) || 0, h = Number(video?.Height) || 0;
  const sharp = w >= 3200 || h >= 1800 ? '2160p' : w >= 2400 || h >= 1300 ? '1440p' : w >= 1700 || h >= 1000 ? '1080p' : w >= 1200 || h >= 700 ? '720p' : h > 0 ? 'SD' : read;
  const size = Number(source.Size), weight = Number.isSafeInteger(size) && size > 0 ? size >= 1e9 ? `${(size / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(size / 1e6))} MB` : '';
  return [sharp, weight].filter(Boolean).join(' · ');
}
/* AIOStreams' services by their ids, named as AIOStreams names them (v2.38.1, utils/constants.ts, SERVICE_DETAILS); one not here is
   said by its id as AIOStreams gave it. */
const SERVICE_NAMES: Record<string, string> = {realdebrid: 'Real-Debrid', debridlink: 'Debrid-Link', premiumize: 'Premiumize', alldebrid: 'AllDebrid', torbox: 'TorBox', easydebrid: 'EasyDebrid',
  debrider: 'Debrider', putio: 'put.io', pikpak: 'PikPak', offcloud: 'Offcloud', seedr: 'Seedr', easynews: 'Easynews', nzbdav: 'NzbDAV', altmount: 'AltMount', nntp: 'NNTP',
  stremthru_newz: 'StremThru Newz', aiostreams: 'AIOStreams', torrin: 'Torrin', qbittorrent: 'qBittorrent'};
/* Where a version comes from, in one word, for Activity: the source that found it, by the addon's name as AIOStreams gives it
   ("Torrentio", "Pithos"; the hub's own sources as Sources names them, the debrid account's own files as Library: native.ts, SOURCE_SAID),
   which is what tells one source's finds from another's; the service that serves it only when no
   addon is known ("TorBox"), as on a hub with one debrid account nearly everything is served by it. A member only ever sees a source's
   name, never its link (learned:D-AD-3). */
export const sourceWord = (heard: Heard) => heard.a ? SOURCE_SAID[heard.a] ?? heard.a : heard.s ? SERVICE_NAMES[heard.s] ?? heard.s : undefined;
type Given = {Id?: unknown; Type?: unknown; Size?: unknown; Path?: unknown; MediaStreams?: unknown; RunTimeTicks?: unknown; DefaultAudioStreamIndex?: unknown; aiostreams?: {id?: unknown}};
async function offered(env: Env, seat: Seat, id: string, raw: string, given: string, keep: boolean, language = '') {
  let sources: unknown;
  try {sources = (JSON.parse(raw) as {MediaSources?: unknown})?.MediaSources;} catch {return;}
  if (!Array.isArray(sources) || !sources.length) return;
  // (The answer as the app was given it, for the subtitle each version starts with: matched by its own id, else by its address.)
  let shown: unknown = sources; if (given !== raw) try {shown = (JSON.parse(given) as {MediaSources?: unknown})?.MediaSources;} catch {shown = null;}
  const ownOf = (source: Given) => typeof source?.aiostreams?.id === 'string' ? sourceOf(source.aiostreams.id) : '';
  const matched = new Map<string, Given>(), wanted = wantedOf(seat);
  for (const source of Array.isArray(shown) ? shown as Given[] : []) {const own = ownOf(source); if (own) matched.set(`o:${own}`, source); if (typeof source?.Path === 'string') matched.set(`p:${source.Path}`, source);}
  const list = (sources as Given[]).filter(source => typeof source?.Id === 'string' && !!sourceOf(source.Id as string) && source.Type !== 'Placeholder');
  // Where each comes from (streams.ts, heardOf): only their AIOMetadata asks the hub for streams, so only its answers are looked up.
  const via = seat.kind === VIA, paths = await Promise.all(list.map(source => via && typeof source.Path === 'string' && source.Path ? addressKey(seat.hub, source.Path) : Promise.resolve('')));
  const heard = via ? await heardAt(env, seat.hub, seat.person, paths.filter(Boolean)).catch(() => ({} as Record<string, Heard>)) : {};
  const v: Record<string, Known> = {}, ids: Record<string, string> = {}, addresses: Record<string, string> = {};
  list.forEach((source, n) => {
    const at = sourceOf(source.Id as string), own = ownOf(source), key = own || at, from = heard[paths[n]], size = Number(source.Size), runs = Math.round(Number(source.RunTimeTicks) / 1e7);
    if (own && own !== at) ids[at] = own;
    const d = versionOf(source, from?.q ?? ''), w = from ? sourceWord(from) : undefined;
    const seen = matched.get(own ? `o:${own}` : `p:${String(source.Path)}`), u = seen ? subtitlePick(seen, seat.mode, wanted, language).said : '';
    const l = (Array.isArray(source.MediaStreams) ? source.MediaStreams as Track[] : []).filter(track => track?.Type === 'Audio').map(track => String(track.Language ?? '').toLowerCase().split(/[-_]/)[0].slice(0, 8) || 'und').slice(0, 12);
    v[key] = {...(d ? {d} : {}), ...(Number.isSafeInteger(size) && size > 0 ? {s: size} : {}), ...(runs > 0 ? {r: runs} : {}), ...(u ? {u} : {}), ...(l.length ? {l} : {}), ...(w ? {w} : {}), ...(from?.s ? {by: from.s} : {}), ...(from?.a ? {a: from.a} : {}), ...(from?.k ? {k: from.k} : {})};
    if (typeof source.Path === 'string') addresses[key] = source.Path;
  });
  const keys = Object.keys(v);
  if (!keys.length) return;
  if (keep) await logged('streams', keepStreams(env, seat, id, addresses));
  // (`one`: null takes away the one a single-version answer left.)
  const item = idOf(id), one = keys.length === 1 ? keys[0] : null, patch = JSON.stringify({v, ids, t: id, one}), key = `${seat.hub}/${seat.person}/${item}`, known = offeredAt.get(key);
  if (known && known.items === patch && Date.now() - known.at < 3_600_000) return;
  if (offeredAt.size > 5000) offeredAt.clear();
  offeredAt.set(key, {items: patch, at: Date.now()});
  const first = JSON.stringify({v: Object.fromEntries(keys.map(own => [own, {...v[own], f: now()}])), ...(Object.keys(ids).length ? {ids} : {}), t: id, ...(one ? {one} : {})});
  // What was there, under what was just said (each version's first `f` stays as it was).
  await env.DB.prepare('INSERT INTO versions (hub, person, item, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, item) DO UPDATE SET at = excluded.at, items = json_patch(json_patch(excluded.items, versions.items), ?6)')
    .bind(seat.hub, seat.person, item, now(), first, patch).run();
}
/* The version an app names (a report's or a request's MediaSourceId), turned to its own id as the version record keeps it (offered):
   here, once, as the request comes in, and only by what the record and the exchange say. An AIOStreams app names it by its own id
   already (learned:L-VR-02) and is never shown an exchange; any other app by the Id it was shown, which an exchange kept for this person
   and title turns back into the server's (pairOf); and a server's Id is the version's own but for the one given the title's id (`ids`).
   `none`: what a request that names no version plays: for a report, the title's only version, when its latest answer held one alone
   ('one'); for a file asked for, the server's first, the one holding the title's id, else the only one ('first'). `id`: the version's
   own id ('' for none); `known`: what the record knows of it, null when nothing. One row read, and the exchange when one may apply. */
interface Played {id: string; known: Known | null}
// (The record, read; the Id an app sent turned into the server's, '' for none; what the record says the two make.)
const recordAt = (env: Env, seat: Seat, title: string) => env.DB.prepare('SELECT items FROM versions WHERE hub = ? AND person = ? AND item = ?').bind(seat.hub, seat.person, idOf(title));
const serverOf = async (env: Env, seat: Seat, title: string, named: unknown) => {const sent = typeof named === 'string' ? named.slice(0, 200) : ''; return !sent || AIOSTREAMS.test(seat.app) ? sent : exchanged(await pairOf(env, seat, title), sent);};
function namedIn(items: string | null | undefined, title: string, server: string, none: 'one' | 'first'): Played {
  let record: Offered = {}; try {record = JSON.parse(items ?? '{}') as Offered;} catch {record = {};}
  const ownOf = (at: string) => record.ids?.[sourceOf(at)] ?? sourceOf(at);
  const id = server ? ownOf(server) : none === 'first' && record.v?.[ownOf(title)] ? ownOf(title) : record.one ?? '';
  return {id, known: (id && record.v?.[id]) || null};
}
async function versionNamed(env: Env, seat: Seat, title: string, named: unknown, none: 'one' | 'first' = 'one'): Promise<Played> {
  const [server, row] = await Promise.all([serverOf(env, seat, title, named), recordAt(env, seat, title).first<{items: string}>().catch(() => null)]);
  return namedIn(row?.items, title, server, none);
}
/* A single title asked for by Id (GET /Items/{id}, /Users/{id}/Items/{id}) that their server answered 404 (learned:L-PL-05): what the Id
   was, said in the log without the Id (a short hash of it, so repeats can be told apart): one of a title's versions (the version record,
   offered: a version's own id, or a server's Id for it, which an exchange only moves between versions), a title of theirs (one they were
   offered versions of), or neither. A version's: the title it belongs to, to ask for instead (`title`). Only on such a 404; one read of
   their version records. */
const ONE_ITEM = /^(\/users\/[^/]+)?\/items\/([^/]+)$/;
async function asTitle(env: Env, seat: Seat, id: string): Promise<{kind: 'version' | 'title' | 'unknown'; title?: string}> {
  const at = sourceOf(id), named = `(json_type(items, '$.v."' || ?3 || '"') IS NOT NULL OR json_type(items, '$.ids."' || ?3 || '"') IS NOT NULL)`;
  const row = at ? await env.DB.prepare(`SELECT item, json_extract(items, '$.t') AS title, ${named} AS version FROM versions WHERE hub = ?1 AND person = ?2 AND (item = ?3 OR ${named}) ORDER BY version DESC LIMIT 1`)
    .bind(seat.hub, seat.person, at).first<{item: string; title: string | null; version: number}>().catch(() => null) : null;
  const kind = !row ? 'unknown' : row.version && row.item !== at ? 'version' : 'title';
  console.log(JSON.stringify({item404: kind, id: (await sha(`${seat.hub}/${idOf(id)}`)).slice(0, 8)}));
  return kind === 'version' ? {kind, title: row!.title || row!.item} : {kind};
}
/* A title's intro and credits times asked for by an app (migration 0038): only a player asks for those, as it opens the title, so
   a file fetched by that device around then was a play, however soon it was closed, and never a download (api.ts; learned:L-DL-02). Kept on the
   title's own fetch row (`opened`; `at` 0 until its file is asked for). Matched by device and time rather than title, as an app
   asks for the times under the title's id and may fetch another version's file. An open moves the row's `last` while no file has
   been read (`at` 0, so the row is kept as long as the open), or within SAME_FETCH of the fetch's last read, as a read then would
   (fetched): part of the same fetch. A later one leaves the fetch's end as it was: stretched to it, hours later perhaps (01:35 to
   16:05 on prod, 22 Dec), a later sitting would hide the fetch, a few reads would look like a long play, and the next read would
   carry the old fetch on instead of starting its own. That read starts one, which this open stands by (rows.ts, OPENED). The open
   noted is the latest, so the old fetch no longer has its own: no matter now that only Strand's whole reads are downloads
   (learned:D-DL-3), and Strand's downloads ask for no intro times. */
const SEGMENTS = /^\/mediasegments\/([\w-]{1,80})$/;
// A subtitle file of a subtitle source, as AIOMetadata addresses it (cue.ts): /Videos/<id>/<version>/Subtitles/<index>[/<start>]/Stream.<format>.
const SUBTITLE_FILE = /^\/videos\/[^/]+\/[^/]+\/subtitles\/\d+\/(?:\d+\/)?stream\.\w{1,8}$/;
async function opened(env: Env, hub: string, seat: Seat, id: string, when: number) {
  const item = id.toLowerCase().replace(/-/g, ''), stamp = Math.floor(when / 1000);
  await env.DB.prepare(`INSERT INTO fetches (hub, person, item, device, at, last, opened) VALUES (?1, ?2, ?3, ?4, 0, ?5, ?5) ON CONFLICT (hub, person, item, device) DO UPDATE SET opened = excluded.opened, last = CASE WHEN fetches.at = 0 OR excluded.last - fetches.last <= ${SAME_FETCH} THEN max(fetches.last, excluded.last) ELSE fetches.last END`)
    .bind(hub, seat.person, item, seat.on, stamp).run();
}
/* A film's intro and credits times, from IntroDB (skips.ts), when the person's server answered with none (2xx, Items empty). The
   title's id says what it is, with nothing asked of anyone: AIOMetadata's ids are packed (here.ts, unpacked), and only one that
   unpacks as a film by its IMDb id is filled. A show, an episode, a film known only by its TMDB id (IntroDB takes IMDb ids) and any
   id that does not unpack are left as the server answered, and so is anything the server gave. The app's IncludeSegmentTypes is
   kept to, as AIOMetadata does. Anything that fails or takes too long leaves the server's answer as it was. */
async function withSkips(env: Env, ctx: ExecutionContext, id: string, url: URL, text: string): Promise<string> {
  const film = unpacked(id);
  if (film?.type !== 'movie' || !/^tt\d+$/.test(film.id)) return text;
  let answer: {Items?: unknown[]};
  try {answer = JSON.parse(text);} catch {return text;}
  if (!Array.isArray(answer?.Items) || answer.Items.length) return text;
  const wanted = ([...url.searchParams].find(([name]) => name.toLowerCase() === 'includesegmenttypes')?.[1] ?? '').split(',').map(type => type.trim()).filter(Boolean);
  const marks = (await filmMarks(env, ctx, film.id)).filter(mark => !wanted.length || wanted.includes(mark.type));
  if (!marks.length) return text;
  const items = await segmentsOf(id, marks);
  return JSON.stringify({...answer, Items: items, TotalRecordCount: items.length, StartIndex: 0});
}
/* Paused (a person, or their whole group): browsing works, playing does not. No player app shows a refusal (one shows a title
   with no versions, one says no streams were found, one crashes), so a paused person is offered one version whose name is the
   message, and playing it plays a short clip saying the same: public/gate.mp4, handed out by the Worker at /api/gate.mp4 (gateClip, parts included), is ever
   reached (wrangler.jsonc runs the Worker first only under /h/ and /api/). Deliberately unbothered: no reason, no blame, nobody to
   chase; it just isn't on right now. Nothing of it is asked of their server, and nothing is noted from it: a playback report from
   a paused person (but the play under way on that device as the pause came: finishing, below), or one naming the gate's version or
   play, is answered and dropped (no play, sitting, fetch, Trakt or MDBList,
   and their server never hears it, so no resume point moves). The clip handed over for a title is kept a while, so that device's
   reports and marks of the title that follow are dropped as well, the gate lifted or not (clipServed). Someone past today's daily
   limit (requests.ts) meets the same gate,
   in words of its own (spent, below), and a clip of its own (public/limit.mp4, at /api/limit.mp4), until the count starts again at 00:00
   UTC or the manager adds to their limit for today (requests.ts, `extra`); a pause, when both apply, says its own. The hub at its daily
   budget (requests.ts, hubPast) gates everyone on it with the same words and clip, until the reset or the manager adds to the hub's. A play
   already under way on that device when either is reached, or when they are paused, goes on to its title's end (finishing,
   learned:D-CO-5, D-CO-8); everything else meets the gate. A download is still refused outright, so nobody keeps the clip as
   the title. A whole-file play (`static=true`) cannot be told from a download as it is asked for (see fetched), so it gets the
   clip like any play.
   The clips (gate.mp4, limit.mp4, together.mp4; 14 Dec 2026): each 6 s of one 1280x720 frame in the hub's dark theme, its icon above
   the two lines, with a silent stereo AAC track, made by scripts/clips.mjs from worker/clips.json, which holds their words, their
   length and the bit rates ffprobe reads of each; the words below are read from it too, so a version and its clip say the same. */
const PLAYS = /\/playbackinfo|\/mediasources|\/download|^\/(videos|audio)\//;
/* What the gate says: in the version's name (two lines), the video track's and the audio track's names, and a refusal's message.
   Paused: the words above. Past today's limit (requests.ts, limitOf): that, and how long until it starts again ("Back in about 2
   hours": src/data.ts, inAbout), the same wherever the app is; its clip says "Today’s limit is reached. Try again later." (the manager
   may add to it before then). `clip`: which, with its bit rates (video, audio, whole). */
interface Clip {path: string; video: number; audio: number; whole: number; seconds: number}
// (`together`: watching together's, whose lines name whoever's play holds the session (together.ts, heldBy), as the note a refused play
// sends says them: together.ts, refusedPlay.)
/* `link`: the clip's link for this person (requests.ts, clipLink), so each read of it counts on them; the clip's plain path without. */
interface Says {lines: [string, string]; video: string; audio: string; clip: Clip; together?: true; link?: string}
export const GATE_CLIP = '/api/gate.mp4', LIMIT_CLIP = '/api/limit.mp4', TOGETHER_CLIP = '/api/together.mp4';
// Each clip as worker/clips.json has it (watching together's, apart: one fixed video for everyone, while the version's name says who
// leads: together.ts, heldBy).
const clipOf = (path: string, {video, audio, whole, seconds}: Omit<Clip, 'path'>): Clip => ({path, video, audio, whole, seconds});
const CLIPS: Record<string, Clip> = {[GATE_CLIP]: clipOf(GATE_CLIP, made.clips.gate), [LIMIT_CLIP]: clipOf(LIMIT_CLIP, made.clips.limit), [TOGETHER_CLIP]: clipOf(TOGETHER_CLIP, made.clips.together)};
const [NOT_NOW, LATER] = made.clips.gate.lines, LIMIT_REACHED = made.clips.limit.lines[0];
const PAUSED: Says = {lines: [NOT_NOW, LATER], video: NOT_NOW.slice(0, -1), audio: LATER.slice(0, -1), clip: CLIPS[GATE_CLIP]};
/* Who tried to play and could not today, by hub, person and reason: one write a minute per reason in a running copy, counts only
   (worker/requests.ts prunes the days; worker/api.ts shows the current day to the manager). Never what was playing or the device. */
function spent(): Says {
  const back = `Back ${inAbout(untilReset(Date.now() / 1000))}`;
  return {lines: [LIMIT_REACHED, `${back}.`], video: LIMIT_REACHED.slice(0, -1), audio: back, clip: CLIPS[LIMIT_CLIP]};
}
/* A clip (`path`: GATE_CLIP, LIMIT_CLIP or TOGETHER_CLIP), with a part of it when a part is asked for (Range: bytes=a-b, a-, -n), as players that stream
   mp4 expect. Every Range gets an answer a player can take, never 416 (learned:L-PL-12; 29 Dec, a bug seen on prod: Strand, paused partway into
   an episode, carried on from about 69 MB in once past the limit, was sent here, answered 416 and asked again about 1,700 times in 18 minutes):
   - one that starts past the clip's end (an app carrying on in the middle of the title's own file) is answered 206 at the place asked for,
     with the clip's bytes from its start, as much as was asked, up to the whole clip, and that place plus them given as the whole length
     (bytes a-(a+n-1)/(a+n)), so the app reads to an end there and its play of the title stops, rather than failing and trying again;
     pressed again, the play asks for the title's versions, and the gate's version plays the clip from its start;
   - one that makes no sense (bytes=500-100, or several parts) is ignored, as HTTP allows: the whole clip, 200. */
export const isClip = (path: string) => path in CLIPS;
export async function gateClip(request: Request, env: Env, path = GATE_CLIP): Promise<Response> {
  const file = await env.ASSETS.fetch(new Request(new URL(`/${path.split('/').pop()}`, request.url)));
  if (!file.ok || !(file.headers.get('content-type') ?? '').startsWith('video/')) return new Response(null, {status: 404});
  const bytes = new Uint8Array(await file.arrayBuffer()), size = bytes.length, head = request.method === 'HEAD';
  const plain = {'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=86400', 'access-control-allow-origin': '*'};
  const asked = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? ''), whole = () => new Response(head ? null : bytes, {headers: {...plain, 'content-length': String(size)}});
  if (!asked || (asked[1] === '' && asked[2] === '') || (asked[1] !== '' && asked[2] !== '' && Number(asked[2]) < Number(asked[1]))) return whole();
  const partOf = (from: number, part: Uint8Array, length: number) => new Response(head ? null : part, {status: 206, headers: {...plain, 'content-length': String(part.length), 'content-range': `bytes ${from}-${from + part.length - 1}/${length}`}});
  // (bytes=-0 asks for nothing of it: the whole clip, as for no Range.)
  if (asked[1] === '') return Number(asked[2]) > 0 ? partOf(Math.max(0, size - Number(asked[2])), bytes.subarray(Math.max(0, size - Number(asked[2]))), size) : whole();
  const start = Number(asked[1]), end = asked[2] !== '' ? Number(asked[2]) : Infinity;
  if (start < size) return partOf(start, bytes.subarray(start, Math.min(end, size - 1) + 1), size);
  const part = bytes.subarray(0, Math.min(size, end - start + 1));
  return partOf(start, part, start + part.length);
}
// The gate's version, in the form of the server's own (32 hex digits), and the start of every play of it the hub hands out.
const GATE_ID = '6a7e0000000000000000000000000000', GATE_PLAY = '6a7e00006a7e0000';
const GATE_ANSWER = /^\/(?:users\/[^/]+\/)?items\/[\w-]{1,80}\/(?:playbackinfo|mediasources)$/;
const flags = {IsForced: false, IsHearingImpaired: false, IsOriginal: false, IsExternal: false, IsInterlaced: false, IsTextSubtitleStream: false, SupportsExternalStream: false};
// Apps that list versions build a line from the name when it is a label of several lines, else from the video and audio tracks'
// names (Strand, Nuvio, seen 30 Nov): so the message is in all three.
const gateStreams = (says: Says) => [
  {Type: 'Video', Index: 0, Codec: 'h264', Profile: 'Main', Level: 31, Width: 1280, Height: 720, AspectRatio: '16:9', PixelFormat: 'yuv420p', AverageFrameRate: 25, RealFrameRate: 25, BitRate: says.clip.video, BitDepth: 8, IsAVC: true, VideoRange: 'SDR', VideoRangeType: 'SDR', IsDefault: true, ...flags, Title: says.video, DisplayTitle: says.video},
  {Type: 'Audio', Index: 1, Codec: 'aac', Profile: 'LC', Channels: 2, ChannelLayout: 'stereo', SampleRate: 48000, BitRate: says.clip.audio, Language: 'und', IsDefault: true, ...flags, Title: says.audio, DisplayTitle: says.audio},
];
// Shaped as their server shapes a version (AIOStreams, through AIOMetadata), with the address of the clip on this site.
const gateSource = (origin: string, says: Says) => ({Protocol: 'Http', Id: GATE_ID, Path: origin + (says.link ?? says.clip.path), DirectStreamUrl: origin + (says.link ?? says.clip.path), Type: 'Default', Container: 'mp4', Name: says.lines.join('\n'), IsRemote: true,
  RunTimeTicks: says.clip.seconds * 1e7, Bitrate: says.clip.whole, ReadAtNativeFramerate: false, IgnoreDts: false, IgnoreIndex: false, GenPtsInput: false, HasSegments: false, IsInfiniteStream: false, SupportsTranscoding: false,
  SupportsDirectStream: true, SupportsDirectPlay: true, SupportsProbing: false, RequiresOpening: false, RequiresClosing: false, RequiresLooping: false, VideoType: 'VideoFile', MediaAttachments: [],
  Formats: [], RequiredHttpHeaders: {}, MediaStreams: gateStreams(says), DefaultAudioStreamIndex: 1});
const GATE_PLAYS = new Set(['Movie', 'Episode', 'Video', 'MusicVideo']);
/* Watching together is exclusive (owner, 9 Dec; learned:D-WT-1): while the session's play holds it (together.ts, free: playing, until
   its screen says it stopped or goes 5 minutes unheard, LEAD_QUIET; paused, until it stops, however long), someone in it, the starter
   included, who asks to play a different title, on any device, gets the gate's version alone, saying who is leading their watch session
   (another person by name, or "Your other screen") and that leaving it lets them play something else (together.ts, heldBy). The same
   title (a show's other episodes too) goes on as usual, counted once (shared); so does anything from the screen playing it (a title it
   moves on to), and the screen that led it a moment before carrying on with it (carriesOn: a seek far, which Strand sends as a stop and a
   start again, the next episode), though another play took the session meanwhile. Only a play leads (owner, 14 Dec): asking for a
   title's versions never claims, renews or changes anything (Odin asks for them as a page loads and again while it is open), so two
   asking are both let through and the first to start leads (shared, claim); its file read through the hub is checked the same way and
   takes nothing either (Nuvio reads a file mid-play for each seek: a play already going never takes it). Free and held are decided by the same `free` the claim uses, so the two never
   disagree (11 Dec: a stop let another member's title through while the claim still kept the old screen, and two titles played in one
   session, the second counted for nobody). What is left: a play that never asks the hub (its link kept from before) plays on, counted for them alone, and is
   held at its next ask. Nothing is held once whoever played it left, they left, or the session is over: ended, or 45 minutes with
   nothing in it moving (together.ts, IDLE). Only a title's versions, its file, and its details are answered so: the versions and the file
   by the hub itself (gateFor), the details as their server gave them with the gate's version alone (gated), as for a pause, and none of
   the hub's own work on versions done for it (rightFirst and the rest). A title opened by its id among the titles (`/Items?Ids=<id>`, as
   Odin and the web app open one: oneById) is its details too, and opening one claims nothing. Browsing goes on: shows (their details
   too), seasons and rows as ever. Two reads of their session per ask (it and who is in it), none while they are in none (sessionOf,
   quick), and one more only when it would be held (carriesOn). A play refused (its versions or its file, never its details) tells them
   on their devices how to play something else (together.ts, refusedPlay), at most once in ten minutes. */
// A title's details (VERSIONS without a part after the id), and the words in that place that are lists, not a title.
const DETAILS = /^\/(?:users\/[^/]+\/)?items\/([\w-]{1,80})$/, LISTS = new Set(['latest', 'resume', 'root', 'counts', 'filters', 'filters2', 'suggestions']);
/* The one title a list of titles by id asks for (`/Items?Ids=<id>`, with or without /Users/<id> before it); '' for any other request,
   or for several. */
const ITEMS = /^\/(?:users\/[^/]+\/)?items$/;
function oneById(url: URL, lower: string): string {
  if (!ITEMS.test(lower)) return '';
  const ids = [...url.searchParams].filter(([name]) => name.toLowerCase() === 'ids').flatMap(([, value]) => value.split(',')).map(id => id.trim()).filter(Boolean);
  return ids.length === 1 && /^[\w-]{1,80}$/.test(ids[0]) ? ids[0] : '';
}
/* The same title, or a film or show's other episode, by its id in its one form (canonical) or the film or show it stands for (unpacked). */
const sameShow = (a: string, b: string) => sameId(a, b) || (([x, y]) => !!x && !!y && x.id === y.id && x.type === y.type)([unpacked(a), unpacked(b)]);
/* Carrying on is the same play (owner, 14 Dec, "only a play leads"): the screen that led the watch session with this title, or another
   episode of its show, asking for it again within CARRY_ON of its last report of it is never held, at its versions, its file or its page,
   though another play took the session after its stop. On prod (14 Dec) a screen's own restart after a stop (a seek far in Strand) came
   within 43 s, the next episode within 30 s, and a deliberate reopening 2 to 6 minutes on, so that is a new play. It takes nothing back
   from the play that took it (shared: its start is refused, as free says): it plays on, counted for its person alone, and says nothing;
   they got "Ben is playing ..." from the takeover itself. Led: one of this screen's sittings of the title or show in this session was
   the group's play (together_plays: a link of this session whose lead it is, its own or a copy's). One read, only when it would be held. */
async function carriesOn(env: Env, hub: string, seat: Seat, session: Session, asked: string, time: number) {
  const rows = (await env.DB.prepare(`SELECT s.item, s.updated, EXISTS (SELECT 1 FROM together_plays t WHERE t.together = ?4 AND t.lead = s.person AND t.item = s.item AND t.lead_started = s.started) AS led
    FROM sittings s WHERE s.hub = ?1 AND s.updated >= ?5 AND s.person = ?2 AND s.screen = ?3 AND s.undone = 0`).bind(hub, seat.person, seat.screen, session.id, session.started).all<{item: string; updated: number; led: number}>()).results.filter(row => sameShow(row.item, asked));
  return rows.some(row => row.led) && rows.some(row => row.updated >= time - CARRY_ON);
}
async function apart(env: Env, hub: string, seat: Seat, lower: string, byId = '', later?: Later): Promise<Says | null> {
  const details = DETAILS.exec(lower)?.[1] ?? byId;
  const asked = details ? (LISTS.has(details) || packedKind(details).kind === 2 ? '' : details) : GATE_ANSWER.test(lower) ? /items\/([\w-]{1,80})\//.exec(lower)?.[1] : (file => file?.[1] ?? file?.[2])(FETCH.exec(lower));
  if (!asked) return null;
  // (A watch session found over by itself here has its copies closed after the answer: together.ts, settle.)
  const session = await sessionOf(env, hub, seat.person, now(), true, later), time = now();
  if (!session) return null;
  // The screen that has it, while it holds it, goes on as it likes (one read: they are in it, so whoever leads is).
  if (leads(session, seat.person, seat.screen) && !free(session, time, [seat.person])) return null;
  // (Nobody else is in it: nothing to keep in step with.)
  const members = inIt(await membersOf(env, session.id)), others = members.filter(person => person !== seat.person);
  if (!others.length) return null;
  // Free: nothing is held, and nothing taken: a page, its versions or its file lead nothing (only a play started leads: shared).
  if (free(session, time, members)) return null;
  // (Its own screen, while it leads, went on above.) The same title or show, and a screen carrying on with its own, go on.
  if (sameShow(asked, session.lead_item ?? '') || await carriesOn(env, hub, seat, session, asked, time)) return null;
  // Whose play holds it, named on a held page's version and a refused play's alike (owner, 14 Dec): another person in it by their name
  // (theirs to see on their page while it runs: together.ts, shownTo), their own other device as "Your other screen" (together.ts,
  // heldBy). One read, only when held. Built per request, never kept: what one person is shown is never another's.
  const who = session.lead_person === seat.person ? OWN_SCREEN : (await env.DB.prepare('SELECT name FROM people WHERE hub = ? AND id = ?').bind(hub, session.lead_person).first<{name: string}>())?.name ?? '';
  const lines = heldBy(who);
  return {lines, video: lines[0].slice(0, -1), audio: lines[1].slice(0, -1), clip: CLIPS[TOGETHER_CLIP], together: true};
}
/* A paused (or spent) person's answer from their server: a title's own details (`details`), if it is something that plays, offers the
   gate's version alone; versions anywhere else (a list) are taken out. A show, a season or a folder is left with none. */
function gated(value: unknown, origin: string, says: Says, details = false): unknown {
  if (Array.isArray(value)) return value.map(item => gated(item, origin, says));
  if (!value || typeof value !== 'object') return value;
  const item = value as Record<string, unknown>, out = Object.fromEntries(Object.entries(item).filter(([name]) => name !== 'MediaSources' && name !== 'MediaStreams').map(([name, inner]) => [name, gated(inner, origin, says)]));
  if (details && (Array.isArray(item.MediaSources) || GATE_PLAYS.has(String(item.Type)))) Object.assign(out, {MediaSources: [gateSource(origin, says)], MediaStreams: gateStreams(says)});
  return out;
}
/* A request's query with MediaSources taken out of the fields it asks for (Fields, in any case; one left with none goes), as it came
   when it names none. */
function sourceless(search: string): string {
  const params = new URLSearchParams(search), keys = [...new Set([...params.keys()].filter(name => name.toLowerCase() === 'fields'))];
  let changed = false;
  for (const key of keys) {
    const fields = params.getAll(key).flatMap(value => value.split(',')), kept = fields.filter(field => field.trim().toLowerCase() !== 'mediasources');
    if (kept.length === fields.length) continue;
    changed = true; params.delete(key);
    if (kept.length) params.set(key, kept.join(','));
  }
  return !changed ? search : params.size ? `?${params}` : '';
}
const MEDIASOURCEID = (url: URL) => [...url.searchParams].find(([name]) => name.toLowerCase() === 'mediasourceid')?.[1] ?? '';
/* What the hub answers itself for a paused (or spent) person, before their server is asked anything; null for what goes on as usual. */
function gateFor(url: URL, lower: string, says: Says): Response | null {
  const file = FETCH.exec(lower), unchanging = {...CORS, 'cache-control': 'no-store'};
  if (lower.startsWith('/sessions/playing') || LEGACY.test(lower)) return new Response(null, {status: 204, headers: CORS});
  if (GATE_ANSWER.test(lower)) return new Response(JSON.stringify({MediaSources: [gateSource(url.origin, says)], PlaySessionId: GATE_PLAY + [...crypto.getRandomValues(new Uint8Array(8))].map(byte => byte.toString(16).padStart(2, '0')).join('')}), {status: 200, headers: {'content-type': 'application/json', ...unchanging}});
  if (file?.[1]) return new Response(null, {status: 302, headers: {...unchanging, location: url.origin + (says.link ?? says.clip.path)}});
  if (file?.[2] || PLAYS.test(lower)) return new Response(JSON.stringify({Message: says.lines.join(' ')}), {status: 403, headers: {'content-type': 'application/json', ...unchanging}});
  // A player asks a title's intro and credits times as it opens it: there are none, and nothing is noted (see opened).
  if (SEGMENTS.test(lower)) return new Response(JSON.stringify({Items: [], TotalRecordCount: 0, StartIndex: 0}), {status: 200, headers: {'content-type': 'application/json', ...unchanging}});
  return null;
}
/* Finish what's playing (owner, 30 Dec; learned:D-CO-5): past today's limit, or with the hub at its budget, a play already under way on
   that device goes on to the end of its title, and only it: the title's file and the rest under /Videos/<id>/ (subtitles too), its play
   reports, its versions, its intro and credits times and its page are asked of their server as before, so Strand reconnecting mid-file
   (learned:L-DL-04) or Nuvio seeking (learned:L-DL-07) reads the film on, never the clip. Every one of those requests is counted as any
   is (charge, before this is asked): what they do, they did. Paused (Pause playing, theirs or their group's: owner, 30 Dec;
   learned:D-CO-8), the same: the play under way when the pause reaches that device finishes, by this same rule, and the pause's gate
   holds everything else.
   Under way: this device's (its sign-in, `screen`) latest sitting of the title, by the one meaning of on (learned:D-ON-1: heard playing
   in the last PLAYING_HEARD, or paused and heard in the last PAUSED_HEARD), or stopped within CARRY_ON (Strand sends a far seek as a stop
   and a start again, within 43 s on prod: together.ts), and heard playing (`played`) within APART: a pause longer than that half hour,
   carried on, is a new play and meets the gate, as a start after it is another sitting (note). A file read or report naming a version
   is under way only as the version the sitting plays (versionNamed, as the sitting keeps it), so a switch to another meets the gate; one
   naming none, or a sitting that does not know its own, goes on. Another title, another device of theirs, the same title reopened
   later, a download (Items/<id>/Download), and the gate's own version are not under way. Once the title ends, its stop is heard and the
   next title (the next episode too) meets the gate. One read by the sitting's own index (sittings_title), only for a person the gate
   holds and only for a request that names a title; one more when a version is named and the sitting knows its own. */
const VIDEO = /^\/videos\/([\w-]{1,80})\//;
async function finishing(env: Env, hub: string, seat: Seat, request: Request, url: URL, lower: string, path: string): Promise<boolean> {
  const legacy = LEGACY.exec(path), video = VIDEO.exec(lower)?.[1] ?? '';
  let item = video || (GATE_ANSWER.test(lower) ? /items\/([\w-]{1,80})\//.exec(lower)?.[1] ?? '' : '') || (SEGMENTS.exec(lower)?.[1] ?? ''), named = video ? MEDIASOURCEID(url) : '';
  if (!item && (REPORTS[lower] || legacy) && request.method !== 'GET') {
    const text = await request.clone().text().catch(() => ''), report = REPORTS[lower] ? text : legacyReport(request.method, legacy!, url, text)?.text;
    if (!report || ofGate(report)) return false;
    const {item: reported, source} = reportOf(report);
    item = reported; named = typeof source === 'string' ? source : '';
  }
  if (!item && request.method === 'GET') {const details = DETAILS.exec(lower)?.[1] ?? oneById(url, lower); if (details && !LISTS.has(details)) item = details;}
  if (!item || sameId(named, GATE_ID) || !sourceOf(item)) return false;
  const time = Math.floor(whenOf(request, env) / 1000);
  const row = await env.DB.prepare(`SELECT playing, paused, updated, played, version_id FROM sittings s WHERE s.hub = ?1 AND s.person = ?2 AND CAST(replace(lower(s.item), '-', '') AS TEXT) = CAST(?3 AS TEXT) AND s.screen = ?4 AND s.undone = 0 ORDER BY s.started DESC LIMIT 1`)
    .bind(hub, seat.person, idOf(item), seat.screen).first<{playing: number; paused: number; updated: number; played: number; version_id: string | null}>().catch(() => null);
  if (!row || !row.played || time - row.played > APART) return false;
  const on = row.playing ? time - row.updated < (row.paused ? PAUSED_HEARD : PLAYING_HEARD) : time - row.updated <= CARRY_ON;
  if (!on) return false;
  if (!named || !row.version_id) return true;
  const played = await versionNamed(env, seat, item, named, 'first').catch((): Played => ({id: '', known: null}));
  return !played.id || played.id === row.version_id;
}
/* A report of a play of the gate's version, from someone no longer paused (the app may still be on it): dropped all the same. */
function ofGate(body: string) {
  try {const report = JSON.parse(body) as {MediaSourceId?: unknown; PlaySessionId?: unknown}; return sameId(report?.MediaSourceId, GATE_ID) || (typeof report?.PlaySessionId === 'string' && report.PlaySessionId.startsWith(GATE_PLAY));} catch {return false;}
}
/* A clip served in place of a title is not that title (learned:L-MK-03; 13 Dec, a bug seen on prod: Strand played the pause's clip to
   its end and then marked the title watched, which the hub took as the person's own tick, and sent on to Trakt and MDBList). When the
   gate hands a device its version for a title (the title's versions answered with it, or its file sent to the clip: gateFor; or an app
   still on the gate's version once the gate lifted), that is kept by hub, person, device (its sign-in) and title in the database
   (`clips`, migrations/0096), so whichever running copy the app's next request reaches knows it. While it is fresh, that device's
   reports of that title (start, progress, stop, and the older PlayingItems ones) and its marks of it (PlayedItems, a UserData saying
   Played or a spot, Up to Here Watched) are the clip's: answered 204 and dropped (clipOwn), never noted, told to Trakt, or sent on to
   their server (whose AIOMetadata marks MDBList at the first report from 80% of what the app plays: here the clip's few seconds).
   Fresh (CLIP_HOLD): 10 minutes from the clip served or last heard. The clips run 6 seconds, and an app that marks at the end of
   a file marks within seconds of it; the slowest app reports every 60 to 70 seconds (Strand on a Mac, learned:L-RP-01), so a slow
   start, a stall or a late mark is well inside it; a clip left paused keeps it fresh by its reports (clipHeard: each one the hub drops,
   written at most once a minute per running copy). It ends at once when that device asks for the title's versions and is given their
   server's, or reads its file from there (a real play, whose reports count: clipsGone), else 10 minutes after the clip was last heard:
   a tick of the title from then is theirs, and counts. A report naming a version of the title's own (its MediaSourceId neither the
   gate's nor the title's id) came from versions their server gave, a real play, so nothing is read for it; any other report, and any
   mark, costs one read by key.
   Not covered: an app that plays the gate's version from a title's details without asking for its versions or its file (none seen:
   Strand and Odin ask for its versions, Nuvio reads its file). */
// (Past CLIP_HOLD a clip is read as over, and forget.ts lets it go once a day.)
export const CLIP_HOLD = 600;
const CLIP_HEARD = 60_000, clipsHeard = new Map<string, number>();
// (Written at most once a minute for one clip: an app whose file reads the gate sends to the clip reads it in hundreds of parts.)
async function clipServed(env: Env, hub: string, person: string, device: string, item: string) {
  const at = now();
  await env.DB.prepare('INSERT INTO clips (hub, person, device, item, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, device, item) DO UPDATE SET at = excluded.at WHERE clips.at < excluded.at - 60').bind(hub, person, device, idOf(item), at).run();
}
// (A report or a mark of a clip still fresh keeps it so: a clip left paused reports on.)
async function clipHeard(env: Env, hub: string, person: string, device: string, item: string) {
  const key = `${hub}/${person}/${device}/${idOf(item)}`, time = Date.now();
  if (time - (clipsHeard.get(key) ?? 0) < CLIP_HEARD) return;
  if (clipsHeard.size > 2000) clipsHeard.clear();
  clipsHeard.set(key, time);
  await env.DB.prepare('UPDATE clips SET at = ?5 WHERE hub = ?1 AND person = ?2 AND device = ?3 AND item = ?4 AND at > ?5 - ?6 AND at < ?5').bind(hub, person, device, idOf(item), now(), CLIP_HOLD).run();
}
// (Their server's versions given to that device for the title: a real play from here on.)
const clipsGone = (env: Env, hub: string, person: string, device: string, item: string) => env.DB.prepare('DELETE FROM clips WHERE hub = ? AND person = ? AND device = ? AND item = ?').bind(hub, person, device, idOf(item));
async function clipOwn(env: Env, hub: string, person: string, device: string, item: string): Promise<boolean> {
  const row = await env.DB.prepare('SELECT at FROM clips WHERE hub = ? AND person = ? AND device = ? AND item = ?').bind(hub, person, device, idOf(item)).first<{at: number}>().catch(() => null);
  return !!row && row.at > now() - CLIP_HOLD;
}
// The title a report names (reportedId), '' for none.
function reportOf(text: string | undefined): {item: string; source: unknown} {
  try {const report = JSON.parse(text || '{}') as {MediaSourceId?: unknown}; return {item: reportedId(report), source: report?.MediaSourceId};} catch {return {item: '', source: undefined};}
}
/* The title a report or a mark from an app is of, as clipOwn reads it; '' for any other request, and for a report naming a version of
   the title's own (above). `older`: an older PlayingItems report, as the Sessions ones (legacyReport). */
function clipAsked(method: string, path: string, lower: string, body: string | undefined, older: {text: string} | null): string {
  if (REPORTS[lower] || older) {
    const {item, source} = reportOf(REPORTS[lower] ? body : older!.text);
    return !/^[\w-]{1,80}$/.test(item) || (typeof source === 'string' && source && !sameId(source, GATE_ID) && !sameId(source, item)) ? '' : item;
  }
  if (method !== 'POST') return '';
  const mark = PLAYED.exec(path) ?? UP_TO.exec(path);
  if (mark) return mark[1];
  const data = USERDATA.exec(path);
  if (!data) return '';
  let sent: Record<string, unknown>;
  try {sent = JSON.parse(body || '{}');} catch {return '';}
  return sent && typeof sent === 'object' && ((sent.Played ?? sent.played) === true || (sent.PlaybackPositionTicks ?? sent.playbackPositionTicks) != null) ? data[1] : '';
}

/* The right file first (versions.ts): in the versions an app is offered for a film or an episode (PlaybackInfo, MediaSources and
   the title's own details), the ones that are probably another title go below the rest. What decides it comes from one look-up
   per title, asked of the person's own server beside the app's own request and kept an hour in each running copy: an episode's
   season's episode list, with its show's years (the show's id and the season are worked out from the episode's, here.ts; factsFor),
   or a film's details. A title's details answer
   holds a film's facts itself. When the look-up fails, or takes more than LATE_FACTS beyond the server's answer, the versions go
   on as they came (the look-up still finishes, for next time). Never for a paused person, or one watching together elsewhere
   (apart): they are offered the gate alone (gateFor, gated). What a look-up found is kept KEEP_FACTS, and that it found nothing
   RETRY_FACTS; one under way is joined by requests that come while it is, for LOOKING from its start at most (lookUp). Each is the
   server's that was asked, kept by its host (factsAt): versions a setup kept ready on the next server gave (step 5, `from`) are ordered
   by what that server says, asked there, as the one in use fails them; and what the one in use failed to find in those minutes is
   never the next's answer after the switch. (The same ids hold across servers, learned:L-AM-02; what each found does not.) */
const VERSIONS = /^\/(?:users\/[^/]+\/)?items\/([\w-]{1,80})(\/playbackinfo|\/mediasources)?$/i, LATE_FACTS = 1500, KEEP_FACTS = 3_600_000, RETRY_FACTS = 300_000, LOOKING = 10_000;
const kept = new Map<string, {at: number; value: unknown}>(), looking = new Map<string, {at: number; got: Promise<unknown>}>();
const factsAt = (seat: Seat, key: string) => `${seat.hub}/${seat.person}/${hostOf(seat.base)}/${key}`;
/* What a packed id is (here.ts): 1 a film, 2 a show, 4 an episode; 0 for any other id. An episode's show has the same id with its
   kind and its season and episode taken off; `season` is the season it names (null: none, or not an episode). */
function packedKind(id: string): {kind: number; show: string; season: number | null} {
  const hex = id.toLowerCase().replace(/-/g, '');
  if (!/^a1[0-9a-f]{30}$/.test(hex)) return {kind: 0, show: '', season: null};
  const kind = parseInt(hex[2], 16), show = `a1${(2 << 4 | parseInt(hex[3], 16)).toString(16)}${hex.slice(4, 18)}ffffffff${hex.slice(26)}`, season = parseInt(hex.slice(18, 22), 16);
  return {kind, show: kind === 4 ? `${show.slice(0, 8)}-${show.slice(8, 12)}-${show.slice(12, 16)}-${show.slice(16, 20)}-${show.slice(20)}` : '', season: kind === 4 && season !== 0xffff ? season : null};
}
/* One look-up per person and title, shared by requests that arrive together. What it found is kept (one that found nothing, or
   failed, is asked again after RETRY_FACTS), never the look-up itself: a request that joins one another request began waits for
   it through borrowed (util.ts), and should it fail or not come by LOOKING from its start, as one whose request was cut off
   (learned:L-CF-03), looks up itself. A look-up begun over LOOKING ago is not joined. */
function lookUp<T>(seat: Seat, key: string, ask: () => Promise<T | null>): Promise<T | null> {
  const at = factsAt(seat, key), time = Date.now(), known = kept.get(at), under = looking.get(at);
  if (known && time - known.at < (known.value ? KEEP_FACTS : RETRY_FACTS)) return Promise.resolve(known.value as T | null);
  const mine = () => {
    const got: Promise<T | null> = ask().catch(() => null).then(value => {
      if (kept.size > 500) kept.clear();
      kept.set(at, {at: Date.now(), value});
      if (looking.get(at)?.got === got) looking.delete(at);
      return value;
    });
    if (looking.size > 500) looking.clear();
    looking.set(at, {at: Date.now(), got});
    return got;
  };
  if (!under || time - under.at >= LOOKING) return mine();
  return borrowed(under.got as Promise<T | null>, under.at + LOOKING - time).then(got => got ? got.value : mine());
}
/* (The tests' way to leave, for this person and title, a look-up begun by a request that has since been cut off: it rejects as
   such a one does, and no answer is kept. learned:L-CF-03) */
function deadLookUps(seat: Seat, item: string) {
  const {kind, show, season} = packedKind(item), title = kind === 4 ? show : item, dead = Promise.reject(new Error('This promise was created by a request that has since ended, so it can never settle'));
  dead.catch(() => undefined);
  for (const key of [`e:${item.toLowerCase()}`, `f:${item.toLowerCase()}`, show, ...(show && season !== null ? [`${show}:${season}`, `${show}:seasons`] : []), KIN(title)].filter(Boolean)) {const at = factsAt(seat, key); kept.delete(at); looking.set(at, {at: Date.now(), got: dead});}
}
/* The facts for a title an app asks for. undefined: none are looked up here (a details answer holds a film's facts itself).
   An episode's come from its own season's list, asked of their server by the season's number (Season=, which AIOMetadata 4.2.3
   takes as Jellyfin does), never from the whole show's: a long show's is megabytes, read and parsed in the request
   (learned:L-CO-04). Its other titles are its season's; the show's years are still the whole show's, from the first and the last
   season (1 and up, as its Seasons list names them) that says when it aired, trying EDGE_TRIES of each end at most: what the whole
   list said while the seasons aired in their order. Each season's list is kept by itself, as the show's was (lookUp), and so are the
   Seasons list and what was worked out for the episode. An episode whose id names no season, that its season's list does not hold,
   or whose show's seasons or years these do not give, is looked up in the show's whole list, as before. */
const EDGE_TRIES = 3;
const askAs = (seat: Seat, path: string) => fetch(`${seat.base}${path}`, {headers: {accept: 'application/json', authorization: asPerson(seat)}}).then(answer => answer.ok ? answer.json() : null);
// What is kept of a list: these fields of each episode alone.
const listedAt = async (seat: Seat, path: string): Promise<Listed[] | null> => ((await askAs(seat, path)) as {Items?: Listed[]} | null)?.Items
  ?.map(({Id, Name, SeriesName, ParentIndexNumber, IndexNumber, RunTimeTicks, PremiereDate, OriginalLanguage}) => ({Id, Name, SeriesName, ParentIndexNumber, IndexNumber, RunTimeTicks, PremiereDate, OriginalLanguage})) ?? null;
const showsAt = (show: string) => `/Shows/${encodeURIComponent(show)}`, userAt = (seat: Seat) => `UserId=${encodeURIComponent(seat.upId)}`;
// A season's list holds that season alone, whatever the server sent back (one that does not take Season= sends the whole show's).
const seasonOf = (seat: Seat, show: string, n: number) => lookUp(seat, `${show}:${n}`, async () => (await listedAt(seat, `${showsAt(show)}/Episodes?${userAt(seat)}&Season=${n}`))?.filter(episode => episode.ParentIndexNumber === n) ?? null);
// The show's seasons, by number, as its Seasons list names them.
const seasonsOf = (seat: Seat, show: string) => lookUp(seat, `${show}:seasons`, async () => ((await askAs(seat, `${showsAt(show)}/Seasons?${userAt(seat)}`)) as {Items?: {IndexNumber?: unknown}[]} | null)?.Items
  ?.map(one => one.IndexNumber).filter((n): n is number => Number.isInteger(n)) ?? null);
function factsFor(seat: Seat, item: string, playback: boolean): Promise<Facts | null> | undefined {
  const {kind, show, season} = packedKind(item), ask = (path: string) => askAs(seat, path);
  if (kind === 4) {
    const shows = showsAt(show), user = userAt(seat), listed = (path: string) => listedAt(seat, path), inSeason = (n: number) => seasonOf(seat, show, n);
    const whole = () => lookUp(seat, show, () => listed(`${shows}/Episodes?${user}`)).then(list => list ? episodeFacts(list, item) : null);
    return lookUp(seat, `e:${item.toLowerCase()}`, async () => {
      if (season === null) return whole();
      const [own, numbers] = await Promise.all([inSeason(season), seasonsOf(seat, show)]);
      if (!own?.some(episode => sameId(episode.Id, item)) || !numbers) return whole();
      const aired = [...new Set(numbers.filter(n => n >= 1))].sort((a, b) => a - b);
      const edge = async (order: number[]) => {for (const n of order.slice(0, EDGE_TRIES)) {const years = airedYears(n === season ? own : await inSeason(n) ?? []); if (years) return years;} return null;};
      const [first, last] = await Promise.all([edge(aired), edge([...aired].reverse())]);
      return first && last ? episodeFacts(own, item, '', [first[0], last[1]]) : whole();
    });
  }
  if (!playback || kind === 2) return undefined;
  // A film's details usually pass through here just before a play, and leave its facts behind (rightFirst), so this call is made
  // only when they did not.
  return lookUp(seat, `f:${item.toLowerCase()}`, async () => itemFacts((await ask(`/Users/${encodeURIComponent(seat.upId)}/Items/${encodeURIComponent(item)}`) ?? {}) as Listed));
}
/* The episode after this one, as the person's own server lists the show (for asking its versions ahead: warm.ts): the next in its season by
   number, else the first of the next season after it (none after specials, season 0), its packed id; null when there is none, when that
   one has not come out yet (a day to come; one with no day is taken as out), or when the lists cannot be had. From the season's own list
   (seasonOf, kept with the facts' look-ups: the episode's own, read as it was opened, is usually held already), never the whole show's. */
async function nextEpisode(seat: Seat, item: string): Promise<string | null> {
  const {kind, show, season} = packedKind(item), number = parseInt(item.toLowerCase().replace(/-/g, '').slice(22, 26), 16);
  if (kind !== 4 || season === null) return null;
  const numbered = (list: Listed[] | null, after: number) => (list ?? []).filter(one => typeof one.Id === 'string' && Number.isInteger(one.IndexNumber) && one.IndexNumber! > after).sort((a, b) => a.IndexNumber! - b.IndexNumber!)[0];
  const out = (one: Listed | undefined) => one && !(Date.parse(one.PremiereDate ?? '') > Date.now()) ? one.Id! : null;
  const own = await seasonOf(seat, show, season);
  if (!own) return null;
  const next = numbered(own, number);
  if (next) return out(next);
  const after = season ? (await seasonsOf(seat, show))?.filter(n => n > season).sort((a, b) => a - b)[0] : undefined;
  return after === undefined ? null : out(numbered(await seasonOf(seat, show, after), 0));
}
/* What TMDB lists under a film's or show's own name (versions.ts, Kin: the kin part, and whether a same-name work exists): one
   search, its first page, asked the first time anyone in the hub opens the title (its details or its versions) and kept in
   rows_cache with the hub's other TMDB answers (TMDB_OWNER, 'kin:' and the title's id), so a later play asks nothing; let go
   with them when nobody has asked in three days (foryou.ts, and forget.ts once a day). The name searched for and the title's TMDB id
   come from the person's own server (its item: an episode's SeriesName can carry a year or a country). With no TMDB key, no TMDB
   id, or no answer, `others` is null (no kin; the length exception is made as if no same-name work existed) and nothing is kept,
   so it is asked again after an hour. Only titles, never anything about a person, are sent to TMDB.
   For a film out in the last half year (RECENT: by the first day their server names, else its year), TMDB is asked twice more,
   beside the search: for its details with its release dates (one call: `home`, the first day it is out at home, for a fake of a
   film still in cinemas), and, when TMDB puts it in a series, for that series' films (`parts`, for its series' first film offered
   in its place). For an older film, or a show, neither is asked. When either of those fails, nothing is kept (asked again after an hour); while
   TMDB lists no release at home yet, what is kept is asked again after a day (KEEP_SOON), so a date listed since is seen. */
export const KEEP_KIN = 3 * 86400, KIN_KIND = 'kin:';
const KEEP_SOON = 86400, RECENT = 183 * 86400, KIN = (title: string) => `${KIN_KIND}${title.toLowerCase().replace(/-/g, '')}`;
type Dated = {release_date?: string; first_air_date?: string};
const yearOf = (work: Dated) => Number((work.release_date || work.first_air_date || '').slice(0, 4)) || 0;
// A film whose first day (their server's PremiereDate), else its year, is within RECENT of now, or later.
const recentFilm = (item: {PremiereDate?: string; ProductionYear?: number} | undefined) => {
  const day = Date.parse(item?.PremiereDate ?? ''), since = Date.now() - RECENT * 1000;
  return day ? day >= since : Number(item?.ProductionYear) >= new Date(since).getUTCFullYear();
};
function kinOf(env: Env, seat: Seat, item: string): Promise<Kin | null> | undefined {
  const {kind, show} = packedKind(item), title = kind === 4 ? show : kind === 1 ? item : '';
  if (!title) return undefined;
  return lookUp(seat, KIN(title), async () => {
    const row = await env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(seat.hub, TMDB_OWNER, KIN(title)).first<{at: number; items: string}>().catch(() => null);
    try {const kept = row ? JSON.parse(row.items) as Kin : null; if (kept && now() - row!.at < (kept.home === '' ? KEEP_SOON : KEEP_KIN)) return kept;} catch {/* asked again */}
    const it = (await aboutOf(seat, title))?.Items?.[0], name = it?.Name?.replace(/[【】]/g, '') ?? '';
    if (!name) return null;
    const packed = unpacked(title), id = Number(packed?.id.startsWith('tmdb:') ? packed.id.slice(5) : it?.ProviderIds?.Tmdb) || 0, key = id ? await getSecret<string>(env, seat.hub, HUB_OWNER, 'key:tmdb') : null;
    const ask = (path: string) => fetch(`${env.TMDB_API ?? 'https://api.themoviedb.org/3'}/${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key ?? '')}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}})
      .then(answer => answer.ok ? answer.json() : null).catch(() => null);
    type Found = Dated & {id?: number; name?: string; title?: string; original_name?: string; original_title?: string; original_language?: string; vote_count?: number};
    const workOf = (work: Found) => {const year = yearOf(work); return {name: work.name ?? work.title ?? '', original: work.original_name ?? work.original_title ?? '', votes: work.vote_count ?? 0, ...(year ? {year} : {})};};
    const recent = !!key && kind === 1 && recentFilm(it);
    const [got, details] = key ? await Promise.all([ask(`search/${kind === 1 ? 'movie' : 'tv'}?query=${encodeURIComponent(name)}`) as Promise<{results?: Found[]} | null>,
      recent ? ask(`movie/${id}?append_to_response=release_dates`) as Promise<{belongs_to_collection?: {id?: number} | null; release_dates?: {results?: {release_dates?: {type?: number; release_date?: string}[]}[]}} | null> : null]) : [null, null];
    // The film's release dates (types 4 digital, 5 disc, 6 TV, in any country): the first; '' for none listed; none when TMDB lists no date at all.
    const dates = (details?.release_dates?.results ?? []).flatMap(place => place.release_dates ?? []).filter(one => /^\d{4}-\d\d-\d\d/.test(one.release_date ?? ''));
    const home = dates.length ? dates.filter(one => [4, 5, 6].includes(Number(one.type))).map(one => one.release_date!.slice(0, 10)).sort()[0] ?? '' : undefined;
    const series = Number(details?.belongs_to_collection?.id) || 0, of = series ? await ask(`collection/${series}`) as {parts?: Found[]} | null : null;
    const parts = Array.isArray(of?.parts) ? of.parts.filter(work => work.id !== id && (work.vote_count ?? 0) >= 3).map(workOf) : undefined;
    const more = {...(parts ? {parts} : {}), ...(home !== undefined ? {home} : {})}, whole = !recent || (!!details && (!series || !!parts));
    if (!Array.isArray(got?.results)) return {title: name, names: [], others: null, ...more};
    const self = got.results.find(work => work.id === id), names = [self?.name ?? self?.title, self?.original_name ?? self?.original_title].filter((text): text is string => !!text);
    const kin: Kin = {title: name, names, ...(typeof self?.original_language === 'string' && self.original_language ? {language: self.original_language.slice(0, 20)} : {}), others: got.results.filter(work => work.id !== id && (work.vote_count ?? 0) >= 3).map(workOf), ...more};
    if (!whole) return kin;
    await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(seat.hub, TMDB_OWNER, KIN(title), now(), JSON.stringify(kin)).run().catch(() => null);
    return kin;
  });
}
/* Two versions' Ids exchanged for this person and title (versions.ts, arranged), so an app that later names a version by the Id it
   was shown (playing it from /Videos/{id}/stream?MediaSourceId=, or choosing it) reaches that version on their server. Kept in
   rows_cache ('first:' and the title's id), by hub and person, for a day: another copy may serve the next request. Written
   before the answer goes, whenever it changes, so the app never holds an exchange the row does not; each running copy trusts
   what it last read for twenty seconds only (as with seats), then reads the row again. Ones past their day go once a day (forget.ts). */
export const PAIR_KEEP = 86400, PAIR_KIND = 'first:';
const pairs = new Map<string, {pair: Pair | null; at: number; read: number}>(), PAIR_TRUST = 20, FIRST = (item: string) => `${PAIR_KIND}${item.toLowerCase().replace(/-/g, '')}`;
const pairAt = (seat: Seat, item: string) => `${seat.hub}/${seat.person}/${FIRST(item)}`;
async function pairOf(env: Env, seat: Seat, item: string): Promise<Pair | null> {
  const known = pairs.get(pairAt(seat, item));
  if (known && now() - known.read < PAIR_TRUST) return known.pair;
  const row = await env.DB.prepare('SELECT items, at FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(seat.hub, seat.person, FIRST(item)).first<{items: string; at: number}>().catch(() => null);
  let pair: Pair | null = null;
  try {if (row && now() - row.at < PAIR_KEEP) pair = JSON.parse(row.items) as Pair;} catch {pair = null;}
  if (pairs.size > 5000) pairs.clear();
  pairs.set(pairAt(seat, item), {pair, at: row?.at ?? 0, read: now()});
  return pair;
}
async function keepPair(env: Env, seat: Seat, item: string, pair: Pair | null) {
  const known = pairs.get(pairAt(seat, item)), same = !!known && JSON.stringify(known.pair) === JSON.stringify(pair) && now() - known.read < PAIR_TRUST && (!pair || now() - known.at < PAIR_KEEP / 2);
  if (same) return;
  if (pairs.size > 5000) pairs.clear();
  pairs.set(pairAt(seat, item), {pair, at: now(), read: now()});
  const write = pair ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(seat.hub, seat.person, FIRST(item), now(), JSON.stringify(pair))
    : env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(seat.hub, seat.person, FIRST(item));
  await write.run().catch(() => null);
}
/* The stream address kept for each version, so a title opens when the person's server cannot say where it plays. When their AIOMetadata
   restarts it loses the versions it handed out (they live in its memory, 12 hours at most: learned:L-PL-13), and the app's
   /Videos/{id}/stream gets a 404 or no answer, while what it would send the app to (each version's Path: AIOStreams' own address for the
   file) still plays: in the 2 Dec 2026 outage 17 of 26 stream requests failed so while every PlaybackInfo was answered. So when their
   server answers PlaybackInfo (or MediaSources), the Path of each version is kept by hub, person and title (rows_cache, STREAM_KIND), for
   STREAM_KEEP, sealed as secrets are (AES-GCM 'v1.', the hub, person and kind in what it is sealed with: util.ts, seal), merged with what
   was kept (a version asked for alone comes alone), by each version's own id (the version record's, offered), which the app's stream
   request is turned to as it comes in (versionNamed), whichever Id it names it by. Only an outside http(s) address: never one on their
   server, on AIOStreams' player mount, or carrying their sign-in, and never a placeholder. When their server answers that version's
   stream request with a 404, a 5xx or nothing within STREAM_WAIT, the app is sent to the kept address instead (302, as their server
   would). STREAM_KEEP is a day: as long as AIOStreams keeps what its address points at by default (playbackLinkValidity), and past
   AIOMetadata's 12 hours. Never logged; gone with the person, the hub and after STREAM_KEEP (forget.ts, once a day). */
export const STREAM_KEEP = 86400, STREAM_KIND = 'stream:';
const STREAM_WAIT = 5000, STREAMS_MOST = 40;
const streamKind = (item: string) => `${STREAM_KIND}${item.toLowerCase().replace(/-/g, '')}`;
async function keptStreams(env: Env, seat: Seat, item: string): Promise<Record<string, string>> {
  const kind = streamKind(item), row = await env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(seat.hub, seat.person, kind).first<{at: number; items: string}>().catch(() => null);
  if (!row || now() - row.at >= STREAM_KEEP) return {};
  return await unseal<Record<string, string>>(env, `${seat.hub}/${seat.person}/${kind}`, row.items) ?? {};
}
async function keepStreams(env: Env, seat: Seat, item: string, addresses: Record<string, string>) {
  const theirs = [new URL(seat.base).origin, env.UP_ORIGIN + MOUNT, seat.up, seat.upId].filter(Boolean);
  const found = Object.fromEntries(Object.entries(addresses).filter(([, path]) => /^https?:\/\/[^/\s]+/i.test(path) && path.length <= 4000 && !theirs.some(part => path.includes(part))));
  if (!Object.keys(found).length) return;
  const kind = streamKind(item), all = Object.entries({...await keptStreams(env, seat, item), ...found}).slice(-STREAMS_MOST);
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(seat.hub, seat.person, kind, now(), await seal(env, `${seat.hub}/${seat.person}/${kind}`, Object.fromEntries(all))).run();
}
/* A play's file (learned:L-PL-13, D-PL-1). Where a device was sent for the start of a title's file is where it is sent for every
   other part of it: the bytes after the first come from wherever the first came from, and nobody is asked again where that is.
   - Kept: when a read from the file's start (`opens`: no Range, or one from byte 0) is answered with a redirect to an outside
     address, by their server or from the kept addresses above, that address is kept for that device (its sign-in) and title
     (rows_cache, PLAY_KIND, the title's id and the device's), sealed as those are, with the version's own id when it is sure (`v`: the
     kept address it equals, else the version the app named; never a guess from a read that named the title alone). Written before the
     answer goes, and only when it changed. The next start read replaces it: a fresh open may be a fresh pick.
   - Used: a read of any other part (a Range past byte 0, or the file's end: `bytes=-N`) is sent straight there, their server not
     asked: AIOStreams' address asks debrid for a fresh link at every read, and their AIOMetadata would only look up where to send it,
     which it forgets in 12 hours and may then answer with another file, or none (the 30 Dec loop). A read that names another version
     than the one kept goes to that version's kept address; with nothing kept, their server is asked for the version by its own id, so
     it answers that file or none, never the first of a fresh list.
   - The same part asked again within SAME_WITHIN, SAME_AGAIN times running, says the address no longer plays: their server is asked
     for that same version anew (by its own id, only when it is sure), and what it answers is kept from then on.
   - Never spinning: FAILED_MOST failures passed to the app in a row (a 4xx but a 401, a 5xx, no answer; each within SAME_WITHIN of
     the last), or the same part sent somewhere SAME_MOST times running, and the play is ended: the read is answered as the gate's
     clip answers a part (gateClip: a 206 at the place asked for that ends there, so the app's play stops rather than asking again;
     learned:L-PL-12), the clip is kept as handed over (clipServed: the stop and the tick that follow are the clip's, never a watch),
     and for ENDED_HOLD every read of that title from that device is answered so, in every running copy (rows_cache, ENDED_KIND),
     nothing asked of anyone, and held on for as long as the app keeps asking. Asking for the title's versions again (a press of play) lifts it at once. Every one of those requests
     still counts on the person (learned:D-CO-6): the app stopping is the fix.
   What is lost by not asking their server: its viewing-hours and age checks between the open and the end (made as the title opened;
   the hub's own pause lets a play under way finish too, learned:D-CO-8), and its note of the file's length on each read (set at the
   open). Kept PLAY_KEEP from the open (forget.ts, once a day); gone with the person and the hub; never logged. */
export const PLAY_KEEP = 7 * 86400, PLAY_KIND = 'play:', ENDED_KIND = 'ended:', ENDED_HOLD = 120;
const SAME_WITHIN = 30, SAME_AGAIN = 3, SAME_MOST = 20, FAILED_MOST = 5;
interface Play {a: string; v: string}
interface FileRows {kept: Record<string, string>; play: Play | null; ended: boolean}
const playKind = (kind: string, item: string, screen: string) => `${kind}${idOf(item)}:${screen}`;
// (What is kept for a file read, in one trip: the versions' addresses, this device's play, and whether it was ended.)
async function fileRows(env: Env, seat: Seat, item: string): Promise<FileRows> {
  const stream = streamKind(item), play = playKind(PLAY_KIND, item, seat.screen), ended = playKind(ENDED_KIND, item, seat.screen), got: FileRows = {kept: {}, play: null, ended: false};
  const rows = (await env.DB.prepare('SELECT kind, at, items FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind IN (?3, ?4, ?5)').bind(seat.hub, seat.person, stream, play, ended).all<{kind: string; at: number; items: string}>()).results;
  for (const row of rows) {
    if (row.kind === ended) got.ended = !!seat.screen && now() - row.at < ENDED_HOLD;
    else if (row.kind === play) {if (seat.screen && now() - row.at < PLAY_KEEP) got.play = await unseal<Play>(env, `${seat.hub}/${seat.person}/${play}`, row.items);}
    else if (now() - row.at < STREAM_KEEP) got.kept = await unseal<Record<string, string>>(env, `${seat.hub}/${seat.person}/${stream}`, row.items) ?? {};
  }
  return got;
}
async function keepPlay(env: Env, seat: Seat, item: string, play: Play) {
  if (!seat.screen || !/^https?:\/\/[^/\s]+/i.test(play.a) || play.a.length > 4000) return;
  const kind = playKind(PLAY_KIND, item, seat.screen);
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(seat.hub, seat.person, kind, now(), await seal(env, `${seat.hub}/${seat.person}/${kind}`, play)).run();
}
const endPlay = (env: Env, seat: Seat, item: string) => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at')
  .bind(seat.hub, seat.person, playKind(ENDED_KIND, item, seat.screen), now(), '1').run();
// (The title's versions asked for by that device: an ended play of it may be tried again.)
const endedGone = (env: Env, seat: Seat, item: string) => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(seat.hub, seat.person, playKind(ENDED_KIND, item, seat.screen));
/* A read that opens the file: no Range, or one from byte 0. Any other (a part past the start, the file's end, several parts) carries a
   play on. */
const opens = (range: string | null) => range == null || /^bytes=0+-\d*$/i.test(range.replace(/\s+/g, ''));
/* How a device's reads of a title have gone, in this running copy: the part last asked for and how many times running it was (`same`),
   and how many failures in a row went back to the app (`failed`). Counted only while each comes within SAME_WITHIN of the last: a
   paused player that reconnects at the same place every few minutes (learned:L-DL-04) is not asking again. */
const fileReads = new Map<string, {range: string; same: number; failed: number; at: number}>();
function readOf(key: string, range: string | null) {
  const time = now(), known = fileReads.get(key), live = known && time - known.at <= SAME_WITHIN ? known : null, part = range ?? '';
  const next = {range: part, same: live && live.range === part ? live.same + 1 : 1, failed: live?.failed ?? 0, at: time};
  if (fileReads.size > 5000) fileReads.clear();
  fileReads.set(key, next);
  return next;
}
/* Subtitles from the subtitle sources (external tracks) in other languages than the person's, and ones that came back marked as
   failed, are left out of what the apps are shown: AIOStreams passes on every language OpenSubtitles has (40 tracks in 24
   languages for one film), and names a failed source with ❌ where the language goes. A file's own tracks are never touched,
   nor is any track's Index (the apps ask for a track by it). Languages are the person's subtitle languages (their own, their
   group's or the hub's); with none chosen, every language stays. */
function languagesOf(saved: string | null): string[] {
  let names: unknown; try {names = saved ? JSON.parse(saved) : [];} catch {names = [];}
  return Array.isArray(names) ? names.flatMap(name => LANGUAGES.find(language => language.name === String(name))?.tracks ?? []) : [];
}
/* Subtitles (src/settings.tsx; learned:L-PL-02). A person's choice of when subtitles come on, as the apps read it: in the user they get
   (signing in, /Users/Me, /Users/{id}, /Users), SubtitleMode and SubtitleLanguagePreference (their first subtitle language, else their
   first audio one, as a track names it: "eng"), over what their server says (AIOMetadata 4.2.3 says Default and no language, for
   everyone; an app's own POST of its settings there is kept by it, and still said over); and in each version of a title, the subtitle it
   starts with (DefaultSubtitleStreamIndex), picked as a Jellyfin server picks it for that mode (its MediaStreamSelector), since their
   server leaves it unset: an app that plays what the server picks follows the person's choice whatever it reads of the user. Smart: in
   their language when the audio is in another, else only forced lines; audio that names no language is taken as theirs (most such files
   are), unless the title's original language is known and is not theirs: then it is taken as the original's, and gets their full lines
   (learned:L-PL-04, amended 29 Dec). Always: in their language, full lines before forced. Only forced: forced lines in their language,
   else ones that name no language (never another language's: a French "forced" track on an English film is French lines for French
   viewers, 29 Dec), theirs first. Never: none (-1). As the file
   says (Default): left as their server gave it; so is a version with no subtitles, and one with none in their language where
   theirs is called for. Their language is any of their subtitle languages (else audio), in their order; never
   their per-show choices (not kept). */
const MODES: Record<SubtitleMode, string> = {smart: 'Smart', always: 'Always', forced: 'OnlyForced', never: 'None', file: 'Default'};
const modeOf = (saved: string | null): SubtitleMode => SUBTITLE_MODES.includes(saved as SubtitleMode) ? saved as SubtitleMode : 'smart';
const wantedOf = (seat: Pick<Seat, 'subs' | 'audio'>) => seat.subs.length ? seat.subs : seat.audio;
/* Audio and subtitles, as AIOStreams reads them from a user's Configuration (worker/front.ts: configured, playbackChoice; AIOStreams
   preferences.ts: userConfiguration). The hub owns these fields from the person's resolved audio and subtitle settings, and writes them
   into every user and configuration answer and over every configuration save, so AIOStreams follows them on other devices and picks
   them per show too, not only in the versions the hub arranges. Other fields of its configuration are left as they are. */
type Playback = Pick<Seat, 'subs' | 'audio' | 'mode' | 'sound'>;
const USER = /^\/users(\/[^/]+)?$/, CONFIG = /^\/users(?:\/([^/]+))?\/configuration$/;
const AUDIO_TYPES = ['main', 'description', 'commentary'], SUBTITLE_TYPES = ['normal', 'sdh', 'forced', 'signs'];
/* AIOStreams' own defaults for the fields the hub leaves alone (preferences.ts, userConfiguration). */
const defaultConfiguration = () => ({
  AudioLanguagePreference: '', AudioLanguages: [] as string[], PlayDefaultAudioTrack: true, AudioTypes: [...AUDIO_TYPES],
  SubtitleLanguagePreference: '', SubtitleLanguages: [] as string[], SubtitleTypes: [...SUBTITLE_TYPES], ListPreferredSubtitlesOnly: true,
  DisplayMissingEpisodes: true, GroupedFolders: [] as string[], SubtitleMode: 'Default', DisplayCollectionsView: false,
  EnableLocalPassword: false, OrderedViews: [] as string[], LatestItemsExcludes: [] as string[], MyMediaExcludes: [] as string[],
  HidePlayedInLatest: true, RememberAudioSelections: true, RememberSubtitleSelections: true, EnableNextEpisodeAutoPlay: true, CastReceiverId: '',
});
/* One Jellyfin language code per language from the track lists a seat holds ("eng", "en" -> "eng"), in their order, at most 10. */
const onePerLanguage = (codes: string[]) => {
  const out: string[] = [];
  for (const code of codes) {const pick = LANGUAGES.find(one => one.tracks.includes(code))?.tracks[0] ?? code; if (/^[a-z]{2,3}$/.test(pick) && !out.includes(pick)) out.push(pick);}
  return out.slice(0, 10);
};
const mappedConfig = (seat: Playback) => {
  const mine = onePerLanguage(seat.audio), subs = onePerLanguage(wantedOf(seat));
  // original: the title's original language, then whatever the file marks; mine: theirs in order, then the original; file: the file's own.
  const audio = seat.sound === 'file' ? [] : seat.sound === 'original' ? ['OriginalLanguage']
    : mine.length >= 10 ? [...mine.slice(0, 9), 'OriginalLanguage'] : [...mine, 'OriginalLanguage'];
  return {
    AudioLanguagePreference: audio[0] ?? '', AudioLanguages: audio, PlayDefaultAudioTrack: seat.sound === 'file', AudioTypes: [...AUDIO_TYPES],
    SubtitleLanguagePreference: subs[0] ?? '', SubtitleLanguages: subs, SubtitleTypes: [...SUBTITLE_TYPES], ListPreferredSubtitlesOnly: true,
    SubtitleMode: MODES[seat.mode], RememberAudioSelections: false, RememberSubtitleSelections: false,
  };
};
const configuration = (seat: Playback) => ({...defaultConfiguration(), ...mappedConfig(seat)});
function configured(user: unknown, seat: Playback) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) return;
  const config = (user as {Configuration?: unknown}).Configuration;
  if (config && typeof config === 'object' && !Array.isArray(config)) Object.assign(config, mappedConfig(seat));
}
/* The user (or the list of one) an app reads, saying the person's audio and subtitles, and the hub's everyone id (appdefaults.ts).
   Anything else as it came. */
function subtitled(text: string, seat: Playback & {alias?: string; avatar?: string}, everyone: string) {
  let user: unknown; try {user = JSON.parse(text);} catch {return text;}
  for (const one of Array.isArray(user) ? user : [user]) {
    configured(one, seat); withEveryone(one, everyone);
    if (one && typeof one === 'object' && !Array.isArray(one) && typeof (one as {Name?: unknown}).Name === 'string') {
      const shown = one as {Name: string; PrimaryImageTag?: string};
      if (seat.alias) shown.Name = seat.alias;
      shown.PrimaryImageTag = avatarTagFor(shown.Name, seat.avatar);
    }
  }
  return JSON.stringify(user);
}
function configurationShown(text: string, seat: Playback) {
  try {const value = JSON.parse(text); if (!value || typeof value !== 'object' || Array.isArray(value)) return text; Object.assign(value, mappedConfig(seat)); return JSON.stringify(value);} catch {return text;}
}
/* The subtitle a version starts with, by the person's mode (above): an index of its streams, -1 for none, or undefined to leave it; and
   the choice said for Activity (`said`, kept on the sitting that plays it: offered, note): the track picked, its language and its name
   ("English · Full"), or none and why, then the mode's reason in brackets ("(Always)"); '' for As the file says, where nothing is chosen,
   and for a version with no subtitles.
   Whether a track holds every line or only the forced ones is read from its name first, then its flag (forcedOnly). */
type Track = {Type?: unknown; Index?: unknown; Language?: unknown; IsForced?: unknown; IsDefault?: unknown; Title?: unknown; DisplayTitle?: unknown};
/* Releases mislabel the forced flag (learned:L-PL-04: "English - Full (Forced)" flagged forced beside "English - Signs-Songs" not):
   a name saying full, dialogue or SDH holds every line; one saying signs, songs, forced or foreign parts only the forced ones; a name
   saying neither, its flag. The name is its Title, else the label the server made of it (DisplayTitle). */
const FULL_LINES = /\b(full|dialogue|dialog|sdh)\b/i, FORCED_LINES = /\b(signs?|songs?|forced|foreign)\b/i;
const trackName = (track: Track) => typeof track.Title === 'string' && track.Title.trim() ? track.Title : typeof track.DisplayTitle === 'string' ? track.DisplayTitle : '';
export const forcedOnly = (track: Track) => {const name = trackName(track); return FULL_LINES.test(name) ? false : FORCED_LINES.test(name) ? true : !!track.IsForced;};
const WHY: Record<SubtitleMode, string> = {smart: '', always: 'Always', forced: 'Only forced lines', never: 'Never', file: ''};
export function subtitlePick(source: {MediaStreams?: unknown; DefaultAudioStreamIndex?: unknown}, mode: SubtitleMode, wanted: string[], original = ''): {index?: number; said: string} {
  if (mode === 'file' || !Array.isArray(source.MediaStreams)) return {said: ''};
  const streams = source.MediaStreams as Track[], lang = (track: Track) => String(track.Language ?? '').toLowerCase().split(/[-_]/)[0], theirs = (track: Track) => wanted.includes(lang(track));
  const unnamed = (track: Track) => !lang(track) || lang(track) === 'und';
  const subs = streams.filter(track => track.Type === 'Subtitle' && typeof track.Index === 'number'), rank = (track: Track) => {const at = wanted.indexOf(lang(track)); return at < 0 ? wanted.length : at;};
  const best = (list: Track[]) => [...list].sort((a, b) => rank(a) - rank(b))[0];
  const audios = streams.filter(track => track.Type === 'Audio'), audio = audios.find(track => track.Index === source.DefaultAudioStreamIndex) ?? audios[0];
  // (Audio that names no language, on a title whose original language is known and not theirs: most likely the original's. Their
  // full lines cost a tap to turn off where it was a dub after all; none, on audio they can't follow, costs the episode.)
  const guessed = !!audio && unnamed(audio) && !!languageKey(original) && !wanted.some(code => sameLanguage(code, original));
  const foreign = !!audio && (unnamed(audio) ? guessed : !theirs(audio));
  const full = best(subs.filter(track => theirs(track) && !forcedOnly(track))) ?? best(subs.filter(theirs)), forced = best(subs.filter(track => forcedOnly(track) && (theirs(track) || unnamed(track))));
  const why = `(${WHY[mode] || (guessed ? 'the audio names no language, the title’s isn’t yours' : foreign ? 'the audio isn’t in your language' : 'the audio is in your language')})`;
  if (!subs.length) return {said: ''};
  // Theirs called for and none there: left as their server gave it (the app's own choice), as a Jellyfin server would fall back.
  const wantsTheirs = mode === 'always' || (mode === 'smart' && foreign), picked = mode === 'never' ? undefined : mode === 'forced' ? forced : wantsTheirs ? full : forced;
  if (picked) return {index: picked.Index as number, said: `${trackSaid(picked, lang(picked))} ${why}`};
  return wantsTheirs ? {said: `none in your language ${why}`} : {index: -1, said: `${mode === 'never' ? 'off' : 'no forced lines'} ${why}`};
}
const subtitleIndex = (source: {MediaStreams?: unknown; DefaultAudioStreamIndex?: unknown}, mode: SubtitleMode, wanted: string[], original = '') => subtitlePick(source, mode, wanted, original).index;
/* A track as Activity says it: its language's name, then its name without the language and the brackets a mislabel adds ("English -
   Full (Forced)" is "English · Full"), at most 40 characters; with no name of its own, "forced lines" for one that holds only those. */
function trackSaid(track: Track, code: string) {
  const language = LANGUAGES.find(one => one.tracks.includes(code))?.name ?? (code && code !== 'und' ? code.toUpperCase() : '');
  let name = trackName(track).trim();
  if (language) name = name.replace(new RegExp(`^${language.replace(/[^a-z]/gi, '')}\\b`, 'i'), '');
  name = name.replace(/[([](forced|default)[)\]]/gi, '').replace(/^[\s\-–:·|,]+|[\s\-–:·|,]+$/g, '').replace(/^[([](.*)[)\]]$/, '$1').trim().slice(0, 40);
  return [language, name || (forcedOnly(track) ? 'forced lines' : '')].filter(Boolean).join(' · ') || 'a track with no language';
}
/* Audio (src/settings.tsx; the owner, 9 Dec 2026): the track each version starts with (DefaultAudioStreamIndex), picked before its
   subtitle (startingSubtitles reads it), by the person's choice, inherited like Subtitles:
   - Original language (the default): the first track in the title's original language (originalFor), else the file's default as their
     server gave it (AIOMetadata 4.2.3 gives every version track 1: streams.ts, mediaSourceFor);
   - My language when there is one: the first track in one of their audio languages, theirs in their order, else Original's choice;
   - The file's default: as their server gave it.
   Languages are matched by meaning, whatever the form: "ja", "jpn" and "ja-JP" are one (sameLanguage). Versions are never moved here. A
   version with fewer than two audio tracks, or none in the language, is left as it came; so is any version when nothing says the
   title's original language. */
const AUDIO_SAID: Record<string, string> = {cn: 'zh'};
const soundOf = (saved: string | null): AudioMode => AUDIO_MODES.includes(saved as AudioMode) ? saved as AudioMode : 'original';
// One code per language: the table's own group first (LANGUAGES: "pob" is Portuguese), else the code as a locale names it ("jpn", "fre"
// and "ja-JP" are "ja"); TMDB's "cn" (Cantonese) is taken as Chinese, the language its tracks are labelled in. '' for none.
export function languageKey(code: unknown): string {
  const plain = String(code ?? '').trim().toLowerCase().split(/[-_]/)[0];
  if (!plain || plain === 'und' || plain === 'mul' || plain === 'zxx' || !/^[a-z]{2,3}$/.test(plain)) return '';
  const listed = LANGUAGES.find(one => one.tracks.includes(plain));
  if (listed) return listed.name.toLowerCase();
  if (AUDIO_SAID[plain]) return languageKey(AUDIO_SAID[plain]);
  try {const canonical = Intl.getCanonicalLocales(plain)[0]?.toLowerCase().split('-')[0] ?? plain; const again = LANGUAGES.find(one => one.tracks.includes(canonical)); return again ? again.name.toLowerCase() : canonical;} catch {return plain;}
}
/* The codes tracks name a language by (LANGUAGES: "ja" is "jpn" and "ja"), for the title's original language when it is not one of
   `mine` (their audio languages); none when it is, or when nothing says it. A language the table lacks: its code as given. */
export function originalCodes(original: string, mine: string[]): string[] {
  const key = languageKey(original);
  if (!key || mine.some(code => languageKey(code) === key)) return [];
  return LANGUAGES.find(one => one.name.toLowerCase() === key)?.tracks ?? [key];
}
export const sameLanguage = (a: unknown, b: unknown) => {const one = languageKey(a); return !!one && one === languageKey(b);};
export function audioPick(source: {MediaStreams?: unknown; DefaultAudioStreamIndex?: unknown}, sound: AudioMode, original: string, mine: string[]): number | undefined {
  if (sound === 'file' || !Array.isArray(source.MediaStreams)) return undefined;
  const audios = (source.MediaStreams as Track[]).filter(track => track?.Type === 'Audio' && typeof track.Index === 'number');
  if (audios.length < 2) return undefined;
  const first = original ? audios.find(track => sameLanguage(track.Language, original)) : undefined;
  if (sound === 'mine') {
    const keys = mine.map(languageKey).filter(Boolean), rank = (track: Track) => {const at = keys.indexOf(languageKey(track.Language)); return at < 0 ? keys.length : at;};
    const theirs = audios.filter(track => rank(track) < keys.length).sort((a, b) => rank(a) - rank(b))[0];
    if (theirs) return theirs.Index as number;
  }
  return first?.Index as number | undefined;
}
// Whether any version has a choice of audio to make: else nothing is waited for.
const choosable = (text: string) => {
  let answer: {MediaSources?: unknown}; try {answer = JSON.parse(text);} catch {return false;}
  return Array.isArray(answer?.MediaSources) && (answer.MediaSources as {MediaStreams?: unknown}[]).some(source => Array.isArray(source?.MediaStreams) && (source.MediaStreams as Track[]).filter(track => track?.Type === 'Audio').length > 1);
};
/* The title's original language: as the answer itself says it (a title's details), else as their server's item says it (the facts looked
   up beside the request: factsFor), else TMDB's (kinOf), waiting LATE_FACTS at most for both together, as rightFirst does. '' for none. */
async function originalFor(text: string, facts: Promise<Facts | null> | undefined, kin: Promise<Kin | null> | undefined): Promise<string> {
  try {const own = (JSON.parse(text) as {OriginalLanguage?: unknown}).OriginalLanguage; if (typeof own === 'string' && own.trim()) return own.trim();} catch {/* not an answer */}
  const late = new Promise<null>(done => setTimeout(() => done(null), LATE_FACTS));
  const known = facts ? await Promise.race([facts.catch(() => null), late]) : null;
  if (known?.original) return known.original;
  return (kin ? await Promise.race([kin.catch(() => null), late]) : null)?.language ?? '';
}
function startingAudio(text: string, seat: Pick<Seat, 'audio' | 'sound'>, original: string) {
  let answer: {MediaSources?: unknown}; try {answer = JSON.parse(text);} catch {return text;}
  if (!Array.isArray(answer?.MediaSources)) return text;
  let changed = false;
  for (const source of answer.MediaSources as Record<string, unknown>[]) {
    if (!source || typeof source !== 'object') continue;
    const at = audioPick(source, seat.sound, original, seat.audio);
    if (at === undefined) continue;
    if (at !== source.DefaultAudioStreamIndex) {source.DefaultAudioStreamIndex = at; changed = true;}
    // The file's own default mark moves to it too (IsDefault on its audio tracks): an app that starts on the track the file marks,
    // as Odin does with its Preferred audio on No Preference, starts on the same one as an app that reads DefaultAudioStreamIndex
    // (owner, 13 Dec: Odin played a film's Italian dub, marked default in the file, where Strand played its original English).
    for (const track of source.MediaStreams as Track[]) if (track?.Type === 'Audio' && typeof track.Index === 'number' && track.IsDefault !== (track.Index === at)) {track.IsDefault = track.Index === at; changed = true;}
  }
  return changed ? JSON.stringify(answer) : text;
}
function startingSubtitles(text: string, seat: Pick<Seat, 'subs' | 'audio' | 'mode'>, original = '') {
  if (seat.mode === 'file') return text;
  let answer: {MediaSources?: unknown}; try {answer = JSON.parse(text);} catch {return text;}
  if (!Array.isArray(answer?.MediaSources)) return text;
  const wanted = wantedOf(seat);
  for (const source of answer.MediaSources as Record<string, unknown>[]) {if (source && typeof source === 'object') {const at = subtitleIndex(source, seat.mode, wanted, original); if (at !== undefined) source.DefaultSubtitleStreamIndex = at;}}
  return JSON.stringify(answer);
}
/* Whether some version starts on audio that names no language (its default track, else its first): only then does the subtitle wait
   for the title's original language (subtitlePick, `guessed`). */
const unnamedAudio = (text: string) => {
  let answer: {MediaSources?: unknown}; try {answer = JSON.parse(text);} catch {return false;}
  return Array.isArray(answer?.MediaSources) && (answer.MediaSources as {MediaStreams?: unknown; DefaultAudioStreamIndex?: unknown}[]).some(source => {
    const audios = Array.isArray(source?.MediaStreams) ? (source.MediaStreams as Track[]).filter(track => track?.Type === 'Audio') : [];
    const audio = audios.find(track => track.Index === source.DefaultAudioStreamIndex) ?? audios[0];
    return !!audio && !languageKey(audio.Language);
  });
};
/* A subtitle track's name, for one whose name says no language (learned:L-PL-06): AIOMetadata names a file's own track by its raw
   language and format, so one with no language is "subrip", and a code is "eng subrip"; Strand shows that as it is. Such a track is
   named the language's name, what its own title says beside the format, where it came from, and its flags: "English · OpenSubtitles",
   "Unknown language · Forced". So is a file's own track whose name says its language, its format and Forced and nothing more
   ("English subrip", "Italian subrip Forced"): "English", "Italian · Forced"; and one so labelled whose Title says more, by that title
   ("English ass Forced", Title "Full": "English · Full"; learned:L-PL-08), Forced said only where the title says neither forced nor
   full lines (a release's forced flag on its full track is a mislabel: learned:L-PL-04). The formats are every subtitle codec's name
   (FFmpeg's, as AIOStreams reads a file's tracks and AIOMetadata puts them in the label) and AIOMetadata's own words for them (srt,
   vtt, sup, smi; subrip, webvtt, ass). One from OpenSubtitles with no release's name
   (AIOMetadata's "English (external)") is "English · OpenSubtitles", its Title "OpenSubtitles". A track whose name says more beside
   its language (a release's) is left as it is. DisplayTitle is what apps show; Title is filled only where there is none.
   Where a track came from: a file's own, or a subtitle source's (external): SubSource's when its title starts with SubSource's name
   (the hub's streams address puts it there: streams.ts, arranged; learned:D-SS-1), else OpenSubtitles'. SubSource's name is taken out
   of where AIOMetadata put it and said at the end, as AIOMetadata says "(external)": "English (SubSource)", "English 2 (SubSource)",
   "English - <release> - SDH (SubSource)"; its Title is the release's name, else that. */
type Named = {Type?: unknown; IsExternal?: unknown; Language?: unknown; Title?: unknown; DisplayTitle?: unknown; IsForced?: unknown; IsHearingImpaired?: unknown};
const FORMATS = /\b(subrip|srt|ass|ssa|webvtt|vtt|pgs|pgssub|hdmv_pgs_subtitle|hdmv_text_subtitle|dvdsub|dvd_subtitle|dvb_subtitle|dvb_teletext|vobsub|sup|smi|sami|mov_text|tx3g|ttml|xsub|microdvd|eia_608|jacosub|realtext|subviewer1?|mpl2|vplayer|pjs|arib_caption|subtitles?|external|und|unknown)\b/gi;
// (Intl's names for the codes LANGUAGES does not list, made at first use: a runtime without them names those by the table alone.)
let spoken: Intl.DisplayNames | null | undefined;
export function languageName(code: string): string {
  const plain = code.trim().toLowerCase();
  if (!plain || plain === 'und') return '';
  const listed = LANGUAGES.find(one => one.tracks.includes(plain.split(/[-_]/)[0]))?.name;
  if (listed) return listed;
  try {spoken ??= new Intl.DisplayNames(['en'], {type: 'language', fallback: 'none'}); return spoken.of(plain) ?? '';} catch {spoken = null; return '';}
}
// A name with the formats, a code and the marks between words taken out: what it says beyond them.
const beyond = (text: string, code: string) => (code ? text.replace(new RegExp(`\\b${code.replace(/[^a-z]/gi, '')}\\b`, 'gi'), ' ') : text).replace(FORMATS, ' ').replace(/[\s()[\]\-–:·|,.]+/g, ' ').trim();
// SubSource's name where the hub put it, first in the title: alone (AIOMetadata numbering a repeat, "SubSource (2)"), or before a release.
const SUBSOURCE_SAID = /^SubSource(?: \((\d+)\))?$/, SUBSOURCE_FIRST = /^SubSource · /;
export const trackSource = (track: Named) => track?.IsExternal !== true ? '' : typeof track.Title === 'string' && (SUBSOURCE_SAID.test(track.Title.trim()) || SUBSOURCE_FIRST.test(track.Title.trim())) ? 'SubSource' : 'OpenSubtitles';
function subsourceNamed<T extends Named>(track: T, language: string): T {
  const title = String(track.Title).trim(), release = title.replace(SUBSOURCE_FIRST, '').replace(SUBSOURCE_SAID, '').trim();
  // AIOMetadata's display: its language label, then the title, then the flags, joined by " - " (subtitles.ts, subtitleTitles).
  let parts = typeof track.DisplayTitle === 'string' && track.DisplayTitle.trim() ? track.DisplayTitle.split(' - ').map(part => part.trim()) : [language || 'Unknown language', title];
  const at = parts.findIndex(part => SUBSOURCE_SAID.test(part) || SUBSOURCE_FIRST.test(part)), repeat = at >= 0 ? SUBSOURCE_SAID.exec(parts[at])?.[1] : undefined;
  if (at >= 0) parts = release ? parts.map((part, n) => n === at ? part.replace(SUBSOURCE_FIRST, '') : part) : parts.filter((_, n) => n !== at);
  // Apps that build a track's name from its language and Title (Strand: "English - <Title> (vtt)", the language taken off the Title's
  // front) and sort by the Title get "SubSource", "SubSource 2" or "SubSource · <release>": read as such, and after a file's own tracks.
  const said = repeat ? `SubSource ${repeat}` : 'SubSource', name = `${parts.filter(Boolean).join(' - ') || language || 'Unknown language'} (${said})`;
  return {...track, DisplayTitle: name, Title: release ? `${said} · ${release}` : said};
}
export function trackNamed<T extends Named>(track: T): T {
  if (track?.Type !== 'Subtitle') return track;
  const code = String(track.Language ?? '').split(/[-_]/)[0], language = languageName(String(track.Language ?? '')), from = trackSource(track);
  if (from === 'SubSource') return subsourceNamed(track, language);
  const shown = `${track.DisplayTitle ?? ''} ${track.Title ?? ''}`, said = language ? new RegExp(`\\b${language.replace(/[^a-z ]/gi, '')}\\b`, 'i') : null;
  // What a name says beyond its language (name or code), its format and Forced.
  const more = (text: string) => beyond(said ? text.replace(new RegExp(said, 'gi'), ' ') : text, code).replace(/\bforced\b/gi, ' ').trim();
  // A subtitle source's track with no release's name, as AIOMetadata gives it (subtitles.ts, subtitleTitles: its Title the language,
  // "English 2" for a repeat; its label "English (external)", "English - Forced (external)"): titled "OpenSubtitles" ("OpenSubtitles 2"),
  // as SubSource's are, since Strand names a track "<language> - <Title> (<format>)"; named "English · OpenSubtitles" with its flags.
  const display = typeof track.DisplayTitle === 'string' ? track.DisplayTitle.trim() : '', title = typeof track.Title === 'string' ? track.Title.trim() : '';
  if (from === 'OpenSubtitles' && !shown.includes('\u274c') && (/\(external\)$/i.test(display) || (!display && !more(title.replace(/\s\d+$/, ''))))) {
    const repeat = /\s(\d+)$/.exec(title)?.[1], titled = repeat ? `OpenSubtitles ${repeat}` : 'OpenSubtitles';
    const flags = display ? display.replace(/\s*\(external\)$/i, '').split(' - ').slice(1).map(part => part.trim()).filter(Boolean)
      : [track.IsForced === true ? 'Forced' : '', track.IsHearingImpaired === true ? 'SDH' : ''].filter(Boolean);
    return {...track, DisplayTitle: [language || 'Unknown language', titled, ...flags].join(' · '), Title: titled};
  }
  // A file's own track as AIOMetadata labels it, by its language, format and flag alone ("English subrip", "Italian subrip Forced",
  // "English ass Forced": jellyfin/streams.ts), which Strand shows as it is: named as one whose name says no language, with its Title
  // where that says more ("Full").
  const bare = track.IsExternal !== true && !more(display || title);
  // Named already: its language's name is in it, or, with no language known, anything beyond the format.
  if (!bare && (said ? said.test(shown) : beyond(shown, code))) return track;
  // Its own title as it is, where it says more than that (a release's name keeps its dots), without its language in front and the
  // brackets round the rest ("English [Full]" is "Full").
  const own = title && more(title) ? (language ? title.replace(new RegExp(`^${language.replace(/[^a-z ]/gi, '')}\\b[\\s\\-–:·|,]*`, 'i'), '') : title).replace(/^[[(]([^\])]*)[\])]$/, '$1').trim() || title : '';
  const name = [language || 'Unknown language', own, from, track.IsForced === true && !/forced/i.test(own) && !FULL_LINES.test(own) ? 'Forced' : '',
    track.IsHearingImpaired === true && !/\bsdh\b/i.test(own) ? 'SDH' : ''].filter(Boolean).join(' · ');
  return {...track, DisplayTitle: name, ...(typeof track.Title === 'string' && track.Title.trim() ? {} : {Title: name})};
}
/* A file's own subtitle tracks left out of what Strand is shown (learned:L-PL-08). Strand lists the server's subtitle tracks under
   "Downloaded" and fetches each as a file (/Videos/<id>/<version>/Subtitles/<index>/Stream.<its codec>), beside the file's own tracks
   that its player reads from the file itself ("In this file"). AIOMetadata 4.2.3 has no file for a file's own track (jellyfin/index.ts,
   subtitleHandler: only the external ones, from their index on; seen: Strand's Stream.ass, 404, 11 Dec), so in Strand each was a second,
   broken entry for a track it already lists ("English ass", "English ass Forced" beside "English [Full]", "English [Signs-Songs]").
   Only for Strand (by the app's name as it signed in), only a version's subtitle tracks that are not external; every other track,
   every Index and DefaultSubtitleStreamIndex stay as they are (Strand does not read the last: learned:L-PL-08). */
const STRAND = /^strand\b/i;
/* AIOStreams apps identify a version by its stable `aiostreams.id` (withOwnId), not the top-level Id they are shown. An Id exchange
   between two versions would make the app ask for one source by the other's Id: the hub would swap it back the wrong way and answer a
   different source than the one the app named. They still get the order (the version to follow first), never the exchange. */
const AIOSTREAMS = /^AIOStreams\b/i;
// The Odin app, by the name it signs in with: the one app that honours a version's RequiredHttpHeaders (PlaybackInfo, below).
const ODIN = /^odin\b/i;
function ownSubtitlesOut(text: string) {
  let answer: {MediaSources?: unknown; MediaStreams?: unknown}; try {answer = JSON.parse(text);} catch {return text;}
  const kept = (list: unknown) => Array.isArray(list) ? list.filter(track => !(track?.Type === 'Subtitle' && track.IsExternal !== true)) : list;
  if (Array.isArray(answer?.MediaSources)) for (const source of answer.MediaSources as {MediaStreams?: unknown}[]) if (source && typeof source === 'object') source.MediaStreams = kept(source.MediaStreams);
  if (answer && Array.isArray(answer.MediaStreams)) answer.MediaStreams = kept(answer.MediaStreams);
  return JSON.stringify(answer);
}
// Every version's subtitle tracks named (trackNamed), and the answer's own list of them.
function namedTracks(text: string) {
  let answer: {MediaSources?: unknown; MediaStreams?: unknown}; try {answer = JSON.parse(text);} catch {return text;}
  const named = (list: unknown) => Array.isArray(list) ? list.map(track => trackNamed(track as Named)) : list;
  if (Array.isArray(answer?.MediaSources)) for (const source of answer.MediaSources as {MediaStreams?: unknown}[]) if (source && typeof source === 'object') source.MediaStreams = named(source.MediaStreams);
  if (answer && Array.isArray(answer.MediaStreams)) answer.MediaStreams = named(answer.MediaStreams);
  return JSON.stringify(answer);
}
type Stream = {Type?: unknown; IsExternal?: unknown; Language?: unknown; Title?: unknown; DisplayTitle?: unknown};
const failedTrack = (stream: Stream) => `${stream.Language ?? ''} ${stream.Title ?? ''} ${stream.DisplayTitle ?? ''}`.includes('\u274c');
const ofLanguage = (stream: Stream, codes: string[]) => !codes.length || codes.includes(String(stream.Language ?? '').toLowerCase().split(/[-_]/)[0]);
const droppedTrack = (stream: Stream, codes: string[]) => stream?.Type === 'Subtitle' && stream.IsExternal === true && (failedTrack(stream) || !ofLanguage(stream, codes));
/* What an app was offered for subtitles when it asked to play (PlaybackInfo), from the answer already read for rightFirst, kept as
   counts by hub, person and hour (the subtitles table) so a subtitle source that stops working can be seen, and since when:
   - found: some version carries a track from a subtitle source (an external one) in the person's languages;
   - failed: one came back marked as failed (AIOStreams names a source that failed with ❌ in place of its language);
   - none: neither, which is either a source that said nothing or a title it has nothing for in their languages;
   - unlabelled: the first version's own tracks name no language (the apps then show "Track 1" or the format);
   - itself: the first version's own tracks hold a subtitle in one of their languages (not one only for foreign lines);
   - empty: there were no versions at all (none of the others is counted then).
   The first version is the one AIOStreams sent first, before the hub moved any (rightFirst). Counts only, never the title or a
   track. `dropped`: some track is to be left out (above). */
interface Subtitles {found: boolean; failed: boolean; unlabelled: boolean; itself: boolean; empty?: boolean; dropped?: boolean}
function subtitlesOf(sources: Source[], codes: string[] = []): Subtitles {
  const tracks = (source: Source) => (Array.isArray(source.MediaStreams) ? source.MediaStreams as Stream[] : []).filter(stream => stream?.Type === 'Subtitle');
  let found = false, failed = false, dropped = false;
  for (const source of sources) for (const stream of tracks(source)) {
    if (stream.IsExternal !== true) continue;
    if (failedTrack(stream)) failed = true; else if (ofLanguage(stream, codes)) found = true;
    if (droppedTrack(stream, codes)) dropped = true;
  }
  const own = sources[0] ? tracks(sources[0]).filter(stream => stream.IsExternal !== true) : [];
  return {found, failed, dropped, unlabelled: own.length > 0 && own.every(stream => !stream.Language || stream.Language === 'und'), itself: own.some(stream => !!stream.Language && stream.Language !== 'und' && (stream as {IsForced?: unknown}).IsForced !== true && ofLanguage(stream, codes))};
}
// (Kept KEEP_SUBTITLES hours: forget.ts lets older ones go once a day.)
const HOUR = 3600;
export const KEEP_SUBTITLES = 90 * 24;
/* A subtitle file that came back with no line of a subtitle (cue.ts, refused; learned:D-SS-2): the person picked a subtitle and
   got none, a failure they saw, counted against OpenSubtitles, the one source seen sending such a file (every one seen carried its stamp), in their hour's subtitle counts (`opensubtitles_failed`, migrations/0132).
   An app's own asks for the same file within ATTEMPT_GAP of the one before are one attempt and count once: an app can fetch a track
   more than once as it is picked (the AIOStreams apps' page reads it to show it and again to time it, in WebVTT or as it came). Held in each running copy's memory, by
   hub, person and the file's address without its format (at most 5,000); another copy may count a repeat once more. Picking it again
   later is another attempt, counted on its own. Counts only: never the title, the track or the file. */
const unfetchedAt = new Map<string, number>();
async function unfetched(env: Env, hub: string, person: string, path: string, time: number) {
  const key = `${hub}/${person}/${path.replace(/\.\w+$/, '')}`, last = unfetchedAt.get(key);
  if (unfetchedAt.size > 5000) unfetchedAt.clear();
  unfetchedAt.set(key, time);
  if (last !== undefined && Math.abs(time - last) <= ATTEMPT_GAP) return;
  await env.DB.prepare('INSERT INTO subtitles (hub, person, hour, opensubtitles_failed) VALUES (?, ?, ?, 1) ON CONFLICT (hub, person, hour) DO UPDATE SET opensubtitles_failed = opensubtitles_failed + 1')
    .bind(hub, person, Math.floor(time / 1000 / HOUR)).run();
}
async function noteSubtitles(env: Env, hub: string, person: string, got: Subtitles) {
  const hour = Math.floor(now() / HOUR), none = !got.empty && !got.found && !got.failed;
  await env.DB.prepare('INSERT INTO subtitles (hub, person, hour, asked, found, failed, none, unlabelled, itself, empty) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?, ?) ON CONFLICT (hub, person, hour) DO UPDATE SET asked = asked + 1, found = found + excluded.found, failed = failed + excluded.failed, none = none + excluded.none, unlabelled = unlabelled + excluded.unlabelled, itself = itself + excluded.itself, empty = empty + excluded.empty')
    .bind(hub, person, hour, +got.found, +got.failed, +none, +got.unlabelled, +got.itself, +!!got.empty).run();
}
/* The versions in an answer, as the app is to see them. `named`: the app asked for one version by the Id it was shown (not the
   title's own), so that one alone is answered, as Jellyfin does, and nothing is moved. Otherwise the suspect ones go below the
   rest, and one the person can follow goes first (versions.ts). `pair`: an exchange in force for this title, applied to an answer
   that is not arranged afresh. `kin`: TMDB's answer for the title (kinOf), waited for as long as the facts. */
async function rightFirst(env: Env, seat: Seat, item: string, text: string, named: string, pair: Pair | null, facts: Promise<Facts | null> | undefined, kin: Promise<Kin | null> | undefined, heard?: (got: Subtitles) => void) {
  let answer: {MediaSources?: Source[]} & Listed;
  try {answer = JSON.parse(text);} catch {return text;}
  const sources = answer?.MediaSources;
  if (!Array.isArray(sources)) return text;
  if (!sources.length) {heard?.({found: false, failed: false, unlabelled: false, itself: false, empty: true}); return text;}
  const paired = !AIOSTREAMS.test(seat.app);
  const offered = subtitlesOf(sources, seat.subs);
  heard?.(offered);
  if (offered.dropped) {for (const source of sources) if (Array.isArray(source.MediaStreams)) source.MediaStreams = (source.MediaStreams as Stream[]).filter(stream => !droppedTrack(stream, seat.subs)); if (Array.isArray((answer as {MediaStreams?: unknown}).MediaStreams)) (answer as {MediaStreams: Stream[]}).MediaStreams = (answer as {MediaStreams: Stream[]}).MediaStreams.filter(stream => !droppedTrack(stream, seat.subs)); text = JSON.stringify(answer);}
  const shown = pair ? sources.map(source => typeof source.Id === 'string' ? {...source, Id: exchanged(pair, source.Id)} : source) : sources;
  const one = named && sources.length > 1 ? shown.find(source => source.Id === named) : undefined;
  if (one) return JSON.stringify({...answer, MediaSources: [one]});
  if (sources.length < 2) return pair ? JSON.stringify({...answer, MediaSources: shown}) : text;
  const late = new Promise<undefined>(done => setTimeout(() => done(undefined), LATE_FACTS));
  // (A look-up that fails, as one another request began can when that request is cut off, is a look-up with nothing: it never
  // fails the answer. learned:L-CF-03)
  const known = (facts ? await Promise.race([facts.catch(() => null), late]) : undefined) ?? itemFacts(answer);
  // Not arranged (no facts in time: the server that answered failing them, or slow): in the server's order, but each by the id an exchange kept
  // for the title says, as a play of one is turned back by it (front, pairOf); else a play by its own id would be another version's.
  if (!known) {const held = paired ? pair ?? await pairOf(env, seat, item) : null; return held ? JSON.stringify({...answer, MediaSources: sources.map(source => typeof source.Id === 'string' ? {...source, Id: exchanged(held, source.Id)} : source)}) : text;}
  if (!facts && answer.Type === 'Movie') {if (kept.size > 500) kept.clear(); kept.set(factsAt(seat, `f:${item.toLowerCase()}`), {at: Date.now(), value: known});}
  const kinNow = kin ? await Promise.race([kin.catch(() => null), late]) : null;
  // (The title's original language, for a version that has it first (versions.ts, originalFirst), as the audio is picked by it: their
  // server's, else TMDB's.)
  const original = seat.sound === 'original' ? originalCodes(known.original || kinNow?.language || '', seat.audio) : [];
  const reader = seat.audio.length ? {audio: seat.audio, subtitles: seat.subs, marks: Object.values(MARKS), waiting: MARKS.waiting, original} : undefined;
  const got = arranged(sources, known, item, kinNow, reader, paired);
  if (paired) await keepPair(env, seat, item, got.pair);
  return got.sources === sources ? text : JSON.stringify({...answer, MediaSources: got.sources});
}

const GATE_FOR = 1800;
/* A gate's `ref`: the TV's handle from its first sign-in to the circle on (learned:D-PE-10), the one its line under Connect goes by once a
   profile is picked, kept while it waits at the picker (api.ts, keepCirclePicker), so a TV is one TV however often it goes back to it. */
interface GateRow {id: string; hub: string; circle: string; device: string; app: string; name: string; expires: number; created: number; ref: string}
const gateOf = (env: Env, hub: string, id: string) => env.DB.prepare('SELECT id, hub, circle, device, app, name, expires, created, ref FROM circle_gates WHERE id = ? AND hub = ? AND expires > ?').bind(id, hub, now()).first<GateRow>();
async function circleGate(env: Env, hub: string, circle: string, client: {device: string; name: string; app: string}) {
  const token = newToken('cg'), at = now();
  // (Every read of one asks it not to have ended: forget.ts lets ended ones go once a day.)
  await env.DB.prepare('INSERT INTO circle_gates (id, hub, circle, device, app, name, expires, created, ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(await sha(token), hub, circle, client.device, client.app, client.name, at + GATE_FOR, at, newId().slice(0, 16)).run();
  return token;
}
/* When a circle TV stops being on someone (another profile picked on it, or back to its picker), that moment is kept as when it was last
   on them (circle_seen: by circle, TV and person; learned:D-PE-10), for their Connect. `next`: who it is on now, never noted as leaving. */
export const wasOn = (env: Env, hub: string, id: string, at: number, next = '') => env.DB.prepare(`INSERT INTO circle_seen (hub, circle, tv, person, at)
  SELECT hub, circle, ref, person, ?3 FROM devices WHERE id = ?1 AND hub = ?2 AND circle <> '' AND person <> ?4 ON CONFLICT (hub, circle, tv, person) DO UPDATE SET at = excluded.at`).bind(id, hub, at, next);
/* The policy AIOStreams gives a profile (users.ts, userPolicy). */
const defaultPolicy = () => ({
  IsAdministrator: false, IsHidden: false, EnableCollectionManagement: false, EnableSubtitleManagement: false, EnableLyricManagement: false, IsDisabled: false,
  BlockedTags: [] as string[], AllowedTags: [] as string[], EnableUserPreferenceAccess: true, AccessSchedules: [] as string[], BlockUnratedItems: [] as string[],
  EnableRemoteControlOfOtherUsers: false, EnableSharedDeviceControl: false, EnableRemoteAccess: true, EnableLiveTvManagement: false, EnableLiveTvAccess: false,
  EnableMediaPlayback: true, EnableAudioPlaybackTranscoding: false, EnableVideoPlaybackTranscoding: false, EnablePlaybackRemuxing: false, ForceRemoteSourceTranscoding: false,
  EnableContentDeletion: false, EnableContentDeletionFromFolders: [] as string[], EnableContentDownloading: true, EnableSyncTranscoding: false, EnableMediaConversion: false,
  EnabledDevices: [] as string[], EnableAllDevices: true, EnabledChannels: [] as string[], EnableAllChannels: true, EnabledFolders: [] as string[], EnableAllFolders: true,
  InvalidLoginAttemptCount: 0, LoginAttemptsBeforeLockout: -1, MaxActiveSessions: 0, EnablePublicSharing: false, BlockedMediaFolders: [] as string[], BlockedChannels: [] as string[],
  RemoteClientBitrateLimit: 0, AuthenticationProviderId: 'Jellyfin.Server.Implementations.Users.DefaultAuthenticationProvider',
  PasswordResetProviderId: 'Jellyfin.Server.Implementations.Users.DefaultPasswordResetProvider', SyncPlayAccess: 'CreateAndJoinGroups',
});
const sessionInfoFor = (userId: string, userName: string, client: {device: string; name: string; app: string}) => ({
  PlayState: {CanSeek: true, IsPaused: false, IsMuted: false, RepeatMode: 'RepeatNone', PlaybackOrder: 'Default'}, AdditionalUsers: [] as unknown[],
  Capabilities: {PlayableMediaTypes: ['Video'], SupportedCommands: [] as string[], SupportsMediaControl: false, SupportsPersistentIdentifier: false},
  RemoteEndPoint: '', PlayableMediaTypes: ['Video'], Id: `hub-${userId}`, UserId: userId, UserName: userName,
  DeviceId: client.device, DeviceName: client.name, Client: client.app, ApplicationVersion: '', LastActivityDate: new Date().toISOString(),
});
/* A person's own picture, sent to the apps: the generated monogram from src/avatar.ts. Deterministic bytes and tag, so
   an app's cache is right after a rename and never changes between requests. */
function avatarTag(name: string) {
  let a = 7, b = 5381;
  for (const c of name || 'manager') {a = (a * 31 + c.charCodeAt(0)) >>> 0; b = ((b * 33) ^ c.charCodeAt(0)) >>> 0;}
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
const avatarTagFor = (name: string, avatar?: string | null) => avatarTag(avatar ? `${avatar}|${name}` : name);
const avatarPngs = new Map<string, Uint8Array>(), AVATAR_CACHE = 300;
async function avatarPng(name: string): Promise<Response> {
  const key = name || 'manager', cached = avatarPngs.get(key);
  const headers = {'content-type': 'image/png', 'cache-control': 'public, max-age=86400'};
  if (cached) return new Response(cached, {headers});
  const body = await avatarPngBytes(name);
  if (avatarPngs.size > AVATAR_CACHE) avatarPngs.clear();
  avatarPngs.set(key, body);
  return new Response(body, {headers});
}
/* The picture route: /Users/{id}/Images/Primary, /UserImage?userId=..., and /Users/Me/Images/Primary with a token. */
async function avatarFor(env: Env, hub: string, id: string, token: string): Promise<Response> {
  const wanted = id.trim(), lower = wanted.toLowerCase();
  if (!wanted) return json(404, {Message: 'Not found'});
  let name: string | null | undefined, avatar: string | null | undefined;
  if (lower === 'me' || lower === '') {
    const tokenId = token ? await sha(token) : '';
    if (tokenId) {
      const held = await env.DB.prepare("SELECT coalesce(nullif(json_extract(p.data, '$.alias'), ''), p.name) AS name, json_extract(p.data, '$.avatar') AS avatar FROM devices d JOIN people p ON p.hub = d.hub AND p.id = d.person WHERE d.hub = ? AND d.id = ? AND p.left_at = 0 UNION ALL SELECT c.name AS name, NULL AS avatar FROM circle_gates g JOIN circles c ON c.hub = g.hub AND c.id = g.circle WHERE g.hub = ? AND g.id = ? LIMIT 1").bind(hub, tokenId, hub, tokenId).first<{name: string; avatar: string | null}>();
      name = held?.name; avatar = held?.avatar;
    }
    if (!name) return json(404, {Message: 'Not found'});
  } else if (lower.startsWith('circle-')) {
    name = (await env.DB.prepare('SELECT name FROM circles WHERE hub = ? AND id = ?').bind(hub, wanted.slice(7)).first<{name: string}>())?.name;
  } else {
    const held = await env.DB.prepare("SELECT coalesce(nullif(json_extract(data, '$.alias'), ''), name) AS name, json_extract(data, '$.avatar') AS avatar FROM people WHERE hub = ? AND lower(jf) = lower(?) AND left_at = 0").bind(hub, wanted).first<{name: string; avatar: string | null}>();
    name = held?.name; avatar = held?.avatar;
  }
  if (!name) return json(404, {Message: 'Not found'});
  if (avatar && isAvatarUrl(avatar)) return new Response(null, {status: 302, headers: {...CORS, location: avatar, 'cache-control': 'public, max-age=3600'}});
  return await avatarPng(name);
}
/* The user DTO AIOStreams returns for a profile (users.ts, userDto), built from the hub person and never from upstream ids or secrets. */
async function nativeUser(env: Env, hub: string, serverName: string, person: {id: string; jf: string; name: string; avatar?: string | null}, pin: boolean, serverId?: string) {
  const prefs = await playbackChoice(env, hub, person.id), at = new Date().toISOString(), id = serverId ?? await serverIdFor(env, hub);
  return {Name: person.name, ServerId: id, ServerName: serverName, Id: person.jf, PrimaryImageTag: avatarTagFor(person.name, person.avatar), HasPassword: true, HasConfiguredPassword: true, HasConfiguredEasyPassword: false, EnableAutoLogin: !pin,
    LastLoginDate: at, LastActivityDate: at, Configuration: configuration(prefs), aiostreams: {profile: person.id, owner: false, everyone: await everyoneOf(hub)}, Policy: defaultPolicy()};
}
/* The non-person placeholder a circle gate signs in as. Its Id is not a person's and its Name differs from the typed circle username, so
   AIOStreams calls the picker instead of adopting it as a profile. It is never stored as a device or a seat. */
const gateUser = (circle: {id: string; name: string}, display: string, serverId: string) => {
  const at = new Date().toISOString();
  return {Name: display, ServerId: serverId, ServerName: 'AIOHub', Id: `circle-${circle.id}`, PrimaryImageTag: avatarTag(circle.name), HasPassword: true, HasConfiguredPassword: true, HasConfiguredEasyPassword: false, EnableAutoLogin: false,
    LastLoginDate: at, LastActivityDate: at, Configuration: defaultConfiguration(), aiostreams: {profile: '', owner: false}, Policy: defaultPolicy()};
};
/* The people a circle's picker offers: active members only, in the order whoever manages the circle set. `pin`: whether that person has a profile PIN. */
async function circlePeople(env: Env, hub: string, circle: string) {
  const rows = await env.DB.prepare(`SELECT p.id, p.jf, p.name, json_extract(p.data, '$.alias') AS alias, json_extract(p.data, '$.avatar') AS avatar, EXISTS (SELECT 1 FROM person_pins x WHERE x.hub = p.hub AND x.person = p.id) AS pin FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person
    WHERE m.hub = ? AND m.circle = ? AND p.left_at = 0 ORDER BY m.position, m.joined, p.name`).bind(hub, circle).all<{id: string; jf: string; name: string; alias: string | null; avatar: string | null; pin: number}>();
  return rows.results.map(person => ({...person, name: person.alias || person.name}));
}
async function circleRoster(env: Env, hub: string, circle: string, serverName: string, base: string) {
  const serverId = await serverIdFor(env, hub), people = await circlePeople(env, hub, circle);
  return await Promise.all(people.map(async person => ({user: await nativeUser(env, hub, serverName, person, !!person.pin, serverId), avatar: `${base}/Users/${encodeURIComponent(person.jf)}/Images/Primary?tag=${avatarTagFor(person.name, person.avatar)}`, hidden: false, needs: person.pin ? 'pin' as const : null})));
}
/* What a person token without a circle sees in the picker: only themselves, as before. */
async function selfRoster(env: Env, hub: string, serverName: string, personId: string, base: string) {
  const person = await env.DB.prepare("SELECT id, jf, coalesce(nullif(json_extract(data, '$.alias'), ''), name) AS name, json_extract(data, '$.avatar') AS avatar FROM people WHERE hub = ? AND id = ? AND left_at = 0").bind(hub, personId).first<{id: string; jf: string; name: string; avatar: string | null}>();
  return person ? [{user: await nativeUser(env, hub, serverName, person, false), avatar: `${base}/Users/${encodeURIComponent(person.jf)}/Images/Primary?tag=${avatarTagFor(person.name, person.avatar)}`, hidden: false, needs: null}] : null;
}
/* Wrong profile PINs at a circle's picker (owner, 25 Dec: learned:D-PE-9). PIN_FREE wrong ones go by with nothing but the answer (a PIN
   typed with a TV remote is easy to get wrong); each one after them makes the next try wait, longer each time (PIN_WAITS: a minute after
   the 6th, 5 after the 7th, 15 after the 8th, then an hour after the 9th and every one after). Counted by profile and circle, across every
   TV of the circle, so moving to another of its TVs carries the count along; kept in `attempts` with its `reset` a day after the last
   wrong one (PIN_FORGET), when the count is forgotten; the right PIN clears it at once. Never a lock that stays: the longest wait is an
   hour, so nobody in a circle can shut someone out of their own profile. The address's own fence (util.ts, fence) counts each wrong one
   too, and holds the same as before. At the PIN_TOLD-th the person is told (circleToken). */
export const PIN_FREE = 5, PIN_WAITS = [60, 300, 900, 3600], PIN_FORGET = 86400, PIN_TOLD = PIN_FREE + PIN_WAITS.length;
export const pinWait = (wrong: number) => wrong <= PIN_FREE ? 0 : PIN_WAITS[Math.min(wrong - PIN_FREE, PIN_WAITS.length) - 1];
type PinAnswer = {opens: true} | {waiting: number} | {wrong: number; wait: number};
/* Whether a profile PIN opens it: no PIN set, or the right one, opens; while a wait runs, nothing is checked (`waiting`: how long is left);
   a wrong one is counted (`wrong`: how many now, `wait`: the wait it begins, 0 for none). */
async function pinOpens(request: Request, env: Env, hub: string, circle: string, person: string, given: unknown, tv: string, at = now()): Promise<PinAnswer> {
  const row = await env.DB.prepare('SELECT pin FROM person_pins WHERE hub = ? AND person = ?').bind(hub, person).first<{pin: string}>();
  if (!row) return {opens: true};
  const key = `circle-pin:${hub}:${circle}:${person}`, address = fence(request);
  const kept = (await env.DB.prepare('SELECT key, count, reset FROM attempts WHERE key IN (?, ?) AND reset > ?').bind(key, address[0], at).all<{key: string; count: number; reset: number}>()).results;
  const own = kept.find(one => one.key === key), there = kept.find(one => one.key === address[0]);
  const waiting = Math.max(own ? own.reset - PIN_FORGET + pinWait(own.count) - at : 0, there && there.count >= address[1] ? there.reset - at : 0);
  if (waiting > 0) return {waiting};
  if (await checkPassword(String(given ?? ''), row.pin)) {if (own) await env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind(key).run(); return {opens: true};}
  // (With the TV the last one was typed on, for their own Needs a look: api.ts, state.)
  const [counted] = await Promise.all([env.DB.prepare('INSERT INTO attempts (key, count, reset, tv) VALUES (?1, 1, ?2 + ?3, ?4) ON CONFLICT (key) DO UPDATE SET count = CASE WHEN reset <= ?2 THEN 1 ELSE count + 1 END, reset = ?2 + ?3, tv = excluded.tv RETURNING count')
    .bind(key, at, PIN_FORGET, tv).first<{count: number}>(), failed(env, [address])]);
  const wrong = counted?.count ?? 1;
  return {wrong, wait: pinWait(wrong)};
}
/* A person's effective audio and subtitle settings as a seat holds them, for a sign-in's user or a native DTO before any seat is made. */
async function playbackChoice(env: Env, hub: string, person: string): Promise<Playback> {
  const row = await env.DB.prepare("SELECT coalesce(json_extract(p.data, '$.settings.subtitles'), json_extract(g.data, '$.settings.subtitles'), json_extract(h.data, '$.defaults.subtitles')) AS subs, coalesce(json_extract(p.data, '$.settings.languages'), json_extract(g.data, '$.settings.languages'), json_extract(h.data, '$.defaults.languages')) AS audio, coalesce(json_extract(p.data, '$.settings.subtitleMode'), json_extract(g.data, '$.settings.subtitleMode'), json_extract(h.data, '$.defaults.subtitleMode')) AS mode, coalesce(json_extract(p.data, '$.settings.audioMode'), json_extract(g.data, '$.settings.audioMode'), json_extract(h.data, '$.defaults.audioMode')) AS sound FROM people p JOIN hubs h ON h.id = p.hub LEFT JOIN groups g ON g.hub = p.hub AND g.id = p.grp WHERE p.hub = ? AND p.id = ?")
    .bind(hub, person).first<{subs: string | null; audio: string | null; mode: string | null; sound: string | null}>();
  return {subs: languagesOf(row?.subs ?? null), audio: languagesOf(row?.audio ?? null), mode: modeOf(row?.mode ?? null), sound: soundOf(row?.sound ?? null)};
}
/* AIOStreams' own profile pick and switch routes, answered natively for a circle. Never proxied to upstream, so no upstream user ids,
   configuration password or raw token can reach the app. */
async function circleToken(request: Request, env: Env, hub: string, found: Found, base: string, auth: {kind: 'gate'; gate: GateRow} | {kind: 'seat'; seat: Seat; id: string}, rawToken: string, later?: (work: Promise<unknown>) => void): Promise<Response> {
  const sent = await request.json().catch(() => ({})) as {UserId?: unknown; Pw?: unknown}, wanted = String(sent.UserId ?? '').toLowerCase();
  const circle = auth.kind === 'gate' ? auth.gate.circle : auth.seat.circle;
  if (!circle) return json(403, {Message: 'Not available here'});
  const exists = await env.DB.prepare('SELECT id, name FROM circles WHERE hub = ? AND id = ?').bind(hub, circle).first<{id: string; name: string}>();
  if (!exists) return json(401, {Message: 'Unauthorized'});
  const target = await env.DB.prepare(`SELECT p.id, p.jf, p.name, json_extract(p.data, '$.alias') AS alias, json_extract(p.data, '$.avatar') AS avatar FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person
    WHERE m.hub = ? AND m.circle = ? AND p.left_at = 0 AND lower(p.jf) = ?`).bind(hub, circle, wanted).first<{id: string; jf: string; name: string; alias: string | null; avatar: string | null}>();
  if (!target) return json(404, {Message: 'User not found'});
  type Line = {id: string; ref: string; created: number; device: string; app: string; name: string; person: string};
  let client: {device: string; name: string; app: string}, old: Line | null | undefined;
  if (auth.kind === 'gate') {
    // The TV picking is the one holding this gate: its line is the one with the gate's handle, never one found by the device id it
    // sends, which some apps send the same from every install (learned:D-PE-13), so another TV of the circle is never taken for it.
    client = {device: auth.gate.device, app: auth.gate.app, name: auth.gate.name};
    old = auth.gate.ref ? await env.DB.prepare('SELECT id, ref, created, device, app, name, person FROM devices WHERE hub = ? AND circle = ? AND ref = ?').bind(hub, circle, auth.gate.ref).first<Line>() : undefined;
  } else {
    old = await env.DB.prepare('SELECT id, ref, created, device, app, name, person FROM devices WHERE id = ? AND hub = ? AND circle = ?').bind(auth.id, hub, circle).first<Line>();
    if (!old) return json(401, {Message: 'Unauthorized'});
    client = {device: old.device, app: old.app, name: old.name};
  }
  // The PIN, asked of a profile that has one: the TV says how long to wait, plainly; the 9th wrong one in a row tells the person, once
  // (members.ts, pinTriesNote), naming the TV as their Connect does.
  const pin = await pinOpens(request, env, hub, circle, target.id, sent.Pw, client.name);
  if ('waiting' in pin) return json(429, {Message: `Too many wrong PINs. Try again in ${waitSaid(pin.waiting)}.`});
  if ('wrong' in pin) {
    if (pin.wrong === PIN_TOLD) await pushTo(env, hub, target.id, {...pinTriesNote(client.name, pin.wrong), ttl: 86400, urgency: 'high'}, undefined, 'pin-tries', {key: `pin-tries ${circle}`});
    return pin.wait ? json(429, {Message: `That PIN isn’t right. Try again in ${waitSaid(pin.wait)}.`}) : json(401, {Message: 'Invalid password'});
  }
  // A TV picked from its picker keeps its handle (the gate's `ref`), so it stays one line however often it goes back there.
  const held = old ? {id: old.id, ref: old.ref, created: old.created} : auth.kind === 'gate' && auth.gate.ref ? {id: '', ref: auth.gate.ref, created: auth.gate.created} : undefined;
  const minted = await letIn(env, hub, {id: target.id, jf: target.jf, name: target.alias || target.name, avatar: target.avatar}, client, whereOf(request, env), base,
    auth.kind === 'seat' ? {circle, reuse: {token: rawToken, id: auth.id, ref: old!.ref, created: old!.created}} : {circle, ...(held ? {replace: held} : {})});
  if (minted.status !== 200) return minted;
  const answer = await minted.json() as {AccessToken?: string}, token = answer.AccessToken ?? '';
  if (!token) return json(502, {Message: 'Couldn’t sign in just now. Try again in a few minutes.'});
  if (auth.kind === 'gate') await env.DB.prepare('DELETE FROM circle_gates WHERE id = ? AND hub = ?').bind(auth.gate.id, hub).run();
  const hasPin = !!(await env.DB.prepare('SELECT 1 FROM person_pins WHERE hub = ? AND person = ?').bind(hub, target.id).first());
  // Their profile opened on this TV, told to them if they turned that on (members.ts, openedNote; off until then: '+opened'), once a pick
  // (its key: the TV, and the pick's own moment): not when it was on them already. Who picked it is not known here, so it goes whoever it was.
  if (old?.person !== target.id) {
    const told = pushTo(env, hub, target.id, {...openedNote(client.name, exists.name, hasPin), ttl: 3600, urgency: 'normal'}, undefined, '+opened', {kind: 'opened', key: `opened ${circle} ${held?.ref ?? ''} ${now()}-${newId().slice(0, 6)}`});
    if (later) later(told); else await told;
  }
  const user = await nativeUser(env, hub, found.name, {id: target.id, jf: target.jf, name: target.alias || target.name, avatar: target.avatar}, hasPin), serverId = await serverIdFor(env, hub);
  return json(200, {User: user, SessionInfo: sessionInfoFor(user.Id, user.Name, client), AccessToken: token, ServerId: serverId});
}
async function signIn(request: Request, env: Env, hub: string, base: string, later?: (work: Promise<unknown>) => void): Promise<Response> {
  const sent = await request.json().catch(() => ({})) as {Username?: string; Pw?: string};
  // A person's login or a circle's, as Connect shows it: capitals do not matter, nor spaces before or after (a paste's), and nothing else
  // is forgiven. What is copied is what works (owner, 27 Dec: learned:D-PE-18), so what is typed is never made into a login here.
  const username = String(sent.Username ?? '').trim().toLowerCase(), wrong = json(401, {Message: 'Invalid username or password'});
  const key = guesses(request, `app:${hub}:${username.slice(0, 40)}`);
  if (await blocked(env, key)) return json(429, {Message: 'Too many tries. Wait ten minutes.'});
  // (Not someone who left the hub: their app password was replaced as they left, and nothing of theirs plays until they are back.)
  const person = await env.DB.prepare("SELECT id, jf, name, json_extract(data, '$.alias') AS alias, json_extract(data, '$.avatar') AS avatar FROM people WHERE hub = ? AND login = ? AND left_at = 0").bind(hub, username).first<{id: string; jf: string; name: string; alias: string | null; avatar: string | null}>();
  if (person) {
    const signin = await getSecret<{password: string}>(env, hub, person.id, 'signin');
    if (!signin || !await same(String(sent.Pw ?? ''), signin.password)) {await failed(env, key); return wrong;}
    return letIn(env, hub, {id: person.id, jf: person.jf, name: person.alias || person.name, avatar: person.avatar}, clientOf(request), whereOf(request, env), base, {later});
  }
  // A circle login is only a gate: it answers with a short-lived gate token and a placeholder user, never a device or a playable seat.
  const circle = await env.DB.prepare('SELECT id, name, login, pass FROM circles WHERE hub = ? AND login = ?').bind(hub, username).first<{id: string; name: string; login: string; pass: string}>();
  if (!circle || !await checkPassword(String(sent.Pw ?? ''), circle.pass)) {await failed(env, key); return wrong;}
  const client = clientOf(request), token = await circleGate(env, hub, circle.id, client), serverId = await serverIdFor(env, hub);
  // The placeholder's name must not equal the typed username (AIOStreams adopts a matching user directly, without the picker).
  const display = circle.name.trim().toLowerCase() === username ? `${circle.name} circle` : circle.name, user = gateUser(circle, display, serverId);
  return json(200, {User: user, SessionInfo: sessionInfoFor(user.Id, user.Name, client), AccessToken: token, ServerId: serverId});
}
/* A new sign-in as them, told on their devices with "A new sign-in on your account" on (members.ts, signedInNote; learned:D-NT-4): the app
   and the device's name as Connect lists them, and when, in the hub's time zone (year.ts, ZONE; "UTC" said when none is known). Whether or
   not they are paused: it is about their account, not playing. FIRST_QUIET: a profile's first app within this long of its making is them
   setting up, not news. */
const FIRST_QUIET = 86400;
async function signedInTold(env: Env, hub: string, person: string, client: {app: string; name: string}, at: number) {
  const zone = knownZone((await env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(hub, ZONE).first<{items: string}>())?.items);
  const clock = `${clockSaid(clockIn(zone)(at).minutes)}${zone ? '' : ' UTC'}`;
  await pushTo(env, hub, person, {...signedInNote(client.app, client.name, clock), ttl: 86400, urgency: 'high'}, undefined, 'signin', {key: `signin ${client.app} · ${client.name}`});
}
/* Lets one app in as a person: its own token, a line under Connect, and the sign-in answer a Jellyfin app expects. An app that signs in
   again from a device id of its own replaces its earlier line, as Jellyfin does. A device id another person in the hub has a line under
   too is no one install's (Nuvio sends the same one from every install), so a new sign-in with it is a line of its own and the person's
   earlier lines stay, each with its name (learned:D-PE-4). Quick Connect comes here too. Only their own apps' lines go by the device id:
   a circle TV's line is the circle's, known by its handle alone (learned:D-PE-13), so no sign-in with the same id (theirs, or another
   TV of the circle) replaces it.
   A circle profile pick passes `replace`: the old token's row is removed and its ref, creation time, device and app are moved to the new
   person and token, so a TV stays one line and the old token stops working at once. */
async function letIn(env: Env, hub: string, person: {id: string; jf: string; name: string; avatar?: string | null}, client: {device: string; name: string; app: string}, where: {place: string; net: string}, base: string,
  extra: {circle?: string; replace?: {id: string; ref: string; created: number}; reuse?: {token: string; id: string; ref: string; created: number}; later?: (work: Promise<unknown>) => void} = {}): Promise<Response> {
  const via = await getSecret<Upstream>(env, hub, person.id, VIA), kind = via ? VIA : 'upstream', upstream = via ?? await getSecret<Upstream>(env, hub, person.id, 'upstream');
  if (!upstream) return json(401, {Message: 'This profile is not ready to play yet'});
  const answer = upstream.auth ? JSON.parse(upstream.auth) as Answer : await mint(env, hub, person.id, person.jf, upstream, kind);
  if (!answer) return json(502, {Message: 'Couldn’t sign in just now. Try again in a few minutes.'});
  const token = extra.reuse?.token ?? newToken('hub'), at = now(), ref = extra.reuse?.ref ?? extra.replace?.ref ?? newId().slice(0, 16), created = extra.reuse?.created ?? extra.replace?.created ?? at;
  if (extra.reuse) {
    // One stable device session token per circle device: switching profiles moves the active profile on this same row.
    seats.delete(extra.reuse.id);
    await env.DB.batch([wasOn(env, hub, extra.reuse.id, at, person.id), env.DB.prepare('UPDATE devices SET person = ?, circle = ?, device = ?, app = ?, name = ?, seen = ?, place = ?, net = ? WHERE id = ? AND hub = ?')
      .bind(person.id, extra.circle ?? '', client.device, client.app, client.name, at, where.place, where.net, extra.reuse.id, hub)]);
  } else {
    if (extra.replace) seats.delete(extra.replace.id);
    // A sign-in as them that is new (learned:D-NT-4): this device not signed in as them already, as a line of the same kind (a device id
    // of theirs signing in again while it still is replaces its own line, and is no news; a circle TV's line is never their own app's).
    // Not a circle's profile switch (`replace`, `reuse`): someone at a shared TV picking a profile, every evening. Nor the first app they connect within a day of their profile being made: that is them setting up.
    const fresh = extra.later && !extra.replace ? await env.DB.prepare(`SELECT EXISTS (SELECT 1 FROM devices WHERE hub = ?1 AND person = ?2 AND device = ?3 AND ?3 <> '' AND circle = ?4) AS had,
      EXISTS (SELECT 1 FROM devices WHERE hub = ?1 AND person = ?2) AS any, (SELECT created FROM people WHERE hub = ?1 AND id = ?2) AS made`).bind(hub, person.id, client.device, extra.circle ?? '').first<{had: number; any: number; made: number | null}>() : null;
    if (fresh && !fresh.had && (fresh.any || at - (fresh.made ?? 0) >= FIRST_QUIET)) extra.later!(signedInTold(env, hub, person.id, client, at));
    await env.DB.batch([
      ...(extra.replace ? [wasOn(env, hub, extra.replace.id, at, person.id), env.DB.prepare('DELETE FROM devices WHERE id = ? AND hub = ?').bind(extra.replace.id, hub)] : []),
      ...(client.device && !extra.circle ? [env.DB.prepare("DELETE FROM devices WHERE hub = ?1 AND person = ?2 AND device = ?3 AND circle = '' AND NOT EXISTS (SELECT 1 FROM devices o WHERE o.hub = ?1 AND o.device = ?3 AND o.person <> ?2)").bind(hub, person.id, client.device)] : []),
      env.DB.prepare('INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, place, net, circle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(await sha(token), ref, hub, person.id, client.device, client.app, client.name, at, created, where.place, where.net, extra.circle ?? ''),
      env.DB.prepare('DELETE FROM devices WHERE hub = ?1 AND person = ?2 AND id NOT IN (SELECT id FROM devices WHERE hub = ?1 AND person = ?2 ORDER BY seen DESC LIMIT ?3)').bind(hub, person.id, MOST_DEVICES),
    ]);
  }
  const up = answer.AccessToken, upId = answer.User.Id;
  answer.User.Name = person.name;
  (answer.User as {PrimaryImageTag?: string}).PrimaryImageTag = avatarTagFor(person.name, person.avatar);
  // Their audio and subtitles, as every later read of the user says them (subtitled, configured).
  configured(answer.User, await playbackChoice(env, hub, person.id));
  // And the hub's everyone id, for the defaults the AIOStreams apps start with (appdefaults.ts), as every later read of the user says it.
  withEveryone(answer.User, await everyoneOf(hub));
  if (answer.SessionInfo) Object.assign(answer.SessionInfo, {DeviceId: client.device, DeviceName: client.name, Client: client.app, UserName: person.name});
  const text = outward(JSON.stringify(answer), upId, person.jf, via ? await serverIdFor(env, hub) : '', false);
  return new Response(swap(text, [[upstream.base ?? env.UP_ORIGIN + MOUNT, base], [up, token], [upId, person.jf]]), {status: 200, headers: {'content-type': 'application/json', ...CORS}});
}


/* Quick Connect. The TV starts a request and shows its code; whoever types that code on the site decides who the TV becomes. */
const quickView = (row: {code: string; person: string | null; circle?: string; device: string; app: string; name: string}, secret: string) => ({Authenticated: !!row.person, Secret: secret, Code: row.code, DeviceId: row.device, DeviceName: row.name, AppName: row.app, AppVersion: '', DateAdded: new Date().toISOString()});
async function quick(request: Request, env: Env, hub: string, url: URL, lower: string, base: string, later?: (work: Promise<unknown>) => void): Promise<Response> {
  if (lower === '/quickconnect/initiate') {
    // Counted per address and hub on its own, so starting Quick Connect never uses up anyone's sign-in tries.
    const key: [string, number][] = [[`quick-start:${hub}:${request.headers.get('cf-connecting-ip') ?? 'local'}`, 20]];
    if (await blocked(env, key)) return json(429, {Message: 'Too many tries. Wait ten minutes.'});
    await failed(env, key);
    const secret = newToken('q'), client = clientOf(request), code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
    // (Every read of one asks it not to have ended: forget.ts lets ended ones go once a day.)
    await env.DB.prepare('INSERT INTO quick (secret, hub, code, device, app, name, expires) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(await sha(secret), hub, code, client.device, client.app, client.name, now() + 600).run();
    return json(200, quickView({code, person: null, ...client}, secret));
  }
  // Jellyfin reads names in any case; Streamyfin sends {secret}.
  const sent = lower === '/quickconnect/connect' ? {Secret: url.searchParams.get('secret') ?? url.searchParams.get('Secret') ?? ''} : await request.json().catch(() => ({})) as {Secret?: string; secret?: string};
  const secret = String(sent.Secret ?? sent.secret ?? ''), row = secret ? await env.DB.prepare('SELECT code, person, circle, device, app, name FROM quick WHERE secret = ? AND hub = ? AND expires > ?').bind(await sha(secret), hub, now()).first<{code: string; person: string | null; circle: string; device: string; app: string; name: string}>() : null;
  if (!row) return json(404, {Message: 'This request has run out. Start again on the TV.'});
  if (lower === '/quickconnect/connect') return json(200, quickView(row, secret));
  if (!row.person) return json(401, {Message: 'Not approved yet'});
  const person = await env.DB.prepare("SELECT id, jf, name, json_extract(data, '$.alias') AS alias, json_extract(data, '$.avatar') AS avatar FROM people WHERE hub = ? AND id = ? AND left_at = 0").bind(hub, row.person).first<{id: string; jf: string; name: string; alias: string | null; avatar: string | null}>();
  if (!person) return json(401, {Message: 'Not approved'});
  if (row.circle) {
    const still = await env.DB.prepare('SELECT 1 AS n FROM circles c JOIN circle_members m ON m.hub = c.hub AND m.circle = c.id WHERE c.hub = ? AND c.id = ? AND m.person = ?').bind(hub, row.circle, person.id).first<{n: number}>();
    if (!still) return json(401, {Message: 'Not approved'});
  }
  await env.DB.prepare('DELETE FROM quick WHERE secret = ?').bind(await sha(secret)).run();
  return letIn(env, hub, {id: person.id, jf: person.jf, name: person.alias || person.name, avatar: person.avatar}, {device: row.device, app: row.app, name: row.name}, whereOf(request, env), base, {...(row.circle ? {circle: row.circle} : {}), later});
}

/* Approving the code a device shows: the device becomes this person, in `circle` if one is given (its picker lists the circle). For
   the site (api.ts, approveTv) and an app's own Quick Connect (authorized, below) alike. Wrong codes count against the person, per hub,
   and against the address; a code of the wrong shape is no guess. The code itself is never logged. */
export const APPROVE_SAID = {
  wait: {status: 429, message: 'Too many tries. Wait ten minutes.'},
  shape: {status: 400, message: 'Type the 6-digit code from the device.'},
  circle: {status: 404, message: 'That profile is not in that circle.'},
  none: {status: 404, message: 'No device is showing that code right now. Check the code, or start again on the device.'},
} as const;
export async function approveCode(request: Request, env: Env, hub: string, person: string, typed: string, circle = ''): Promise<keyof typeof APPROVE_SAID | 'ok'> {
  const key = guesses(request, `quick:${hub}:${person}`), code = typed.replace(/\D/g, '');
  if (await blocked(env, key)) return 'wait';
  if (!/^\d{6}$/.test(code)) return 'shape';
  if (circle && !await env.DB.prepare('SELECT 1 AS n FROM circles c JOIN circle_members m ON m.hub = c.hub AND m.circle = c.id JOIN people p ON p.hub = m.hub AND p.id = m.person WHERE c.hub = ? AND c.id = ? AND m.person = ? AND p.left_at = 0').bind(hub, circle, person).first<{n: number}>()) return 'circle';
  const done = await env.DB.prepare('UPDATE quick SET person = ?, circle = ? WHERE hub = ? AND code = ? AND person IS NULL AND expires > ?').bind(person, circle, hub, code, now()).run();
  if (!done.meta.changes) {await failed(env, key); return 'none';}
  return 'ok';
}
/* An app's own Quick Connect (Jellyfin's POST /QuickConnect/Authorize?code=…, as AIOStreams' Settings → Account asks it): the device
   showing the code becomes whoever this app is signed in as, as their own page approves it (approveCode). Only from someone's own
   sign-in: a circle's TV, before or after a profile is picked, and a profile nobody opened as their own (a Guest) are refused, as
   Jellyfin refuses approving as another user; so is a `userId` naming anyone else. Answered as Jellyfin does: true. */
const OWN_DEVICE = 'Approve a device from your own app or your own hub page, signed in as you.';
async function authorized(request: Request, env: Env, hub: string, url: URL, id: string): Promise<Response> {
  if (!id) return json(401, {Message: 'Unauthorized'});
  if (await gateOf(env, hub, id)) return json(403, {Message: OWN_DEVICE});
  const seat = await seatOf(env, hub, id); if (!seat) return json(401, {Message: 'Unauthorized'});
  if (seat.circle) return json(403, {Message: OWN_DEVICE});
  const person = await env.DB.prepare('SELECT joined FROM people WHERE hub = ? AND id = ? AND left_at = 0').bind(hub, seat.person).first<{joined: number}>();
  if (!person?.joined) return json(403, {Message: OWN_DEVICE});
  const plain = (value: string) => value.toLowerCase().replace(/-/g, ''), asked = url.searchParams.get('userId') ?? url.searchParams.get('UserId') ?? '';
  if (asked && plain(asked) !== plain(seat.jf)) return json(403, {Message: OWN_DEVICE});
  const said = await approveCode(request, env, hub, seat.person, url.searchParams.get('code') ?? url.searchParams.get('Code') ?? '');
  return said === 'ok' ? json(200, true) : json(APPROVE_SAID[said].status, {Message: APPROVE_SAID[said].message});
}

export async function front(request: Request, site: Env, ctx: ExecutionContext, url: URL, code: string, path: string, said: {person?: string} = {}): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: CORS});
  const found = await hubOf(site, code, ctx); if (!found) return json(404, {Message: 'Not found'});
  // The hub's maintenance switch on (down.ts): every app is told to wait and ask again, with nothing read or written.
  if (isDown(found.down)) return downAnswer(true);
  const hub = found.id, env: Env = {...site, UP_ORIGIN: found.up};
  // A request counted for the hub's daily budget (requests.ts) is this hub's; its app is the signed-in device's, once known (below).
  // A poster answered before the sign-in is looked up takes the app of a sign-in this copy of the Worker remembers, if it does, and
  // goes on that person's count for their daily limit (below, once the sign-in is looked up).
  const token = tokenOf(request, url), id = token ? await sha(token) : '', remembered = id ? seats.get(id) : undefined, held = remembered?.hub === hub ? remembered : undefined;
  countAs(request, hub, held?.app);
  if (held) charge(request, hub, held.person);
  // A sign-in this copy does not remember, on a request answered before it is looked up (a poster, an avatar): whose it is is found after
  // the answer, and it counts on them as the rest do (whoseIs). Taken back where the path looks it up itself, or finds a circle's gate.
  if (token && !held) whoseLater(request, async () => {
    const seat = await whoseIs(env, hub, id); if (!seat || seat.hub !== hub) return;
    countAs(request, hub, seat.app); charge(request, hub, seat.person);
  });
  const lower = path.toLowerCase(), base = `${url.origin}/h/${code}`, started = Date.now(), reading = request.method === 'GET' || request.method === 'HEAD';
  // What this request's work after the answer logs says which kind of request it came with (util.ts, routeOf).
  const logged = (what: string, work: Promise<unknown>) => loggedOn(what, work, lower);
  // Things the hub answers itself.
  // Player apps link Quick Connect to Jellyfin's web page (/web/#/quickconnect?code=…). Here the site asks who the TV is for: the
  // browser keeps the part after # through the redirect, and the hub code rides along.
  if (lower === '/web' || lower.startsWith('/web/')) return new Response(null, {status: 302, headers: {location: `${url.origin}/?tv=${encodeURIComponent(code)}`, 'cache-control': 'no-store'}});
  if (lower === '/quickconnect/enabled') return json(200, true);
  if (lower === '/quickconnect/initiate' || lower === '/quickconnect/connect' || (lower === '/users/authenticatewithquickconnect' && request.method === 'POST')) return quick(request, env, hub, url, lower, base, work => ctx.waitUntil(logged('signed in', work)));
  if (lower === '/quickconnect/authorize' && request.method === 'POST') return authorized(request, env, hub, url, id);
  if (lower.startsWith('/quickconnect/') || /^\/users\/([^/]+\/)?password$/.test(lower) || lower === '/users/new') return json(403, {Message: 'Not available here'});
  if (lower === '/users/public') return json(200, []);
  if (lower === '/users/authenticatebyname' && request.method === 'POST') return signIn(request, env, hub, base, work => ctx.waitUntil(logged('signed in', work)));
  // Each profile's picture, for the apps that show one (Odin, AIOStreams' sign-in picker, any Jellyfin app): /Users/{id}/Images/Primary,
  // /UserImage?userId=…, and /Users/Me/Images/Primary with the caller's token.
  if (request.method === 'GET' && (lower === '/userimage' || /^\/users\/[^/]+\/images\/primary(?:\/\d+)?$/.test(lower))) {
    const asked = lower === '/userimage' ? (url.searchParams.get('userId') ?? url.searchParams.get('UserId') ?? '') : decodeURIComponent(lower.split('/')[2]);
    return await avatarFor(env, hub, asked, token);
  }
  // AIOStreams' own profile picker and switch routes. A circle gate token, or a person token that carries a circle, is answered by
  // the hub natively (circleToken, circleRoster); nothing is proxied to upstream. An ordinary person token's picker lists them alone
  // (selfRoster), whichever server serves them (learned:D-AC-6: before 31 Dec a person on their own setup was refused it, so the app's
  // picker and their picture there did not load); it switches to nobody (/AIOStreams/Token, below).
  // A member who left or was removed keeps their device token as a circle gate, so the app stays in the circle and can pick another
  // profile from its picker rather than being signed out.
  const aioUsers = lower === '/aiostreams/users', aioToken = lower === '/aiostreams/token';
  if (token && !held) {
    const gate = await gateOf(env, hub, id);
    if (gate) {
      whoseLater(request, undefined);
      if (lower === '/sessions/logout' && request.method === 'POST') {await env.DB.prepare('DELETE FROM circle_gates WHERE id = ? AND hub = ?').bind(gate.id, hub).run(); return new Response(null, {status: 204, headers: CORS});}
      if (aioUsers && request.method === 'GET') return json(200, await circleRoster(env, hub, gate.circle, found.name, base));
      if (aioToken && request.method === 'POST') return await circleToken(request, env, hub, found, base, {kind: 'gate', gate}, token, work => ctx.waitUntil(logged('opened', work)));
      // Server info, as the app reads it while it asks who's watching (its name, its features, the sleeve: sleeve.ts): answered as to
      // an app with no sign-in, which is all a gate is, by the hub's one server id. The gate's token goes nowhere.
      if (reading && INFO.test(lower)) {const plain = unsigned(request, url, '/System/Info/Public'); return await front(plain, site, ctx, new URL(plain.url), code, '/System/Info/Public');}
      if (lower === '/users/me' && request.method === 'GET') {
        const circle = await env.DB.prepare('SELECT id, name FROM circles WHERE hub = ? AND id = ?').bind(hub, gate.circle).first<{id: string; name: string}>();
        if (!circle) return json(401, {Message: 'Unauthorized'});
        return json(200, gateUser(circle, `${circle.name} circle`, await serverIdFor(env, hub)));
      }
      // An AIOStreams app's Activity on the TV before anyone is picked: nobody's history, in the shapes the app reads (appactivity.ts).
      const nobody = request.method === 'GET' ? nobodys(lower) : null;
      if (nobody) return json(200, nobody);
      if (request.method === 'GET' || request.method === 'HEAD') return json(200, {Items: [], TotalRecordCount: 0, StartIndex: 0});
      return new Response(null, {status: 204, headers: CORS});
    }
  }
  const picture = request.method === 'GET' && PICTURE.test(lower) ? `${hub}${path}${url.search}` : '', kept = picture ? pictures.get(picture) : undefined;
  if (kept && kept.until > Date.now()) return new Response(null, {status: 302, headers: {...CORS, location: kept.location, 'cache-control': PICTURE_KEEP}});
  if (found.pictures && picture && AIOM_ITEM.test(lower)) return new Response(null, {status: 302, headers: {...CORS, location: found.pictures + path + url.search, 'cache-control': PICTURE_KEEP}});

  if (token) whoseLater(request, undefined);
  const seat = token ? await seatOf(env, hub, id) : null;
  if (token && !seat) return json(401, {Message: 'Unauthorized'});
  if ((aioUsers || AIOM_PRIVATE.test(lower)) && !seat) return json(401, {Message: 'Unauthorized'});
  if (seat && aioUsers) {
    if (request.method !== 'GET') return json(404, {Message: 'Not found'});
    if (seat.circle) {
      const circle = await env.DB.prepare('SELECT 1 AS n FROM circles WHERE hub = ? AND id = ? AND EXISTS (SELECT 1 FROM circle_members WHERE hub = ? AND circle = ? AND person = ?)').bind(hub, seat.circle, hub, seat.circle, seat.person).first<{n: number}>();
      if (!circle) return json(401, {Message: 'Unauthorized'});
      return json(200, await circleRoster(env, hub, seat.circle, found.name, base));
    }
    const own = await selfRoster(env, hub, found.name, seat.person, base);
    return own ? json(200, own) : json(401, {Message: 'Unauthorized'});
  }
  if (aioToken) {
    if (!seat) return json(403, {Message: 'Not available here'});
    // Ordinary person tokens without a circle keep the old 403; a circle-lineage person token may switch inside its circle.
    if (!seat.circle) return json(403, {Message: 'Not available here'});
    if (request.method !== 'POST') return json(405, {Message: 'Not available here'});
    return await circleToken(request, env, hub, found, base, {kind: 'seat', seat, id}, token, work => ctx.waitUntil(logged('opened', work)));
  }
  if (!seat && !reading) return json(401, {Message: 'Unauthorized'});
  // Past today's limit (requests.ts): browsing goes on, playing meets the gate (below) in words of its own. A pause comes first. The hub
  // at its daily budget (the cap: requests.ts, hubPast) gates everyone on it the same way, whatever is left of their own.
  const ownSpent = !!seat && !seat.paused && await past(env, hub, seat.person, seat.limit), hubSpent = !!seat && !seat.paused && await hubPast(env, hub, seat.cap), over = ownSpent || hubSpent;
  if (seat) {countAs(request, hub, seat.app); charge(request, hub, seat.person);}
  // A play already under way on this device when they were paused or got there goes on to its title's end, counted all the same
  // (finishing: learned:D-CO-5, D-CO-8).
  const holds = seat?.paused ? PAUSED : over ? spent() : null, says = holds && !await finishing(env, hub, seat!, request, url, lower, path) ? holds : null;
  // A title's page opened through their own AIOMetadata setup, noted behind the answer (shown.ts).
  const opening = seat?.kind === VIA && request.method === 'GET' ? DETAILS.exec(lower)?.[1] ?? oneById(url, lower) : '';
  if (seat && opening) ctx.waitUntil(logged('shown', noteOpen(env, seat, opening, whenOf(request, env))));
  // Watching together, one play at a time (apart): another title asked to play, or its details opened, while the session's play is
  // live meets the gate too. `gateSays`: either gate, which the rest of this request answers alike.
  const byId = oneById(url, lower), elsewhere = seat && !says ? await apart(env, hub, seat, lower, byId, work => ctx.waitUntil(logged('together', work))) : null, gating = says ?? elsewhere;
  // The gate's clip for them, by a link of their own: each read of it counts on them (requests.ts, clipLink).
  const linkFor = (path: string) => seat ? clipLink(env, path, hub, seat.person, seat.app) : Promise.resolve(path);
  const gateSays = gating ? {...gating, link: await linkFor(gating.clip.path)} : null;
  // A play it refused (its versions or its file; never a title's page): they are told how to play something else (together.ts, refusedPlay).
  if (seat && elsewhere?.together && (GATE_ANSWER.test(lower) || FETCH.test(lower))) ctx.waitUntil(logged('together', refusedPlay(env, hub, seat.person, elsewhere.lines)));
  // Who asked, for the copy owner's own request log at Cloudflare, which blanks sign-ins and ids itself: the person's id within
  // the hub (people.id), never a sign-in, key, hub code, device or address. One line a request, from what is already known, written
  // as the answer goes, with its status and how long the hub took (`said`: index.ts). (PRIVACY.md, Where it lives.)
  if (seat) said.person = seat.person;
  if (seat) {
    if (lower === '/sessions/logout') {seats.delete(id); await env.DB.prepare('DELETE FROM devices WHERE id = ? AND hub = ?').bind(id, hub).run(); return new Response(null, {status: 204, headers: CORS});}
    // Paused, past today's limit, or watching together elsewhere: the gate (see gateFor), answered here, before anything is noted or
    // asked of their server. (A title's details are asked of it, and given the gate's version alone: gated, below.)
    // A clip handed over for a title (its versions, or its file sent to the clip) is kept, before the answer, so that device's reports
    // and marks of the title that follow are the clip's (clipOwn); a report the gate drops keeps a clip of its title fresh (clipHeard).
    if (gateSays) {
      const gate = gateFor(url, lower, gateSays);
      if (gate) {
        const clip = gate.status === 200 && GATE_ANSWER.test(lower) ? /items\/([\w-]{1,80})\//.exec(lower)?.[1] : gate.status === 302 ? FETCH.exec(lower)?.[1] : '';
        if (clip) await clipServed(env, hub, seat.person, id, clip).catch(() => null);
        const heard = gate.status === 204 && !reading ? LEGACY.exec(path)?.[1] ?? (REPORTS[lower] ? reportOf(await request.text().catch(() => '')).item : '') : '';
        if (heard) ctx.waitUntil(logged('clips', clipHeard(env, hub, seat.person, id, heard)));
        return gate;
      }
    }
    // The gate's version played from an app still holding it after the pause (or the day) ended: the clip again, never their server.
    if (sameId(MEDIASOURCEID(url), GATE_ID) && FETCH.exec(lower)?.[1]) {
      await clipServed(env, hub, seat.person, id, FETCH.exec(lower)![1]!).catch(() => null);
      return new Response(null, {status: 302, headers: {...CORS, 'cache-control': 'no-store', location: url.origin + await linkFor(GATE_CLIP)}});
    }
    if (now() - seat.seen > SEEN_EVERY) {const where = whereOf(request, env); seat.seen = now(); ctx.waitUntil(logged('seen', env.DB.prepare('UPDATE devices SET seen = ?, place = ?, net = ? WHERE id = ? AND hub = ?').bind(seat.seen, where.place, where.net, id, hub).run()));}
    // The defaults every AIOStreams app starts with (appdefaults.ts; learned:D-PL-2): the document of the hub's everyone id, answered
    // here and never asked of their own setup (which would answer, and keep, theirs): the hub's two, then the settings of the hub's
    // sleeve as this copy last read the hub (learned:D-TV-7); on AIOStreams' own server, its own everyone document laid over both
    // (keptEveryone). Read only: a write to it is refused, as AIOStreams refuses anyone but its owner.
    if (lower.startsWith('/displaypreferences/') && everyoneAsked(url, lower, await everyoneOf(hub))) {
      if (!reading) return json(403, {Message: 'Everyone’s settings here are the hub’s. Change your own in the app.'});
      const prefsId = /^\/displaypreferences\/([\w.-]{1,80})$/i.exec(path)?.[1] ?? '', client = url.searchParams.get('client') ?? url.searchParams.get('Client') ?? '';
      return json(200, everyoneDoc(prefsId, client, prefsId ? await keptEveryone(seat, prefsId, client) : null, found.settings));
    }
    // Their own settings read by an app after they pressed "Use the sleeve’s" (sleeveback.ts; learned:D-TV-8): this device has what
    // Apply left, so it leaves the list behind the answer, and the record goes once the list is empty or it is past its time.
    if (seat.back?.devices.includes(seat.screen) && request.method === 'GET' && lower === `/displaypreferences/${PREFS_ID}`) {
      const back = seat.back; back.devices = back.devices.filter(ref => ref !== seat.screen); if (!back.devices.length) seat.back = undefined;
      ctx.waitUntil(logged('sleeve back', readBy(env, hub, seat.person, seat.screen, now()).run()));
    }
    // An AIOStreams app's Activity: answered here from the hub's own history, theirs alone (appactivity.ts; learned:D-AC-6), whichever server
    // serves them, and Remove from history the same way (Clear with titles named: learned:D-AC-7). Anything else of AIOStreams' people and
    // history routes is never passed on: their server's own answers would be its history, not the hub's.
    if (AIOM_PRIVATE.test(lower)) {
      const who = {hub, person: seat.person, jf: seat.jf, name: seat.alias ?? '', avatar: `${base}/Users/${encodeURIComponent(seat.jf)}/Images/Primary?tag=${avatarTagFor(seat.alias ?? '', seat.avatar)}`};
      if (request.method === 'GET' && lower === APP_ACTIVITY) return json(200, await activity(env, who));
      if (request.method === 'GET' && (lower === APP_HISTORY || lower === APP_EXPORT)) {
        // Someone else's, asked for by their id: nobody by that id here, as AIOStreams says of a user the asker cannot see.
        if (!ownAsked(url.searchParams.get('userId') ?? url.searchParams.get('UserId'), seat.jf)) return json(404, {Message: 'User not found'});
        if (lower === APP_HISTORY) return json(200, await pages(env, who, url.searchParams.get('cursor'), url.searchParams.get('source') === 'local'));
        return new Response(JSON.stringify(await exported(env, who)), {status: 200, headers: {'content-type': 'application/json', 'content-disposition': 'attachment; filename="watch-history.json"', ...CORS}});
      }
      if (request.method === 'POST' && lower === APP_CLEAR) {
        // Remove from history (titles named): each as Not me takes a play (forgetTitle), theirs alone; a whole history, refused in words
        // of its own (owner, 31 Dec: learned:D-AC-7). The app shows no error of Clear, and offers Reset only when Activity lists more
        // than one person, which it never does here: the words are for any other app that asks.
        const asked = await request.json().catch(() => null) as {userId?: unknown; itemKeys?: unknown} | null;
        if (!ownAsked(typeof asked?.userId === 'string' ? asked.userId : null, seat.jf)) return json(404, {Message: 'User not found'});
        if (!Array.isArray(asked?.itemKeys)) return json(403, {Message: 'Clearing a whole history isn’t available here. Remove titles one at a time.'});
        const titles = [...new Set(asked.itemKeys.filter((key): key is string => typeof key === 'string' && /^[\w-]{1,80}$/.test(key)).map(canonical))];
        if (titles.length > CLEAR_AT_ONCE) return json(400, {Message: `Remove up to ${CLEAR_AT_ONCE} titles at a time.`});
        let cleared = 0;
        for (const title of titles) if (await forgetTitle(env, hub, seat.person, title)) cleared++;
        if (cleared) forgetCounts(hub, seat.person);
        return json(200, {cleared});
      }
      return json(403, {Message: 'Not available here'});
    }
    if (request.method === 'GET' && await rowScoped(seat, url, lower)) return json(200, {Items: [], TotalRecordCount: 0, StartIndex: 0});
  }
  let body = reading ? undefined : await request.text();
  // A configuration save from an AIOStreams app: the hub owns the audio and subtitle fields, so put its values in before they are
  // forwarded (and stored upstream). Other fields of the configuration are left as the app sent them.
  if (seat && body && request.method === 'POST' && CONFIG.test(lower)) {
    try {
      const given = JSON.parse(body) as unknown;
      if (given && typeof given === 'object' && !Array.isArray(given)) {
        const target = CONFIG.exec(lower)?.[1]?.toLowerCase(), other = target && target !== 'me' && target !== seat.jf.toLowerCase()
          ? await env.DB.prepare('SELECT id FROM people WHERE hub = ? AND jf = ? AND left_at = 0').bind(hub, target).first<{id: string}>() : null;
        Object.assign(given, mappedConfig(other ? await playbackChoice(env, hub, other.id) : seat));
        body = JSON.stringify(given);
      }
    } catch {/* not JSON: leave it as it came */}
  }
  // Their own settings saved by an app that has not read them since they pressed "Use the sleeve’s" (sleeveback.ts, guarded): the keys
  // it cleared are taken out where they still hold the old value, so that app's old copy doesn't bring them back; a new choice goes on.
  if (seat?.back && body && request.method === 'POST' && lower === `/displaypreferences/${PREFS_ID}`) body = guarded(body, seat.back, seat.screen) ?? body;
  if (seat && body && lower.startsWith('/sessions/playing') && ofGate(body)) {
    const {item} = reportOf(body);
    if (item) ctx.waitUntil(logged('clips', clipHeard(env, hub, seat.person, id, item)));
    return new Response(null, {status: 204, headers: CORS});
  }
  // The older reports, as the Sessions ones (see legacyReport).
  const legacy = seat && !reading ? LEGACY.exec(path) : null, older = legacy ? legacyReport(request.method, legacy, url, body) : null;
  if (seat && legacy && older && (ofGate(older.text) || sameId(MEDIASOURCEID(url), GATE_ID))) {
    ctx.waitUntil(logged('clips', clipHeard(env, hub, seat.person, id, legacy[1])));
    return new Response(null, {status: 204, headers: CORS});
  }
  // A report or a mark of a title whose clip this device was just handed: the clip's, answered and dropped (see clipServed).
  const clipItem = seat && !reading ? clipAsked(request.method, path, lower, body, older) : '';
  if (seat && clipItem && await clipOwn(env, hub, seat.person, id, clipItem)) {
    ctx.waitUntil(logged('clips', clipHeard(env, hub, seat.person, id, clipItem)));
    return new Response(null, {status: 204, headers: CORS});
  }
  // A tick of a title that ends a play of it with too little played to count (briefTick): the app's own as it moves on, answered here and
  // never passed to their server. Any other tick goes on as ever.
  // A tick of an episode with nothing of it playing here may be the one the app is leaving (leftTick): answered at once, and held to see.
  const ticking = seat && request.method === 'POST' ? PLAYED.exec(path)?.[1] ?? (userData(body) === 'played' ? USERDATA.exec(path)?.[1] ?? '' : '') : '';
  const tickOf = seat && ticking ? await briefTick(env, hub, seat, ticking, whenOf(request, env)) : 'none';
  if (seat && ticking && tickOf === 'brief') {
    console.log(JSON.stringify({tick: 'brief', app: seat.app}));
    return new Response(null, {status: 204, headers: CORS});
  }
  const holding = seat && ticking && tickOf === 'none' && showOf(ticking) && await onShowLately(env, hub, seat, ticking, whenOf(request, env)) ? await tickAnswer(seat, ticking, whenOf(request, env)) : null;
  if (seat && holding) {
    // (What was kept of theirs waits for a fresh answer from now on, as after any change from an app: touch, below.)
    const at = whenOf(request, env), wait = Number(TESTING(env) && env.LEAVE_AFTER) || LEAVE_AFTER;
    ctx.waitUntil(logged('left tick', leftTick(env, hub, seat, ticking, at, wait, whereOf(request, env), url.origin)));
    await logged('moved', movedNow(env, hub, seat.person, Date.now()));
    return json(200, holding);
  }
  // The last screen you used wins (learned:D-PB-1; stepOf): a paused report or a stop from a screen the title no longer follows, that only
  // says its player is still open, is answered here and kept for that screen's own sitting alone; never passed to their server.
  const reported = seat && body && REPORTS[lower] ? {kind: REPORTS[lower], text: body} : older, {step, behind} = seat && reported && reported.kind !== 'start' ? await stepOf(env, hub, seat, reported.kind, reported.text, whenOf(request, env)) : {step: '' as Step, behind: false};
  if (seat && reported && step === 'aside') {
    ctx.waitUntil(logged('note', note(env, hub, seat, reported.kind, reported.text, whereOf(request, env), url.origin, whenOf(request, env), undefined, false, undefined, step, behind)));
    return new Response(null, {status: 204, headers: CORS});
  }
  // (A finish it notes has its picks worked out at once beside it, in the background too: foryou.ts, pickNow.)
  const pickNow = (work: Promise<unknown>) => ctx.waitUntil(logged('picks now', work));
  // The same watch carried on (carriedFrom): its start and its stop are the hub's alone, noted; once it stops, its place goes to their server.
  const told_ = seat && reported && reported.kind !== 'progress' ? (() => {try {const got = JSON.parse(reported.text) as {PositionTicks?: number}; return {item: reportedId(got), position: Number(got?.PositionTicks ?? 0) / 1e7};} catch {return null;}})() : null;
  const place = Math.max(0, Math.round(Number(told_?.position) || 0));
  const carry = seat && reported && told_?.item ? reported.kind === 'start' ? await carriedFrom(env, hub, seat, canonical(told_.item), place, whenOf(request, env))
    : reported.kind === 'stop' && await continues(env, hub, seat, canonical(told_.item)) ? {from: 0, whole: 0} : null : null;
  if (seat && reported && told_ && carry) {
    const item = canonical(told_.item), at = whenOf(request, env), noted_ = note(env, hub, seat, reported.kind, reported.text, whereOf(request, env), url.origin, at, undefined, false, pickNow, step, behind, carry.from);
    ctx.waitUntil(logged('carried', reported.kind !== 'stop' ? noted_ : noted_.then(async () => {
      const whole = (await env.DB.prepare('SELECT duration FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, seat.person, item).first<{duration: number}>())?.duration ?? 0;
      await keepSpot(seat, item, await spotAfter(env, item, place, whole), Math.floor(at / 1000));
      await movedNow(env, hub, seat.person, Date.now());
    })));
    return new Response(null, {status: 204, headers: CORS});
  }
  // (What noting a report found is kept for a stop: a finish that keeps its place, written to their server once it took the stop.)
  const noting = seat && body && REPORTS[lower] ? note(env, hub, seat, REPORTS[lower], body, whereOf(request, env), url.origin, whenOf(request, env), undefined, false, pickNow, step, behind)
    : seat && older ? note(env, hub, seat, older.kind, older.text, whereOf(request, env), url.origin, whenOf(request, env), undefined, false, pickNow, step, behind) : null;
  if (noting) ctx.waitUntil(logged('note', noting));
  // The next episode's versions asked for ahead, as this one nears its end (warm.ts): from a report of theirs playing, noted, with up to
  // two minutes left; through their own AIOMetadata setup only, never while paused or past a limit, nor held by a watch session's gate.
  if (noting && seat?.kind === VIA && !holds && !gating && reported?.kind === 'progress') {
    const item = canonical(reportOf(reported.text).item);
    if (packedKind(item).kind === 4) ctx.waitUntil(logged('warm', noting.then(async outcome => {
      if (!warmDue(outcome?.left)) return;
      const next = await nextEpisode(seat, item);
      if (next) await warmNext(env, hub, seat.person, next, outcome!.left!);
    })));
  }
  const forward = legacy && seat?.kind === VIA ? path.replace(/^\/users\/[^/]+/i, '') : path;
  // AIOMetadata's libraries are its catalog rows, so "watched, in this library" only covers what the row shows today. In a real
  // Jellyfin server a library holds everything, which is what history readers (Trakt's own Jellyfin sync) rely on: they ask
  // library by library. So a watched list asked for under one of the person's own top-level libraries is answered from all of
  // what they have watched. Anything else under a parent (a show, a season, a folder) is passed on as asked.
  let search = url.search;
  // Any stream addon may attach RequiredHttpHeaders (a Referer, say) to a version. AIOMetadata hides such a version unless asked to
  // pass it on with this flag, so the hub asks, but only for Odin: it is the one app that sends RequiredHttpHeaders with the stream.
  // Strand, Nuvio, Plezy and the web player ignore them (measured), so for them such a version would be listed and then fail to play;
  // left hidden, they pick one that plays (learned:L-PL-11). Purely generic otherwise: nothing here knows which addon or header.
  if (seat?.kind === VIA && ODIN.test(seat.app) && PLAYBACK_INFO.test(lower)) {
    if (request.method === 'POST' && body) {
      try {
        const given = JSON.parse(body) as unknown;
        if (given && typeof given === 'object' && !Array.isArray(given)) body = JSON.stringify({...(given as Record<string, unknown>), EnableRequiredHttpHeaders: true});
      } catch {/* not JSON: leave it */}
    } else if (request.method === 'GET' && !/[?&]EnableRequiredHttpHeaders=/i.test(search)) {
      search += `${search.includes('?') ? '&' : '?'}EnableRequiredHttpHeaders=true`;
    }
  }
  // Behind a gate the versions are the gate's (gated, below), so none are asked for: an app that names MediaSources in the fields it
  // asks for (Infuse) has their server look up streams for a title's details and wait for them (AIOMetadata 4.2.3, read 10 Dec);
  // without it the server answers with a stand-in version, put aside below all the same.
  if (gateSays) search = sourceless(search);
  if (seat?.kind === VIA && reading && /^\/(users\/[^/]+\/)?items$/.test(lower)) {
    const params = new URLSearchParams(url.search), named = (name: string) => [...params.keys()].filter(key => key.toLowerCase() === name);
    const parent = named('parentid').map(key => params.get(key))[0], played = named('isplayed').map(key => params.get(key)?.toLowerCase())[0];
    if (parent && played === 'true' && (await librariesOf(seat)).has(parent)) {for (const key of named('parentid')) params.delete(key); search = `?${params}`;}
  }
  // The right file first (see rightFirst): the facts are looked up beside the app's own request. A version the app names by the Id
  // it was shown is turned back into the server's Id (an exchange made earlier, see keepPair), in the address and in a
  // PlaybackInfo body.
  const asked = seat && !gateSays ? VERSIONS.exec(path) : null, streamed = seat && !asked ? FETCH.exec(lower) : null, title = asked?.[1] ?? streamed?.[1] ?? streamed?.[2] ?? '';
  // Their server's versions asked for by that device, or the title's file read from there: a clip it was handed for the title is over
  // (clipsGone).
  // (A file read that may be answered as an ended play's is looked at first: `filing`, below, where the clip is let go if it is not.
  // Versions asked for lift an ended play too: endedGone, in the same trip.)
  const filing = !!seat && !gateSays && !!streamed?.[1] && reading;
  if (seat && title && (asked?.[2] || (streamed && !filing))) ctx.waitUntil(logged('clips', asked?.[2] && seat.screen ? env.DB.batch([clipsGone(env, hub, seat.person, id, title), endedGone(env, seat, title)]) : clipsGone(env, hub, seat.person, id, title).run()));
  if (asked && seat && TESTING(env) && request.headers.get('x-test-dead')) deadLookUps(seat, asked[1]);
  let facts = asked && seat ? factsFor(seat, asked[1], !!asked[2]) : undefined, kin = asked && seat ? kinOf(env, seat, asked[1]) : undefined;
  if (facts) ctx.waitUntil(facts.catch(() => null));
  if (kin) ctx.waitUntil(logged('kin', kin));
  let pair: Pair | null = null, named = '', sourceId = '';
  if (seat && title) {
    const params = new URLSearchParams(search), keys = [...new Set([...params.keys()].filter(key => key.toLowerCase() === 'mediasourceid'))];
    let sent: Record<string, unknown> | null = null;
    if (asked?.[2] && body) {try {const parsed = JSON.parse(body); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) sent = parsed;} catch {sent = null;}}
    const given = keys.map(key => params.get(key)).find(Boolean) ?? (typeof sent?.MediaSourceId === 'string' ? sent.MediaSourceId : '');
    sourceId = given;
    if (given) {
      pair = AIOSTREAMS.test(seat.app) ? null : await pairOf(env, seat, title);
      if (pair) {
        for (const key of keys) params.set(key, exchanged(pair, params.get(key) ?? ''));
        if (keys.length) search = `?${params}`;
        if (sent && typeof sent.MediaSourceId === 'string') {sent.MediaSourceId = exchanged(pair, sent.MediaSourceId); body = JSON.stringify(sent);}
      }
      named = sameId(given, title) ? '' : given;
    }
  }
  // The version a file asked for is of (MediaSourceId; none named, the server's first), turned to its own id here, once, for all that
  // follows (versionNamed: the address kept for it, below, and the download, fetched).
  const version = seat && streamed ? versionNamed(env, seat, title, sourceId, 'first').catch((): Played => ({id: '', known: null})) : null;
  // A title's file read (GET or HEAD of /Videos/{id}/stream): what is kept for it, read beside everything else (fileRows): the versions'
  // addresses (keepStreams), this device's play of it (keepPlay) and whether that was ended. `midway`: a read of their AIOMetadata's that
  // carries a play on (not from the file's start), answered from what is kept before their server is asked at all (below, PLAY_KIND).
  const range = request.headers.get('range'), none: FileRows = {kept: {}, play: null, ended: false};
  const filed = filing && seat && version ? fileRows(env, seat, streamed![1]).catch(() => none) : null, midway = !!filed && seat?.kind === VIA && !opens(range);
  const send = (live: Seat | null, at?: string, signal?: AbortSignal) => {
    const headers = new Headers(), inbound: [string, string][] = live ? [[token, live.up], [live.jf, live.upId]] : [];
    for (const name of [...AUTH_HEADERS, 'content-type', 'accept', 'user-agent', 'range', 'accept-language']) {const value = request.headers.get(name); if (value) headers.set(name, swap(value, AUTH_HEADERS.includes(name) ? inbound : []));}
    const target = (live?.base ?? env.UP_ORIGIN + MOUNT) + (at ?? swap(forward, inbound) + swap(search, inbound));
    // A socket (/socket): its sign-in carried as any request's, in the address or in a header (Odin 1.2026.308 signs one in by header
    // alone), and nothing else of the app's.
    if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') {
      const signed = new Headers({upgrade: 'websocket'});
      for (const name of AUTH_HEADERS) {const value = headers.get(name); if (value) signed.set(name, value);}
      return fetch(target, {headers: signed});
    }
    return fetch(target, {method: request.method, headers, body: body === undefined ? undefined : swap(body, inbound), redirect: 'manual', signal});
  };
  // How the server answered, for the Servers card (servers.ts), by the server the call went to. Kept going after an app that stopped
  // waiting hung up, so a server slow enough to be given up on is still counted. A sign-in it refused (401) is not its trouble: the
  // try after that one is what counts.
  const server: Server = seat?.kind === VIA ? 'aiometadata' : 'aiostreams';
  // Counted once: as it answers, or, when a setup kept ready answered first (step 5, below), as no answer then (`given`).
  let given = () => {};
  const ask = (live: Seat | null) => {
    const answer = send(live), began = Date.now();
    let counted = false;
    const told = (status: number) => {if (counted) return null; counted = true; const verdict = judge(request.method, path + url.search, status, Date.now() - began); return verdict && tally(env, hub, server, whenOf(request, env), verdict, seat?.person);};
    given = () => {const work = told(0); if (work) ctx.waitUntil(logged('servers', work));};
    ctx.waitUntil(logged('servers', answer.then(got => told(got.status), () => told(0))));
    return answer;
  };
  // Asked for, and once more signed in anew when the sign-in is refused.
  const reach = async (from: Seat | null): Promise<{live: Seat | null; upstream: Response}> => {
    let live = from, upstream = await ask(live);
    if (live && upstream.status === 401) {
      // AIOStreams no longer accepts the kept sign-in (its password or PIN changed). Sign in again once and retry.
      // Another request may already have done so; only sign in again if the kept one is the one that was just refused.
      seats.delete(id);
      const kept = await getSecret<Upstream>(env, hub, live.person, live.kind);
      let fresh = kept?.auth ? JSON.parse(kept.auth) as Answer : null;
      if (kept && (!fresh || fresh.AccessToken === live.up)) fresh = await mint(env, hub, live.person, live.jf, kept, live.kind);
      if (fresh && fresh.AccessToken !== live.up) {live = {...live, up: fresh.AccessToken, upId: fresh.User.Id}; upstream = await ask(live);}
    }
    return {live, upstream};
  };
  // What a Home is made of, from its kept copy (kept.ts): at once when it may be, asked for again behind when it is a few minutes old.
  // `keeps`: an answer put away for next time, asked for at `at`. Nothing of it is used while paused or past the day's limit.
  // `paged`: the same for a page past the first few, which is never kept; only where its list ends is learnt from it (kept.ts, ended).
  const paged = seat && !gateSays && seat.kind === VIA && request.method === 'GET' ? await ticketOf(env, url, lower, seat, clientOf(request)) : null, ticket = paged?.deep ? null : paged;
  // Paused or past the day's limit nothing kept is used, but a list of their libraries still leaves out their own rows noted as empty
  // (kept.ts, shown): read for that alone (`listing`), so an empty Watchlist is not a library with nothing in it.
  const listing = seat && says && seat.kind === VIA && request.method === 'GET' ? await ticketOf(env, url, lower, seat, clientOf(request)).then(got => got?.views ? got : null) : null;
  // A page past where its list ends, as their server said a moment ago: answered at once.
  const beyond = paged ? pastEnd(paged) : null;
  if (beyond !== null) return new Response(beyond, {status: 200, headers: {...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-hub-kept': 'end', 'x-hub-total-ms': String(Date.now() - started)}});
  // (The test run may say the database is that slow to answer, or that it is that much later: x-test-slow, x-test-later, in ms.)
  const slow = Number(TESTING(env) && request.headers.get('x-test-slow')) || 0, later = Number(TESTING(env) && request.headers.get('x-test-later')) || 0;
  // What is kept, read as the request comes. A Home's is waited for, as a copy may answer at once; a page past Home's never is: its copy
  // only stands in, so their server is asked meanwhile and the read is waited for only once it fails (as the stream stand-in's is, standBy).
  // Their setup was saved since the sign-in was read: it is read anew for the next request, and nothing of this one is kept.
  const hearing: Promise<Look | null> = !ticket ? Promise.resolve(null) : Promise.race([(slow ? pause(slow).then(() => look(env, ticket, Date.now() + later)) : look(env, ticket, Date.now() + later)).catch(() => null), pause(WAIT).then(() => null)])
    .then(heard => {if (heard === 'old') seats.delete(id); return heard === 'old' ? null : heard;});
  let was: Look | null = ticket && !ticket.kind ? await hearing : null;
  const keeps = async (live: Seat, text: string, at: number) => {
    const server = await serverIdFor(env, hub), kept = ticket?.kind ? await hearing : was;
    const writes = ticket && kept && server ? await keep(env, ticket, kept, at, bared(text, ticket, live, server, env.UP_ORIGIN), true) : [];
    if (writes.length) await env.DB.batch(writes).then(wrote, error => {unwritten(); throw error;});
  };
  // A list of their libraries leaves out their own rows noted as empty, and has a note over five minutes old looked at again behind (kept.ts, shown).
  const recheckEmpty = (catalogs: string[]) => ctx.waitUntil(logged('empty', recheck(env, hub, seat!.person, catalogs)));
  // A row listed (shown.ts): its library id and where the page starts; or Continue Watching and Next Up, by the way; behind the answer.
  const startAt = Number([...url.searchParams].find(([name]) => name.toLowerCase() === 'startindex')?.[1]) || 0;
  const noteRow = (body: string) => {
    const way = ticket?.kind === 'resume' || ticket?.kind === 'nextup' ? 'continue' : '';
    if (seat?.kind === VIA && ticket && (way || (ticket.parent && !ticket.kind))) ctx.waitUntil(logged('shown', noteShown(env, seat, ticket.parent, startAt, body, whenOf(request, env), way)));
  };
  const copied = async (body: string, how: string, at: number) => new Response(ended(ticket!, filled(await shown(ticket!, was, body, recheckEmpty, Date.now() + later), base, seat!.jf)), {status: 200, headers: {...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-hub-kept': `${how} ${Math.max(0, Math.round((Date.now() - at) / 1000))}`, 'x-hub-total-ms': String(Date.now() - started)}});
  // A copy standing in while their server is down, noted for the Servers card; a page past Home with where they got to as the hub last
  // heard it (kept.ts, resumed).
  const stoodIn = async (body: string) => {
    const at = was!.had!.at, page = ticket!.kind ? await resumed(env, ticket!, body, at).catch(() => body) : body;
    ctx.waitUntil(logged('stood', Promise.resolve(ticket!.kind ? stoodPage(env, hub) : stood(env, hub)))); return copied(page, 'down', at);
  };
  if (ticket && was?.had && was.body !== null && await writable(env, hub, Date.now() + later)) {
    noteRow(was.body);
    // (And at once, a copy of a row that is the same whatever they do, made before something of theirs moved: `behind`, kept.ts.)
    const over = Date.now() - was.had.at > FRESH || was.behind ? renewing(ticket) : null;
    if (over) ctx.waitUntil(logged('kept', (async () => {
      const at = Date.now(), got = await reach(seat).catch(() => null);
      if (!got?.live || got.upstream.status !== 200 || failing(got.upstream)) {
        await got?.upstream.body?.cancel(); over(false);
        if (got && refuses(got.upstream.status)) await env.DB.batch(missing(env, ticket, at));
        await stood(env, hub); return;
      }
      await keeps(got.live, await got.upstream.text(), at); over(true);
    })()));
    return copied(was.body, 'kept', was.had.at);
  }
  // A change made from an app (a mark, a save, a drop, a stop): what was kept of theirs waits for a fresh answer from now on, noted
  // before the app has its answer, so nothing it asks for next can look undone. While something plays, now and then.
  const touching = seat && !reading && !QUIET_POSTS.test(lower), report = REPORTS[lower] ?? older?.kind;
  // (A route their server does not have changed nothing.)
  const touch = async (status = 0) => {
    if (!seat || !touching || status === 404 || status === 405) return;
    if (report && report !== 'stop') {const work = playing(env, hub, seat.person, id, older?.text ?? body ?? '', Date.now() + later); if (work) ctx.waitUntil(logged('moved', work));}
    else await logged('moved', movedNow(env, hub, seat.person, Date.now() + later));
  };
  // A search (search.ts): the hub's answer when what TMDB said for the words has titles within the person's settings, else their
  // server's, asked only then; one slower than HEDGE has theirs asked as well, and whichever comes first is sent. Suggestions
  // (/Search/Hints) the same, in their shape; their server's, from a server seen to have none of its own, are its search's
  // (see hinted, below). The words TMDB's search reads by are read behind a person's first request to this running copy, or by
  // the first search that needs them. (The tests may ask for a copy that has read nothing yet.)
  if (seat?.kind === VIA && TESTING(env) && request.headers.get('x-test-cold')) {forgetSearch(); hintless.clear(); standbys.clear();}
  if (seat?.kind === VIA) warm(env, ctx, hub);
  const sought = seat && !gateSays && seat.kind === VIA && request.method === 'GET' && !ticket ? askedOf(url, lower) : null;
  // The same list asked for again while the first is on its way: one call, shared (kept.ts, together), with this app's own sign-in.
  const sharing = ticket && seat ? together(ticket, () => reach(seat), work => ctx.waitUntil(logged('kept', work))) : null, joined = !!sharing?.joined;
  // Suggestions from a server seen to have none: not asked for (their search fills them, below).
  const noHints = seat && !gateSays && seat.kind === VIA && request.method === 'GET' && lower === '/search/hints' && (hintless.get(new URL(seat.base).origin) ?? 0) > Date.now() && hintsAsked(url, seat.upId) ? {live: seat, upstream: new Response(JSON.stringify({SearchHints: [], TotalRecordCount: 0}), {status: 200, headers: {'content-type': 'application/json'}})} : null;
  // Their server is asked at once, but for a search: only when it is to answer.
  const askedAt = Date.now();
  // Whether a setup kept ready may answer for their server (step 5, below), and how long theirs is waited for first.
  const backing = seat?.kind === VIA && found.homes.length > 0 && (reading || PLAYBACK_INFO.test(lower)) && !request.headers.get('upgrade') && !!judge(request.method, path, 0, 0);
  const hedge = Number(TESTING(env) && request.headers.get('x-test-hedge')) || SLOW;
  type Reaching = Promise<{live: Seat | null; upstream: Response}>;
  let reaching: Reaching | null = null;
  const reachNow = () => reaching ??= noHints ? Promise.resolve(noHints) : !sharing ? reach(seat) : !joined ? sharing.reaching : sharing.reaching.then(got => ({...got, live: got.live && seat ? {...seat, up: got.live.up, upId: got.live.upId} : got.live}));
  // (A title's file read waits for what is kept, read since the request came: their server is asked only when that does not answer it.)
  if (!sought && !filed) reachNow();
  // One show's Next Up (TEMPORARY, nextup.ts): its episodes read beside it, as the person, to set the answer right should it be wrong.
  const showAsk = seat?.kind === VIA && !gateSays && request.method === 'GET' ? showAsked(url, lower, seat.upId) : null;
  const showEpisodes = showAsk && seat ? send(seat, showAsk.episodes).then(got => got.ok ? got.text() : (got.body?.cancel(), null)).catch(() => null) : null;
  if (seat && sought) {
    const finding = searchFor(env, ctx, {hub, person: seat.person, device: clientOf(request).device, ask: (at, signal) => fetch(seat.base + at, {headers: {accept: 'application/json', authorization: asPerson(seat)}, signal}).catch(() => null)}, sought, seat.upId).catch(() => null);
    let mine = await Promise.race([finding, pause(HEDGE).then(() => undefined)]);
    if (mine === undefined) mine = await Promise.race([finding, reachNow().then(() => null, () => null)]);
    if (mine) {
      // (Their answer, if asked after HEDGE, is not read.)
      const theirs = reaching as Reaching | null;
      if (theirs) ctx.waitUntil(logged('search', theirs.then(got => got.upstream.body?.cancel(), () => undefined)));
      let text = sought.hints ? hinted(mine.text) ?? mine.text : mine.text;
      // (What the search found, noted as their server's would be, below: shown.ts, a way to a title.)
      ctx.waitUntil(logged('shown', noteShown(env, seat, '', 0, text, whenOf(request, env), 'search')));
      text = outward(swap(text, [[seat.base, base]]), seat.upId, seat.jf, await serverIdFor(env, hub), false);
      text = swap(text, [[seat.upId, seat.jf], [seat.up, token], [env.UP_ORIGIN + MOUNT, base]]);
      // x-hub-search: which way the words were read ('titles', 'kw', 'person', 'genre+lang'...), never the words.
      return new Response(text, {status: 200, headers: {...CORS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-hub-search': mine.how, 'x-hub-total-ms': String(Date.now() - started)}});
    }
  }
  type Reached = {live: Seat | null; upstream: Response};
  let reached: Reached | null = null;
  // The copy standing in for what their server gave (`got`; null: nothing in time, or no answer at all), if it still may. A row their
  // server says is not there is noted (and let go once gone for good) in the same trip as the copy is read.
  const standing = async (got: {live: Seat | null; upstream: Response} | null) => {
    const body = await standIn(env, ticket!, was!, got?.upstream.status ?? 0, got && refuses(got.upstream.status) ? missing(env, ticket!, askedAt) : []).catch(() => null);
    if (body === null) return null;
    if (got) ctx.waitUntil(logged('kept', Promise.resolve(got.upstream.body?.cancel())));
    // An answer that comes after all is kept for next time.
    else if (!joined) ctx.waitUntil(logged('kept', reachNow().then(async late => {if (late.live && late.upstream.status === 200 && !failing(late.upstream)) await keeps(late.live, await late.upstream.text(), askedAt);}, () => undefined)));
    return stoodIn(body);
  };
  if (ticket && !ticket.kind && was?.stands) {
    // Their server gets as long as it ever took; only when it does not answer at all does the copy stand in.
    reached = await Promise.race([reachNow().catch(() => null), new Promise<null>(done => setTimeout(() => done(null), PATIENCE))]);
    if (!reached || failing(reached.upstream)) {const stood = await standing(reached); if (stood) return stood;}
  }
  // A page past Home: what is kept is waited for only once their server failed it (see hearing). With nothing to stand in, the app
  // gets what their server gave, or waits on for it.
  if (ticket?.kind) {
    // (With no copy to stand in and a setup kept ready to ask, not past SLOW: step 5, below, asks it.)
    const late = backing ? hearing.then(heard => pause(heard?.stands ? PATIENCE : hedge)) : pause(PATIENCE);
    const first = await Promise.race([reachNow().then(got => ({got}), () => ({got: null})), late.then(() => null)]);
    if (first?.got && !failing(first.got.upstream)) reached = first.got;
    else {
      was = await hearing;
      if (was?.stands) {const stood = await standing(first?.got ?? null); if (stood) return stood;}
      reached = first?.got ?? null;
    }
  }
  // Asked with no sign-in (how some apps tell a server is there at all): while AIOStreams does not answer within PUBLIC_WAIT, the last
  // good answer stands in, by hub (publicKept); it says the hub's one server id either way (below).
  const open = !seat && PUBLIC.test(lower);
  if (open) {
    reached = await Promise.race([reachNow().catch(() => null), pause(PUBLIC_WAIT).then(() => null)]);
    if (!reached || reached.upstream.status !== 200) {
      const kept = await publicKept(env, hub, lower);
      // (Kept without the sleeve, which is added as it leaves: sleeve.ts.)
      if (kept) {
        if (reached) ctx.waitUntil(logged('public', Promise.resolve(reached.upstream.body?.cancel())));
        const dress = INFO.test(lower) ? dressed(found.sheet, kept.text) : null;
        return new Response(dress ?? kept.text, {status: 200, headers: {...CORS, 'content-type': kept.type, 'cache-control': 'no-store', 'x-hub-kept': 'down', ...(dress && found.sheet ? {'x-hub-sleeve': found.sheet.tag} : {})}});
      }
    }
  }
  // A playback report their server could not take: answered 204, sent once more behind (see REPORT_WAIT). One log line each,
  // its kind and how their server answered (0: not at all), never whose or what, to see how often. (The tests may wait less: x-test-wait.)
  const reporting = seat && (request.method === 'POST' && (REPORTS[lower] || lower === '/sessions/playing/ping') || older) ? REPORTS[lower] ?? older?.kind ?? 'ping' : null;
  if (seat && reporting) {
    const first = reachNow(), wait = Number(TESTING(env) && request.headers.get('x-test-wait')) || REPORT_WAIT;
    const got = await Promise.race([first.catch(() => null), pause(wait).then(() => undefined)]);
    // (A progress report or a Ping it no longer holds the play for: answered, and let go.)
    if (got && got.upstream.status === 404 && reporting !== 'start' && reporting !== 'stop') {
      await got.upstream.body?.cancel(); await touch();
      console.log(JSON.stringify({report: reporting, lost: 404}));
      return new Response(null, {status: 204, headers: CORS});
    }
    if (!got || got.upstream.status >= 500) {
      await touch(got?.upstream.status ?? 0);
      ctx.waitUntil(logged('report', (async () => {
        const late = got === undefined ? await first.catch(() => null) : got;
        await late?.upstream.body?.cancel();
        if (late && late.upstream.status < 500) {console.log(JSON.stringify({report: reporting, late: late.upstream.status})); return;}
        console.log(JSON.stringify({report: reporting, held: late?.upstream.status ?? 0}));
        await pause(AGAIN_AFTER);
        const again = await send(late?.live ?? seat).catch(() => null);
        await again?.body?.cancel();
        console.log(JSON.stringify({report: reporting, again: again?.status ?? 0}));
      })()));
      return new Response(null, {status: 204, headers: CORS});
    }
  }
  // A title's file handed over: noted, for the download lines on Activity (see fetched), whether their server sent the app to it or the
  // hub did from what it keeps (below). Not from a tool by hand (BY_HAND), nor its opens: it counts toward their limit as any request
  // does, and is no app of theirs.
  const byHand = BY_HAND.test(request.headers.get('user-agent') ?? '');
  const noteFetch = (live: Seat, played: Promise<Played>) => {
    const file = byHand ? null : FETCH.exec(lower);
    if (file && (file[2] || [...url.searchParams].some(([name, value]) => name.toLowerCase() === 'static' && value.toLowerCase() === 'true'))) ctx.waitUntil(logged('fetched', fetched(env, hub, live, path.split('/')[2], !!file[2], whenOf(request, env), whereOf(request, env), request.headers, played)));
  };
  // A title's file read (see PLAY_KIND, and keepStreams). One log line for an answer made here, without the address or whose it was.
  if (filed && seat && version && !reached) {
    const mine = seat, item = streamed![1], rows = await filed, own = (await version).id, at = `${hub}/${mine.person}/${mine.screen || mine.on}/${idOf(item)}`;
    const noteFile = () => {if (request.method === 'GET') noteFetch(mine, version);};
    // Sent to an address kept here, as their server would have sent it.
    const sent = (address: string, how: string, was?: number | string) => {
      console.log(JSON.stringify({stream: how, ...(was === undefined ? {} : {was})}));
      noteFile();
      return new Response(null, {status: 302, headers: {...CORS, 'cache-control': 'no-store', location: address, 'x-hub-total-ms': String(Date.now() - started)}});
    };
    // The play ended (never spinning): the gate's clip, as it answers the part asked for, kept as handed over.
    const end = async (why: string, first = true) => {
      fileReads.delete(at);
      if (first) await Promise.all([clipServed(env, hub, mine.person, id, item), mine.screen ? endPlay(env, mine, item) : null]).catch(() => null);
      // (Held on while the app keeps asking, written once a minute at most in a running copy, as the clip is.)
      else {const fresh = Date.now() - (clipsHeard.get(`${hub}/${mine.person}/${id}/${idOf(item)}`) ?? 0) >= CLIP_HEARD; ctx.waitUntil(logged('clips', Promise.all([clipHeard(env, hub, mine.person, id, item), fresh && mine.screen ? endPlay(env, mine, item) : null])));}
      console.log(JSON.stringify({stream: 'ended', why}));
      const clip = await gateClip(request, env, GATE_CLIP), headers = new Headers(clip.headers);
      headers.set('cache-control', 'no-store'); headers.set('x-hub-total-ms', String(Date.now() - started));
      return new Response(clip.body, {status: clip.status, headers});
    };
    if (rows.ended) return end('held', false);
    // (A real read of the file: a clip this device was handed for the title is over.)
    ctx.waitUntil(logged('clips', clipsGone(env, hub, mine.person, id, title).run()));
    const read = readOf(at, range), failedNow = () => {const known = fileReads.get(at); if (known) known.failed += 1; return (known?.failed ?? 0) >= FAILED_MOST;};
    if (read.same > SAME_MOST) return end('same');
    // Kept as this device's play, before the answer goes, when it changed. Never an address on their server.
    const remember = async (address: string, v: string) => {
      if (mine.kind !== VIA || request.method !== 'GET' || (rows.play?.a === address && rows.play.v === v)) return;
      if ([new URL(mine.base).origin, env.UP_ORIGIN + MOUNT, mine.up, mine.upId].some(part => part && address.includes(part))) return;
      await logged('play', keepPlay(env, mine, item, {a: address, v}));
    };
    const wait = Number(TESTING(env) && request.headers.get('x-test-wait')) || STREAM_WAIT;
    const asking = () => Promise.race([reachNow().catch(() => null), pause(wait).then(() => undefined)]);
    const failing = (got: Reached | null | undefined) => !got || got.upstream.status === 404 || got.upstream.status >= 500;
    const letGo = (got: Reached | null | undefined) => got ? got.upstream.body?.cancel() : ctx.waitUntil(logged('stream', reachNow().then(late => late.upstream.body?.cancel(), () => undefined)));
    const whereTo = (got: Reached) => got.upstream.status === 302 || got.upstream.status === 307 ? got.upstream.headers.get('location') ?? '' : '';
    if (midway) {
      // The play this device opened, unless the read names another version than it; else that version's kept address.
      const play = rows.play && (!named || (!!rows.play.v && rows.play.v === own)) ? rows.play : null, address = play?.a ?? (own ? rows.kept[own] : undefined);
      // (`sure`: the version it is of, as far as is known, to ask their server by; `certain`: only as kept or as the app named it.)
      const sure = play ? play.v : own, certain = play ? play.v : named ? own : '';
      // (Only a start read replaces a play kept: a part of another version read meanwhile leaves it be.)
      const again = read.same >= SAME_AGAIN && !!certain, mayKeep = !!play || !rows.play;
      if (address && !again) {if (!rows.play) await remember(address, certain); return sent(address, play ? 'play' : 'kept');}
      // Nothing kept, or the same part asked again: their server is asked for that version by its own id (it answers that file, or none).
      if (sure) {const params = new URLSearchParams(search); for (const key of [...params.keys()]) if (key.toLowerCase() === 'mediasourceid') params.delete(key); params.set('MediaSourceId', sure); search = `?${params}`;}
      const got = await asking();
      if (failing(got)) {
        if (address) {await letGo(got); return sent(address, play ? 'play' : 'kept', got === undefined ? 'late' : got?.upstream.status ?? 0);}
      } else if (got && whereTo(got) && mayKeep) await remember(whereTo(got), certain);
      reached = got === undefined ? await reachNow().catch(() => null) : got;
    } else {
      const got = mine.kind === VIA ? await asking() : await reachNow().catch(() => null);
      if (mine.kind === VIA && failing(got)) {
        // Their server forgot the version (404), failed (5xx) or did not answer in STREAM_WAIT: the address kept for it.
        const address = own ? rows.kept[own] : undefined;
        if (address) {await letGo(got); await remember(address, own); return sent(address, 'kept', got === undefined ? 'late' : got?.upstream.status ?? 0);}
      } else if (got && whereTo(got)) {const to = whereTo(got); await remember(to, Object.keys(rows.kept).find(key => rows.kept[key] === to) ?? (named ? own : ''));}
      reached = got === undefined ? await reachNow().catch(() => null) : got;
    }
    // (An answer slower than STREAM_WAIT with nothing kept to stand in was waited for, above: slow is not failed.)
    // A failure going back to the app: counted, and the play ended at FAILED_MOST in a row. A refused sign-in (401) is the app's to mend.
    const status = reached?.upstream.status ?? 0;
    if (status !== 401 && (status === 0 || status >= 400)) {if (failedNow()) {await reached?.upstream.body?.cancel(); return end('failed');}}
    else {const known = fileReads.get(at); if (known) known.failed = 0;}
  }
  // Home per request (docs/dev/failover.md, step 5): a read (or a title's versions) their server in use fails (no answer, a 5xx, or a 404 where
  // every such server has the route: judge's failure), with no kept copy standing in above, is asked of their setup kept ready on the next
  // listed Home server, then the one after (readyFor), as streams.ts asks the next Streams server: at once when it fails, too when it has
  // not answered in SLOW (where the call counts as failed anyway), and the first good answer taken; the late one let go. A 404 elsewhere, a
  // 401 (signed in anew above), any other 4xx is an answer about what was asked. Not a report or any other write (a report is answered 204
  // above; history is filled at the switch), nor pictures, video or a live connection (judge looks at none of them: a version's stream
  // has its kept address, standBy, which a version given here keeps too). Its answer is shown as theirs would be (`live`, below), never
  // kept as a copy of theirs; their server is counted as failing all the same (`given`), so the switch (failover.ts) still comes. Nothing
  // asked of anyone more when their server answers, or for a hub with no Home list. (The test run may hedge sooner: x-test-hedge.)
  const down = (got: Reached | null) => !got || got.upstream.status >= 500 || (got.upstream.status === 404 && judge(request.method, path + url.search, 404, 0) === 'failed');
  if (backing && seat && (!reached || down(reached))) {
    const first = reached ? Promise.resolve(reached) : reachNow().catch(() => null), ready = readyFor(env, seat, found.homes);
    const standby = async (at: number, signal: AbortSignal): Promise<Reached | null> => {
      if (!at) return first;
      let live = await ready[at - 1](), got = live && await send(live, undefined, signal).catch(() => null);
      // A sign-in there no longer taken (its setup made again, or signed out): made anew once.
      if (live && got?.status === 401) {await got.body?.cancel(); live = await ready[at - 1](live.up); got = live && await send(live, undefined, signal).catch(() => null);}
      if (!live || !got) return null;
      // (A refusal there is never passed on: the app would take it for its own sign-in.)
      if (down({live, upstream: got}) || got.status === 401 || got.status === 403) {await got.body?.cancel(); return null;}
      return {live, upstream: got};
    };
    const won = await race([0, ...ready.map((_, at) => at + 1)], standby, got => !down(got), hedge, 0, Math.max(0, hedge - (Date.now() - askedAt)));
    if (won.from > 0) {
      reached = won.got; given();
      ctx.waitUntil(logged('ready', first.then(late => late?.upstream.body?.cancel())));
      console.log(JSON.stringify({home: 'ready', ms: Date.now() - started}));
    } else reached = await first;
  }
  try {reached ??= await reachNow();} catch (error) {await touch(); throw error;}
  const {live} = reached;
  // Versions a setup kept ready gave, as their server failed them (step 5): ordered, and their audio picked, by what that server says,
  // asked there (factsAt), not by theirs, which failed them too.
  if (asked && live?.from) {
    facts = factsFor(live, asked[1], !!asked[2]); kin = kinOf(env, live, asked[1]);
    if (facts) ctx.waitUntil(facts.catch(() => null));
    if (kin) ctx.waitUntil(logged('kin', kin));
  }
  let {upstream} = reached;
  // A single title asked for by a version's Id, which their server does not know (asTitle): asked again as the title it belongs to.
  const single = live && request.method === 'GET' && upstream.status === 404 ? ONE_ITEM.exec(lower) : null, lookedUp = single && live ? await asTitle(env, live, path.split('/').pop()!) : null;
  if (live && single && lookedUp?.title) {
    const again = await send(live, swap(forward.slice(0, forward.length - single[2].length) + lookedUp.title + search, [[token, live.up], [live.jf, live.upId]])).catch(() => null);
    if (again?.ok) {await upstream.body?.cancel(); upstream = again;} else await again?.body?.cancel();
  }
  if (upstream.status === 101) return upstream;
  await touch(upstream.status);
  // A stop their server took, of a title the hub counts as finished that keeps its place (learned:D-MK-2): the place written back to
  // their server after it, once the stop is noted (spotNow). By their own server as the app's request reached it.
  if (live && noting && report === 'stop' && upstream.ok) {const seat = live, at = Math.floor(whenOf(request, env) / 1000); ctx.waitUntil(logged('spot', noting.then(got => got?.spot ? spotNow(env, hub, seat, got, at) : undefined)));}
  // Asked for a title's versions and given an error (5xx): the person got none, an ask of the open that found nothing (servers.ts,
  // openFailed). Nothing else counts it: the Stream server's count is of answers that came.
  if (asked && live?.kind === VIA && !gateSays && request.method !== 'HEAD' && asked[2]?.toLowerCase() === '/playbackinfo' && upstream.status >= 500) {
    const seat = live; ctx.waitUntil(logged('open failed', openFailed(env, hub, seat.person, canonical(asked[1]), seat.app, whenOf(request, env), Date.now() - started)));
  }
  // A heart made or taken away in an app, once their own server took it (2xx): passed on to their Trakt watchlist if they
  // turned that on (see hearted). Only ever from here, after the answer, for a request an app sent.
  // Every such tap, for everyone, is also noted for Activity (see tapped).
  const favourite = live && upstream.ok && (request.method === 'POST' || request.method === 'DELETE') ? FAVOURITE.exec(path) : null;
  const heart = live && live.kind === VIA && live.trakt ? favourite : null;
  if (live && heart) ctx.waitUntil(logged('hearted', hearted(env, hub, live, heart[1], request.method === 'DELETE')));
  if (live && favourite) ctx.waitUntil(logged('tapped', tapped(env, hub, live, favourite[1], request.method === 'DELETE', whenOf(request, env), whereOf(request, env))));
  // A tick taken away in an app (marked unwatched), once their own server took it: the hub's own record follows, and with their
  // Trakt sync on the title's plays leave their Trakt history (see unmarked). Only ever from here, for a request an app sent.
  // The same from an app's UserData (Played false), and ticks (Played true, or PlayedItems) and "Up to Here Watched": each once
  // their own server took it (see marked; a tick refused sends nothing). A position of 0 there is something cleared from
  // Continue Watching (see cleared).
  const stated = live && upstream.ok && request.method === 'POST' ? USERDATA.exec(path) : null, says_ = stated ? userData(body) : null;
  const unticked = live && upstream.ok && request.method === 'DELETE' ? PLAYED.exec(path) : says_ === 'unplayed' ? stated : null;
  if (live && unticked) ctx.waitUntil(logged('unmarked', unmarked(env, hub, live, unticked[1], whenOf(request, env), whereOf(request, env))));
  const ticked = live && upstream.ok && request.method === 'POST' ? PLAYED.exec(path) ?? (says_ === 'played' ? stated : null) : null, upTo = live && upstream.ok && request.method === 'POST' ? UP_TO.exec(path) : null;
  if (live && (ticked || upTo)) ctx.waitUntil(logged('marked', marked(env, hub, live, (ticked ?? upTo)![1], whereOf(request, env), url.origin, whenOf(request, env), !ticked)));
  if (live && stated && says_ === 'clear') ctx.waitUntil(logged('cleared', cleared(env, hub, live, stated[1], whenOf(request, env), whereOf(request, env))));
  // A show dropped or un-dropped in an app (see dropped).
  const rated = live && upstream.ok ? RATING.exec(path) : null, likes = [...url.searchParams].find(([name]) => name.toLowerCase() === 'likes')?.[1]?.toLowerCase();
  const drop = !rated ? null : request.method === 'DELETE' ? 'off' : request.method === 'POST' && likes === 'false' ? 'on' : request.method === 'POST' && likes === 'true' ? 'off' : null;
  if (live && rated && drop) ctx.waitUntil(logged('dropped', dropped(env, hub, live, rated[1], drop === 'off', whenOf(request, env), whereOf(request, env))));
  // A title's file handed over: noted, for the download lines on Activity (see fetched). Not from a tool by hand (BY_HAND), nor its
  // opens: it counts toward their limit as any request does, and is no app of theirs.
  const file = live && request.method === 'GET' && upstream.status < 400;
  if (live && file) noteFetch(live, version ?? versionNamed(env, live, path.split('/')[2], MEDIASOURCEID(url), 'first'));
  const segments = live && !byHand && request.method === 'GET' ? SEGMENTS.exec(lower) : null;
  if (live && segments) ctx.waitUntil(logged('opened', opened(env, hub, live, segments[1], whenOf(request, env))));
  const out = new Headers(CORS), type = upstream.headers.get('content-type') ?? '';
  if (type) out.set('content-type', type);
  for (const name of ['cache-control', 'etag', 'last-modified', 'content-range', 'accept-ranges']) {const value = upstream.headers.get(name); if (value) out.set(name, value);}
  const location = upstream.headers.get('location'), from = live?.base ?? env.UP_ORIGIN + MOUNT;
  if (location) out.set('location', location.startsWith(from) ? base + location.slice(from.length) : location);
  out.set('x-hub-upstream-ms', String(Date.now() - started));
  if (lookedUp) out.set('x-hub-item', lookedUp.kind);
  if (live?.from) out.set('x-hub-from', 'ready');
  if (picture && upstream.status === 302 && location && !location.startsWith(env.UP_ORIGIN)) {
    if (pictures.size > 5000) pictures.clear();
    pictures.set(picture, {location, until: Date.now() + 3_600_000}); out.set('cache-control', PICTURE_KEEP);
    return new Response(null, {status: 302, headers: out});
  }
  // A subtitle file from AIOMetadata: SubSource's add-on's own cue taken out (cue.ts, uncued), and, in a file converted to SRT, WebVTT or
  // JSON, the vector drawings the app would print as coordinates (undrawn; an ASS file stays as it is; learned:L-PL-08); else as it came.
  // One that holds no line of a subtitle (OpenSubtitles' add-on's error, sent as a file) is answered 404, as a Jellyfin server answers
  // a subtitle it can't get, and counted (cue.ts, refused; unfetched; learned:D-SS-2).
  if (live?.kind === VIA && request.method === 'GET' && upstream.status === 200 && SUBTITLE_FILE.test(lower)) {
    const file = await upstream.arrayBuffer();
    if (refused(file)) {
      const seat = live; ctx.waitUntil(logged('unfetched', unfetched(env, seat.hub, seat.person, lower, whenOf(request, env))));
      const failed = new Headers(CORS); failed.set('content-type', 'text/plain; charset=utf-8'); failed.set('cache-control', 'no-store');
      failed.set('x-hub-total-ms', String(Date.now() - started));
      return new Response('The subtitle source couldn’t give this subtitle.', {status: 404, headers: failed});
    }
    const uncue = uncued(file), cleaned = undrawn(uncue ?? file) ?? uncue;
    if (cleaned) for (const name of ['etag', 'last-modified', 'content-range', 'accept-ranges']) out.delete(name);
    out.set('x-hub-total-ms', String(Date.now() - started));
    return new Response(cleaned ?? file, {status: 200, headers: out});
  }
  if (!/json|text/.test(type)) return new Response(upstream.body, {status: upstream.status, headers: out});

  let text = await upstream.text();
  if (showAsk && showEpisodes && live?.kind === VIA && upstream.status === 200 && type.includes('json')) {
    const right = await setRight(text, await showEpisodes, showAsk, at => send(live, at).then(got => got.ok ? got.text() : (got.body?.cancel(), null)));
    if (right !== null) {text = right; out.delete('etag'); out.delete('last-modified'); out.set('x-hub-nextup', 'set right'); ctx.waitUntil(logged('nextup', countSetRight(env, hub, Date.now() + later)));}
  }
  // Their server's own answer, as it came: what the version record is made from, with the app's (offered, below).
  const theirs = text;
  if (ticket && live) {
    // Not a list, said as if all were well (an error in a 200); for a page past Home, one that says nothing (kept.ts, saysNothing).
    if (upstream.status === 200 && (ticket.kind ? saysNothing(ticket, text) : was?.stands && !listed(text))) {
      if (ticket.kind) was = await hearing;
      const body = was?.stands ? await standIn(env, ticket, was, ticket.kind === 'title' && listed(text) === 'empty' ? 404 : 0).catch(() => null) : null;
      if (body !== null) return stoodIn(body);
    }
    out.set('x-hub-kept', 'fresh');
    if (upstream.status === 200 && !failing(upstream) && !joined && !live.from) ctx.waitUntil(logged('keep', keeps(live, text, askedAt)));
    if (upstream.status === 200 && type.includes('json')) {noteRow(text); text = await shown(ticket, was, text, recheckEmpty, Date.now() + later);}
  }
  if (listing && live && upstream.status === 200 && type.includes('json')) {const notes = await look(env, listing, Date.now() + later).catch(() => null); text = await shown(listing, notes === 'old' ? null : notes, text, recheckEmpty, Date.now() + later);}
  // Suggestions as someone types (/Search/Hints), which some apps search by alone: AIOMetadata has none unless its server has LumiereDB
  // (4.2.3, jellyfin suggestHints), so an empty answer is filled from its own search, under their content limit like any other.
  // A server whose suggestions were empty where its search found titles is not asked for them again for HINTLESS (above).
  if (live?.kind === VIA && !gateSays && request.method === 'GET' && lower === '/search/hints' && upstream.ok) {
    const asked = hintsAsked(url, live.upId);
    if (asked && bare(text)) {
      const got = await send(live, asked).catch(() => null), found = got?.ok ? await got.text().catch(() => '') : '', filled = hinted(found);
      if (filled && !noHints && !bare(filled)) {if (hintless.size > 500) hintless.clear(); hintless.set(new URL(live.base).origin, Date.now() + HINTLESS);}
      text = filled ?? text;
    }
  }
  // Titles reached another way than a row (shown.ts, wayOf: a search, More like this, a person's page...), as their server answered,
  // behind the answer; Continue Watching and Next Up are noted with the rows, above, where they are kept.
  const way = !ticket && seat?.kind === VIA && live?.kind === VIA && request.method === 'GET' && upstream.status === 200 && type.includes('json') ? wayOf(lower, url.searchParams) : '';
  if (way) ctx.waitUntil(logged('shown', noteShown(env, seat!, '', startAt, text, whenOf(request, env), way)));
  if (live) {
    // (Through AIOMetadata, every address and id of the server's made the hub's and the person's in one pass over the text, not one a
    // pair: util.ts, swapAll. The addresses swapped below are found here already.)
    if (live.kind === VIA) text = swapAll(text, [[live.base, base], ...outwardPairs(live.upId, live.jf, await serverIdFor(env, hub), lower.startsWith('/system/info')), [live.upId, live.jf], [live.up, token], [env.UP_ORIGIN + MOUNT, base]]);
    else text = swap(text, [[live.upId, live.jf], [live.up, token]]);
    // Only ever show a person themselves, never the rest of the household.
    if (lower === '/users' || lower === '/aiostreams/users') {try {const users = JSON.parse(text) as {Id: string}[]; text = JSON.stringify(users.filter(user => user.Id === live!.jf));} catch {/* leave as is */}}
    if (gateSays && type.includes('json')) {
      // (A title opened by its id, held for watching together: the title in the list is its details, given the gate's version.)
      try {const got = JSON.parse(text) as {Items?: unknown}; text = JSON.stringify(elsewhere && byId && Array.isArray(got?.Items) ? {...gated(got, url.origin, gateSays) as object, Items: got.Items.map(item => gated(item, url.origin, gateSays, true))} : gated(got, url.origin, gateSays, VERSIONS.test(path)));} catch {/* leave as is */}
      // (Never kept by the app as their server's: what the gate says changes with who holds the session, and lifts.)
      out.set('cache-control', 'no-store'); out.delete('etag'); out.delete('last-modified');
    }
  }
  text = swap(text, [[from, base], [env.UP_ORIGIN + MOUNT, base]]);
  // Server info also names the AIOStreams host in a couple of extra fields. Drop any that still do.
  // And it must not say sign-in is by a setup's id: here people sign in with their own name.
  if (lower.startsWith('/system/info') && text.includes('configSignIn')) {try {const info = JSON.parse(text) as {aiostreams?: {features?: Record<string, unknown>}}; if (info.aiostreams?.features) delete info.aiostreams.features.configSignIn; text = JSON.stringify(info);} catch {/* leave as is */}}
  // The app names the server after what it says it is: here that is the hub, whichever setup answered; and with no sign-in, by the hub's
  // one server id, as signed in (outward, above).
  const hubId = open && lower === '/system/info/public' ? await serverIdFor(env, hub) : '';
  if (lower.startsWith('/system/info') && type.includes('json')) {try {const info = JSON.parse(text) as {ServerName?: string; Id?: string}; if ('ServerName' in info) {info.ServerName = found.name; if (hubId && 'Id' in info) info.Id = hubId; text = JSON.stringify(info);}} catch {/* leave as is */}}
  const hosts = [env.UP_ORIGIN, ...(live?.kind === VIA ? [new URL(live.base).origin] : [])];
  if (lower.startsWith('/system/info') && hosts.some(host => text.includes(host))) {
    const strip = (value: unknown): unknown => typeof value === 'string' ? (hosts.some(host => value.includes(host)) ? undefined : value) : Array.isArray(value) ? value.map(strip) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([name, item]) => [name, strip(item)])) : value;
    try {text = JSON.stringify(strip(JSON.parse(text)));} catch {/* leave as is */}
  }
  // Where the app sends someone to set up their account (Settings → Account, Configuration; and its Quick Connect screen, which says a
  // code can be approved there): the hub's own site, which opens on their own page where they are signed in, and asks them to sign in
  // where they are not. Their server's own page was dropped above, as it names their server; the app's guess without one (its server's
  // address and /stremio/configure) is no page here. Only into an `aiostreams` object their server sent (sleeve.ts, dressed: never made up).
  if (INFO.test(lower) && type.includes('json') && text.includes('"aiostreams"')) {try {const info = JSON.parse(text) as {aiostreams?: unknown}; if (info.aiostreams && typeof info.aiostreams === 'object' && !Array.isArray(info.aiostreams)) {(info.aiostreams as {configureUrl?: string}).configureUrl = `${url.origin}/`; text = JSON.stringify(info);}} catch {/* leave as is */}}
  // The versions AIOStreams gave through their own setup, counted for the Servers card (servers.ts, countStreams), as they came: a
  // placeholder alone is told for a stream source's by what passed through on its way (streams.ts, noticesNamed). With them, what the
  // person got of the open (servers.ts, OPENS), by their app, from when the app asked.
  if (asked && live?.kind === VIA && !gateSays && request.method !== 'HEAD' && asked[2]?.toLowerCase() === '/playbackinfo' && upstream.status === 200 && type.includes('json')) {
    const seat = live; ctx.waitUntil(logged('streamed', countStreams(env, hub, seat.person, canonical(asked[1]), text, whenOf(request, env), notices => noticesNamed(env, hub, seat.person, notices), seat.app, Date.now() - started)));
  }
  if (asked && live && !gateSays && upstream.status === 200 && type.includes('json') && text.includes('"MediaSources"')) text = await rightFirst(env, live, asked[1], text, named, pair, facts, kin, asked[2]?.toLowerCase() === '/playbackinfo' ? got => ctx.waitUntil(logged('noteSubtitles', noteSubtitles(env, live!.hub, live!.person, got))) : undefined);
  // The audio each version starts with, by the person's Audio (startingAudio, above), then the subtitle, which goes by that audio, and the
  // user an app reads, by their Subtitles (subtitled, above).
  // (`language`: the title's original language, for the audio each version starts on and for the subtitle of a version whose audio
  // names no language: looked up only when either needs it.)
  let language = '';
  if (asked && live && !gateSays && upstream.status === 200 && type.includes('json') && text.includes('"MediaSources"')) {
    text = namedTracks(text);
    const choosing = live.sound !== 'file' && choosable(text);
    if (choosing || (live.mode === 'smart' && unnamedAudio(text))) language = await originalFor(text, facts, kin);
    if (choosing) text = startingAudio(text, live, language);
    text = startingSubtitles(text, live, language);
  }
  if (live && request.method === 'GET' && upstream.status === 200 && type.includes('json')) {
    if (CONFIG.test(lower)) {
      const target = CONFIG.exec(lower)?.[1]?.toLowerCase(), other = target && target !== 'me' && target !== live.jf.toLowerCase()
        ? await env.DB.prepare('SELECT id FROM people WHERE hub = ? AND jf = ? AND left_at = 0').bind(hub, target).first<{id: string}>() : null;
      text = configurationShown(text, other ? await playbackChoice(env, hub, other.id) : live);
    } else if (USER.test(lower)) text = subtitled(text, live, await everyoneOf(hub));
  }
  // What is known of each version (the version record, offered): from their server's answer, and the app's for the subtitle each starts
  // with; with each version's stream address, kept from their server's answer to a play (see keepStreams).
  if (asked && live && !gateSays && upstream.status === 200 && type.includes('json') && theirs.includes('"MediaSources"')) {const shown = text; ctx.waitUntil(logged('offered', offered(env, live, asked[1], theirs, shown, !!asked[2] && live.kind === VIA, language)));}
  // Strand reads a file's own subtitle tracks from the file ("In this file"): the server's list of them is left out for it, after the
  // choice above was made and kept (ownSubtitlesOut; learned:L-PL-08).
  if (asked && live && !gateSays && upstream.status === 200 && type.includes('json') && STRAND.test(live.app) && text.includes('"MediaStreams"')) text = ownSubtitlesOut(text);
  // A film's intro and credits times, when the server had none (see withSkips).
  if (segments && live && upstream.ok && type.includes('json')) {const filled = await withSkips(env, ctx, path.split('/')[2], url, text); if (filled !== text) {text = filled; out.delete('etag'); out.delete('last-modified');}}
  // Where a list ends (kept.ts, ended); and unwatched across every library as asked (unwatchedOnly).
  if (paged && live && upstream.status === 200 && type.includes('json')) text = ended(paged, text);
  if (live?.kind === VIA && request.method === 'GET' && upstream.status === 200 && type.includes('json') && unwatchedAcross(url, lower)) text = unwatchedOnly(text);
  if (open && upstream.status === 200) ctx.waitUntil(logged('public', keepPublic(env, hub, lower, text, type)));
  // Server info leaves with the sleeve (sleeve.ts), last of all: after the strings naming their server are dropped (above), so that
  // step never sees it, and after the copy is kept, so a kept copy never holds an old one. Its own etag no longer fits it.
  const dress = upstream.status === 200 && INFO.test(lower) && type.includes('json') ? dressed(found.sheet, text) : null;
  if (dress !== null && found.sheet) {text = dress; out.delete('etag'); out.delete('last-modified'); out.set('x-hub-sleeve', found.sheet.tag);}
  out.set('x-hub-total-ms', String(Date.now() - started));
  return new Response(text, {status: upstream.status, headers: out});
}
