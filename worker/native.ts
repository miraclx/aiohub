// The hub's own setup on the streaming server (AIOStreams): created once per hub, then kept in step with what the site holds.
// The hub only ever talks to a setup it created itself, whose id and password it keeps in the vault. Nothing here names an id in an
// error or a log line. Each request shape was proven by script against a live server first.
import {CERTS, KIDS_IDS, LANGUAGES, NOTHING_PLAYS, NOTHING_PLAYS_OTHERS, POPULAR, REVIEW_KIND, TRAKT_IDS, current, defaultRows, defaultAddons, keyedFor, playsAnywhere, reaches, hubHome, folderFits, isPlace, isShared, isSharedList, labelText, offOf, onceOn, partId, rowsOf, serviceOf, settingsOf, sharesFor, suggestionOf, tilesOf, watchedTitles, withKids, placedTitle} from '../src/data';
import {start as startLevel, startAll} from './level';
import type {Addon, HomeChange, Kept, Kind, Limit, Part, Row, Settings, Shared} from '../src/data';
import {homeAbove} from './homes';
import type {Level} from './homes';
import type {Env} from './util';
import {MOUNT, gate, getSecret, hosted, inTurn, newToken, now, plain, putSecret, seal, sha, stayed, unseal} from './util';
import {keyOf, type HubKey} from './mdblist';
import {CUSTOM, ROWS, SEE_NOW, addressOf, waitingNoted, catalogFor, catalogOf, customId, fills, forYouRow, hubMade, seeNowIn, servedOf, serviceRow, sharedServed, yearRow} from './rows';
import {SERVICES_ROUND, madeIn, serviceCatalog, serviceFor} from './services';
import {TRENDING_RATED as TRENDING_SEARCH, everyoneOf, everyoneServed, folderOf, placeOf, placeServed} from './everyone';
import {READY, STREAMS, SUBSOURCE_AT, manifestsStale, streamsOf, variantOf, type Streamed} from './streams';
import {chartCountries, goingHere, placePick} from './foryou';
import {codeIn, countriesOf, countryIn, countryOf} from './limit';
import {SETTLE, saved} from './kept';
import {exported, keeping, keptFile, sent as sendHistory, sentState, switchedAll, switchedTo} from './history';
import type {Going, Pick} from './foryou';
import {MOMENTS, momentsOf} from './moments';
import {LINK} from './trakt';
import {sharesFrom, sharesQuery} from './shared';
import {LIKED_ROW, SHELF, SHELF_ROW, mdbOf, shelfFrom, shelfOn} from './shelf';
import {healthQuery, healthsOf, nextOf} from './tiers';
import {FAILOVER} from './failover';
import type {Healths} from './tiers';
import type {Shelf} from './shelf';
import shipped from './collections.json';
import {NODES} from '../src/graph';

/* A hub has no set number of people: everyone signs in to their own AIOMetadata setup. What bounds it is how much they watch in a
   day (the daily request budget, with its warning; about 3,000 to 10,000 requests a day for someone watching a lot). AIOStreams
   itself carries 20 extra users a setup by default, and someone just added sits there until their own setup is made: PERSONAS of
   them at a time, the rest on the next turn. */
export const HUB_OWNER = '#hub', PERSONAS = 20;
const SERVICE: Record<string, string> = {'TorBox': 'torbox', 'Real-Debrid': 'realdebrid', 'AllDebrid': 'alldebrid', 'Premiumize': 'premiumize', 'Debrid-Link': 'debridlink', 'EasyDebrid': 'easydebrid'};
const SOURCE: Record<string, {type: string; name: string; options: Record<string, unknown>}> = {
  library: {type: 'stremthruStore', name: 'StremThru Store', options: {usenet: false}},
  torrentio: {type: 'torrentio', name: 'Torrentio', options: {providers: [], useMultipleInstances: false}},
  comet: {type: 'comet', name: 'Comet', options: {includeP2P: false, removeTrash: true}},
  meteor: {type: 'meteor', name: 'Meteor', options: {includeP2P: false, removeTrash: false, useMultipleInstances: false}},
  torz: {type: 'stremthruTorz', name: 'StremThru Torz', options: {includeP2P: false, useMultipleInstances: false}},
};
/* The hub's own sources by the name AIOStreams gives the copy of each the hub sets up (SOURCE, above), said as Sources names them
   (src/data.ts, defaultAddons), for Activity's word for where a play was found (front.ts, sourceWord): "StremThru Store" is the debrid
   account's own files, which Sources calls Your library and Activity calls Library, as someone else may read the line whose library it
   isn't. A source added by its link keeps its own name. */
export const SOURCE_SAID: Record<string, string> = Object.fromEntries(Object.entries(SOURCE).map(([id, one]) => [one.name, id === 'library' ? 'Library' : defaultAddons().find(addon => addon.id === id)?.name ?? one.name]));
/* The names a source on Sources goes by in what the hub keeps (found.ts, the counts beside each): a built-in, AIOStreams' name for the
   hub's copy of it (the version record's `a`) and the word Activity says for it (a sitting's `source`; one from before SOURCE_SAID kept
   AIOStreams' own); a source added by its link, its own name, which the hub gives its copy (extras, below). */
export const sourceNames = (addon: {id: string; name: string; custom?: boolean}): string[] => addon.custom ? [addon.name] : SOURCE[addon.id] ? [SOURCE[addon.id].name, SOURCE_SAID[SOURCE[addon.id].name]] : [];
/* The stream sources on for a level whose sources are `ids`, as its setup has them (patch, differences): Your library always, each
   built-in the server offers (not in `missing`), and each source added by a link. For what each did on a lookup (streams.ts,
   SOURCE_COUNTS; learned:D-AD-5). The built-ins only with a debrid key for the level (`keyed`): without one they are off in its setup
   (learned:D-AD-6). */
export const sourcesOn = (ids: string[], addons: {id: string; custom?: unknown; url?: unknown}[], missing: string[] = [], keyed = true): string[] =>
  [...new Set(['library', ...ids])].filter(id => SOURCE[id] ? keyed && !missing.includes(id) : addons.some(addon => addon.id === id && !!addon.custom && !!addon.url));
// The Home entry a hub once kept in its AIOStreams setup, and the start of the ids of the rows shown from it (see patch).
const HOME = 'h01', ADDON = `${HOME}e3b0`;
// `sent`: on the server in use, while others are listed, a hash of its setup as last read (hand edits in its Advanced page and all), so a
// change to it marks the others behind (READY, below).
interface Home {uuid: string; password: string; at?: string; enc?: string; sent?: string}
// `streamsAlso`: the other Streams servers listed, in order, each with the sources it does not offer (api.ts, setStreams). `homesAlso`: the
// other Home (AIOMetadata) servers listed, in order (api.ts, setHomes).
interface HubData {hostUrl?: string; metaUrl?: string; missing?: string[]; streamsAlso?: Also[]; homesAlso?: {url: string}[]; services: string[]; addons: Addon[]; defaults: Settings; rows: Row[]; home?: HomeChange[]}
interface Also {url: string; missing?: string[]}
interface Persona {id: string; name: string; [key: string]: unknown}
interface Preset {type: string; instanceId: string; enabled: boolean; options: Record<string, unknown>}
interface Stored {services?: unknown; presets?: Preset[]; formatter?: unknown; jellyfin?: {primary?: unknown; personas?: Persona[]; segments?: boolean}; [key: string]: unknown}
// `changed`: at least one setup was written (made or saved again) on AIOStreams or AIOMetadata. For the hub itself (notice.ts);
// never part of what a page is answered. `others`: what anyone but the hub's manager is told instead of `message`, where that asks
// for something only the manager can do (they alone open Hub, Sources): api.ts, sync. `nothing-plays`: no source can play for anyone
// (learned:D-AD-6), said once the setups that are there are in step, or at once when there are none to keep in step.
export interface Synced {state: 'ok' | 'partial' | 'nothing-plays' | 'stuck' | 'error'; message?: string; others?: string; more?: boolean; changed?: boolean}
const NOTHING: Synced = {state: 'nothing-plays', message: NOTHING_PLAYS, others: NOTHING_PLAYS_OTHERS};

const basic = (home: Home) => ({authorization: `Basic ${btoa(`${home.uuid}:${home.password}`)}`, accept: 'application/json', 'user-agent': 'AIOHub/1.0'});
const short = () => [...crypto.getRandomValues(new Uint8Array(2))].map(n => n.toString(16).padStart(2, '0')).join('').slice(0, 3);
const STUCK: Synced = {state: 'stuck', message: 'Setting up the players did not finish last time, and it is not safe to simply try again. It needs a look.'};
/* Another request holds the claim to create this setup. Claimed in the last two minutes: that request is most likely still at it
   (the site syncs on opening and after each save, and two tabs or two people can overlap), so this pass says nothing and the site
   asks again. Older: it never finished, which is what STUCK is for. */
const BUSY = 120;
const claimedLately = async (env: Env, hub: string, kind: string, target: string) => !!await env.DB.prepare("SELECT 1 FROM ops WHERE hub = ? AND kind = ? AND target = ? AND state = 'requested' AND created > ?").bind(hub, kind, target, now() - BUSY).first();

/* Playback choices, as AIOStreams settings. The three "how long to look" conditions were checked on staging. */
const RESOLUTIONS = ['2160p', '1440p', '1080p', '720p', '576p', '480p', '360p', '240p', '144p', 'Unknown'];
// Each choice also keeps files inside a bitrate band (bits per second; movies, then episodes) and lists the largest file inside it
// first. A trial of 19 titles (2026-11-17) showed why: "largest first" alone put 20-48 Mbps remuxes on top, "smallest first" put
// 0.2-0.6 GB copies squeezed to under 1 Mbps on top. The 1 Mbps floor keeps those out. A file whose bitrate is not known passes.
// The data saver is a size target, not a resolution: any resolution may play if the file is small (a 4K film at 800 MB wins over
// a 1080p one). It caps bitrate per resolution and file size, and prefers HEVC and AV1, which keep a good picture at that size.
// Many files list no bitrate (working it out needs a TMDB key in AIOStreams), so each choice also caps the file size (bytes;
// movies, then episodes); the person's own size limit still applies when it is lower. Checked against AIOStreams on 2026-11-18.
type Band = [number, number];
const band = (movies: Band, series: Band) => ({movies, series});
/* 4K in Balanced (owner, 30 Dec; learned:D-QL-1): it was left out from the first draft with no reason given. Now it is let in at
   Balanced's own ceiling (films 1 to 12 Mbps, episodes 0.8 to 10, the same floors as its 1080p and the ceiling of its whole band)
   under the same size caps, and listed after 1080p and 1440p, so a 1080p that fits always comes first. A file whose name says Dolby
   Vision and no HDR (AIOStreams' own tag 'DV Only', v2.38.1 to v2.39.4, filterer.ts) has no picture to fall back on and shows purple
   and green where Dolby Vision can't play: Data saver and Balanced leave it out, Best keeps it. `counted`: the resolutions the
   Balanced search counts toward its early answer (SEARCH), the ones the choice lists before any other: so Balanced still waits for
   its 1080p, as it did while 4K was left out, and never stops on five 4K files it lists after them. */
const TOP = ['2160p', '1440p', '1080p'];
const QUALITY: Record<Settings['quality'], {excluded: string[]; first: string[]; bitrate: Record<string, {movies: Band; series: Band}>; encodes?: string[]; most?: [number, number]; pictures?: string[]; counted?: string[]}> = {
  saver: {excluded: [], first: ['2160p', '1440p', '1080p', '720p', '576p', '480p'], encodes: ['HEVC', 'AV1'], most: [3e9, 1.5e9], pictures: ['DV Only'],
    bitrate: {global: band([0.5e6, 4e6], [0.5e6, 4e6]), '2160p': band([0.8e6, 4e6], [0.8e6, 4e6]), '1440p': band([0.8e6, 3.5e6], [0.8e6, 3.5e6]), '1080p': band([0.8e6, 2.5e6], [0.6e6, 2.5e6]), '720p': band([0.5e6, 2e6], [0.5e6, 2e6])}},
  balanced: {excluded: [], first: ['1080p', '1440p', '2160p', '720p'], most: [15e9, 6e9], pictures: ['DV Only'], counted: ['1440p', '1080p'],
    bitrate: {global: band([0.6e6, 12e6], [0.5e6, 10e6]), '2160p': band([1e6, 12e6], [0.8e6, 10e6]), '1440p': band([1e6, 14e6], [1e6, 12e6]), '1080p': band([1e6, 10e6], [0.8e6, 8e6]), '720p': band([0.6e6, 6e6], [0.5e6, 5e6])}},
  best: {excluded: [], first: ['2160p', '1440p', '1080p', '720p'],
    bitrate: {global: band([0.6e6, 40e6], [0.5e6, 30e6]), '2160p': band([1e6, 40e6], [1e6, 30e6]), '1440p': band([1e6, 25e6], [1e6, 20e6]), '1080p': band([1e6, 20e6], [0.8e6, 15e6]), '720p': band([0.6e6, 8e6], [0.5e6, 6e6])}},
};
const SEARCH: Record<Settings['search'], {enabled: boolean; condition: (counted: string[]) => string}> = {
  // Each waits for the library (what is already in the debrid account is listed first), but never past a cap: a library that is
  // slow, or times out, is not waited for beyond it, as an app gets no versions at all past 15 s (AIOMetadata's limit). Measured
  // on the public server 29 Nov (24 fresh titles): Balanced stops at a median 7.7 s and at 10.1 s at worst, where waiting on the
  // library alone ran to 31 s; Fast at 8 s at worst, and with something instant on 8 more titles than the 3 s rule it replaces.
  // The brackets are explicit, so nothing rests on how AIOStreams orders `and` and `or`. AIOStreams counts what is left after its
  // filters (v2.38.1, fetcher.ts), so Balanced's five are of the resolutions the quality lists first (QUALITY, counted).
  fast: {enabled: true, condition: () => `("${SOURCE.library.name}" in queriedAddons and (count(cached(totalStreams)) >= 3 or (count(cached(totalStreams)) >= 1 and totalTimeTaken > 3000))) or totalTimeTaken > 8000`},
  balanced: {enabled: true, condition: counted => `("${SOURCE.library.name}" in queriedAddons and (count(cached(resolution(totalStreams,${counted.map(item => `'${item}'`).join(',')}))) >= 5 or (count(cached(totalStreams)) >= 1 and totalTimeTaken > 6000))) or totalTimeTaken > 10000`},
  thorough: {enabled: false, condition: () => 'false'},
};
// AIOStreams refuses a whole save over one language name it does not know, so only names it listed on staging are ever sent.
const STREAM_LANGUAGES = new Set('English Japanese Chinese Russian Arabic Portuguese Spanish French German Italian Korean Hindi Bengali Punjabi Marathi Gujarati Tamil Telugu Kannada Malayalam Thai Vietnamese Indonesian Turkish Hebrew Persian Ukrainian Greek Lithuanian Latvian Estonian Polish Czech Slovak Hungarian Romanian Bulgarian Serbian Croatian Slovenian Dutch Danish Finnish Swedish'.split(' '));
/* A dub after every other file at its resolution, for a person whose Audio is Original language (learned:D-AU-4). AIOStreams tags a
   file "Original" only when its name says the title's original language and that language is one of its own 53 (v2.39.4,
   filterer.ts and utils/language-list.ts): a Yoruba film's original says nothing it knows, so it ranks as Unknown, last in the
   language order, beside a French dub nobody listed, and the larger file won. A language in the order can only lift a file (sorter.ts:
   a file ranks by the best of its languages), so "Dubbed" listed last would lift a dub above a file that says nothing. Instead every
   setup holds this one ranked expression, which scores a file whose name says it is dubbed, and not Original, Dual Audio or Multi
   (those hold the original's track too), as low as AIOStreams allows; the order of an Original language person ranks that score
   just before the languages (playback), so the rest keep their order and a dub still plays when it is all there is. It ranks only
   where the score is in the order: for My language and The file's default it does nothing. Marked as the hub's by its first
   comment (a "#" comment names nothing in AIOStreams), so the hub can replace its own and never touches one a person added. */
const HUB_EXPRESSION = '/*# hub-';
const DUBBED = {expression: `${HUB_EXPRESSION}dubbed */ negate(language(streams, 'Original', 'Dual Audio', 'Multi'), language(streams, 'Dubbed'))`, score: -1_000_000, enabled: true};
// With the hub's TMDB key, AIOStreams works out every file's bitrate from its size and the title's running time; without it,
// only files that state their own length have one, and the size caps do the work.
export function playback(stored: Stored, settings: Settings, runtime = false) {
  const quality = QUALITY[settings.quality] ?? QUALITY.balanced, bytes = Math.round(settings.maxSizeGb * 1e9);
  stored.excludedResolutions = quality.excluded;
  stored.preferredResolutions = [...quality.first, ...RESOLUTIONS.filter(item => !quality.first.includes(item) && !quality.excluded.includes(item))];
  stored.excludedQualities = ['CAM', 'SCR', 'TS', 'TC'];
  stored.excludedVisualTags = quality.pictures ?? [];
  const movies = Math.min(bytes, quality.most?.[0] ?? bytes), series = Math.min(bytes, quality.most?.[1] ?? bytes);
  stored.size = {...(stored.size as object ?? {}), global: {movies: [0, movies], series: [0, series], anime: [0, series]}};
  // The languages a file's name says, ranked after resolution (AIOStreams v2.38.1, sorter.ts: a file ranks by the first of its languages
  // in this list; filterer.ts adds "Original" to a file whose name says the title's original language, from TMDB). For a person whose
  // Audio is Original language (the default), the original first, then a release that says two or more languages, then theirs: a dub
  // in their language says "English" where a Japanese release says nothing, so with theirs first a one-track English dub topped every
  // anime list (29 Dec; learned:D-AU-3). An English film's English file says both, so nothing moves there. Their language first for
  // My language and The file's default, as before.
  const languages = settings.languages.filter(item => STREAM_LANGUAGES.has(item)), original = (settings.audioMode ?? 'original') === 'original';
  stored.preferredLanguages = original ? ['Original', 'Dual Audio', 'Multi', ...languages] : [...languages, 'Dual Audio', 'Multi'];
  // The hub's ranked expressions (DUBBED) replace any it wrote before; a person's own, added in AIOStreams itself, stay as they are.
  stored.rankedStreamExpressions = [...((stored.rankedStreamExpressions as {expression?: unknown}[] | undefined) ?? []).filter(item => !(typeof item?.expression === 'string' && item.expression.startsWith(HUB_EXPRESSION))), DUBBED];
  const {global, ...resolution} = quality.bitrate;
  stored.bitrate = {useMetadataRuntime: runtime, global, resolution};
  stored.preferredEncodes = quality.encodes ?? [];
  const order = [...(settings.cachedFirst ? ['library', 'cached', 'resolution', 'language', 'quality'] : ['library', 'resolution', 'language', 'quality', 'cached']), ...(quality.encodes ? ['encode'] : []), 'size'];
  if (original) order.splice(order.indexOf('language'), 0, 'streamExpressionScore');
  stored.sortCriteria = {...(stored.sortCriteria as object ?? {}), global: order.map(key => ({key, direction: 'desc'}))};
  const search = SEARCH[settings.search] ?? SEARCH.balanced;
  stored.dynamicAddonFetching = {enabled: search.enabled, condition: search.condition(quality.counted ?? TOP)};
  // A tidy list: what is already owned is marked, the same file from two sources shows once, and each quality shows its best few.
  // Set once; if these are changed in AIOStreams itself (Advanced), the change is kept.
  stored.checkOwned ??= true;
  stored.deduplicator ??= {enabled: true, excludeAddons: [], multiGroupBehaviour: 'aggressive', keys: ['filename', 'infoHash'], cached: 'single_result', uncached: 'per_service', p2p: 'single_result'};
  stored.resultLimits ??= {resolution: 5};
}

/* Subtitles come from OpenSubtitles, asked for in the chosen languages. Sources added by their link ride as presets of their own.
   Its official add-on is not used, though it has titles the "plus" one lacks (every episode of one new show, 3 Dec): it gives every
   language, oldest uploads first, and the apps are shown 40 subtitle tracks a version at most, so on a well-known film it pushed
   out the plus one's tracks matched to the file. One the hub put in is switched off. */
const SUBTITLES = 'opensubtitles-v3-plus', OFFICIAL = 'opensubtitles';
const codes = (names: string[]) => names.flatMap(name => LANGUAGES.find(language => language.name === name)?.asked ?? []).slice(0, 10);
/* SubSource, with the hub's SubSource key (the vault's 'key:subsource'; learned:D-SS-1): AIOStreams' own subsource preset beside OpenSubtitles,
   asked in each person's subtitle languages as OpenSubtitles is. With no key, or on a server that does not offer the preset (its
   `missing`: api.ts, subsourceKey and streamsServer), the hub's entry is not there at all, so the key leaves AIOStreams with it. The options are the preset's
   own (AIOStreams v2.38.1, presets/subsource.ts, read as text): 1 to 5 languages by its names (data.ts, LANGUAGES: each language's first
   name, then the second names, while there is room), every type of subtitle (translated, retail, machine, forced: its default), hearing
   impaired included (the hub has no setting for that), and its add-on server named (streams.ts, SUBSOURCE_AT), which AIOStreams sends
   the key to inside the manifest's address. Its lookups are given 8 s: AIOStreams waits for every subtitle source before it answers,
   and AIOMetadata gives up on the whole answer at 15 s, so a slow SubSource must never cost OpenSubtitles' tracks. Only the hub's
   own entry (SUBSOURCE_ID) is touched, and of it only the key, the languages and the server: one added by hand in AIOStreams stays as it is. */
export const SUBSOURCE = 'subsource';
const SUBSOURCE_ID = 'ss1', SUBSOURCE_MOST = 5, SUBSOURCE_WAIT = 8000;
export function subsourceNames(names: string[]) {
  const each = names.map(name => LANGUAGES.find(language => language.name === name)?.subsource ?? []), out: string[] = [];
  for (let round = 0; round < 2; round++) for (const list of each) if (list[round] && !out.includes(list[round])) out.push(list[round]);
  return out.slice(0, SUBSOURCE_MOST);
}
// An answer from AIOStreams with the SubSource key in it (one of its errors may name an option's value) is never said or logged so.
const unkeyed = (text: string, stored: Stored) => (stored.presets ?? []).map(item => item.options?.subSourceApiKey).filter((key): key is string => typeof key === 'string' && key.length > 3).reduce((said, key) => said.split(key).join('the key'), text);
// The setup without the hub's SubSource entry, nor any line of a variant about it (each variant kept, so every streams address still finds its own).
const withoutSubsource = (stored: Stored): Stored | null => !(stored.presets ?? []).some(item => item.type === SUBSOURCE && item.instanceId === SUBSOURCE_ID) ? null : {...stored,
  presets: (stored.presets ?? []).filter(item => !(item.type === SUBSOURCE && item.instanceId === SUBSOURCE_ID)),
  variants: ((stored.variants as Variant[] | undefined) ?? []).map(item => item.id?.startsWith(OURS) ? {...item, script: item.script.split('\n').filter(line => !line.includes(`instanceId="${SUBSOURCE_ID}"`)).join('\n')} : item)};
const subsourceOptions = (key: string, names: string[]) => ({name: 'SubSource', timeout: SUBSOURCE_WAIT, resources: ['subtitles'], url: SUBSOURCE_AT, subSourceApiKey: key, language: names.length ? names : ['English'], subtitleTypes: [1, 2, 3, 4], hearingImpairment: 'hiInclude'});
const extraId = (addon: Addon) => `x${addon.id.replace(/[^a-z0-9]/gi, '').slice(-6).toLowerCase()}`;
const extrasOf = (data: HubData) => data.addons.filter(addon => addon.custom && addon.url);
/* Changes only what the hub owns, in place. Everything else in the stored setup, and every user's other fields, is left exactly as found. */
interface Variant {id: string; name: string; enabled: boolean; script: string}
const OURS = 'hub-';
// (What this writes is part of every setup: a change to it with no stored setting changing needs SETUPS_VERSION bumped, below.)
// `key`: the debrid key of the hub's default account, null with none connected: then the setup holds no debrid service and the built-in
// sources, which play through one, are off; a source added by its link plays all the same (learned:D-AD-6).
function patch(stored: Stored, data: HubData, key: string | null, people: {id: string; name: string; tracks?: boolean}[], variants: Variant[] = [], tmdb: string | null = null, subsource: string | null = null) {
  if (tmdb) stored[tmdb.length > 40 ? 'tmdbAccessToken' : 'tmdbApiKey'] = tmdb;
  stored.services = key ? [{id: SERVICE[data.defaults.debrid], enabled: true, credentials: {apiKey: key}}] : [];
  // Every source the hub knows is kept in the setup, on or off, so a group or a person can switch one on for themselves.
  const wanted = new Set(['library', ...data.defaults.sources]), presets = stored.presets ?? [];
  for (const [id, source] of Object.entries(SOURCE)) {
    if (data.missing?.includes(id)) continue; // this server does not offer it
    const found = presets.find(item => item.type === source.type);
    if (found) found.enabled = !!key && wanted.has(id);
    else presets.push({type: source.type, instanceId: short(), enabled: !!key && wanted.has(id), options: {name: source.name, timeout: 30000, resources: ['stream'], mediaTypes: [], ...source.options}});
  }
  // Nobody browses through AIOStreams: it only finds streams. A Home entry the hub once kept there (its id is HOME), and the
  // rows it showed from it, are switched off wherever they are still found.
  const browsed = presets.find(item => item.type === 'custom' && item.instanceId === HOME);
  if (browsed) browsed.enabled = false;
  stored.catalogModifications = ((stored.catalogModifications as {id?: string}[] | undefined) ?? []).filter(item => !item.id?.startsWith(`${ADDON}.`));
  const subs = codes(data.defaults.subtitles), captions = presets.find(item => item.type === SUBTITLES);
  if (captions) {captions.enabled = !!subs.length; if (subs.length) captions.options.language = subs;}
  else presets.push({type: SUBTITLES, instanceId: 'os1', enabled: !!subs.length, options: {name: 'OpenSubtitles', timeout: 30000, resources: ['subtitles'], language: subs.length ? subs : ['en'], sources: 'all', includeAiTranslated: true, movieHashPlusAutoAdjustment: false}});
  const official = presets.find(item => item.type === OFFICIAL && item.instanceId === 'os2');
  if (official) official.enabled = false;
  const names = subsourceNames(data.defaults.subtitles), extra = presets.find(item => item.type === SUBSOURCE && item.instanceId === SUBSOURCE_ID);
  if (subsource && !data.missing?.includes(SUBSOURCE)) {
    if (extra) {extra.enabled = !!names.length; Object.assign(extra.options, {subSourceApiKey: subsource, url: SUBSOURCE_AT, ...(names.length ? {language: names} : {})});}
    else presets.push({type: SUBSOURCE, instanceId: SUBSOURCE_ID, enabled: !!names.length, options: subsourceOptions(subsource, names)});
  } else if (extra) presets.splice(presets.indexOf(extra), 1);
  const extras = extrasOf(data), ids = new Set(extras.map(extraId));
  for (const addon of extras) {
    const found = presets.find(item => item.type === 'custom' && item.instanceId === extraId(addon));
    if (found) {found.enabled = wanted.has(addon.id); found.options.manifestUrl = addon.url;}
    else presets.push({type: 'custom', instanceId: extraId(addon), enabled: wanted.has(addon.id), options: {name: addon.name, manifestUrl: addon.url, timeout: 30000, resources: ['stream'], mediaTypes: [], libraryAddon: false, resultPassthrough: false, forceToTop: false}});
  }
  stored.presets = presets.filter(item => !(item.type === 'custom' && /^x[a-z0-9]{1,6}$/.test(item.instanceId) && !ids.has(item.instanceId)));
  playback(stored, data.defaults, !!tmdb);
  // The right file first (with front.ts, which moves suspect versions down): AIOStreams leaves out a file whose year in its name
  // is more than a year off the title's, and an episode file named for another episode. Year matching needs a TMDB key in the
  // setup, or AIOStreams refuses the whole save, so it is on only with one. Not strict: a film file with no year in its name stays.
  // Title matching with doubtful files left out is not used: for the newer of two same-name shows it drops a quarter to half of
  // the right files (the 2026-11-29 study).
  const keyed = !!(tmdb || stored.tmdbApiKey || stored.tmdbAccessToken);
  stored.yearMatching = {...(stored.yearMatching as object ?? {}), enabled: keyed, tolerance: 1, strict: false, requestTypes: [], addons: []};
  stored.episodeTitleMatching = {...(stored.episodeTitleMatching as object ?? {}), enabled: true, similarityThreshold: 0.8, requestTypes: [], addons: []};
  // A film not out at home yet has no right file (learned:D-VR-1): AIOStreams leaves out every result for a film of the last year until
  // TMDB lists a home release (digital, disc or TV) in any country; a film over a year old, one with no TMDB dates and every episode
  // are left alone. Its notice (a stream with no link) is not asked for: the apps drop it. Needs the TMDB key, as year matching does.
  stored.digitalReleaseFilter = {...(stored.digitalReleaseFilter as object ?? {}), enabled: keyed, tolerance: 0, checkResultAge: false, requestTypes: ['movie'], addons: [], showInfoOnFilter: false};
  stored.formatter = label(data.defaults);
  // What a group or a person has changed for themselves travels as a variant: a short list of changes applied only for them.
  stored.variants = [...variants, ...((stored.variants as Variant[] | undefined) ?? []).filter(item => !item.id?.startsWith(OURS))];
  // People sign in to their own AIOMetadata setup, so AIOStreams keeps a user only for someone whose own setup is not there yet
  // (the caller passes just them): they sign in there until it is.
  const users = stored.jellyfin?.personas ?? [], keep = new Set(people.map(person => person.id));
  for (const person of people) {
    let found = users.find(user => user.id === person.id);
    if (found) found.name = person.name; else users.push(found = {id: person.id, name: person.name, history: 'own', trackers: []});
    // AIOStreams records plays for a person with no tracker list of their own (it finds their Home setup); an empty list means never.
    if (person.tracks) delete found.trackers; else found.trackers = [];
    // A list of changes the hub once gave them by name is taken off; any made elsewhere stays.
    const theirs = ((found.variants as string[] | undefined) ?? []).filter(item => !item.startsWith(OURS));
    if (theirs.length || found.variants) found.variants = theirs;
  }
  stored.jellyfin = {...(stored.jellyfin ?? {}), segments: data.defaults.skip, primary: stored.jellyfin?.primary ?? {name: 'Hub', trackers: []}, personas: users.filter(user => keep.has(user.id))};
}
// The stream label as AIOStreams holds it: always its "custom" formatter, with the text of the label chosen (a ready-made one, or
// the manager's own). A hub still holding the label hubs used to start with, which nobody chose, is sent Standard (labelKind, src/data.ts).
// (What this sends is part of every setup: bump SETUPS_VERSION, below, when a shipped template changes.)
const label = (settings: Settings) => ({id: 'custom', definitions: {custom: labelText(settings.formatter)}});
/* What one level changes compared with the level above it, as variant lines. Only real differences are written. */
function differences(above: Settings, own: Settings, keys: Map<string, string>, extras: Addon[], runtime = false, subsource = false): string[] {
  const a: Stored = {}, b: Stored = {}, lines: string[] = []; playback(a, above, runtime); playback(b, own, runtime);
  const say = (path: string, from: unknown, to: unknown) => {if (JSON.stringify(from) !== JSON.stringify(to)) lines.push(`set ${path} = ${JSON.stringify(to)}`);};
  say('excludedResolutions', a.excludedResolutions, b.excludedResolutions); say('preferredResolutions', a.preferredResolutions, b.preferredResolutions); say('excludedVisualTags', a.excludedVisualTags, b.excludedVisualTags);
  say('size.global', (a.size as {global: unknown}).global, (b.size as {global: unknown}).global); say('preferredLanguages', a.preferredLanguages, b.preferredLanguages);
  say('sortCriteria.global', (a.sortCriteria as {global: unknown}).global, (b.sortCriteria as {global: unknown}).global); say('dynamicAddonFetching', a.dynamicAddonFetching, b.dynamicAddonFetching);
  say('bitrate', a.bitrate, b.bitrate); say('preferredEncodes', a.preferredEncodes, b.preferredEncodes);
  say('formatter', label(above), label(own));
  // The built-ins play through a debrid account: on only where the level has one connected, its own or else the hub's (learned:D-AD-6).
  const connected = [...keys.keys()], keyedAbove = keyedFor(connected, above.debrid, above.debrid), keyedOwn = keyedFor(connected, own.debrid, above.debrid);
  for (const [id, source] of Object.entries(SOURCE)) {
    const was = keyedAbove && (id === 'library' || above.sources.includes(id)), is = keyedOwn && (id === 'library' || own.sources.includes(id));
    if (was !== is) lines.push(`${is ? 'enable' : 'disable'} presets[type="${source.type}"]`);
  }
  const account = keys.get(own.debrid);
  if (own.debrid !== above.debrid && account && SERVICE[own.debrid]) lines.push(`set services = ${JSON.stringify([{id: SERVICE[own.debrid], enabled: true, credentials: {apiKey: account}}])}`);
  const subs = codes(own.subtitles);
  if (JSON.stringify(subs) !== JSON.stringify(codes(above.subtitles))) lines.push(...(subs.length ? [`set presets[type="${SUBTITLES}"].options.language = ${JSON.stringify(subs)}`] : []), ...(!subs.length !== !codes(above.subtitles).length ? [`${subs.length ? 'enable' : 'disable'} presets[type="${SUBTITLES}"]`] : []));
  // SubSource, while the hub has it: their languages, as OpenSubtitles'.
  const named = subsourceNames(own.subtitles), namedAbove = subsourceNames(above.subtitles);
  if (subsource && JSON.stringify(named) !== JSON.stringify(namedAbove)) lines.push(...(named.length ? [`set presets[instanceId="${SUBSOURCE_ID}"].options.language = ${JSON.stringify(named)}`] : []), ...(!named.length !== !namedAbove.length ? [`${named.length ? 'enable' : 'disable'} presets[instanceId="${SUBSOURCE_ID}"]`] : []));
  for (const addon of extras) {
    const was = above.sources.includes(addon.id), is = own.sources.includes(addon.id);
    if (was !== is) lines.push(`${is ? 'enable' : 'disable'} presets[instanceId="${extraId(addon)}"]`);
  }
  return lines;
}
const fresh = (): Stored => ({addonName: 'AIOHub', excludedStreamTypes: ['p2p'], presets: []});
/* A setup as another Streams server is to hold it: the sources that server does not offer taken out (SubSource too), so it is never asked of them. */
const forServer = (stored: Stored, missing: string[] = []): Stored => {const gone = new Set(missing.map(id => id === SUBSOURCE ? SUBSOURCE : SOURCE[id]?.type)); return {...stored, presets: (stored.presets ?? []).filter(item => !gone.has(item.type))};};
/* A setup of the hub's as its server holds it (everything in it, hand edits too), or null when that server does not answer in `wait`. */
async function storedOf(home: Home, wait: number): Promise<Stored | null> {
  const read = await fetch(`${home.at}/api/v1/user?raw=true`, {headers: basic(home), signal: AbortSignal.timeout(wait)}).catch(() => null);
  return read?.status === 200 ? ((await read.json().catch(() => null)) as {data?: {userData?: Stored}} | null)?.data?.userData ?? null : null;
}
/* The listed Streams servers whose setup is behind the one in use (by hub, under '#hub'): their addresses, and since when (`at`). The cron
   catches them up a few a run (ready, below); the Servers card says which are behind. */
export const BEHIND = 'streams-behind';
export const behindAll = (env: Env, hub: string, urls: string[]) => urls.length
  ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items, at = min(rows_cache.at, excluded.at)').bind(hub, HUB_OWNER, BEHIND, now(), JSON.stringify(urls))
  : env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB_OWNER, BEHIND);

/* `target`: whose setup the claim is for: the hub's own ('hub'), or on a move to another server `hub@<host>`, so a claim left on the
   old one never stops it; on another listed server, `ready@<host>`. `also`: written in the same batch as the setup made. `kind`: where
   it is kept ('players', the one in use; READY and the host, another listed one). */
async function create(env: Env, hub: string, config: Stored, service: string, target = 'hub', also: D1PreparedStatement[] = [], kind = 'players'): Promise<Home | Synced> {
  // Claim the step first. Only the request that wins the claim creates; the password is in the vault before anything is sent.
  const claim = await env.DB.prepare("INSERT INTO ops (hub, kind, target, state, created, updated) VALUES (?, 'create-players', ?, 'requested', ?, ?) ON CONFLICT DO NOTHING").bind(hub, target, now(), now()).run();
  if (!claim.meta.changes) return await claimedLately(env, hub, 'create-players', target) ? {state: 'partial', message: '', more: true} : STUCK;
  const password = newToken('p');
  await (await putSecret(env, hub, HUB_OWNER, `${kind}-pending`, {password})).run();
  const release = () => env.DB.batch([env.DB.prepare("DELETE FROM ops WHERE hub = ? AND kind = 'create-players' AND target = ?").bind(hub, target), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, HUB_OWNER, `${kind}-pending`)]);
  let answer: Response;
  try {answer = await fetch(`${env.UP_ORIGIN}/api/v1/user`, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json', origin: env.UP_ORIGIN, 'user-agent': 'AIOHub/1.0'}, body: JSON.stringify({config, password})});}
  catch {return STUCK;} // sent, no answer: it may or may not exist. The claim stays so nobody creates a second one.
  if (answer.status === 201) {
    const uuid = ((await answer.json().catch(() => null)) as {data?: {uuid?: string}} | null)?.data?.uuid;
    if (!uuid) return STUCK;
    const home = {uuid, password, at: env.UP_ORIGIN};
    await env.DB.batch([await putSecret(env, hub, HUB_OWNER, kind, home), ...also, env.DB.prepare("UPDATE ops SET state = 'done', updated = ? WHERE hub = ? AND kind = 'create-players' AND target = ?").bind(now(), hub, target), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, HUB_OWNER, `${kind}-pending`)]);
    return home;
  }
  if ([400, 401, 403, 409, 422, 429].includes(answer.status)) {
    // Refused outright, so nothing was created and it is safe to try again later.
    await release();
    // AIOStreams tries the debrid key while checking a new setup; a key it cannot use is by far the usual reason for a refusal.
    const why = unkeyed(answer.status === 429 ? '' : ((await answer.json().catch(() => null)) as {error?: {message?: string}} | null)?.error?.message ?? '', config);
    if (answer.status === 429) return {state: 'error', message: 'AIOStreams is not taking new setups right now. Try again in an hour.'};
    // (Only a setup with a debrid service in it has a key to refuse: one with none, a hub playing from sources added by link alone, says
    // the refusal as any other: learned:D-AD-6.)
    if (Array.isArray(config.services) && config.services.length && /401|403|unauthori[sz]ed|forbidden/i.test(why)) return {state: 'error', message: `${service} did not accept the key. Replace it under Hub, Sources.`, others: `${service} did not accept the hub’s key, so nothing can play yet. The manager needs to replace it.`};
    console.error('create refused', answer.status, plain(why));
    return {state: 'error', message: 'AIOStreams refused the setup. Nothing was created; it will be tried again on your next change.'};
  }
  return STUCK;
}

/* ---------- Home rows: the hub's own AIOMetadata setup ---------- */
// Plain rows are TMDB catalogs. Collection rows (Services, Genres, Mixed) are folders over public lists that AIOMetadata can only
// read with an MDBList key, so they are sent only when the hub has one. Proven by script against a live server.
const TMDB_ROW: Record<string, {id: string; type: string}> = {
  'trending-movies': {id: 'tmdb.trending', type: 'movie'}, 'trending-series': {id: 'tmdb.trending', type: 'series'},
  'top-movies': {id: 'tmdb.top_rated', type: 'movie'}, 'top-series': {id: 'tmdb.top_rated', type: 'series'},
  'popular-movies': {id: 'tmdb.top', type: 'movie'}, 'popular-series': {id: 'tmdb.top', type: 'series'},
};
// A person's own Trakt rows. These are AIOMetadata's own, for someone whose Trakt is connected there (the older way, which the hub
// cannot read); someone whose Trakt is connected to the hub gets the rows from the hub instead (rows.ts). Up Next shows each show's
// poster, not a still of the episode. New for you has no like in AIOMetadata: its recently aired episodes of their shows is the
// nearest, so that is what such a person gets under the name.
const TRAKT_ROW: Record<string, Record<string, unknown> & {id: string; type: string}> = {
  'watchlist': {id: 'trakt.watchlist', type: 'all', sort: 'added', sortDirection: 'desc'},
  'recommended-movies': {id: 'trakt.recommendations.movies', type: 'movie'}, 'recommended-series': {id: 'trakt.recommendations.shows', type: 'series'},
  'up-next': {id: 'trakt.upnext', type: 'series', cacheTTL: 300, metadata: {useShowPosterForUpNext: true}}, 'new-for-you': {id: 'trakt.unwatched', type: 'series', cacheTTL: 300},
};
// `shape`: for each catalog sent, a short fingerprint of it and of the settings that change what it holds (see shapeOf).
// `charts`: the FlixPatrol charts (a For you Top 10) the hub put in this setup, as type/id, so it can take them out again.
// `lost`: when its server first said it no longer holds it (syncHome).
// Kept ready on another listed Home server (READY_HOME, below): `unread`, a person's own that was in use until a switch, its history not yet
// read into the copy here since `since` (history.ts, verify reads it). In use after a switch to one kept ready: `fill`, their history still to
// be sent there (filled, below).
interface Catalogs {uuid: string; password: string; v: number; sent: string; held?: string; at?: string; client?: string; shape?: Record<string, string>; charts?: string[]; lost?: number; unread?: boolean; since?: number; fill?: Fill}
/* A history being sent to a setup just switched to (filled): `from`, the server of the setup they left (kept ready there, or none); `page`,
   `since`: the job sent and when; `tries`: passes its server did not answer; `fromKept`: what was sent is the copy kept here. */
interface Fill {from?: string; page?: string; since?: number; tries?: number; fromKept?: boolean}
/* Each person has an AIOMetadata setup of their own: their own Jellyfin server, which their player apps reach
   through the hub. It holds their Home, their Trakt and MDBList, and points at their own stream setup on AIOStreams. */
export const PLAYER = 'aiom', VIA = 'upstream-aiom';
interface Catalog {id: string; type: string; [key: string]: unknown}
// `parts`: what a folder opens, its films and its shows (or one list of either or both): a public list, or a TMDB search (`part`). `was`: collections this one took in.
interface Folder {id: string; title: string; image: string; cover: string; hideTitle: boolean; shape: string; parts: Opens[]}
type Opens = {source: Record<string, string>; catalog: Catalog} | {name: string; part: Extract<Part, {discover: string}>};
interface Shipped {row: string; id: string; title: string; viewMode: string; folders: Folder[]}
const COLLECTIONS = new Map((shipped as Shipped[]).map(item => [item.row, item]));
const JSON_HEADERS = {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'};
/* A collection's folders in the order and under the names the site holds; any the site does not name keep their usual place after.
   One hidden on this Home is left out. */
function foldersOf(item: Shipped, covers: Row['covers']) {
  const known = new Map(item.folders.map(folder => [folder.image, folder])), seen = new Set<string>(), picked: {folder: Folder; title: string}[] = [];
  for (const cover of covers ?? []) {const folder = known.get(cover.image); if (folder && !seen.has(folder.id)) {seen.add(folder.id); if (!cover.hidden) picked.push({folder, title: cover.title});}}
  return [...picked, ...item.folders.filter(folder => !seen.has(folder.id)).map(folder => ({folder, title: folder.title}))];
}
/* A part of a suggested row (SUGGESTED in data.ts) as the catalog AIOMetadata serves it. Shapes from AIOMetadata 4.1.0 (getCatalog.ts):
   a TMDB collection is read by its id and always comes in release order; a TMDB search by its params; an MDBList list by its id. */
const DISCOVER = (part: {discover: string; type: string}) => `tmdb.discover.${part.type}.${part.discover}.aiohub`;
function partOf(part: Part, name: string, limit: Limit = 'all'): Catalog {
  if ('mdblist' in part) return {id: `mdblist.${part.mdblist}`, type: part.type, name, source: 'mdblist', sort: 'default'};
  if ('collection' in part) return {id: `tmdb.collection.${part.collection}`, type: 'movie', name, source: 'tmdb', metadata: {listId: String(part.collection), sortDirection: 'asc', hideUnreleased: true}};
  return {id: DISCOVER(part), type: part.type, name, source: 'tmdb', metadata: {discover: {version: 2, source: 'tmdb', mediaType: part.type === 'movie' ? 'movie' : 'tv', params: {...part.params, ...rated(part.type, limit)}}}};
}
/* Under a content limit a TMDB search for films asks TMDB for rated ones only (US ratings, CERTS in data.ts), so a row comes full.
   For shows there is nothing to ask: TMDB's search for shows takes no rating (its reference, discover/tv; AIOMetadata drops one,
   getCatalog.ts, movieOnlyAllowedParams). A row of shows is whatever the search finds, and AIOMetadata's own check (ageRating) takes
   out what is rated above the limit after a page is fetched, so it can come short; under Kids the search is kept to what is made for
   children, which leaves little to take out. */
const rated = (type: string, limit: Limit) => CERTS[limit] && type === 'movie' ? {certification_country: 'US', certification: CERTS[limit].movie} : {};
// Trending under a limit: what is popular on TMDB now among recent titles, rated ones for films (films out in the last year, shows with an episode
// in the last month).
// Without a limit, Trending is Trakt's: what people are watching right now, counted from what their players report. A public chart:
// AIOMetadata reads it with its own Trakt app, so it needs nobody's Trakt and no key of the hub's. Asked again every three hours.
const TRAKT_CHART: Record<string, Catalog> = {
  'trending-movies': {id: 'trakt.trending.movies', type: 'movie', source: 'trakt', cacheTTL: 10800, metadata: {traktEndpoint: 'trending/movies'}},
  'trending-series': {id: 'trakt.trending.shows', type: 'series', source: 'trakt', cacheTTL: 10800, metadata: {traktEndpoint: 'trending/shows'}},
};
// Popular: POPULAR in data.ts. AIOMetadata's own "popular" is the newest films with fifty votes, latest first, so it is not used.
const POPULAR_NOW: Record<string, Extract<Part, {discover: string}>> = {
  'popular-movies': {discover: 'popular', type: 'movie', params: POPULAR.movie}, 'popular-series': {discover: 'popular', type: 'series', params: POPULAR.series},
};
const TRENDING_RATED: Record<string, Extract<Part, {discover: string}>> = {
  'trending-movies': {discover: 'trending', type: 'movie', params: TRENDING_SEARCH.movie}, 'trending-series': {discover: 'trending', type: 'series', params: TRENDING_SEARCH.series},
};
/* Everybody's rows, as their apps know them (kept.ts, acting): what is the same whatever someone watches, so nothing they do sets a
   copy of it aside (unless their Watched titles leaves watched titles out everywhere, which kept.ts reads for itself). The plain rows by
   their catalog (Trending, as Trakt's chart or as the search under each limit; Top Rated; Popular; and the same rows as the hub serves
   them, everyone.ts), and the Services, Genres and Mixed
   Genre collections by their own id and each of their folders'. AIOMetadata leaves no watched title out of any of them unless told to
   everywhere (docs/dev/rows.md, 2), and the hub's own Services and Genres lists keep watched titles too (services.ts). A row not named here is
   taken to follow what they do, as every row was: a For you or Right now place among them, as its catalog changes with each day's pick.
   A new everybody's row is named here. */
export function everybodys(): {catalogs: {id: string; type: string}[]; collections: {id: string; folders: string[]}[]} {
  const searches = [...Object.values(POPULAR_NOW), ...Object.values(TRENDING_RATED)].flatMap(search => ['', ...Object.keys(CERTS).map(limit => `-${limit}`)].map(end => ({id: DISCOVER({...search, discover: search.discover + end}), type: search.type})));
  return {catalogs: [...Object.values(TMDB_ROW), ...Object.values(TRAKT_CHART), ...searches, ...[...everyoneServed(), ...placeServed(chartCountries()).map(one => one.served)].map(row => ({id: customId(row), type: row.type}))].map(({id, type}) => ({id, type})),
    collections: [...COLLECTIONS.values()].map(item => ({id: item.id, folders: item.folders.map(folder => folder.id)}))};
}
/* Each catalog a Home row the hub knows by name can be sent as, under any limit, with the row it is (its id in data.ts): what
   credits.ts names a listed row by. The rows the hub serves (rows.ts, SERVED), a For you place and a row of a person's own are not
   here: those are named where they are known. */
export function rowCatalogs(): {row: string; id: string; type: string}[] {
  const searches = Object.entries({...POPULAR_NOW, ...TRENDING_RATED}).flatMap(([row, search]) => ['', ...Object.keys(CERTS).map(limit => `-${limit}`)].map(end => ({row, id: DISCOVER({...search, discover: search.discover + end}), type: search.type})));
  return [...[TMDB_ROW, TRAKT_CHART, TRAKT_ROW].flatMap(rows => Object.entries(rows).map(([row, {id, type}]) => ({row, id, type}))), ...searches,
    ...Object.keys({...TMDB_ROW, ...TRAKT_CHART}).flatMap(row => {const of = everyoneOf(row); return of ? [{row, id: customId(of), type: of.type}] : [];}),
    // Trending by where each person watches (everyone.ts, placeOf): every country's catalog is that row.
    ...placeServed(chartCountries()).map(({row, served}) => ({row, id: customId(served), type: served.type}))];
}
/* A person's rows address on the hub, and whether the hub reads their Trakt and has their MDBList key (else it serves only the
   rows that need neither: fills in rows.ts). `own`: their setup carries their own MDBList key (never while only the hub's
   shared key reads lists for it), so it can open their own MDBList lists. `services`: the Services folders the hub has made
   (services.ts). */
/* `country`: where they watch (limit.ts, countriesOf: a two-letter code, '' for none), for the world's Trending rows (everyone.ts, placeOf). */
interface Served {at: string; trakt: boolean; lists?: boolean; own?: boolean; services?: Set<string>; country?: string}
/* A row shown shuffled on its Home (Row.shuffle; learned:D-RW-2). One the hub serves is asked for at its shuffled address (rows.ts,
   SHUFFLED: the whole row in the day's order). One AIOMetadata makes itself carries its own per-catalog choice, `randomizePerPage`
   (learned:L-AM-06): each page's titles in a new order every time the page is asked for, titles never moving to another page; in a
   folder, among the places they took. A folder's own randomizePerPage is never set: it would shuffle the hub's part with the rest,
   every time. */
const mixedBy = (shuffle: boolean | undefined) => shuffle ? {randomizePerPage: true} : {};
/* A Home row that is one catalog: its catalog, or null when it is not one (a collection, or a row this Home cannot fill). `lists`:
   MDBList can be read for this Home; `trakt`: AIOMetadata's own Trakt fills the Trakt rows; `served`: the hub serves its rows. */
function plainOf(row: Row, lists: boolean, trakt: boolean, served: Served | null, limit: Limit = 'all', picks?: Record<string, Pick>, off?: string[]): Catalog | null {
  // Lists others in the hub shared are a collection (homeOf), never one catalog.
  if (isShared(row.id)) return null;
  const shuffle = !!row.shuffle;
  // One of them as a row of its own: the catalog its tile opens, on Home. Off, it is simply not sent.
  if (isSharedList(row.id)) return served && row.on ? catalogFor(served.at, sharedServed(row.id.slice(7)), row.title, true, shuffle) : null;
  // A For you place holds the person's pick for it, named by the pick (foryou.ts). Only a person's own setup has one; an off place
  // is not sent.
  if (isPlace(row.id)) return served && row.on ? forYouOf(row.id, placePick(row.id, picks, limit, off), served, limit, shuffle) : null;
  const at = {name: row.title, enabled: row.on, showInHome: true, ...mixedBy(shuffle)};
  // Trending, Top Rated and Popular, from the hub (everyone.ts) for a person's own setup, under every limit; off, not sent, as their
  // searches were not. The hub's own setup, which no app reads, keeps AIOMetadata's. Trending with no limit goes by where they watch
  // (placeOf; learned:D-RC-2): the catalog for their country, named for it unless the row was named otherwise (placedTitle).
  const placed = served ? placeOf(row.id, served.country ?? '', limit) : undefined, everyone = placed?.served ?? (served ? everyoneOf(row.id) : undefined);
  if (everyone) return row.on ? catalogFor(served!.at, everyone, placedTitle(row, placed?.place, limit), true, shuffle) : null;
  // Under a limit Trending and Popular are TMDB searches (films: rated ones); for Kids only what is made for children, as a mild
  // rating alone lets in talent shows and soaps.
  const search = (CERTS[limit] && TRENDING_RATED[row.id]) || POPULAR_NOW[row.id];
  if (search) {
    const young: Record<string, string> = limit === 'kids' ? {with_genres: search.type === 'movie' ? '16|10751' : '16|10751|10762'} : {};
    return {...partOf({...search, discover: CERTS[limit] ? `${search.discover}-${limit}` : search.discover, params: {...search.params, ...young}}, row.title, limit), ...at};
  }
  if (TRAKT_CHART[row.id]) return {...TRAKT_CHART[row.id], ...at};
  if (TMDB_ROW[row.id]) return {...TMDB_ROW[row.id], ...at, source: 'tmdb'};
  // Trakt connected on AIOMetadata only: its own Trakt rows, as before. Else whatever the hub fills for them.
  if (trakt && !served?.trakt && TRAKT_ROW[row.id]) return {...TRAKT_ROW[row.id], ...at, source: 'trakt'};
  // Up Next and New for you as the hub works them out for someone without Trakt (ahead.ts) are sent only while on, so a setup
  // gains nothing for a row nobody switched on. With Trakt connected to the hub they are sent as they always were.
  if (served && !served.trakt && hubMade(row.id) && !row.on) return null;
  if (served && servedOf(row.id) && fills(row.id, {trakt: served.trakt, lists: !!served.lists})) return catalogOf(served.at, row.id, row.title, row.on, shuffle);
  const list = /^mdblist\.(\d+)\.(movie|series|all)$/.exec(row.id);
  if (list) return lists ? {id: `mdblist.${list[1]}`, type: list[2], ...at, source: 'mdblist', sort: 'default'} : null;
  // Pasted public lists (see findList in api.ts): TMDB and Trakt in list order, Letterboxd through AIOMetadata's own lookup.
  if (/^tmdb\.list\.\d{1,12}$/.test(row.id)) return {id: row.id, type: 'all', ...at, source: 'tmdb', metadata: {listId: row.id.slice(10)}};
  if (/^trakt\.list\.\d{1,12}$/.test(row.id)) return {id: row.id, type: 'all', ...at, source: 'trakt', sort: 'default', metadata: {privacy: 'public'}};
  const boxd = /^letterboxd\.([\w-]{1,60})$/.exec(row.id);
  if (boxd) return {id: row.id, type: 'all', ...at, source: 'letterboxd', enableRatingPosters: true, metadata: {isWatchlist: false, identifier: boxd[1]}};
  const picked = suggestionOf(row.id);
  if (picked?.parts.length === 1 && (lists || !('mdblist' in picked.parts[0].part))) return {...partOf(picked.parts[0].part, row.title, limit), ...at};
  return null;
}
/* A For you pick as the catalog that fills its place: a row the hub serves whose id carries what fills it, or a TMDB search or a
   FlixPatrol Top 10 chart that AIOMetadata runs. A stand-in is both: the hub's, and under a content limit the search (TMDB asks for
   rated titles there: foryou.ts). Under the Kids limit a search for shows only asks for what is made for children, as TMDB takes no
   rating for shows.
   A row for an occasion, a chart, or a series to finish lists everything, watched or not, so "Hide what's been watched" does not count for it
   (AIOMetadata 4.2.3, catalogFilters.ts: a catalog's own choice comes before the setup's). */
const EVERYTHING: Record<string, boolean> = {hideWatchedMdblist: false, hideWatchedTrakt: false};
function forYouOf(place: string, pick: Pick | null, served: Served, limit: Limit, shuffle = false): Catalog | null {
  // No pick: no catalog, so on none of their apps. The one rule for a row with nothing (learned:D-RW-4) its own way: what fills a place
  // is named by its pick, so each pick saves their setup anyway, and there is nothing to keep in it meanwhile. Their Home on the site
  // says it the same way as any row's (src/home.tsx, noPick).
  if (!pick) return null;
  const at = {name: pick.name, enabled: true, showInHome: true, ...mixedBy(shuffle)}, every = ['seasonal', 'top10', 'series'].includes(pick.kind) ? EVERYTHING : {};
  const whole = (catalog: Catalog): Catalog => Object.keys(every).length ? {...catalog, metadata: {...catalog.metadata as object | undefined, ...every}} : catalog;
  // Their year in review (year.ts, yearPick; learned:D-YR-1): films and shows together, an id that says history, so nothing watched is hidden.
  if (pick.kind === REVIEW_KIND) {const row = yearRow(pick.serve ?? '', 'all'); return row ? catalogFor(served.at, row, pick.name, true, shuffle) : null;}
  if (pick.serve && !(pick.params && CERTS[limit])) {const row = forYouRow(pick.serve, pick.type); return row ? whole(catalogFor(served.at, row, pick.name, true, shuffle)) : null;}
  if (pick.chart) return whole({id: `flixpatrol.${pick.chart.service}.${pick.chart.cc}.${pick.type}`, type: pick.type, source: 'flixpatrol', enableRatingPosters: true, metadata: {countrySlug: pick.chart.slug}, ...at});
  if (!pick.params) return null;
  const slug = `fy-${pick.key.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}${CERTS[limit] ? `-${limit}` : ''}`, young: Record<string, string> = limit === 'kids' && pick.type === 'series' ? {with_genres: '16|10751|10762'} : {};
  return whole({...partOf({discover: slug, type: pick.type, params: {...pick.params, ...young}}, pick.name, limit), ...at});
}
/* The catalog a For you or Right now place is sent as for a person's picks, as homeOf sends it, by its id and type alone: what their
   apps know its row by (kept.ts, viewId, picked). */
export const placeCatalog = (place: string, picks: Record<string, Pick> | undefined, limit: Limit, off: string[] = []) => {
  const made = forYouOf(place, placePick(place, picks, limit, off), {at: '', trakt: false}, limit); return made ? {id: made.id, type: made.type} : null;
};
/* The collections the hub makes are known by this start, so they can be told from any made elsewhere. */
const MINE = 'aiohub-';
/* Home as AIOMetadata holds it. A collection sits right after the plain row above it, which is how AIOMetadata places one.
   `served`: the person's rows address on the hub, for the rows the hub serves them. */
export function homeOf(rows: Row[], lists: boolean, trakt = false, served: Served | null = null, limit: Limit = 'all', picks?: Record<string, Pick>, off?: string[], shelf: Shelf[] = [], shares: Shared[] = [], art = ''): {catalogs: Catalog[]; collections: {id: string; [key: string]: unknown}[]} {
  const catalogs: Catalog[] = [], collections: {id: string; [key: string]: unknown}[] = [], sources = new Map<string, Catalog>();
  let above: {id: string; type: string} | undefined;
  for (const row of current(rows)) {
    // A shared list as a row of its own goes only while `shares` holds it: not to its sharer when their own lists rows have it (onceOn).
    if (isSharedList(row.id) && !shares.some(share => share.lists.some(list => list.id === row.id))) continue;
    const plain = plainOf(row, lists, trakt, served, limit, picks, off), item = COLLECTIONS.get(row.id), picked = !plain ? suggestionOf(row.id) : undefined;
    // Two places never hold the same catalog (a pick not allowed under a new limit falls back, and may meet a pick of the same).
    if (plain && isPlace(row.id) && catalogs.some(made => made.id === plain.id && made.type === plain.type)) continue;
    // A TMDB search, collection or list, or a Trakt chart, that is off is simply not sent: nothing reads it while it is off.
    if (plain && plain.enabled === false && /^(tmdb\.(discover|collection|list)|trakt\.(trending|popular))\./.test(plain.id)) continue;
    if (plain) {catalogs.push(plain); above = {id: plain.id, type: plain.type};}
    else if (item && lists && row.on) {
      // Under a limit a service's folder is TMDB's where-to-watch for it, rated (see serviceOf); any folder opens only what fits.
      const made = foldersOf(item, row.covers).map(({folder, title}) => ({folder, title, parts: folder.parts.map(opens => ({opens, kind: ('part' in opens ? opens.part.type : opens.catalog.type) as Kind})).filter(({kind}) => folderFits(item.row, folder.image, limit, kind)).map(({opens, kind}) => {
        const on = serviceOf(item.row, folder.image, limit), type = kind === 'series' ? 'series' : 'movie';
        if (!on && 'catalog' in opens) return row.shuffle ? {...opens, catalog: {...opens.catalog, ...mixedBy(true)}} : opens;
        const catalog = !on ? partOf((opens as Extract<Opens, {part: Part}>).part, (opens as {name: string}).name, limit) : partOf({discover: `service-${on.provider}-${on.region.toLowerCase()}-${limit}`, type, params: {with_watch_providers: on.provider, watch_region: on.region, with_watch_monetization_types: 'flatrate', sort_by: 'popularity.desc', 'vote_count.gte': '10',
          ...(limit === 'kids' ? {with_genres: type === 'movie' ? '16|10751' : '16|10751|10762'} : {})}}, `${row.title}: ${title}`, limit);
        return {catalog: {...catalog, ...mixedBy(row.shuffle)}, source: {name: catalog.name as string, type, genre: 'None', baseType: type, catalogId: catalog.id}};
      })})).filter(({parts}) => parts.length).map(item => {
        /* A service or genre the hub made (services.ts): its list first (films and shows in turn), then the folder's own sources, one after another. AIOMetadata
           leaves out what it has shown (4.2.3, collections.ts, firstSight: both are named by the same TMDB id), so those come to nothing
           more while the hub's has all of theirs, and are the whole folder when the hub's is empty or does not answer. One list of both
           kinds, as a list of another addon is read for either kind asked for (items.ts, catalogCannotServe): two, one a kind, would
           have a request for films alone walk the shows, and hold its page there. */
        const id = limit === 'all' && served ? serviceFor(row.id, item.folder.image, served.services) : undefined;
        // A Mixed Genre folder the hub makes (everyone.ts): its list as the hub keeps it, then the folder's own, as a service's.
        const mixed = served ? folderOf(row.id, item.folder.image) : undefined;
        if (!id && !mixed) return {...item, turns: item.parts.length > 1};
        const of = mixed ?? serviceRow(serviceCatalog(id!), 'all')!, name = `${row.title}: ${item.title}`;
        return {...item, turns: false, parts: [{catalog: catalogFor(served!.at, of, name, true, !!row.shuffle) as Catalog, source: {name, type: 'all', genre: 'None', baseType: 'all', catalogId: customId(of)} as Record<string, string>}, ...item.parts]};
      });
      if (!made.length) continue;
      // Films and shows in one folder are taken in turn (AIOMetadata 4.2.3, collections.ts: `mergeMode`; without it, or before 3.9, all of
      // one and then all of the other).
      collections.push({kind: 'collection', id: item.id, title: row.title, hideTitle: false, backdropImageUrl: '', pinToTop: false, viewMode: item.viewMode, showAllTab: true, focusGlowEnabled: true, ...(above ? {after: above} : {}),
        // Its picture from the hub's own address, at twice the site's size (scripts/covers.py; learned:D-PX-1); with no address known, none.
        folders: made.map(({folder, title, parts, turns}) => ({id: folder.id, title, shape: folder.shape, hideTitle: folder.hideTitle && !!art, coverImageUrl: art ? `${art}${folder.cover}` : '', coverEmoji: '', sources: parts.map(({source}) => source), ...(turns ? {mergeMode: 'interleaved'} : {})}))});
      for (const {parts} of made) for (const {catalog} of parts) sources.set(`${catalog.id}/${catalog.type}`, {...catalog, enabled: true, showInHome: false});
    } else if ((row.id === SHELF_ROW || row.id === LIKED_ROW) && row.on && served && shelf.length) {
      // The lists they made, or the ones they liked (shelf.ts): a wide tile for each, pictured by its best-known title. A Trakt
      // list opens as the hub serves it; an MDBList list is read by this setup itself, only when it carries their own key.
      const id = `${MINE}${row.id}`, made = tilesOf(shelfOn(row.id, shelf), row.tiles).filter(list => !list.hidden).flatMap(list => {
        const theirs = mdbOf(list.id), of = theirs || !served.trakt ? undefined : servedOf(list.id);
        if (theirs) return served.own ? [{list, type: theirs.type, at: `mdblist.${theirs.list}`, catalog: {id: `mdblist.${theirs.list}`, type: theirs.type, name: list.title, enabled: true, showInHome: false, source: 'mdblist', sort: 'default', ...mixedBy(row.shuffle)} as Catalog}] : [];
        return of ? [{list, type: of.type as string, at: customId(of), catalog: {...catalogFor(served.at, of, list.title, true, !!row.shuffle), showInHome: false} as Catalog}] : [];
      });
      // No list of this kind: not sent, so on none of their apps (learned:D-RW-4, its own way: a collection's folders are the lists, so
      // there is nothing to keep in their setup, and a new list's folder saves it anyway). Their Home on the site says so (waitingRows).
      if (!made.length) continue;
      collections.push({kind: 'collection', id, title: row.title, hideTitle: false, backdropImageUrl: '', pinToTop: false, viewMode: 'TABBED_GRID', showAllTab: false, focusGlowEnabled: true, ...(above ? {after: above} : {}),
        folders: made.map(({list, type, at}) => ({id: `${id}-${list.id.replace(/[^a-z0-9-]/g, '-')}`, title: list.title, shape: 'LANDSCAPE', hideTitle: false, coverImageUrl: list.cover, coverEmoji: '', sources: [{name: list.title, type, genre: 'None', baseType: type, catalogId: at}]}))});
      for (const {catalog} of made) sources.set(`${catalog.id}/${catalog.type}`, catalog);
    } else if (isShared(row.id) && row.on && served) {
      // Someone else in the hub's shared lists (shared.ts): a wide tile for each, pictured like their own lists rows, each opening
      // the list as the hub serves it (rows.ts: read with the sharer's Trakt). A list shared later is a tile at the next sync.
      const share = shares.find(item => item.id === row.id), id = `${MINE}${row.id.replace(/[^a-z0-9-]/g, '-')}`;
      const made = tilesOf(share?.lists ?? [], row.tiles).filter(list => !list.hidden).map(list => {const of = sharedServed(list.id.slice(7)); return {list, at: customId(of), catalog: {...catalogFor(served.at, of, list.title, true, !!row.shuffle), showInHome: false} as Catalog};});
      if (!made.length) continue;
      collections.push({kind: 'collection', id, title: row.title, hideTitle: false, backdropImageUrl: '', pinToTop: false, viewMode: 'TABBED_GRID', showAllTab: false, focusGlowEnabled: true, ...(above ? {after: above} : {}),
        folders: made.map(({list, at}) => ({id: `${id}-${list.id.slice(7)}`, title: list.title, shape: 'LANDSCAPE', hideTitle: false, coverImageUrl: list.cover ?? '', coverEmoji: '', sources: [{name: list.title, type: 'all', genre: 'None', baseType: 'all', catalogId: at}]}))});
      for (const {catalog} of made) sources.set(`${catalog.id}/${catalog.type}`, catalog);
    } else if (picked && row.on) {
      // A suggested row with tabs: a collection, one tab per part. Without MDBList only its TMDB tabs come; with none left, nothing.
      // (A folder's id goes by its place among the parts, as it always did, wherever this Home put it.)
      // A folder's poster from the hub's own address (data.ts, posterOf; learned:D-PX-1); with no address known, none, and its name shows.
      const parts = tilesOf(picked.parts.map((item, n) => ({...item, n, id: partId(item.part), was: item.title})), row.tiles).filter(({part, hidden}) => !hidden && (lists || !('mdblist' in part))).map(({title, part, cover, n, was}) => ({title, cover, n, catalog: {...partOf(part, `${picked.title}: ${was}`, limit), ...mixedBy(row.shuffle)} as Catalog}));
      if (!parts.length) continue;
      const id = `${MINE}${row.id.replace(/[^a-z0-9-]/g, '-')}`;
      collections.push({kind: 'collection', id, title: row.title, hideTitle: false, backdropImageUrl: '', pinToTop: false, viewMode: 'TABBED_GRID', showAllTab: false, focusGlowEnabled: true, ...(above ? {after: above} : {}),
        folders: parts.map(({title, catalog, cover, n}) => ({id: `${id}-${n + 1}`, title, shape: 'POSTER', hideTitle: !!(cover && art), coverImageUrl: cover && art ? `${art}${cover}` : '', coverEmoji: '', sources: [{name: catalog.name, type: catalog.type, genre: 'None', baseType: catalog.type, catalogId: catalog.id}]}))});
      for (const {catalog} of parts) sources.set(`${catalog.id}/${catalog.type}`, {...catalog, enabled: true, showInHome: false});
    }
  }
  return {catalogs: [...catalogs, ...[...sources.values()].filter(item => !catalogs.some(made => made.id === item.id && made.type === item.type))], collections};
}
const address = (env: Env, made: Catalogs) => `${env.AIOM_ORIGIN}/stremio/${made.uuid}/manifest.json?v=${made.v}`;
/* `art`: the hub's own address, which folder pictures are sent from (homeOf). */
interface Want {rows: Row[]; settings: Settings; trakt?: string | null; lists?: string | null; reads?: string | null; served?: Served | null; picks?: Record<string, Pick>; shelf?: Shelf[]; shares?: Shared[]; art?: string}
interface Keys {tmdb: string; mdblist: string | null}
type Wanted = ReturnType<typeof homeOf> & Record<string, unknown>;
const groupOwner = (id: string) => `#g:${id}`;
/* The AIOMetadata settings a level's choices come to. */
const looks = (settings: Settings): Record<string, unknown> => ({blurThumbs: settings.spoilers, hideUnreleasedDigital: settings.unreleased, hideUnreleasedDigitalSearch: settings.unreleased, hideUnreleasedShows: settings.unreleased, hideUnreleasedShowsSearch: settings.unreleased});
// Search answers nothing unless the setup names a language and TMDB as the engine for shows too (seen on staging).
/* A search is TMDB's, by title and by person. AIOMetadata asks every engine not said to be off, and an answer waits for all of them
   (4.2.3, jellyfin searchAcross): its two anime ones mix in titles nowhere near what was typed, and TMDB finds anime by name itself.
   Off is said by engine, so the anime ones are named first. What someone chose themselves is theirs (searchOf). */
const SEARCH_SETUP = {language: 'en-US', search: {enabled: true, providers: {movie: 'tmdb.search', series: 'tmdb.search', anime_series: 'mal.search.series', anime_movie: 'mal.search.movie'}, engineEnabled: {'tmdb.search': true, 'mal.search.series': false, 'mal.search.movie': false, 'tvdb.collections.search': false}}};
type Search = {providers?: Record<string, string>; engineEnabled?: Record<string, boolean>; [key: string]: unknown};
const searchOf = (kept?: Search): Search => !kept?.providers ? SEARCH_SETUP.search : kept.providers.anime_series || kept.providers.anime_movie ? kept : {...kept, providers: {...SEARCH_SETUP.search.providers, ...kept.providers}, engineEnabled: {...SEARCH_SETUP.search.engineEnabled, ...kept.engineEnabled}};
// A content limit, as the age rating AIOMetadata keeps a setup to.
const RATING: Record<string, string> = {kids: 'PG', teen: 'PG-13'};
// Better Posters (btttr.cc) draws the rating onto the poster. This is its standard style, the same address for everyone; Plain is the opt-out.
// (There is no fallback: while btttr.cc does not answer, posters do not show.)
const BETTER = 'https://btttr.cc/poster/imdb/poster-default/{imdb_id}.jpg';
// With the age badge on, Better Posters' /poster-a/ adds the age rating (PG-13, TV-MA) to the corner. The rating stays Average (no rs).
const art = (settings: Settings, pattern: string = settings.ageBadge ? BETTER.replace('/poster/', '/poster-a/') : BETTER) => settings.posters === 'better' ? {posterRatingProvider: 'custom', customPosterUrlPattern: pattern, usePosterProxy: true, enableRatingPostersForLibrary: true} : {posterRatingProvider: 'none', customPosterUrlPattern: '', usePosterProxy: false, enableRatingPostersForLibrary: false};
// `$trakt` was the person's Trakt connection on AIOMetadata (a Token ID they pasted in): no longer kept or sent, so always null,
// kept in the shape so every setup stays as it was. Hiding is Watched titles Left out everywhere alone (src/data.ts, watchedTitles: a switch saved as true is that too); the
// rows that suggest leave out what they have seen by the hub's own rule either way (seen.ts), and Shown everywhere hides nothing here.
// `served` is their rows address on the hub; when the hub reads their Trakt, AIOMetadata has no Trakt at all.
// `$lists` is the person's own MDBList key. With it, what they play is recorded to their MDBList and can be hidden from rows;
// without it nothing is recorded anywhere (the hub's shared key is one account, so it is never used for that).
// `$reads` is their MDBList key kept while progress is Here: it only reads their lists, and records and hides nothing.
const everywhere = (settings: Settings) => watchedTitles(settings) === 'everywhere';
const wantedOf = (want: Want, keys: Keys, limit: Limit = 'all'): Wanted => ({...homeOf(want.rows, !!(keys.mdblist || want.lists || want.reads), !!want.trakt, want.served ?? null, limit, want.picks, offOf(want.settings), want.shelf, want.shares, want.art), ...looks(want.settings), ...art(want.settings), hideWatchedTrakt: !!want.trakt && everywhere(want.settings), $trakt: want.trakt ?? null,
  // A save (a favourite, the heart in some apps) is, to AIOMetadata, a watchlist add on every account its setup holds a key for,
  // and its saved list is read from there. One rule for everyone, MDBList sync: on (`lists`, a key of their own), ['mdblist'], so
  // their server passes each save and un-save on to their own MDBList watchlist and reads their saves from it ("What you do in
  // your apps reaches MDBList"). Off, ['server']: saves stay on their own server and reach no account, never the hub's shared
  // MDBList key. Trakt is the hub's to tell (front.ts, hearted), with Trakt sync on; "Sync my watchlist too"
  // (hearts.ts) writes the other way, onto their server, and with MDBList sync on their server passes those on too.
  jellyfinWatchlistServices: want.lists ? ['mdblist'] : ['server'],
  playbackReporting: !!want.lists, mdblistWatchTracking: !!want.lists, hideWatchedMdblist: !!want.lists && everywhere(want.settings), $lists: want.lists ?? null, ...(want.reads ? {$reads: want.reads} : {})});
const LATER = 'AIOMetadata didn’t answer, so Home in people’s apps wasn’t updated. The hub tries again on your next change.';

/* Everything the hub keeps in the vault, read in one go: a sync touches many records, and a Worker may only ask the database so often. */
type Vault = Map<string, string>;
const vaultFrom = (rows: unknown[]): Vault => new Map((rows as {owner: string; kind: string; value: string}[]).map(row => [`${row.owner}/${row.kind}`, row.value]));
const held = <T>(env: Env, vault: Vault, hub: string, owner: string, kind: string) => unseal<T>(env, `${hub}/${owner}/${kind}`, vault.get(`${owner}/${kind}`));
/* What each catalog of a setup was sent as, together with the settings that change what any catalog holds (posters, limits, hiding
   what was watched). A preview of a row is reused while its fingerprint is the same. The player sign-in fields and the blurring of
   episode pictures change no row's posters, so they are left out. */
async function shapeOf(wanted: Wanted): Promise<Record<string, string>> {
  const {catalogs, collections: _, ...rest} = wanted, looks = JSON.stringify(Object.entries(rest).filter(([key]) => !key.startsWith('jellyfin') && key !== 'blurThumbs'));
  return Object.fromEntries(await Promise.all(catalogs.map(async item => [`${item.type}/${item.id}`, (await sha(`${looks}\n${JSON.stringify(item)}`)).slice(0, 16)] as const)));
}
// How many AIOMetadata setups one sync works on at once, all kinds together. Each is a read then a write; AIOMetadata is shared,
// so this stays small.
const AIOM_AT_ONCE = 2;
/* ---------- moving to another server: make, check, switch, then remove ---------- */
/* A move never takes anything away first. The new setup is made on the new server under a claim of its own (`create-<kind>`,
   `<owner>@<host>`) and kept as `<kind>-new` until it is checked; then one batch switches to it, and the old one is left behind
   (`left:<id>`, under the same owner) to be removed by the cron (leaving, below), once a day for LEAVE_FOR, then once a week until its
   server confirms it gone (a person's own only once their history is seen on the new one: history.ts, verify). So a server that
   does not answer never stops a move, and at every moment between two calls each person has a setup and a sign-in that work: the
   old ones until the switch, the new ones after. What was made and not yet switched to is always in the vault, never unknown.
   The same happens when a server lost a setup (its load says 401 or 404 twice, LOST_AGAIN apart): it is made again there. */
/* `hold`: kept while the person's history is not yet seen on their new setup (history.ts, verify: which lets it go, `since` then counting
   from that moment); `read`: its history taken into the copy since the switch. `late`: when it was first still there after LEAVE_FOR (tried
   weekly from then: leaving). `gaveUp`: from before 8 Dec, when one still there after LEAVE_FOR was given up on and its password dropped;
   with no password it can't be tried, and goes LEAVE_FOR after. */
export interface Left {uuid: string; password: string; at: string; kind: string; since: number; next: number; tries: number; gaveUp?: number; late?: number; hold?: boolean; read?: boolean}
/* `history`: their history taken along to the new setup (history.ts): sent there as a job and waited for (`page`: the session it was sent
   with, `since`: when), done, or none (not wanted, nothing to send, refused, no answer HISTORY_TRIES times, failed, or not done in
   HISTORY_WAIT). `tries`: passes the new server did not answer the sending in. `fromKept`: what was sent is the copy kept here. `read`: the
   old setup's history was read into the copy here, so the setup left behind need not be read again (history.ts, verify). */
interface Moving {password: string; at: string; made?: Catalogs; history?: 'sent' | 'done' | 'none'; page?: string; since?: number; tries?: number; fromKept?: boolean; read?: boolean}
export const LEFT = 'left:', LEAVE_FOR = 30 * 86_400, LATE_EVERY = 7 * 86_400;
// Every kind that begins with LEFT lies from LEFT up to this (':' and ';' are next to each other).
const LEFT_TO = 'left;';
const NEW = '-new', LEAVE_AFTER = 600, LOST_AGAIN = 600, CARRY_WAIT = 5000, AT_ONCE_WAIT = 8000, HISTORY_WAIT = 1800, HISTORY_TRIES = 3;
const hostOf = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
// Left behind, to be removed by the cron: not before LEAVE_AFTER, so another running copy still using it for a moment (front.ts, REMEMBER) is not cut off.
// `hold`: a person's own, left at a switch: kept until their history is seen on the new one (history.ts, verify), which lets it go.
// `read`: its history already read into the copy at the switch.
const leftOf = (env: Env, hub: string, owner: string, setup: {uuid: string; password: string; at: string}, kind: string, time = now(), hold = false, read = false) =>
  putSecret(env, hub, owner, `${LEFT}${setup.uuid}`, {uuid: setup.uuid, password: setup.password, at: setup.at, kind, since: time, next: time + LEAVE_AFTER, tries: 0, ...(hold ? {hold} : {}), ...(hold && read ? {read} : {})} satisfies Left);
/* ---------- Home: each setup kept ready on the other listed AIOMetadata servers (docs/dev/failover.md, Home) ---------- */
/* A setup kept ready on another listed Home server, under its owner: `<kind>@<host>` (a person's own, `aiom@<host>`, made by the cron:
   homesReady, below; the hub's or a group's, `catalogs@<host>`, kept only when a switch leaves one there). One without a uuid is being made. */
export const READY_HOME = '@';
const readyKind = (kind: string, url: string) => `${kind}${READY_HOME}${hostOf(url)}`;
/* The other Home servers a hub lists, in order, never the one in use. */
const homesOf = (data: HubData, origin = '') => (data.homesAlso ?? []).map(one => one.url).filter(url => !!url && url !== origin);
/* The people whose setup on a listed Home server is behind the one in use (by hub and person: the servers' addresses; `at`, from when).
   Written by the sync as it saves their setup in use (syncFronts) and when a server is added (api.ts, setHomes); caught up by the cron. */
export const HOME_BEHIND = 'home-behind';
const behindRow = (env: Env, hub: string, person: string, urls: string[]) => urls.length
  ? env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items, at = min(rows_cache.at, excluded.at)').bind(hub, person, HOME_BEHIND, now(), JSON.stringify(urls))
  : env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, HOME_BEHIND);
/* A setup the hub no longer uses on a server: kept ready there while the server is listed (a person's own marked `unread` when its history
   was not read at the switch: history.ts, verify reads it), else left behind to be removed by the cron (left:; a person's own `hold`: kept
   until their history is seen on the new one, as at a switch, which owes it; or until it is read, when it is unread). [owner, kind, value]
   to write, under `hub/owner/kind`. */
const setAside = (owner: string, kind: string, setup: Catalogs & {at: string}, also: string[], time: number, unread: boolean, hold = unread): [string, string, unknown] => {
  const {fill: _, unread: _u, since: _s, ...kept} = setup, player = kind === PLAYER, since = setup.unread ? setup.since ?? time : time;
  return also.includes(setup.at) ? [owner, readyKind(kind, setup.at), {...kept, ...(player && unread ? {unread: true, since} : {})}]
    : [owner, `${LEFT}${setup.uuid}`, {uuid: setup.uuid, password: setup.password, at: setup.at, kind, since: time, next: time + LEAVE_AFTER, tries: 0, ...(player && hold ? {hold: true} : {}), ...(player && hold && !unread ? {read: true} : {})} satisfies Left];
};
const sealedRows = async (env: Env, hub: string, rows: [string, string, unknown][]) => Promise.all(rows.map(async ([owner, kind, value]) => [owner, kind, await seal(env, `${hub}/${owner}/${kind}`, value)] as [string, string, string]));
const writeRows = (env: Env, hub: string, rows: [string, string, string][]) => env.DB.prepare("INSERT INTO secrets (hub, owner, kind, value) SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]') FROM json_each(?2) WHERE true ON CONFLICT (hub, owner, kind) DO UPDATE SET value = excluded.value").bind(hub, JSON.stringify(rows));
/* The switch to setups kept ready on the server now in use: for each owner, the one kept there becomes theirs (`kind`), a person's sign-in
   with it (VIA: their name and app password, as before, at the new setup); the one they leave is set aside (above). For a person, their kept
   copies are told the new setup is theirs (they hold no address), their places brought level there (level.ts), their history owed to it until
   it is seen there (history.ts) and sent there behind (`fill`: filled, below). The hub's own records only, no call: about eight statements
   however many switch. What answers: the writes, and the vault's new entries (sealed), to be put in the vault read at the start. */
interface Switch {owner: string; kind: string; was: Catalogs; sealedWas: string; to: Catalogs; via?: {user: string; pass: string}}
async function switching(env: Env, hub: string, origin: string, also: string[], all: Switch[], time = now()) {
  const rows: [string, string, unknown][] = [], gone: [string, string][] = [], players: string[] = [];
  for (const one of all) {
    const player = one.kind === PLAYER;
    rows.push([one.owner, one.kind, one.to]);
    if (player && one.via) rows.push([one.owner, VIA, {...one.via, base: `${origin}${MOUNT}/${one.to.uuid}`}]);
    // (One its server lost holds nothing to keep or remove.)
    if (!one.was.lost) rows.push(setAside(one.owner, one.kind, {...one.was, at: one.was.at ?? origin}, also, time, player, player));
    gone.push([one.owner, readyKind(one.kind, origin)]);
    // (With it, the sign-in the apps' requests made there while it stood in: front.ts, readyFor. Theirs there is made anew.)
    if (player) {players.push(one.owner); gone.push([one.owner, readyKind(VIA, origin)]);}
  }
  const sealed = await sealedRows(env, hub, rows);
  const moved = all.filter(one => one.kind === PLAYER).map(one => [one.owner, one.sealedWas.slice(3, 19), sealed.find(([owner, kind]) => owner === one.owner && kind === PLAYER)![2].slice(3, 19)]);
  const pairs = `(SELECT json_extract(value, '$[0]') AS person, json_extract(value, '$[1]') AS was, json_extract(value, '$[2]') AS now FROM json_each(?2)) AS j`;
  const writes = [writeRows(env, hub, sealed),
    env.DB.prepare("DELETE FROM secrets WHERE hub = ?1 AND (owner, kind) IN (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?2))").bind(hub, JSON.stringify(gone)),
    ...(players.length ? [
      // (`person IN`: by the key, those people's copies alone, never the hub's every one.)
      env.DB.prepare(`UPDATE kept SET setup = j.now FROM ${pairs} WHERE kept.hub = ?1 AND kept.person IN (SELECT json_extract(value, '$[0]') FROM json_each(?2)) AND kept.person = j.person AND kept.setup = j.was`).bind(hub, JSON.stringify(moved)),
      env.DB.prepare(`UPDATE kept_people SET setup = j.now FROM ${pairs} WHERE kept_people.hub = ?1 AND kept_people.person = j.person AND kept_people.setup = j.was`).bind(hub, JSON.stringify(moved)),
      env.DB.prepare("UPDATE OR REPLACE sent SET play = 'x:' || play, item = NULL WHERE hub = ?1 AND person IN (SELECT value FROM json_each(?2)) AND place = 'here' AND play NOT LIKE 'u:%' AND play NOT LIKE 'x:%'").bind(hub, JSON.stringify(players)),
      startAll(env, hub, players, 'move'), switchedAll(env, hub, players, 'none', time * 1000)] : [])];
  return {writes, sealed, gone};
}
/* The vault read at the start, told what a switch wrote. */
const switched = (vault: Vault, done: {sealed: [string, string, string][]; gone: [string, string][]}) => {
  for (const [owner, kind] of done.gone) vault.delete(`${owner}/${kind}`);
  for (const [owner, kind, value] of done.sealed) vault.set(`${owner}/${kind}`, value);
};
/* Everyone kept ready on the server now in use, in step there (as their setup in use was last sent), switched at once, in one batch
   (switching): Use this one now on a listed Home server, before the sync goes on. One whose setup kept there is behind is switched by their
   own sync once their settings are there (syncHome); one with none there, or a move already under way, moves as ever (moveHome). */
async function takeUp(env: Env, vault: Vault, hub: string, origin: string, also: string[]): Promise<number> {
  const host = `${READY_HOME}${hostOf(origin)}`, all: Switch[] = [];
  for (const name of vault.keys()) {
    const cut = name.indexOf('/'), owner = name.slice(0, cut), kind = name.slice(cut + 1, -host.length);
    if (!name.endsWith(host) || (kind !== PLAYER && kind !== 'catalogs') || vault.has(`${owner}/${kind}${NEW}`)) continue;
    const was = await held<Catalogs>(env, vault, hub, owner, kind), ready = await held<Catalogs>(env, vault, hub, owner, `${kind}${host}`);
    if (!was?.uuid || (was.at ?? origin) === origin || !ready?.uuid || ready.sent !== was.sent) continue;
    const via = kind === PLAYER ? await held<{user: string; pass: string}>(env, vault, hub, owner, VIA) : null, {unread: _u, since: _s, ...to} = ready;
    all.push({owner, kind, was, sealedWas: vault.get(`${owner}/${kind}`)!, to: {...to, ...(kind === PLAYER ? {fill: {from: was.at}} : {})}, ...(via ? {via: {user: via.user, pass: via.pass}} : {})});
  }
  if (!all.length) return 0;
  const done = await switching(env, hub, origin, also, all);
  await env.DB.batch(done.writes); switched(vault, done);
  return all.length;
}
const MOVING = 'Moving everyone to the new Home server. The old one stays live for each person until theirs is ready.';
const FILLING = 'Bringing everyone’s history to the new AIOMetadata server.', FILL_LATER = 'The new AIOMetadata server did not answer, so some people’s history is not there yet. It will be tried again on your next change.';
const MOVE_LATER = 'The new Home server didn’t answer, so the old one is still live for some people. The hub tries again on your next change.';
/* A setup's own fields with what the hub owns written over them: its rows and collections, its settings, the keys. Everything else
   (a hand edit in Advanced) is left as found. `had`: the charts the hub put in it before. What it now holds of the hub's charts. */
function ours(stored: Stored & {catalogs?: Catalog[]; collections?: {id: string}[]; apiKeys?: Record<string, string>}, rest: Record<string, unknown>, apiKeys: Record<string, string>, had: string[] = []) {
  const own = new Set([...Object.values(TMDB_ROW).map(item => `${item.id}/${item.type}`), ...had]), folders = new Set([...COLLECTIONS.values()].map(item => item.id));
  const {catalogs, collections, ...settings} = rest, charts = (catalogs as Catalog[]).filter(item => item.id.startsWith('flixpatrol.')).map(item => `${item.id}/${item.type}`);
  // A chart the hub sends replaces one of the same made by hand, rather than sitting beside it.
  for (const chart of charts) own.add(chart);
  Object.assign(stored, settings); stored.language ??= SEARCH_SETUP.language;
  // Titles without a rating are left out only for the Kids limit; any other limit lets them back in (AIOMetadata's default).
  if (!('allowUnratedContent' in settings) && stored.allowUnratedContent === false) delete stored.allowUnratedContent;
  stored.search = searchOf(stored.search as Search | undefined);
  // Every catalog and collection of the kinds the hub makes is the hub's: what the site no longer has goes.
  stored.catalogs = [...catalogs as Catalog[], ...(stored.catalogs ?? []).filter(item => !own.has(`${item.id}/${item.type}`) && !/^(mdblist|letterboxd|trakt)\./.test(item.id) && !/^tmdb\.(collection|list)\./.test(item.id) && !/^tmdb\.discover\..*\.aiohub$/.test(item.id) && !CUSTOM.test(item.id))];
  stored.collections = [...collections as {id: string}[], ...(stored.collections ?? []).filter(item => !folders.has(item.id) && !item.id.startsWith(MINE))];
  const others = {...(stored.apiKeys ?? {})}; delete others.mdblist; delete others.traktTokenId;
  stored.apiKeys = {...others, ...apiKeys};
  return charts;
}
// What syncHome answers: the setup's address and what is kept of it, and for a person's own setup just switched to, the sign-in kept with it.
type Homed = {address: string; made: Catalogs; via?: {user: string; pass: string; base: string; auth: string}} | {message: string; more?: boolean};
/* One Home setup on AIOMetadata: the hub's, or a group's or a person's own when theirs differs. Made once per owner, then kept in step.
   `jf`: a person's id as their apps know it, for the sign-in that checks a setup a move made. `also`: the other Home servers listed (a setup
   the hub leaves on one is kept ready there). */
async function syncHome(env: Env, vault: Vault, hub: string, owner: string, wanted: Wanted, keys: Keys, budget: Budget, kind = 'catalogs', keep: Record<string, unknown> = {}, jf = '', also: string[] = []): Promise<Homed> {
  const {$trakt, $lists, $reads, ...rest} = wanted as Wanted & {$trakt?: string | null; $lists?: string | null; $reads?: string | null};
  const apiKeys = {tmdb: keys.tmdb, ...($lists || $reads || keys.mdblist ? {mdblist: ($lists || $reads || keys.mdblist) as string} : {}), ...($trakt ? {traktTokenId: $trakt} : {})}, sent = await sha(JSON.stringify([apiKeys, wanted]));
  let made = await held<Catalogs>(env, vault, hub, owner, kind);
  const sending = {apiKeys, rest, wanted, sent, keep, jf}, origin = env.AIOM_ORIGIN!;
  let moving = await held<Moving>(env, vault, hub, owner, `${kind}${NEW}`);
  // One being made on a server the hub has since left again: it goes as any old one does (kept ready there while that is listed), and its
  // claim with it.
  if (moving && moving.at !== origin) {
    const aside = moving.made ? await sealedRows(env, hub, [setAside(owner, kind, moving.made as Catalogs & {at: string}, also, now(), false)]) : [];
    await env.DB.batch([...(aside.length ? [writeRows(env, hub, aside)] : []), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, `${kind}${NEW}`),
      env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target = ?').bind(hub, `create-${kind}`, `${owner}@${hostOf(moving.at)}`)]);
    vault.delete(`${owner}/${kind}${NEW}`); for (const [who, what, value] of aside) vault.set(`${who}/${what}`, value); moving = null;
  }
  // The hub moved to a listed Home server (Use this one now) where this setup is kept ready but behind: its settings are sent there first (a
  // read and a write), then it is switched to as the rest were (switching; takeUp switched those in step at the start of the sync). Its
  // server no longer holding it, it is made there as on any move.
  const ready = made && (made.at ?? origin) !== origin && !moving ? await held<Catalogs>(env, vault, hub, owner, readyKind(kind, origin)) : null;
  if (made && ready?.uuid) {
    if ((budget.left -= 2) < 0) return {message: MOVING, more: true};
    const read = await fetch(`${origin}/api/config/load/${ready.uuid}`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({password: ready.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
    if (read?.status === 401 || read?.status === 404) {
      await env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, readyKind(kind, origin)).run();
      vault.delete(`${owner}/${readyKind(kind, origin)}`); budget.left += 1;
    } else {
      const stored = read?.status === 200 ? ((await read.json().catch(() => null)) as {config?: Stored & {catalogs?: Catalog[]; collections?: {id: string}[]; apiKeys?: Record<string, string>; configVersion?: number}} | null)?.config : null;
      if (!stored) return {message: MOVE_LATER};
      const charts = ours(stored, rest, apiKeys, ready.charts);
      const write = await fetch(`${origin}/api/config/update/${ready.uuid}`, {method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({config: stored, password: ready.password, baseVersion: stored.configVersion}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
      if (write?.status !== 200) return {message: MOVE_LATER};
      budget.wrote++;
      const player = kind === PLAYER, {unread: _u, since: _s, ...kept} = ready, to: Catalogs = {...kept, v: now() <= ready.v ? ready.v + 1 : now(), sent, shape: await shapeOf(wanted), charts, ...keep, ...(player ? {fill: {from: made.at}} : {})};
      const via = player ? {user: String(wanted.jellyfinUserName ?? ''), pass: String(keep.client ?? '')} : undefined;
      const done = await switching(env, hub, origin, also, [{owner, kind, was: made, sealedWas: vault.get(`${owner}/${kind}`) ?? '', to, ...(via ? {via} : {})}]);
      await env.DB.batch(done.writes); switched(vault, done);
      return {address: address(env, to), made: to, ...(via ? {via: {...via, base: `${origin}${MOUNT}/${to.uuid}`, auth: ''}} : {})};
    }
  }
  // The hub moved to another AIOMetadata server, or one is being made again here: made there first (moveHome).
  if (made && ((made.at ?? origin) !== origin || moving)) return await moveHome(env, vault, hub, owner, kind, made, moving, sending, budget, also);
  if (made?.sent === sent) return {address: address(env, made), made};
  // A Worker may only make so many calls for one request. What does not fit is done on the next pass, which the site asks for.
  if ((budget.left -= 2) < 0) return {message: 'Still bringing everyone’s Home in step.', more: true};
  if (!made) {
    const claim = await env.DB.prepare("INSERT INTO ops (hub, kind, target, state, created, updated) VALUES (?, ?, ?, 'requested', ?, ?) ON CONFLICT DO NOTHING").bind(hub, `create-${kind}`, owner, now(), now()).run();
    if (!claim.meta.changes) return await claimedLately(env, hub, `create-${kind}`, owner) ? {message: '', more: true} : {message: STUCK.message!};
    const password = newToken('c');
    await (await putSecret(env, hub, owner, `${kind}-pending`, {password})).run();
    const answer = await fetch(`${origin}/api/config/save`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({config: {apiKeys, ...SEARCH_SETUP, ...rest}, password})}).catch(() => null);
    if (!answer) return {message: STUCK.message!};
    const body = await answer.json().catch(() => null) as {userUUID?: string} | null;
    if (answer.status !== 200 || !body?.userUUID) {
      if (answer.status < 400 || answer.status >= 500) return {message: STUCK.message!};
      // Refused outright: nothing was created, so the claim is released and it can be tried again.
      await env.DB.batch([env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target = ?').bind(hub, `create-${kind}`, owner), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, `${kind}-pending`)]);
      return {message: 'AIOMetadata refused the Home setup. Check the TMDB and MDBList keys under Hub, Home.'};
    }
    made = {uuid: body.userUUID, password, v: now(), sent, at: origin, shape: await shapeOf(wanted), charts: (rest.catalogs as Catalog[]).filter(item => item.id.startsWith('flixpatrol.')).map(item => `${item.id}/${item.type}`), ...keep};
    budget.wrote++;
    await env.DB.batch([await putSecret(env, hub, owner, kind, made), ...(kind === PLAYER ? saved(env, hub, owner) : []), env.DB.prepare("UPDATE ops SET state = 'done', updated = ? WHERE hub = ? AND kind = ? AND target = ?").bind(now(), hub, `create-${kind}`, owner), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, `${kind}-pending`)]);
    return {address: address(env, made), made};
  }
  // Read, change only what the hub owns (its rows, its collections, its settings, the keys), write back against the version that was read.
  const read = await fetch(`${origin}/api/config/load/${made.uuid}`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({password: made.password})}).catch(() => null);
  // Their server no longer holds it (401 or 404): once is noted; again LOST_AGAIN later, it is made again there, as a move would.
  if ((read?.status === 401 || read?.status === 404) && made.lost && now() - made.lost >= LOST_AGAIN) {budget.left += 1; return await moveHome(env, vault, hub, owner, kind, made, null, sending, budget, also);}
  if ((read?.status === 401 || read?.status === 404) && !made.lost) await (await putSecret(env, hub, owner, kind, {...made, lost: now()})).run();
  const stored = read?.status === 200 ? ((await read.json().catch(() => null)) as {config?: Stored & {catalogs?: Catalog[]; collections?: {id: string}[]; apiKeys?: Record<string, string>; configVersion?: number}} | null)?.config : null;
  if (!stored) return {message: LATER};
  const charts = ours(stored, rest, apiKeys, made.charts);
  const write = await fetch(`${origin}/api/config/update/${made.uuid}`, {method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({config: stored, password: made.password, baseVersion: stored.configVersion})}).catch(() => null);
  if (write?.status !== 200) return {message: LATER};
  budget.wrote++;
  const {lost: _, ...still} = made;
  made = {...still, v: now() <= made.v ? made.v + 1 : now(), sent, shape: await shapeOf(wanted), charts, ...keep};
  // (With it, so nothing their server says by the old one is kept under the new: kept.ts.)
  await env.DB.batch([await putSecret(env, hub, owner, kind, made), ...(kind === PLAYER ? saved(env, hub, owner) : [])]);
  return {address: address(env, made), made};
}
/* The new setup for a move: made (two calls, the old one read for what to carry and the new one made), then checked (one call), then
   switched to. Each step is written before the next call, so a pass that stops after any call leaves a state the next one carries on
   from, and nobody without a setup or sign-in. */
async function moveHome(env: Env, vault: Vault, hub: string, owner: string, kind: string, made: Catalogs, moving: Moving | null, sending: {apiKeys: Record<string, string>; rest: Record<string, unknown>; wanted: Wanted; sent: string; keep: Record<string, unknown>; jf: string}, budget: Budget, also: string[] = []): Promise<Homed> {
  const origin = env.AIOM_ORIGIN!, op = `create-${kind}`, target = `${owner}@${hostOf(origin)}`, player = kind === PLAYER, {apiKeys, rest, wanted, sent, keep} = sending;
  let next = moving;
  if (!next?.made) {
    if (budget.left < 1) {budget.left--; return {message: MOVING, more: true};}
    // (The make is taken from the pass's calls now, before anything is waited for: other setups go on meanwhile, the AIOStreams step and
    // everyone's own beside the hub's Home, and each must see what is left. Given back if it is not made.)
    budget.left -= 1;
    const claim = await env.DB.prepare("INSERT INTO ops (hub, kind, target, state, created, updated) VALUES (?, ?, ?, 'requested', ?, ?) ON CONFLICT DO NOTHING").bind(hub, op, target, now(), now()).run();
    if (!claim.meta.changes) {
      if (await claimedLately(env, hub, op, target)) {budget.left += 1; return {message: '', more: true};}
      // A make that never heard back: its claim is let go after LOST_AGAIN, and it is made again (the first may be left there, unknown,
      // with nobody signed in to it).
      const freed = await env.DB.prepare("UPDATE ops SET created = ?4, updated = ?4 WHERE hub = ?1 AND kind = ?2 AND target = ?3 AND state = 'requested' AND created <= ?4 - ?5").bind(hub, op, target, now(), LOST_AGAIN).run();
      if (!freed.meta.changes) {budget.left += 1; return {message: MOVING};}
    }
    if (!next) {next = {password: newToken('c'), at: origin}; await (await putSecret(env, hub, owner, `${kind}${NEW}`, next)).run();}
    // What the hub does not own of the old setup comes along, while its server answers; otherwise it is made from the hub's own fields,
    // as it is with one call left in the pass, so a pass never ends having done nothing.
    const carry = !!made.at && made.at !== origin && budget.left >= 1; budget.left -= carry ? 1 : 0;
    const old = carry ? await fetch(`${made.at}/api/config/load/${made.uuid}`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({password: made.password}), signal: AbortSignal.timeout(CARRY_WAIT)}).catch(() => null) : null;
    const carried = old?.status === 200 ? ((await old.json().catch(() => null)) as {config?: Stored & {configVersion?: number}} | null)?.config ?? null : null;
    let config: Record<string, unknown> = {apiKeys, ...SEARCH_SETUP, ...rest}, charts = (rest.catalogs as Catalog[]).filter(item => item.id.startsWith('flixpatrol.')).map(item => `${item.id}/${item.type}`);
    if (carried) {delete carried.configVersion; charts = ours(carried, rest, apiKeys, made.charts); config = carried;}
    const answer = await fetch(`${origin}/api/config/save`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({config, password: next.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT * 2)}).catch(() => null);
    // No answer: it may or may not be there. The claim stays, and is let go after LOST_AGAIN.
    if (!answer) return {message: MOVE_LATER};
    const body = await answer.json().catch(() => null) as {userUUID?: string} | null;
    if (answer.status !== 200 || !body?.userUUID) {
      if (answer.status < 400 || answer.status >= 500 || answer.status === 429) {if (answer.status === 429) await env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target = ?').bind(hub, op, target).run(); return {message: MOVE_LATER};}
      await env.DB.batch([env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target = ?').bind(hub, op, target), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, `${kind}${NEW}`)]);
      vault.delete(`${owner}/${kind}${NEW}`);
      return {message: 'The new AIOMetadata server refused a Home setup, so everyone stays on the old one. It will be tried again on your next change.'};
    }
    next = {...next, made: {uuid: body.userUUID, password: next.password, v: now(), sent, at: origin, shape: await shapeOf(wanted), charts, ...keep}};
    budget.wrote++;
    await (await putSecret(env, hub, owner, `${kind}${NEW}`, next)).run();
  }
  // A person's history comes along (history.ts), MDBList sync or not (their MDBList brings back their watched marks, not their paused spots,
  // saves, drops or ratings): what the old setup holds, or the copy kept here when the old one cannot be read (its server silent, or the
  // setup lost there). The switch waits until the new server has taken it in, so nobody lands on an empty history; refused, failed, or not
  // done in HISTORY_WAIT, it goes ahead without, as before. Bringing their places level after the switch (level.ts) adds what was watched
  // since, either way.
  if (player && !next.history) {
    const readable = !!made.at && made.at !== origin && !made.lost, need = readable ? 4 : 2;
    // (Taken from the pass's calls before the first is made, as others in the pass go on meanwhile; what was not needed is given back.)
    if (budget.left < need) {budget.left--; return {message: MOVING, more: true};}
    budget.left -= need;
    // What the old setup holds goes into the copy here first (put together with it, never in place of it), and that is what is sent: so
    // an old setup that answers with less than the copy still leaves the new one with all of it.
    const old = readable ? await exported(made.at!, made, CARRY_WAIT) : null, kept = old instanceof Uint8Array ? await keeping(env, hub, owner, old, now(), undefined, 'old') : null;
    if (kept) await kept.write.run();
    const file = kept?.bytes.length ? kept.bytes : await keptFile(env, hub, owner);
    const went = file ? await sendHistory(origin, next.made!, file) : (budget.left += 2, 'refused' as const);
    // No answer, or too busy: tried again on a later pass (the cron's, if no page asks), a few times however far apart they come.
    if (kept) next = {...next, read: true};
    if (went === 'later' && (next.tries ?? 0) < HISTORY_TRIES - 1) {await (await putSecret(env, hub, owner, `${kind}${NEW}`, {...next, tries: (next.tries ?? 0) + 1})).run(); return {message: MOVE_LATER};}
    next = typeof went === 'object' ? {...next, history: 'sent', page: went.page, since: now(), fromKept: !(old instanceof Uint8Array)} : {...next, history: 'none'};
    await (await putSecret(env, hub, owner, `${kind}${NEW}`, next)).run();
  }
  // (Most are done at once: asked straight after it was sent, so the switch can come in the same pass.)
  if (player && next.history === 'sent') {
    if ((budget.left -= 1) < 0) return {message: MOVING, more: true};
    const state = await sentState(origin, next.made!, next.page!);
    if ((state === 'running' || state === 'later') && now() - next.since! < HISTORY_WAIT) return {message: MOVING, more: true};
    const {page: _page, ...was} = next; next = {...was, history: state === 'done' ? 'done' : 'none'};
    await (await putSecret(env, hub, owner, `${kind}${NEW}`, next)).run();
  }
  // Checked before anything switches: a person's own by signing in as them (the sign-in their apps then use, so no app is turned away
  // after the switch), any other by reading it back.
  if ((budget.left -= 1) < 0) return {message: MOVING, more: true};
  const fresh = next.made!, user = String(wanted.jellyfinUserName ?? ''), pass = String(keep.client ?? '');
  const check = await (player ? fetch(`${origin}${MOUNT}/${fresh.uuid}/Users/AuthenticateByName`, {method: 'POST', headers: {...JSON_HEADERS, authorization: `MediaBrowser Client="AIOHub", Device="AIOHub", DeviceId="hub-${sending.jf}", Version="1"`}, body: JSON.stringify({Username: user, Pw: pass}), signal: AbortSignal.timeout(AT_ONCE_WAIT)})
    : fetch(`${origin}/api/config/load/${fresh.uuid}`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({password: fresh.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT)})).catch(() => null);
  // Not held there after all: it goes as any old one does (a 404 is done at once), and it is made again on the next pass.
  if (check?.status === 401 || check?.status === 404) {
    await env.DB.batch([await leftOf(env, hub, owner, fresh as Catalogs & {at: string}, kind), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, `${kind}${NEW}`), env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target = ?').bind(hub, op, target)]);
    vault.delete(`${owner}/${kind}${NEW}`);
    return {message: MOVE_LATER};
  }
  const auth = check?.status === 200 ? await check.text() : '';
  if (!auth) return {message: MOVE_LATER};
  // The switch, in one batch: the new setup and its sign-in, the old one left behind (or kept ready on its server while that is listed:
  // setAside, read already or not), the claims let go. Their kept copies are told
  // the new setup is theirs (they hold no address), so a Home is there at once on the new server too. A person's watched marks are
  // brought level on the new one (level.ts): what the hub ticked on the old is let go (kept only for their list of what was synced,
  // as x:, as an un-mark lets it go: carry.ts).
  const sealed = await seal(env, `${hub}/${owner}/${kind}`, fresh), was = (vault.get(`${owner}/${kind}`) ?? '').slice(3, 19), now_ = sealed.slice(3, 19);
  const via = player ? {user, pass, base: `${origin}${MOUNT}/${fresh.uuid}`, auth} : undefined;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO secrets (hub, owner, kind, value) VALUES (?, ?, ?, ?) ON CONFLICT (hub, owner, kind) DO UPDATE SET value = excluded.value').bind(hub, owner, kind, sealed),
    // (One its server lost is not left behind: there is nothing there to remove.)
    // (A person's own is held until their history is seen on the new one: history.ts, verify; leaving, below.)
    ...(via ? [await putSecret(env, hub, owner, VIA, via)] : []), ...(made.lost ? [] : [writeRows(env, hub, await sealedRows(env, hub, [setAside(owner, kind, {...made, at: made.at ?? origin}, also, now(), player && !next.read, player)]))]),
    env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, ?)').bind(hub, owner, `${kind}${NEW}`, `${kind}-pending`),
    env.DB.prepare('DELETE FROM ops WHERE hub = ? AND kind = ? AND target IN (?, ?)').bind(hub, op, owner, target),
    ...(player ? [env.DB.prepare('UPDATE kept SET setup = ?3 WHERE hub = ?1 AND person = ?2 AND setup = ?4').bind(hub, owner, now_, was), env.DB.prepare('UPDATE kept_people SET setup = ?3 WHERE hub = ?1 AND person = ?2 AND setup = ?4').bind(hub, owner, now_, was),
      env.DB.prepare("UPDATE OR REPLACE sent SET play = 'x:' || play, item = NULL WHERE hub = ? AND person = ? AND place = 'here' AND play NOT LIKE 'u:%' AND play NOT LIKE 'x:%'").bind(hub, owner), startLevel(env, hub, owner, 'move'),
      // Their history is owed to the new setup until it is seen there (history.ts, verify), and how the switch went is kept.
      switchedTo(env, hub, owner, next.history !== 'done' ? 'none' : next.fromKept ? 'copy' : 'old')] : []),
  ]);
  vault.set(`${owner}/${kind}`, sealed); vault.delete(`${owner}/${kind}${NEW}`);
  return {address: address(env, fresh), made: fresh, ...(via ? {via} : {})};
}
/* A person just switched to a setup kept ready (switching): their history sent there, as a move sends it before its switch (moveHome): what
   the setup they left holds read into the copy here first while its server answers (one short read; then it is marked read), and the copy
   sent as a job there and asked after until it is done, or HISTORY_WAIT has passed, or its server did not answer HISTORY_TRIES times. Then
   how it went is kept (switchedTo; their history stays owed until it is seen there: history.ts, verify). Five calls at most a pass, one
   while the job runs. What answers: a note, and whether to come back. */
async function filled(env: Env, vault: Vault, hub: string, owner: string, made: Catalogs, budget: Budget): Promise<{message?: string; more?: boolean}> {
  const origin = made.at ?? env.AIOM_ORIGIN!, save = async (fill: Fill | undefined, more: D1PreparedStatement[] = []) => {
    const {fill: _, ...rest} = made, now_ = fill ? {...rest, fill} : rest;
    // (Their kept copies are told it is the same setup, so a Home is still there at once: moveHome.)
    const sealed = await seal(env, `${hub}/${owner}/${PLAYER}`, now_), was = (vault.get(`${owner}/${PLAYER}`) ?? '').slice(3, 19), id = sealed.slice(3, 19);
    await env.DB.batch([env.DB.prepare('INSERT INTO secrets (hub, owner, kind, value) VALUES (?, ?, ?, ?) ON CONFLICT (hub, owner, kind) DO UPDATE SET value = excluded.value').bind(hub, owner, PLAYER, sealed),
      env.DB.prepare('UPDATE kept SET setup = ?3 WHERE hub = ?1 AND person = ?2 AND setup = ?4').bind(hub, owner, id, was), env.DB.prepare('UPDATE kept_people SET setup = ?3 WHERE hub = ?1 AND person = ?2 AND setup = ?4').bind(hub, owner, id, was), ...more]);
    vault.set(`${owner}/${PLAYER}`, sealed);
  };
  let fill = made.fill!;
  if (!fill.page) {
    const kind = fill.from ? readyKind(PLAYER, fill.from) : '', old = kind ? await held<Catalogs>(env, vault, hub, owner, kind) : null, readable = !!old?.uuid && !!old.unread, need = readable ? 4 : 2;
    if (budget.left < need) {budget.left--; return {message: FILLING, more: true};}
    budget.left -= need;
    const file = readable ? await exported(old!.at!, old!, CARRY_WAIT) : null, kept = file instanceof Uint8Array ? await keeping(env, hub, owner, file, now(), undefined, 'old') : null;
    if (kept) {const {unread: _u, since: _s, ...read} = old!, sealed = await sealedRows(env, hub, [[owner, kind, read]]); await env.DB.batch([kept.write, writeRows(env, hub, sealed)]); vault.set(`${owner}/${kind}`, sealed[0][2]);}
    const sending = kept?.bytes.length ? kept.bytes : await keptFile(env, hub, owner);
    const went = sending ? await sendHistory(origin, made, sending) : (budget.left += 2, 'refused' as const);
    if (went === 'later' && (fill.tries ?? 0) < HISTORY_TRIES - 1) {await save({...fill, tries: (fill.tries ?? 0) + 1}); return {message: FILL_LATER};}
    if (typeof went !== 'object') return await save(undefined, [switchedTo(env, hub, owner, 'none')]), {};
    fill = {...fill, page: went.page, since: now(), fromKept: !kept};
    await save(fill);
  }
  if ((budget.left -= 1) < 0) return {message: FILLING, more: true};
  const state = await sentState(origin, made, fill.page!);
  if ((state === 'running' || state === 'later') && now() - fill.since! < HISTORY_WAIT) return {message: FILLING, more: true};
  await save(undefined, [switchedTo(env, hub, owner, state !== 'done' ? 'none' : fill.fromKept ? 'copy' : 'old')]);
  return {};
}
/* Removes one owner's Home setup from AIOMetadata, wherever it is. Confirmed (or already gone there): what the hub kept of it goes. Not
   confirmed: it is left behind (left:) to be removed by the cron, and goes from what the hub holds all the same, so nothing waits on a
   server that does not answer. One a move was making goes the same way, and so does every one kept ready on another listed server. */
async function dropHome(env: Env, hub: string, owner: string, kind = 'catalogs'): Promise<void> {
  const made = await getSecret<Catalogs>(env, hub, owner, kind), moving = await getSecret<Moving>(env, hub, owner, `${kind}${NEW}`), at = made?.at ?? env.AIOM_ORIGIN!;
  const status = made ? (await fetch(`${at}/api/config/delete-user/${made.uuid}`, {method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({password: made.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null))?.status : 200;
  const ready = (await env.DB.prepare('SELECT kind, value FROM secrets WHERE hub = ? AND owner = ? AND kind >= ? AND kind < ?').bind(hub, owner, `${kind}${READY_HOME}`, `${kind}${READY_HOME}~`).all<{kind: string; value: string}>()).results;
  const readies = (await Promise.all(ready.map(row => unseal<Catalogs>(env, `${hub}/${owner}/${row.kind}`, row.value)))).filter((one): one is Catalogs & {at: string} => !!one?.uuid && !!one.at);
  // A person's own player setup also takes the sign-in the hub kept for it.
  await env.DB.batch([...(made && status !== 200 && status !== 404 ? [await leftOf(env, hub, owner, {...made, at}, kind)] : []), ...(moving?.made ? [await leftOf(env, hub, owner, moving.made as Catalogs & {at: string}, kind)] : []),
    ...await Promise.all(readies.map(one => leftOf(env, hub, owner, one, kind))), ...ready.map(row => env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, owner, row.kind)),
    env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, ?, ?, ?)').bind(hub, owner, kind, `${kind}-pending`, `${kind}${NEW}`, kind === PLAYER ? VIA : kind),
    env.DB.prepare("DELETE FROM ops WHERE hub = ?1 AND kind = ?2 AND (target = ?3 OR substr(target, 1, length(?3) + 1) = ?3 || '@')").bind(hub, `create-${kind}`, owner)]);
}

/* What each Home row actually holds right now, for the site's own preview: the first few posters, exactly as a player app would get
   them from the setup they are on (so with its poster settings applied). Kept per hub, per person (the hub's own page as the hub) and
   per row, with the fingerprint of what that row was last sent as: a save that changes one row asks AIOMetadata for that row only. */
const PREVIEW_KEEP = 3600, PREVIEW_WAIT = 8000, PREVIEWS_AT_ONCE = 4, PREVIEW = 'preview:';
/* A row is asked for only as its setup holds it (a fingerprint in the hub's copy of it: not yet while the sync is still under way), and
   not within SETTLE (kept.ts) of a save that made it new or changed it: the one rule for everything that reads what a person's setup
   says, as the copies their apps are answered from keep nothing in that time either (kept.ts, saved). AIOMetadata 4.3.2 answers a TMDB
   search it does not hold as TMDB's search with nothing asked, the most popular films (addon/lib/getCatalog.ts:1092, 1108-1112), and
   each running copy of it may read a setup as it was for 30 seconds after a save (addon/lib/configCache.ts:21; the save refreshes only
   the copy that took it, configApi.js:859-862). On 29 Dec a row of a country's films, asked about two seconds after the save that
   added it, came back as Spider-Man, Interstellar and Home Alone, and was kept for PREVIEW_KEEP as that row's posters, while the
   person's apps had the country's (learned:L-AM-09). Meanwhile the last look kept for a row stays, and `again` tells the page when to
   look. */
// The kinds that begin with PREVIEW, as a range of the table's key (a LIKE reads every row kept for them).
const PREVIEW_TO = 'preview;';
/* `now`: what the hub's or a group's first Right now row holds, as most people will see it; `going`: everything going on, in the
   order the rows take it (foryou.ts, goingHere), for its other Right now rows and its kinds of pick; `off`, the kinds it was worked
   out without, so a kind switched on since is not said to have nothing. */
type Said = {name: string; kind: string; key: string; why?: Pick['why']; parts?: Pick['parts']; score?: number; each?: true; posters: string[]};
export interface Previews {rows: Record<string, string[]>; again?: number; now?: Said | null; going?: Said[]; off?: string[]; barred?: boolean}
/* (`test`: the test run may say it is that much later, and how long a save takes to settle, both in ms: x-test-later and x-test-settle
   in api.ts. There the wait is none unless it says one, as its stand-in AIOMetadata answers from a save at once.) */
export async function previews(site: Env, hub: {id: string; data: string}, person?: string, group?: string, test?: {later: number; settle: number}): Promise<Previews> {
  const data = JSON.parse(hub.data) as HubData, env = hosted(site, data);
  if (!env.AIOM_ORIGIN) return {rows: {}};
  const who = person ?? (group ? groupOwner(group) : HUB_OWNER);
  // One trip to the database: whose rows, the setups they could be on, and what was kept from before.
  const [found, secrets, kept, plays, grouped, picked, shares, going, place] = await env.DB.batch([
    env.DB.prepare('SELECT p.data AS mine, g.id AS grp, g.data AS theirs FROM people p JOIN groups g ON g.hub = p.hub AND g.id = p.grp WHERE p.hub = ? AND p.id = ?').bind(hub.id, person ?? ''),
    env.DB.prepare("SELECT owner, kind, value FROM secrets WHERE hub = ? AND (owner IN (?, ?) OR owner LIKE '#g:%') AND kind IN ('catalogs', 'mdblist', ?, ?, ?)").bind(hub.id, who, HUB_OWNER, PLAYER, LINK, ROWS),
    env.DB.prepare('SELECT kind, at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind >= ? AND kind < ?').bind(hub.id, who, PREVIEW, PREVIEW_TO),
    // Whether they played anything here, and whether they fetched a title's file here (played or downloaded: Recommended and New
    // for you go on downloads too, data.ts, reaches).
    // (And whether their Trakt sync is on: Up Next from the Home above is only for those it is off for, data.ts, nextFor.)
    env.DB.prepare('SELECT EXISTS (SELECT 1 FROM plays WHERE hub = ?1 AND person = ?2) AS played, EXISTS (SELECT 1 FROM fetches WHERE hub = ?1 AND person = ?2 AND title IS NOT NULL) AS fetched, EXISTS (SELECT 1 FROM sync WHERE hub = ?1 AND person = ?2 AND matching = 1) AS synced').bind(hub.id, person ?? ''),
    env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(hub.id, person ? '' : group ?? ''),
    env.DB.prepare('SELECT picks FROM foryou WHERE hub = ? AND person = ?').bind(hub.id, person ?? ''),
    // The lists others here shared (shared.ts), which a person's Home may hold.
    sharesQuery(env, hub.id),
    // What is going on, for the hub's own Home or a group's (moments.ts).
    env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub.id, HUB_OWNER, person ? '' : MOMENTS),
    // Where they watch (limit.ts, countryOf), for the world's Trending rows as their setup has them (plainOf).
    countryOf(env, hub.id, person ?? ''),
  ]);
  const picks = picked.results[0] ? JSON.parse((picked.results[0] as {picks: string}).picks) as Record<string, Pick> : undefined;
  let off: string[] = [];
  const vault: Vault = new Map((secrets.results as {owner: string; kind: string; value: string}[]).map(row => [`${row.owner}/${row.kind}`, row.value]));
  // A person's rows come from whichever Home setup they are on: their own, their group's, or the hub's, each put together from the
  // changes of each level (src/data.ts, rowsOf; homes.ts).
  let rows = hubHome(data), owners = [HUB_OWNER], served: Served | null = null, limit: Limit = 'all', waiting = (_row: Row) => false;
  if (person) {
    const row = found.results[0] as {mine: string; grp: string; theirs: string} | undefined;
    if (!row) return {rows: {}};
    const mine = JSON.parse(row.mine) as Kept & {settings?: Partial<Settings>}, theirs = JSON.parse(row.theirs) as Level, shared = homeAbove(data, theirs);
    // Their own setup is made under their content limit (see plainOf): the rows are looked up as it holds them.
    limit = {...data.defaults, ...theirs.settings, ...mine.settings}.limit ?? 'all';
    off = offOf(settingsOf(data.defaults, theirs.settings, mine.settings));
    const viaHub = !!env.TRAKT_CLIENT_ID && !((await held<{again?: boolean}>(env, vault, hub.id, person, LINK)) ?? {again: true}).again;
    // Only where the row is (its catalog id) matters here, never the address itself. Their Trakt is the hub's connection alone, as the
    // sync has it (syncPlayers, hubTrakt): a `trakt` flag kept from when AIOMetadata's own Trakt was read had the preview ask for
    // AIOMetadata's Trakt rows, which their setup does not hold.
    served = vault.has(`${person}/${ROWS}`) ? {at: 'https://hub.invalid', trakt: viaHub, lists: vault.has(`${person}/mdblist`), country: countryIn(place.results[0])} : null;
    const has = {trakt: viaHub && !!served, lists: vault.has(`${person}/mdblist`), watched: viaHub || vault.has(`${person}/mdblist`) || !!(plays.results[0] as {played?: number} | undefined)?.played, interest: !!(plays.results[0] as {fetched?: number} | undefined)?.fetched, synced: !!(plays.results[0] as {synced?: number} | undefined)?.synced, kids: {...data.defaults, ...theirs.settings, ...mine.settings}.limit === 'kids'};
    rows = rowsOf(mine, shared, has, sharesFor(sharesFrom(shares.results))); owners = [person, groupOwner(row.grp), HUB_OWNER];
    // A row of theirs that can't be filled yet has nothing to picture: its line says why (learned:D-RW-4). Not asked for.
    waiting = item => TRAKT_IDS.has(item.id) && !reaches(item.id, has);
  }
  // A group's Home as someone in it starts with: from the group's own setup while it differs from the hub's (see homes in syncPlayers).
  const theirs = grouped.results[0] as {data: string} | undefined;
  if (!person && theirs) {
    const own = JSON.parse(theirs.data) as Level;
    limit = {...data.defaults, ...own.settings}.limit ?? 'all'; off = offOf(settingsOf(data.defaults, own.settings));
    rows = withKids(homeAbove(data, own), {...data.defaults, ...own.settings}.limit === 'kids'); owners = [groupOwner(group!), HUB_OWNER];
  }
  // Right now is worked out for the hub, so its Home and a group's show it too (foryou.ts, goingHere): from what is kept, no calls.
  let shownNow: Omit<Previews, 'rows'> = {};
  if (!person) {
    if (!theirs) {limit = data.defaults.limit ?? 'all'; off = offOf(settingsOf(data.defaults));}
    const order = settingsOf(data.defaults, theirs ? (JSON.parse(theirs.data) as {settings?: Partial<Settings>}).settings : undefined).forYouOrder;
    const got = await goingHere(env, hub.id, momentsOf((going.results[0] as {items?: string} | undefined)?.items), limit, off, order, theirs ? group : undefined);
    const said = (pick: Going): Said => ({name: pick.name, kind: pick.kind, key: pick.key, ...(pick.why ? {why: pick.why} : {}), ...(pick.parts ? {parts: pick.parts, score: pick.score} : {}), ...(pick.each ? {each: true} : {}), posters: pick.posters});
    shownNow = {now: got.pick && said(got.pick), going: got.going.map(said), off, ...(got.barred ? {barred: true} : {})};
  }
  // A person's rows are on their own setup.
  let made: Catalogs | null = person ? await held<Catalogs>(env, vault, hub.id, person, PLAYER) : null;
  if (!made) for (const owner of owners) if ((made = await held<Catalogs>(env, vault, hub.id, owner, 'catalogs'))) break;
  /* A list someone shared, as a row of its own on the hub's or a group's Home: a row of titles in the apps, so it is pictured by its
     posters as any row is (src/home.tsx, RowArt). The hub's and groups' setups never hold one (shared.ts), so its posters are asked
     of the setup of someone who follows this Home as it is (no Home of their own; for the hub's, in a group without one either),
     under the same content limit, so they are what that Home's people get: one who shares no list first, as a sharer's own may be
     left out of their Home (data.ts, onceOn). Kept under this Home as its other rows are. Its titles are what the row shows anyway,
     and nothing says whose setup it was. */
  const lone = person ? [] : rows.filter(row => row.on && isSharedList(row.id)).slice(0, 4);
  // (A Home that has these rows as the one above has them: none of them changed there (src/data.ts, HomeChange), or, not yet kept as its
  // changes, no copy of its own. Each id is a shared list's, so it is written into the query as it is.)
  const ids = lone.map(row => row.id).filter(id => isSharedList(id)).map(id => `'${id}'`).join(', ') || "''";
  const FOLLOWS = (level: string) => `(CASE WHEN json_type(${level}.data, '$.home') = 'array' THEN NOT EXISTS (SELECT 1 FROM json_each(${level}.data, '$.home') e WHERE json_extract(e.value, '$.id') IN (${ids})) ELSE json_extract(${level}.data, '$.rows') IS NULL END)`;
  const stand = lone.length ? await env.DB.prepare(`SELECT p.id, s.value FROM people p JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = ?2
    WHERE p.hub = ?1 AND p.left_at = 0 AND ${FOLLOWS('p')} AND (CASE WHEN ?3 = '' THEN ${FOLLOWS('g')} ELSE g.id = ?3 END)
    AND coalesce(json_extract(p.data, '$.settings.limit'), json_extract(g.data, '$.settings.limit'), ?4) = ?5
    ORDER BY EXISTS (SELECT 1 FROM shared_lists x WHERE x.hub = p.hub AND x.person = p.id), p.created, p.id LIMIT 1`).bind(hub.id, PLAYER, theirs ? group ?? '' : '', data.defaults.limit ?? 'all', limit).first<{id: string; value: string}>().catch(() => null) : null;
  const standIn = stand ? await unseal<Catalogs>(env, `${hub.id}/${stand.id}/${PLAYER}`, stand.value) : null;
  if (!made && !standIn) return {rows: {}, ...shownNow};
  const out: Record<string, string[]> = {}, fresh: {row: string; sig: string; posters: string[]}[] = [];
  const before = new Map((kept.results as {kind: string; at: number; items: string}[]).map(row => [row.kind.slice(PREVIEW.length), {at: row.at, ...JSON.parse(row.items) as {sig: string; posters: string[]}}]));
  const where = (row: Row) => plainOf(row, true, false, served, limit, picks, off);
  // A hub or group Home keeps places for a person's own rows; only a person has anything in them.
  const time = now() + Math.floor((test?.later ?? 0) / 1000), settle = (test ? test.settle : SETTLE) / 1000, wanted: {row: Row; setup: Catalogs; from: {type: string; id: string}}[] = [
    ...(made ? rows.filter(row => row.on && !waiting(row) && where(row)).slice(0, 16).map(row => ({row, setup: made!, from: where(row)!})) : []),
    ...(standIn?.uuid ? lone.map(row => ({row, setup: standIn, from: {type: 'all', id: customId(sharedServed(row.id.slice(7)))}})) : [])];
  let again = 0;
  await inTurn(wanted.map(({row, setup, from}) => async () => {
    const print = setup.shape?.[`${from.type}/${from.id}`];
    if (setup.shape && !print) return;
    const sig = (await sha(`${setup.uuid}/${print ?? `v${setup.v}`}`)).slice(0, 16), had = before.get(row.id);
    if (had?.sig === sig && time - had.at < PREVIEW_KEEP) {out[row.id] = had.posters; return;}
    // (A setup saved twice in a second is numbered a second on, so `v` may run a little ahead of the clock: never more than the wait.)
    const settling = Math.min(settle, settle - (time - setup.v));
    if (had?.sig !== sig && settling > 0) {if (had) out[row.id] = had.posters; again = Math.max(again, Math.ceil(settling)); return;}
    const answer = await fetch(`${setup.at ?? env.AIOM_ORIGIN}/stremio/${setup.uuid}/catalog/${from.type}/${from.id}.json`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(PREVIEW_WAIT)}).catch(() => null);
    const metas = answer?.status === 200 ? ((await answer.json().catch(() => null)) as {metas?: {poster?: string}[]} | null)?.metas ?? [] : [];
    const posters = metas.map(meta => meta.poster).filter((poster): poster is string => typeof poster === 'string' && poster.startsWith('https://')).slice(0, 20);
    // Only a real answer is kept: an empty or failed one is asked for again next time.
    if (posters.length) {out[row.id] = posters; fresh.push({row: row.id, sig, posters});}
  }), PREVIEWS_AT_ONCE);
  if (fresh.length) await env.DB.batch([
    ...fresh.map(item => env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub.id, who, `${PREVIEW}${item.row}`, time, JSON.stringify({sig: item.sig, posters: item.posters}))),
    // Rows no longer shown are let go after a day.
    env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind >= ? AND kind < ? AND at < ?').bind(hub.id, who, PREVIEW, PREVIEW_TO, time - 86400),
  ]);
  return {rows: out, ...(again ? {again} : {}), ...shownNow};
}

/* One piece of work on a hub's setups at a time. Two at once can each make or save the same setup and leave the hub holding
   the password of one and the address of the other. A page asking (`patient`) waits a few seconds for the one under way, then
   goes ahead as it always did; the hub's own work (after an account change, or from the cron) leaves it for later instead:
   null. The claim is kept by hub (rows_cache) and counts for a minute, should whoever made it never come back. */
const AT_IT = 'syncing', NOBODY = '#sync', HELD_FOR = 60, PATIENCE = 12;
export const SETUPS_OWNER = NOBODY;
/* What the hub writes to people's setups, as a number. BUMP IT BY HAND whenever a new version changes what a setup is sent with
   nobody's stored settings changing: a shipped stream label template (src/labels.json) or what a stored label means (labelKind,
   src/data.ts), what `patch` writes (above), a row's catalog, a default. Each hub keeps the number its setups were last brought
   in step under (rows_cache, by hub: SETUPS, written below whenever a sync finishes). A hub holding another number is one
   whose setups are from before the change: the cron saves them again by itself, once (foryou.ts, catchUp), so an update
   reaches a hub nobody is touching.
   1: a stored label equal to the earlier default now means Standard (2026-11-28). No hub has a number before this deploys, so
   each is resent once after it.
   2: a stored 'short' (a ready-made label's name for one day) now means Standard, not Compact (2026-11-29). It was the unasked
   default of a dropped design, never anyone's choice, so a hub still holding it is resent once with Standard.
   3: every AIOStreams setup gets year matching (with a TMDB key) and episode-title matching, and each ready-made label says when
   a file holds two episodes or more (2026-11-29).
   4: how long to look stops at its cap even while the library has not answered (SEARCH, 2026-11-29).
   5: the official OpenSubtitles add-on joins the plus one (2026-12-02).
   6: the official OpenSubtitles add-on the hub put in is switched off again (2026-12-02).
   7: better sources for some ready-made rows (Star Wars shows, Marvel films, Studio Ghibli; 2026-12-03).
   8, 9: rows the hub serves instead of AIOMetadata, and Right now's (2026-12-03).
   10: Services and Genres are one row each, films and shows together, and some folders' sources (2026-12-03).
   11: the Services folders the hub makes, and what the Zombie and Creature folders hold (2026-12-04).
   12: a service's folder under a content limit asks for what is on it in the US, as every other Services folder does (2026-12-04).
   13: the Genres folders the hub makes (2026-12-04).
   14: each person's streams come through the hub (streams.ts), at an address of their own (2026-12-07).
   15: Trending, Top Rated, Popular and the Learning Corner folder come from the hub (everyone.ts; docs/dev/graph.md, step 3; 2026-12-08).
   16: every folder's picture comes from the hub's own address, not GitHub's (scripts/covers.py; learned:D-PX-1; 2026-12-08).
   17: so do the Kids' Channels and Animation Studios folders' posters (data.ts, posterOf; 2026-12-08).
   18: Up Next on the hub's or a group's Home reaches only those with Trakt and its sync off (data.ts, nextFor; 2026-12-08).
   19: every picture at its new address, filed by its source (public/art; the old ones answer with a redirect: public/_redirects; 2026-12-08).
   20: the Standard and Full stream labels put each line break inside its line's condition, so a stream lacking a line's parts
   (no sound, channels or languages, say) never ends on an empty line (src/labels.json; 2026-12-08).
   21: SubSource beside OpenSubtitles, in each person's subtitle languages, on a hub with a SubSource key (learned:D-SS-1; 2026-12-08).
   Only a hub with a key holds anything new; every hub is saved again once all the same, and a hub without one writes nothing,
   its setups being unchanged.
   22: any row can be shown shuffled (learned:D-RW-2): one the hub serves at its shuffled address (rows.ts, SHUFFLED), one AIOMetadata
   makes with its own randomizePerPage (mixedBy, above; 2026-12-08). A list row already shuffled was told apart as its page was
   served until now, so its setup takes the address once; a Home with nothing shuffled writes nothing.
   23: a row the hub serves that something the person does in an app changes at once (the Watchlist and its MDBList side, Recently
   Watched, Up Next, a For you or Right now place) is kept by their setup for no time at all, cacheTTL 0, so AIOMetadata asks the
   hub at every open (rows.ts, setupTtl; learned:L-AM-08; 2026-12-14). The rest keep theirs. A person's setup with any such row is
   written once; one with none writes nothing.
   24: films not out at home yet are left out by AIOStreams' digital release filter, on in every setup with the TMDB key
   (learned:D-VR-1; 2026-12-20): every setup is written once.
   25: a person's own rows on Home that can't be filled for them yet (the Watchlist with no Trakt or MDBList, Recently Watched,
   Recommended, New for you or Up Next before they watch or download anything) are in their setup like any other, left out of
   their libraries while empty (rows.ts, EMPTY; learned:D-RW-4; 2026-12-25). Only a setup with such a row is written, once (12 of
   17 people on the author's hub on 25 Dec); the rest write nothing. Filling it later saves nothing.
   26: each person's stream record notes which sources are on for them (sourcesOn; streams.ts, SOURCE_COUNTS; learned:D-AD-5;
   2026-12-27), so what each source did on their lookups is counted from the first lookup after. Nothing is sent to AIOStreams or
   AIOMetadata: one record written a person, once.
   28: for a person whose Audio is Original language, AIOStreams ranks a file whose name says the title's original language first, then
   one that says two or more, then theirs (playback, preferredLanguages; learned:D-AU-3; 2026-12-29): every such setup is written once.
   30: Balanced lets 4K in at its own bitrate, after 1080p and 1440p, and waits for five of those two before it stops looking; Data
   saver and Balanced leave out Dolby Vision files with no HDR (QUALITY; learned:D-QL-1; 2026-12-30): every setup is written once.
   31: Trending Movies and Shows with no content limit go by where each person watches (everyone.ts, placeOf; learned:D-RC-2;
   2026-12-29): the catalog for their country, named for it ("Most watched movies in Nigeria"), or the world's. Each setup with
   either row on and no limit is written once; one under a limit, or with both off, writes nothing.
   32: for a person whose Audio is Original language, AIOStreams ranks a dub after every other file at its resolution, never leaving
   it out (DUBBED, playback; learned:D-AU-4; 2026-12-30): every setup is written once.
   33: every stream label marks a stream from a direct link ⚡, as it plays at once, where it had no mark, and starts its sound line
   with 🎧 when only its languages are known, never a flag alone (src/labels.json; 2026-12-31): every setup on a ready-made label
   is written once; one on a custom label writes nothing. */
export const SETUPS_VERSION = 33, SETUPS = 'setups';
/* A hub's setups are in step with this version: noted, and any failed tries at catching up forgotten. */
export const inStep = (env: Env, hub: string) => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = ''").bind(hub, NOBODY, SETUPS, SETUPS_VERSION);
export async function syncInTurn(env: Env, hub: {id: string; data: string}, origin = '', most = 30, patient = false): Promise<Synced | null> {
  const claim = () => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at WHERE rows_cache.at <= ?4 - ?5").bind(hub.id, NOBODY, AT_IT, now(), HELD_FOR).run();
  let mine = !!(await claim()).meta.changes;
  for (let n = 0; !mine && patient && n < PATIENCE; n++) {await new Promise(done => setTimeout(done, 300)); mine = !!(await claim()).meta.changes;}
  if (!mine && !patient) return null;
  let got: Synced | undefined;
  try {return got = await syncPlayers(env, hub, origin, most);}
  finally {
    // The claim is let go, and a sync that finished notes the version it brought the setups in step under, in the same trip.
    const after = [...(mine ? [env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub.id, NOBODY, AT_IT)] : []), ...(got?.state === 'ok' && !got.more ? [inStep(env, hub.id)] : [])];
    if (after.length) await env.DB.batch(after).catch(() => null);
  }
}
/* Brings the hub's setups in step with the site: the debrid account, sources, stream label, who can sign in, everyone's Home, and
   what each group and person has changed for themselves. */
export async function syncPlayers(site: Env, hub: {id: string; data: string}, origin = '', most = 30): Promise<Synced> {
  // `wrote` counts the setups written, wherever the work below ends.
  const budget: Budget = {left: most, wrote: 0}, got = await setups(site, hub, origin, budget);
  return budget.wrote ? {...got, changed: true} : got;
}
/* Whether someone played anything here (1), or else fetched a title's file here, played or downloaded (0); NULL for neither. Asked
   of each person, by their own plays (plays_person_recent) and their own named fetches (fetches_titled, migration 0087), a row each
   at most: asked of the hub's plays (SELECT DISTINCT person FROM plays), it read every play on the hub (learned:L-CO-03). */
const WHO_PLAYED = `CASE WHEN EXISTS (SELECT 1 FROM plays p WHERE p.hub = people.hub AND p.person = people.id) THEN 1
  WHEN EXISTS (SELECT 1 FROM fetches f WHERE f.hub = people.hub AND f.person = people.id AND f.title IS NOT NULL) THEN 0 END`;
interface Budget {left: number; wrote: number}
/* The order a person's Home is given (learned:D-RC-2): the rows on it that reach their setup, top to bottom, by the site's row id; a
   daily row's place with the kind of its pick (`for-you-1:because`), and one with no pick today left out, as it is sent nowhere (forYouOf);
   their own rows that can't be filled yet left out, as their apps list none (`waits`: rows.ts, EMPTY), and My lists or Lists I liked with no list (not sent: homeOf); a list of their own or one added
   by its link as `list`, and one someone shared as `shared`. Never a title or a name: places only, so a later step can judge each row
   by what it did from where it was. */
let known: Set<string> | undefined;
export function homeOrder(rows: Row[], picks: Record<string, Pick> | undefined, limit: Limit, off: string[], waits: Set<string>, shelf: Parameters<typeof shelfOn>[1] = []): string[] {
  known ??= new Set([...defaultRows().map(row => row.id), ...KIDS_IDS]);
  return current(rows).filter(row => row.on && !waits.has(row.id)).flatMap(row => {
    if (isPlace(row.id)) {const pick = placePick(row.id, picks, limit, off); return pick ? [`${row.id}:${pick.kind}`] : [];}
    // My lists and Lists I liked with no list of theirs shown: not sent, as homeOf leaves them out (seen on the test hub, 30 Dec).
    if ((row.id === SHELF_ROW || row.id === LIKED_ROW) && !tilesOf(shelfOn(row.id, shelf), row.tiles).some(list => !list.hidden)) return [];
    return [known!.has(row.id) || suggestionOf(row.id) ? row.id : isShared(row.id) || isSharedList(row.id) ? 'shared' : 'list'];
  });
}
/* Today's note of a Home's order (home_days, by hub, person and day: kept 400 days, beside each row's daily totals; forget.ts). The day
   before's is carried to a day with no sync (credits.ts), so every day has one. */
const orderNoted = (env: Env, hub: string, person: string, order: string[], time = now()) => env.DB.prepare(`INSERT INTO home_days (hub, person, day, rows, count, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
  ON CONFLICT (hub, person, day) DO UPDATE SET rows = excluded.rows, count = excluded.count, at = excluded.at WHERE home_days.rows <> excluded.rows`).bind(hub, person, new Date(time * 1000).toISOString().slice(0, 10), JSON.stringify(order), order.length, time);
async function setups(site: Env, hub: {id: string; data: string}, origin: string, budget: Budget): Promise<Synced> {
  const data = JSON.parse(hub.data) as HubData, service = data.defaults.debrid, env = hosted(site, data);
  // The vault, the groups and the people in one trip to the database: each trip costs as much as a call to AIOStreams.
  const listedHomes = homesOf(data, env.AIOM_ORIGIN);
  const [secretRows, groupRows, personRows, pickRows, shelfRows, shareRows, serviceRows, behindRows, healthRows, whereRows] = await env.DB.batch([env.DB.prepare('SELECT owner, kind, value FROM secrets WHERE hub = ?').bind(hub.id), env.DB.prepare('SELECT id, name, data FROM groups WHERE hub = ?').bind(hub.id), env.DB.prepare(`SELECT id, grp, name, data, jf, left_at, EXISTS (SELECT 1 FROM sync y WHERE y.hub = people.hub AND y.person = people.id AND y.matching = 1) AS synced,
      ${WHO_PLAYED} AS played FROM people WHERE hub = ? ORDER BY created, id`).bind(hub.id),
    env.DB.prepare('SELECT person, picks FROM foryou WHERE hub = ?').bind(hub.id),
    // With each person's see-now list (rows.ts, SEE_NOW), which leads their Watchlist row and so is not in their My lists row.
    env.DB.prepare('SELECT person, kind, items FROM rows_cache WHERE hub = ? AND kind IN (?, ?)').bind(hub.id, SHELF, SEE_NOW),
    // The lists people here shared with the hub (shared.ts): a row for each sharer on everyone else's Home, off until switched on.
    sharesQuery(env, hub.id),
    env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub.id, HUB_OWNER, SERVICES_ROUND),
    // Whose setups kept on the other listed Home servers are behind (HOME_BEHIND), only while some are listed or were.
    env.DB.prepare('SELECT person, items FROM rows_cache WHERE hub = ? AND kind = ?').bind(hub.id, HOME_BEHIND),
    // Which listed servers are failing (tiers.ts): each side's next in line is the only one kept ready.
    healthQuery(env),
    // Where each person watches (limit.ts, countriesOf), for the world's Trending rows (plainOf).
    countriesOf(env, hub.id)]);
  const shares = sharesFrom(shareRows.results), services = madeIn((serviceRows.results[0] as {items: string} | undefined)?.items), whereOf = new Map((whereRows.results as {person: string; place: string | null}[]).map(row => [row.person, codeIn(row.place)]));
  const healths = healthsOf((healthRows.results[0] as {items?: string} | undefined)?.items), nextHome = nextOf(healths, 'home', listedHomes);
  // Each person's Trakt lists as the cron last worked them out (shelf.ts), for their My lists row.
  // Their see-now list is left out of the tiles, and of the row of their own shared lists on their Home (onceOn): it leads their Watchlist row.
  const shelfOf = shelfRows.results as {person: string; kind: string; items: string}[], seeNow = new Map(shelfOf.filter(row => row.kind === SEE_NOW).map(row => [row.person, `trakt-mine.${seeNowIn(row.items)?.list}`]));
  const shelves = new Map(shelfOf.filter(row => row.kind === SHELF).map(row => [row.person, shelfFrom(row.items)])), tiled = (person: string) => shelves.get(person)?.filter(list => list.id !== seeNow.get(person));
  // What fills each person's For you places today (foryou.ts): only what was picked and kept, so every sync writes the same.
  const forYou = new Map((pickRows.results as {person: string; picks: string}[]).map(row => [row.person, JSON.parse(row.picks) as Record<string, Pick>]));
  const whoPlayed = personRows.results as {id: string; played: number | null}[];
  const played = new Set(whoPlayed.filter(row => row.played === 1).map(row => row.id)), fetched = new Set(whoPlayed.filter(row => row.played !== null).map(row => row.id));
  const vault = vaultFrom(secretRows.results), accounts = new Map<string, string>();
  for (const name of data.services) {const account = SERVICE[name] ? await held<string>(env, vault, hub.id, HUB_OWNER, `debrid:${name}`) : null; if (account) accounts.set(name, account);}
  const key = accounts.get(service) ?? null;
  // Whether anything can play for anyone (learned:D-AD-6): a source added by its link, or a built-in with a debrid key. With nothing, no
  // setup is made; setups made already are still kept in step (a key just disconnected leaves them), and then it is said.
  const plays = playsAnywhere({...data, services: [...accounts.keys()]}, (groupRows.results as {id: string; data: string}[]).map(row => ({id: row.id, settings: (JSON.parse(row.data) as {settings?: Partial<Settings>}).settings})),
    (personRows.results as {grp: string; data: string}[]).map(row => ({groupId: row.grp, settings: (JSON.parse(row.data) as {settings?: Partial<Settings>}).settings})));
  if (!plays && !vault.has(`${HUB_OWNER}/players`)) return NOTHING;
  const top: Want = {rows: hubHome(data), settings: settingsOf(data.defaults)}, watching = new Map<string, string>();
  // A key kept while its person moves where progress is kept (places.ts) records nothing and hides nothing: they are still on Here,
  // or on their way back to it, and ticks Here then never echo into MDBList.
  for (const name of vault.keys()) if (name.endsWith('/mdblist')) {const owner = name.slice(0, -8), own = await held<{key: string; moving?: string}>(env, vault, hub.id, owner, 'mdblist'); if (own?.key && !own.moving) watching.set(owner, own.key);}
  // Each person gets their own rows from the hub (rows.ts), at an address of their own made once: Recently Watched and Recommended once there is
  // something watched, the Watchlist with their MDBList key or Trakt, and their other Trakt rows once Trakt is connected to the hub.
  // (AIOMetadata's own Trakt, a Token ID pasted in, is no longer read or sent: the hub's connection is the only one.)
  const viaHub = new Set<string>(), keyed = new Set<string>(), served = new Map<string, string>(), minted = [], rowsAt = (env.SITE_ORIGIN || origin).replace(/\/$/, '');
  for (const name of env.TRAKT_CLIENT_ID ? vault.keys() : []) if (name.endsWith(`/${LINK}`)) {
    const owner = name.slice(0, -LINK.length - 1), link = await held<{again?: boolean}>(env, vault, hub.id, owner, LINK);
    if (link && !link.again) viaHub.add(owner);
  }
  for (const name of vault.keys()) if (name.endsWith('/mdblist') && (await held<{key?: string}>(env, vault, hub.id, name.slice(0, -8), 'mdblist'))?.key) keyed.add(name.slice(0, -8));
  // Each person's own rows are read from this site's address. Without one (a sync started by no visit, and no SITE_ORIGIN) everyone's
  // own rows would be dropped from their Home, so nothing is changed.
  if (!rowsAt) return {state: 'error', message: 'The site’s own address is not known, so the apps were left as they are.'};
  top.art = rowsAt;
  // And their streams from the hub too (streams.ts), at another address of their own, so a leaked one opens nothing else.
  const streamed = new Map<string, {address: string; kept: Streamed}>();
  for (const row of personRows.results as {id: string; data: string}[]) {
    const got = await addressOf(env, hub.id, row.id, rowsAt, await held<string>(env, vault, hub.id, row.id, ROWS));
    served.set(row.id, got.address); minted.push(...got.writes);
    const stream = await streamsOf(env, hub.id, row.id, rowsAt, await held<Streamed>(env, vault, hub.id, row.id, STREAMS));
    streamed.set(row.id, stream); minted.push(...stream.writes);
  }
  if (minted.length) await env.DB.batch(minted);
  const groups = (groupRows.results as {id: string; name: string; data: string}[]).map(row => {const own = JSON.parse(row.data) as Level & {settings: Partial<Settings>}; return {id: row.id, name: row.name, want: {rows: homeAbove(data, own), settings: settingsOf(top.settings, own.settings), art: rowsAt} as Want};});
  // (`synced`: their Trakt sync is on, for Up Next from the Home above: data.ts, nextFor.)
  const people = (personRows.results as {id: string; grp: string; name: string; data: string; jf: string; synced: number; left_at: number}[]).map(row => {
    const own = JSON.parse(row.data) as Kept & {settings: Partial<Settings>; trakt?: boolean; lists?: boolean}, group = groups.find(item => item.id === row.grp), above = group?.want ?? top;
    // Their key records and hides only while progress is kept in MDBList; with progress Here it is kept just to read their lists, on
    // their own setup.
    const at = served.get(row.id), hubTrakt = viaHub.has(row.id) && !!at, lists = own.lists ? watching.get(row.id) ?? null : null, reads = own.lists ? null : watching.get(row.id) ?? null;
    // Someone with Trakt or MDBList connected and no Home of their own gets those rows above the shared ones.
    const has = {trakt: hubTrakt, lists: keyed.has(row.id), watched: hubTrakt || keyed.has(row.id) || played.has(row.id), interest: fetched.has(row.id), synced: !!row.synced, kids: {...above.settings, ...own.settings}.limit === 'kids'}, rows = rowsOf(own, above.rows, has, sharesFor(shares));
    // Their own rows on Home that can't be filled for them yet (data.ts, reaches): in their setup like any other, and noted empty here
    // (below), before their setup is saved with them, so no app lists one before its first page is asked for (learned:D-RW-4).
    const waitsFor = rows.filter(item => item.on && TRAKT_IDS.has(item.id) && !reaches(item.id, has)), waits = waitsFor.flatMap(item => {const one = servedOf(item.id); return one ? [`${one.type}/${one.id}`] : [];});
    // The order their Home is given (homeOrder), noted below.
    const settings = settingsOf(above.settings, own.settings), order = homeOrder(rows, forYou.get(row.id), settings.limit ?? 'all', offOf(settings), new Set(waitsFor.map(item => item.id)), at ? tiled(row.id) ?? [] : []);
    // A row of their own shared lists, from the Home above, holds only what their own lists rows there do not (data.ts, onceOn).
    return {id: row.id, name: row.name, want: {art: rowsAt, rows, settings: settingsOf(above.settings, own.settings), lists, reads, served: at ? {at, trakt: hubTrakt, lists: keyed.has(row.id), own: !!(lists || reads), services, country: whereOf.get(row.id) ?? ''} : null, picks: forYou.get(row.id), shelf: tiled(row.id), shares: onceOn(shares, row.id, rows, hubTrakt ? tiled(row.id) : [], hubTrakt ? seeNow.get(row.id) : undefined)} as Want, tracks: !!lists, jf: row.jf, streams: streamed.get(row.id)!.address, left: !!row.left_at, waits, order};
  });
  // Each waiting row of theirs not noted yet is noted empty (rows.ts, waitingNoted): a row that just came to wait (they disconnected
  // Trakt, say) or just came into their setup. One batch; a row noted already writes nothing.
  // And the order each Home is given today (homeOrder, below): written only where it differs from today's note, so a sync that changes
  // nothing of it writes nothing. (A failed write is only a note not made.)
  const waiting = [...people.flatMap(person => waitingNoted(env, hub.id, person.id, person.waits)), ...people.filter(person => !person.left).map(person => orderNoted(env, hub.id, person.id, person.order))];
  if (waiting.length) await env.DB.batch(waiting).catch(() => null);

  // Home. The hub has one setup on AIOMetadata, the Home everyone starts from; each person's own is made further down (syncFronts).
  const known = await held<string>(env, vault, hub.id, HUB_OWNER, 'key:tmdb'), tmdb = env.AIOM_ORIGIN ? known : null;
  let note = !env.AIOM_ORIGIN ? 'Home rows are not set up on this site.' : !tmdb ? 'Add a TMDB key under Hub, Home, so Home has rows in people’s apps.' : '', more = false;
  const keys: Keys | null = tmdb ? {tmdb, mdblist: keyOf(await held<HubKey>(env, vault, hub.id, HUB_OWNER, 'key:mdblist'))} : null;
  // Use this one now on a listed Home server: everyone kept ready there in step is switched to it at once, before anything else (takeUp).
  if (keys && data.homesAlso?.length) await takeUp(env, vault, hub.id, env.AIOM_ORIGIN!, listedHomes);
  // The hub's own Home setup is brought in step. Nothing below waits for it, so it runs beside the AIOStreams step.
  const aiom = gate(AIOM_AT_ONCE);
  const homes = async () => {
    if (!keys) return;
    const needed = new Set([HUB_OWNER]), fold = (got: Awaited<ReturnType<typeof syncHome>>) => {if ('address' in got) return got.address; note ||= got.message; more ||= !!got.more; return null;};
    const wanted = wantedOf(top, keys);
    if (!fold(await aiom(() => syncHome(env, vault, hub.id, HUB_OWNER, wanted, keys, budget, 'catalogs', {}, '', listedHomes)))) return;
    const jobs: {owner: string; wanted: Wanted}[] = [];
    for (const group of groups) {
      // A group that differs from the hub gets a setup of its own, used by no app: it is the Home someone in the group starts
      // with (their limit, the rows for children), so the site can show it exactly, even with nobody in the group yet. People's
      // setups are still made from the settings, never copied from it.
      const limit = group.want.settings.limit, shown: Wanted = {...wantedOf({...group.want, rows: withKids(group.want.rows, limit === 'kids')}, keys, limit), ageRating: RATING[limit] ?? 'None', ...(limit === 'kids' ? {allowUnratedContent: false} : {})};
      if (JSON.stringify(shown) !== JSON.stringify({...wanted, ageRating: 'None'})) {needed.add(groupOwner(group.id)); jobs.push({owner: groupOwner(group.id), wanted: shown});}
    }
    // A few at a time; what each says is taken in the same order as before, so the note shown never depends on which answered first.
    const got = await inTurn(jobs.map(job => () => aiom(() => syncHome(env, vault, hub.id, job.owner, job.wanted, keys, budget, 'catalogs', {}, '', listedHomes))), AIOM_AT_ONCE);
    got.forEach(answer => fold(answer));
    // A setup nobody needs any more (its owner follows the level above again, or is gone) is removed.
    for (const name of vault.keys()) {
      const owner = name.endsWith('/catalogs') ? name.slice(0, -9) : ''; if (!owner || needed.has(owner) || (budget.left -= 1) < 0) continue;
      await dropHome({...env, AIOM_ORIGIN: (await held<Catalogs>(env, vault, hub.id, owner, 'catalogs'))?.at ?? env.AIOM_ORIGIN}, hub.id, owner);
    }
  };
  const homesDone = homes();
  // A person's streams come from one address, and an address names one variant: so each person has at most one, everything they
  // change compared with the hub (their group's changes and their own), and none if nothing differs.
  // SubSource, with the hub's key, on the server in use when it offers it (patch).
  const subsource = await held<string>(env, vault, hub.id, HUB_OWNER, 'key:subsource'), subsourceOn = !!subsource && !data.missing?.includes(SUBSOURCE);
  const variants: Variant[] = [], extras = extrasOf(data);
  for (const person of people) {
    const lines = differences(top.settings, person.want.settings, accounts, extras, !!known, subsourceOn);
    if (lines.length) variants.push({id: variantOf(person.id), name: `Streams: ${person.name}`, enabled: true, script: lines.join('\n')});
  }

  // Whoever has their own setup's sign-in signs in there. Everyone else (someone just added, or whose setup AIOMetadata has not
  // made: no TMDB key yet, or it refused) signs in through AIOStreams until they do, so nobody is ever left unable to sign in.
  const moved = new Set([...vault.keys()].filter(name => name.endsWith(`/${VIA}`)).map(name => name.slice(0, -VIA.length - 1)));
  const staying = people.filter(person => !moved.has(person.id)).slice(0, PERSONAS);
  const signedUp = new Set<string>();
  /* The setup on the server in use as it now stands: when it changed (a change from here, or a hand edit in its Advanced page), every
     other listed server is behind until the cron has given it the same (ready, below). Written only when it changed. */
  const behind = async (players: Home, stored: Stored): Promise<Home> => {
    const sent = (await sha(JSON.stringify(stored))).slice(0, 16);
    if (players.sent === sent) return players;
    const now_ = {...players, sent};
    await env.DB.batch([await putSecret(env, hub.id, HUB_OWNER, 'players', now_), behindAll(env, hub.id, nextStreams ? [nextStreams] : [])]);
    return now_;
  };
  let streamsMoved = false;
  // The other Streams servers listed (docs/dev/failover.md, Streams): the hub's setup is kept on each, caught up behind (ready, below).
  // Only the next in line is kept ready (tiers.ts); the setup on another listed one is kept as it is until it is left behind.
  const also = (data.streamsAlso ?? []).filter(one => one.url !== env.UP_ORIGIN), listed = (at: string) => also.some(one => one.url === at), nextStreams = nextOf(healths, 'streams', also.map(one => one.url));
  const streams = async (): Promise<Home | Synced> => {
    let players = await held<Home>(env, vault, hub.id, HUB_OWNER, 'players'), carried: Stored | null = null;
    // The hub moved to another AIOStreams server. What the hub does not own of the setup it was on (a hand edit in its Advanced page)
    // comes along while that server answers. The one it was on is kept ready while it is listed (READY); otherwise it stays
    // (players-was) while everyone's own setup may still find streams through it, and once a sync has brought every setup in step it is
    // left behind (left:, below), to be removed by the cron. A server that does not answer stops nothing.
    if (players?.at && players.at !== env.UP_ORIGIN) {
      const was = players, ready = await held<Home>(env, vault, hub.id, HUB_OWNER, `${READY}${hostOf(env.UP_ORIGIN)}`), {sent: _, ...kept} = was;
      carried = await storedOf(was, CARRY_WAIT);
      const before = await held<Home>(env, vault, hub.id, HUB_OWNER, 'players-was');
      const keep = listed(was.at!) ? [await putSecret(env, hub.id, HUB_OWNER, `${READY}${hostOf(was.at!)}`, kept)]
        : [await putSecret(env, hub.id, HUB_OWNER, 'players-was', was), ...(before?.at ? [await leftOf(env, hub.id, HUB_OWNER, {...before, at: before.at}, 'players')] : [])];
      if (ready) {
        // Kept ready there already (Use this one now): it is simply the one in use from now on. Nothing is made.
        await env.DB.batch([await putSecret(env, hub.id, HUB_OWNER, 'players', ready), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub.id, HUB_OWNER, `${READY}${hostOf(env.UP_ORIGIN)}`), ...keep]);
        players = ready;
      } else {
        const first = carried ? forServer(carried, data.missing) : fresh(); patch(first, data, key, staying, variants, known, subsource);
        const made = await create(env, hub.id, first, service, `hub@${hostOf(env.UP_ORIGIN)}`, [...keep, env.DB.prepare("DELETE FROM ops WHERE hub = ? AND kind = 'create-players' AND target != ? AND substr(target, 1, 6) != 'ready@'").bind(hub.id, `hub@${hostOf(env.UP_ORIGIN)}`)]);
        if ('state' in made) return made;
        players = made; budget.wrote++; carried = null;
      }
      streamsMoved = !listed(was.at!);
    }
    if (!players) {
      const first = fresh(); patch(first, data, key, staying, variants, known, subsource);
      const made = await create(env, hub.id, first, service);
      if ('state' in made) return made;
      players = made; budget.wrote++;
      if (also.length) players = await behind(players, first);
    } else {
      const read = await fetch(`${env.UP_ORIGIN}/api/v1/user?raw=true`, {headers: basic(players)}).catch(() => null);
      const there = read?.status === 200 ? ((await read.json().catch(() => null)) as {data?: {userData?: Stored}} | null)?.data?.userData : null;
      if (!there) return {state: 'error', message: 'AIOStreams did not answer. Your changes are saved here and will be sent on the next try.'};
      // (Just switched to a server it was kept ready on: the setup it was on is the one to keep, hand edits and all, if it was read.)
      let stored = carried ? forServer(carried, data.missing) : there; const before = JSON.stringify(there); patch(stored, data, key, staying, variants, known, subsource);
      if (JSON.stringify(stored) !== before) {
        const auth = basic(players), put = (config: Stored) => fetch(`${env.UP_ORIGIN}/api/v1/user`, {method: 'PUT', headers: {...auth, 'content-type': 'application/json'}, body: JSON.stringify({config})}).catch(() => null);
        const whyOf = async (answer: Response | null, config: Stored) => unkeyed(((await answer?.json().catch(() => null)) as {error?: {message?: string}} | null)?.error?.message ?? '', config).replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, '').replace(/https?:\/\/\S+/g, 'a link').slice(0, 160);
        let write = await put(stored), why = write?.status === 200 ? '' : await whyOf(write, stored);
        // AIOStreams reads every add-on's manifest before it keeps a setup, so SubSource's server failing would hold up every change: the
        // change is sent once more without SubSource, which the next sync puts back (learned:D-SS-1).
        const without = write?.status !== 200 && /subsource/i.test(why) ? withoutSubsource(stored) : null;
        if (without) {write = await put(without); if (write?.status === 200) {stored = without; console.error('streams setup saved without SubSource: AIOStreams refused it');} else why = await whyOf(write, without);}
        if (write?.status !== 200) return {state: 'error', message: `AIOStreams did not accept the change${why ? `: ${why}` : '.'} Your changes are saved here and will be sent on the next try.`};
        budget.wrote++;
        // What it offers may have changed with it (subtitles): the manifests kept for its stream addresses are asked again (streams.ts).
        await manifestsStale(env, hub.id).run();
      }
      if (also.length) players = await behind(players, stored);
    }
    // The stream address the hub asks for everyone carries AIOStreams' own form of the setup's password, which only AIOStreams can make.
    // Asked for once (streams.ts reads it).
    if (!players.enc) {
      const read = await fetch(`${players.at ?? env.UP_ORIGIN}/api/v1/user`, {headers: basic(players)}).catch(() => null);
      const enc = read?.status === 200 ? ((await read.json().catch(() => null)) as {data?: {encryptedPassword?: string}} | null)?.data?.encryptedPassword : null;
      if (!enc) return {state: 'error', message: 'AIOStreams did not answer, so the players were not brought in step. It will be tried again on your next change.'};
      players = {...players, enc}; await (await putSecret(env, hub.id, HUB_OWNER, 'players', players)).run();
    }
    // Each person signs in upstream under this setup with their own name. The kept sign-in answer, if any, is left in place.
    // Only those without a setup of their own yet keep one; the rest sign in to their own AIOMetadata setup.
    const writes = [];
    for (const person of staying) {
      // With the server it is on (`base`), so a sign-in kept from before a move goes on working there until it is replaced.
      const user = `${players.uuid}/${person.name}`, base = `${players.at ?? env.UP_ORIGIN}${MOUNT}`, had = await held<{user: string; pass: string; auth?: string; base?: string}>(env, vault, hub.id, person.id, 'upstream');
      if (!had || had.user !== user || had.pass !== players.password || had.base !== base) signedUp.add(person.id), writes.push(await putSecret(env, hub.id, person.id, 'upstream', {...(had?.user.split('/')[0] === players.uuid ? had : {}), user, pass: players.password, base}));
    }
    // Whether each person's streams go through their variant, now that AIOStreams holds it (streams.ts reads it with their token), and
    // which sources are on for them there (sourcesOn: for what each did on their lookups).
    for (const person of people) {
      const kept = streamed.get(person.id)!.kept, variant = variants.some(item => item.id === variantOf(person.id)), on = sourcesOn(person.want.settings.sources, extras, data.missing, keyedFor([...accounts.keys()], person.want.settings.debrid, service));
      if (!!kept.variant !== variant || JSON.stringify(kept.on) !== JSON.stringify(on)) writes.push(await putSecret(env, hub.id, person.id, STREAMS, {...kept, variant, on}));
    }
    if (writes.length) await env.DB.batch(writes);
    return players;
  };
  // Everyone's own setup waits for nothing else: their stream address is the hub's (streams.ts), so neither the AIOStreams step nor the
  // hub's Home holds it up, and AIOStreams failing stops nothing of AIOMetadata's. All three are waited for before anything is answered,
  // so nothing is left half-done when the request ends.
  const behindNow = new Map((behindRows.results as {person: string; items: string}[]).map(row => [row.person, row.items]));
  const [step, fronts, home] = await Promise.allSettled([streams(), keys ? syncFronts(env, vault, hub.id, people, keys, budget, aiom, listedHomes, behindNow, nextHome ? [nextHome] : []) : Promise.resolve(null), homesDone]);
  for (const one of [step, fronts, home]) if (one.status === 'rejected') throw one.reason;
  const up = (step as PromiseFulfilledResult<Home | Synced>).value, got = (fronts as PromiseFulfilledResult<Awaited<ReturnType<typeof syncFronts>> | null>).value;
  if (got) {
    // The hub's Home speaks first, as it always has.
    note ||= got.note; more ||= got.more;
    // Whoever now has their own setup's sign-in no longer needs the AIOStreams one (their AIOStreams user goes on the next sync).
    // Asked only when someone has both, as the vault read at the start shows or as this sync just made.
    const both = (owner: string) => (vault.has(`${owner}/upstream`) || signedUp.has(owner)) && (vault.has(`${owner}/${VIA}`) || got.moved.has(owner));
    if (people.some(person => both(person.id)) || [...vault.keys()].some(name => name.endsWith('/upstream') && both(name.slice(0, -9))))
      await env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND kind = 'upstream' AND owner IN (SELECT owner FROM secrets WHERE hub = ? AND kind = ?)").bind(hub.id, hub.id, VIA).run();
  }
  // AIOStreams said what is wrong there: that is what this answers, the rest having been done all the same.
  if ('state' in up) return up;
  // Nothing can play: said over any other note once nothing more is left to do (learned:D-AD-6).
  if (note || more) return !plays && !more ? NOTHING : {state: 'partial', message: note, ...(more ? {more: true} : {})};
  // Every setup is in step, so none finds streams through the AIOStreams setup the hub moved away from: it is left behind now.
  const was = streamsMoved || vault.has(`${HUB_OWNER}/players-was`) ? await getSecret<Home>(env, hub.id, HUB_OWNER, 'players-was') : null;
  if (was?.at) await env.DB.batch([await leftOf(env, hub.id, HUB_OWNER, {...was, at: was.at}, 'players'), env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = 'players-was'").bind(hub.id, HUB_OWNER)]);
  return plays ? {state: 'ok'} : NOTHING;
}

/* Each person's own Jellyfin server on AIOMetadata. Worked out again on every sync from the hub, their group and themselves, and
   saved only when the result changed, so a change at the hub reaches everyone who has not changed that setting for themselves.
   Their streams come from the hub (streams.ts), which asks the hub's AIOStreams setup through their own variant: their address
   names neither the server nor the variant, so a change to either never saves their setup again. */
/* `also`: the other Home servers listed, on each of which a setup of theirs is kept while it is listed (setAside). `ready`: the next in line
   alone (tiers.ts), where their setup is kept ready (homesReady, below): after their setup in use is brought in step, they are behind there
   (HOME_BEHIND) when what it holds differs from it, or was given a day ago or more (FRESH_FOR: a hand edit in their setup in use reaches it
   that way, homesReady), written only when that changed (`behind`, as read). Just switched to one kept ready, their history is sent there
   (filled). `left`: they left the hub (api.ts, leave): their setup is not made or changed while they are away, and is not removed as
   one whose person is gone; brought back, theirs is made again with everyone's (src/graph.ts, `back`). */
async function syncFronts(env: Env, vault: Vault, hub: string, people: {id: string; name: string; want: Want; jf: string; streams: string; left?: boolean}[], keys: Keys, budget: Budget, aiom: ReturnType<typeof gate>, also: string[] = [], behind = new Map<string, string>(), ready: string[] = []): Promise<{note: string; more: boolean; moved: Set<string>}> {
  let note = '', more = false;
  const writes: D1PreparedStatement[] = [], moved = new Set<string>(), time = now();
  // Behind on the next in line: kept there with another sent (or none there yet, or given it a day ago or more). Written when that differs
  // from what was read, or when their setup changed in this pass (`was`: its sent before): a run that caught them up meanwhile, with what
  // they had before, may have let their marker go since it was read (homesReady).
  const marked = async (person: string, made: Catalogs, was?: string) => {
    if ((made.at ?? env.AIOM_ORIGIN) !== env.AIOM_ORIGIN) return null;
    const urls: string[] = [];
    for (const url of ready) {const one = await held<Catalogs>(env, vault, hub, person, readyKind(PLAYER, url)); if (!one?.uuid || one.sent !== made.sent || time - one.v >= FRESH_FOR) urls.push(url);}
    return JSON.stringify(urls) === (behind.get(person) ?? '[]') && (!urls.length || made.sent === was) ? null : behindRow(env, hub, person, urls);
  };
  // A few people at a time. What each says is taken in people order, so the note shown never depends on which answered first.
  const done = await inTurn(people.filter(person => !person.left).map(person => async () => {
    const was = (await held<Catalogs>(env, vault, hub, person.id, PLAYER))?.sent, one = await front(person);
    // Just switched to a setup kept ready: their history is sent there (filled), after their settings.
    const fill = 'made' in one.got && one.got.made.fill ? await aiom(() => filled(env, vault, hub, person.id, (one.got as {made: Catalogs}).made, budget)) : null;
    return {...one, fill, mark: 'made' in one.got ? await marked(person.id, one.got.made, was) : null};
  }), AIOM_AT_ONCE);
  async function front(person: typeof people[number]) {
    const kept = await held<Catalogs>(env, vault, hub, person.id, PLAYER), client = kept?.client ?? newToken('a');
    const wanted: Wanted = {...wantedOf(person.want, keys, person.want.settings.limit), jellyfinUserName: person.name, jellyfinAppPassword: client, jellyfinStreamUrl: person.streams, jellyfinResumeSource: 'auto', jellyfinUsers: [],
      // What production carries on AIOStreams' Home address and in its personas, here set on the person's own server.
      ageRating: RATING[person.want.settings.limit] ?? 'None', jellyfinSkipSource: person.want.settings.skip ? 'auto' : 'off',
      // Kids: a title with no rating could be anything, so it is left out too. Only then is it set, so nobody else's setup changes.
      ...(person.want.settings.limit === 'kids' ? {allowUnratedContent: false} : {})};
    const got = await aiom(() => syncHome(env, vault, hub, person.id, wanted, keys, budget, PLAYER, {client}, person.jf, also));
    if (!('made' in got)) return {person, got, write: null};
    // Just moved: its sign-in was made, checked and kept with the switch (moveHome; switching).
    if (got.via) return {person, got, write: null, switched: true};
    const at = `${got.made.at ?? env.AIOM_ORIGIN}/jellyfin/${got.made.uuid}`, had = await held<{user: string; pass: string; base: string}>(env, vault, hub, person.id, VIA);
    return {person, got, write: !had || had.user !== person.name || had.pass !== client || had.base !== at ? await putSecret(env, hub, person.id, VIA, {user: person.name, pass: client, base: at}) : null};
  }
  for (const {person, got, write, switched, fill, mark} of done) {
    if (!('made' in got)) {note ||= got.message; more ||= !!got.more;}
    if (fill) {note ||= fill.message ?? ''; more ||= !!fill.more;}
    if (write) {writes.push(write); moved.add(person.id);}
    if (mark) writes.push(mark);
    if (switched) moved.add(person.id);
  }
  // A setup whose person is gone is removed.
  const here = new Set(people.map(person => person.id));
  for (const name of vault.keys()) {
    const owner = name.endsWith(`/${PLAYER}`) ? name.slice(0, -PLAYER.length - 1) : ''; if (!owner || here.has(owner) || (budget.left -= 1) < 0) continue;
    await dropHome({...env, AIOM_ORIGIN: (await held<Catalogs>(env, vault, hub, owner, PLAYER))?.at ?? env.AIOM_ORIGIN}, hub, owner, PLAYER);
  }
  if (writes.length) await env.DB.batch(writes);
  return {note, more: more || budget.left < 0, moved};
}

/* Another AIOMetadata server is tried before the hub's setups move there (api.ts, setHost), by doing what a move does: a setup made
   there (with the hub's TMDB key, nobody's account), asked for its server's public info as a player app would, the server asked whether
   people's pages are on (their history is taken along through them), and the setup removed. Four calls. What answers: why it will not do,
   or what it will not do, in words. The setup tried is always removed, or left behind (left:) for the cron to remove. */
export async function tryServer(site: Env, hub: {id: string; data: string}, origin: string): Promise<{refused?: string; warning?: string}> {
  const env = hosted(site, JSON.parse(hub.data) as HubData), tmdb = await getSecret<string>(env, hub.id, HUB_OWNER, 'key:tmdb'), password = newToken('t');
  const made = await fetch(`${origin}/api/config/save`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({config: {apiKeys: {tmdb}, ...SEARCH_SETUP, catalogs: [], collections: [], jellyfinUserName: 'AIOHub', jellyfinAppPassword: newToken('a')}, password}), signal: AbortSignal.timeout(AT_ONCE_WAIT * 2)}).catch(() => null);
  const uuid = made?.status === 200 ? ((await made.json().catch(() => null)) as {userUUID?: string} | null)?.userUUID : null;
  if (!uuid) return {refused: made?.status === 401 || made?.status === 403 ? 'That AIOMetadata server doesn’t allow new setups, so the hub can’t move there. Nothing was changed.' : 'That AIOMetadata server didn’t make a setup when asked, so nothing was changed. Try again in a moment.'};
  const ask = (path: string) => fetch(`${origin}${path}`, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(AT_ONCE_WAIT)}).then(answer => answer.status === 200 ? answer.json() : null, () => null) as Promise<Record<string, unknown> | null>;
  const [info, pages] = await Promise.all([ask(`${MOUNT}/${uuid}/System/Info/Public`), ask('/api/own-page/status')]);
  const setup = {uuid, password, at: origin};
  if (!await removed(env, 'catalogs', setup)) await (await leftOf(env, hub.id, HUB_OWNER, setup, 'catalogs')).run();
  if (typeof info?.Id !== 'string') return {refused: 'That AIOMetadata server has its app side turned off, so your hub can’t use it. Nothing was changed.'};
  return pages?.enabled === true ? {} : {warning: 'Saved. That server can’t take people’s history along, so what they watched comes back a little at a time.'};
}
/* Removes one setup from AIOStreams. AIOStreams answers 400 "invalid details" for a setup that is already gone (seen on staging), so a
   second try after a half-done removal can finish; a 401, as for AIOMetadata (removed, below). Any other refusal means the setup may still be there. */
async function removeSetup(env: Env, players: Home): Promise<boolean> {
  const answer = await fetch(`${env.UP_ORIGIN}/api/v1/user`, {method: 'DELETE', headers: basic(players), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
  if (answer?.status === 200 || answer?.status === 404 || answer?.status === 401) return true;
  return answer?.status === 400 && ((await answer.json().catch(() => null)) as {error?: {code?: string}} | null)?.error?.code === 'USER_INVALID_DETAILS';
}
/* One setup of the hub's removed from its server, AIOStreams' or AIOMetadata's: true once it is gone there. A 401 is gone too, as a read
   takes it (lost: 401 or 404, above): the server holds no setup the hub's password opens (learned:L-AM-05). */
const GONE = [200, 401, 404];
const removed = (env: Env, kind: string, setup: {uuid: string; password: string; at?: string}) => kind === 'players' ? removeSetup({...env, UP_ORIGIN: setup.at ?? env.UP_ORIGIN}, setup)
  : fetch(`${setup.at ?? env.AIOM_ORIGIN}/api/config/delete-user/${setup.uuid}`, {method: 'DELETE', headers: JSON_HEADERS, body: JSON.stringify({password: setup.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).then(answer => GONE.includes(answer.status), () => false);
/* Every setup the hub has, made, being made or left behind (left:), with what kind of setup each is and the row it is kept in. */
async function setupsOf(env: Env, hub: string, behind = false) {
  // (By kind: `+hub` keeps SQLite from reading every secret of the hub by the key instead, and looks each kind up in secrets_kind, a
  // range for each family. In the key's order, as before.)
  const rows = (await env.DB.prepare(`SELECT owner, kind, value FROM secrets WHERE +hub = ?1 AND (kind IN (${behind ? "'players-was'" : "'players', 'players-was', 'catalogs', 'aiom', 'catalogs-new', 'aiom-new'"}) OR (kind >= ?2 AND kind < ?3)${behind ? '' : " OR (owner = ?4 AND kind >= ?5 AND kind < ?6 AND substr(kind, -8) != '-pending') OR (kind >= ?7 AND kind < ?8) OR (kind >= ?9 AND kind < ?10)"}) ORDER BY owner, kind`).bind(hub, LEFT, LEFT_TO, ...(behind ? [] : [HUB_OWNER, READY, `${READY}~`, `${PLAYER}${READY_HOME}`, `${PLAYER}${READY_HOME}~`, `catalogs${READY_HOME}`, `catalogs${READY_HOME}~`])).all<{owner: string; kind: string; value: string}>()).results;
  const out: {owner: string; row: string; kind: string; setup: {uuid: string; password: string; at?: string} | null; at: string}[] = [];
  for (const row of rows) {
    // (Kept ready on another server, Streams' or Home's: `<kind>@<host>`.)
    const value = await unseal<Catalogs & Moving & Left>(env, `${hub}/${row.owner}/${row.kind}`, row.value), kind = row.kind.startsWith(LEFT) ? value?.kind ?? '' : row.kind.includes('@') ? row.kind.slice(0, row.kind.indexOf('@')) : row.kind.replace(/-(was|new)$/, '');
    const setup = row.kind.endsWith(NEW) ? value?.made ?? null : value?.uuid && value.password ? value : null;
    // One being made that never heard back holds nothing to remove; one given up on (gaveUp) holds no password, and stays where it is.
    if ((row.kind.endsWith(NEW) || row.kind.includes('@')) && !setup) continue;
    out.push({owner: row.owner, row: row.kind, kind, setup, at: setup?.at ?? value?.at ?? (kind === 'players' ? env.UP_ORIGIN : env.AIOM_ORIGIN ?? '')});
  }
  return out;
}
/* Removes the hub's setups from AIOStreams and AIOMetadata, wherever each is, a few at a time. Each one removed goes from what the hub
   holds at once. What answers: the servers that did not confirm, by host, with how many setups stay on each. */
export async function removePlayers(site: Env, hub: {id: string; data: string}): Promise<{host: string; count: number}[]> {
  const env = hosted(site, JSON.parse(hub.data) as HubData), all = await setupsOf(env, hub.id);
  const done = await inTurn(all.map(one => () => one.setup ? removed(env, one.kind, one.setup) : Promise.resolve(false)), 4);
  const gone = all.filter((_, at) => done[at]), stays = new Map<string, number>();
  for (const one of all.filter((_, at) => !done[at])) {const host = hostOf(one.at); stays.set(host, (stays.get(host) ?? 0) + 1);}
  if (gone.length) await env.DB.batch(gone.map(one => env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, ?, ?)').bind(hub.id, one.owner, one.row, `${one.row}-pending`, one.row === PLAYER ? VIA : one.row)));
  return [...stays].map(([host, count]) => ({host, count}));
}
/* The setups left behind (left:), every hub's, removed by the cron: each once a day, LEAVING a run, and a 401 or 404 counts as gone
   (removed). One its server has not confirmed for LEAVE_FOR is never given up on (owner, 8 Dec: its keys may still be there): its password
   is kept and it is tried once a week (LATE_EVERY) until the server confirms it gone, marked `late` from then, which Needs a look says once
   (api.ts, needsNow). One given up on before that (`gaveUp`, no password) can't be tried, and goes as it did. A person's own setup left at a switch waits (`hold`) until their history is seen on
   the new one (history.ts, verify), however long that takes: it is the one place that may still hold what the copy lacks. Then its
   LEAVE_FOR counts from that moment. One left on a server that is now next in line on their hub's list (docs/dev/failover.md, Home) goes as any
   other: the one kept ready there is made afresh, and what the old one held waits for its history first as above (`hold`), so keeping it
   saved nothing and left two setups on someone else's server (failover leftovers 12 Dec, #4; learned:D-FO-2). Answers whether it called anyone (the run's step: index.ts). */
const LEAVING = 4;
export async function leaving(env: Env, time = now()): Promise<boolean> {
  // By a range on kind ('left:' up to 'left;', the next character), so the secrets_kind index answers it: a prefix by substr read the
  // whole table every run (572 rows at 100 people, measured; .private scale-20261205).
  // (With whether the person is still here: one held for someone removed since goes as any other.)
  const rows = (await env.DB.prepare("SELECT s.hub, s.owner, s.kind, s.value, EXISTS (SELECT 1 FROM people p WHERE p.hub = s.hub AND p.id = s.owner) AS here FROM secrets s WHERE s.kind >= ? AND s.kind < ?").bind(LEFT, `${LEFT.slice(0, -1)};`).all<{hub: string; owner: string; kind: string; value: string; here: number}>()).results;
  const due: {row: typeof rows[number]; left: Left}[] = [], writes: D1PreparedStatement[] = [], gone = new Set<string>();
  for (const row of rows) {
    const left = await unseal<Left>(env, `${row.hub}/${row.owner}/${row.kind}`, row.value), forget = env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(row.hub, row.owner, row.kind);
    if (!left || (left.gaveUp && time - left.gaveUp > LEAVE_FOR)) {writes.push(forget); gone.add(row.hub);}
    // Held while their history is not yet seen on their new setup: not tried, not given up on (history.ts, verify lets it go).
    else if (left.hold && row.here) continue;
    else if (!left.gaveUp && left.next <= time && due.length < LEAVING) due.push({row, left});
  }
  const done = await inTurn(due.map(({left}) => () => removed(env, left.kind, left)), 2);
  for (const [at, {row, left}] of due.entries()) {
    const where = [row.hub, row.owner, row.kind] as const;
    if (done[at]) writes.push(env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(...where));
    else {const late = time - left.since >= LEAVE_FOR; writes.push(await putSecret(env, ...where, {...left, tries: left.tries + 1, next: time + (late ? LATE_EVERY : 86_400), ...(late && !left.late ? {late: time} : {})}));}
  }
  if (due.length) writes.push(env.DB.prepare("INSERT INTO runs (job, at, count) VALUES ('leaving', ?1, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1").bind(time));
  if (writes.length) await env.DB.batch(writes);
  // A hub some of whose setups went this run: its Leaving notes for servers with none left go too (leavingTidied).
  for (const {row} of due.filter((_, at) => done[at])) gone.add(row.hub);
  for (const hub of gone) await leavingTidied(env, hub);
  return due.length > 0;
}
/* The note of a server taken off a list while its setups go (api.ts, leavingNoted; the Servers card's Leaving row) goes once none of its
   setups is left: only those keys, so a failover run writing the record meanwhile loses nothing. By the cron (leaving, above), as the
   setups go; never as the card is read. */
export async function leavingTidied(env: Env, hub: string) {
  const row = await env.DB.prepare("SELECT json_extract(items, '$.leaving') AS leaving FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND json_valid(items)").bind(hub, HUB_OWNER, FAILOVER).first<{leaving: string | null}>();
  const keys = Object.keys(row?.leaving ? JSON.parse(row.leaving) as Record<string, unknown> : {});
  if (!keys.length) return;
  const left = await leftShown(env, hub), stale = keys.filter(key => {const [side, url] = key.split(' '); return !left.some(one => one.side === side && one.host === hostOf(url) && one.count);});
  if (!stale.length) return;
  const paths = stale.length === keys.length ? ['$.leaving'] : stale.map(key => `$.leaving."${key.replace(/"/g, '')}"`);
  await env.DB.prepare(`UPDATE rows_cache SET items = json_remove(items, ${paths.map((_, n) => `?${n + 4}`).join(', ')}) WHERE hub = ?1 AND person = ?2 AND kind = ?3 AND json_valid(items)`).bind(hub, HUB_OWNER, FAILOVER, ...paths).run();
}
/* The hub's setup kept ready on every other listed Streams server (docs/dev/failover.md, Streams), by the cron: for one hub with a server
   behind (BEHIND), the oldest first, the setup on the server in use is read as its server holds it (one call: hand edits in its Advanced
   page come along, as a move carries them) and given to READY_AT_ONCE of the servers behind, each with the sources it does not offer
   taken out: saved over the setup kept there (one call), or made there first (two: made, then the form of its password an address
   carries). Each server has its own setup, password and all, kept in the vault (READY and its host). One that is not caught up stays
   behind and is tried again a few minutes on; one its server no longer holds is made again. A server taken off the list is not caught up
   (api.ts, setStreams, leaves its setup to be removed). What it answers: whether it called anyone (the run's step: index.ts). */
const READY_AT_ONCE = 2, READY_AGAIN = 300;
/* A listed server that keeps turning the hub's setup down: an answer, not silence (a make or a save refused with a 4xx; not a 401 or 404,
   which say the setup is lost there, and it is made again). How many tries in a row it refused, by hub and server (rows_cache, under
   '#hub', `refused:<side>@<host>`), until a run where it takes one; from REFUSED_SAYS the Servers card says so (api.ts). */
export const REFUSED = 'refused:', REFUSED_SAYS = 3;
export const refusedKind = (side: 'streams' | 'homes', url: string) => `${REFUSED}${side}@${hostOf(url)}`;
const turnedDown = (status: number | undefined) => !!status && status >= 400 && status < 500 && status !== 401 && status !== 404;
const refusedRows = (env: Env, hub: string, side: 'streams' | 'homes', refused: Set<string>, took: Set<string>) => [
  ...[...took].map(url => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB_OWNER, refusedKind(side, url))),
  ...[...refused].filter(url => !took.has(url)).map(url => env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '1') ON CONFLICT (hub, person, kind) DO UPDATE SET items = CAST(rows_cache.items AS INTEGER) + 1").bind(hub, HUB_OWNER, refusedKind(side, url), now()))];
/* A Streams server taken off the list: the setup kept ready there is left behind, to be removed by the cron (leaving), as any old one. */
export async function unlisted(env: Env, hub: string, url: string): Promise<D1PreparedStatement[]> {
  const kind = `${READY}${hostOf(url)}`, setup = await getSecret<Home>(env, hub, HUB_OWNER, kind);
  return [...(setup ? [await leftOf(env, hub, HUB_OWNER, {...setup, at: setup.at ?? url}, 'players')] : []), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, ?)').bind(hub, HUB_OWNER, kind, `${kind}-pending`)];
}
export async function ready(site: Env): Promise<boolean> {
  const row = await site.DB.prepare('SELECT r.hub, r.items, h.data FROM rows_cache r JOIN hubs h ON h.id = r.hub WHERE r.kind = ? AND r.person = ? AND r.at <= ? ORDER BY r.at LIMIT 1').bind(BEHIND, HUB_OWNER, now()).first<{hub: string; items: string; data: string}>();
  if (!row) return false;
  const data = JSON.parse(row.data) as HubData, env = hosted(site, data), hub = row.hub, listed = (data.streamsAlso ?? []).filter(one => one.url !== env.UP_ORIGIN);
  // Only the next in line is made ready (tiers.ts): a marker naming another listed server is let go.
  const next = nextOf(healthsOf((await healthQuery(site).first<{items: string}>())?.items), 'streams', listed.map(one => one.url));
  let behind: string[] = []; try {behind = (JSON.parse(row.items) as string[]).filter(url => url === next);} catch {/* none */}
  const raw = (await site.DB.prepare("SELECT value FROM secrets WHERE hub = ? AND owner = ? AND kind = 'players'").bind(hub, HUB_OWNER).first<{value: string}>())?.value ?? null;
  const players = await unseal<Home>(env, `${hub}/${HUB_OWNER}/players`, raw);
  // Written only over the marker and the setup in use as read: a list saved (api.ts, setStreams) or a change synced (setups, `behind`)
  // while this run calls wins, and what it did is looked at again next run, as what it gave may be from before the change.
  const asRead = "AND items = ?4 AND (SELECT value FROM secrets WHERE hub = ?1 AND owner = ?2 AND kind = 'players') IS ?5";
  const due = listed.filter(one => behind.includes(one.url)), later = (left: string[]) => left.length
    ? site.DB.prepare(`UPDATE rows_cache SET items = ?6, at = ?7 WHERE hub = ?1 AND person = ?2 AND kind = ?3 ${asRead}`).bind(hub, HUB_OWNER, BEHIND, row.items, raw, JSON.stringify(left), now() + READY_AGAIN)
    : site.DB.prepare(`DELETE FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind = ?3 ${asRead}`).bind(hub, HUB_OWNER, BEHIND, row.items, raw);
  // (Nothing listed is behind; or the hub is moving to another server, which its own sync does first.)
  if (!due.length || !players || (players.at ?? env.UP_ORIGIN) !== env.UP_ORIGIN) {await later(due.map(one => one.url)).run(); return false;}
  const stored = await storedOf({...players, at: players.at ?? env.UP_ORIGIN}, AT_ONCE_WAIT), done = new Set<string>(), refused = new Set<string>(), writes: D1PreparedStatement[] = [];
  if (stored) for (const one of due.slice(0, READY_AT_ONCE)) {
    const kind = `${READY}${hostOf(one.url)}`, there = {...env, UP_ORIGIN: one.url}, config = forServer(structuredClone(stored), one.missing);
    let setup = await getSecret<Home>(env, hub, HUB_OWNER, kind);
    if (setup) {
      const write = await fetch(`${one.url}/api/v1/user`, {method: 'PUT', headers: {...basic(setup), 'content-type': 'application/json'}, body: JSON.stringify({config}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
      // Not held there any more: made again on the next try.
      if (write?.status === 401 || write?.status === 404) {writes.push(env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, HUB_OWNER, kind)); continue;}
      if (write?.status !== 200) {if (turnedDown(write?.status)) refused.add(one.url); continue;}
    } else {
      // A make that never heard back holds its claim LOST_AGAIN, then it is made again (the first may be left there, unknown).
      await env.DB.prepare("DELETE FROM ops WHERE hub = ? AND kind = 'create-players' AND target = ? AND state = 'requested' AND created <= ?").bind(hub, `ready@${hostOf(one.url)}`, now() - LOST_AGAIN).run();
      const made = await create(there, hub, config, data.defaults.debrid, `ready@${hostOf(one.url)}`, [env.DB.prepare("DELETE FROM ops WHERE hub = ? AND kind = 'create-players' AND target = ?").bind(hub, `ready@${hostOf(one.url)}`)], kind);
      // (An error is an answer turning it down: create.)
      if ('state' in made) {if (made.state === 'error') refused.add(one.url); continue;}
      setup = made;
    }
    if (!setup.enc) {
      const read = await fetch(`${one.url}/api/v1/user`, {headers: basic(setup), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
      const enc = read?.status === 200 ? ((await read.json().catch(() => null)) as {data?: {encryptedPassword?: string}} | null)?.data?.encryptedPassword : null;
      if (!enc) continue;
      writes.push(await putSecret(env, hub, HUB_OWNER, kind, {...setup, enc}));
    }
    done.add(one.url);
  }
  // What was given is what the one in use holds, so a sync that finds it unchanged marks nothing behind again (setups, `behind`). Over the
  // one read alone, after the marker (which reads it).
  if (stored && !players.sent) writes.push(env.DB.prepare("UPDATE secrets SET value = ? WHERE hub = ? AND owner = ? AND kind = 'players' AND value = ?").bind(await seal(env, `${hub}/${HUB_OWNER}/players`, {...players, sent: (await sha(JSON.stringify(stored))).slice(0, 16)}), hub, HUB_OWNER, raw));
  await env.DB.batch([later(due.map(one => one.url).filter(url => !done.has(url))), ...writes, ...refusedRows(env, hub, 'streams', refused, done), env.DB.prepare("INSERT INTO runs (job, at, count) VALUES ('streams-ready', ?1, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1").bind(now())]);
  return true;
}
/* Each person's setup kept ready on every other listed Home server (docs/dev/failover.md, Home), by the cron: for one hub with people behind
   (HOME_BEHIND), the oldest first, a few people a run within HOME_CALLS: their setup in use read as its server holds it (one call: hand
   edits in it come along, as a move carries them), and given to each listed server they are behind on: saved over the one kept there (a
   read and a write), or made there (one; its password in the vault before it is asked for). Each kept with what was last sent to the one
   in use (`sent`), so the sync sees when it falls behind again. History is not given: it is filled at a switch (filled). Not while their
   setup in use is on another server or being made again (their sync does that first). One that is not caught up is tried again a few
   minutes on; one its server no longer holds is made again. One kept on a server no longer listed (taken off, or now the one in use) is set
   aside (left behind, or kept ready: setAside). What it answers: whether it called anyone (the run's step: index.ts). */
const HOME_PEOPLE = 4, HOME_CALLS = NODES.ready.calls, FRESH_FOR = 86_400;
export async function homesReady(site: Env): Promise<boolean> {
  const time = now(), due = (await site.DB.prepare(`SELECT r.hub, r.person, r.items, h.data FROM rows_cache r JOIN hubs h ON h.id = r.hub
    WHERE r.kind = ?1 AND r.at <= ?2 AND ${stayed('r.hub', 'r.person')} AND r.hub = (SELECT q.hub FROM rows_cache q WHERE q.kind = ?1 AND q.at <= ?2 AND ${stayed('q.hub', 'q.person')} ORDER BY q.at LIMIT 1) ORDER BY r.at LIMIT ${HOME_PEOPLE}`).bind(HOME_BEHIND, time).all<{hub: string; person: string; items: string; data: string}>()).results;
  if (!due.length) return false;
  const hub = due[0].hub, data = JSON.parse(due[0].data) as HubData, env = hosted(site, data), origin = env.AIOM_ORIGIN ?? '', also = homesOf(data, origin);
  // Only the next in line is made ready (tiers.ts): a marker naming another listed server is let go.
  const next = nextOf(healthsOf((await site.DB.prepare("SELECT items FROM rows_cache WHERE hub = '#site' AND person = '#hub' AND kind = 'servers'").first<{items: string}>())?.items), 'home', also), readyAt = next ? [next] : [];
  const rows = (await env.DB.prepare(`SELECT owner, kind, value FROM secrets WHERE hub = ?1 AND owner IN (SELECT value FROM json_each(?2)) AND (kind IN (?3, ?4) OR (kind >= ?5 AND kind < ?6))`)
    .bind(hub, JSON.stringify(due.map(row => row.person)), PLAYER, `${PLAYER}${NEW}`, `${PLAYER}${READY_HOME}`, `${PLAYER}${READY_HOME}~`).all<{owner: string; kind: string; value: string}>()).results;
  const vault = vaultFrom(rows), writes: D1PreparedStatement[] = [], took = new Set<string>(), refused = new Set<string>();
  let calls = 0, worked = false;
  const load = (at: string, setup: {uuid: string; password: string}) => fetch(`${at}/api/config/load/${setup.uuid}`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({password: setup.password}), signal: AbortSignal.timeout(AT_ONCE_WAIT)})
    .then(async answer => answer.status === 200 ? ((await answer.json().catch(() => null)) as {config?: Record<string, unknown>} | null)?.config ?? null : answer.status === 401 || answer.status === 404 ? 'lost' as const : null, () => null);
  for (const {person, items} of due) {
    const inUse = await held<Catalogs>(env, vault, hub, person, PLAYER), kinds = rows.filter(row => row.owner === person && row.kind.startsWith(`${PLAYER}${READY_HOME}`)).map(row => row.kind);
    // Written only over their marker and their setup in use as read: a list saved (api.ts, setHomes) or their setup synced while this run
    // calls wins, and what it did is looked at again next run, as what it gave may be from before the change.
    const raw = rows.find(row => row.owner === person && row.kind === PLAYER)?.value ?? null, asRead = `AND items = ?4 AND (SELECT value FROM secrets WHERE hub = ?1 AND owner = ?2 AND kind = '${PLAYER}') IS ?5`;
    const later = (urls: string[], wait: number) => urls.length
      ? env.DB.prepare(`UPDATE rows_cache SET items = ?6, at = ?7 WHERE hub = ?1 AND person = ?2 AND kind = ?3 ${asRead}`).bind(hub, person, HOME_BEHIND, items, raw, JSON.stringify(urls), time + wait)
      : env.DB.prepare(`DELETE FROM rows_cache WHERE hub = ?1 AND person = ?2 AND kind = ?3 ${asRead}`).bind(hub, person, HOME_BEHIND, items, raw);
    // Kept on a server no longer listed: set aside. (One on the server now in use waits while they are not on it yet: Use this one now
    // switches them to it.)
    const moving = !inUse?.uuid || (inUse.at ?? origin) !== origin || vault.has(`${person}/${PLAYER}${NEW}`);
    for (const kind of kinds.filter(kind => !also.some(url => readyKind(PLAYER, url) === kind) && !(moving && kind === readyKind(PLAYER, origin)))) {
      const one = await held<Catalogs>(env, vault, hub, person, kind);
      if (one?.uuid && one.at) writes.push(writeRows(env, hub, await sealedRows(env, hub, [setAside(person, PLAYER, one as Catalogs & {at: string}, [], time, !!one.unread)])));
      writes.push(env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind IN (?, ?)').bind(hub, person, kind, `${VIA}${kind.slice(PLAYER.length)}`));
    }
    if (moving) {writes.push(later(readyAt, READY_AGAIN)); continue;}
    const behind: {url: string; ready: Catalogs | null}[] = [];
    for (const url of readyAt) {const ready = await held<Catalogs>(env, vault, hub, person, readyKind(PLAYER, url)); if (!ready?.uuid || ready.sent !== inUse.sent || time - ready.v >= FRESH_FOR) behind.push({url, ready: ready?.uuid ? ready : null});}
    if (!behind.length) {writes.push(later([], 0)); continue;}
    const need = 1 + behind.reduce((sum, one) => sum + (one.ready ? 2 : 1), 0);
    // (The run's share spent: the rest wait for the next run. One person always goes, whatever they need: seven calls at most.)
    if (calls && calls + need > HOME_CALLS) break;
    calls += need; worked = true;
    const config = await load(origin, inUse);
    if (!config || config === 'lost') {writes.push(later(behind.map(one => one.url), READY_AGAIN)); continue;}
    // (`held`: what it holds, hashed: a copy given the same a day ago is only noted as fresh, no call to its server.)
    const {configVersion: _, ...given} = config as Record<string, unknown> & {configVersion?: number}, done = new Set<string>(), heldNow = (await sha(JSON.stringify(given))).slice(0, 16);
    const keptAs = (url: string, setup: {uuid: string; password: string}): Catalogs => ({uuid: setup.uuid, password: setup.password, v: time, sent: inUse.sent, held: heldNow, at: url, ...(inUse.client ? {client: inUse.client} : {}), ...(inUse.shape ? {shape: inUse.shape} : {}), ...(inUse.charts ? {charts: inUse.charts} : {})});
    for (const {url, ready} of behind) {
      const kind = readyKind(PLAYER, url);
      if (ready && ready.sent === inUse.sent && ready.held === heldNow) {writes.push(await putSecret(env, hub, person, kind, {...ready, v: time})); done.add(url); took.add(url); continue;}
      if (ready) {
        const there = await load(url, ready);
        // Not held there any more: made again on the next try.
        if (there === 'lost') {writes.push(env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, person, kind)); continue;}
        if (!there) continue;
        const write = await fetch(`${url}/api/config/update/${ready.uuid}`, {method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({config: given, password: ready.password, baseVersion: there.configVersion}), signal: AbortSignal.timeout(AT_ONCE_WAIT)}).catch(() => null);
        if (write?.status !== 200) {if (turnedDown(write?.status)) refused.add(url); continue;}
        const {unread: _u, since: _s, ...was} = ready;
        writes.push(await putSecret(env, hub, person, kind, {...was, ...keptAs(url, ready), ...(ready.unread ? {unread: true, since: ready.since} : {})}));
      } else {
        // Its password in the vault before it is asked for, so one made and not heard back from is never one the hub knows nothing of.
        const password = newToken('c');
        await (await putSecret(env, hub, person, kind, {uuid: '', password, at: url, v: 0, sent: ''})).run();
        const answer = await fetch(`${url}/api/config/save`, {method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({config: given, password}), signal: AbortSignal.timeout(AT_ONCE_WAIT * 2)}).catch(() => null);
        const uuid = answer?.status === 200 ? ((await answer.json().catch(() => null)) as {userUUID?: string} | null)?.userUUID : null;
        if (!uuid) {if (turnedDown(answer?.status)) refused.add(url); continue;}
        writes.push(await putSecret(env, hub, person, kind, keptAs(url, {uuid, password})));
      }
      done.add(url); took.add(url);
    }
    const left = behind.map(one => one.url).filter(url => !done.has(url));
    writes.push(later(left, left.length ? READY_AGAIN : 0));
  }
  writes.push(...refusedRows(env, hub, 'homes', refused, took), env.DB.prepare("INSERT INTO runs (job, at, count) VALUES ('homes-ready', ?1, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1").bind(time));
  await env.DB.batch(writes);
  return worked;
}
/* A Home server taken off the list (api.ts, setHomes): every setup kept ready there is set aside, to be removed by the cron (leaving) as any
   old one, a person's own held until its history is read when it was in use until a switch (unread); the sign-ins made there while one stood
   in (front.ts, readyFor) go. One query; the writes answer. */
export async function unlistedHome(env: Env, hub: string, url: string): Promise<D1PreparedStatement[]> {
  const suffix = `${READY_HOME}${hostOf(url)}`, rows = (await env.DB.prepare('SELECT owner, kind, value FROM secrets WHERE hub = ? AND kind IN (?, ?)').bind(hub, `${PLAYER}${suffix}`, `catalogs${suffix}`).all<{owner: string; kind: string; value: string}>()).results;
  const aside: [string, string, unknown][] = [];
  for (const row of rows) {
    const one = await unseal<Catalogs>(env, `${hub}/${row.owner}/${row.kind}`, row.value), kind = row.kind.slice(0, -suffix.length);
    if (one?.uuid) aside.push(setAside(row.owner, kind, {...one, at: one.at ?? url}, [], now(), kind === PLAYER && !!one.unread));
  }
  return [...(aside.length ? [writeRows(env, hub, await sealedRows(env, hub, aside))] : []), env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND kind IN (?, ?, ?)').bind(hub, `${PLAYER}${suffix}`, `catalogs${suffix}`, `${VIA}${suffix}`)];
}
/* A side's next in line changed (tiers.ts; failover.ts, api.ts): it is made ready by the runs. Home: each person whose setup kept there is
   missing or not in step with theirs in use is behind on it (HOME_BEHIND, for homesReady); one in step there costs nothing. Streams: the
   hub's setup is behind there (BEHIND, for ready), and on no other. One query; the writes answer. */
export async function readyNext(env: Env, hub: string, side: 'home' | 'streams', url: string): Promise<D1PreparedStatement[]> {
  if (side === 'streams') return [behindAll(env, hub, [url])];
  const kind = readyKind(PLAYER, url), rows = (await env.DB.prepare('SELECT owner, kind, value FROM secrets WHERE hub = ? AND kind IN (?, ?)').bind(hub, PLAYER, kind).all<{owner: string; kind: string; value: string}>()).results;
  const vault = vaultFrom(rows), out: D1PreparedStatement[] = [];
  for (const row of rows.filter(one => one.kind === PLAYER)) {
    const inUse = await held<Catalogs>(env, vault, hub, row.owner, PLAYER), ready = await held<Catalogs>(env, vault, hub, row.owner, kind);
    if (!inUse?.uuid || (ready?.uuid && ready.sent === inUse.sent)) continue;
    out.push(env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, json_array(?5))
      ON CONFLICT (hub, person, kind) DO UPDATE SET items = CASE WHEN EXISTS (SELECT 1 FROM json_each(rows_cache.items) WHERE value = ?5) THEN rows_cache.items ELSE json_insert(rows_cache.items, '$[#]', ?5) END, at = min(rows_cache.at, excluded.at)`).bind(hub, row.owner, HOME_BEHIND, now(), url));
  }
  return out;
}
/* The setups left behind, for the manager (the Servers card, Background work): by server, how many are still to be removed, of those how
   many have been for over LEAVE_FOR (`late`: tried weekly now), and how many were given up on before 8 Dec; and the AIOStreams setup kept
   while a move finishes counts as one to be removed. Nothing but hosts and counts. */
export async function leftShown(env: Env, hub: string) {
  const by = new Map<string, {side: 'home' | 'streams'; host: string; count: number; gaveUp: number; held: number; late: number}>(), all = await setupsOf(env, hub, true);
  // (`held`: those waiting for their history to be read.)
  // By side as well as host: one host may serve both (an AIOStreams setup is the hub's 'players'; the rest are Home's).
  for (const one of all) {
    const host = hostOf(one.at), side = one.kind === 'players' ? 'streams' as const : 'home' as const, seen = by.get(`${side} ${host}`) ?? {side, host, count: 0, gaveUp: 0, held: 0, late: 0}, left = one.setup as Partial<Left> | null;
    if (left) {seen.count++; if (left.hold) seen.held++; if (left.late) seen.late++;} else seen.gaveUp++;
    by.set(`${side} ${host}`, seen);
  }
  return [...by.values()];
}
