// The site's own API: managers' accounts, the hub they run, and what an invited person may change about themselves.
// What reaches the streaming server goes through ./native.
import {AVATAR_GALLERY_URL, AVATAR_MANIFEST_MAX, AVATAR_SOURCES_MAX, isAvatarUrl} from '../src/avatars';
import {SHEET_KIND, SHEET_MAX, SLEEVE_MAP, settingsOf as sleeveSettingsOf, sleeveNameOf, VERSION as SLEEVE_VERSION, tagOf} from './sleeve';
import {BACK_KEY, backOf, cleared, differing, keepBack, keptOnDevice, labelOf as settingLabel, valueOf} from './sleeveback';
import type {SleeveKept} from './sleeve';
import {FILE_MAX, sleeveFile} from './sleevefile';
import {outsideLine} from './sheetcheck';
import {NO_ANSWER, carry, plan, sendingSince, synced} from './carry';
import {skip, skippedOf} from './drift';
import type {LeadPlay, OwnNeed} from '../src/data';
import {BUSY_FOR, BUSY_LONG, BUSY_SEEN, busyOf, leadOf} from '../src/data';
import {ACCENTS, HUB_KINDS, HUB_NEED, LEFT_SAID, MEMBER_KINDS, heardNow, hubNear, hubNearSaid, hubNeedsOf, hubReached, inAbout, playsAnywhere, leftOf, needsOf as needsOfPeople, actsOn, untilReset, SIGNIN_LAST} from '../src/data';
import {FOR_YOU_KINDS, PAUSED_HEARD, PICKABLE, SHELF_TITLES, current as currentRows, defaultAddons, defaultRows, defaultSettings, isPlace, PLACE_SHOWN, STARTING_BUDGET, AUDIO_MODES, SUBTITLE_MODES, WATCHED, labelNamed, pickable, storedWatched, loginOf, traktRows} from '../src/data';
import {COUNTRIES, listLink, sentKindOf, yearShown} from '../src/data';
import {boxdPage} from './linkrows';
import {addonTroubleOf, addonTroubleQuery} from './addons';
import {sourcesFound} from './found';
import {PICK_ORDER, START, changesFrom, groupHome, groupsInOrder, hubHome, ownOn, peopleInOrder, personBase, settingsOf, sharesFor, wholeAsPlaces, withKids} from '../src/data';
import type {Addon, FolderChange, HomeChange, Hub, Kept, Overrides, Row, Settings} from '../src/data';
import {settle, unsettledIn} from './homes';
import type {Busy, Player} from './members';
import {PIN_NOTES, circleInNote, circleOutNote, linesOf, managerNote} from './members';
import {challenge, created, firstUse, signed} from './passkeys';
import type {Scope} from './passkeys';
import {BEHIND, HOME_BEHIND, HUB_OWNER, SUBSOURCE, REFUSED, REFUSED_SAYS, SETUPS, SETUPS_OWNER, SETUPS_VERSION, behindAll, leftShown, previews, refusedKind, readyNext, removePlayers, syncInTurn, tryServer, unlisted, unlistedHome} from './native';
import {FAILOVER, NOTIFY, homesAfter, keptOf, namer, needsOf, sendAddress, sendTo} from './failover';
import {KEEP, failingOf, healthKey, healthQuery, healthsOf, nextOf} from './tiers';
import type {Healths, Side} from './tiers';
import {NOTICE, NOTICE_PAGE, callNow, cleanAddress, changed as homeChanged} from './notice';
import {APPROVE_SAID, PIN_FORGET, PIN_FREE, approveCode, copied, forgetHub, forgetSeats, notMe, pinWait, prefsAs, wasOn, SIGNIN_FAILING} from './front';
import {reportStops} from './stops';
import {leftBehind, look} from './look';
import {appRows} from './approws';
import {Said, answer as answerTogether, answerAsk, askedBy, burstOf, end as endTogether, groupSaid, invitedBy, leave as leaveTogether, leaveNow, setFindable, shareEntry, shownTo, start as startTogether, waitingOn} from './together';
import {ACCOUNT_REFUSED, APP_REFUSED, EARLIER, LINK, NEAR as WAIT_SAID, PAUSE, answered, deliver, disconnect, forgetTrakt, keepLink, links, lookup, read, stopSending, syncOn, traktPause, waitingList} from './trakt';
import type {Link} from './trakt';
import {checkKey, hubAccount, keyOf, mdblist, type HubKey} from './mdblist';
import {dayHour} from './recs';
import {pass, turnEvery} from './sync';
import {STEPS} from './steps';
import {SUGGEST, offered, offeredKeys, start as startLevel} from './level';
import {clearFound, forgetHearts, foundOf, heartsOn, mayHeart, noteHearts, turnHearts} from './hearts';
import {EMPTY, PLAYED, PLAYED_ON, SEE_NOW, SILENT, emptyRows, forgetEmpty, forgetWatchlist, interestRule, rows, seeNowIn} from './rows';
import {SEE_NOW_NAME, keepSeeNow, makeList} from './seenow';
import {PAIRS, copy, forgetShown, moving, saves, shown} from './places';
import {forgetMarks, sendsMoves} from './listmoves';
import {because} from './suggest';
import {countryOf as chartPlace, detailOf, homesOf, kindsOf, namesOf, pickFromAgain, pickHour, pickingFor, placeAsked, queueAsk, unrested} from './foryou';
import {codeIn, countriesOf} from './limit';
import {LIKED_ROW, SHELF, SHELF_ROW, likedList, mdblistLists, shelfFrom, shelfId, shelved, traktLists, wantsShelf} from './shelf';
import {MOST_SHARED, SHAREABLE, share, sharesFrom, sharesQuery, sharesShown, unshare} from './shared';
import type {Trouble} from './servers';
import {QUIET, opensQuery, streamsQuery, troubleQuery} from './servers';
import {dueQuery, keeping, voided} from './kept';
import {marks, spread} from './graph';
import {DAILY_HOUR} from '../src/graph';
import {BACKUP_TABLES, backupHeader, backupPage, restoreHub, restorePage, stampFor, stamped, unrestored} from './backup';
import {FORMAT, VERSION} from '../src/backup';
import {forgetAnswers} from './source';
import {A_TEST, TURNED_ON, cleanDevice, drop as dropPush, keep as keepPush, labelOf, publicKey, pushTo, sentOf, turnedOff} from './push';
import {readsOf, readsQuery} from './reads';
import {HUB, added as addedToday, budgetOf, countAs, countsQuery, hoursAsked, hubAdded, hubToday, limitOf, paceOf, pastOf, rateAsk, ratedAs, shapeAsk, shapedAs, shareOf, tenth, today, todayOf} from './requests';
import type {CountRow} from './requests';
import {forgetTallies} from './requests';
import {DOWN_FOR, downAnswer, isDown} from './down';
import type {Env} from './util';
import {keepZone, knownZone, yearOf} from './year';
import {WEEK, finishedIn, momentsOf, readSittings, shown as shownNow, within, whoseOf} from './sittings';
import type {Trail} from './sittings';
import type {Whose} from './sittings';
import {availableQuery} from './available';
import {bring, broughtJobs, broughtState} from './brought';
import {knownUptimes, pickableOf, reachOf, shuffled, uptimeOf, uptimeOff} from './uptime';
import type {Uptime} from './uptime';
import {TESTING, TOOK, USED, WAITED, allowance, runEvery, blocked, stayed, pausedOf, checkPassword, failed, getSecret, guesses, hashPassword, hosted, logged, loggedOn, newCode, newId, newKey, newPassword, newPin, newRecoveryCode, newToken, now, plain, putSecret, routeOf, same, seal, sha, stamp, unseal, webPlayer} from './util';

const TAKEN = 'Someone in this hub already has that name';
class Bad extends Error {constructor(public status: number, message: string, public until = 0) {super(message);}}
/* Says why something of a person's could not be done; when Trakt asked the hub to wait, until when, so the page can say the time. */
const refuse = async (env: Env, hub: string, person: string, got: {error: string; status?: number}): Promise<never> => {
  throw new Bad(got.status ?? 409, got.error, got.error === NO_ANSWER.trakt.error ? await traktPause(env) : 0);
};
const bad = (status: number, message: string): never => {throw new Bad(status, message);};
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', 'cache-control': 'no-store', ...headers}});
// AS + person id: a person's session made by signing in on that person's link (their password or passkey, as anyone's) in a
// browser where their hub's manager is signed in: held beside the manager's own (COOKIE), so the manager's view and the person's
// view can be open side by side. A tab in the person's view says so with the x-as header.
const COOKIE = 'hub_s', AS = 'hub_p_', MONTH = 30 * 86400;
/* Until 2026-11-28 a manager's browser was let into a joined person's page from their link with no password. A sign-in as a
   person that sits with a manager's in one browser (AS) and was made before this moment may be one of those,
   so it no longer counts (whoIs) nor opens their link (heldFor): the link asks for the password. Its age is read from when it began
   (`started`; for one made before sign-ins were recorded, migration 0088 set that from its expiry, a MONTH after it was made). Nothing
   made after this moment is touched. */
const ASKED_SINCE = Date.UTC(2026, 10, 28, 22) / 1000;
const cookieOf = (request: Request, name: string) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(request.headers.get('cookie') ?? '')?.[1];
const asOf = (request: Request) => {const id = request.headers.get('x-as') ?? ''; return /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? id : '';};
const heldOf = (request: Request) => [...(request.headers.get('cookie') ?? '').matchAll(/(?:^|;\s*)hub_p_([a-z0-9-]+)=([^;]+)/g)].map(m => ({person: m[1], token: m[2]}));
const cookie = (value: string, age: number, name = COOKIE) => ({'set-cookie': `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`});

/* ---------- what may be stored ---------- */
const text = (value: unknown, max: number, what: string): string => typeof value === 'string' && value.length <= max ? value : bad(400, `${what} is not valid`);
const flag = (value: unknown) => value === true;
const list = (value: unknown, max: number, each: number, what: string) => Array.isArray(value) && value.length <= max ? value.map(item => text(item, each, what)) : bad(400, `${what} is not valid`);
const oneOf = <T extends string>(value: unknown, options: readonly T[], what: string): T => options.includes(value as T) ? value as T : bad(400, `${what} is not valid`);
/* `kept`: the rows as stored. A row is sent with up to 80 folders, unless it is kept with more (one saved with more before the limit, as
   Genres once was at 97): then up to as many as it holds, so a save that leaves it as it is goes through. */
function cleanRows(value: unknown, kept?: Row[] | null): Row[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.length > 200) bad(400, 'Home rows are not valid');
  const seen = new Set<string>(), held = (id: string, of: 'covers' | 'tiles') => kept ? Math.max(0, ...[...kept, ...currentRows(kept)].filter(row => row.id === id).map(row => row[of]?.length ?? 0)) : 0;
  const fits = (list: unknown, id: string, of: 'covers' | 'tiles'): list is Record<string, unknown>[] => Array.isArray(list) && (list.length <= 80 || list.length <= held(id, of));
  // Each row is kept as it reads today (current, in data.ts).
  return currentRows((value as Record<string, unknown>[]).map(item => {
    const id = text(item?.id, 120, 'Row'); if (seen.has(id)) bad(400, 'A row is listed twice'); seen.add(id);
    // A For you place is named by what is picked for it each day, never by a name saved with it.
    const row: Row = {id, title: isPlace(id) ? PLACE_SHOWN.title : text(item.title, 160, 'Row title'), kind: isPlace(id) ? PLACE_SHOWN.kind : text(item.kind, 80, 'Row'), source: isPlace(id) ? PLACE_SHOWN.source : text(item.source, 400, 'Row'), origin: oneOf(item.origin, ['hub', 'group', 'own'] as const, 'Row'), on: flag(item.on)};
    if (item.core === true) row.core = true;
    // A row added by a list's link keeps that list's page (data.ts, listLink): as sent, or as kept where a save does not carry it (a page
    // opened before the link was kept: worker/linkrows.ts).
    const link = listLink(id, item.link) ?? (item.link === undefined ? kept?.find(row => row.id === id)?.link : undefined);
    if (link) row.link = link;
    // Shown shuffled on this Home: any row (learned:D-RW-2; native.ts, mixedBy).
    if (item.shuffle === true) row.shuffle = true;
    if (item.covers !== undefined) row.covers = fits(item.covers, id, 'covers') ? item.covers.map(cover => ({title: text(cover?.title, 120, 'Folder name'), image: text(cover.image, 400, 'Folder'), ...(cover.hidden === true ? {hidden: true} : {})})) : bad(400, 'Folders are not valid');
    if (item.tiles !== undefined) row.tiles = fits(item.tiles, id, 'tiles') ? item.tiles.map(tile => ({id: text(tile?.id, 120, 'Folder'), ...(tile.title !== undefined ? {title: text(tile.title, 120, 'Folder name')} : {}), ...(tile.hidden === true ? {hidden: true} : {}),
      // Its place on a Home kept as its changes (src/data.ts, Tile).
      ...(tile.after !== undefined ? {after: tile.after === null ? null : text(tile.after, 120, 'Folder')} : {})})) : bad(400, 'Folders are not valid');
    return row;
  }));
}
/* A Home's changes as sent (src/data.ts, HomeChange): each row once; a row added here is cleaned as any row is (cleanRows). */
const bool = (value: unknown, what: string) => typeof value === 'boolean' ? value : bad(400, `${what} is not valid`);
const placeOf = (value: unknown) => value === null ? null : text(value, 400, 'Row');
function cleanHome(value: unknown, kept?: HomeChange[]): HomeChange[] {
  if (!Array.isArray(value) || value.length > 300) bad(400, 'Home is not valid');
  const seen = new Set<string>();
  return (value as Record<string, unknown>[]).map(item => {
    const id = text(item?.id, 400, 'Row'); if (seen.has(id)) bad(400, 'A row is listed twice'); seen.add(id);
    const out: HomeChange = {id};
    // (A row added here may hold as many folders as it was kept with: cleanRows, kept.)
    if (item.added !== undefined) {const held = kept?.find(change => change.id === id)?.added, [row] = cleanRows([{...(item.added && typeof item.added === 'object' ? item.added : bad(400, 'Row is not valid')), id}], held && [held]) ?? []; if (row) out.added = row;}
    if (item.on !== undefined) out.on = bool(item.on, 'Row');
    if (item.title !== undefined) out.title = text(item.title, 160, 'Row title');
    if (item.shuffle !== undefined) out.shuffle = bool(item.shuffle, 'Row');
    if (item.after !== undefined) out.after = placeOf(item.after);
    if (item.folders !== undefined) out.folders = Array.isArray(item.folders) && item.folders.length <= 120 ? (item.folders as Record<string, unknown>[]).map(folder => {
      const each: FolderChange = {id: text(folder?.id, 400, 'Folder')};
      if (folder.after !== undefined) each.after = placeOf(folder.after);
      if (folder.title !== undefined) each.title = text(folder.title, 120, 'Folder name');
      if (folder.hidden !== undefined) each.hidden = bool(folder.hidden, 'Folder');
      return each;
    }) : bad(400, 'Folders are not valid');
    return out;
  });
}
// The same value whatever order its keys came in, to tell a Home sent back as it came from one changed.
const asValue = (value: unknown): string => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item);
/* What a save leaves a level's Home as (learned:D-HM-1): its changes as sent (`home`). From a page or app that sends a Home whole, as
   before 13 Dec 2026 (`rows`, and a person's `picks`), that Home is taken as its changes against the Home above as it is now, where it
   differs from the copy kept (sent back as it came, it changes nothing); the copy is kept as sent, as before. Else as kept. A save that
   sends both is read by whichever of them changed. `turned`: the copy sent, as changes (changesFrom). */
async function homeOf(body: Body, before: Kept | null, rows: Row[] | null, picks: Record<string, boolean> | undefined, turned: (sent: Kept) => HomeChange[] | Promise<HomeChange[]>): Promise<HomeChange[] | undefined> {
  const home = body.home === undefined ? undefined : cleanHome(body.home, before?.home);
  const was = before?.home && (() => {try {return cleanHome(before.home, before.home);} catch {return before.home;}})();
  if (home && asValue(home) !== asValue(was ?? null)) return home;
  const sent = JSON.stringify(rows) !== JSON.stringify(before?.rows ? currentRows(before.rows) : null) || JSON.stringify(picks ?? null) !== JSON.stringify(before?.picks ?? null);
  return sent ? await turned({rows, picks}) : before?.home ?? home;
}
/* A level's places in the order of kinds as saved, by whichever was changed: the places sent; or, from a page or app that sends the whole
   order as before 13 Dec 2026, that order as places on the order above (`above`: placesFrom), none where it was taken away; else the
   places kept (a page loaded before they were kept sends none). */
function placesOf(settings: Overrides, before: Overrides | undefined, above: () => string[]): Overrides {
  if (settings.forYouPlaces !== undefined && asValue(settings.forYouPlaces) !== asValue(before?.forYouPlaces ?? null)) return settings;
  if (asValue(settings.forYouOrder ?? null) !== asValue(before?.forYouOrder ?? null)) return {...settings, forYouPlaces: settings.forYouOrder === undefined ? [] : wholeAsPlaces(settings.forYouOrder, above())};
  const {forYouPlaces: _, ...rest} = settings;
  return before?.forYouPlaces ? {...rest, forYouPlaces: before.forYouPlaces} : rest;
}
const CHECK: {[K in keyof Settings]-?: (value: unknown) => Settings[K]} = {
  quality: value => oneOf(value, ['saver', 'balanced', 'best'] as const, 'Quality'),
  maxSizeGb: value => typeof value === 'number' && value >= 1 && value <= 500 ? value : bad(400, 'File size is not valid'),
  languages: value => list(value, 30, 40, 'Languages'), cachedFirst: flag,
  search: value => oneOf(value, ['fast', 'balanced', 'thorough'] as const, 'Search'),
  subtitles: value => list(value, 30, 40, 'Subtitles'), skip: flag,
  // When subtitles come on (data.ts, SUBTITLE_MODES): told to the apps in the user they read (front.ts, subtitled).
  subtitleMode: value => oneOf(value, SUBTITLE_MODES, 'Subtitles'),
  // Which audio track each version starts with (data.ts, AUDIO_MODES; front.ts, startingAudio).
  audioMode: value => oneOf(value, AUDIO_MODES, 'Audio'),
  limit: value => oneOf(value, ['all', 'teen', 'kids'] as const, 'Content limit'),
  // Watched titles: kept as the switch it grew from, with 'shown' beside it (data.ts, storedWatched); a choice sent by its name is kept so too.
  hideWatched: value => typeof value === 'boolean' || value === 'shown' ? value : storedWatched(oneOf(value, WATCHED, 'Watched titles')),
  spoilers: flag, unreleased: flag,
  posters: value => oneOf(value, ['better', 'plain'] as const, 'Posters'),
  ageBadge: flag,
  // A share of the hub's daily budget, in whole percent in steps of 5 (requests.ts); 0 for no limit, set on purpose.
  dailyShare: value => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 && value % 5 === 0 ? value : bad(400, 'Daily limit is a share from 5% to 100%, in steps of 5'),
  debrid: value => text(value, 40, 'Account'), sources: value => list(value, 60, 80, 'Sources'),
  // Each kind switched at this level, on or off (data.ts, switchesOf); a kind no longer offered is dropped.
  forYouKinds: value => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length <= 40 && Object.values(value).every(on => typeof on === 'boolean')
    ? Object.fromEntries(Object.entries(value as Record<string, boolean>).filter(([id]) => FOR_YOU_KINDS.some(kind => kind.id === id))) : bad(400, 'For you is not valid'),
  forYouOff: value => list(value, 20, 20, 'For you').filter(id => FOR_YOU_KINDS.some(kind => kind.id === id)),
  forYouOn: value => list(value, 20, 20, 'For you').filter(id => FOR_YOU_KINDS.some(kind => kind.id === id && kind.ask)),
  forYouOrder: value => [...new Set(list(value, 20, 20, 'For you').filter(id => FOR_YOU_KINDS.some(kind => kind.id === id)))],
  // Each kind placed at this level, right after another (null: first): src/data.ts, placesFrom. Kept when empty: it follows then.
  forYouPlaces: value => Array.isArray(value) && value.length <= 40 ? (value as Record<string, unknown>[]).filter(place => FOR_YOU_KINDS.some(kind => kind.id === place?.id))
    .map(place => ({id: place.id as string, after: FOR_YOU_KINDS.some(kind => kind.id === place.after) ? place.after as string : null})) : bad(400, 'For you is not valid'),
  forYouBecause: value => oneOf(value, ['lately', 'any'] as const, 'For you'),
  // A ready-made label by its name (an earlier name is saved as today's), or text of the manager's own. `custom` is kept as sent:
  // without it, text is as a hub saved it before the ready-made labels (src/data.ts, Label).
  formatter: value => labelNamed(value) ?? (!value || typeof value !== 'object' || Array.isArray(value) ? bad(400, 'Stream label is not valid')
    : {name: text((value as Record<string, unknown>).name, 20_000, 'Stream label'), description: text((value as Record<string, unknown>).description, 20_000, 'Stream label'), ...((value as Record<string, unknown>).custom === true ? {custom: true as const} : {})}),
};
/* A member's setting is theirs to change by what it is about, never by the record it is kept in (learned:D-PE-5): the kinds of pick
   shape their Home, so they go with Arrange their Home; the rest is playback. They share the settings record only because it already
   layers hub, group and person. */
const HOME_SETTINGS = new Set<string>(['forYouKinds', 'forYouOff', 'forYouOn', 'forYouOrder', 'forYouPlaces', 'forYouBecause'] satisfies (keyof Settings)[]);
const aboutHome = (settings: Overrides, home: boolean) => JSON.stringify(Object.entries(settings).filter(([key]) => HOME_SETTINGS.has(key) === home));
const LATER = new Set<keyof Settings>(['ageBadge', 'subtitleMode', 'audioMode', 'dailyShare', 'forYouKinds', 'forYouOff', 'forYouOn', 'forYouOrder', 'forYouPlaces', 'forYouBecause']);
function cleanSettings(value: unknown, whole: boolean): Overrides {
  if (!value || typeof value !== 'object' || Array.isArray(value)) bad(400, 'Settings are not valid');
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(CHECK) as (keyof Settings)[]) {
    const given = (value as Record<string, unknown>)[key];
    // Settings added later may be missing from a hub saved before them: they keep their default.
    if (given === undefined) {if (whole && !LATER.has(key)) bad(400, 'Settings are incomplete');} else out[key] = CHECK[key](given);
  }
  return out;
}
const cleanAddons = (value: unknown): Addon[] => Array.isArray(value) && value.length <= 60 ? (value as Record<string, unknown>[]).map(item => ({id: text(item?.id, 400, 'Source'), name: text(item.name, 80, 'Source'), note: text(item.note, 400, 'Source'), ...(item.locked === true ? {locked: true} : {}), ...(item.custom === true ? {custom: true} : {}), ...(item.url !== undefined ? {url: /^https:\/\/[^\s"\\]+\/manifest\.json(\?[^\s"\\]*)?$/.test(text(item.url, 600, 'Source link')) ? item.url as string : bad(400, 'A source link is the https address of its manifest.json')} : {})})) : bad(400, 'Sources are not valid');
/* The stream sources as a person's own state has them (learned:D-AD-3): each without its link. A link added by its manifest can hold the
   source's setup and keys (learned:D-AD-1), and it is the manager's: a member's page names and switches sources by id and never asks
   one (src/settings.tsx, SourcesEditor: Configure and the manifest reads are the hub's, for the manager). So too the manager's view of
   a person's page, which is that person's state. */
const addonsShown = (addons: Addon[]) => addons.map(({url: _, ...rest}) => rest);
/* A page save's sources (saveHub): one of the hub's own sent back with no link keeps the link it had, so a list read without links can
   never wipe them; a new link replaces the old (Configure). */
const linksKept = (sent: Addon[], was: Addon[]) => sent.map(one => one.custom && !one.url ? (old => old ? {...one, url: old} : one)(was.find(item => item.id === one.id && item.custom)?.url) : one);
const cleanName = (value: unknown) => {const name = text(value, 60, 'Name').trim(); return name || bad(400, 'A name is needed');};
// (An id from before, a slug of a first name; or one made since, a short code: worker/keys.ts.)
const cleanId = (value: string) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(value) ? value : bad(400, 'That name cannot be used');
const cleanPassword = (value: unknown) => typeof value === 'string' && value.length >= 8 && value.length <= 200 ? value : bad(400, 'Use a password of at least 8 characters');

/* ---------- rows as stored ---------- */
// `streamsAlso`: the other Streams servers listed, in order, each with the sources it does not offer (setStreams). `homesAlso`: the other
// Home (AIOMetadata) servers listed, in order (setHomes).
// `avatarSources`: the manifests the Picture sheet reads, in order (avatarSourcesOf).
// `sleeve`: the sleeve the hub hands the AIOStreams apps, when it is other than AIO Sleeve (setSleeve; sleeve.ts, sheetOf).
// `hostNames`: the names the manager gave servers on the lists, by host (setHostName); none, the tracker's name or the address.
// (`serverName` is the hub's own name, the one apps show.)
interface HubData {hostUrl: string; serverName?: string; hostNames?: Record<string, string>; avatarSources?: string[]; sleeve?: SleeveKept; budget?: number; metaUrl?: string; missing?: string[]; streamsAlso?: {url: string; missing: string[]}[]; homesAlso?: {url: string}[]; services: string[]; addons: Addon[]; defaults: Settings; rows: Row[]; home?: HomeChange[]; order?: string[]}
// home: the level's changes to the Home above (src/data.ts, HomeChange); rows, the copy it kept before 13 Dec 2026, kept as it was.
interface GroupData {rows: Row[] | null; home?: HomeChange[]; settings: Overrides; paused?: boolean}
// picks: rows they switched on or off before any change made a Home of their own, until 3 Dec 2026 (src/data.ts, changesFrom).
interface PersonData {rows: Row[] | null; home?: HomeChange[]; picks?: Record<string, boolean>; settings: Overrides; can: {arrange: boolean; add: boolean; playback: boolean; limit?: boolean}; trakt: boolean; lists: boolean; alias?: string; avatar?: string;
  /* Where they watch, chosen (learned:D-RC-3; setCountry): a two-letter code; none, the country worked out for them (limit.ts, countryOf). */
  country?: string}
/* `down`: the hub's maintenance switch, until when (down.ts). */
interface HubRow {id: string; code: string; owner: string; data: string; version: number; down?: number}
interface GroupRow {id: string; name: string; data: string; version: number}
interface PersonRow {id: string; grp: string; name: string; login?: string; data: string; joined: number; paused: number; version: number; created?: number; left_at?: number; findable?: number}
interface DeviceRow {ref: string; person: string; app: string; name: string; seen: number; place: string; net: string; circle?: string}
/* A person's sign-in for their player apps, kept sealed (secrets 'signin'). Ones kept before 9 Dec 2026 also hold a six-digit `pin`, made
   for every person and never asked for at sign-in: it is gone (the owner, 9 Dec), never read or sent, and dropped as each is next written;
   what is stored is never rewritten just to remove it. */
interface SignIn {password: string}
const TRAKT_ROWS = [...PICKABLE], HERE = 6 * 3600;
const cleanPicks = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).filter(([id, on]) => pickable(id) && typeof on === 'boolean')) as Record<string, boolean> : undefined;

function ago(seen: number) {
  const gap = now() - seen;
  return gap < 300 ? 'Now' : gap < 3600 ? `${Math.floor(gap / 60)} min ago` : gap < 86400 ? `${Math.floor(gap / 3600)} h ago` : gap < 172800 ? 'Yesterday' : `${Math.floor(gap / 86400)} days ago`;
}
const groupDto = (row: GroupRow) => ({id: row.id, name: row.name, ...(JSON.parse(row.data) as GroupData), v: row.version});
// moving: their MDBList key is kept while they move where progress is kept, to MDBList or back Here (see places.ts).
// listsKept: they have an MDBList key saved. With progress kept Here it is kept but not used for progress, only to read their lists.
// matching: whether their Trakt sync is on (sync.ts: with it off nothing of their watching goes to Trakt or comes back), and how
// that stands: `ask` while they have yet to answer
// (they connected it themselves), the last good pass, since when it has been failing and why, and since when a call has waited for
// Trakt (`waiting`), why Trakt refused one it holds (`refusing`: trakt.ts, HOLDS), and until when Trakt asked the hub to wait, for reads or for writes (`until`, left out when it did not). Times
// only; nothing of what they watched.
// `passed`: they said "Not now" to adding what they watched here before sync was turned on, for the plays from before this turning
// on (a later turning on offers its own).
type Matching = {on: boolean; earlier: boolean; passed: boolean; ask: boolean; good: number; failing: number | null; why: string | null; waiting: number | null; queued?: number; refusing?: number; moves?: boolean; until?: number};
// hearts: "Sync my watchlist too", and whether it is on (a row in `favs`). For anyone it can do
// something for: a setup of their own, and Trakt connected to the hub (not while it waits to be signed in to again). null for
// anyone else. Their manager gets `on` too, to show it (and to set it, while they have not joined).
// `extra`: titles saved on their server that their Trakt watchlist lacks, as the cron step last counted them (hearts.ts), for
// the offer to add them (`more`: there are more than the offer holds). A count only, never which, and only on their own page.
const personDto = (row: PersonRow, devices: DeviceRow[], ready: boolean, history: {username: string; again: boolean} | null, listsName = '', moving: string | null = null, listsKept = false, played = false, matching: Matching | null = null, hearts: {on: boolean; extra?: number; more?: boolean} | null = null, fetched = false) => ({
  ready, history, listsName, moving, listsKept, played, matching, hearts, ...(fetched ? {fetched} : {}),
  // (Their data as kept, but for the record "Use the sleeve’s" keeps of the values it cleared, which is the hub's alone: sleeveback.ts.)
  id: row.id, name: row.name, groupId: row.grp, joined: !!row.joined, paused: !!row.paused, ...(row.left_at ? {left: row.left_at} : {}), ...(({[BACK_KEY]: _, ...data}) => data)(JSON.parse(row.data) as PersonData & {[BACK_KEY]?: unknown}), v: row.version,
  // Sign-in details are never part of what a page loads; they are asked for one person at a time.
  password: '', devices: devices.filter(device => device.person === row.id).map(device => ({id: device.ref, app: device.app || 'Player app', name: device.name || 'A device', seen: ago(device.seen), used: device.seen, place: device.place, net: device.net, ...(device.circle ? {circle: device.circle} : {})})),
});

/* ---------- who is asking ---------- */
// manager: in a person's view, the manager's own session set aside in this browser (and its cookie value, to go back with).
// beside: the person's session is held next to the manager's (AS): always so, when there is a manager.
// left: the person signed in left the hub (leave), when (unix seconds): their page says so, and nothing else is answered (api, below).
export interface Who {session: string; account?: {id: string; username: string; name: string; theme: string; accent: string}; hub: HubRow; person?: string; left?: number; manager?: {session: string; token: string; beside?: boolean}}
// `own`: who the browser itself is signed in as, whatever person the tab that asked is acting as.
async function whoIs(request: Request, env: Env, own = false): Promise<Who | null> {
  // A tab in a person's view asks as that person, and only with the session held for them; without it, it is not signed in.
  const as = own ? '' : asOf(request), held = as ? cookieOf(request, AS + as) : undefined;
  if (as && !held) return null;
  const token = held ?? cookieOf(request, COOKIE);
  if (!token) return null;
  // The session, its account and its hub in one trip to the database: every request starts here, and each trip is slow from afar.
  const session = await sha(token), at = now(), [rows, accounts, hubs] = await env.DB.batch([
    env.DB.prepare('SELECT s.account, s.hub, s.person, s.expires, s.started, s.used, s.label, coalesce(p.left_at, 0) AS left_at FROM sessions s LEFT JOIN people p ON p.hub = s.hub AND p.id = s.person WHERE s.id = ?1 AND s.expires > ?2').bind(session, at),
    env.DB.prepare('SELECT a.id, a.username, a.name, a.theme, a.accent FROM sessions s JOIN accounts a ON a.id = s.account WHERE s.id = ?1 AND s.expires > ?2').bind(session, at),
    env.DB.prepare(`SELECT h.id, h.code, h.owner, h.data, h.version, h.down FROM sessions s JOIN hubs h ON h.owner = s.account WHERE s.id = ?1 AND s.expires > ?2
      UNION ALL SELECT h.id, h.code, h.owner, h.data, h.version, h.down FROM sessions s JOIN hubs h ON h.id = s.hub WHERE s.id = ?1 AND s.expires > ?2 AND s.account IS NULL`).bind(session, at),
  ]);
  const row = rows.results[0] as {account: string | null; hub: string | null; person: string | null; expires: number; started: number; used: number; label: string; left_at: number} | undefined;
  if (!row) return null;
  // When it was last used, for the sign-in list (signins): written at most once an hour (USE_EVERY), with its label if it had none yet. In
  // the same write it is renewed: a sign-in lasts MONTH from its last use (owner, 9 Dec), so a device in use never lapses, nor do its
  // notifications. Its cookie is sent again with the answer, renewed as well (renewed, api).
  if (at - row.used >= USE_EVERY) {
    await env.DB.prepare("UPDATE sessions SET used = ?2, expires = max(expires, ?2 + ?5), label = CASE WHEN label = '' THEN ?3 ELSE label END, app = max(app, ?4) WHERE id = ?1").bind(session, at, labelOf(request.headers.get('user-agent') ?? ''), installed(request), MONTH).run();
    renewed.set(request, {name: held ? AS + as : COOKIE, token});
  }
  if (row.account) return accounts.results[0] && hubs.results[0] ? {session, account: accounts.results[0] as Who['account'], hub: hubs.results[0] as HubRow} : null;
  const hub = hubs.results[0] as HubRow | undefined;
  if (!hub || !row.person || (as && row.person !== as)) return null;
  // Only this hub's own manager's session counts as one to go back to.
  const kept = held ? cookieOf(request, COOKIE) : undefined, manager = kept ? await env.DB.prepare('SELECT id FROM sessions WHERE id = ? AND account = ? AND expires > ?').bind(await sha(kept), hub.owner, now()).first<{id: string}>() : null;
  // (From before every such sign-in took the person's password: over. See ASKED_SINCE.)
  if (manager && row.started < ASKED_SINCE) return null;
  return {session, hub, person: row.person, ...(row.left_at ? {left: row.left_at} : {}), ...(manager ? {manager: {session: manager.id, token: kept!, ...(held ? {beside: true} : {})}} : {})};
}
async function startSession(env: Env, request: Request, subject: {account: string} | {hub: string; person: string}) {
  return cookie(await newSession(env, request, subject), MONTH);
}
/* A sign-in to the site (a session), with when it began and was last used, and the short label of its browser and device (push.ts, labelOf:
   never the user agent itself, never an address), and whether the page said it is an installed app (installed). */
async function newSession(env: Env, request: Request, subject: {account: string} | {hub: string; person: string}) {
  const token = newToken('s'), at = now();
  await env.DB.prepare('INSERT INTO sessions (id, account, hub, person, expires, started, used, label, app) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(await sha(token), 'account' in subject ? subject.account : null, 'hub' in subject ? subject.hub : null, 'person' in subject ? subject.person : null, at + MONTH, at, at, labelOf(request.headers.get('user-agent') ?? ''), installed(request)).run();
  return token;
}
// USE_EVERY: a sign-in's last use is written at most this often (seconds). The page says it was opened as an installed app (src/live.ts).
const USE_EVERY = 3600, installed = (request: Request) => request.headers.get('x-app') === '1' ? 1 : 0;

/* ---------- what a page loads ---------- */
/* The background work as the manager's page gets it. Trakt sync takes one person each run whichever hub they are in, so how often
   a person's turn comes depends on how many sync across the whole site: only the minutes are given, never that count. */
// `notice`: the address called when Home changes (notice.ts), as a manager is shown it: the address itself (theirs to read and
// change; only a manager's own session gets this at all), its host name, when it was last called and how that went, and whether
// a call is waiting its turn (`again`: the one second try after a call that failed).
// `updating`: the hub's setups are from before an update, and the cron is yet to save them again (foryou.ts, catchUp).
// `listsBad`, `servicesMissed`: names (of public lists, of services) as JSON text, from SQL.
const names = (text: unknown) => {try {const got = JSON.parse(String(text ?? '[]')) as unknown; return Array.isArray(got) ? got.map(String) : [];} catch {return [];}};
// `used`: the background work's runs on each whole day before today, newest first (util.ts, USED), as [day, runs with work, runs].
// `traktWaited`: the seconds Trakt held this copy today (WAITED). Both for the whole copy, every hub together.
// `took`: which step took the runs on each of the last TOOK_DAYS whole days (util.ts, TOOK), as [day:step, runs, threw, longest wait]: each
// with `late`, how long its work may wait for a run (steps.ts), none for a filler or spare work (learned:D-ST-3).
// (Read as it is asked for, never as this file loads: steps.ts reaches this file through needs.ts, so either may load first.)
const TOOK_DAYS = 3, lateOf = (step: string) => STEPS.find(one => one.name === step)?.late ?? null;
const tookOf = (text: unknown) => {try {const got = JSON.parse(String(text ?? '[]')) as unknown; return Array.isArray(got) ? got.filter((row): row is [string, number, number, number] => Array.isArray(row) && typeof row[0] === 'string' && /^\d{4}-\d\d-\d\d:/.test(row[0])).map(([key, runs, threw, waited]) => {
  const [day, step, part] = [key.slice(0, 10), ...key.slice(11).split(':')], spare = part === 'spare';
  return {day, step, runs: Number(runs) || 0, threw: Number(threw) || 0, spare, waited: Number(waited) || 0, late: spare ? null : lateOf(step)};
}) : [];} catch {return [];}};
const usedOf = (text: unknown) => {try {const got = JSON.parse(String(text ?? '[]')) as unknown; return Array.isArray(got) ? got.filter((row): row is [string, number, number] => Array.isArray(row) && typeof row[0] === 'string').map(([day, used, runs]) => ({day, used: Number(used) || 0, runs: Number(runs) || 0})) : [];} catch {return [];}};
/* Each listed server's place (tiers.ts): the next in line ('next'), made ready, or standing by ('standby'); and whether it is failing, since
   when and why (`failing`). Only the next in line says how ready it is. */
const tierOf = (healths: Healths, side: Side, list: string[], url: string, held: Held = {}) => {
  const failing = failingOf(healths, side, url), role = url === nextOf(healths, side, list) ? 'next' as const : 'standby' as const;
  return {role, ...(failing ? {failing: {since: failing.failing!, why: failing.why ?? 'no answer'}} : {}), ...(role === 'standby' ? keptUntil(held, side, url) : {})};
};
/* A server standing by that was the next in line keeps its setups a week (tiers.ts, KEEP; failover.ts, standing): until when (`until`), only
   while the hub still holds setups there (`hosts`, by host: kinds `<kind>@<host>`) and they were not yet left behind (`cleared`). */
type Held = {standing?: Record<string, number>; cleared?: string[]; hosts?: Record<string, number>};
const keptUntil = (held: Held, side: Side, url: string) => {
  const key = healthKey(side, url), since = held.standing?.[key], people = held.hosts?.[hostIn(url)];
  return since && !held.cleared?.includes(key) && people !== undefined ? {until: since + KEEP, people} : {};
};
/* The servers the hub holds setups on, each with how many people's (the hub's own setups, owned by '#hub', count for none). */
const heldBy = (text: unknown): Record<string, number> => {try {const got = JSON.parse(String(text ?? '{}')) as unknown; return got && typeof got === 'object' && !Array.isArray(got) ? Object.fromEntries(Object.entries(got).map(([host, n]) => [host, Number(n) || 0])) : {};} catch {return {};}};
/* The Home servers listed, each with its place, and for the next in line how many people's setups are kept there in step (`done`) of how
   many have one in use (`of`). */
const homesShown = (data: HubData, counts: {homesBehind?: string; homesPeople?: number; refused?: string}, healths: Healths, held: Held) => {
  let behind: Record<string, number> = {}; try {behind = JSON.parse(counts.homesBehind ?? '{}') ?? {};} catch {/* none */}
  const of = Number(counts.homesPeople) || 0, refused = behindOf(counts.refused), list = (data.homesAlso ?? []).map(one => one.url);
  return (data.homesAlso ?? []).map(one => {
    const tier = tierOf(healths, 'home', list, one.url, held);
    if (tier.role !== 'next') return {url: one.url, ready: false, ...tier};
    const done = Math.max(0, of - (Number(behind[one.url]) || 0));
    return {url: one.url, ready: done >= of, done, of, ...tier, ...(done < of && refused.includes(refusedKind('homes', one.url)) ? {refused: true} : {})};
  });
};
/* The Streams servers listed whose setup is behind (native.ts, BEHIND), as kept; or the listed servers that keep refusing the hub's setup
   (native.ts, REFUSED), as their kinds. */
const behindOf = (items: unknown): string[] => {try {const got = JSON.parse(String(items ?? '[]')); return Array.isArray(got) ? got.map(String) : [];} catch {return [];}};
const jobsOf = ({failover: _failover, readyHosts: _ready, movedOn: _moved, refused: _refused, health: _health, names: _names, homesAt, homesDue, homesBehind: _homes, homesPeople: _people, streamsAt, streamsBehind, syncAll, noticeHost, noticeAt, noticeResult, noticeWanted, noticeRetry, setups, listsBad, servicesMissed, leftAt, leftDue, backupAt, historyAt, historyKept, historyBig, historyToCopy, broughtAt, broughtDue, historyMoving, historyMoved, used, took, traktWaited, ...rest}: Record<string, unknown>, hours: {forYouHour: number; dailyHour: number; recsHour: number; every: number}, address: string) => ({...rest, ...hours,
  used: usedOf(used), took: tookOf(took), traktWaited: Math.max(0, Number(traktWaited) || 0),
  // Copies of people's history on their own servers (history.ts): only once there is one.
  ...(historyAt ? {historyAt: Math.floor(Number(historyAt)), historyKept: Number(historyKept) || 0, historyBig: Number(historyBig) || 0} : {}),
  // And how many people with a setup of their own have no copy yet (the first copies are made a few a run).
  ...(Number(historyToCopy) ? {historyToCopy: Number(historyToCopy)} : {}),
  // History brought from another app (brought.ts): when one was last read back here, and how many wait to be; once anyone has brought any.
  ...(broughtAt || Number(broughtDue) ? {broughtAt: broughtAt ? Math.floor(Number(broughtAt)) : null, broughtDue: Number(broughtDue) || 0} : {}),
  // After a move (native.ts, moveHome; history.ts, verify): how many people's history is seen on their new setup, of those switched with
  // the last move (within a day of its last switch), and how many are still being brought over. Counts only, while some are still being
  // brought over and for a day after the last arrived: a move's line, not a standing one (it read on for 30 days, under a move long done).
  ...(Number(historyMoving) || Number(historyMoved) ? {historyMoving: Number(historyMoving) || 0, historyMoved: Number(historyMoved) || 0} : {}),
  // Setups left on a server the hub moved away from (native.ts, leaving): only once there ever were any.
  ...(Number(leftDue) || leftAt ? {leftAt: leftAt ?? null, leftDue: Number(leftDue) || 0} : {}),
  // The hub's AIOStreams setup kept ready on the other Streams servers listed (native.ts, ready): when that last ran, and how many are behind.
  ...(streamsAt || behindOf(streamsBehind).length ? {streamsAt: streamsAt ?? null, streamsBehind: behindOf(streamsBehind).length} : {}),
  // Each person's AIOMetadata setup kept ready on the other Home servers listed (native.ts, homesReady): when that last ran, and how many
  // people are behind on one of them.
  ...(homesAt || Number(homesDue) ? {homesAt: homesAt ?? null, homesDue: Number(homesDue) || 0} : {}),
  // When the last backup was begun (backup.ts), once there was one.
  ...(backupAt ? {backupAt} : {}), updating: Number(setups ?? -1) !== SETUPS_VERSION, listsBad: names(listsBad), servicesMissed: names(servicesMissed),
  notice: typeof noticeHost === 'string' ? {address, host: noticeHost, at: Number(noticeAt) || 0, result: noticeResult ?? null, waiting: noticeWanted === 2, again: noticeWanted === 2 && noticeRetry === 1} : null}) as unknown as Hub['jobs'];
/* What the hub did or needs by itself (failover.ts), for the manager's Servers card, only when there is any: the last move while the hub is
   still on the server it moved to (`done` of `of` people switched there, while some are still to be), where streams come from while the
   first fails, the Needs a look lines, and the notifications address with how the last one went. */
const hostIn = (origin: string) => {try {return new URL(origin).host;} catch {return origin;}};
async function failoverShown(env: Env, hub: string, data: HubData, row: {failover?: string | null; movedOn?: number; homesPeople?: number; names?: string | null}, notifying: boolean, healths: Healths, left: {side: Side; host: string; count: number; held?: number}[]) {
  const kept = keptOf(row.failover), meta = data.metaUrl || env.AIOM_ORIGIN || '', up = data.hostUrl || env.UP_ORIGIN || '', name = namer(row.names, data.hostNames);
  const moved = kept.moved?.to === hostIn(meta) ? kept.moved : null, of = Number(row.homesPeople) || 0, done = Math.min(of, Number(row.movedOn) || 0), needs = needsOf(env, data, kept, healths, name);
  const address = notifying ? await getSecret<string>(env, hub, HUB_OWNER, NOTIFY) ?? '' : '';
  const failing = [...(kept.home?.at === meta ? [{side: 'home' as const, url: meta, at: kept.home.last}] : []), ...(kept.streams?.at === up ? [{side: 'streams' as const, url: up, at: kept.streams.last}] : [])];
  // A server taken off a list while its setups there go (setHomes, setStreams: how many there were), until none is left to remove; `held`,
  // some wait for the history they hold to be read first (native.ts, leaving).
  const leaving = Object.entries(kept.leaving ?? {}).flatMap(([key, one]) => {
    const [side, url] = key.split(' '), there = left.find(item => item.host === hostIn(url) && item.side === side), listed = (side === 'home' ? data.homesAlso : data.streamsAlso) ?? [];
    return there?.count && !listed.some(item => item.url === url) ? [{side: side as 'home' | 'streams', url, left: there.count, of: Math.max(one.of, there.count), ...(there.held ? {held: true} : {})}] : [];
  });
  // (Once its setups there are gone, its note goes, by the cron as they go: native.ts, leavingTidied. A read writes nothing.)
  const out = {
    ...(moved ? {moved: {at: moved.at, from: name(moved.from), to: name(moved.to), people: moved.people, ...(done < of ? {done, of} : {})}} : {}),
    ...(kept.streams?.from && kept.streams.at === up ? {streams: {from: name(kept.streams.from), since: kept.streams.first, was: name(up)}} : {}),
    ...(needs.length ? {needs} : {}),
    // What the hub's own check found lately of the servers in use (failover.ts, kept): failing its check (each run, as long as it keeps
    // failing: the last time). A listed one's own checks are on its row (homesAlso, streamsAlso: `failing`). Nothing written for it.
    ...(failing.length ? {failing} : {}),
    ...(leaving.length ? {leaving} : {}),
    ...(address ? {notify: {address, host: hostIn(address), at: kept.sent?.at ?? 0, result: kept.sent?.result ?? null}} : {}),
  };
  return Object.keys(out).length ? {failover: out} : {};
}
/* A person's own theme and accent (You, Appearance). */
const lookOf = (row: unknown) => {const {theme = 'auto', accent = 'violet'} = (row ?? {}) as {theme?: string; accent?: string}; return {theme, accent};};
/* What a few of the state's reads are, by themselves too: Needs a look's notifications read the same (needsNow, below). */
// Whether each person's Trakt is synced and how that stands; the daily look's own failing counts too (drift.ts): whichever has failed
// longer is said, but one someone has to act on (src/data.ts, actsOn: MDBList refusing their key, Trakt their account) over the other.
const syncQuery = (env: Env, hub: string, person: string | null) => env.DB.prepare('SELECT y.person, y.matching, y.earlier, y.passed, y.good, y.failing, y.why, d.failing AS stale, d.why AS staleWhy FROM sync y LEFT JOIN drift d ON d.hub = y.hub AND d.person = y.person WHERE y.hub = ? AND y.person = coalesce(?, y.person)').bind(hub, person);
type SyncRow = {person: string; matching: number; earlier: number; passed: number | null; good: number; failing: number | null; why: string | null; stale: number | null; staleWhy: string | null};
const syncsOf = (rows: SyncRow[]) => new Map(rows.map(row => [row.person, row.stale && (actsOn(row.staleWhy) && !actsOn(row.why) || (!row.failing || row.stale < row.failing) && !actsOn(row.why)) ? {...row, failing: row.stale, why: row.staleWhy} : row]));
// Trakt refusing the hub's own app (trakt.ts, APP_REFUSED): the first and last 403 since its last good answer, for the hub's own line.
const appQuery = (env: Env) => env.DB.prepare('SELECT since, at FROM runs WHERE job = ?').bind(APP_REFUSED);
const appOf = (rows: unknown[]) => (row => row?.since ? {since: row.since, at: row.at} : null)(rows[0] as {since: number | null; at: number} | undefined);
// Until when Trakt asked the hub to wait (trakt.ts, traktPause); a wait over within seconds (WAIT_SAID) is not said.
const pauseQuery = (env: Env) => env.DB.prepare('SELECT at FROM runs WHERE job = ? AND at > ? AND at - coalesce(since, 0) > ?').bind(PAUSE, now(), WAIT_SAID);
// Bringing their places level (level.ts), while it is under way: counts only, never what.
const levelQuery = (env: Env, hub: string, person: string | null) => env.DB.prepare('SELECT person, total, done, home, failing, fault FROM level WHERE hub = ? AND work IS NOT NULL AND person = coalesce(?, person)').bind(hub, person);
// A copy of their history owed for over a day to a setup made again that has not taken it in (history.ts): since when, never what.
const owedQuery = (env: Env, hub: string, person: string | null) => env.DB.prepare('SELECT person, owed FROM server_history WHERE hub = ? AND owed > 0 AND owed < ? AND person = coalesce(?, person)').bind(hub, Date.now() - 86_400_000, person);
/* An app that stopped reporting plays (Needs a look, src/data.ts, needsOf): by person and device, one with plays it did not report
   (rows.ts, interestRule and PLAYED: learned:D-DL-2) on SILENT_DAYS UTC days or more of the last week, and no play report from that device
   in it (a tick alone is no play report); with when it last sent one (`heard`, null for never). The manager's only: whose, never what.
   Its own case (`partway`, learned:D-DL-2 as widened 11 Dec): an app that reports a play, then goes on playing without sending its
   progress (rows.ts, PLAYED_ON), PARTWAY_PLAYS times or more in the last week, on any days: it reports, so the rule above never finds it,
   and waiting for three days says nothing more. Two, not one: once can be a fluke (a long pause, L-RP-02); twice in a week is the app.
   It stands while that holds, and goes once a week passes with fewer. Said as stopping partway, not as sending nothing. */
const SILENT_DAYS = 3, SILENT_WEEK = 7 * 86400, PARTWAY_PLAYS = 2;
/* When it last sent one is read from that app's own sittings (migration 0123, sittings_device), never the hub's newest first: for an
   app that never sent one, that walk read every sitting of the hub, twice a look (learned:L-CO-05). A member's own page reads their
   own fetches by their own key (fetches_person_at), not the hub's week. Such a play is read long enough to be one (rows.ts, SILENT), so
   only those fetches are looked up further: a download is looked up for whether a player opened it, as each plain read is. */
const silentQuery = (env: Env, hub: string, person: string | null, time = now()) => {
  const whose = person ? 'f.person = ?2' : '?2 IS NULL';
  return env.DB.prepare(`SELECT f.person, f.device, (SELECT max(+s.updated) FROM sittings s WHERE s.hub = f.hub AND s.person = f.person AND s.device = f.device AND s.undone = 0 AND coalesce(s.parts, '') <> 'marked') AS heard, 0 AS partway
  FROM fetches f WHERE f.hub = ?1 AND ${whose} AND f.at > ?3 AND f.device <> '' AND f.title IS NOT NULL AND ${SILENT} AND ${interestRule('?4')} AND ${PLAYED} AND NOT ${PLAYED_ON}
  GROUP BY f.person, f.device HAVING count(DISTINCT f.at / 86400) >= ${SILENT_DAYS} AND coalesce(heard, 0) <= ?3
  UNION ALL SELECT f.person, f.device, NULL AS heard, 1 AS partway FROM fetches f WHERE f.hub = ?1 AND ${whose} AND f.at > ?3 AND f.device <> '' AND f.title IS NOT NULL AND f.asked = 0 AND ${PLAYED_ON}
  GROUP BY f.person, f.device HAVING count(*) >= ${PARTWAY_PLAYS}`).bind(hub, person, time - SILENT_WEEK, time - 120);
};
// Someone's apps failing to sign in lately (front.ts, SIGNIN_FAILING), for the manager's Needs a look: when it began and last failed, never why.
const signinQuery = (env: Env, hub: string, time = now()) => env.DB.prepare("SELECT person, at, json_extract(items, '$.since') AS since FROM rows_cache WHERE hub = ? AND kind = ? AND at > ?").bind(hub, SIGNIN_FAILING, time - SIGNIN_LAST);
const signinOf = (rows: unknown[]) => new Map((rows as {person: string; at: number; since: number | null}[]).map(row => [row.person, {since: Number(row.since) || row.at, at: row.at}]));
// (A device found by both: sending nothing is said, as it says more.)
const silentOf = (rows: unknown[]) => {
  const by = new Map<string, {device: string; since: number | null; partway?: true}[]>();
  for (const row of [...rows as {person: string; device: string; heard: number | null; partway: number}[]].sort((a, b) => a.partway - b.partway)) {
    const had = by.get(row.person) ?? [];
    if (!had.some(one => one.device === row.device)) by.set(row.person, [...had, {device: row.device, since: row.heard ?? null, ...(row.partway ? {partway: true as const} : {})}]);
  }
  return by;
};
/* Needs a look for a hub as its manager's page has it (src/data.ts, needsOf: the one rule), read for its notifications (needs.ts): each
   person as the state gives them (Trakt needing a sign-in, their sync, their history being brought in or owed, their profile, today's
   limit) and the paused players Activity says use up requests; first, the hub at its daily budget (requests.ts, hubToday: the same count
   the gate goes by), as the hub's own line (person HUB_OWNER, no name), said with how long until the reset from `time` (inAbout), as
   the page says it. `time`: unix seconds. */
/* `usage`, when given, gets each person's requests today against their daily limit (with what was added today), for their own notifications
   (members.ts); and their players left on one spot and still reporting often (`players`, by device: since when each has been at that spot,
   paused or saying it plays, when last heard, and its reports there), as the manager's lines find paused ones but from the first report,
   not from USED_FROM: theirs is weighed against what is left of their own limit, and told after a while regardless (learned:D-NT-2). `paused` is the hub's one rule for playing nothing now (util.ts, pausedOf,
   as pausedSql): their own pause, their group's, or having left. Within this hub's look, by person. */
/* `limit`: their limit with what was added today (0: none); `extra`: what was added today. */
export interface Usage {id: string; count: number; limit: number; extra?: number; paused: boolean; left: boolean; refused?: number; players?: Player[]; busy?: Busy}
/* A person's players left on one spot and still reporting often, from sittingsOf with `often`: the one rule for their notifications
   (members.ts) and their own Needs a look (state). */
const playersOf = (sittings: unknown[], person: string, time: number): Player[] => (sittings as {person: string; device: string; updated: number; often?: number; rest?: number; stuck?: 1}[])
  .filter(play => play.person === person && play.often && play.rest && heardNow(play as Parameters<typeof heardNow>[0], time)).map(play => ({device: play.device, since: play.rest!, heard: play.updated, reports: play.often!, ...(play.stuck ? {stuck: true} : {})}));
// The kinds of a member's own lines their own Needs a look shows: the ones theirs to put right (the limits are not: learned:D-NT-8).
const OWN_KINDS = ['trakt', 'refused', 'silent', 'paused'];
export async function needsNow(env: Env, hub: {id: string; data: string}, time: number, usage?: Usage[]): Promise<{person: {id: string; name: string}; key: string; text: string; left?: true}[]> {
  const data = JSON.parse(hub.data) as HubData;
  const [people, groups, ready, traktLinks, syncs, tolds, levels, owed, counts, silent, facts, readRows, appRows, refusedRows, signins] = await env.DB.batch([
    // (With their apps seen in the last BUSY_SEEN, by the devices' own index, for naming one busy while nothing plays: members.ts, `busy`.)
    env.DB.prepare(`SELECT id, grp, name, json_extract(data, '$.alias') AS alias, data, joined, paused, version, created, left_at, ${usage ? "(SELECT json_group_array(CASE WHEN d.app <> '' AND d.name <> '' THEN d.app || ' · ' || d.name ELSE d.app || d.name END) FROM devices d WHERE d.hub = people.hub AND d.person = people.id AND d.seen > ?2)" : "'[]'"} AS seen FROM people WHERE hub = ?1 ORDER BY created, id`).bind(...(usage ? [hub.id, time - BUSY_SEEN] : [hub.id])),
    env.DB.prepare('SELECT id, data FROM groups WHERE hub = ? ORDER BY created, id').bind(hub.id),
    env.DB.prepare("SELECT DISTINCT owner FROM secrets WHERE hub = ? AND kind IN ('upstream', 'upstream-aiom')").bind(hub.id),
    env.DB.prepare('SELECT owner, value FROM secrets WHERE hub = ? AND kind = ?').bind(hub.id, LINK),
    syncQuery(env, hub.id, null), pauseQuery(env), levelQuery(env, hub.id, null), owedQuery(env, hub.id, null), countsQuery(env, hub.id), silentQuery(env, hub.id, null, time),
    // For the hub's own lines (hubNeedsOf): when it was made, the last backup begun, whether anything was left behind, and servers' names.
    env.DB.prepare("SELECT h.created, (SELECT at FROM rows_cache WHERE hub = h.id AND person = '#hub' AND kind = 'backup') AS backupAt, EXISTS (SELECT 1 FROM secrets WHERE hub = h.id AND kind >= 'left:' AND kind < 'left;') AS left, (SELECT items FROM rows_cache WHERE hub = h.id AND person = '#hub' AND kind = 'uptime') AS names FROM hubs h WHERE h.id = ?").bind(hub.id),
    // The database's reads today (reads.ts), for its line past 70%.
    readsQuery(env),
    // Trakt refusing the hub's own app, for its line; and each person's own account in the last day (trakt.ts, ACCOUNT_REFUSED), for
    // their own notification alone (members.ts).
    appQuery(env), env.DB.prepare('SELECT person, items FROM rows_cache WHERE hub = ? AND kind = ? AND at > ?').bind(hub.id, ACCOUNT_REFUSED, time - 86400),
    // Apps failing to sign in, for their line.
    signinQuery(env, hub.id, time),
  ]);
  const accountRefused = new Map((refusedRows.results as {person: string; items: string}[]).map(row => [row.person, Number((JSON.parse(row.items) as {status?: number}).status) || 0]));
  // (In the order the page has them, so its lines go out as Needs a look lists them: src/data.ts, peopleInOrder.)
  const persons = peopleInOrder(people.results as unknown as PersonRow[], groupsInOrder(groups.results as {id: string}[], data.order), row => row.grp), linked = new Set((ready.results as {owner: string}[]).map(row => row.owner));
  const traktOf = env.TRAKT_CLIENT_ID ? await links(env, hub.id, traktLinks.results as {owner: string; value: string}[]) : {};
  const syncOf = syncsOf(syncs.results as SyncRow[]), told = (tolds.results[0] as {at: number} | undefined)?.at;
  const levelOf = new Map((levels.results as {person: string; failing: number | null; fault: string | null}[]).map(row => [row.person, {failing: row.failing, why: row.fault}]));
  const owedOf = new Map((owed.results as {person: string; owed: number}[]).map(row => [row.person, Math.floor(row.owed / 1000)]));
  const budget = budgetOf(env, data.budget), groupOf = new Map((groups.results as {id: string; data: string}[]).map(group => [group.id, JSON.parse(group.data) as GroupData]));
  const limits = persons.map(row => ({id: row.id, limit: limitOf(shareOf((JSON.parse(row.data) as PersonData).settings?.dailyShare, groupOf.get(row.grp)?.settings?.dailyShare, data.defaults.dailyShare), budget)}));
  const spent = pastOf(counts.results as CountRow[], limits), by = new Map((counts.results as CountRow[]).filter(row => row.person).map(row => [row.person, row]));
  // Each person's whole today: their limit with what was added to it today (0: none). Their reached line, as told, is keyed by it and the
  // day (`limit <day> <whole>`, below), as their own near and reached are (members.ts): each new whole is told again (learned:D-NT-9).
  const wholeOf = new Map(persons.map((row, n) => [row.id, limits[n].limit ? limits[n].limit + (by.get(row.id)?.extra ?? 0) : 0]));
  if (usage) for (const row of persons) {const got = by.get(row.id); usage.push({id: row.id, count: got?.count ?? 0, limit: wholeOf.get(row.id) ?? 0, ...(got?.extra ? {extra: got.extra} : {}), paused: pausedOf({paused: row.paused, left: row.left_at}, groupOf.get(row.grp)), left: !!row.left_at, ...(accountRefused.get(row.id) ? {refused: accountRefused.get(row.id)} : {})});}
  const quiet = silentOf(silent.results), failingIn = signinOf(signins.results);
  const shown = persons.map(row => {const link = traktOf[row.id], sync = syncOf.get(row.id); return {id: row.id, name: personShown(row.name, (row as {alias?: string | null}).alias, null), groupId: row.grp, paused: !!row.paused, ...(row.left_at ? {left: row.left_at} : {}), made: row.created, ready: linked.has(row.id), over: spent.has(row.id), ...(quiet.has(row.id) ? {silent: quiet.get(row.id)} : {}), ...(failingIn.has(row.id) ? {signin: failingIn.get(row.id)} : {}),
    ...(owedOf.has(row.id) ? {historyOwed: owedOf.get(row.id)} : {}), ...(by.get(row.id)?.extra ? {added: true} : {}), history: link ? {again: link.again} : null, level: levelOf.get(row.id) ?? null,
    matching: link ? {on: !!sync?.matching, failing: sync?.failing ?? null, why: sync?.why ?? null, ...(told ? {until: told} : {})} : null};});
  const total = hubToday(counts.results as CountRow[], hub.id), reached = budget > 0 && total.count >= budget + total.extra;
  // Near the budget (src/data.ts, hubNear: past 80% of it with what was added for today, and not at it). Near and reached are each told
  // once for each day and whole (the budget with what was added today: learned:D-NT-9), so after Add 10% today they can be told again.
  // The day is the one the counts were read for (requests.ts, today: countsQuery), so a key names the counts and whole it was worked out
  // from; the look's own time is the same day but at the turn of it (and in the tests, whose looks move their clock on hours at a time).
  const near = budget > 0 && !reached && hubNear(total.count, budget + total.extra), day = today(), ceiling = `${day} ${budget + total.extra}`;
  // The hub's own lines (src/data.ts, hubNeedsOf): old setups still there past 30 days, by server; no backup in BACKUP_EVERY (7 days).
  const fact = facts.results[0] as {created: number; backupAt: number | null; left: number; names: string | null} | undefined, name = namer(fact?.names, data.hostNames);
  const late = fact?.left ? [...new Set((await leftShown(env, hub.id)).filter(one => one.late).map(one => one.host))].map(host => ({host, name: name(`https://${host}`)})) : [];
  const own = (key: string, text: string) => ({person: {id: HUB_OWNER, name: ''}, key, text});
  const when = inAbout(untilReset(time)), sittings = await sittingsOf(env, hub.id, undefined, time, time, null, !!usage), left = leftOf(sittings, time);
  // (Each left player's `rest`, since when it has been at that spot, and `stuck` when it says it plays: sittingsOf, `often`.)
  if (usage) for (const one of usage) {const players = playersOf(sittings, one.id, time); if (players.length) one.players = players;}
  // Their apps busy while nothing of theirs plays (src/data.ts, busyOf; owner, 30 Dec: learned:D-CO-7): over the last half hour, and over
  // BUSY_LONG for someone with nothing left to save, from their hour counts and their sittings as read; with their apps seen lately.
  if (usage) {
    // The hours as read: today's counts by the real clock, as Needs a look keys its day (learned:D-NT-9), never the look's.
    const counted = Math.floor(Date.now() / 1000), rows = new Map((counts.results as CountRow[]).filter(row => row.person).map(row => [row.person, row])), seenOf = new Map((people.results as {id: string; seen: string}[]).map(row => [row.id, row.seen]));
    for (const one of usage) {
      const row = rows.get(one.id), hours = row ? {now: row.hn ?? 0, last: row.hp ?? 0, before: row.hq ?? 0, at: counted} : undefined, theirs = (sittings as {person: string; updated: number; undone?: number}[]).filter(play => play.person === one.id);
      const pace = busyOf(hours, theirs, BUSY_FOR);
      if (pace) {let seen: string[] = []; try {seen = (JSON.parse(seenOf.get(one.id) || '[]') as string[]).filter(Boolean);} catch {seen = [];} one.busy = {pace, long: busyOf(hours, theirs, BUSY_LONG) > 0, devices: [...new Set(seen)]};}
    }
  }
  return [...(reached ? [own(`${HUB_NEED} ${ceiling}`, hubReached(when, total.extra > 0))] : []), ...(near ? [own(`near ${ceiling}`, hubNearSaid(total.count, budget + total.extra, when))] : []),
    // (The database's line once a day, by the day, as the near line's: reads.ts.)
    ...hubNeedsOf({late, backupAt: fact?.backupAt, made: fact?.created, plays: playsAnywhere(data, (groups.results as {id: string; data: string}[]).map(row => ({id: row.id, settings: (JSON.parse(row.data) as GroupData).settings})), persons.map(row => ({groupId: row.grp, settings: (JSON.parse(row.data) as PersonData).settings}))), reads: (reads => reads?.past ? {share: reads.share, when} : null)(readsOf(env, readRows.results)), traktApp: appOf(appRows.results)}, time * 1000).map(one => own(one.key === 'reads' ? `reads ${day}` : one.key, one.text)),
    // (Someone's reached line keyed by the day and their whole, as told: the page keys it `limit` alone.)
    ...needsOfPeople(shown, left, time * 1000, [...groupOf].map(([id, group]) => ({id, paused: !!group.paused}))).map(need => need.key === 'limit' ? {...need, key: `limit ${day} ${wholeOf.get(need.person.id) ?? 0}`} : need)];
}
/* ---------- profile circles (migrations/0101_circles.sql, 0102_circle_order.sql) ---------- */
/* A circle is a set of people in one hub that signs in to an AIOStreams-type app as one gate: the app signs in with the circle's
   username and password, lists only the circle's people, and asks each person's PIN when they are picked. Membership is many-to-many
   and separate from groups. A circle's password is kept hashed for checking and sealed in the vault so its members may reveal and
   copy it again later; rotating it changes only the password and revokes gates and circle-scoped person tokens. The username is
   `circle-<name>`, following the name as a person's follows theirs (circleLogin, renamedLogin; learned:D-PE-14), and stays the same
   across rotations, so TVs keep their saved server login. A hub person makes circles they own; the manager can make a
   circle they run (owner '#hub') or administer any circle: members, credentials, invitations, order and deletion. Whoever can
   administer a circle (its owner, or the manager for every circle) can manage its people, login and invites; its members can see its
   login and approve Quick Connect through it. */
type CircleRow = {id: string; name: string; login: string; owner: string; created: number};
type CircleMemberRow = {circle: string; person: string; joined: number; name: string; alias: string | null};
type CircleInviteRow = {id: string; circle: string; person: string; by: string; created: number; name: string; alias: string | null; byName: string; byAlias: string | null};
/* A person's name as each viewer sees it: the manager sees the name they gave them, with the chosen name beside it;
   everyone else sees the chosen name alone (z.115, 22 Dec). */
const chosenName = (name: string, alias: string | null | undefined) => (alias && alias.trim()) || name;
const personShown = (name: string, alias: string | null | undefined, viewer: string | null | undefined) =>
  viewer == null ? (alias && alias.trim() && alias !== name ? `${name} (${alias})` : name) : chosenName(name, alias);
const circlePersonName = (name: string, alias: string | null | undefined, viewer: string | null | undefined) => personShown(name, alias, viewer);
/* `mine`: the viewer made it (a person owner, or the manager for a circle they made: owner '#hub'). `canManage`: the viewer may
   administer it: the hub manager for any circle, or any person in the circle's manager set. `managers` are those person ids. */
const circleDto = (row: CircleRow, members: CircleMemberRow[], managers: string[], mine: string | null | undefined) => {
  const hubManager = mine == null, managerSet = new Set(managers), managerOwned = row.owner === HUB_OWNER, canManage = hubManager || (!!mine && managerSet.has(mine));
  const owns = hubManager ? managerOwned : row.owner === mine, member = !hubManager && members.some(one => one.person === mine);
  return {id: row.id, name: row.name, ...(canManage || owns || member ? {username: row.login} : {}), owner: row.owner, created: row.created, mine: owns, canManage,
    members: members.map(one => ({id: one.person, name: circlePersonName(one.name, one.alias, mine), manager: managerSet.has(one.person)}))};
};
const nextCirclePos = async (env: Env, hub: string) => (await env.DB.prepare('SELECT coalesce(max(position), -1) + 1 AS n FROM circles WHERE hub = ?').bind(hub).first<{n: number}>())?.n ?? 0;
const nextMemberPos = async (env: Env, hub: string, circle: string) => (await env.DB.prepare('SELECT coalesce(max(position), -1) + 1 AS n FROM circle_members WHERE hub = ? AND circle = ?').bind(hub, circle).first<{n: number}>())?.n ?? 0;
const nowPin = async (env: Env, hub: string, person: string) => !!(await env.DB.prepare('SELECT 1 FROM person_pins WHERE hub = ? AND person = ?').bind(hub, person).first());
/* A circle's app username (learned:D-PE-14, D-PE-18): `circle-` and its name's login (loginOf), capped at 30 characters; with a short code after it where that is taken, by another circle or by a person. `own`: the circle it is for, whose
   username is its own to keep: one with a code that already fits this name is kept while the bare one is taken. */
const circleLogin = async (env: Env, hub: string, name: string, own?: {id: string; login: string}): Promise<string> => {
  const root = 'circle-' + loginOf(name), base = root.slice(0, 30).replace(/-+$/, ''), near = `${root.slice(0, 23)}-`;
  const taken = async (login: string) => !!(await env.DB.prepare('SELECT 1 FROM circles WHERE hub = ?1 AND login = ?2 AND id <> ?3 UNION ALL SELECT 1 FROM people WHERE hub = ?1 AND login = ?2')
    .bind(hub, login, own?.id ?? '').first());
  if (!await taken(base)) return base;
  if (own && own.login.startsWith(near) && /^[a-z0-9]{1,5}$/.test(own.login.slice(near.length))) return own.login;
  let login = base;
  for (let n = 0; await taken(login); n++) login = `${near}${newCode().slice(0, 1 + (n % 5))}`.slice(0, 30).replace(/-+$/, '');
  return login;
};
/* The write that brings a circle's username in line with `name` (circleLogin); none when it fits already. The one it had stops
   letting a TV sign in at once (owner, 26 Dec: whoever has it asks the hub for the new one). Signed-in TVs hold tokens by the circle's
   id, never its username, so none is signed out. Guarded by the username it had, so two at once write it once; another circle taking
   the new one first fails on the unique index. */
async function renamedLogin(env: Env, hub: string, row: {id: string; login: string}, name: string) {
  const login = await circleLogin(env, hub, name, row);
  if (login === row.login) return {login, writes: [] as D1PreparedStatement[]};
  return {login, writes: [env.DB.prepare('UPDATE circles SET login = ? WHERE hub = ? AND id = ? AND login = ?').bind(login, hub, row.id, row.login)]};
}
const circleLinkFor = (origin: string, token: string) => `${origin}/#/circle/${token}`;
const CIRCLE_CODE_SECONDS = 600;
const circleCode = async (env: Env, hub: string) => {
  for (let n = 0; n < 20; n++) {
    const code = String(100000 + crypto.getRandomValues(new Uint32Array(1))[0] % 900000);
    if (!await env.DB.prepare('SELECT 1 FROM circle_links WHERE hub = ? AND code = ?').bind(hub, code).first()) return code;
  }
  return bad(500, 'Could not make a join code just now. Try again.');
};
async function newCircleLink(env: Env, hub: string, circle: string, origin: string) {
  const token = newToken('ci'), code = await circleCode(env, hub), at = now(), expires = at + CIRCLE_CODE_SECONDS;
  await env.DB.batch([env.DB.prepare('DELETE FROM circle_links WHERE hub = ? AND circle = ?').bind(hub, circle),
    env.DB.prepare('INSERT INTO circle_links (id, hub, circle, created, code, code_expires) VALUES (?, ?, ?, ?, ?, ?)').bind(await sha(token), hub, circle, at, code, expires), await putSecret(env, hub, `#circle:${circle}`, 'invite', token)]);
  return {link: circleLinkFor(origin, token), code, expires};
}
async function newCircleCode(env: Env, hub: string, circle: string, origin: string) {
  const token = await getSecret<string>(env, hub, `#circle:${circle}`, 'invite');
  if (!token) return await newCircleLink(env, hub, circle, origin);
  const code = await circleCode(env, hub), at = now(), expires = at + CIRCLE_CODE_SECONDS;
  const updated = await env.DB.prepare('UPDATE circle_links SET code = ?, code_expires = ? WHERE id = ? AND hub = ? AND circle = ?').bind(code, expires, await sha(token), hub, circle).run();
  return updated.meta.changes ? {link: circleLinkFor(origin, token), code, expires} : await newCircleLink(env, hub, circle, origin);
}
/* The circle's live invite link and join code, as they are: a read makes or replaces nothing. A circle is given its first when it is made;
   with none (empty), the sheet's New link makes one (POST). */
async function circleLinkOf(env: Env, hub: string, circle: string, origin: string) {
  const token = await getSecret<string>(env, hub, `#circle:${circle}`, 'invite');
  const row = token ? await env.DB.prepare('SELECT code, code_expires FROM circle_links WHERE id = ? AND hub = ? AND circle = ?').bind(await sha(token), hub, circle).first<{code: string; code_expires: number}>() : null;
  return row ? {link: circleLinkFor(origin, token!), code: row.code, expires: row.code_expires} : {link: '', code: '', expires: 0};
}
const dropCircle = (env: Env, hub: string, id: string) => [
  env.DB.prepare('DELETE FROM circle_gates WHERE hub = ? AND circle = ?').bind(hub, id), env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ?').bind(hub, id),
  env.DB.prepare('DELETE FROM circle_links WHERE hub = ? AND circle = ?').bind(hub, id), env.DB.prepare('DELETE FROM circle_members WHERE hub = ? AND circle = ?').bind(hub, id),
  env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ?').bind(hub, id),
  env.DB.prepare('DELETE FROM devices WHERE hub = ? AND circle = ?').bind(hub, id), env.DB.prepare('DELETE FROM circles WHERE hub = ? AND id = ?').bind(hub, id),
  env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = 'invite'").bind(hub, `#circle:${id}`), env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND circle = ?').bind(hub, id),
];
async function circleFor(env: Env, who: Who, id: string) {
  const hub = who.hub.id, row = await env.DB.prepare('SELECT id, name, login, owner, created FROM circles WHERE hub = ? AND id = ?').bind(hub, id).first<CircleRow>() ?? bad(404, 'That circle is gone.');
  const [members, managers, invites, member] = await env.DB.batch([
    env.DB.prepare("SELECT m.circle, m.person, m.joined, p.name, json_extract(p.data, '$.alias') AS alias FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person WHERE m.hub = ? AND m.circle = ? AND p.left_at = 0 ORDER BY m.position, m.joined, p.name").bind(hub, id),
    env.DB.prepare('SELECT person FROM circle_managers WHERE hub = ? AND circle = ? ORDER BY added, person').bind(hub, id),
    env.DB.prepare("SELECT i.id, i.circle, i.person, i.by, i.created, p.name, json_extract(p.data, '$.alias') AS alias, CASE WHEN i.by = '' THEN (SELECT a.name FROM hubs h JOIN accounts a ON a.id = h.owner WHERE h.id = i.hub) ELSE coalesce(b.name, i.by) END AS byName, json_extract(b.data, '$.alias') AS byAlias FROM circle_invites i JOIN people p ON p.hub = i.hub AND p.id = i.person LEFT JOIN people b ON b.hub = i.hub AND b.id = i.by WHERE i.hub = ? AND i.circle = ? AND p.left_at = 0 AND i.expires > ? ORDER BY i.created").bind(hub, id, now()),
    env.DB.prepare('SELECT 1 AS n FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, who.person ?? ''),
  ]);
  return {row, members: members.results as CircleMemberRow[], managers: (managers.results as {person: string}[]).map(one => one.person), invites: invites.results as CircleInviteRow[], member: !!(member.results[0] as {n: number} | undefined), hub};
}
/* Someone in a circle now (by an invitation they accepted, or added by whoever runs the hub), told to its managers but them (members.ts,
   circleInNote; owner, 25 Dec: learned:D-NT-4), on their devices with "Someone joined your circle" on. */
async function circleIn(env: Env, hub: string, got: {row: CircleRow; managers: string[]}, person: string, invited: boolean) {
  const one = await env.DB.prepare("SELECT name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND id = ?").bind(hub, person).first<{name: string; alias: string | null}>();
  if (!one) return;
  const note = circleInNote(chosenName(one.name, one.alias), got.row.name, invited);
  for (const manager of got.managers.filter(id => id !== person)) await pushTo(env, hub, manager, {...note, ttl: 86400, urgency: 'normal'}, undefined, 'circle-in', {key: `circle-in ${got.row.id} ${person}`});
}
/* A circle's TVs, as each viewer is shown them (owner, 25 Dec: learned:D-PE-10): every line signed in with its login, on someone or waiting
   at its picker, by its handle (`ref`), most lately used first. A member is told whether one is on them now (`on`, their own id) and when
   it last was (`last`, theirs alone), never who else uses it or when; whoever manages the circle is told too when each was last used
   (`seen`), which wait at the picker, and who is on each now (`on`, with their chosen name, `onName`: owner, 26 Dec, for Switch profile
   on its card); whoever runs the hub (`mine` null) is told that and when each person last was, as their Connect pages say it. */
type TvRow = {circle: string; ref: string; name: string; app: string; seen: number; person: string};
const tvsOf = (rows: TvRow[], seen: {circle: string; tv: string; person: string; at: number}[], mine: string | null | undefined, names: (circle: string, person: string) => string | undefined) => (circle: string, manages: boolean) => {
  const lines = new Map<string, TvRow>();
  for (const row of rows) if (row.circle === circle && (!lines.has(row.ref) || row.person)) lines.set(row.ref, row);
  return [...lines.values()].map(row => {
    const was = seen.filter(one => one.circle === circle && one.tv === row.ref), used = Math.max(row.seen, ...was.map(one => one.at)), own = was.filter(one => mine == null || one.person === mine);
    const on = row.person && (mine == null || manages || row.person === mine) ? row.person : '', onName = on && manages ? names(circle, on) : undefined;
    return {used, tv: {id: row.ref, name: row.name || 'A device', app: row.app || 'Player app', ...(on ? {on} : {}), ...(onName ? {onName} : {}), ...(own.length ? {last: Object.fromEntries(own.map(one => [one.person, one.at]))} : {}),
      ...(manages && used > 0 ? {seen: used} : {}), ...(manages && !row.person ? {picker: true as const} : {})}};
  }).sort((a, b) => b.used - a.used || a.tv.name.localeCompare(b.tv.name)).map(one => one.tv);
};
const circleVisible = (row: CircleRow, members: CircleMemberRow[], mine: string | null | undefined) => !mine || row.owner === mine || members.some(member => member.person === mine);
/* Clean up what a person manages or belongs to when they are removed from the hub. A circle they managed with other managers keeps
   them. One the hub made (owner '#hub') stays the hub's: only their role goes, as whoever runs the hub manages it anyway, and it stays
   even with nobody left in it (owner, 25 Dec: learned:D-PE-12). One a member made passes to whoever has been in it longest, who becomes
   its manager and owner and is told (members.ts, managerNote); one with nobody else in it goes. Their memberships, manager rows,
   invitations and PIN go; every circle TV on them goes back to its profile picker, still signed in to the circle (keepCirclePicker).
   Returns the writes, whose app seats to forget, and who to tell once the writes are done. */
async function forgetCircles(env: Env, hub: string, id: string) {
  const writes: D1PreparedStatement[] = [], forget = new Set<string>([id]), dropped = new Set<string>(), told: {person: string; circle: string}[] = [];
  const managed = await env.DB.prepare('SELECT DISTINCT m.circle, c.owner, c.name FROM circle_managers m JOIN circles c ON c.hub = m.hub AND c.id = m.circle WHERE m.hub = ? AND m.person = ?').bind(hub, id).all<{circle: string; owner: string; name: string}>();
  for (const {circle, owner, name} of managed.results) {
    const remaining = await env.DB.prepare('SELECT person FROM circle_managers WHERE hub = ? AND circle = ? AND person <> ? ORDER BY added, person LIMIT 1').bind(hub, circle, id).first<{person: string}>();
    if (remaining || owner === HUB_OWNER) {writes.push(env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ? AND person = ?').bind(hub, circle, id)); continue;}
    // In it longest: the earliest to join, then the picker's order.
    const next = await env.DB.prepare('SELECT p.id FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person WHERE m.hub = ? AND m.circle = ? AND m.person <> ? AND p.left_at = 0 ORDER BY m.joined, m.position, m.person LIMIT 1').bind(hub, circle, id).first<{id: string}>();
    if (next) {
      writes.push(env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ? AND person = ?').bind(hub, circle, id),
        env.DB.prepare('INSERT OR IGNORE INTO circle_managers (hub, circle, person, added) VALUES (?, ?, ?, ?)').bind(hub, circle, next.id, now()),
        env.DB.prepare('UPDATE circles SET owner = ? WHERE hub = ? AND id = ?').bind(next.id, hub, circle));
      told.push({person: next.id, circle: name});
    } else {
      const people = await env.DB.prepare('SELECT DISTINCT person FROM circle_members WHERE hub = ? AND circle = ?').bind(hub, circle).all<{person: string}>();
      for (const one of people.results) forget.add(one.person);
      writes.push(...dropCircle(env, hub, circle)); dropped.add(circle);
    }
  }
  // (A circle that goes takes its TVs with it: dropCircle.)
  writes.push(...await keepCirclePicker(env, hub, id, {except: [...dropped]}));
  writes.push(env.DB.prepare('DELETE FROM circle_members WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND (person = ? OR by = ?)').bind(hub, id, id), env.DB.prepare('DELETE FROM person_pins WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND person = ?').bind(hub, id));
  return {writes, forget: [...forget], told};
}
/* A circle TV on someone, sent back to its circle's profile picker: it stops playing as them at once, but keeps the circle login as a
   picker gate (the same token and the same handle, its `ref`), so anyone in the circle can be picked without signing in again, and when it
   was last on them is kept (wasOn). Only a TV on them now: one on someone else, or at the picker, is not theirs and is left as it is
   (owner, 25 Dec: learned:D-PE-11). All of theirs, or those of one circle, or one TV (`ref`); `except`: circles left alone. */
const CIRCLE_PICKER_FOR = 30 * 86400;
async function keepCirclePicker(env: Env, hub: string, person: string, only: {circle?: string; ref?: string; except?: string[]} = {}) {
  const rows = await env.DB.prepare("SELECT id, ref, circle, device, app, name, created FROM devices WHERE hub = ?1 AND person = ?2 AND circle <> '' AND (?3 = '' OR circle = ?3) AND (?4 = '' OR ref = ?4)")
    .bind(hub, person, only.circle ?? '', only.ref ?? '').all<{id: string; ref: string; circle: string; device: string; app: string; name: string; created: number}>();
  const at = now(), expires = at + CIRCLE_PICKER_FOR;
  return rows.results.filter(row => !only.except?.includes(row.circle)).flatMap(row => [wasOn(env, hub, row.id, at),
    env.DB.prepare('INSERT OR REPLACE INTO circle_gates (id, hub, circle, device, app, name, expires, created, ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(row.id, hub, row.circle, row.device, row.app, row.name, expires, row.created || at, row.ref),
    env.DB.prepare('DELETE FROM devices WHERE id = ? AND hub = ?').bind(row.id, hub)]);
}
/* The count of wrong PINs on someone's profile (front.ts, pinOpens), in every circle they are in, or one: gone, and any wait with it. */
const pinTriesCleared = (env: Env, hub: string, person: string, circle?: string) => env.DB.prepare("DELETE FROM attempts WHERE key IN (SELECT 'circle-pin:' || ?1 || ':' || circle || ':' || ?2 FROM circle_members WHERE hub = ?1 AND person = ?2 AND (?3 = '' OR circle = ?3))").bind(hub, person, circle ?? '');
/* A person's own sign-outs (Sign out on a device under Connect, Sign out everywhere, a new app password, leaving the hub) reach only their
   own sessions (owner, 25 Dec: learned:D-PE-11): each app signed in as them is signed out, and each circle TV on them goes back to its
   picker (keepCirclePicker). `ref`: one device alone. */
const signedOut = async (env: Env, hub: string, person: string, ref?: string) => [...await keepCirclePicker(env, hub, person, ref ? {ref} : {}),
  ref ? env.DB.prepare("DELETE FROM devices WHERE hub = ? AND person = ? AND ref = ? AND circle = ''").bind(hub, person, ref) : env.DB.prepare("DELETE FROM devices WHERE hub = ? AND person = ? AND circle = ''").bind(hub, person)];
/* Rotate a circle's password (the username stays) and let go of every gate and person token it issued. */
async function rotateCircle(env: Env, hub: string, circle: CircleRow) {
  const password = newPassword(), pass = await hashPassword(password), shown = await seal(env, `circle-pass:${hub}/${circle.id}`, password);
  const people = await env.DB.prepare('SELECT DISTINCT person FROM devices WHERE hub = ? AND circle = ? UNION SELECT person FROM circle_members WHERE hub = ? AND circle = ?').bind(hub, circle.id, hub, circle.id).all<{person: string}>();
  await env.DB.batch([env.DB.prepare('UPDATE circles SET pass = ?, shown = ? WHERE hub = ? AND id = ?').bind(pass, shown, hub, circle.id), env.DB.prepare('DELETE FROM circle_gates WHERE hub = ? AND circle = ?').bind(hub, circle.id), env.DB.prepare('DELETE FROM devices WHERE hub = ? AND circle = ?').bind(hub, circle.id),
    env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND circle = ?').bind(hub, circle.id)]);
  for (const one of people.results) forgetSeats(hub, one.person);
  return {username: circle.login, password};
}
async function circleAction(request: Request, env: Env, who: Who, id: string | undefined, action: string | undefined, rest: string | undefined, body: Body, origin: string) {
  const hub = who.hub.id, method = request.method, manager = !who.person;
  // Opening a shared circle link: any signed-in hub person sees the circle's name and joins; no hub roster is revealed.
  if (id === 'code') {
    if (method !== 'POST') return bad(404, 'Not found');
    if (!who.person) bad(403, 'Join a circle on your own page, signed in as yourself.');
    const code = String(body.code ?? '').trim().toLowerCase(), keys: [string, number][] = [[`circle-code:${hub}:${who.person}`, 8]];
    if (await blocked(env, keys)) bad(429, 'Too many tries. Wait ten minutes.');
    if (!/^\d{6}$/.test(code)) {await failed(env, keys); bad(404, 'That join code is wrong or has expired.');}
    const found = await env.DB.prepare('SELECT l.circle, c.name FROM circle_links l JOIN circles c ON c.hub = l.hub AND c.id = l.circle WHERE l.hub = ? AND l.code = ? AND l.code_expires > ?').bind(hub, code, now()).first<{circle: string; name: string}>() ?? (await failed(env, keys), bad(404, 'That join code is wrong or has expired.'));
    if (found) {
      const member = !!(await env.DB.prepare('SELECT 1 FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, found.circle, who.person).first());
      if (!member) await namesFreeIn(env, hub, found.circle, found.name, [who.person!]);
      if (!member) await env.DB.prepare('INSERT INTO circle_members (hub, circle, person, joined, position) VALUES (?, ?, ?, ?, ?)').bind(hub, found.circle, who.person, now(), await nextMemberPos(env, hub, found.circle)).run();
      await env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ? AND person = ?').bind(hub, found.circle, who.person).run();
      return {circle: {id: found.circle, name: found.name}, joined: true, already: member};
    }
  }
  if (id === 'link') {
    if (method !== 'POST') return bad(404, 'Not found');
    if (!who.person) bad(403, 'Open this link on your own page, signed in as yourself.');
    const token = text(body.token ?? '', 400, 'Link').trim() || bad(400, 'That link is not valid');
    const found = await env.DB.prepare('SELECT c.id, c.name FROM circle_links l JOIN circles c ON c.hub = l.hub AND c.id = l.circle WHERE l.id = ? AND l.hub = ?').bind(await sha(token), hub).first<{id: string; name: string}>() ?? bad(404, 'This circle link is no longer valid.');
    const member = !!(await env.DB.prepare('SELECT 1 FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, found.id, who.person).first());
    if (action === 'join') {
      if (!member) await namesFreeIn(env, hub, found.id, found.name, [who.person!]);
      if (!member) await env.DB.prepare('INSERT INTO circle_members (hub, circle, person, joined, position) VALUES (?, ?, ?, ?, ?)').bind(hub, found.id, who.person, now(), await nextMemberPos(env, hub, found.id)).run();
      return {circle: {id: found.id, name: found.name}, joined: true, already: member};
    }
    return {circle: {id: found.id, name: found.name}, member};
  }
  if (!id && method === 'POST') {
    const name = text(body.name ?? '', 60, 'Name').trim(); if (!name) bad(400, 'Give the circle a name');
    if (await env.DB.prepare('SELECT 1 FROM circles WHERE hub = ? AND lower(name) = lower(?)').bind(hub, name).first()) bad(409, 'There is already a circle with that name');
    const ownerId = manager ? HUB_OWNER : who.person ?? bad(403, 'A circle is made by someone in the hub.');
    let memberIds: string[] = manager ? [] : [ownerId];
    if (manager) {
      const wanted = Array.isArray(body.members) ? [...new Set(body.members.filter((one): one is string => typeof one === 'string').map(one => one.trim()).filter(Boolean))] : [];
      if (wanted.length) {
        const found = await env.DB.prepare(`SELECT id FROM people WHERE hub = ? AND left_at = 0 AND id IN (${wanted.map(() => '?').join(',')})`).bind(hub, ...wanted).all<{id: string}>();
        memberIds = found.results.map(one => one.id);
        if (memberIds.length !== wanted.length) bad(404, 'Someone chosen isn’t in the hub.');
      }
    }
    await namesFreeIn(env, hub, null, name, memberIds);
    // (Its id a short code, unique among the hub's circles, as a new person's: worker/keys.ts.)
    let cid = newKey(); while (await env.DB.prepare('SELECT 1 FROM circles WHERE hub = ? AND id = ?').bind(hub, cid).first()) cid = newKey();
    const login = await circleLogin(env, hub, name), password = newPassword(), pass = await hashPassword(password), shown = await seal(env, `circle-pass:${hub}/${cid}`, password), created = now();
    const position = await nextCirclePos(env, hub);
    const creatorManagers = manager ? [] : [ownerId];
    await env.DB.batch([
      env.DB.prepare('INSERT INTO circles (hub, id, name, login, pass, shown, owner, created, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(hub, cid, name, login, pass, shown, ownerId, created, position),
      ...memberIds.map((person, at) => env.DB.prepare('INSERT INTO circle_members (hub, circle, person, joined, position) VALUES (?, ?, ?, ?, ?)').bind(hub, cid, person, created, at)),
      ...creatorManagers.map(person => env.DB.prepare('INSERT INTO circle_managers (hub, circle, person, added) VALUES (?, ?, ?, ?)').bind(hub, cid, person, created)),
    ]);
    await newCircleLink(env, hub, cid, origin);
    const names = new Map(memberIds.length ? (await env.DB.prepare(`SELECT id, name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND left_at = 0 AND id IN (${memberIds.map(() => '?').join(',')})`).bind(hub, ...memberIds).all<{id: string; name: string; alias: string | null}>()).results.map(person => [person.id, person]) : []);
    const rows = memberIds.map(person => {const found = names.get(person); return {circle: cid, person, joined: created, name: found?.name ?? '', alias: found?.alias ?? null};});
    return {circle: circleDto({id: cid, name, login, owner: ownerId, created}, rows, creatorManagers, manager ? null : ownerId), username: login, password};
  }
  if (!id) return bad(404, 'Not found');
  const got = await circleFor(env, who, id), {row} = got, canManage = manager || (!!who.person && got.managers.includes(who.person));
  if (action === 'credentials' && method === 'GET') {
    if (!got.member && !canManage) bad(403, 'Only people in this circle can see its app sign-in.');
    const secret = await env.DB.prepare('SELECT login, shown FROM circles WHERE hub = ? AND id = ?').bind(hub, id).first<{login: string; shown: string}>(), password = await unseal<string>(env, `circle-pass:${hub}/${id}`, secret?.shown ?? null);
    if (password === null) bad(409, 'Rotate this circle’s credentials to see its password.');
    return {username: secret!.login, password};
  }
  if (action === 'link' && (method === 'GET' || method === 'POST')) {
    if (!canManage) bad(403, 'Only whoever manages this circle can share this circle.');
    return method === 'POST' ? await newCircleLink(env, hub, id, origin) : await circleLinkOf(env, hub, id, origin);
  }
  if (action === 'code' && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can share this circle.');
    return await newCircleCode(env, hub, id, origin);
  }
  if (action === 'invites' && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can invite people.');
    const wanted = typeof body.person === 'string' ? body.person.trim() : '', named = typeof body.name === 'string' ? body.name.trim() : text(body.name ?? body.person ?? '', 80, 'Name').trim();
    const found = wanted ? await env.DB.prepare("SELECT id, name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND id = ? AND left_at = 0").bind(hub, wanted).first<{id: string; name: string; alias: string | null}>()
      : await env.DB.prepare("SELECT id, name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND left_at = 0 AND (lower(name) = lower(?) OR lower(json_extract(data, '$.alias')) = lower(?) OR login = lower(?) OR id = lower(?)) ORDER BY created LIMIT 1").bind(hub, named, named, named, named).first<{id: string; name: string; alias: string | null}>();
    const target = found ?? bad(404, 'Nobody in this hub has that name.');
    const targetName = personShown(target.name, target.alias, who.person ?? null);
    if (await env.DB.prepare('SELECT 1 FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, target.id).first()) bad(409, `${targetName} is already in this circle.`);
    const existing = await env.DB.prepare('SELECT id FROM circle_invites WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, target.id).first<{id: string}>();
    const invite = existing?.id ?? newId(), created = now();
    await env.DB.prepare('INSERT INTO circle_invites (id, hub, circle, person, by, created, expires) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6 + 1209600) ON CONFLICT (hub, circle, person) DO UPDATE SET id = excluded.id, by = excluded.by, created = excluded.created, expires = excluded.expires').bind(invite, hub, id, target.id, who.person ?? '', created).run();
    if (!existing) {
      const circleName = (await env.DB.prepare('SELECT name FROM circles WHERE hub = ? AND id = ?').bind(hub, id).first<{name: string}>())?.name ?? 'a circle';
      const inviter = who.person ? (await env.DB.prepare("SELECT name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND id = ?").bind(hub, who.person).first<{name: string; alias: string | null}>()) : null;
      const by = inviter ? chosenName(inviter.name, inviter.alias) : (who.account?.name?.trim() || 'The hub manager');
      await pushTo(env, hub, target.id, {title: 'Circle Invitation', body: `${by} invited you to join the circle ${circleName}. Open your page to join or decline.`, open: '#/me/you', ttl: 1209600, urgency: 'high'}, undefined, 'circle');
    }
    return {id: invite};
  }
  if (action === 'invites' && rest && method === 'DELETE') {
    if (!canManage) bad(403, 'Only whoever manages this circle can take back an invitation.');
    await env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ? AND id = ?').bind(hub, id, rest).run(); return {};
  }
  if (action === 'join' && method === 'POST') {
    if (!who.person) bad(403, 'Only someone in the hub can join a circle.');
    const invite = await env.DB.prepare('SELECT 1 AS n FROM circle_invites WHERE hub = ? AND circle = ? AND person = ? AND expires > ?').bind(hub, id, who.person, now()).first<{n: number}>() ?? bad(404, 'There is no invitation to this circle for you.');
    const joined = !got.members.some(member => member.person === who.person);
    if (joined) await namesFreeIn(env, hub, id, row.name, [who.person!]);
    if (invite) await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO circle_members (hub, circle, person, joined, position) VALUES (?, ?, ?, ?, ?)').bind(hub, id, who.person, now(), await nextMemberPos(env, hub, id)), env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, who.person)]);
    // The circle's managers told, but the one who came in (members.ts, circleInNote; owner, 25 Dec: learned:D-NT-4).
    if (invite && joined) await circleIn(env, hub, got, who.person!, true);
    return {};
  }
  if (action === 'decline' && method === 'POST') {
    if (!who.person) bad(403, 'Only someone in the hub can answer an invitation.');
    await env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, who.person).run(); return {};
  }
  if (action === 'leave' && method === 'POST') {
    if (!got.member) bad(404, 'You are not in this circle.');
    const person = who.person ?? bad(403, 'Only a member can leave a circle.');
    // (A circle the hub made needs no manager of its own: whoever runs the hub manages it. learned:D-PE-12)
    const others = got.members.filter(member => member.person !== person), lastManager = row.owner !== HUB_OWNER && got.managers.includes(person) && got.managers.length <= 1;
    if (!others.length && row.owner !== HUB_OWNER) {
      await env.DB.batch(dropCircle(env, hub, id));
      for (const member of got.members) forgetSeats(hub, member.person);
      return {};
    }
    if (lastManager) bad(409, 'You are the last manager. Make someone else a manager before you leave.');
    await env.DB.batch([
      ...await keepCirclePicker(env, hub, person, {circle: id}),
      env.DB.prepare('DELETE FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, person),
      env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, person),
      env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, person),
    ]);
    forgetSeats(hub, person);
    return {};
  }
  /* Putting someone in a circle with no say of theirs is the hub manager's alone. Anyone in the hub can make a circle and so manage
     one, and someone in a circle can be picked from its profile picker (with no PIN, nothing is asked), so a circle manager adding
     anyone at will could open any profile in the hub. A circle manager sends an invitation instead, which the person accepts
     (learned:D-PE-8). */
  if (action === 'members' && !rest && method === 'POST') {
    if (!manager) bad(403, canManage ? 'Only the hub’s manager can add someone directly. Send them an invitation instead, and they’re in once they accept.' : 'Only the hub’s manager can add someone to a circle directly.');
    const person = typeof body.person === 'string' ? body.person.trim() : '', target = await env.DB.prepare("SELECT id, name, json_extract(data, '$.alias') AS alias FROM people WHERE hub = ? AND id = ? AND left_at = 0").bind(hub, person).first<{id: string; name: string; alias: string | null}>() ?? bad(404, 'That person is not in the hub.');
    if (got.members.some(member => member.person === target.id)) bad(409, `${personShown(target.name, target.alias, who.person ?? null)} is already in this circle.`);
    await namesFreeIn(env, hub, id, row.name, [target.id]);
    await env.DB.batch([env.DB.prepare('INSERT OR IGNORE INTO circle_members (hub, circle, person, joined, position) VALUES (?, ?, ?, ?, ?)').bind(hub, id, target.id, now(), await nextMemberPos(env, hub, id)), env.DB.prepare('DELETE FROM circle_invites WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, target.id)]);
    await circleIn(env, hub, got, target.id, false);
    return {};
  }
  if (action === 'members' && rest) {
    if (method !== 'DELETE') bad(404, 'Not found');
    if (!canManage) bad(403, 'Only whoever manages this circle can remove someone.');
    if (!got.members.some(member => member.person === rest)) bad(404, 'They are not in this circle.');
    // Taken out by someone else, they are told who (members.ts, circleOutNote; owner, 25 Dec: learned:D-NT-4); never for leaving themselves.
    const told = rest === who.person ? async () => {} : async () => {const by = who.person ? got.members.find(member => member.person === who.person) : null; await pushTo(env, hub, rest, {...circleOutNote(got.row.name, by ? chosenName(by.name, by.alias) : ''), ttl: 86400, urgency: 'normal'}, undefined, 'circle-out', {key: `circle-out ${id}`});};
    // (One the hub made stays, empty, for whoever runs the hub to fill again or delete: learned:D-PE-12.)
    const others = got.members.filter(member => member.person !== rest);
    if (!others.length && row.owner !== HUB_OWNER) {
      await env.DB.batch(dropCircle(env, hub, id));
      for (const member of got.members) forgetSeats(hub, member.person);
      await told();
      return {};
    }
    if (row.owner !== HUB_OWNER && got.managers.includes(rest) && got.managers.length <= 1) bad(409, 'A circle needs at least one manager. Make someone else a manager first.');
    await env.DB.batch([
      ...await keepCirclePicker(env, hub, rest, {circle: id}),
      env.DB.prepare('DELETE FROM circle_members WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, rest),
      env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, rest),
      env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, rest),
    ]);
    forgetSeats(hub, rest);
    await told();
    return {};
  }
  if (action === 'managers' && !rest && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can make someone a manager.');
    const person = typeof body.person === 'string' ? body.person.trim() : '';
    if (!person || !got.members.some(member => member.person === person)) bad(404, 'They are not in this circle.');
    const made = await env.DB.prepare('INSERT OR IGNORE INTO circle_managers (hub, circle, person, added) VALUES (?, ?, ?, ?)').bind(hub, id, person, now()).run();
    // Told they manage it now, and by whom (members.ts, managerNote; owner, 25 Dec: learned:D-NT-4): once, as it happens; never someone who
    // managed it already.
    if (made.meta.changes && person !== who.person) {
      const by = who.person ? got.members.find(member => member.person === who.person) : null;
      await pushTo(env, hub, person, {...managerNote(got.row.name, by ? chosenName(by.name, by.alias) : ''), ttl: 86400, urgency: 'normal'}, undefined, 'circle-manager', {key: `circle-manager ${id}`});
    }
    return {};
  }
  if (action === 'managers' && rest && method === 'DELETE') {
    if (!canManage) bad(403, 'Only whoever manages this circle can remove a manager.');
    if (!got.managers.includes(rest)) bad(404, 'They are not a manager of this circle.');
    if (row.owner !== HUB_OWNER && got.managers.length <= 1) bad(409, 'A circle needs at least one manager. Make someone else a manager first.');
    await env.DB.prepare('DELETE FROM circle_managers WHERE hub = ? AND circle = ? AND person = ?').bind(hub, id, rest).run();
    return {};
  }
  if (action === 'order' && !rest && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can reorder its people.');
    const sent = Array.isArray(body.members) ? body.members.filter((one): one is string => typeof one === 'string') : [];
    const current = got.members.map(member => member.person), wanted = [...new Set(sent)].filter(id => current.includes(id)), order = [...wanted, ...current.filter(id => !wanted.includes(id))];
    await env.DB.batch(order.map((person, at) => env.DB.prepare('UPDATE circle_members SET position = ? WHERE hub = ? AND circle = ? AND person = ?').bind(at, hub, id, person)));
    return {};
  }
  // Signing one of the circle's TVs out of it altogether (learned:D-PE-11): whoever manages it, or whoever runs the hub. Its app signs in to
  // the circle again with the circle's login; Rotate is how to keep it out.
  if (action === 'tvs' && rest && method === 'DELETE') {
    if (!canManage) bad(403, 'Only whoever manages this circle can sign its devices out.');
    const done = await env.DB.batch([env.DB.prepare('DELETE FROM devices WHERE hub = ? AND circle = ? AND ref = ?').bind(hub, id, rest), env.DB.prepare('DELETE FROM circle_gates WHERE hub = ? AND circle = ? AND ref = ?').bind(hub, id, rest),
      env.DB.prepare('DELETE FROM circle_seen WHERE hub = ? AND circle = ? AND tv = ?').bind(hub, id, rest)]);
    if (!done[0].meta.changes && !done[1].meta.changes) bad(404, 'That device is signed out of this circle already.');
    return {};
  }
  /* Switch profile on one of the circle's TVs, from its card: it goes back to its profile picker, choosing who's watching (owner, 26 Dec:
     learned:D-PE-11): whoever manages it, or whoever runs the hub. It is what their own Sign out on it does (keepCirclePicker): the TV stays signed in to the circle, and they stay signed in
     everywhere else. They are not told: it is someone at the TV pressing Switch profile, from the card instead. */
  if (action === 'picker' && rest && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can switch the profile on its devices.');
    const on = await env.DB.prepare("SELECT person FROM devices WHERE hub = ? AND circle = ? AND ref = ? AND person <> ''").bind(hub, id, rest).first<{person: string}>();
    if (!on) return await env.DB.prepare('SELECT 1 FROM circle_gates WHERE hub = ? AND circle = ? AND ref = ? AND expires > ?').bind(hub, id, rest, now()).first() ? bad(409, 'That device is at the profile picker already.') : bad(404, 'That device is signed out of this circle already.');
    await env.DB.batch(await keepCirclePicker(env, hub, on.person, {circle: id, ref: rest}));
    return {};
  }
  if (action === 'rotate' && method === 'POST') {
    if (!canManage) bad(403, 'Only whoever manages this circle can rotate this circle’s credentials.');
    return await rotateCircle(env, hub, row);
  }
  if (!action && method === 'PUT') {
    if (!canManage) bad(403, 'Only whoever manages this circle can rename this circle.');
    const name = text(body.name ?? '', 60, 'Name').trim(); if (!name) bad(400, 'Give the circle a name');
    if (await env.DB.prepare('SELECT 1 FROM circles WHERE hub = ? AND lower(name) = lower(?) AND id <> ?').bind(hub, name, id).first()) bad(409, 'There is already a circle with that name');
    // Its username follows (renamedLogin): the one it had stops working at once, and TVs signed in stay signed in.
    const {login, writes} = await renamedLogin(env, hub, row, name);
    await env.DB.batch([env.DB.prepare('UPDATE circles SET name = ? WHERE hub = ? AND id = ?').bind(name, hub, id), ...writes]).catch(() => bad(409, 'Someone else changed this circle just now. Try again.'));
    return {username: login};
  }
  if (!action && method === 'DELETE') {
    if (!canManage) bad(403, 'Only whoever manages this circle can delete this circle.');
    await env.DB.batch(dropCircle(env, hub, id));
    for (const member of got.members) forgetSeats(hub, member.person);
    return {};
  }
  return bad(404, 'Not found');
}
/* The circles' order on People and Connect, set by the manager: the ids sent, then any others in the order they had. */
async function reorderCircles(env: Env, who: Who, body: Body) {
  if (who.person) bad(403, 'Only the hub’s manager can reorder circles.');
  const hub = who.hub.id, current = (await env.DB.prepare('SELECT id FROM circles WHERE hub = ? ORDER BY position, created, id').bind(hub).all<{id: string}>()).results.map(row => row.id);
  const sent = Array.isArray(body.order) ? body.order.filter((one): one is string => typeof one === 'string') : [];
  const wanted = [...new Set(sent)].filter(id => current.includes(id)), order = [...wanted, ...current.filter(id => !wanted.includes(id))];
  await env.DB.batch(order.map((id, at) => env.DB.prepare('UPDATE circles SET position = ? WHERE hub = ? AND id = ?').bind(at, hub, id)));
  return {};
}
/* What the page of someone who left the hub loads (leave, below): their name, how their page looks, and who runs the hub, so it says only
   that they left and that whoever runs it can bring them back. Nothing else of theirs or the hub's: no group, Home, devices or accounts.
   (`manager`: the hub's manager is signed in beside them in this browser, as for anyone's page.) */
async function leftState(env: Env, who: Who & {person: string}) {
  const [mine, owner] = await env.DB.batch([env.DB.prepare('SELECT id, grp, name, theme, accent, left_at FROM people WHERE hub = ? AND id = ?').bind(who.hub.id, who.person), env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(who.hub.owner)]);
  const row = mine.results[0] as {id: string; grp: string; name: string; theme: string; accent: string; left_at: number} | undefined;
  if (!row) return null;
  return {role: 'person', personId: row.id, hub: {name: '', serverName: '', code: who.hub.code, hostUrl: '', metaUrl: '', missing: [], services: [], addons: [], defaults: {}, rows: [], v: who.hub.version, manager: !!who.manager, groups: [],
    people: [{id: row.id, name: row.name, groupId: row.grp, joined: true, left: row.left_at, trakt: false, lists: false, rows: null, settings: {}, can: {arrange: false, add: false, playback: false}, password: '', devices: []}],
    me: {name: (owner.results[0] as {name: string} | undefined)?.name ?? '', ...lookOf(row), passkeys: []}}};
}
async function state(env: Env, given: Who) {
  // Every Home in the hub kept as its changes before a page reads it, so the page only ever works on those (homes.ts).
  const who = await unsettledIn(env, given.hub.id, given.hub.data) ? {...given, hub: {...given.hub, data: await settle(env, given.hub.id)}} : given;
  const hub = who.hub, data = JSON.parse(hub.data) as HubData, mine = who.person;
  const [groups, people, devices, owner, ready, keys, passkeys, traktLinks, listKeys, jobs, plays, picked, shelves, seeNows, syncs, waits, tolds, favs, passkeyCounts, levels, counts, rate, shaped, shares, trouble, kept, streamed, openedRows, owedRows, silentRows, signinRows, readRows, appRows, pushRows, circleRows, memberRows, managerRows, inviteRows, pinRows, addonRows, tvRows, tvSeenRows, pinWaitRows, whereRows, ownCount, ownRefused, ...queued] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, data, version FROM groups WHERE hub = ? ORDER BY created, id').bind(hub.id),
    mine ? env.DB.prepare('SELECT id, grp, name, data, joined, paused, version, theme, accent FROM people WHERE hub = ? AND id = ?').bind(hub.id, mine) : env.DB.prepare('SELECT id, grp, name, data, joined, paused, version, created, left_at, findable FROM people WHERE hub = ? ORDER BY created, id').bind(hub.id),
    mine ? env.DB.prepare('SELECT ref, person, app, name, seen, place, net, circle FROM devices WHERE hub = ? AND person = ? ORDER BY seen DESC').bind(hub.id, mine) : env.DB.prepare('SELECT ref, person, app, name, seen, place, net, circle FROM devices WHERE hub = ? ORDER BY seen DESC').bind(hub.id),
    env.DB.prepare('SELECT name FROM accounts WHERE id = ?').bind(hub.owner),
    env.DB.prepare("SELECT owner, kind FROM secrets WHERE hub = ? AND kind IN ('upstream', 'upstream-aiom')").bind(hub.id),
    env.DB.prepare("SELECT kind, CASE WHEN kind = 'key:mdblist' THEN value END AS value FROM secrets WHERE hub = ? AND owner = ? AND kind IN ('key:tmdb', 'key:mdblist', 'key:posters', 'key:subsource', ?, ?)").bind(hub.id, HUB_OWNER, NOTICE_PAGE, NOTIFY),
    // The passkeys of whoever is signed in: the manager's own, or a person's own (theirs however that tab signed in as them: it
    // took their password or passkey). A manager's own view is given how many each person has (below), nothing more.
    // Each by its whole id, which Remove names (a short one matched two passkeys whose ids began alike). Theirs to see: their device
    // already holds it, and the page is theirs alone.
    who.account ? env.DB.prepare('SELECT id, name, created FROM passkeys WHERE account = ? ORDER BY created').bind(who.account.id)
      : env.DB.prepare('SELECT id, name, created FROM person_passkeys WHERE hub = ? AND person = ? ORDER BY created').bind(hub.id, mine ?? ''),
    env.DB.prepare('SELECT owner, value FROM secrets WHERE hub = ? AND kind = ? AND owner = coalesce(?, owner)').bind(hub.id, LINK, mine ?? null),
    env.DB.prepare("SELECT owner, value FROM secrets WHERE hub = ? AND kind = 'mdblist' AND owner = coalesce(?, owner)").bind(hub.id, mine ?? null),
    // The background work, for the manager: when it last ran, how often it has, what waits for Trakt, the last daily check. The
    // next My lists row due counts only rows still on a Home: one taken off is never worked out again.
    // Nobody who left the hub counts as due or waiting (util.ts, stayed): every step passes them by until they are brought back.
    (mine ? env.DB.prepare("SELECT '' AS health, 0 AS leftDue, '' AS failover, '' AS readyHosts, '' AS names") : env.DB.prepare(`SELECT (SELECT at FROM runs WHERE job = 'cron') AS last, (SELECT count FROM runs WHERE job = 'cron') AS runs, (SELECT since FROM runs WHERE job = 'cron') AS since,
      (SELECT max(at) FROM drift WHERE hub = ?1 AND work IS NULL AND result IS NOT NULL) AS ran, (SELECT count(*) FROM trakt_outbox t WHERE t.hub = ?1 AND t.held IS NULL AND ${stayed('t.hub', 't.person')}) AS waiting,
      (SELECT max(day) FROM drift WHERE hub = ?1 AND work IS NULL) AS checked, (SELECT count(*) FROM drift WHERE hub = ?1 AND day = (SELECT max(day) FROM drift WHERE hub = ?1) AND work IS NULL) AS people, (SELECT count(*) FROM drift WHERE hub = ?1 AND work IS NOT NULL) AS checking,
      (SELECT max(at) FROM foryou WHERE hub = ?1) AS pickedAt, (SELECT count(*) FROM foryou_sync WHERE hub = ?1) AS syncing, (SELECT min(at) FROM foryou_sync WHERE hub = ?1) AS syncingSince, (SELECT at FROM rows_cache WHERE hub = ?1 AND person = ?4 AND kind = ?5) AS setups, (SELECT max(json_extract(items, '$.ran')) FROM rows_cache WHERE hub = ?1 AND kind = 'recs') AS recsAt, (SELECT count(*) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'recs' AND ${stayed('c.hub', 'c.person')}) AS recs, (SELECT min(c.at) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'recs' AND ${stayed('c.hub', 'c.person')}) AS recsDue, (SELECT max(json_extract(items, '$.ran')) FROM rows_cache WHERE hub = ?1 AND kind = 'ahead') AS aheadAt, (SELECT count(*) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'ahead' AND ${stayed('c.hub', 'c.person')}) AS aheads, (SELECT min(c.at) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'ahead' AND ${stayed('c.hub', 'c.person')}) AS aheadDue, (SELECT max(json_extract(items, '$.ran')) FROM rows_cache WHERE hub = ?1 AND kind = 'certs') AS ratedAt, (SELECT at FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'titles') AS titlesAt, (SELECT at FROM runs WHERE job = 'forget') AS forgotAt, (SELECT json_extract(items, '$.ran') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'lists' AND json_valid(items)) AS listsAt, (SELECT json_extract(items, '$.bad') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'lists' AND json_valid(items)) AS listsBad, (SELECT json_extract(items, '$.unknown') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'lists' AND json_valid(items)) AS listsUnknown, (SELECT json_extract(items, '$.checked') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'lists' AND json_valid(items)) AS listsChecked, (SELECT json_array_length(items, '$.todo') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'lists' AND json_valid(items)) AS listsLeft, (SELECT json_extract(items, '$.missed') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'services' AND json_valid(items)) AS servicesMissed, (SELECT at FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'moments') AS momentsAt, (SELECT json_extract(items, '$.ran') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'services' AND json_valid(items)) AS servicesAt, (SELECT json_extract(items, '$.of') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'services' AND json_valid(items)) AS servicesOf, (SELECT json_array_length(items, '$.todo') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'services' AND json_valid(items)) AS servicesLeft, (SELECT coalesce(sum(json_array_length(c.items, '$.want')), 0) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'certs' AND ${stayed('c.hub', 'c.person')}) AS rating, (SELECT max(at) FROM rows_cache WHERE hub = ?1 AND kind = 'shelf') AS shelved, (SELECT count(*) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'shelf' AND ${stayed('c.hub', 'c.person')}) AS shelves, (SELECT max(good) FROM sync WHERE hub = ?1 AND matching = 1) AS matched, (SELECT count(*) FROM sync y WHERE y.hub = ?1 AND y.matching = 1 AND ${stayed('y.hub', 'y.person')}) AS matching, (SELECT max(good) FROM favs WHERE hub = ?1) AS hearted, (SELECT count(*) FROM favs f WHERE f.hub = ?1 AND ${stayed('f.hub', 'f.person')} AND EXISTS (SELECT 1 FROM secrets s WHERE s.hub = f.hub AND s.owner = f.person AND s.kind = ?3)) AS hearting, (SELECT count(*) FROM sync y JOIN secrets s ON s.hub = y.hub AND s.owner = y.person AND s.kind = ?3 WHERE y.matching = 1 AND ${stayed('y.hub', 'y.person')}) AS syncAll, (SELECT max(lists_at) FROM drift WHERE hub = ?1) AS listed, (SELECT count(*) FROM people p JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'mdblist' WHERE p.hub = ?1 AND p.left_at = 0 AND json_extract(p.data, '$.lists') = 1) AS listers, (SELECT max(at) FROM level WHERE hub = ?1) AS levelAt, (SELECT count(*) FROM level l WHERE l.hub = ?1 AND l.work IS NOT NULL AND ${stayed('l.hub', 'l.person')}) AS levelling, (SELECT min(c.at) FROM rows_cache c INDEXED BY rows_cache_hub_kind JOIN people p ON p.hub = c.hub AND p.id = c.person AND p.left_at = 0 WHERE c.hub = ?1 AND c.kind = 'shelf' AND EXISTS (SELECT 1 FROM json_each(p.data, '$.rows') r WHERE json_extract(r.value, '$.id') IN ('trakt-lists', 'trakt-liked-lists') AND json_extract(r.value, '$.on') = 1)) AS shelfDue,
      (SELECT host FROM notices WHERE hub = ?1) AS noticeHost, (SELECT called FROM notices WHERE hub = ?1) AS noticeAt, (SELECT result FROM notices WHERE hub = ?1) AS noticeResult, (SELECT wanted FROM notices WHERE hub = ?1) AS noticeWanted, (SELECT retry FROM notices WHERE hub = ?1) AS noticeRetry,
      (SELECT json_group_array(kind) FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind >= '${REFUSED}' AND kind < '${REFUSED.slice(0, -1)};' AND CAST(items AS INTEGER) >= ${REFUSED_SAYS}) AS refused,
      (SELECT at FROM runs WHERE job = 'streams-ready') AS streamsAt, (SELECT items FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'streams-behind') AS streamsBehind,
      (SELECT items FROM rows_cache WHERE hub = '#site' AND person = '#hub' AND kind = 'servers') AS health, (SELECT items FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'uptime') AS names,
      (SELECT items FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'failover') AS failover, (SELECT count(*) FROM server_history WHERE hub = ?1 AND switched >= 1000 * json_extract((SELECT items FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'failover' AND json_valid(items)), '$.moved.at')) AS movedOn,
      (SELECT json_group_object(host, people) FROM (SELECT substr(kind, instr(kind, '@') + 1) AS host, count(DISTINCT CASE WHEN owner NOT LIKE '#%' THEN owner END) AS people FROM secrets WHERE +hub = ?1 AND ((kind >= 'aiom@' AND kind < 'aiom@~') OR (kind >= 'catalogs@' AND kind < 'catalogs@~') OR (kind >= 'players@' AND kind < 'players@~')) AND substr(kind, -8) != '-pending' GROUP BY host)) AS readyHosts,
      (SELECT at FROM runs WHERE job = 'homes-ready') AS homesAt, (SELECT count(*) FROM rows_cache c INDEXED BY rows_cache_hub_kind WHERE c.hub = ?1 AND c.kind = 'home-behind' AND ${stayed('c.hub', 'c.person')}) AS homesDue, (SELECT count(*) FROM secrets s WHERE s.hub = ?1 AND s.kind = 'aiom' AND ${stayed('s.hub', 's.owner')}) AS homesPeople,
      (SELECT json_group_object(url, n) FROM (SELECT j.value AS url, count(*) AS n FROM rows_cache r INDEXED BY rows_cache_hub_kind, json_each(r.items) j WHERE r.hub = ?1 AND r.kind = 'home-behind' AND json_valid(r.items) AND ${stayed('r.hub', 'r.person')} GROUP BY j.value)) AS homesBehind,
      (SELECT at FROM runs WHERE job = 'leaving') AS leftAt, (SELECT count(*) FROM secrets WHERE +hub = ?1 AND (kind = 'players-was' OR (kind >= 'left:' AND kind < 'left;'))) AS leftDue,
      (SELECT at FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits') AS creditsAt, (SELECT json_extract(items, '$.starts') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsStarts,
      (SELECT json_extract(items, '$.owed') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsOwed, (SELECT json_extract(items, '$.spread') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsSpread,
      (SELECT json_extract(items, '$.searched') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsSearched, (SELECT json_extract(items, '$.continued') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsContinued,
      (SELECT json_extract(items, '$.week') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsWeek, (SELECT json_extract(items, '$.moved') FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'credits' AND json_valid(items)) AS creditsMoved,
      (SELECT at FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'backup') AS backupAt, (SELECT max(at) FROM years WHERE hub = ?1) AS yearAt, (SELECT count(*) FROM years WHERE hub = ?1 AND facts <> '') AS yearMade, (SELECT max(told) FROM years WHERE hub = ?1) AS yearToldAt, (SELECT count(*) FROM years WHERE hub = ?1 AND told > 0) AS yearTold, ${availableQuery}, (SELECT created FROM hubs WHERE id = ?1) AS made, (SELECT at FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'needs') AS needsAt, (SELECT max(at) FROM addon_checks WHERE hub = ?1) AS addonsAt,
      ${broughtJobs},
      (SELECT max(at) / 1000 FROM server_history WHERE hub = ?1) AS historyAt, (SELECT count(*) FROM server_history WHERE hub = ?1 AND body IS NOT NULL) AS historyKept, (SELECT count(*) FROM server_history WHERE hub = ?1 AND big > 0) AS historyBig,
      (SELECT count(*) FROM secrets s WHERE s.kind = 'aiom' AND s.hub = ?1 AND ${stayed('s.hub', 's.owner')} AND NOT EXISTS (SELECT 1 FROM server_history c WHERE c.hub = s.hub AND c.person = s.owner AND (c.body IS NOT NULL OR c.big > 0))) AS historyToCopy,
      (SELECT count(*) FROM server_history c WHERE c.hub = ?1 AND c.owed > 0 AND ${stayed('c.hub', 'c.person')}) AS historyMoving, (SELECT count(*) FROM server_history WHERE hub = ?1 AND owed = 0 AND verified > 0 AND switched > (SELECT max(switched) FROM server_history WHERE hub = ?1) - 86400000
        AND ((SELECT max(verified) FROM server_history WHERE hub = ?1) > unixepoch() * 1000 - 86400000 OR EXISTS (SELECT 1 FROM server_history WHERE hub = ?1 AND owed > 0))) AS historyMoved,
      (SELECT json_group_array(json_array(substr(job, ${USED.length + 1}), count, coalesce(since, 0))) FROM (SELECT job, count, since FROM runs WHERE job > '${USED}' AND job < '${USED}' || ?2 ORDER BY job DESC)) AS used,
      (SELECT json_group_array(json_array(substr(job, ${TOOK.length + 1}), count, coalesce(since, 0), until)) FROM runs WHERE job >= '${TOOK}' || ?6 AND job < '${TOOK}' || ?2) AS took,
      (SELECT count FROM runs WHERE job = '${WAITED}' || ?2) AS traktWaited`).bind(hub.id, new Date().toISOString().slice(0, 10), LINK, SETUPS_OWNER, SETUPS, new Date(Date.now() - TOOK_DAYS * 86_400_000).toISOString().slice(0, 10))),
    // Who has played something here: their Recently Watched has something in it even without Trakt or MDBList. One look per
    // person (the first of their plays by the table's own key), not a read of every play the hub ever had.
    // And who fetched a title's file here, played or downloaded (`fetched`: Recommended and New for you go on downloads too).
    env.DB.prepare('SELECT p.id AS person, EXISTS (SELECT 1 FROM plays y WHERE y.hub = p.hub AND y.person = p.id) AS played FROM people p WHERE p.hub = ? AND p.id = coalesce(?, p.id) AND (EXISTS (SELECT 1 FROM plays y WHERE y.hub = p.hub AND y.person = p.id) OR EXISTS (SELECT 1 FROM fetches f WHERE f.hub = p.hub AND f.person = p.id AND f.title IS NOT NULL))').bind(hub.id, mine ?? null),
    // What each For you place holds today, by name and what it came from (the manager sees them on that person's Home tab), the
    // day's other options, and when it was picked.
    env.DB.prepare('SELECT person, picks, pool, never, at, day, sig FROM foryou WHERE hub = ? AND person = coalesce(?, person)').bind(hub.id, mine ?? null),
    // When each My lists row was last worked out (0: asked for again, shelf.ts), for the row's line on their Home.
    // Its tiles too (name and picture of each list), so the row shows them on the site as the apps do. With them, read in the same
    // query, the rows each person's apps leave out as empty (rows.ts, EMPTY; learned:D-RW-4), for their Home here to say so; only
    // while kept copies are on, as nothing leaves them out otherwise.
    env.DB.prepare('SELECT person, kind, at, items FROM rows_cache WHERE hub = ? AND kind IN (?, ?) AND person = coalesce(?, person)').bind(hub.id, SHELF, keeping(env) ? EMPTY : SHELF, mine ?? null),
    // Each person's see-now list (seenow.ts), which their My lists row leaves out; on their own page, its name and how many titles it
    // holds as far as it was read (its kept pages, rows.ts), else as Trakt counted them when it was chosen.
    env.DB.prepare(`SELECT s.person, s.items, (SELECT sum(json_array_length(c.items)) FROM rows_cache c WHERE c.hub = s.hub AND c.person = s.person AND json_valid(c.items) AND (c.kind = 'list_mine_' || json_extract(s.items, '$.list')
      OR (c.kind > 'list_mine_' || json_extract(s.items, '$.list') || '.' AND c.kind < 'list_mine_' || json_extract(s.items, '$.list') || '/'))) AS kept FROM rows_cache s WHERE s.hub = ?1 AND s.kind = ?2 AND s.person = coalesce(?3, s.person) AND json_valid(s.items)`).bind(hub.id, SEE_NOW, mine ?? null),
    // Whether each person's Trakt is synced and how that stands, and how long their oldest call has waited for Trakt.
    // The daily look's own failing counts too (drift.ts): whichever has failed longer is said.
    syncQuery(env, hub.id, mine ?? null),
    // (With how many: the line that says so gives the count. And why Trakt refused any of them, for a call it holds: trakt.ts, HOLDS.)
    env.DB.prepare('SELECT person, min(made) AS since, count(*) AS n, max(held) AS held FROM trakt_outbox WHERE hub = ? AND person = coalesce(?, person) GROUP BY person').bind(hub.id, mine ?? null),
    // Until when Trakt asked the hub to wait before calling it again (trakt.ts, traktPause: one wait for the whole site, everyone's
    // calls alike), so pages can say the time. A wait over within seconds (WAIT_SAID) is not said.
    pauseQuery(env),
    // Whose "Sync my watchlist too" is on, and what the cron counted for the offer under it (their own page only, below).
    env.DB.prepare('SELECT person, found FROM favs WHERE hub = ? AND person = coalesce(?, person)').bind(hub.id, mine ?? null),
    // How many passkeys each person has. A count only: which devices, and the keys, are theirs alone.
    env.DB.prepare('SELECT person, count(*) AS n FROM person_passkeys WHERE hub = ? AND person = coalesce(?, person) GROUP BY person').bind(hub.id, mine ?? null),
    // Bringing their places level (level.ts), while it is under way: counts only, never what.
    levelQuery(env, hub.id, mine ?? null),
    // Today's requests on this hub, by app and by person, for its budget and who is past their daily limit (requests.ts): the manager's
    // own view only.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : countsQuery(env, hub.id),
    // Requests per hour of watching on this hub lately (requests.ts, rateAsk: kept ten minutes by each running copy), for what a daily limit buys: one number, the same for
    // everyone on the hub.
    rateAsk(env, hub.id),
    // The shape of this hub's day, its last week hour by hour (requests.ts, shapeAsk: kept for the day by each running copy), for Today's
    // pace: the manager's own view only.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : shapeAsk(env, hub.id),
    // The lists people here shared with the hub (shared.ts): each person's Home lists everyone else's.
    sharesQuery(env, hub.id),
    // Trouble at the hub's two servers lately (servers.ts), for the manager's Servers card and People.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : troubleQuery(env, hub.id),
    // When kept copies of Homes were last made again behind, whose are due, and when one last stood in for a server (kept.ts).
    mine || !keeping(env) ? env.DB.prepare('SELECT 1 WHERE 0') : dueQuery(env, hub.id),
    // What came back when titles were asked to play, the last two weeks (servers.ts, countStreams), for the Servers card.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : streamsQuery(env, hub.id),
    // What people got when they opened a title to play, the last two weeks (servers.ts, OPENS): nothing shows it yet.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : opensQuery(env, hub.id),
    // A copy of their history owed for over a day to a setup made again that has not taken it in (history.ts): since when, never what.
    owedQuery(env, hub.id, mine ?? null),
    // An app of someone's that stopped reporting plays (silentQuery), for the manager's Needs a look.
    // (A member's own too, for their own Needs a look alone: their page's people never carry it.)
    silentQuery(env, hub.id, mine ?? null),
    // Someone's apps failing to sign in (signinQuery), for the manager's Needs a look.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : signinQuery(env, hub.id),
    // The database's reads today on this whole copy (reads.ts), for the manager's Today card and Needs a look: one row.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : readsQuery(env),
    // Trakt refusing the hub's own app (trakt.ts, APP_REFUSED), for the manager's Needs a look.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : appQuery(env),
    // Notifications on the devices of whoever is signed in (push.ts): how many, and whether this one is among them. Counts only.
    env.DB.prepare('SELECT count(DISTINCT p.ref) AS n, coalesce(max(p.session = ?3), 0) AS here, max(CASE WHEN p.session = ?3 THEN p.off END) AS off, max(p.sent) AS last, count(DISTINCT CASE WHEN p.result != \'ok\' THEN p.ref END) AS failing FROM pushes p JOIN sessions s ON s.id = p.session AND s.expires > ?4 WHERE p.hub = ?1 AND p.person = ?2').bind(hub.id, mine ?? HUB_OWNER, who.session, now()),
    env.DB.prepare('SELECT id, name, login, owner, created FROM circles WHERE hub = ? ORDER BY position, created, id').bind(hub.id),
    env.DB.prepare("SELECT m.circle, m.person, m.joined, p.name, json_extract(p.data, '$.alias') AS alias FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person WHERE m.hub = ? AND p.left_at = 0 ORDER BY m.circle, m.position, m.joined, p.name").bind(hub.id),
    env.DB.prepare('SELECT circle, person FROM circle_managers WHERE hub = ?').bind(hub.id),
    env.DB.prepare("SELECT i.id, i.circle, i.person, i.by, i.created, p.name, json_extract(p.data, '$.alias') AS alias, CASE WHEN i.by = '' THEN (SELECT a.name FROM hubs h JOIN accounts a ON a.id = h.owner WHERE h.id = i.hub) ELSE coalesce(b.name, i.by) END AS byName, json_extract(b.data, '$.alias') AS byAlias FROM circle_invites i JOIN people p ON p.hub = i.hub AND p.id = i.person LEFT JOIN people b ON b.hub = i.hub AND b.id = i.by WHERE i.hub = ? AND p.left_at = 0 AND i.expires > ? ORDER BY i.created").bind(hub.id, now()),
    mine ? env.DB.prepare('SELECT person FROM person_pins WHERE hub = ? AND person = ?').bind(hub.id, mine) : env.DB.prepare('SELECT person FROM person_pins WHERE hub = ?').bind(hub.id),
    // The stream sources added by link having trouble (addons.ts), for the manager's own view alone: a member never reads them.
    mine ? env.DB.prepare('SELECT 1 WHERE 0') : addonTroubleQuery(env, hub.id),
    // The circles' TVs (tvsOf): each line signed in with a circle's login, on someone or waiting at its picker; for a member, only those of
    // the circles they are in. And when each person was last on each (circle_seen): a member's own, and for a circle they manage, everyone's,
    // read only for when the TV was last used.
    env.DB.prepare(`SELECT circle, ref, name, app, seen, person FROM devices WHERE hub = ?1 AND circle <> '' AND (?2 IS NULL OR circle IN (SELECT circle FROM circle_members WHERE hub = ?1 AND person = ?2) OR circle IN (SELECT circle FROM circle_managers WHERE hub = ?1 AND person = ?2))
      UNION ALL SELECT circle, ref, name, app, 0 AS seen, '' AS person FROM circle_gates WHERE hub = ?1 AND ref <> '' AND expires > ?3 AND (?2 IS NULL OR circle IN (SELECT circle FROM circle_members WHERE hub = ?1 AND person = ?2) OR circle IN (SELECT circle FROM circle_managers WHERE hub = ?1 AND person = ?2))`).bind(hub.id, mine ?? null, now()),
    env.DB.prepare('SELECT circle, tv, person, at FROM circle_seen WHERE hub = ?1 AND (?2 IS NULL OR person = ?2 OR circle IN (SELECT circle FROM circle_managers WHERE hub = ?1 AND person = ?2))').bind(hub.id, mine ?? null),
    // Wrong PINs on someone's profile in each circle past the free ones (front.ts, pinOpens), for the wait their Connect shows with Clear
    // it: a member's own, and everyone's for whoever runs the hub.
    env.DB.prepare(`SELECT m.circle, m.person, a.count, a.reset, a.tv FROM circle_members m JOIN attempts a ON a.key = 'circle-pin:' || m.hub || ':' || m.circle || ':' || m.person
      WHERE m.hub = ?1 AND (?2 IS NULL OR m.person = ?2) AND a.reset > ?3 AND a.count > ${PIN_FREE}`).bind(hub.id, mine ?? null, now()),
    // Where each person watches (limit.ts, countriesOf; learned:D-RC-2), for the name their apps show the world's Trending rows by
    // (src/data.ts, placedTitle): the place alone, as their own rows go by it; and the country worked out for them, what Where you
    // watch offers as automatic (learned:D-RC-3).
    countriesOf(env, hub.id),
    // A member's own Needs a look (learned:D-NT-8): their requests today, and Trakt refusing their account in the last day, as needsNow
    // reads them for everyone, for them alone.
    // (With their last hours, for their own lead: requests.ts, hoursAsked.)
    mine ? env.DB.prepare(`SELECT count, extra, ${hoursAsked()} FROM requests_people WHERE day = ? AND hub = ? AND person = ?`).bind(today(), hub.id, mine) : env.DB.prepare('SELECT 1 WHERE 0'),
    mine ? env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ? AND at > ?').bind(hub.id, mine, ACCOUNT_REFUSED, now() - 86400) : env.DB.prepare('SELECT 1 WHERE 0'),
    // Whose For you or Right now rows wait for their pick after a change, and what the time they are ready by goes on (foryou.ts,
    // pickingOf): every change waiting on the site counts, as the cron picks one person a run whatever the hub.
    ...queueAsk(env, hub.id, mine ?? null),
  ]);
  const wheres = new Map((whereRows.results as {person: string; place: string | null}[]).map(row => [row.person, chartPlace(codeIn(row.place)).place]));
  const founds = new Map((whereRows.results as {person: string; found: string | null}[]).flatMap(row => codeIn(row.found) ? [[row.person, codeIn(row.found)] as const] : []));
  const owedOf = new Map((owedRows.results as {person: string; owed: number}[]).map(row => [row.person, Math.floor(row.owed / 1000)])), quietOf = silentOf(mine ? [] : silentRows.results), failingIn = signinOf(mine ? [] : signinRows.results);
  const keptNow = kept.results[0] as {made: number | null; stood: number | null; opened: number | null; due: number} | undefined;
  // Whether kept copies stood in during a span of trouble at AIOMetadata: a Home's (`stood`), a page past Home's (`opened`).
  const during = (at: number | null | undefined, span: Trouble) => !!at && at >= span.since && at <= span.until + QUIET;
  const levelOf = new Map((levels.results as {person: string; total: number; done: number; home: number; failing: number | null; fault: string | null}[]).map(row => [row.person, {total: row.total, done: row.done, home: row.home, suggest: row.home > SUGGEST, failing: row.failing, why: row.fault}]));
  const passkeyCount = new Map((passkeyCounts.results as {person: string; n: number}[]).map(row => [row.person, row.n]));
  const forYou = new Map((picked.results as {person: string; picks: string; pool: string; never: string; at: number}[]).map(row => [row.person, {names: namesOf(row.picks), kinds: kindsOf(row.picks), at: row.at, detail: detailOf(row.picks, row.pool, row.never)}]));
  const shelfRows = (shelves.results as {person: string; kind: string; at: number; items: string}[]).filter(row => row.kind === SHELF), emptyOf = new Map((shelves.results as {person: string; kind: string; items: string}[]).filter(row => row.kind === EMPTY).map(row => [row.person, emptyRows(row.items)]));
  const shelfAt = new Map(shelfRows.map(row => [row.person, row.at]));
  const seeNowOf = new Map((seeNows.results as {person: string; items: string; kept: number | null}[]).flatMap(row => {const chosen = seeNowIn(row.items); return chosen ? [[row.person, {list: `trakt-mine.${chosen.list}`, name: chosen.name, count: row.kept ?? chosen.count}]] : [];}));
  const shelfTiles = new Map(shelfRows.map(row => [row.person, shelfFrom(row.items).filter(list => list.id !== seeNowOf.get(row.person)?.list).map(list => ({id: list.id, title: list.title, image: list.cover, ...(likedList(list.id) ? {liked: true} : {})}))]));
  // Which MDBList account each person's progress goes to (the name only; the key never leaves the vault).
  const listsName: Record<string, string> = {};
  const moves: Record<string, string> = {}, keyed = new Set<string>();
  for (const row of listKeys.results as {owner: string; value: string}[]) {const kept = await unseal<{key?: string; username?: string; moving?: string}>(env, `${hub.id}/${row.owner}/mdblist`, row.value); if (kept?.key) keyed.add(row.owner); if (kept?.username) listsName[row.owner] = kept.username; if (kept?.moving) moves[row.owner] = kept.moving;}
  const traktOf = env.TRAKT_CLIENT_ID ? await links(env, hub.id, traktLinks.results as {owner: string; value: string}[]) : {};
  const history = Object.fromEntries(Object.entries(traktOf).map(([id, link]) => [id, {username: link.username, again: link.again}]));
  const syncOf = syncsOf(syncs.results as SyncRow[]);
  const waitOf = new Map((waits.results as {person: string; since: number}[]).map(row => [row.person, row.since])), queuedOf = new Map((waits.results as {person: string; n: number}[]).map(row => [row.person, row.n])), refusingOf = new Map((waits.results as {person: string; held: number | null}[]).filter(row => row.held).map(row => [row.person, row.held!]));
  const told = (tolds.results[0] as {at: number} | undefined)?.at;
  const matchingOf = (id: string): Matching | null => {
    if (!traktOf[id]) return null;
    const row = syncOf.get(id);
    return {on: !!row?.matching, earlier: !!row?.earlier, passed: row?.passed != null && row.passed === traktOf[id].since, ask: traktOf[id].ask && !row, good: row?.good ?? 0, failing: row?.failing ?? null, why: row?.why ?? null, waiting: waitOf.get(id) ?? null, ...(queuedOf.get(id) ? {queued: queuedOf.get(id)} : {}), ...(refusingOf.get(id) ? {refusing: refusingOf.get(id)} : {}), ...(sendsMoves(env) ? {moves: true} : {}), ...(told ? {until: told} : {})};
  };
  const own = new Set((ready.results as {owner: string; kind: string}[]).filter(row => row.kind === 'upstream-aiom').map(row => row.owner)), heartsOn = new Map((favs.results as {person: string; found: string | null}[]).map(row => [row.person, foundOf(row.found)]));
  const heartsOf = (id: string) => {
    if (!own.has(id) || !traktOf[id] || traktOf[id].again) return null;
    const found = mine === id ? heartsOn.get(id) : null;
    return {on: heartsOn.has(id), ...(found ? {extra: found.list.length, more: found.more} : {})};
  };
  const linked = new Set((ready.results as {owner: string}[]).map(row => row.owner)), playedHere = new Set((plays.results as {person: string; played: number}[]).filter(row => row.played).map(row => row.person)), fetchedHere = new Set((plays.results as {person: string}[]).map(row => row.person));
  // People in the one order every page shows them in (src/data.ts, peopleInOrder; learned:D-PE-6): sorted here, once.
  const ordered = groupsInOrder(groups.results as unknown as GroupRow[], data.order), persons = peopleInOrder(people.results as unknown as PersonRow[], ordered, row => row.grp);
  // Whose the hub's MDBList key is, for the manager only (mdblist.ts, hubAccount): '' when MDBList hasn't said, null with no key.
  const account = mine ? null : await hubAccount(env, hub.id, (keys.results as {kind: string; value: string | null}[]).find(row => row.kind === 'key:mdblist')?.value ?? undefined);
  const pinned = new Set((pinRows.results as {person: string}[]).map(row => row.person));
  if (mine && !persons.length) return null;
  // (Nobody who left: nothing is picked for them while they are away, so nothing of theirs waits for it. In the order they were added,
  // as the picking queue goes by it: foryou.ts, noteChanges.)
  const staying = (people.results as unknown as PersonRow[]).filter(row => !row.left_at), pickings = pickingFor(env, {id: hub.id, data: hub.data}, groups.results as unknown as GroupRow[], staying, picked.results as {person: string; day: string; sig: string}[], queued);
  // An invited person gets themselves, their group and the defaults. Never the other people, the server choice or the manager's account.
  // Who is past the daily limit that applies to them today (requests.ts: their share of the hub's budget), for the manager's
  // People page only.
  const budget = budgetOf(env, data.budget), groupShares = new Map((groups.results as unknown as GroupRow[]).map(group => [group.id, (JSON.parse(group.data) as GroupData).settings?.dailyShare]));
  const spent = mine ? new Set<string>() : pastOf(counts.results as CountRow[], persons.map(row => ({id: row.id, limit: limitOf(shareOf((JSON.parse(row.data) as PersonData).settings?.dailyShare, groupShares.get(row.grp), data.defaults.dailyShare), budget)})));
  const shown = ordered.filter(group => !mine || group.id === persons[0].grp);
  // Profile circles: the manager sees every one (to clean up); a person sees only the circles they are in, and invitations to them.
  const allCircles = circleRows.results as CircleRow[];
  const allMembers = memberRows.results as CircleMemberRow[], allManagers = managerRows.results as {circle: string; person: string}[], allInvites = inviteRows.results as CircleInviteRow[];
  const managersFor = (circle: string) => allManagers.filter(manager => manager.circle === circle).map(manager => manager.person);
  const shownCircles = allCircles.filter(row => circleVisible(row, allMembers.filter(member => member.circle === row.id), mine) || (!!mine && managersFor(row.id).includes(mine)));
  const tvsIn = tvsOf(tvRows.results as TvRow[], tvSeenRows.results as {circle: string; tv: string; person: string; at: number}[], mine,
    (circle, person) => (one => one ? chosenName(one.name, one.alias) : undefined)(allMembers.find(member => member.circle === circle && member.person === person)));
  // A wait standing on someone's profile in a circle: until when (unix seconds), by person; a member is given only their own.
  const waitsIn = (circle: string) => Object.fromEntries((pinWaitRows.results as {circle: string; person: string; count: number; reset: number}[]).filter(one => one.circle === circle)
    .map(one => [one.person, one.reset - PIN_FORGET + pinWait(one.count)] as const).filter(([, until]) => until > now()));
  /* Their own Needs a look (owner, 25 Dec: learned:D-NT-8): on a member's own page alone, never the manager's view. Their PIN waiting in a
     circle (with the TV the last wrong one was typed on); and the lines their notifications say (members.ts, linesOf: one source of the
     words and the rules) that are theirs to put right, worked out from the same facts as needsNow's, read for them alone. Each goes once it
     is put right; none, nothing. */
  let ownNeeds: OwnNeed[] = [], ownToday: Hub['ownToday'] | undefined;
  if (mine) {
    const time = now(), row = persons[0], got = ownCount.results[0] as {count: number; extra: number; hn?: number; hp?: number; hq?: number} | undefined, refused = (row => row ? Number((JSON.parse(row.items) as {status?: number}).status) || 0 : 0)(ownRefused.results[0] as {items: string} | undefined);
    const limit = limitOf(shareOf((JSON.parse(row.data) as PersonData).settings?.dailyShare, groupShares.get(row.grp), data.defaults.dailyShare), budget);
    const group = (one => one ? JSON.parse(one.data) as GroupData : undefined)((groups.results as unknown as GroupRow[]).find(one => one.id === row.grp));
    const sat = await sittingsOf(env, hub.id, mine, time, time, {people: [mine], groups: []}, true), players = playersOf(sat, mine, time), quiet = silentOf(silentRows.results).get(mine) ?? [];
    // Their own bar under You, with its stretch and line (src/data.ts, leadOf; owner, 30 Dec: learned:D-CO-7): shares of their own limit
    // with what was added today, never a count or the hub's budget (learned:D-UI-1); their apps seen lately name a busy one.
    const whole = limit ? limit + (got?.extra ?? 0) : 0, hours = {now: got?.hn ?? 0, last: got?.hp ?? 0, before: got?.hq ?? 0, at: time};
    const seen = (devices.results as {person: string; app: string; name: string; seen: number}[]).filter(one => one.person === mine && time - one.seen < BUSY_SEEN).map(one => [one.app, one.name].filter(Boolean).join(' · '));
    const lead = whole && !pausedOf({paused: row.paused, left: 0}, group) ? leadOf({count: got?.count ?? 0, limit: whole, hours, plays: sat as unknown as LeadPlay[], seen}, time) : null;
    if (whole) ownToday = {used: Math.min(100, Math.floor((got?.count ?? 0) / whole * 100)), ...(lead ? {lead: (({end, ...rest}) => ({...rest, ends: Math.min(100, Math.round(end / whole * 100))}))(lead)} : {})};
    const lines = linesOf({id: mine, count: got?.count ?? 0, limit: limit ? limit + (got?.extra ?? 0) : 0, ...(got?.extra ? {extra: got.extra} : {}), paused: pausedOf({paused: row.paused, left: 0}, group), left: false,
      needs: [...(history[mine]?.again ? ['trakt-again'] : []), ...quiet.map(one => `silent ${one.device}`)], ...(refused ? {refused} : {}), ...(players.length ? {players} : {})}, time);
    const circleName = (id: string) => allCircles.find(one => one.id === id)?.name ?? '';
    ownNeeds = [...(pinWaitRows.results as {circle: string; person: string; count: number; reset: number; tv: string}[]).filter(one => one.person === mine).map(one => ({kind: 'pin' as const, key: `pin ${one.circle}`, circle: one.circle, until: one.reset - PIN_FORGET + pinWait(one.count), wrong: one.count, tv: one.tv || circleName(one.circle)})).filter(one => one.until > time),
      ...lines.filter(line => OWN_KINDS.includes(line.kind)).map(line => ({kind: line.kind as 'trakt' | 'refused' | 'silent' | 'paused', key: line.key, text: line.body, open: line.open}))];
  }
  const circlesOf = shownCircles.map(row => {const managers = managersFor(row.id), tvs = tvsIn(row.id, mine == null || managers.includes(mine)), waits = waitsIn(row.id); return {...circleDto(row, allMembers.filter(member => member.circle === row.id), managers, mine), ...(tvs.length ? {tvs} : {}), ...(Object.keys(waits).length ? {pinWaits: waits} : {}), ...((mine == null || managers.includes(mine)) ? {invites: allInvites.filter(invite => invite.circle === row.id).map(invite => ({id: invite.id, person: invite.person, name: personShown(invite.name, invite.alias, mine), by: invite.byName ? personShown(invite.byName, invite.byAlias, mine) : '', created: invite.created}))} : {})};});
  const myInvites = mine ? allInvites.filter(invite => invite.person === mine && allCircles.some(row => row.id === invite.circle)).map(invite => {const circle = allCircles.find(row => row.id === invite.circle)!; return {id: invite.id, circle: {id: circle.id, name: circle.name}, by: invite.byName ? chosenName(invite.byName, invite.byAlias) : '', created: invite.created};}) : [];
  // For the manager, while there are any: the setups left on servers the hub moved away from, by server: how many are still to be
  // removed, and how many could not be (native.ts, leftShown). Background work's count to remove is the same one (a setup kept on a
  // listed Home server is neither).
  const healths = healthsOf((jobs.results[0] as {health?: string}).health), nextHome = nextOf(healths, 'home', (data.homesAlso ?? []).map(one => one.url).filter(url => url !== (data.metaUrl || env.AIOM_ORIGIN)));
  const leaving = !mine && Number((jobs.results[0] as {leftDue?: number}).leftDue) ? await leftShown(env, hub.id) : [];
  // Where setups are still kept a week after their server stopped being the next in line (keptUntil).
  const kept_ = keptOf((jobs.results[0] as {failover?: string | null}).failover), held: Held = {standing: kept_.standing, cleared: kept_.cleared, hosts: heldBy((jobs.results[0] as {readyHosts?: string}).readyHosts)};
  return {
    role: mine ? 'person' : 'owner', personId: mine ?? null,
    hub: {
      name: '', serverName: data.serverName ?? '', ...(mine ? {} : {avatarSources: avatarSourcesOf(data), sleeve: sleeveShown(data.sleeve)}),
      // On a person's own page, the name of the hub's sleeve while it sets app settings (learned:D-TV-8): their "Use the sleeve’s" row.
      ...(mine && sleeveNameOf(data.sleeve) ? {sleeveName: sleeveNameOf(data.sleeve)} : {}),
      // The names the manager gave servers, by host (setHostName), for the manager, once there are any.
      ...(mine || !data.hostNames || !Object.keys(data.hostNames).length ? {} : {hostNames: data.hostNames}), code: hub.code, hostUrl: mine ? '' : data.hostUrl, metaUrl: mine ? '' : data.metaUrl ?? '', missing: data.missing ?? [],
      // The other Streams servers listed, for the manager: each with the sources it does not offer and whether the hub's setup there is in
      // step with the one in use (native.ts, ready); one not, that keeps refusing it, says so (`refused`).
      ...(mine || !data.streamsAlso?.length ? {} : {streamsAlso: (data.streamsAlso ?? []).map(one => {const tier = tierOf(healths, 'streams', (data.streamsAlso ?? []).map(other => other.url), one.url, held), ready = tier.role === 'next' && !behindOf((jobs.results[0] as {streamsBehind?: string}).streamsBehind).includes(one.url); return {url: one.url, missing: one.missing ?? [], ready, ...tier, ...(tier.role === 'next' && !ready && behindOf((jobs.results[0] as {refused?: string}).refused).includes(refusedKind('streams', one.url)) ? {refused: true} : {})};})}),
      // The other Home servers listed, for the manager: for each, how many of the people with a setup in use have theirs kept there in step
      // (native.ts, homesReady), of how many; one not ready that keeps refusing them says so (`refused`).
      ...(mine || !data.homesAlso?.length ? {} : {homesAlso: homesShown(data, jobs.results[0] as {homesBehind?: string; homesPeople?: number; refused?: string}, healths, held)}), traktLink: env.AIOM_ORIGIN || data.metaUrl ? `${data.metaUrl || env.AIOM_ORIGIN}/api/auth/trakt/authorize` : '', services: data.services, addons: mine ? addonsShown(data.addons) : data.addons, defaults: data.defaults, rows: data.rows, ...(data.home ? {home: data.home} : {}), v: hub.version, tmdb: keys.results.some(row => (row as {kind: string}).kind === 'key:tmdb'), mdblist: keys.results.some(row => (row as {kind: string}).kind === 'key:mdblist'), subsource: keys.results.some(row => (row as {kind: string}).kind === 'key:subsource'),
      ...(account === null ? {} : {mdblistAccount: account}), scrobble: !!env.TRAKT_CLIENT_ID, traktClient: env.TRAKT_CLIENT_ID ?? '',
      // The web player the Connect page links to (WEB_PLAYER, util.ts), '' for none.
      webPlayer: webPlayer(env),
      // The two servers a hub uses unless it names its own (the site's settings), for the manager only, as the hub's own choice
      // is: the Servers card and the first-time setup show them. '' where the site has none.
      ...(mine ? {} : {usual: {aiostreams: env.UP_ORIGIN ?? '', aiometadata: env.AIOM_ORIGIN ?? ''}}),
      // The database's reads today against the Free plan's (reads.ts): for the manager only, and only on the Free plan.
      ...(mine ? {} : (reads => reads ? {reads} : {})(readsOf(env, readRows.results))),
      ...(mine ? {} : (app => app ? {traktApp: app} : {})(appOf(appRows.results))),
      // The stream sources added by link having trouble (addons.ts, learned:D-AD-2): for the manager only, and only while one is. Each by its
      // id and name, what it is, since when and its own words; never its link.
      ...(mine ? {} : (trouble => trouble.length ? {addonTrouble: trouble} : {})(addonTroubleOf(addonRows.results, data.addons))),
      // The address called when Home changes is read from the vault for the manager's own session only: never for a person's,
      // the manager's view of a person's page included.
      ...(mine ? {manager: !!who.manager} : {jobs: jobsOf({...jobs.results[0] as Record<string, unknown>, leftDue: leaving.reduce((sum, one) => sum + one.count, 0), ...(told ? {traktUntil: told} : {}), ...(keptNow ? {keptAt: keptNow.made ? Math.floor(keptNow.made / 1000) : null, keptDue: keptNow.due} : {}), ...homesOf(env, hub.data, groups.results as unknown as GroupRow[], staying, picked.results as {person: string; day: string; sig: string}[])}, {forYouHour: pickHour(env), dailyHour: DAILY_HOUR, recsHour: dayHour(env), every: runEvery(env) / 1000}, typeof (jobs.results[0] as {noticeHost?: unknown}).noticeHost === 'string' ? await getSecret<string>(env, hub.id, HUB_OWNER, NOTICE) ?? '' : '')}),
      // For the manager, when there is any: what the hub did or needs by itself, and where its notifications go (failoverShown).
      ...(mine ? {} : await failoverShown(env, hub.id, data, jobs.results[0] as {failover?: string | null; movedOn?: number; homesPeople?: number; names?: string | null}, keys.results.some(row => (row as {kind: string}).kind === NOTIFY), healths, leaving)),
      // The page the manager set for people to open (notice.ts, NOTICE_PAGE): a link meant for them, so everyone signed in to
      // this hub gets it.
      setupPage: keys.results.some(row => (row as {kind: string}).kind === NOTICE_PAGE) ? await getSecret<string>(env, hub.id, HUB_OWNER, NOTICE_PAGE) ?? '' : '',
      // Watching together, on a person's own page (together.ts, shownTo): the hub's other people by name to pick from, whom they last asked,
      // the session they are in and each they were asked into. Never the manager's own view: a manager is never in one.
      ...(mine ? {together: await shownTo(env, hub.id, mine, ordered.map(group => group.id))} : {}),
      // Notifications on this one's devices (push.ts), once there are any: how many, and whether this device is one.
      // (A member's device: the kinds turned off on it, once any are. When the last one was sent to any of them, and to how many the last
      // one sent did not go through, once either is so.)
      ...(pushed => pushed?.n ? {push: {devices: pushed.n, ...(pushed.here ? {here: true} : {}), ...(pushed.off && pushed.off !== '[]' ? {off: JSON.parse(pushed.off) as string[]} : {}), ...(pushed.last ? {last: pushed.last} : {}), ...(pushed.failing ? {failing: pushed.failing} : {})}} : {})(pushRows.results[0] as {n: number; here: number; off: string | null; last: number | null; failing: number} | undefined),
      // Requests per hour of watching here lately, so the Daily limit setting can say what a share buys.
      perHour: ratedAs(env, hub.id, rate),
      // The hub's daily budget a share is of (requests.ts, budgetOf), 0 for none: one number, the same for everyone on the hub.
      dailyBudget: budget,
      // For the manager: the budget they set under General (0 for none), the site's allowance (DAILY_REQUESTS, 0 for none), and
      // today's requests here so far, by app and by person (requests.ts, todayOf).
      // With them, what was added to the hub's budget for today (`extra`), and whether the hub reached it (`reached`: requests.ts, the cap;
      // Needs a look's hub line), by the same count the gate goes by; and today's pace against that budget (`pace`: requests.ts, paceOf;
      // null without a budget or before enough of the day is done). `at`: when the counts were read (unix seconds), which each person's
      // last hours are as of (their lead: src/data.ts, leadOf).
      ...(mine ? {} : (total => ({budget: data.budget ?? 0, allowance: allowance(env), today: {...todayOf(counts.results as CountRow[], hub.id, new Set(persons.map(row => row.id))), at: now(), ...(total.extra ? {extra: total.extra} : {}), pace: budget > 0 ? paceOf(shapedAs(env, hub.id, shaped), total.count, budget + total.extra) : null}, ...(budget > 0 && total.count >= budget + total.extra ? {reached: true} : {})}))(hubToday(counts.results as CountRow[], hub.id))),
      // For the manager, when there was any: the spans of trouble at the hub's AIOStreams and AIOMetadata servers that ended in the
      // last two days (servers.ts), each with when it started and last saw trouble (unix seconds), and its calls and failures.
      // Each with its server's name, as the uptime tracker gives it (else its host), for Needs a look's line on it (src/data.ts, hubNeedsOf).
      ...(leaving.length ? {leaving: leaving.map(({held: _, late, ...one}) => ({...one, ...(late ? {late, name: namer((jobs.results[0] as {names?: string | null}).names, data.hostNames)(`https://${one.host}`)} : {})}))} : {}),
      // For the manager, once any title was asked to play: what AIOStreams gave the last two weeks (servers.ts, countStreams).
      ...(!mine && Number((streamed.results[0] as {asked?: number} | undefined)?.asked) ? {streams: streamed.results[0] as NonNullable<Hub['streams']>} : {}),
      // And what people got when they opened a title (servers.ts, OPENS; learned:D-AD-5): found at once, on another try, or not; played.
      ...(!mine && Number((openedRows.results[0] as {opens?: number} | undefined)?.opens) ? {opens: openedRows.results[0] as NonNullable<Hub['opens']>} : {}),
      ...(!mine && trouble.results.length ? {trouble: (trouble.results as Trouble[]).map(span => span.server !== 'aiometadata' ? span : {...span, ...(during(keptNow?.stood, span) ? {stood: true} : {}), ...(during(keptNow?.opened, span) ? {opened: true} : {})})} : {}),
      // The UTC hour the day's For you picking starts, so a Home can say when the next picks come.
      forYouHour: pickHour(env),
      // About how often each person's Trakt is looked at (sync.ts): the minutes only, never how many sync.
      syncEvery: turnEvery(Number((jobs.results[0] as {syncAll?: number}).syncAll) || 0, runEvery(env) / 60_000),
      // Who shared lists with the hub (shared.ts), when anyone has: to a person, each sharer's name and their lists' names and
      // pictures, and for their own which list each is; to the manager, whose each is too. Never a sharer's login.
      ...(shares.results.length ? {shared: sharesShown(sharesFrom(shares.results), mine ?? null)} : {}),
      // Profile circles: the manager sees all to clean up; a person sees only their own circles and invitations.
      ...(circlesOf.length ? {circles: circlesOf} : {}), ...(ownNeeds.length ? {ownNeeds} : {}), ...(ownToday ? {ownToday} : {}),
      ...(myInvites.length ? {circleInvites: myInvites} : {}),
      // (`findable`: whether they let anyone in the hub find them (together.ts, setFindable), for the manager's view only, to see: theirs alone to change.)
      groups: shown.map(groupDto), people: persons.map(row => ({...(mine ? {} : {made: row.created, findable: !!row.findable}), ...personDto(row, devices.results as unknown as DeviceRow[], linked.has(row.id), history[row.id] ?? null, listsName[row.id] ?? '', moves[row.id] ?? null, keyed.has(row.id), playedHere.has(row.id), matchingOf(row.id), heartsOf(row.id), fetchedHere.has(row.id))})).map(person => {const picked = forYou.get(person.id), shelved = shelfAt.get(person.id);
        return {...person, ...(spent.has(person.id) ? {over: true} : {}), passkeys: passkeyCount.get(person.id) ?? 0, level: levelOf.get(person.id) ?? null, ...(owedOf.has(person.id) ? {historyOwed: owedOf.get(person.id)} : {}), ...(quietOf.has(person.id) ? {silent: quietOf.get(person.id)} : {}), ...(failingIn.has(person.id) ? {signin: failingIn.get(person.id)} : {}), ...(pickings.has(person.id) ? {picking: pickings.get(person.id)} : {}), ...(picked ? {forYou: picked.names, forYouKinds: picked.kinds, pickedAt: picked.at, forYouDetail: picked.detail} : {}), ...(shelved !== undefined ? {shelfAt: shelved, shelfTiles: shelfTiles.get(person.id) ?? []} : {}), ...(emptyOf.get(person.id)?.length ? {empty: emptyOf.get(person.id)} : {}), ...(mine === person.id ? {seeNow: seeNowOf.get(person.id) ?? null} : {}), ...(pinned.has(person.id) ? {pin: true} : {}), ...(wheres.has(person.id) ? {where: wheres.get(person.id)} : {}), ...(founds.has(person.id) ? {countryFound: founds.get(person.id)} : {})};}),
      me: {...(who.account ? {name: who.account.name, theme: who.account.theme, accent: who.account.accent} : {name: (owner.results[0] as {name: string} | undefined)?.name ?? '', ...lookOf(people.results[0])}), passkeys: (passkeys.results as {id: string; name: string; created: number}[]).map(row => ({id: row.id, name: row.name, added: new Date(row.created * 1000).toISOString().slice(0, 10)}))},
    },
  };
}

/* ---------- writes ---------- */
type Body = Record<string, unknown>;
function packManifest(value: unknown) {
  const typed = typeof value === 'string' ? value.trim() : '';
  if (!typed) return undefined;
  if (typed.length > 500) bad(400, 'The avatar pack manifest is too long');
  let url: URL; try {url = new URL(typed);} catch {return bad(400, 'The avatar pack manifest is not a web address');}
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) bad(400, 'The avatar pack manifest must be a public https address');
  return url.href;
}
/* A hub's avatar sources, in order (learned:D-PX-2); a hub that has none kept (a new one) has the default gallery. */
export const avatarSourcesOf = (data: {avatarSources?: string[]}): string[] => Array.isArray(data.avatarSources) ? data.avatarSources : [AVATAR_GALLERY_URL];
/* The avatar sources a page save leaves: the list it sent, each address checked and each kept once; otherwise the list as it was. */
function sourcesSaved(body: Body, was: HubData): string[] {
  if (body.avatarSources !== undefined) {
    const sent: unknown[] = Array.isArray(body.avatarSources) ? body.avatarSources : bad(400, 'Avatar sources are a list of addresses');
    if (sent.length > AVATAR_SOURCES_MAX) bad(400, `A hub can have up to ${AVATAR_SOURCES_MAX} avatar sources`);
    return [...new Set(sent.map(one => packManifest(one) ?? bad(400, 'An avatar source has no address')))];
  }
  return avatarSourcesOf(was);
}
/* An answer's body, to `most` bytes: null when it says or turns out to be longer, and the rest of it is not read. */
async function capped(answer: Response, most: number): Promise<Uint8Array | null> {
  if (Number(answer.headers.get('content-length')) > most) {await answer.body?.cancel().catch(() => null); return null;}
  const reader = answer.body?.getReader();
  if (!reader) return new Uint8Array();
  const parts: Uint8Array[] = []; let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > most) {await reader.cancel().catch(() => null); return null;}
    parts.push(part.value);
  }
  const whole = new Uint8Array(size); let at = 0;
  for (const part of parts) {whole.set(part, at); at += part.byteLength;}
  return whole;
}
const versioned = (changes: number) => {if (!changes) bad(409, 'This changed somewhere else. The page has been refreshed.');};
/* A group's or person's Home sent as changes that were worked out on the page from a copy not kept as its changes yet: against the Home above
   as that page had it, which may hold what the hub never saved, so a change there would be kept as this level's own and never reach it.
   Refused, and the page reads the hub again, now every Home is kept as its changes (homes.ts, settle). */
const unread = (body: Body, kept: {data: string} | null) => {if (body.home !== undefined && kept && !(JSON.parse(kept.data) as Kept).home) bad(409, 'This changed somewhere else. The page has been refreshed.');};
async function saveHub(env: Env, who: Who, body: Body) {
  // Every Home in the hub as its changes first (homes.ts), so a change made now reaches whoever follows it.
  const was = JSON.parse(await settle(env, who.hub.id)) as HubData, rows = cleanRows(body.rows ?? was.rows, was.rows) ?? bad(400, 'Home rows are needed');
  const defaults = placesOf(cleanSettings(body.defaults, true), was.defaults, () => [...PICK_ORDER]) as Settings, data: HubData = {
    // Which servers the hub uses is changed on its own, after they have been checked; never as part of a page save.
    hostUrl: was.hostUrl, metaUrl: was.metaUrl, missing: was.missing, streamsAlso: was.streamsAlso, homesAlso: was.homesAlso, hostNames: was.hostNames,
    // Accounts are added and removed with their key, one at a time, never as part of a page save.
    services: was.services,
    // What apps and Trakt call the hub. Empty means the usual name.
    serverName: typeof body.serverName === 'string' ? body.serverName.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 40) || undefined : was.serverName,
    // The avatar sources, manager-set, in order (sourcesSaved).
    avatarSources: sourcesSaved(body, was),
    // The sleeve is changed on its own, as its address is fetched then (setSleeve); never as part of a page save.
    sleeve: was.sleeve,
    // The hub's own daily budget (requests.ts, budgetOf): a number of requests a day; 0 or empty for none.
    budget: body.budget === undefined ? was.budget : body.budget === null || body.budget === '' || body.budget === 0 ? undefined
      : typeof body.budget === 'number' && Number.isInteger(body.budget) && body.budget > 0 && body.budget <= 100_000_000 ? body.budget : bad(400, 'Daily budget is a whole number of requests'),
    addons: linksKept(cleanAddons(body.addons), was.addons ?? []), defaults, rows, home: await homeOf(body, was, rows, undefined, sent => changesFrom(sent, START())) ?? [],
    // The order groups are shown in. Groups not named yet go after the rest, oldest first.
    order: Array.isArray(body.order) ? body.order.filter((id): id is string => typeof id === 'string').slice(0, 40).map(id => id.slice(0, 40)) : was.order,
  };
  const done = await env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(data), who.hub.id, Number(body.v)).run();
  versioned(done.meta.changes); forgetHub(who.hub.code); forgetSeats(who.hub.id); return {v: Number(body.v) + 1};
}
async function saveGroup(env: Env, who: Who, id: string, body: Body) {
  unread(body, await env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(who.hub.id, id).first<{data: string}>());
  const top = JSON.parse(await settle(env, who.hub.id)) as HubData;
  const kept = body.v === undefined ? null : await env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(who.hub.id, id).first<{data: string}>();
  const before = kept && JSON.parse(kept.data) as GroupData, rows = cleanRows(body.rows, before?.rows), settings = placesOf(cleanSettings(body.settings ?? {}, false), before?.settings, () => settingsOf(top.defaults).forYouOrder ?? []);
  // Its Home as its changes to the hub's (src/data.ts, groupHome); under the Kids limit the rows for children are in it.
  const kids = settingsOf(top.defaults, settings).limit === 'kids', home = await homeOf(body, before, rows, undefined, sent => changesFrom(sent, withKids(hubHome(top), kids), {kids}));
  const data: GroupData = {rows, ...(home ? {home} : {}), settings, ...(flag(body.paused) ? {paused: true} : {})}, name = cleanName(body.name);
  if (body.v === undefined) {
    if ((await env.DB.prepare('SELECT COUNT(*) AS n FROM groups WHERE hub = ?').bind(who.hub.id).first<{n: number}>())!.n >= 40) bad(400, 'That is the most groups a hub can have');
    await env.DB.prepare('INSERT INTO groups (hub, id, name, data, created) VALUES (?, ?, ?, ?, ?)').bind(who.hub.id, cleanId(id), name, JSON.stringify(data), now()).run().catch(() => bad(409, 'A group with that name already exists'));
    return {v: 1};
  }
  const done = await env.DB.prepare('UPDATE groups SET name = ?, data = ?, version = version + 1 WHERE hub = ? AND id = ? AND version = ?').bind(name, JSON.stringify(data), who.hub.id, id, Number(body.v)).run();
  versioned(done.meta.changes); forgetSeats(who.hub.id); return {v: Number(body.v) + 1};
}
async function removeGroup(env: Env, who: Who, id: string) {
  const counts = await env.DB.prepare('SELECT (SELECT COUNT(*) FROM people WHERE hub = ?1 AND grp = ?2) AS members, (SELECT COUNT(*) FROM groups WHERE hub = ?1) AS groups').bind(who.hub.id, id).first<{members: number; groups: number}>();
  if (counts!.members) bad(400, 'Move or remove its people first');
  if (counts!.groups < 2) bad(400, 'A hub needs at least one group');
  await env.DB.prepare('DELETE FROM groups WHERE hub = ? AND id = ?').bind(who.hub.id, id).run(); return {};
}
const inviteLink = (origin: string, token: string) => `${origin}/#/join/${token}`;
/* A name someone in a circle with them already goes by is refused (owner, 26 Dec: learned:D-PE-17): two of one name in a circle could be
   told apart on neither its TV's picker nor a pick of people. Chosen names, case and accents aside; the circle is named. */
async function nameFree(env: Env, hub: string, person: string, name: string) {
  const rows = (await env.DB.prepare(`SELECT c.name AS circle, coalesce(nullif(json_extract(p.data, '$.alias'), ''), p.name) AS name FROM circle_members m JOIN circle_members o ON o.hub = m.hub AND o.circle = m.circle AND o.person != m.person
    JOIN people p ON p.hub = o.hub AND p.id = o.person AND p.left_at = 0 JOIN circles c ON c.hub = m.hub AND c.id = m.circle WHERE m.hub = ?1 AND m.person = ?2 ORDER BY c.name`).bind(hub, person).all<{circle: string; name: string}>()).results;
  const taken = rows.find(row => row.name.trim().localeCompare(name.trim(), 'en', {sensitivity: 'base'}) === 0);
  if (taken) bad(409, `Someone in ${taken.circle} is called ${taken.name} already. Pick another name, so the two can be told apart.`);
}
/* The same rule (learned:D-PE-17) for people coming into a circle (`circle`, named `circleName`; none yet for one being made): joining by
   its code, its link or an invitation, or put in it by whoever runs the hub. Refused when someone coming in goes by a name someone in it
   (or another coming in with them) goes by, with the same words. */
async function namesFreeIn(env: Env, hub: string, circle: string | null, circleName: string, coming: string[]) {
  if (!coming.length) return;
  const [members, incoming] = await env.DB.batch([
    env.DB.prepare(`SELECT p.id, coalesce(nullif(json_extract(p.data, '$.alias'), ''), p.name) AS name FROM circle_members m JOIN people p ON p.hub = m.hub AND p.id = m.person AND p.left_at = 0 WHERE m.hub = ?1 AND m.circle = ?2`).bind(hub, circle ?? ''),
    env.DB.prepare(`SELECT id, coalesce(nullif(json_extract(data, '$.alias'), ''), name) AS name FROM people WHERE hub = ?1 AND left_at = 0 AND id IN (SELECT value FROM json_each(?2))`).bind(hub, JSON.stringify(coming))]);
  const there = [...(members.results as {id: string; name: string}[])], same = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'en', {sensitivity: 'base'}) === 0;
  for (const one of incoming.results as {id: string; name: string}[]) {
    const taken = there.find(row => row.id !== one.id && same(row.name, one.name));
    if (taken) bad(409, `Someone in ${circleName} is called ${taken.name} already. Pick another name, so the two can be told apart.`);
    there.push(one);
  }
}
async function savePerson(env: Env, who: Who, id: string, body: Body) {
  unread(body, await env.DB.prepare('SELECT data FROM people WHERE hub = ? AND id = ?').bind(who.hub.id, id).first<{data: string}>());
  const hub = who.hub.id, top = JSON.parse(await settle(env, hub)) as HubData;
  const current = await env.DB.prepare('SELECT id, grp, name, login, data, joined, paused, version FROM people WHERE hub = ? AND id = ?').bind(hub, id).first<PersonRow>(), was = current ? JSON.parse(current.data) as PersonData : null;
  const grp = current && who.person ? current.grp : text(body.groupId, 40, 'Group'), group = await env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(hub, grp).first<{data: string}>();
  const theirs = group ? JSON.parse(group.data) as GroupData : null, groupKids = settingsOf(top.defaults, theirs?.settings).limit === 'kids', above = groupHome(theirs, hubHome(top), groupKids);
  const name = cleanName(body.name), rows = cleanRows(body.rows, was?.rows), settings = placesOf(cleanSettings(body.settings ?? {}, false), was?.settings, () => settingsOf(top.defaults, theirs?.settings).forYouOrder ?? []);
  // Their Home as their changes to their group's (src/data.ts, rowsOf); a Home sent whole is read as rowsOf read it before.
  const picks = body.picks === undefined ? was?.picks : cleanPicks(body.picks), kids = settingsOf(top.defaults, theirs?.settings, settings).limit === 'kids';
  const turned = async (sent: Kept) => changesFrom(sent, personBase(above, kids), {kids, own: true, has: {trakt: !!was?.trakt, lists: !!was?.lists, watched: false}, shares: sent.picks ? sharesFor(sharesFrom((await sharesQuery(env, hub).all()).results)) : []});
  const home = await homeOf(body, was, rows, picks, turned);
  // (A new name for someone with no chosen name of their own is what everyone in their circles calls them: learned:D-PE-17.)
  if (!who.person && current && name !== current.name && !was?.alias?.trim()) await nameFree(env, hub, id, name);
  if (who.person) {
    // An invited person changes only themselves, and only what the manager allowed.
    if (who.person !== id || !current) bad(403, 'Not allowed');
    // Their name is their sign-in name too (signIn, the apps'), and how the hub knows them on every page: the manager's to set, as the daily
    // limit is. One sent as it is changes nothing.
    if (name !== current!.name) bad(403, 'Your name is set by the manager');
    const before = was!, next: PersonData = {...before};
    // Any change of their Home is arranging. A row added that is on no Home above, and is no daily row (a pick place is the hub's, not a
    // row of their own: adding, moving or switching one is arranging), is adding. (What they sent whole is under today's row ids;
    // what was kept may be under ones from before, which is no change of theirs.)
    if (JSON.stringify(home ?? null) !== JSON.stringify(before.home ?? null) || JSON.stringify(rows) !== JSON.stringify(before.rows && currentRows(before.rows)) || JSON.stringify(picks ?? null) !== JSON.stringify(before.picks ?? null)) {
      if (!before.can.arrange) bad(403, 'Arranging Home is turned off for you');
      const known = new Set([...TRAKT_ROWS, ...(before.home ?? []).filter(change => change.added).map(change => change.id), ...(before.rows ?? []).map(row => row.id), ...personBase(above, kids).map(row => row.id)]);
      if (!before.can.add && (home ?? []).some(change => change.added && !known.has(change.id) && !isPlace(change.id))) bad(403, 'Adding rows is turned off for you');
      next.rows = rows; if (home) next.home = home;
      if (picks) next.picks = picks; else delete next.picks;
    }
    const held = before.settings;
    // Each change is judged by what it is about: the kinds of pick by arranging, the rest by playback; one that changes both, by both.
    const kinds = aboutHome(settings, true) !== aboutHome(held, true), playback = aboutHome(settings, false) !== aboutHome(held, false);
    if (kinds && !before.can.arrange) bad(403, 'Arranging Home is turned off for you');
    if (playback) {
      if (!before.can.playback) bad(403, 'Changing playback is turned off for you');
      // The content limit is theirs to change only when the manager said so as well.
      if ((settings as Overrides).limit !== (before.settings as Overrides).limit && !before.can.limit) bad(403, 'Your content limit is set for you');
      // The daily limit is the manager's alone, whatever else they may change.
      if ((settings as Overrides).dailyShare !== (before.settings as Overrides).dailyShare) bad(403, 'Your daily limit is set for you');
      // A label of one's own wording is the manager's to write. One they already hold is left as it is.
      if (typeof settings.formatter === 'object' && JSON.stringify(settings.formatter) !== JSON.stringify(before.settings.formatter)) bad(403, 'Pick Standard, Full or Compact. A custom label is set by the manager');
    }
    if (kinds || playback) next.settings = settings;
    // (Their name is as it was, so their login is too: one left in an older form, a clash aside, stays so: learned:D-PE-18.)
    const done = await env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ? AND version = ?').bind(JSON.stringify(next), hub, id, Number(body.v)).run().catch(() => bad(409, TAKEN));
    versioned(done.meta.changes); forgetSeats(hub, id); return {v: Number(body.v) + 1};
  }
  const can = body.can as Record<string, unknown> | undefined;
  // Adding a row changes Home, so it goes with arranging, as the content limit goes with playback.
  const data: PersonData = {rows, ...(home ? {home} : {}), ...(picks ? {picks} : {}), settings, can: {arrange: flag(can?.arrange), add: flag(can?.arrange) && flag(can?.add), playback: flag(can?.playback), limit: flag(can?.playback) && flag(can?.limit)},
    // Connections are made and undone on their own, after a check; a page save never changes them. A person's own chosen display name stays.
    trakt: was?.trakt ?? false, lists: was?.lists ?? false, ...(was?.alias ? {alias: was.alias} : {}), ...(was?.avatar ? {avatar: was.avatar} : {}),
    // Where they watch, when chosen, is changed on its own (setCountry), never by a page save.
    ...(was?.country ? {country: was.country} : {})};
  // A person's username is made from their given name (loginOf), when it is given: a rename makes a new one, and the one before stops
  // working at once; a save that keeps the name keeps the login it has. circle-... belongs to circle logins, so a person may not take it.
  const login = current && name === current.name && current.login ? current.login : loginOf(name);
  if (login !== current?.login && login.startsWith('circle-')) bad(400, 'Names starting with “circle-” are kept for circles');
  if (!await env.DB.prepare('SELECT 1 FROM groups WHERE hub = ? AND id = ?').bind(hub, grp).first()) bad(400, 'That group is gone');
  if (!current) {
    if (body.v !== undefined) bad(409, 'This person was removed somewhere else');
    // Someone just removed under the same name still has setups being taken down: a new person waits, so they never inherit them.
    if (await env.DB.prepare("SELECT 1 FROM secrets WHERE hub = ? AND owner = ? LIMIT 1").bind(hub, id).first()) bad(409, 'Someone with this name was just removed and is still being cleared away. Try again in a minute.');
    const invite = newToken('i');
    // The name is what they sign in with, so it has to be theirs alone in this hub.
    if (await env.DB.prepare('SELECT 1 FROM people WHERE hub = ? AND login = ?').bind(hub, login).first()) bad(409, TAKEN);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO people (hub, id, grp, name, login, data, jf, invite, created, theme) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'auto')").bind(hub, cleanId(id), grp, name, login, JSON.stringify(data), newId(), await sha(invite), now()),
      await putSecret(env, hub, id, 'signin', {password: newPassword()} satisfies SignIn), await putSecret(env, hub, id, 'invite', invite),
    ]);
    return {v: 1};
  }
  const done = await env.DB.prepare('UPDATE people SET name = ?, login = ?, grp = ?, data = ?, paused = ?, version = version + 1 WHERE hub = ? AND id = ? AND version = ?').bind(name, login, grp, JSON.stringify(data), flag(body.paused) ? 1 : 0, hub, id, Number(body.v)).run().catch(() => bad(409, TAKEN));
  // (What their apps are told of them, their subtitles among it, is read anew on their next request: front.ts, seatOf.)
  versioned(done.meta.changes); forgetSeats(hub, id); return {v: Number(body.v) + 1};
}
const forget = (env: Env, hub: string, id: string) => [forgetAnswers(env, hub, id),
  env.DB.prepare('DELETE FROM devices WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare('DELETE FROM sessions WHERE hub = ? AND person = ?').bind(hub, id),
  env.DB.prepare('DELETE FROM person_passkeys WHERE hub = ? AND person = ?').bind(hub, id),
];
async function removePerson(env: Env, who: Who, id: string) {
  forgetSeats(who.hub.id, id);
  const circles = await forgetCircles(env, who.hub.id, id);
  for (const person of circles.forget) forgetSeats(who.hub.id, person);
  // (The circle TVs on them are sent to their pickers by the circles' writes, read before this batch deletes every line of theirs.)
  await env.DB.batch([...forget(env, who.hub.id, id), ...circles.writes, ...['kept', 'kept_people', 'server_history'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ? AND person = ?`).bind(who.hub.id, id)), env.DB.prepare('DELETE FROM plays WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM starts WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM fetches WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM watchlist_taps WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM sittings WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM together_plays WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM together_people WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM clips WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM subtitles WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM rows_keys WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM foryou WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM pick_days WHERE hub = ? AND person = ?').bind(who.hub.id, id),
    ...['shown_lists', 'shown', 'opens', 'credits', 'row_days', 'home_days'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ? AND person = ?`).bind(who.hub.id, id)), env.DB.prepare('DELETE FROM years WHERE hub = ? AND person = ?').bind(who.hub.id, id), ...forgetTrakt(env, who.hub.id, id), env.DB.prepare("DELETE FROM ops WHERE hub = ? AND target = ? AND kind = 'carry'").bind(who.hub.id, id), env.DB.prepare('DELETE FROM sent WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM level WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM requests_people WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM notes_sent WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare('DELETE FROM versions WHERE hub = ? AND person = ?').bind(who.hub.id, id), env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind NOT IN ('catalogs', 'catalogs-pending', 'catalogs-new', 'aiom', 'aiom-pending', 'aiom-new') AND substr(kind, 1, 5) NOT IN ('left:', 'aiom@')").bind(who.hub.id, id), env.DB.prepare('DELETE FROM people WHERE hub = ? AND id = ?').bind(who.hub.id, id)]);
  // A circle handed to someone, told to them now it is theirs (members.ts, managerNote).
  for (const one of circles.told) await pushTo(env, who.hub.id, one.person, {...managerNote(one.circle, null), ttl: 86400, urgency: 'normal'}, undefined, 'circle-manager', {key: `circle-manager ${one.circle}`});
  return {};
}
/* A person's stored choices, read fresh, and written back as a new version. */
const personData = async (env: Env, hub: string, id: string) => JSON.parse((await env.DB.prepare('SELECT data FROM people WHERE hub = ? AND id = ?').bind(hub, id).first<{data: string}>())!.data) as PersonData;
const savePersonData = (env: Env, hub: string, id: string, next: PersonData) => env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ?').bind(JSON.stringify(next), hub, id);
const hasSecret = async (env: Env, hub: string, id: string, kind: string) => !!await env.DB.prepare('SELECT 1 FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(hub, id, kind).first();
/* Trakt connected to the hub, and Trakt has not asked for it to be connected again. */
const tracked = async (env: Env, hub: string, id: string) => !!env.TRAKT_CLIENT_ID && !((await getSecret<{again?: boolean}>(env, hub, id, LINK)) ?? {again: true}).again;
/* Trakt rows on or off. A Home kept whole, as before 13 Dec 2026, gets the rows added at the top; a Home kept as its changes has them
   in their places already, following the Home above (src/data.ts, placed). None of them needs Trakt any more (Up Next and New for
   you are worked out from what they watch here without it: ahead.ts), so with Trakt off they stay where they are. */
function withTraktRows(data: PersonData, on: boolean): PersonData {
  const shipped = traktRows(), rows = !data.home && data.rows && currentRows(data.rows);
  if (data.home) return {...data, trakt: on};
  return {...data, trakt: on, rows: rows ? on ? [...shipped.filter(item => !rows.some(row => row.id === item.id)), ...rows] : rows : null};
}
/* Checks a person's own password. People who joined before the two passwords were split are checked against the old shared one. */
const ownPassword = (given: string, stored: string, signin: SignIn) => stored ? checkPassword(given, stored) : same(given, signin.password);
/* Sign-in details for one person: the manager's view of them, or their own. */
async function person(env: Env, who: Who, id: string) {
  if (who.person && who.person !== id) bad(403, 'Not allowed');
  return await env.DB.prepare('SELECT id, grp, name, login, data, joined, paused, version FROM people WHERE hub = ? AND id = ?').bind(who.hub.id, id).first<PersonRow>() ?? bad(404, 'This person is gone');
}
/* Add 10% today for the hub (Needs a look): a tenth of its daily budget more, for today only, as often as it is asked; on the hub's own row
   for the day (requests.ts, HUB), so it goes at 00:00 UTC with the day's count, as a person's does. The manager's alone (the route is). */
async function hubExtra(env: Env, who: Who) {
  const budget = budgetOf(env, (JSON.parse(who.hub.data) as HubData).budget);
  if (!budget) bad(400, 'The hub has no daily budget.');
  const add = tenth(budget), day = today(), [added, counted] = await env.DB.batch([
    env.DB.prepare('INSERT INTO requests_people (day, hub, person, count, extra) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT (day, hub, person) DO UPDATE SET extra = requests_people.extra + excluded.extra RETURNING extra').bind(day, who.hub.id, HUB, add),
    env.DB.prepare('SELECT coalesce(sum(count), 0) AS used FROM requests WHERE day = ? AND hub = ?').bind(day, who.hub.id),
  ]), extra = (added.results[0] as {extra: number} | undefined)?.extra ?? add;
  hubAdded(who.hub.id, extra);
  // (`used`: the hub's count for today, as Today says it, for the page to say it in place as a person's is: "Added 2,000 for today: 21,000
  // of 22,000 used".)
  return {added: add, extra, budget, used: (counted.results[0] as {used: number} | undefined)?.used ?? 0};
}
/* "Where you watch" (owner, 30 Dec: learned:D-RC-3): the country a person's Trending rows, Top 10 and New to stream picks and the ratings
   under a content limit go by (limit.ts, countryOf), chosen ({country: 'GB'}, a code src/data.ts lists), or back to the one worked out
   for them each night ({country: null}: where.ts). Theirs to change, and the manager's for anyone; while a content limit applies to them
   (their own, their group's or the hub's), the manager's alone, as the ratings go by it. Kept with the rest of theirs (people.data), and
   a change of it is a change of their settings (graph.ts, `rows`): the setups are flagged, and their picks made again, as the sig has it
   (foryou.ts, placesOf). */
async function setCountry(env: Env, who: Who, row: PersonRow, body: Body) {
  const hub = who.hub.id, given = body.country === null || body.country === '' ? '' : typeof body.country === 'string' ? body.country.trim().toUpperCase() : bad(400, 'Pick a country');
  if (given && !COUNTRIES.some(item => item.code === given)) bad(400, 'Pick a country from the list');
  if (who.person && who.person !== row.id) bad(403, `Only ${row.name} or the manager can choose where they watch.`);
  const data = JSON.parse(row.data) as PersonData;
  if (who.person) {
    const top = JSON.parse(who.hub.data) as HubData, group = await env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(hub, row.grp).first<{data: string}>();
    if (settingsOf(top.defaults, group ? (JSON.parse(group.data) as GroupData).settings : undefined, data.settings).limit !== 'all') bad(403, 'The manager chooses where you watch while you have a content limit, as the ratings go by it.');
  }
  if ((data.country ?? '') === given) return {country: given || null};
  if (given) data.country = given; else delete data.country;
  await env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ?').bind(JSON.stringify(data), hub, row.id).run();
  await spread(env, 'rows', {hub});
  return {country: given || null};
}
async function personAction(request: Request, env: Env, who: Who, id: string, action: string, rest: string | undefined, body: Body, origin: string) {
  const hub = who.hub.id, row = await person(env, who, id);
  // What they would like to be called, only on their own view (and beside the name the hub gave them, for the manager).
  if (action === 'alias' && request.method === 'PUT') {
    if (who.person && who.person !== id) bad(403, `Only ${row.name} or the manager can choose what they are called.`);
    const alias = typeof body.name === 'string' ? body.name.replace(/[\u0000-\u001f<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 40) : bad(400, 'Type a name');
    const data = JSON.parse(row.data) as PersonData;
    await nameFree(env, hub, id, alias || row.name);
    if (alias) data.alias = alias; else delete data.alias;
    await env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ?').bind(JSON.stringify(data), hub, id).run();
    return {alias: alias || null};
  }
  // A chosen picture: theirs or the manager's to set or clear. An https image URL; apps get it through the image route.
  if (action === 'avatar' && request.method === 'PUT') {
    if (who.person && who.person !== id) bad(403, `Only ${row.name} or the manager can choose their picture.`);
    const avatar = typeof body.avatar === 'string' ? body.avatar.trim() : bad(400, 'Choose a picture');
    if (avatar && !isAvatarUrl(avatar)) bad(400, 'Paste an https:// image link.');
    const data = JSON.parse(row.data) as PersonData;
    if (avatar) data.avatar = avatar; else delete data.avatar;
    await env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ?').bind(JSON.stringify(data), hub, id).run();
    return {avatar: avatar || null};
  }
  // "Use the sleeve’s…" (sleeveback.ts; learned:D-TV-8): their own app settings that differ from the ones their hub's sleeve sets,
  // read as them when they ask (GET: one read), and cleared on their word (POST, `shown`: each key with the value the preview showed;
  // one read and one write). Theirs alone: their manager neither sees nor changes them, here or anywhere.
  if (action === 'sleeve' && !rest && (request.method === 'GET' || request.method === 'POST')) {
    const UNREACHED = 'Your apps’ settings can’t be reached right now. Try again in a minute.';
    if (who.person !== id) bad(403, `Only ${row.name} can see this, on their own page.`);
    const data = JSON.parse(who.hub.data) as HubData, sleeve = sleeveSettingsOf(data.sleeve), name = sleeveNameOf(data.sleeve);
    if (!name) bad(404, 'Your hub’s sleeve sets no app settings.');
    const prefs = await prefsAs(env, hub, id) ?? bad(502, UNREACHED);
    const doc = await prefs.read() ?? bad(502, UNREACHED);
    const differ = differing(doc, sleeve);
    if (request.method === 'GET') return {name, differ: differ.map(one => ({key: one.key, label: settingLabel(one.key), yours: valueOf(one.key, one.yours), sleeves: valueOf(one.key, one.sleeves), was: one.yours})), devices: Object.keys(sleeve).filter(keptOnDevice).map(settingLabel)};
    const shown = body.shown && typeof body.shown === 'object' && !Array.isArray(body.shown) ? body.shown as Record<string, unknown> : bad(400, 'Which settings?');
    // (Only what differs now, at the value the preview showed: a choice made in an app since stays.)
    const asked = Object.fromEntries(differ.filter(one => shown[one.key] === one.yours).map(one => [one.key, one.yours])), done = cleared(doc, asked);
    if (done.keys.length) {
      if (!await prefs.write(done.doc)) bad(502, UNREACHED);
      const at = now(), before = backOf(JSON.stringify((JSON.parse(row.data) as Record<string, unknown>)[BACK_KEY] ?? null), at);
      await keepBack(env, hub, id, Object.fromEntries(done.keys.map(key => [key, asked[key]])), before, at).run();
      forgetSeats(hub, id);
    }
    return {name, cleared: done.keys.length};
  }
  // A profile PIN: theirs or the manager's to set or remove, kept only as a hash. Asked when a profile circle's picker enters or switches to them.
  // Set, changed or taken off by whoever runs the hub, they are told on their devices with "Your PIN changed by whoever runs the hub" on
  // (members.ts, PIN_NOTES; owner, 25 Dec: learned:D-NT-4); never for their own change. Taken off only when there was one.
  if (action === 'pin') {
    if (who.person && who.person !== id) bad(403, `Only ${row.name} or the hub’s manager can change their profile PIN.`);
    const tell = (said: (typeof PIN_NOTES)[keyof typeof PIN_NOTES], key: string) => who.person ? null : pushTo(env, hub, id, {...said, ttl: 86400, urgency: 'high'}, undefined, 'pin', {key});
    if (request.method === 'PUT') {
      const pin = String(body.pin ?? '');
      if (!/^\d{4,32}$/.test(pin)) bad(400, 'Use at least 4 digits for the profile PIN.');
      // (A new PIN clears every wait their wrong ones began: learned:D-PE-9.)
      await env.DB.batch([env.DB.prepare('INSERT INTO person_pins (hub, person, pin, updated) VALUES (?, ?, ?, ?) ON CONFLICT (hub, person) DO UPDATE SET pin = excluded.pin, updated = excluded.updated').bind(hub, id, await hashPassword(pin), now()), pinTriesCleared(env, hub, id)]);
      await tell(PIN_NOTES.set, 'pin set');
      return {pin: true};
    }
    if (request.method === 'DELETE') {if ((await env.DB.batch([env.DB.prepare('DELETE FROM person_pins WHERE hub = ? AND person = ?').bind(hub, id), pinTriesCleared(env, hub, id)]))[0].meta.changes) await tell(PIN_NOTES.removed, 'pin removed'); return {pin: false};}
    bad(404, 'Not found');
  }
  // Clear it, beside a circle on Connect: the wait someone else's wrong PINs put their profile in there ends at once, and the count starts
  // again (owner, 25 Dec: learned:D-PE-9). Theirs, signed in to the site as themselves (proof enough it is them), or whoever runs the hub's.
  // The right PIN typed at the TV meanwhile stays refused: this is the way back in.
  if (action === 'pin-tries' && rest && request.method === 'DELETE') {
    if (who.person && who.person !== id) bad(403, `Only ${row.name} or the hub’s manager can clear their PIN’s wait.`);
    await pinTriesCleared(env, hub, id, rest).run(); return {};
  }
  // Add 10% today (Needs a look, Today): a tenth of their daily limit more, for today only, as often as it is asked; it goes with the day's
  // row at 00:00 UTC (requests.ts, `extra`). The manager's alone, for someone a limit applies to.
  if (action === 'extra' && request.method === 'POST') {
    if (who.person) bad(403, 'Only the manager can add to a daily limit.');
    const data = JSON.parse(who.hub.data) as HubData, group = await env.DB.prepare('SELECT data FROM groups WHERE hub = ? AND id = ?').bind(hub, row.grp).first<{data: string}>();
    const limit = limitOf(shareOf((JSON.parse(row.data) as PersonData).settings?.dailyShare, group ? (JSON.parse(group.data) as GroupData).settings?.dailyShare : undefined, data.defaults.dailyShare), budgetOf(env, data.budget));
    if (!limit) bad(400, `No daily limit applies to ${row.name}.`);
    const add = tenth(limit), day = today(), got = await env.DB.prepare('INSERT INTO requests_people (day, hub, person, count, extra) VALUES (?1, ?2, ?3, 0, ?4) ON CONFLICT (day, hub, person) DO UPDATE SET extra = requests_people.extra + excluded.extra RETURNING extra, count').bind(day, hub, id, add).first<{extra: number; count: number}>();
    addedToday(hub, id, got?.extra ?? add);
    // (`used`: what they used today so far, as counted, for the page to say it in place: "Added 800 for today: 8,460 of 8,800 used".)
    return {added: add, extra: got?.extra ?? add, limit, used: got?.count ?? 0};
  }
  // Where they watch (owner, 30 Dec: learned:D-RC-3): a country chosen, or none to go back to the one worked out for them.
  if (action === 'country' && request.method === 'PUT') return await setCountry(env, who, row, body);
  // How their own page looks: theirs alone, never their manager's.
  if (action === 'look' && request.method === 'PUT') {
    if (who.person !== id) bad(403, `Only ${row.name} can change how their page looks.`);
    await env.DB.prepare('UPDATE people SET theme = ?, accent = ? WHERE hub = ? AND id = ?').bind(oneOf(body.theme, ['dark', 'light', 'auto'] as const, 'Theme'), oneOf(body.accent, ACCENTS, 'Accent'), hub, id).run(); return {};
  }
  // Their own passkeys, for their page on the site: added, listed (in what their page loads) and removed by them alone, from a
  // session of their own (every one of those took their password or passkey, one held beside their manager's too). Never from
  // the manager's own view.
  if (action === 'passkeys') {
    if (who.person !== id) bad(403, `Only ${row.name} can change their passkeys.`);
    if (request.method === 'POST' && rest === 'options') {
      const held = await env.DB.prepare('SELECT id FROM person_passkeys WHERE hub = ? AND person = ?').bind(hub, id).all<{id: string}>();
      // What the device files the passkey under is a stamp of the site's own: it says nothing of the hub or the person.
      return {...await challenge(env), user: await stamp(env, `passkey-user:${hub}:${id}`), name: row.name, exclude: held.results.map(item => item.id)};
    }
    if (request.method === 'POST' && !rest) {
      const made = await newPasskey(env, origin, body, {hub, owner: id});
      // Ten at most, counted in the insert itself: two added at once can't both see nine.
      const done = await env.DB.prepare(`INSERT INTO person_passkeys (id, hub, person, name, key, alg, created) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE NOT EXISTS (SELECT 1 FROM passkeys WHERE id = ?1) AND (SELECT count(*) FROM person_passkeys WHERE hub = ?2 AND person = ?3) < ${MOST_KEYS} ON CONFLICT DO NOTHING`).bind(made.id, hub, id, made.name, made.key, made.alg, now()).run();
      if (!done.meta.changes) await refused(env.DB.prepare('SELECT count(*) AS n FROM person_passkeys WHERE hub = ? AND person = ?').bind(hub, id));
      return {};
    }
    if (request.method === 'DELETE' && rest) {await env.DB.prepare(`DELETE FROM person_passkeys WHERE hub = ?1 AND person = ?2 AND id = ?3`).bind(hub, id, rest).run(); return {};}
  }
  // Their sign-ins to the site (signinsOf): theirs alone to see and end, one at a time or all but the one asking, never their manager's
  // (docs/vision.md, 7: their sign-ins reach nobody else). Whether notifications are on at each, while the hub has anything to tell them.
  if (action === 'signins') {
    if (who.person !== id) bad(403, `Only ${row.name} can see where they are signed in.`);
    if (request.method === 'GET' && !rest) return {signins: await signinsOf(env, who, {hub, person: id}, MEMBER_KINDS.length > 0)};
    if (request.method === 'DELETE') {await signOut(env, who, {hub, person: id}, rest); return {};}
  }
  // On how many devices they have notifications on: a count, for their manager's view of them (and theirs). Nothing of which devices.
  if (action === 'notifications' && request.method === 'GET') return {devices: (await env.DB.prepare('SELECT count(DISTINCT p.ref) AS n FROM pushes p JOIN sessions s ON s.id = p.session AND s.expires > ? WHERE p.hub = ? AND p.person = ?').bind(now(), hub, id).first<{n: number}>())?.n ?? 0};
  const signin = await getSecret<SignIn>(env, hub, id, 'signin') ?? bad(500, 'Sign-in details are missing');
  // One rule for who sets a sync switch of this person's (there are three). They do, from their own page. Their manager
  // does only while they have not joined (`joined`: they chose a password of their own through their invite link, so they have
  // a page of their own to do it from), and then only MDBList sync and "Sync my watchlist too": Trakt sync is theirs alone
  // ('matching', below). Asked by every route that moves one of the two, whatever the page shows.
  // The same rule for their accounts (`what` 'accounts'): once they have joined, only they connect, disconnect or reconnect their
  // Trakt (either way of connecting it), and only they save or remove their MDBList key. Their manager still sees whether each is
  // connected, and can remove them from the hub, which removes the hub's copies and sends nothing to any account.
  const theirs = (what: 'sync' | 'accounts' = 'sync') => {if (who.person !== id && row.joined) bad(403, `${row.name} manages their own ${what}.`);};
  // Bring your history (brought.ts; learned:D-HI-1): from their own page, or with their manager while they have not joined, as their
  // accounts. Once they have, the manager is told nothing of it: not whether it ran, nor what came over.
  if (action === 'import' && !rest) {
    if (who.person ? who.person !== id : row.joined) bad(403, `${row.name} brings their own history, from their page.`);
    if (request.method === 'GET') return await broughtState(env, who.hub, id);
    if (request.method === 'POST') {const got = await bring(env, who.hub, id, request, new URL(request.url)); if (got.status !== 200) bad(got.status, String(got.body.message)); return got.body;}
  }
  if (action === 'signin' && request.method === 'GET') {
    const invite = await getSecret<string>(env, hub, id, 'invite');
    // Their login as it is kept, the one thing that signs an app in: what Connect shows and copies (learned:D-PE-18).
    return {username: row.login ?? '', password: signin.password, link: invite ? inviteLink(origin, invite) : ''};
  }
  if (action === 'mdblist') {
    // A person's own MDBList key: it is what records their plays and knows what they have watched. Checked with MDBList, kept in the vault.
    const stored = await env.DB.prepare('SELECT data FROM people WHERE hub = ? AND id = ?').bind(hub, id).first<{data: string}>(), data = JSON.parse(stored!.data) as PersonData;
    const save = (lists: boolean) => env.DB.prepare('UPDATE people SET data = ?, version = version + 1 WHERE hub = ? AND id = ?').bind(JSON.stringify({...data, lists}), hub, id);
    if (request.method === 'POST') {
      // Saving a key is theirs once they have joined, and so is every way of removing one (below).
      theirs('accounts');
      // Anything but `keep` turns MDBList sync on for someone it is off for (at once, or by starting the copy): a sync switch.
      if (!data.lists && body.keep !== true) theirs();
      // `reuse`: the key they saved before (kept while progress is Here) is taken up again, so nothing needs pasting.
      const before = body.reuse === true ? await getSecret<{key: string}>(env, hub, id, 'mdblist') : null;
      const key = before?.key ?? (text(body.key ?? '', 200, 'Key').trim() || bad(400, body.reuse === true ? 'There’s no MDBList key saved. Paste one.' : 'Paste the key'));
      const {username} = await mdblistKey(env, key);
      // MDBList's Sync switch (the page never says so, but it is where progress is kept), turned on by the person or their manager: the key is kept, and progress moves over only once
      // their plays have (the page copies them, places.ts, then switches). A key pasted without either, or a new key for someone
      // already on MDBList, takes effect at once.
      // `keep`: connecting MDBList on the MDBList card only saves the key; Sync is its own switch.
      const moving = body.moving === true && !data.lists, keep = body.keep === true && !data.lists;
      // The watchlist as Favorites (hearts.ts) stays as they set it: with Trakt on the hub, Trakt leads their hearts with or
      // without this key, and MDBList follows only through their own server while MDBList sync is on (native.ts).
      // MDBList sync on at once: their places are brought level from the next runs (level.ts).
      // (Their empty-row notes go: a row may fill from it now. learned:D-RW-4.)
      await env.DB.batch([await putSecret(env, hub, id, 'mdblist', {key, username, ...(moving ? {moving: 'mdblist'} : {})}), forgetMarks(env, hub, id), forgetEmpty(env, hub, id), save(!moving && !keep), ...(!moving && !keep ? [startLevel(env, hub, id, 'mdblist')] : []), env.DB.prepare('UPDATE drift SET here = NULL, here_at = NULL WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND (kind = 'lists' OR kind LIKE 'mdb_%')").bind(hub, id), ...marks(env, 'mylists', {hub, person: id})]);
      return {username};
    }
    // Removing the key itself: nothing of MDBList is kept or read for them any more.
    // A Watchlist switch left from before (a row in `favs`) goes with the key when no Trakt is connected to the hub.
    // MDBList sync going off with it while Trakt sync stays on: their own server is brought level with Trakt (level.ts), since
    // their apps no longer read MDBList. Nothing more is read from MDBList: the key goes now.
    const off = async () => data.lists && await syncOn(env, hub, id) ? [startLevel(env, hub, id, 'mdblist-off')] : [];
    if (request.method === 'DELETE' && rest === 'key') {
      theirs('accounts');
      await env.DB.batch([...await off(), ...voided(env, hub, id), forgetMarks(env, hub, id), ...(await hasSecret(env, hub, id, LINK) ? [] : [turnHearts(env, hub, id, false)]), env.DB.prepare("DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = 'mdblist'").bind(hub, id), env.DB.prepare('DELETE FROM drift WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND (kind = 'lists' OR kind LIKE 'mdb_%')").bind(hub, id), ...marks(env, 'mylists', {hub, person: id}), save(false)]);
      return {};
    }
    // Progress kept Here: the key stays saved for their lists, and the next sync turns MDBList's tracking and reporting off.
    if (request.method === 'DELETE' && !rest) {theirs(); await moving(env, hub, id, null); await env.DB.batch([...await off(), forgetMarks(env, hub, id), env.DB.prepare('DELETE FROM drift WHERE hub = ? AND person = ?').bind(hub, id), save(false)]); return {};}
  }
  if (action === 'scrobble' && env.TRAKT_CLIENT_ID) {
    // Trakt, connected by the person or by the manager with them, on Trakt's own sign-in page. The page does the sign-in with
    // Trakt itself (Trakt turns away the shared addresses Workers call from for a while at times) and hands the login over to be
    // kept and renewed here. Connecting gives their Trakt rows on Home (rows.ts), added to a Home of their own, and writes
    // nothing to Trakt: what they watch moves only once they turn sync on ('matching', below).
    if (request.method === 'POST' && rest === 'link') {
      // Theirs alone once they have joined: a manager can neither connect nor reconnect it, so no sign-in a manager starts is kept.
      theirs('accounts');
      const access = text(body.access, 4000, 'Login').trim(), refresh = text(body.refresh, 4000, 'Login').trim(), redirect = text(body.redirect ?? '', 300, 'Address');
      if (!access || !refresh || (redirect && !/^https?:\/\/[^/]+\/api\/trakt\/callback$/.test(redirect))) bad(400, 'Trakt did not finish connecting. Try again.');
      // Whether it is synced is theirs to say, on their own page, and asked anew for each connection (the sync row goes, so it is
      // off): a person who signed in themselves is asked there at once; one connected by their manager sees "Turn on" there.
      await keepLink(env, hub, id, {access, refresh, expires: Math.floor(Number(body.created) || now()) + Math.floor(Number(body.lasts) || 7 * 86400), username: text(body.username ?? '', 80, 'Name').trim(), ...(text(body.slug ?? '', 80, 'Name').trim() ? {slug: text(body.slug ?? '', 80, 'Name').trim()} : {}), ...(redirect ? {redirect} : {}), ...(who.person === id ? {ask: true} : {})});
      // Favorites from the watchlist too (hearts.ts): off for a new connection, which may be another Trakt account, and its ledger with it.
      // (Their empty-row notes go too: a row may fill from it now. learned:D-RW-4.)
      await env.DB.batch([env.DB.prepare('DELETE FROM sync WHERE hub = ? AND person = ?').bind(hub, id), ...forgetHearts(env, hub, id), ...voided(env, hub, id), forgetEmpty(env, hub, id)]);
      forgetSeats(hub, id);
      // What was watched here before is worked out again against Trakt too, the next time their card looks.
      await env.DB.batch([env.DB.prepare('UPDATE drift SET here = NULL, here_at = NULL WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = 'lists'").bind(hub, id)]);
      const data = await personData(env, hub, id); if (!data.trakt) await savePersonData(env, hub, id, withTraktRows(data, true)).run();
      return {state: 'connected'};
    }
    if (request.method === 'DELETE') {
      theirs('accounts');
      await disconnect(env, hub, id); forgetSeats(hub, id);
      // Their Trakt rows go with it (nothing else fills them).
      await savePersonData(env, hub, id, withTraktRows(await personData(env, hub, id), false)).run();
      return {};
    }
  }
  if (action === 'matching') {
    // Trakt sync, both directions, writes to their own accounts: only they turn it on or off, from their own page. A
    // manager is refused whatever they send, and nothing of it (what was watched before, what was synced) is shown to them.
    if (who.person !== id) bad(403, 'Only they can do this, from their own page');
    const link = env.TRAKT_CLIENT_ID ? await getSecret<Link>(env, hub, id, LINK) : null;
    if (!link) bad(409, 'Connect Trakt first.');
    // What the hub synced for them lately, for What was synced on the Trakt card.
    if (request.method === 'GET' && rest === 'synced') return {synced: await synced(env, hub, id)};
    // What is waiting for Trakt, as their page lists it when they open it (trakt.ts, waitingList). Theirs alone, like the above.
    if (request.method === 'GET' && rest === 'waiting') return {waiting: await waitingList(env, hub, id)};
    // What their home has that Trakt lacks and that goes only once they say yes, for the line that offers it (level.ts, offered):
    // how many, and each one (the newest hundred). Worked out by bringing their places level, so nothing until that has run, and
    // nothing at all with sync off (nothing of theirs is compared with Trakt then).
    if (request.method === 'GET' && !rest) return await syncOn(env, hub, id) ? offered(env, hub, id) : {earlier: 0, plays: []};
    // "Not now" to adding what they watched before sync was turned on: kept against this turning on, so the same plays are not
    // offered again (a later turning on offers its own). Nothing is sent and nothing else changes.
    // "Leave these off", with every play the offer lists unticked: all it holds left out for good, as one unticked is with Add them
    // (drift.ts, skip), so none is sent or offered again; nothing is sent.
    if (request.method === 'POST' && rest === 'leave') {
      const keys = await offeredKeys(env, hub, id);
      await skip(env, hub, id, keys.map(key => `w:${key}`)); await forgetEarlier(env, hub, id).run();
      return {left: keys.length};
    }
    if (request.method === 'POST' && rest === 'later') {await env.DB.batch([env.DB.prepare('UPDATE sync SET passed = ? WHERE hub = ? AND person = ?').bind(sendingSince(link!), hub, id), forgetEarlier(env, hub, id)]); return {};}
    if (request.method === 'POST' && rest === 'pass') {
      const got = await pass(env, hub, id, (JSON.parse(row.data) as PersonData).lists);
      // Looked at again next time: what was just sent is on the other side now. (The offer leaves out what went: level.ts, offered.)
      await env.DB.batch([forgetShown(env, hub, id)]);
      return 'error' in got ? refuse(env, hub, id, got) : got;
    }
    if (request.method === 'POST' && !rest) {
      // Turned on afresh, the next look goes back two weeks (no stamps kept). `earlier` only goes with it on.
      const on = flag(body.on), earlier = on && flag(body.earlier), had = await env.DB.prepare('SELECT matching, earlier FROM sync WHERE hub = ? AND person = ?').bind(hub, id).first<{matching: number; earlier: number}>(), was = !!had?.matching;
      // Their page stops asking; going from off to on, the moment is noted first, so nothing watched before it goes unless ticked.
      await answered(env, hub, id, on && !was);
      // Turned on, or what they watched before now agreed to: their places are brought level, from the next runs (level.ts). What
      // was sent before is never sent twice.
      // The offer goes with sync off, and is worked out again when it starts again.
      const again = on && (!was || (earlier && !had?.earlier));
      // Add them with some unticked: those are left out for good, as the compare view's `leave` does (drift.ts, skip), so they are
      // neither sent nor offered again (level.ts, offered and plan). Kept under the key the ledgers use (level.ts, watchedIn).
      const leave = earlier && Array.isArray(body.leave) ? body.leave.slice(0, 200).map(key => text(key, 200, 'Play')) : [];
      if (leave.length) await skip(env, hub, id, leave.map(key => `w:${key}`));
      await env.DB.batch([...(!on || again ? [forgetEarlier(env, hub, id)] : []), ...(again ? [startLevel(env, hub, id, 'trakt')] : []),
        env.DB.prepare(`INSERT INTO sync (hub, person, matching, earlier) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (hub, person) DO UPDATE SET matching = excluded.matching, earlier = excluded.earlier,
        stamps = CASE WHEN sync.matching = 0 THEN NULL ELSE sync.stamps END, marks = CASE WHEN sync.matching = 0 THEN NULL ELSE sync.marks END, checked = 0, failing = NULL, why = NULL`).bind(hub, id, on ? 1 : 0, earlier ? 1 : 0),
        // Off: what was still waiting to reach Trakt is dropped with it (trakt.ts, stopSending), in the same write.
        ...(on ? [] : stopSending(env, hub, id))]);
      // Their apps' sign-ins are read again, so the next report goes by the switch as it is now.
      forgetSeats(hub, id);
      return {};
    }
  }
  if (action === 'favorites' && request.method === 'POST') {
    // "Sync my watchlist too" (a row in `favs`, by hub and person): on, what is on their Trakt
    // watchlist shows on their own server (hearts.ts). That is all it does now: what an app saves or un-saves reaches Trakt with
    // Trakt sync on (front.ts, hearted) and MDBList with MDBList sync on (native.ts), whatever this says. Off only takes the switch
    // away: no save moves and nothing leaves an account. Their setup does not change with it.
    // The offer for hearts they already had that Trakt lacks (counted by the cron step, never here): theirs to take or leave,
    // once, and only with Trakt sync on, since it writes to Trakt.
    if (rest === 'add' || rest === 'later') {
      // Theirs alone, from their own page: it writes to their Trakt, and its count is shown to nobody else.
      if (who.person !== id) bad(403, 'Only they can do this, from their own page');
      if (!await heartsOn(env, hub, id)) bad(409, 'Turn on “Sync my watchlist too” first.');
      if (rest === 'add' && !await syncOn(env, hub, id)) bad(409, 'Turn on Trakt sync first.');
      const found = foundOf((await env.DB.prepare('SELECT found FROM favs WHERE hub = ? AND person = ?').bind(hub, id).first<{found: string | null}>())?.found);
      if (!found) return {added: 0};
      // The count may be hours old: a heart the ledger has heard of since (one she took off in an app, above all) is no longer
      // part of the offer, so it is neither sent to Trakt nor noted over.
      const known = new Set((await env.DB.prepare('SELECT key FROM hearts WHERE hub = ? AND person = ?').bind(hub, id).all<{key: string}>()).results.map(heart => heart.key));
      const list = found.list.filter(heart => !known.has(heart.key) && !(heart.ids.imdb && known.has(`${heart.type}:${heart.ids.imdb}`)) && !(heart.ids.tmdb && known.has(`${heart.type}:tmdb:${heart.ids.tmdb}`)));
      // "Not now": each is kept as passed on, so this set is never offered again; nothing is sent.
      if (rest === 'later' || !list.length) {await env.DB.batch([noteHearts(env, hub, id, list, 'pass'), clearFound(env, hub, id)]); return {added: 0};}
      // "Add them": one watchlist add for all of them (the offer holds a few dozen at most), through the outbox like any heart.
      // Only ever an add: nothing here can take a title off Trakt. Each is noted as theirs, to be confirmed once Trakt lists it.
      const body_ = {movies: list.filter(heart => heart.type === 'movie').map(heart => ({ids: heart.ids})), shows: list.filter(heart => heart.type === 'series').map(heart => ({ids: heart.ids}))};
      const got = await deliver(env, hub, id, 'hearts:found', {kind: 'heart', path: '/sync/watchlist', body: Object.fromEntries(Object.entries(body_).filter(([, list]) => list.length))});
      if (got === 'off') bad(409, 'Trakt needs you to sign in again.');
      await env.DB.batch([noteHearts(env, hub, id, list, 'own'), clearFound(env, hub, id), forgetWatchlist(env, hub, id)]);
      return {added: list.length, more: found.more};
    }
    // Set by them, or by their manager only while they have not joined (`theirs`, above).
    theirs();
    // On only for someone it can do something for: a setup of their own, and Trakt connected to the hub (signed in, not waiting
    // to be signed in to again).
    const on = flag(body.on), link = env.TRAKT_CLIENT_ID ? await getSecret<Link>(env, hub, id, LINK) : null;
    if (on && !(link && !link.again && await mayHeart(env, hub, id))) bad(409, link?.again ? 'Sign in to Trakt again first.' : 'Connect Trakt first.');
    await turnHearts(env, hub, id, on).run();
    return {};
  }
  // Only the tests ask this (no page does), so it is open only in the local test run (TEST_WHERE, util.ts).
  if (action === 'drift' && request.method === 'POST' && TESTING(env)) {
    // Plays they leave out, from their own page: kept out for good, of every later look and of sync. (Copying what the day's look
    // found is the cron's alone now, for someone with sync on: drift.ts.)
    if (who.person !== id) bad(403, 'Only they can do this, from their own page');
    const leave = Array.isArray(body.leave) ? body.leave.slice(0, 200).map(key => text(key, 200, 'Play')) : body.skip !== undefined ? [text(body.skip, 200, 'Play')] : [];
    await skip(env, hub, id, leave);
    return {};
  }
  if (action === 'year' && request.method === 'GET') {
    // Their year in review (year.ts; learned:D-YR-1): their own, or for the manager anyone's in this hub, as the rest of their page. Never
    // another member's. `shown`: whether their page shows it now (26 Dec to 31 Jan); the people it names, as named now.
    if (who.person && who.person !== id) bad(403, 'Only they can see their year, from their own page');
    const at = now(), got = await yearOf(env, hub, id, at);
    return {year: got?.facts ?? null, names: got?.names ?? {}, shown: yearShown(at) !== null};
  }
  if (action === 'because' && request.method === 'GET') {
    // Suggested rows their own watching points to: on their own page only, from their own plays and Trakt pages.
    if (who.person !== id) bad(403, 'Only they can see these, from their own page');
    return {because: await because(env, hub, id)};
  }
  if (action === 'lists' && request.method === 'GET') {
    // Their own lists, to add as Home rows: on their own page only, never shown to anyone else.
    if (who.person !== id) bad(403, 'Only they can see these, from their own page');
    const {lists, whole} = await ownLists(env, hub, id), tiles = lists.flatMap(item => shelfId(item) ? [{id: shelfId(item), title: item.title}] : []);
    // Their My lists row is worked out once a day (shelf.ts). A list added, removed or renamed since, seen here at no extra
    // cost, has it worked out again on the next run; only from a whole answer with an account connected, so Trakt or MDBList
    // not answering (or Trakt wanting connecting again) never looks like a change.
    if (whole && wantsShelf(JSON.parse(row.data) as PersonData) && (await tracked(env, hub, id) || !!(await getSecret<{key?: string}>(env, hub, id, 'mdblist'))?.key)) {
      const kept = await env.DB.prepare('SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, id, SHELF).first<{at: number; items: string}>();
      const listed = JSON.stringify(shelved(tiles).map(item => [item.id, item.title]));
      if (!kept || (kept.at && JSON.stringify(shelfFrom(kept.items).map(item => [item.id, item.title])) !== listed)) await env.DB.batch(marks(env, 'mylists', {hub, person: id, asked: true}));
    }
    // The lists they made as one row and the ones they liked as another, a tile each (shelf.ts): collections, which their
    // own AIOMetadata setup shows. Each says which of their accounts its lists are on.
    const shelf = (id: string, title: string, liked: boolean, what: string) => {
      const those = tiles.filter(item => likedList(item.id) === liked), from = ['Trakt', 'MDBList'].filter(name => those.some(item => item.id.startsWith(name.toLowerCase()))).join(' and ');
      return those.length ? [{id, title, kind: `Collection · ${those.length} ${those.length === 1 ? 'list' : 'lists'}`, source: `${from} · ${what}`}] : [];
    };
    return {...(whole ? {} : {partial: true, until: await traktPause(env)}), lists: [...shelf(SHELF_ROW, SHELF_TITLES[SHELF_ROW], false, 'your lists'), ...shelf(LIKED_ROW, SHELF_TITLES[LIKED_ROW], true, 'lists you liked'), ...lists]};
  }
  if (action === 'share' && request.method === 'POST') {
    // One of their own Trakt lists, or one they liked there, shared with everyone in the hub, or shared no more (shared.ts). Theirs
    // alone to do, from their own page: their manager can neither share nor unshare a list of theirs. Shared, it is checked
    // against their lists as their Trakt gives them (kept a quarter of an hour), and its name is taken from there. Either way the
    // hub's setups are due, so the others' "Shared by" rows gain or lose its tile.
    if (who.person !== id) bad(403, 'Only they can share their lists, from their own page');
    const list = text(body.list, 40, 'List');
    if (!SHAREABLE.test(list)) bad(400, 'Only your own Trakt lists and lists you liked there can be shared');
    if (!flag(body.on)) {
      if ((await unshare(env, hub, id, list).run()).meta.changes) await env.DB.batch(marks(env, 'unshared', {hub}));
      return {};
    }
    if (!await tracked(env, hub, id)) bad(409, 'Connect Trakt first.');
    // Shared only from lists just read: one made private since is never shared from what was kept.
    const own = await ownLists(env, hub, id);
    if (!own.whole) await refuse(env, hub, id, {...NO_ANSWER.trakt});
    const found = own.lists.find(item => item.id === list) ?? bad(404, 'That list isn’t on your Trakt any more.');
    const count = await env.DB.prepare('SELECT count(*) AS n FROM shared_lists WHERE hub = ? AND person = ? AND list != ?').bind(hub, id, list).first<{n: number}>();
    if ((count?.n ?? 0) >= MOST_SHARED) bad(400, `You can share up to ${MOST_SHARED} lists.`);
    await env.DB.batch([share(env, hub, id, list, found.title), ...marks(env, 'shared', {hub})]);
    return {};
  }
  if (action === 'seenow' && request.method === 'POST') {
    // Their see-now list (seenow.ts): one of their own Trakt lists, or one made for it, whose titles lead their Watchlist row; or
    // none. Theirs alone, from their own page, as their lists are: their manager neither sees nor sets it.
    if (who.person !== id) bad(403, 'Only they can choose this, from their own page');
    if (body.list === null || body.off === true) {await env.DB.batch(keepSeeNow(env, hub, id, null)); return {};}
    if (!await tracked(env, hub, id)) bad(409, 'Connect Trakt first.');
    const own = await ownLists(env, hub, id), mine = own.lists.filter(item => item.id.startsWith('trakt-mine.'));
    let chosen: {list: number; name: string; count: number};
    if (body.make === true) {
      // "Make one called See now": one of theirs called that already is taken instead, so two taps never make two.
      const had = mine.find(item => item.title.trim().toLowerCase() === SEE_NOW_NAME.toLowerCase());
      if (had) chosen = {list: Number(had.id.slice(11)), name: had.title, count: countOf(had.kind)};
      else {
        const made = await makeList(env, hub, id);
        // Trakt's 420: a free account may have only so many lists.
        if (made === 'limit') return bad(409, 'Your Trakt account is at its list limit. Pick one of your lists instead.');
        if (!('list' in made)) return await refuse(env, hub, id, {...NO_ANSWER.trakt});
        chosen = {list: made.list, name: made.name, count: 0};
        // Their lists are read afresh next time, so the new one is among them.
        await env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = 'lists'").bind(hub, id).run();
      }
    } else {
      const list = text(body.list, 40, 'List');
      if (!/^trakt-mine\.\d{1,12}$/.test(list)) bad(400, 'Only one of your own Trakt lists can be your see-now list');
      const found = mine.find(item => item.id === list) ?? bad(404, 'That list isn’t on your Trakt any more.');
      chosen = {list: Number(list.slice(11)), name: found.title, count: countOf(found.kind)};
    }
    await env.DB.batch(keepSeeNow(env, hub, id, chosen));
    return {seeNow: {list: `trakt-mine.${chosen.list}`, name: chosen.name}};
  }
  if (action === 'shelf' && request.method === 'POST') {
    // "Check my lists now", from the My lists row: worked out again on the next run. Once a minute at most, by hub and person.
    if (!wantsShelf(JSON.parse(row.data) as PersonData)) bad(409, 'Neither lists row is on this Home.');
    const kept = await env.DB.prepare('SELECT at FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, id, SHELF).first<{at: number}>();
    if (kept?.at && now() - kept.at < 60) bad(429, 'The lists were just checked. Try again in a minute.');
    await env.DB.batch(marks(env, 'mylists', {hub, person: id, asked: true}));
    return {};
  }
  if (action === 'foryou' && request.method === 'POST') {
    // From a For you row's Edit sheet (foryou.ts): one of the day's other options in its place, kept or let change again, or the
    // title it came from never picked from again. Or a title left out that way counts again.
    // All of it is arranging their Home, as their sheet shows it only to someone who may (src/home.tsx, canArrange): a person whose
    // arranging is turned off is refused here too, as their Home's own save is (savePerson). The manager may always (learned:D-PE-7).
    if (who.person && !(JSON.parse(row.data) as PersonData).can?.arrange) bad(403, 'Arranging Home is turned off for you');
    if (rest === 'never') {await pickFromAgain(env, hub, id, text(body.seed, 20, 'Title')); return {};}
    const place = isPlace(rest ?? '') ? rest! : bad(400, 'That row is not valid');
    const error = await placeAsked(env, hub, id, place, body.use !== undefined ? {use: text(body.use, 200, 'Option')} : body.keep !== undefined ? {keep: flag(body.keep)} : body.never === true ? {never: true} : bad(400, 'Nothing was asked'));
    if (error) bad(409, error);
    return {};
  }
  if (action === 'compare') {
    // Two places side by side (places.ts). Someone's own watching: only they see it or copy it. Switching where progress is kept
    // goes the same way whoever does it (the person, or their manager with them): what is missing is copied first, then the
    // switch, and only counts come back.
    const pair = oneOf(rest, PAIRS, 'Pair'), moves = request.method === 'POST' && body.switch === true && (pair === 'here-mdblist' || pair === 'mdblist-here');
    // The pages only ever ask for that switch. Looking at a pair, copying without switching and anything with Trakt in the pair
    // are asked by the tests alone, so they are open only in the local test run (TEST_WHERE, util.ts).
    if (!moves && !TESTING(env)) bad(404, 'Not found');
    if (who.person !== id && !moves) bad(403, 'Only they can do this, from their own page');
    // The switch itself (MDBList sync on or off) goes by the one rule for sync switches.
    if (moves) theirs();
    // Anything between here (or MDBList) and Trakt, looking included, only while their Trakt sync is on.
    if (pair.endsWith('-trakt') && !await syncOn(env, hub, id)) bad(409, 'Trakt sync is off. Turn it on first.');
    if (request.method === 'GET') {const got = await shown(env, hub, id, pair, await skippedOf(env, hub, id), new URL(request.url).searchParams.get('fresh') === '1'); return 'error' in got ? refuse(env, hub, id, got) : got;}
    if (request.method !== 'POST') bad(404, 'Not found');
    const leave = who.person === id && Array.isArray(body.leave) ? body.leave.slice(0, 500).map(key => text(key, 200, 'Play')) : [];
    await skip(env, hub, id, leave);
    // Moving where progress is kept: only from the state the person's page started it in.
    const kept = await getSecret<{moving?: string}>(env, hub, id, 'mdblist'), switching = body.switch === true;
    if (switching && !((pair === 'here-mdblist' && kept?.moving === 'mdblist') || (pair === 'mdblist-here' && kept?.moving === 'here'))) bad(409, 'That isn’t under way any more. The page has been refreshed.');
    if (pair === 'mdblist-here' && kept?.moving !== 'here') bad(409, 'That isn’t under way any more. The page has been refreshed.');
    const got = await copy(env, hub, id, pair, await skippedOf(env, hub, id));
    // Looked at again next time: what was just sent is on the other side now.
    await forgetShown(env, hub, id).run();
    if ('error' in got) return refuse(env, hub, id, got);
    if (!switching || got.more) return {...got, switched: false};
    // Then their saves, which move with it (places.ts, saves): copied across before the switch, or they would leave their apps.
    const across = await saves(env, hub, id, pair === 'here-mdblist' ? 'mdblist' : 'here');
    if ('error' in across) return refuse(env, hub, id, across);
    if (across.left) return {...got, added: got.added + across.added, left: across.left, more: true, switched: false};
    got.added += across.added;
    // Everything is across: the switch itself. Then the page syncs, which turns MDBList's reporting on (or leaves it off).
    const data = await personData(env, hub, id);
    // Either way their places are then brought level (level.ts): MDBList with Trakt, or, back on Here with Trakt sync on, their
    // own server with Trakt.
    if (pair === 'here-mdblist') {await moving(env, hub, id, null); await env.DB.batch([forgetMarks(env, hub, id), savePersonData(env, hub, id, {...data, lists: true}), startLevel(env, hub, id, 'mdblist')]);}
    // Back on Here: the key stays saved, used only to read their lists; switching to MDBList again needs no new paste.
    else {await moving(env, hub, id, null); await env.DB.batch([forgetMarks(env, hub, id), env.DB.prepare('DELETE FROM drift WHERE hub = ? AND person = ?').bind(hub, id), savePersonData(env, hub, id, {...data, lists: false}), ...(await syncOn(env, hub, id) ? [startLevel(env, hub, id, 'mdblist-off')] : [])]);}
    return {...got, switched: true};
  }
  if (action === 'moving' && request.method === 'POST') {
    // Starting the move back Here (their MDBList stops hearing of plays once the page syncs), or staying on MDBList after all: by
    // the person, or their manager while they have not joined, the same way.
    theirs();
    const to = body.to === 'here' ? 'here' : body.to === null ? null : bad(400, 'Not valid');
    if (to && !(await personData(env, hub, id)).lists) bad(409, 'MDBList sync is already off.');
    if (!await moving(env, hub, id, to)) bad(409, 'MDBList isn’t connected.');
    await forgetShown(env, hub, id).run();
    return {};
  }
  // Only the tests ask this (the cron does this work by itself: sync.ts), so it is open only in the local test run (TEST_WHERE, util.ts).
  if (action === 'carry' && TESTING(env)) {
    // Someone's own watching: only they can look at it or move it, from their own page.
    if (who.person !== id) bad(403, 'Only they can do this, from their own page');
    if (request.method === 'POST') {
      const got = await carry(env, hub, id, await skippedOf(env, hub, id));
      await env.DB.prepare('UPDATE drift SET here = NULL, here_at = NULL WHERE hub = ? AND person = ?').bind(hub, id).run();
      if ('error' in got) bad(409, got.error);
      return got;
    }
    // What was watched here and their Trakt or MDBList lacks, worked out when their page asks and kept for a few hours: MDBList
    // allows a person 1,000 calls a day, and one look costs about twenty.
    const kept = await env.DB.prepare('SELECT here, here_at FROM drift WHERE hub = ? AND person = ?').bind(hub, id).first<{here: string | null; here_at: number | null}>();
    if (kept?.here && now() - (kept.here_at ?? 0) < HERE) return JSON.parse(kept.here);
    const got = await plan(env, hub, id, await skippedOf(env, hub, id));
    if ('error' in got) bad(409, got.error);
    await env.DB.batch([env.DB.prepare("INSERT INTO drift (hub, person, day) VALUES (?, ?, '') ON CONFLICT (hub, person) DO NOTHING").bind(hub, id), env.DB.prepare('UPDATE drift SET here = ?, here_at = ? WHERE hub = ? AND person = ?').bind(JSON.stringify(got), now(), hub, id)]);
    return got;
  }
  // Leave this hub (their own page, You): at once, their apps are signed out (a new app password, as Sign out everywhere: a circle TV on them
  // goes back to its picker, signedOut) and nothing plays
  // (front.ts, the gate Pause playing uses, and no sign-in), their Trakt and MDBList syncs stop with their links kept, and the background
  // work passes them by (src/graph.ts, `left`: util.ts, stayed). Nothing of theirs is deleted: whoever runs the hub brings them back (back,
  // below) or removes them. Theirs alone to do, from a page of their own: never the manager's, nor one held beside the manager's.
  if (action === 'leave' && request.method === 'POST') {
    if (who.person !== id || who.manager) bad(403, `Only ${row.name} can leave the hub, from their own page.`);
    await env.DB.batch([env.DB.prepare('UPDATE people SET left_at = ? WHERE hub = ? AND id = ? AND left_at = 0').bind(now(), hub, id),
      await putSecret(env, hub, id, 'signin', {password: newPassword()} satisfies SignIn), ...await signedOut(env, hub, id),
      env.DB.prepare('DELETE FROM quick WHERE hub = ? AND person = ?').bind(hub, id), ...marks(env, 'left', {hub, person: id})]);
    forgetSeats(hub, id); return {};
  }
  // Bring back (Needs a look, their page): playing, syncing and the background work go on for them again, their setups made again with
  // them (src/graph.ts, `back`). Their apps sign in again: the app password was replaced as they left. The manager's alone.
  if (action === 'back' && request.method === 'POST') {
    if (who.person) bad(403, 'Only the manager can bring someone back.');
    if (!(await env.DB.prepare('UPDATE people SET left_at = 0 WHERE hub = ? AND id = ? AND left_at > 0').bind(hub, id).run()).meta.changes) bad(409, `${row.name} is in the hub already.`);
    await spread(env, 'back', {hub, person: id}); forgetSeats(hub, id); return {};
  }
  if (action === 'rotate' && request.method === 'POST') {
    // A fresh player-app password. Every app is signed out, and a circle TV on them goes back to its picker (signedOut); the person's own
    // page is untouched.
    const password = newPassword();
    await env.DB.batch([await putSecret(env, hub, id, 'signin', {password} satisfies SignIn), ...await signedOut(env, hub, id)]);
    return {password};
  }
  if (action === 'password' && request.method === 'POST' && who.person) {
    // Their own password for this site. Only they can change it, and only knowing the current one.
    const key = guesses(request, `own:${hub}:${id}`), stored = (await env.DB.prepare('SELECT pass FROM people WHERE hub = ? AND id = ?').bind(hub, id).first<{pass: string}>())!.pass;
    if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
    if (!await ownPassword(String(body.old ?? ''), stored, signin)) {await failed(env, key); bad(403, 'That is not your current password');}
    await env.DB.batch([env.DB.prepare('UPDATE people SET pass = ? WHERE hub = ? AND id = ?').bind(await hashPassword(cleanPassword(body.password)), hub, id), env.DB.prepare('DELETE FROM sessions WHERE hub = ? AND person = ? AND id != ?').bind(hub, id, who.session)]);
    return {};
  }
  if (action === 'reset' && request.method === 'POST' && !who.person) {
    // They forgot it, or lost the device they sign in on. Nobody can read it back, so a new invite link lets them choose a new one,
    // and every passkey of theirs goes with every page they were signed in on. Their apps stay signed in. The link is new because
    // whoever holds a link nobody has chosen a password on chooses it: the old one, wherever it went, must not be that link.
    await env.DB.batch([env.DB.prepare("UPDATE people SET pass = '', joined = 0 WHERE hub = ? AND id = ?").bind(hub, id), env.DB.prepare('DELETE FROM sessions WHERE hub = ? AND person = ?').bind(hub, id), env.DB.prepare('DELETE FROM person_passkeys WHERE hub = ? AND person = ?').bind(hub, id), ...await newInvite(env, hub, id)]);
    return {};
  }
  // New link, on their Invite card: the link went somewhere it shouldn't. The old one stops opening anything; their password, their
  // passkeys and every page they are signed in on stay as they are.
  if (action === 'invite' && request.method === 'POST' && !who.person) {await env.DB.batch(await newInvite(env, hub, id)); return {};}
  // Approving the code a TV shows, asked by the manager for them or by the person themselves. An optional circle starts the TV in
  // that circle (its picker lists the circle) and asks that person's profile PIN on the site if they have one.
  if (action === 'quick' && request.method === 'POST') {await approveTv(request, env, hub, id, body); return {};}
  if (action === 'signout' && request.method === 'POST') {await env.DB.batch(await signedOut(env, hub, id)); return {};}
  // A device's name as the app sent it, or whatever is easier to recognise.
  if (action === 'devices' && rest && request.method === 'PUT') {const name = text(body.name, 60, 'Name').trim() || bad(400, 'Give it a name'); await env.DB.prepare('UPDATE devices SET name = ? WHERE hub = ? AND person = ? AND ref = ?').bind(name, hub, id, rest).run(); forgetSeats(hub, id); return {};} // what it plays is noted under its new name at once
  if (action === 'devices' && rest && request.method === 'DELETE') {await env.DB.batch(await signedOut(env, hub, id, rest)); return {};}
  return bad(404, 'Not found');
}

/* Approving the code a device shows, from the site: the device becomes this person (front.ts, approveCode, which an app's own Quick
   Connect uses too). With a circle, the profile must be an active member; the person token then carries that circle so switching inside
   the app stays in it. No profile PIN is asked here: the site session already authenticated whoever is approving the device. */
async function approveTv(request: Request, env: Env, hub: string, id: string, given: Body) {
  const said = await approveCode(request, env, hub, id, String(given.code ?? ''), typeof given.circle === 'string' ? given.circle.trim() : '');
  if (said !== 'ok') bad(APPROVE_SAID[said].status, APPROVE_SAID[said].message);
}
/* "Someone else" on a TV's Quick Connect page (TvGate in pages.tsx), signed in or not: the TV becomes the person whose name and
   password for this site are given, in the hub the TV asked. No session is made, so an invite link stays the only way into a
   person's page. An unknown name costs the same work as a known one. */
async function tvAs(request: Request, env: Env, body: Body) {
  const name = text(body.name ?? '', 60, 'Name').trim() || bad(400, 'Type their name');
  const hub = await env.DB.prepare('SELECT id FROM hubs WHERE code = ?').bind(text(body.hub ?? '', 40, 'Hub')).first<{id: string}>() ?? bad(404, 'This hub is gone.');
  // Their name made into a login as a login is made (loginOf): typed as a name or as the login on Connect, it is the same.
  const login = loginOf(name), key = guesses(request, `quick-as:${hub.id}:${login}`);
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  const row = await env.DB.prepare('SELECT id, name, pass, joined FROM people WHERE hub = ? AND login = ?').bind(hub.id, login).first<{id: string; name: string; pass: string; joined: number}>();
  const signin = row?.joined ? await getSecret<SignIn>(env, hub.id, row.id, 'signin') : null, password = String(body.password ?? '');
  if (!(row && signin ? await ownPassword(password, row.pass, signin) : await checkPassword(password, NOBODY) && false)) {await failed(env, key); bad(403, 'That name or password isn’t right.');}
  await approveTv(request, env, hub.id, row!.id, body);
  return {name: row!.name};
}

/* A person's own lists: on their Trakt (theirs, and ones they liked) through the hub's Trakt connection, and on their MDBList
   (theirs, and ones they liked there) with their own key. Kept for a quarter of an hour, by hub and person, so opening Add row again asks neither. */
// OWN_MOST: how many are offered (as many as are read of each account, put together, for all but a collector).
const LISTS_KEPT = 900, OWN_MOST = 500;
/* How many titles a list holds, from what ownLists says of it ("List · 2 titles"). */
const countOf = (kind: string) => Number(/(\d+) titles?$/.exec(kind)?.[1] ?? 0);
interface OwnList {id: string; title: string; kind: string; source: string}
async function ownLists(env: Env, hub: string, id: string): Promise<{lists: OwnList[]; whole: boolean}> {
  const kept = await env.DB.prepare("SELECT at, items FROM rows_cache WHERE hub = ? AND person = ? AND kind = 'lists'").bind(hub, id).first<{at: number; items: string}>();
  if (kept && now() - kept.at < LISTS_KEPT) return {lists: JSON.parse(kept.items) as OwnList[], whole: true};
  const out: OwnList[] = [], count = (n: unknown) => `List · ${Number(n) || 0} ${Number(n) === 1 ? 'title' : 'titles'}`;
  let whole = true;
  if (await tracked(env, hub, id)) {
    const trakt = await traktLists(env, hub, id);
    whole &&= !!trakt;
    for (const list of trakt?.mine ?? []) out.push({id: `trakt-mine.${list.id}`, title: list.name, kind: count(list.items), source: 'Trakt · your list'});
    for (const list of trakt?.liked ?? []) out.push({id: `trakt-liked.${list.id}`, title: list.name, kind: count(list.items), source: 'Trakt · liked'});
    // (The lists they shared follow their Trakt by the cron, never as this is read: shelf.ts, followed.)
  }
  const lists = await getSecret<{key: string}>(env, hub, id, 'mdblist');
  if (lists?.key) {
    // The lists they liked are asked for apart (shelf.ts does the same): without them the rest still counts as whole.
    const theirs = await mdblistLists(mdblist(env, lists.key));
    whole &&= !!theirs;
    for (const list of theirs?.mine ?? []) out.push({id: `mdblist.${list.id}.${list.type}`, title: list.name, kind: count(list.items), source: 'MDBList · your list'});
    for (const list of theirs?.liked ?? []) out.push({id: `mdblist.${list.id}.${list.type}`, title: list.name, kind: count(list.items), source: 'MDBList · liked'});
  }
  // Trakt or MDBList not answering (or asking the hub to wait) is never read as no lists: what was last kept stands in, however old.
  // (It goes when Trakt is disconnected or the key is removed.)
  if (!whole && kept) return {lists: JSON.parse(kept.items) as OwnList[], whole};
  // Only a complete answer is kept; one where Trakt or MDBList did not answer is asked again next time.
  if (whole) await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, 'lists', ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items").bind(hub, id, now(), JSON.stringify(out.slice(0, OWN_MOST))).run();
  return {lists: out.slice(0, OWN_MOST), whole};
}
const forgetEarlier = (env: Env, hub: string, id: string) => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, id, EARLIER);

/* ---------- signing in ---------- */
const NOBODY = 'pbkdf2.50000.AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const hubCount = async (env: Env) => (await env.DB.prepare('SELECT COUNT(*) AS n FROM hubs').first<{n: number}>())!.n;
async function signUp(request: Request, env: Env, body: Body) {
  if (await hubCount(env) >= Number(env.MAX_HUBS ?? 1)) bad(403, 'This site is full. You can run your own copy instead.');
  const key = guesses(request, 'claim');
  if (env.CLAIM_CODE) {
    if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
    if (!await same(String(body.code ?? ''), env.CLAIM_CODE)) {await failed(env, key); bad(403, 'That setup code is not right');}
  }
  // No username to invent: the hub gets a short code, and the code plus the password is the sign-in. The same code is in the player address.
  // The site hands out the hub code before the hub exists, so the page can show it and a password manager can save it with the password.
  // Only a code the site itself issued is accepted back; nobody gets to choose theirs.
  if (body.hub !== undefined && !await same(String(body.proof ?? ''), await stamp(env, `hub:${String(body.hub)}`))) bad(400, 'That did not work. Refresh the page and try again.');
  const password = cleanPassword(body.password), id = newId(), hub = newId(), code = body.hub === undefined ? newCode() : String(body.hub);
  const data: HubData = {hostUrl: '', budget: STARTING_BUDGET, services: [], addons: defaultAddons(), defaults: defaultSettings(), rows: defaultRows()};
  const pass = await hashPassword(password);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO accounts (id, username, name, pass, created, theme, accent) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, code, '', pass, now(), 'auto', 'violet'),
    env.DB.prepare('INSERT INTO hubs (id, code, owner, data, created) VALUES (?, ?, ?, ?, ?)').bind(hub, code, id, JSON.stringify(data), now()),
  ]).catch(() => bad(409, 'That did not work. Try again.'));
  return reply({code}, 200, await startSession(env, request, {account: id}));
}
async function signIn(request: Request, env: Env, body: Body) {
  const username = String(body.username ?? '').trim().toLowerCase(), key = guesses(request, `site:${username}`);
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  const account = await env.DB.prepare('SELECT id, pass, recovery FROM accounts WHERE username = ?').bind(username).first<{id: string; pass: string; recovery: string}>();
  // A recovery code signs in once and sets the new password in the same step. It is for a lost way in, which may be a lost device:
  // every page signed in ends, and every passkey goes, as the password does (a person's Reset does the same for them).
  if (account && body.recovery !== undefined) {
    const codes = JSON.parse(account.recovery) as string[], used = await sha(String(body.recovery).trim().toLowerCase());
    if (!codes.includes(used)) {await failed(env, key); bad(403, 'That hub code or recovery code is not right');}
    await env.DB.batch([env.DB.prepare('UPDATE accounts SET pass = ?, recovery = ? WHERE id = ?').bind(await hashPassword(cleanPassword(body.password)), JSON.stringify(codes.filter(code => code !== used)), account.id), env.DB.prepare('DELETE FROM sessions WHERE account = ?').bind(account.id), env.DB.prepare('DELETE FROM passkeys WHERE account = ?').bind(account.id)]);
    return reply({}, 200, await startSession(env, request, {account: account.id}));
  }
  // An unknown username costs the same work as a known one, so the answer does not give away which names exist.
  if (!await checkPassword(String(body.password ?? ''), account?.pass ?? NOBODY) || !account) {await failed(env, key); bad(403, 'That hub code or password is not right');}
  return reply({}, 200, await startSession(env, request, {account: account!.id}));
}
/* Whether this hub's manager is signed in in the browser that asked: in the manager's own view, or in a tab acting as one of the
   hub's people beside it. Someone who then signs in on a person's link is held beside the manager (AS), who stays signed in. */
const managerHere = (who: Who | null, hub: string) => !!who && who.hub.id === hub && (!!who.account || !!who.manager?.beside);
// (A tab acting as someone whose sign-in has ended since is nobody; the browser's own sign-in is then what counts: hereOf.)
/* A person signed in, by their password or their passkey. Beside the manager when the manager is signed in in this browser (the
   tab that asked then acts as the person: `as`); otherwise as the browser's one sign-in. */
const hereOf = async (request: Request, env: Env, who: Who | null) => who ?? (asOf(request) ? await whoIs(request, env, true) : null);
async function signedIn(request: Request, env: Env, who: Who | null, hub: string, person: string) {
  // (`who`: the person now signed in, so the page knows whose sign-in this was, whatever else it was loading meanwhile.)
  if (!managerHere(who, hub)) return reply({ok: true, who: person}, 200, await startSession(env, request, {hub, person}));
  // (A sign-in as them this browser held before is ended: the new one takes its place.)
  const before = cookieOf(request, AS + person);
  if (before) await env.DB.prepare('DELETE FROM sessions WHERE id = ? AND hub = ? AND person = ?').bind(await sha(before), hub, person).run();
  return reply({ok: true, who: person, as: person}, 200, cookie(await newSession(env, request, {hub, person}), MONTH, AS + person));
}
/* An invite link. Opening it shows who it is for; choosing a password joins; after that the link asks for the password (or their
   passkey), whoever is signed in in that browser, their manager included: nobody opens a person's page without one. It goes
   straight in only where that person's password or passkey was given already: a tab signed in as them, the browser's own sign-in
   being theirs, or (owner, 10 Dec; learned:D-PE-3) a sign-in as them this browser holds beside the manager's (heldFor): the page
   then makes that tab theirs (`as`). A manager's sign-in alone never opens it (the hole closed on 28 Nov). On a link nobody has
   used yet, whoever holds it chooses the password, the manager too (that is how a manager adds themselves, or sets a page up for
   a child or a shared TV).
   `beside`: the hub's manager is signed in here, and stays so (signedIn, above). */
async function join(request: Request, env: Env, body: Body, who: Who | null) {
  const token = String(body.token ?? ''), key = guesses(request, `join:${(await sha(token)).slice(0, 24)}`);
  const row = await env.DB.prepare('SELECT p.hub, p.id, p.name, p.joined, p.pass, a.name AS owner FROM people p JOIN hubs h ON h.id = p.hub JOIN accounts a ON a.id = h.owner WHERE p.invite = ?').bind(await sha(token)).first<{hub: string; id: string; name: string; joined: number; pass: string; owner: string}>();
  if (!row) return reply({gone: true});
  const about = {name: row.name, username: row.name, owner: row.owner, joined: !!row.joined};
  if (who?.person === row.id && who.hub.id === row.hub) return reply({ok: true});
  const here = await hereOf(request, env, who);
  // (The browser's own sign-in is theirs, the tab asking as someone whose sign-in here has ended.)
  if (here?.person === row.id && here.hub.id === row.hub) return reply({ok: true});
  if (body.password === undefined) return reply(await heldFor(request, env, row.hub, row.id) ? {ok: true, as: row.id} : {ask: about, ...(managerHere(here, row.hub) ? {beside: true} : {})});
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  const signin = await getSecret<SignIn>(env, row.hub, row.id, 'signin') ?? bad(500, 'Sign-in details are missing');
  if (row.joined) {
    if (!await ownPassword(String(body.password), row.pass, signin)) {await failed(env, key); bad(403, 'That password is not right');}
    if (!row.pass) await env.DB.prepare('UPDATE people SET pass = ? WHERE hub = ? AND id = ?').bind(await hashPassword(String(body.password)), row.hub, row.id).run();
  } else await env.DB.prepare('UPDATE people SET joined = 1, pass = ? WHERE hub = ? AND id = ?').bind(await hashPassword(cleanPassword(body.password)), row.hub, row.id).run();
  return await signedIn(request, env, here, row.hub, row.id);
}
/* Whether this browser holds a sign-in as this person beside a manager's (AS) that still counts: its session is on, theirs in this
   hub, and made since links asked for the password (ASKED_SINCE: made by their password or passkey, never by a manager alone).
   Read wherever the manager is now, signed in or not. */
async function heldFor(request: Request, env: Env, hub: string, person: string) {
  const held = cookieOf(request, AS + person);
  return !!held && !!await env.DB.prepare('SELECT 1 FROM sessions WHERE id = ? AND hub = ? AND person = ? AND account IS NULL AND expires > ? AND started >= ?').bind(await sha(held), hub, person, now(), ASKED_SINCE).first();
}
/* A passkey as the browser hands it over, checked: made for the site's own challenge, on this site, of a kind the site can read. */
const TAKEN_KEY = 'That passkey is already in use here.', MOST_KEYS = 10;
/* Why an insert of a passkey added nothing: ten are held already, or the id is someone's (or theirs) already. */
async function refused(count: D1PreparedStatement): Promise<never> {
  return bad(400, ((await count.first<{n: number}>())?.n ?? 0) >= MOST_KEYS ? 'Ten passkeys is the most. Remove one first.' : TAKEN_KEY);
}
/* A new invite link for someone: the old one stops opening anything at once (people.invite holds only its hash), and the new one is
   kept in the vault for their Invite card. */
async function newInvite(env: Env, hub: string, id: string) {
  const invite = newToken('i');
  return [env.DB.prepare('UPDATE people SET invite = ? WHERE hub = ? AND id = ?').bind(await sha(invite), hub, id), await putSecret(env, hub, id, 'invite', invite)];
}
async function newPasskey(env: Env, origin: string, body: Body, scope: Scope) {
  if (!await created(env, origin, body) || !await firstUse(env, scope, body.challenge)) bad(400, 'That passkey could not be checked. Try again.');
  const id = text(body.id, 1400, 'Passkey'), key = text(body.key, 2000, 'Passkey'), alg: number = body.alg === -7 || body.alg === -257 ? body.alg : bad(400, 'This device makes a kind of passkey the site cannot check');
  return {id, key, alg, name: text(body.name ?? '', 60, 'Name').trim() || 'A device'};
}
/* ---------- sign-ins to the site ---------- */
/* Each sign-in still on of a person, or of the manager's account, most recently used first (SIGNINS at most): its short label and whether
   it is an installed app, when it began and was last used (written once an hour at most: whoIs), whether it is the one asking (`here`), and
   with `push`, whether notifications are on there (push.ts). Named by a short handle, the start of the session's own id (itself a hash of
   the cookie: it signs nobody in). */
const SIGNINS = 20;
type SignedAs = {account: string} | {hub: string; person: string};
const whoseIs = (whose: SignedAs) => 'account' in whose ? {where: 'account = ?', binds: [whose.account]} : {where: 'hub = ? AND person = ?', binds: [whose.hub, whose.person]};
async function signinsOf(env: Env, who: Who, whose: SignedAs, push: boolean) {
  const {where, binds} = whoseIs(whose), owner = 'account' in whose ? {hub: who.hub.id, person: HUB_OWNER} : whose;
  const got = await env.DB.prepare(`SELECT id, label, app, started, used, EXISTS (SELECT 1 FROM pushes p WHERE p.session = s.id AND p.hub = ? AND p.person = ?) AS push FROM sessions s WHERE ${where} AND expires > ?
    ORDER BY used DESC, started DESC LIMIT ${SIGNINS}`).bind(owner.hub, owner.person, ...binds, now()).all<{id: string; label: string; app: number; started: number; used: number; push: number}>();
  return got.results.map(row => ({id: row.id.slice(0, 16), label: row.label || 'A browser', ...(row.app ? {app: true} : {}), started: row.started, used: row.used, ...(row.id === who.session ? {here: true} : {}), ...(push ? {push: !!row.push} : {})}));
}
/* One sign-in ended (`ref`, its handle), or all of theirs but the one asking. Its device's notifications go with it (migrations/0088). */
async function signOut(env: Env, who: Who, whose: SignedAs, ref: string | undefined) {
  const {where, binds} = whoseIs(whose);
  if (ref === undefined) {await env.DB.prepare(`DELETE FROM sessions WHERE ${where} AND id != ?`).bind(...binds, who.session).run(); return;}
  if (!/^[0-9a-f]{16}$/.test(ref)) bad(404, 'That sign-in has ended already.');
  if (who.session.startsWith(ref)) bad(400, 'That is this device. Use Sign out at the bottom of the page.');
  await env.DB.prepare(`DELETE FROM sessions WHERE ${where} AND substr(id, 1, 16) = ? AND id != ?`).bind(...binds, ref, who.session).run();
}
async function account(request: Request, env: Env, who: Who, action: string | undefined, extra: string | undefined, body: Body, origin: string) {
  const me = who.account!;
  if (!action && request.method === 'PUT') {
    // (An accent not sent is left as it is.)
    await env.DB.prepare('UPDATE accounts SET name = ?, theme = ?, accent = coalesce(?, accent) WHERE id = ?').bind(text(body.name ?? '', 60, 'Name').trim(), oneOf(body.theme, ['dark', 'light', 'auto'] as const, 'Theme'), body.accent === undefined ? null : oneOf(body.accent, ACCENTS, 'Accent'), me.id).run(); return {};
  }
  if (action === 'password' && request.method === 'POST') {
    const key = guesses(request, `site:${me.username}`), stored = await env.DB.prepare('SELECT pass FROM accounts WHERE id = ?').bind(me.id).first<{pass: string}>();
    if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
    if (!await checkPassword(String(body.old ?? ''), stored!.pass)) {await failed(env, key); bad(403, 'That is not your current password');}
    await env.DB.batch([env.DB.prepare('UPDATE accounts SET pass = ? WHERE id = ?').bind(await hashPassword(cleanPassword(body.password)), me.id), env.DB.prepare('DELETE FROM sessions WHERE account = ? AND id != ?').bind(me.id, who.session)]);
    return {};
  }
  if (action === 'recovery' && request.method === 'POST') {
    // Only the hashes are kept, so codes can be shown once: when they are made. Making new ones retires the old.
    const codes = Array.from({length: 10}, () => newRecoveryCode());
    await env.DB.prepare('UPDATE accounts SET recovery = ? WHERE id = ?').bind(JSON.stringify(await Promise.all(codes.map(code => sha(code)))), me.id).run();
    return {codes};
  }
  // Passkeys: the browser is given a challenge, makes a key pair on the device, and the site keeps the public half.
  if (action === 'passkeys' && request.method === 'POST' && extra === 'options') {
    const held = await env.DB.prepare('SELECT id FROM passkeys WHERE account = ?').bind(me.id).all<{id: string}>();
    return {...await challenge(env), user: me.id, name: me.username, exclude: held.results.map(row => row.id)};
  }
  if (action === 'passkeys' && request.method === 'POST' && !extra) {
    const made = await newPasskey(env, origin, body, {hub: '', owner: me.id});
    // One the site already holds, for anyone, is not taken again: an id is one passkey's, across managers and people alike. Ten at
    // most, counted in the same statement.
    const done = await env.DB.prepare(`INSERT INTO passkeys (id, account, name, key, alg, created) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM person_passkeys WHERE id = ?1) AND (SELECT count(*) FROM passkeys WHERE account = ?2) < ${MOST_KEYS} ON CONFLICT DO NOTHING`).bind(made.id, me.id, made.name, made.key, made.alg, now()).run();
    if (!done.meta.changes) await refused(env.DB.prepare('SELECT count(*) AS n FROM passkeys WHERE account = ?').bind(me.id));
    return {};
  }
  if (action === 'passkeys' && request.method === 'DELETE' && extra) {
    await env.DB.prepare(`DELETE FROM passkeys WHERE account = ?1 AND id = ?2`).bind(me.id, extra).run(); return {};
  }
  // The manager's own sign-ins, as a person's (signinsOf), with whether notifications are on at each.
  if (action === 'signins' && request.method === 'GET' && !extra) return {signins: await signinsOf(env, who, {account: me.id}, true)};
  if (action === 'signins' && request.method === 'DELETE') {await signOut(env, who, {account: me.id}, extra); return {};}
  if (action === 'recovery' && request.method === 'GET') return {left: (JSON.parse((await env.DB.prepare('SELECT recovery FROM accounts WHERE id = ?').bind(me.id).first<{recovery: string}>())!.recovery) as string[]).length};
  return bad(404, 'Not found');
}
/* A debrid account for the hub. The key goes into the vault and is never sent back. */
async function service(request: Request, env: Env, who: Who, name: string, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, id = text(name, 40, 'Account');
  if (request.method === 'PUT') {
    const key = text(body.key, 400, 'Key').trim() || bad(400, 'Paste the key');
    // A hub whose default account is not connected (none was given at setup, or the last was disconnected) plays through this one from
    // now on, so the built-in sources come on with it (learned:D-AD-6).
    const next = {...data, services: [...new Set([...data.services, id])], ...(data.services.includes(data.defaults.debrid) ? {} : {defaults: {...data.defaults, debrid: id}})};
    await env.DB.batch([await putSecret(env, who.hub.id, HUB_OWNER, `debrid:${id}`, key), env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id)]);
    return {v: who.hub.version + 1};
  }
  // Any account may go, the last one too: a hub with a source that plays without one goes on playing (learned:D-AD-6).
  if (request.method === 'DELETE') {
    // (The hub's default, when it goes and another stays, moves to the first that stays: Sources asks for that first, but nothing else does.)
    const services = data.services.filter(item => item !== id), next = {...data, services, ...(data.defaults.debrid === id && services.length ? {defaults: {...data.defaults, debrid: services[0]}} : {})};
    await env.DB.batch([env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, `debrid:${id}`), env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id)]);
    return {v: who.hub.version + 1};
  }
  return bad(404, 'Not found');
}
/* The hub's catalog keys: TMDB builds the plain Home rows, MDBList reads the lists behind the collection rows. Each is checked with
   its service once, kept in the vault, and never sent back. */
const KEYS: Record<string, {check?: (env: Env, key: string) => string; shape?: RegExp; refused: string}> = {
  tmdb: {check: (env, key) => `${env.TMDB_CHECK ?? 'https://api.themoviedb.org/3/configuration'}?api_key=${encodeURIComponent(key)}`, refused: 'TMDB did not accept that key. Copy the one labelled "API Key", not the long "Read Access Token".'},
  mdblist: {refused: ''},
};
/* An MDBList key, a person's or the hub's, once MDBList takes it (mdblist.ts, checkKey): refused only when MDBList says so. */
async function mdblistKey(env: Env, key: string): Promise<{username: string}> {
  const got = await checkKey(env, key);
  return got.state === 'ok' ? got : got.state === 'refused' ? bad(400, 'MDBList did not accept that key. Copy it from Preferences, API Access.') : bad(502, 'MDBList couldn’t check that key just now. Try again in a moment.');
}
async function catalogKey(env: Env, who: Who, name: string, body: Body) {
  const key = text(body.key, 200, 'Key').trim() || bad(400, 'Paste the key');
  // MDBList's key is kept with the account it belongs to, so the manager can see whose it is (mdblist.ts, HubKey).
  const username = name === 'mdblist' ? (await mdblistKey(env, key)).username : null;
  if (KEYS[name].shape && !KEYS[name].shape!.test(key)) bad(400, KEYS[name].refused);
  const check = KEYS[name].check ? await fetch(KEYS[name].check!(env, key), {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}}).catch(() => null) : null;
  if (check && [400, 401, 403, 404].includes(check.status)) bad(400, KEYS[name].refused);
  await (await putSecret(env, who.hub.id, HUB_OWNER, `key:${name}`, username === null ? key : {key, username})).run();
  return {};
}
/* A list someone pastes the link of, checked with the service it is on, so it can be a Home row. MDBList with the hub's MDBList key
   (or the person's own); Trakt with the site's Trakt app (public lists only); Letterboxd through the hub's AIOMetadata server, which
   is what fills it later; TMDB with the hub's TMDB key. Each answer is a row id homeOf (native.ts) knows how to build, and the list's
   own page (`link`, as listLink in data.ts takes it), kept with the row so its sheet can open and copy it (learned:D-RW-5). */
const PASTE = 'Paste the link of a public list on Trakt, Letterboxd, MDBList or TMDB.';
const kindOf = (type: string) => type === 'movie' ? 'Movies' : type === 'series' ? 'Series' : 'Movies & shows';
async function findList(env: Env, who: Who, body: Body) {
  const link = text(body.link, 400, 'Link').trim(), site = hosted(env, JSON.parse(who.hub.data) as HubData);
  const ask = async (url: string, init: RequestInit = {}) => {const answer = await fetch(url, {...init, headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0', ...(init.headers ?? {})}}).catch(() => null); return {status: answer?.status ?? 0, body: answer?.ok ? await answer.json().catch(() => null) as Record<string, any> | Record<string, any>[] | null : null};};
  const mdb = /mdblist\.com\/lists\/([\w.-]+)\/([\w.-]+)/.exec(link);
  if (mdb) {
    const key = keyOf(await getSecret<HubKey>(env, who.hub.id, HUB_OWNER, 'key:mdblist')) ?? (who.person ? (await getSecret<{key: string}>(env, who.hub.id, who.person, 'mdblist'))?.key : null) ?? bad(400, 'MDBList lists need the hub’s MDBList key first. It goes under Hub, Home.');
    const got = await ask(`${env.MDBLIST_API ?? 'https://api.mdblist.com'}/lists/${mdb[1]}/${mdb[2]}?apikey=${encodeURIComponent(key)}`), list = Array.isArray(got.body) ? got.body[0] : got.body;
    if (got.status >= 500 || !got.status) bad(502, 'MDBList isn’t answering just now. Try again in a moment.');
    if (!list || !Number.isInteger(list.id)) bad(404, 'MDBList has no public list at that link.');
    const type = list!.mediatype === 'movie' ? 'movie' : list!.mediatype === 'show' ? 'series' : 'all';
    return {id: `mdblist.${list!.id}.${type}`, title: String(list!.name ?? 'A list').slice(0, 80), kind: kindOf(type), source: 'MDBList', link: `https://mdblist.com/lists/${mdb[1]}/${mdb[2]}`};
  }
  const trakt = /trakt\.tv\/users\/([\w.-]+)\/lists\/([\w.-]+)/.exec(link) ?? /trakt\.tv\/lists\/(\d+)/.exec(link);
  if (trakt) {
    if (!env.TRAKT_CLIENT_ID) bad(400, 'Trakt lists can’t be added on this site.');
    const path = trakt[2] ? `/users/${trakt[1]}/lists/${trakt[2]}` : `/lists/${trakt[1]}`;
    // (Through trakt.ts, so it waits with every other call while Trakt asked the hub to wait.)
    const got = await lookup(env, path), list = got.body as {name?: string; privacy?: string; ids?: {trakt?: number}} | null;
    if (got.status === 429 || got.status === 420 || got.status >= 500 || !got.status) bad(502, 'Trakt isn’t answering just now. Try again in a few minutes.');
    if (got.status === 401 || got.status === 403 || (list && list.privacy && list.privacy !== 'public')) bad(400, 'That Trakt list isn’t public. Its owner can add it from their own lists, once their Trakt is connected here.');
    if (!list || !Number.isInteger(list.ids?.trakt)) bad(404, 'Trakt has no list at that link.');
    return {id: `trakt.list.${list!.ids!.trakt}`, title: String(list!.name ?? 'A list').slice(0, 80), kind: 'Movies & shows', source: 'Trakt', link: `https://trakt.tv/${trakt[2] ? `users/${trakt[1]}/lists/${trakt[2]}` : `lists/${trakt[1]}`}`};
  }
  // A Letterboxd short link (boxd.it, what Letterboxd's own Share gives, and what a row's sheet may show: linkrows.ts) is the list's page.
  const short = /^(https?:\/\/)?boxd\.it\/([\w-]{1,60})\/?$/.exec(link), boxd = short ? await boxdPage(env, short[2]) ?? bad(404, 'Letterboxd has no public list at that link.') : link;
  if (/letterboxd\.com\/[\w.-]+\/list\/[\w.-]+/.test(boxd)) {
    if (!site.AIOM_ORIGIN) bad(400, 'Letterboxd lists can’t be added on this site.');
    const url = `https://${/letterboxd\.com\/[\w.-]+\/list\/[\w.-]+/.exec(boxd)![0]}/`, post = {method: 'POST', headers: {'content-type': 'application/json'}};
    const found = await ask(`${site.AIOM_ORIGIN}/api/letterboxd/extract-identifier`, {...post, body: JSON.stringify({url})}), identifier = String((found.body as {identifier?: string} | null)?.identifier ?? '');
    if (found.status === 404 || (found.status === 400)) bad(404, 'Letterboxd has no public list at that link.');
    if (!/^[\w-]{1,60}$/.test(identifier)) bad(502, 'Letterboxd isn’t answering just now. Try again in a moment.');
    const list = await ask(`${site.AIOM_ORIGIN}/api/letterboxd/list`, {...post, body: JSON.stringify({identifier, isWatchlist: false})}), data = (list.body as {data?: {title?: string; items?: unknown[]}} | null)?.data;
    if (!data) bad(502, 'Letterboxd isn’t answering just now. Try again in a moment.');
    if (!data!.items?.length) bad(400, 'That Letterboxd list is empty.');
    return {id: `letterboxd.${identifier}`, title: String(data!.title ?? 'A list').slice(0, 80), kind: 'Movies', source: 'Letterboxd', link: url};
  }
  const tmdb = /themoviedb\.org\/list\/(\d{1,12})/.exec(link);
  if (tmdb) {
    const key = await getSecret<string>(env, who.hub.id, HUB_OWNER, 'key:tmdb') ?? bad(400, 'TMDB lists need the hub’s TMDB key first. It goes under Hub, Home.');
    const got = await ask(`${env.TMDB_API ?? 'https://api.themoviedb.org/3'}/list/${tmdb[1]}?api_key=${encodeURIComponent(key)}`), list = got.body as {name?: string; item_count?: number} | null;
    if (got.status >= 500 || !got.status) bad(502, 'TMDB isn’t answering just now. Try again in a moment.');
    if (!list) bad(404, 'TMDB has no public list at that link.');
    if (!list!.item_count) bad(400, 'That TMDB list is empty.');
    return {id: `tmdb.list.${tmdb[1]}`, title: String(list!.name ?? 'A list').slice(0, 80), kind: 'Movies & shows', source: 'TMDB', link: `https://www.themoviedb.org/list/${tmdb[1]}`};
  }
  if (/trakt\.tv|letterboxd\.com|boxd\.it|themoviedb\.org|mdblist\.com/.test(link)) bad(400, `That’s not a list link. ${PASTE}`);
  return bad(400, PASTE);
}
/* Which AIOStreams and AIOMetadata servers the hub uses. Each address is asked what it is before it is kept, and the sources the
   AIOStreams server does not offer are noted so they are never asked of it. Blank means the site's own choice. */
const STREAM_TYPES: Record<string, string> = {library: 'stremthruStore', torrentio: 'torrentio', comet: 'comet', meteor: 'meteor', torz: 'stremthruTorz'};
// And SubSource's subtitles (native.ts, SUBSOURCE): a server without its preset is noted so too, and the hub leaves SubSource out there.
const OFFERED_TYPES: Record<string, string> = {...STREAM_TYPES, [SUBSOURCE]: SUBSOURCE};
function origin(value: unknown, what: string, env?: Env): string {
  const typed = text(value ?? '', 300, what).trim(); if (!typed) return '';
  // (The test run's stand-in servers listen on this machine's own address: only there, and only then.)
  if (env && TESTING(env) && /^http:\/\/127\.0\.0\.1:\d+$/.test(typed)) return typed;
  let url: URL; try {url = new URL(typed);} catch {return bad(400, `${what} is not a web address`);}
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':') || url.username || url.port) bad(400, `${what} must be a public https address`);
  return url.origin;
}
// (`wait`: how long it may take, in milliseconds; none, as long as the request may last.)
const asked = (address: string, wait = 0) => fetch(address, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', ...(wait ? {signal: AbortSignal.timeout(wait)} : {})}).then(answer => answer.status === 200 ? answer.json() : null, () => null) as Promise<Record<string, any> | null>;
/* An AIOStreams server asked what it is before the hub uses or lists it: the sources it does not offer, or why it will not do. */
async function streamsServer(up: string, wait = 0): Promise<string[]> {
  const status = await asked(`${up}/api/v1/status`, wait), presets = status?.data?.settings?.presets as {ID: string; DISABLED?: unknown}[] | undefined;
  if (!Array.isArray(presets)) bad(400, 'That address did not answer as an AIOStreams server');
  if (status!.data.settings.protected) bad(400, 'That AIOStreams server asks for a password to make new setups, which the hub cannot give.');
  const offered = new Set(presets!.filter(item => !item.DISABLED).map(item => item.ID));
  if (!offered.has('custom')) bad(400, 'That AIOStreams server does not allow addons by link, which Home rows need.');
  return Object.entries(OFFERED_TYPES).filter(([, type]) => !offered.has(type)).map(([id]) => id);
}
/* An AIOMetadata server asked what it is before the hub uses or lists it: one that does not answer as one, or says its player apps are off
   (`jellyfinEnabled` false, as uptime.ts reads it), will not do. One call. */
async function homeServer(meta: string, wait = 0) {
  const config = await asked(`${meta}/api/config`, wait);
  if (typeof config?.addonVersion !== 'string') bad(400, 'That address did not answer as an AIOMetadata server');
  if (config!.jellyfinEnabled === false) bad(400, 'That AIOMetadata server has its app side turned off, so your hub can’t use it. Nothing was changed.');
}
async function setHost(env: Env, who: Who, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, up = origin(body.aiostreams, 'The AIOStreams address', env), meta = origin(body.aiometadata, 'The AIOMetadata address', env);
  // A site that sets no Streams server of its own (no AIOSTREAMS_ORIGIN): blank is no server at all, so one is asked for. (Home's may
  // stay blank, as ever: Home rows are then off. The first-time setup asks for both: src/pages.tsx, SetupPage.)
  if (!up && !env.UP_ORIGIN) bad(400, 'Choose a Stream server.');
  const missing = up ? await streamsServer(up) : [];
  if (meta) await homeServer(meta);
  // A listed Home server picked (Use this one now): the one in use from now on, everyone's setup kept ready there taken up as it is (native.ts,
  // takeUp, by the sync that follows), and the one it was on goes to the top of the list, everyone's setup there kept ready. It was checked
  // when it was added and holds everyone's setup, so it is not tried again.
  const wasMeta = data.metaUrl || env.AIOM_ORIGIN || '', nowMeta = meta || env.AIOM_ORIGIN || '', homes = data.homesAlso ?? [], pickedHome = homes.some(one => one.url === nowMeta);
  const homesAlso = homesAfter(homes, wasMeta, nowMeta);
  // Moving the hub's setups to another AIOMetadata server (it has some, and the address it would use changes): that server is tried first,
  // by doing (native.ts, tryServer). One that will not take setups, or will not speak to player apps, keeps everything as it was.
  const there = nowMeta, moving = !!there && there !== wasMeta && !pickedHome && !!await env.DB.prepare("SELECT 1 FROM secrets WHERE hub = ? AND kind IN ('catalogs', 'aiom') LIMIT 1").bind(who.hub.id).first();
  const tried = moving ? await tryServer(env, who.hub, there) : {};
  if (tried.refused) bad(400, tried.refused);
  // A listed Streams server picked (Use this one now): the one in use from now on, its setup kept there taken up as it is (native.ts), and
  // the one it was on goes to the top of the list, kept ready. Another address entirely: the hub moves there, as ever.
  const wasUp = data.hostUrl || env.UP_ORIGIN, nowUp = up || env.UP_ORIGIN, also = data.streamsAlso ?? [], picked = also.some(one => one.url === nowUp);
  const streamsAlso = nowUp === wasUp ? also : [...(picked ? [{url: wasUp, missing: data.missing ?? []}] : []), ...also.filter(one => one.url !== nowUp)];
  const next: HubData = {...data, hostUrl: up, metaUrl: meta, missing, ...(streamsAlso.length ? {streamsAlso} : {streamsAlso: undefined}), ...(homesAlso.length ? {homesAlso} : {homesAlso: undefined})};
  // (A move made by hand: the card no longer says the hub moved here by itself, failover.ts.)
  await env.DB.batch([env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id),
    ...(nowMeta !== wasMeta ? [env.DB.prepare("UPDATE rows_cache SET items = json_remove(items, '$.moved') WHERE hub = ? AND person = ? AND kind = ? AND json_valid(items)").bind(who.hub.id, HUB_OWNER, FAILOVER)] : [])]);
  // The servers the apps reach, posters' address and the Home list, as this running copy reads them at once (front.ts, hubOf).
  forgetHub(who.hub.code);
  return {v: who.hub.version + 1, missing, ...(tried.warning ? {warning: tried.warning} : {})};
}
/* The other Home (AIOMetadata) servers listed, in order (docs/dev/failover.md, Home): everyone's setup is kept ready on each (native.ts,
   homesReady), so the hub can switch everyone there at once (Use this one now: setHost). `list`: their addresses. One new to the list is
   asked what it is and tried by doing, as setHost tries a server it moves to (tryServer: one that will not take setups, or will not speak to
   player apps, is refused; one that cannot take history along is listed with a warning); everyone with a setup is marked behind on it, for
   the cron to make theirs there. One taken off has the setups kept there set aside (native.ts, unlistedHome): left behind, to be removed by
   the cron as any old one, after their history is read where it was not. */
async function setHomes(env: Env, who: Who, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, inUse = data.metaUrl || env.AIOM_ORIGIN || '', was = data.homesAlso ?? [];
  const sent = Array.isArray(body.list) ? body.list : bad(400, 'Not valid');
  if (sent.length > ALSO_MOST) bad(400, `Up to ${ALSO_MOST} more servers can be listed.`);
  if (!inUse) bad(400, 'Home rows are not set up on this site.');
  const list: {url: string}[] = [];
  let warning = '';
  for (const typed of sent) {
    const url = origin(typed, 'The AIOMetadata address', env) || bad(400, 'Paste the address');
    if (url === inUse) bad(400, 'That one is in use already.');
    if (list.some(one => one.url === url)) bad(400, 'That one is on the list already.');
    if (!was.some(one => one.url === url)) {
      await homeServer(url);
      const tried = await tryServer(env, who.hub, url);
      if (tried.refused) bad(400, tried.refused);
      warning ||= tried.warning ? 'Added. That server can’t take people’s history along, so if the hub switches there, what they watched comes back a little at a time.' : '';
    }
    list.push({url});
  }
  const gone = was.filter(one => !list.some(item => item.url === one.url)), added = list.filter(one => !was.some(item => item.url === one.url)).map(one => one.url);
  const next: HubData = {...data, homesAlso: list.length ? list : undefined};
  // Only the next in line is made ready (tiers.ts): when the list's changes give it another, everyone not in step there is behind on it.
  const healths = healthsOf((await healthQuery(env).first<{items: string}>())?.items), nextBefore = nextOf(healths, 'home', was.map(one => one.url)), nextNow = nextOf(healths, 'home', list.map(one => one.url));
  await env.DB.batch([env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id),
    ...(await Promise.all(gone.map(one => unlistedHome(env, who.hub.id, one.url)))).flat(),
    ...(nextNow && nextNow !== nextBefore ? await readyNext(env, who.hub.id, 'home', nextNow) : []),
    ...gone.map(one => env.DB.prepare("UPDATE rows_cache SET items = (SELECT json_group_array(value) FROM json_each(rows_cache.items) WHERE value != ?3) WHERE hub = ?1 AND kind = ?2").bind(who.hub.id, HOME_BEHIND, one.url)),
    // (And how often it refused them goes: listed again, it starts afresh.)
    ...gone.map(one => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, refusedKind('homes', one.url))),
    env.DB.prepare("DELETE FROM rows_cache WHERE hub = ? AND kind = ? AND items = '[]'").bind(who.hub.id, HOME_BEHIND)]);
  await leavingNoted(env, who.hub.id, 'home', gone.map(one => one.url), added);
  forgetHub(who.hub.code);
  return {v: who.hub.version + 1, ...(warning ? {warning} : {})};
}
/* A server taken off a list: how many setups it has to remove there, noted for its Leaving row (failoverShown); one listed again is no
   longer leaving. */
async function leavingNoted(env: Env, hub: string, side: Side, gone: string[], added: string[]) {
  if (!gone.length && !added.length) return;
  const left = gone.length ? await leftShown(env, hub) : [], at = now();
  const path = (url: string) => `$.leaving."${healthKey(side, url).replace(/"/g, '')}"`, count = (url: string) => left.find(one => one.host === hostIn(url) && one.side === side)?.count ?? 0;
  // (Only a server with setups to remove there: none, and there is nothing to show.)
  await env.DB.batch([env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, '{}') ON CONFLICT (hub, person, kind) DO NOTHING").bind(hub, HUB_OWNER, FAILOVER, at),
    ...gone.filter(url => count(url)).map(url => env.DB.prepare("UPDATE rows_cache SET items = json_set(CASE WHEN json_valid(items) THEN items ELSE '{}' END, ?4, json_object('of', ?5, 'at', ?6)) WHERE hub = ?1 AND person = ?2 AND kind = ?3")
      .bind(hub, HUB_OWNER, FAILOVER, path(url), count(url), at)),
    ...added.map(url => env.DB.prepare('UPDATE rows_cache SET items = json_remove(items, ?4) WHERE hub = ?1 AND person = ?2 AND kind = ?3 AND json_valid(items)').bind(hub, HUB_OWNER, FAILOVER, path(url)))]);
}
/* A server's own name (Hub, Status, Servers: a server opened, or Add a server; docs/dev/failover.md, Names), kept in the hub's data by host
   (`hostNames`), so it stays with the server wherever it moves on its list, in use or not. Shown instead of the tracker's name, and with
   its address under it on its row; everything else that names it (the card's lines, Needs a look, notifications) uses it too
   (failover.ts, namer). `url`: a server on either list, the one in use too (the site's usual one as well), or one leaving its list; `name`:
   up to 40 characters, empty to go back to the tracker's name, else the address. Names of servers on neither list, and not leaving, go
   when any is saved. Written as that one field, so nothing else of the hub is touched. */
const HOST_NAME_MOST = 40;
async function setHostName(env: Env, who: Who, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, host = hostIn(origin(body.url, 'The server’s address', env) || bad(400, 'Name a server'));
  const name = text(body.name ?? '', 200, 'Name').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, HOST_NAME_MOST);
  const kept = keptOf((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, FAILOVER).first<{items: string}>())?.items);
  const listed = new Set([data.metaUrl || env.AIOM_ORIGIN || '', data.hostUrl || env.UP_ORIGIN || '', ...(data.homesAlso ?? []).map(one => one.url), ...(data.streamsAlso ?? []).map(one => one.url),
    ...Object.keys(kept.leaving ?? {}).map(key => key.split(' ')[1] ?? '')].filter(Boolean).map(hostIn));
  if (!listed.has(host)) bad(400, 'That server isn’t on your lists.');
  const names = Object.fromEntries(Object.entries(data.hostNames ?? {}).filter(([one]) => one !== host && listed.has(one)));
  if (name) names[host] = name;
  await env.DB.prepare("UPDATE hubs SET data = json_set(data, '$.hostNames', json(?)), version = version + 1 WHERE id = ?").bind(JSON.stringify(names), who.hub.id).run();
  forgetHub(who.hub.code);
  return {v: who.hub.version + 1, name};
}
/* The sleeve under Hub, General (learned:D-TV-3, D-TV-7; sleeve.ts): `look` 'aio-sleeve' (the default: nothing kept), 'off', or 'url' with
   `url`, the https address of a sleeve.json or of a stylesheet. The address is fetched here, now, and never as an app asks (sleeve.ts,
   sheetOf). A sleeve.json (to FILE_MAX bytes) is read by the one reading of it (sleevefile.ts): its name, its version, the settings a
   sleeve may set, and its sheet, a path beside it on the same host, fetched next. A stylesheet, that one or a bare one: to SHEET_MAX
   bytes, text/css or text/plain, within 10 s, with no redirects, loading nothing from outside itself (sheetcheck.ts,
   learned:D-TV-4). A setting a sleeve can't set is left out and said (`left`); a value the app would not take refuses the save. A new
   address that can't be fetched or used is refused with what went wrong and nothing changes. The address in use fetched again (Fetch
   again) and failing keeps the copy and the settings it has, and the hub says so (`failed`).
   Written as that one field, and its copy as the hub's own in rows_cache, so nothing else of the hub is touched. */
const sleeveShown = (kept: SleeveKept | undefined) => ({version: SLEEVE_VERSION, ...(kept?.off ? {off: true} : {}), ...(kept?.url ? {url: kept.url, at: kept.at, size: kept.size,
  ...(kept.name ? {own: {name: kept.name, version: kept.version ?? ''}, settings: Object.keys(sleeveSettingsOf(kept)).length} : {}), ...(kept.failed ? {failed: kept.failed} : {})} : {})});
function sheetAddress(value: unknown) {
  const typed = typeof value === 'string' ? value.trim() : '';
  if (!typed) bad(400, 'Paste the sleeve’s address');
  if (typed.length > 500) bad(400, 'That address is too long');
  let url: URL; try {url = new URL(typed);} catch {return bad(400, 'That isn’t a web address');}
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':')) bad(400, 'Use a public https address');
  return url.href;
}
/* What an address sends, to SHEET_MAX bytes: its text and its type, or what went wrong, said for the manager. `json`: whether a
   sleeve.json may answer there, as at the address the manager gave; its sheet's address takes a stylesheet alone. */
async function sleeveFetched(env: Env, address: string, json: boolean): Promise<{text: string; type: string} | {message: string}> {
  // (STYLES_VIA: the test run's stand-in for every host, read only there.)
  const where = TESTING(env) && env.STYLES_VIA ? (at => `${env.STYLES_VIA}/${at.host}${at.pathname}${at.search}`)(new URL(address)) : address;
  const res = await fetch(where, {headers: {accept: json ? 'application/json, text/css, text/plain;q=0.9' : 'text/css, text/plain;q=0.9', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(10000)}).catch(() => null);
  if (!res) return {message: 'Couldn’t reach that address just now.'};
  const drop = () => res.body?.cancel().catch(() => null);
  if (res.status >= 300 && res.status < 400) {await drop(); return {message: 'That address sends the hub on to another one. Use the address it ends at.'};}
  if (!res.ok) {await drop(); return {message: `That address answered with an error (${res.status}).`};}
  const type = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'text/css' && type !== 'text/plain' && !(json && type === 'application/json')) {
    await drop(); return {message: `That address sends ${type || 'a file with no type'}. The hub takes ${json ? 'a sleeve.json, or a stylesheet' : 'a stylesheet'}: text/css or text/plain.`};
  }
  const body = await capped(res, SHEET_MAX).catch(() => undefined);
  if (body === undefined) return {message: 'Couldn’t reach that address just now.'};
  if (!body) return {message: `That file is over ${SHEET_MAX / 1024} KB, more than the hub hands out.`};
  return {text: new TextDecoder().decode(body), type};
}
/* A stylesheet as the hub keeps it, or what is wrong with it: one that loads anything from outside it is refused (learned:D-TV-4),
   as it styles the sign-in screen too. Lines as the file has them. */
function sheetRead(text: string): {css: string} | {message: string} {
  const line = outsideLine(text), css = text.trim();
  if (line) return {message: `This stylesheet loads something from another address (line ${line}), so it can’t be used: a look may only use what’s inside it.`};
  return css ? {css} : {message: 'That address sent an empty file.'};
}
/* A sleeve fetched from its address: its sheet, and from a sleeve.json its name, its version, its settings as the app keeps them and
   the names of those left out; or what went wrong. JSON by its type, or sent as plain text and starting as an object does (a host
   of raw files sends every file as text/plain, and no stylesheet starts with a brace). */
async function sleeveRead(env: Env, address: string): Promise<{css: string; name?: string; version?: string; settings?: Record<string, string>; left?: string[]} | {message: string}> {
  const got = await sleeveFetched(env, address, true);
  if ('message' in got) return got;
  if (got.type !== 'application/json' && !(got.type === 'text/plain' && /^\uFEFF?\s*\{/.test(got.text))) return sheetRead(got.text);
  if (new TextEncoder().encode(got.text).byteLength > FILE_MAX) return {message: `That sleeve.json is over ${FILE_MAX / 1024} KB, more than a sleeve’s file holds.`};
  const file = sleeveFile(got.text, SLEEVE_MAP);
  if ('error' in file) return {message: file.error};
  // Its sheet: beside it, on the same host (sleevefile.ts takes a plain path alone; the address is checked as the manager's is).
  const at = new URL(file.sheet, address);
  if (at.origin !== new URL(address).origin) return {message: 'A sleeve’s sheet sits on the same host as its sleeve.json.'};
  const sheet = await sleeveFetched(env, at.href, false);
  if ('message' in sheet) return {message: `The sleeve’s sheet (${file.sheet}): ${sheet.message}`};
  const read = sheetRead(sheet.text);
  return 'message' in read ? read : {css: read.css, name: file.name, version: file.version, settings: file.settings, left: file.left};
}
async function setSleeve(env: Env, who: Who, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, look = body.look, was = data.sleeve;
  const write = async (kept: SleeveKept | undefined, copy?: string | null, left: string[] = []) => {
    const at = now(), hub = who.hub.id;
    await env.DB.batch([
      env.DB.prepare(kept ? "UPDATE hubs SET data = json_set(data, '$.sleeve', json(?)), version = version + 1 WHERE id = ?" : "UPDATE hubs SET data = json_remove(data, '$.sleeve'), version = version + 1 WHERE id = ?").bind(...(kept ? [JSON.stringify(kept), hub] : [hub])),
      // The copy goes with the address it came from: kept when fetched, left as it was when a fetch again failed, gone with the address.
      ...(copy === undefined ? [] : copy === null ? [env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB_OWNER, SHEET_KIND)]
        : [env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, HUB_OWNER, SHEET_KIND, at, copy)]),
    ]);
    forgetHub(who.hub.code);
    return {v: who.hub.version + 1, sleeve: sleeveShown(kept), ...(left.length ? {left} : {})};
  };
  if (look === 'aio-sleeve') return await write(undefined, null);
  if (look === 'off') return await write({off: true}, null);
  if (look !== 'url') bad(400, 'Choose AIO Sleeve, Off, or an address');
  const address = sheetAddress(body.url), got = await sleeveRead(env, address);
  if ('css' in got) {
    return await write({url: address, at: now(), size: new TextEncoder().encode(got.css).byteLength, tag: tagOf(got.css),
      ...(got.name ? {name: got.name, version: got.version, settings: got.settings} : {})}, got.css, got.left);
  }
  // The address in use, fetched again: its copy and its settings go on, and the page says this fetch failed. Another address: nothing changes.
  if (was?.url === address && !was.off) return await write({...was, failed: {at: now(), message: got.message}});
  return bad(400, got.message);
}
/* The other Streams servers listed, in order (docs/dev/failover.md, Streams): the hub's AIOStreams setup is kept on each, and a stream lookup the
   one in use fails is asked of the next (streams.ts). `list`: their addresses. One new to the list is asked what it is first, as setHost
   asks; the setup there is made by the cron, which this marks behind (native.ts, ready). One taken off has the setup kept there left
   behind, to be removed by the cron (leaving). */
const ALSO_MOST = 3;
async function setStreams(env: Env, who: Who, body: Body) {
  const data = JSON.parse(who.hub.data) as HubData, inUse = data.hostUrl || env.UP_ORIGIN, was = data.streamsAlso ?? [];
  const sent = Array.isArray(body.list) ? body.list : bad(400, 'Not valid');
  if (sent.length > ALSO_MOST) bad(400, `Up to ${ALSO_MOST} more servers can be listed.`);
  const list: {url: string; missing: string[]}[] = [];
  for (const typed of sent) {
    const url = origin(typed, 'The AIOStreams address', env) || bad(400, 'Paste the address');
    if (url === inUse) bad(400, 'That one is in use already.');
    if (list.some(one => one.url === url)) bad(400, 'That one is on the list already.');
    list.push(was.find(one => one.url === url) ?? {url, missing: await streamsServer(url)});
  }
  const [kept, health] = await env.DB.batch([env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, BEHIND), healthQuery(env)]);
  let behind: string[] = []; try {behind = JSON.parse((kept.results[0] as {items?: string} | undefined)?.items ?? '[]');} catch {/* none */}
  const gone = was.filter(one => !list.some(item => item.url === one.url)), added = list.filter(one => !was.some(item => item.url === one.url)).map(one => one.url);
  const next: HubData = {...data, streamsAlso: list.length ? list : undefined};
  // Only the next in line is made ready (tiers.ts): behind there when it is new to that place, or was behind already.
  const healths = healthsOf((health.results[0] as {items?: string} | undefined)?.items), nextNow = nextOf(healths, 'streams', list.map(one => one.url)), nextBefore = nextOf(healths, 'streams', was.map(one => one.url));
  await env.DB.batch([env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id),
    ...(await Promise.all(gone.map(one => unlisted(env, who.hub.id, one.url)))).flat(), ...gone.map(one => env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, refusedKind('streams', one.url))), behindAll(env, who.hub.id, nextNow && (nextNow !== nextBefore || behind.includes(nextNow)) ? [nextNow] : [])]);
  await leavingNoted(env, who.hub.id, 'streams', gone.map(one => one.url), added);
  forgetHub(who.hub.code);
  return {v: who.hub.version + 1};
}
/* Pick for me, at hub setup (src/pages.tsx, SetupPage; learned:D-FO-3): for each side, two healthy public servers at random, the first in
   use and the second its backup (the first two places on that side's list), so new hubs spread across the volunteers who run them. From
   the tracker's figures (uptime.ts, uptimeOf); while it can't be reached, the newest any hub here kept (knownUptimes); with none, it says
   so and nothing changes. Healthy: what uptime.ts lets a pick take (pickableOf: the uptime floor, not unusable, not failing the site's own
   check), then the check a server added by hand gets, now (streamsServer, homeServer), each given PICK_WAIT. In a random order, PICK_AT_ONCE
   side by side, until two pass or PICK_CHECKS were asked. A side with only one gets no backup; a side with none changes nothing, and says
   so. Only for a hub nobody has been added to yet (no group): nothing is set up on any server before the first person, so the lists are
   written as they are, with nothing to move or make ready (the first sync makes the backup ready, as any change does). Pressed again,
   it picks afresh. An existing hub's servers are never touched by it: refused. */
const PICK_WAIT = 5000, PICK_AT_ONCE = 4, PICK_CHECKS = 8;
type Picked = {url: string; name: string; d30: number; missing?: string[]};
async function pickSide(env: Env, side: Side, list: Uptime[], healths: Healths): Promise<Picked[]> {
  // Stable builds before nightly ones (the tracker names a nightly "… Nightly"), each shuffled: a new hub's first servers should be the
  // steady kind, and a nightly is taken only when too few stable ones pass.
  const pickable = pickableOf(list, healths, side), nightly = (one: Uptime) => /\bnightly\b/i.test(one.name);
  const order = [...shuffled(pickable.filter(one => !nightly(one))), ...shuffled(pickable.filter(nightly))].slice(0, PICK_CHECKS), out: Picked[] = [];
  for (let at = 0; at < order.length && out.length < 2; at += PICK_AT_ONCE) {
    const tried = await Promise.all(order.slice(at, at + PICK_AT_ONCE).map(async one => {
      const there = reachOf(env, one.host), url = `https://${one.host}`;
      try {
        if (side === 'streams') return {url, name: one.name, d30: one.d30, missing: await streamsServer(there, PICK_WAIT)};
        await homeServer(there, PICK_WAIT); return {url, name: one.name, d30: one.d30};
      } catch {return null;}
    }));
    for (const one of tried) if (one && out.length < 2) out.push(one);
  }
  return out;
}
async function pickServers(env: Env, who: Who) {
  if (await env.DB.prepare('SELECT 1 FROM groups WHERE hub = ? LIMIT 1').bind(who.hub.id).first()) bad(409, 'Pick for me is only for a hub being set up. Add servers under Hub, Status, Servers.');
  if (uptimeOff(env)) bad(400, 'Pick for me needs the public server list, which this site has switched off. Type an address instead.');
  let got = await uptimeOf(env, who.hub.id);
  if (!got.servers.length && !got.streams?.length) got = await knownUptimes(env);
  if (!got.servers.length && !got.streams?.length) bad(503, 'The public server list can’t be reached right now, so Pick for me can’t choose. Type an address instead, or try again in a moment.');
  const healths = healthsOf((await healthQuery(env).first<{items: string}>())?.items);
  const [home, streams] = await Promise.all([pickSide(env, 'home', got.servers, healths), pickSide(env, 'streams', got.streams ?? [], healths)]);
  const none = [!home.length && 'Home', !streams.length && 'Stream'].filter(Boolean);
  if (none.length) bad(503, `No public ${none.join(' or ')} server passed a check just now, so nothing was changed. Try again in a moment, or type an address.`);
  const data = JSON.parse(who.hub.data) as HubData;
  const next: HubData = {...data, hostUrl: streams[0].url, missing: streams[0].missing ?? [], streamsAlso: streams[1] ? [{url: streams[1].url, missing: streams[1].missing ?? []}] : undefined,
    metaUrl: home[0].url, homesAlso: home[1] ? [{url: home[1].url}] : undefined};
  // (Only over the hub as read: a save in between wins, and this is pressed again.)
  const done = await env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), who.hub.id, who.hub.version).run();
  if (!done.meta.changes) bad(409, 'Your hub changed meanwhile. Press Pick for me again.');
  forgetHub(who.hub.code);
  const shown = (list: Picked[]) => list.map(({url, name, d30}) => ({url, name, d30}));
  return {v: who.hub.version + 1, home: shown(home), streams: shown(streams)};
}
/* The address the hub calls after a Home change has reached the apps (notice.ts). It carries a token, so it goes into the vault
   and is never logged; it is sent back only to the manager's own session, with the page (state, above), never in this answer. Nothing is asked of it when it is saved. A new
   address starts with nothing waiting; the time since the last call still counts. */
function typedAddress(env: Env, body: Body, site: URL) {
  const typed = (typeof body.address === 'string' ? body.address : bad(400, 'Address is not valid')).trim() || bad(400, 'Paste the address');
  if (typed.length > 300) bad(400, 'That address is too long.');
  let mine = ''; try {mine = env.SITE_ORIGIN ? new URL(env.SITE_ORIGIN).hostname : '';} catch { /* none */ }
  const clean = cleanAddress(typed, [site.hostname, mine]);
  return 'error' in clean ? bad(400, clean.error) : clean;
}
/* The page beside it (notice.ts, NOTICE_PAGE): taken under the same rules, kept in the vault by itself. Setting or removing
   one leaves the other as it was. */
async function setNoticePage(env: Env, who: Who, body: Body, site: URL) {
  await (await putSecret(env, who.hub.id, HUB_OWNER, NOTICE_PAGE, typedAddress(env, body, site).address)).run();
  return {};
}
async function dropNoticePage(env: Env, who: Who) {
  await env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, NOTICE_PAGE).run();
  return {};
}
async function setNotice(env: Env, who: Who, body: Body, site: URL) {
  const clean = typedAddress(env, body, site);
  await env.DB.batch([await putSecret(env, who.hub.id, HUB_OWNER, NOTICE, clean.address),
    env.DB.prepare('INSERT INTO notices (hub, host) VALUES (?, ?) ON CONFLICT (hub) DO UPDATE SET host = excluded.host, result = NULL, wanted = 0, retry = 0').bind(who.hub.id, clean.host)]);
  return {};
}
async function dropNotice(env: Env, who: Who) {
  await env.DB.batch([env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, NOTICE), env.DB.prepare('DELETE FROM notices WHERE hub = ?').bind(who.hub.id)]);
  return {};
}
/* The address the hub's notifications go to (failover.ts, Servers: Switched servers, Needs a look; needs.ts, Needs a look): under the same rules as
   the address above, kept in the vault by hub (an ntfy topic is a capability, so it is never logged), sent back only to the manager's own
   session. Proved before it is kept: Send a code (notifyCode) sends a six-digit code there and nothing else, and answers a stamp of it, the
   address and its time (CODE_FOR); nothing is kept meanwhile, here or in the page beyond its own state. The code typed back with the stamp
   turns notifications on (setNotify). Wrong codes count as wrong guesses (eight in ten minutes, by hub); codes sent, a few in ten minutes.
   Send a test sends one line, and says how it went. An address kept before this asked for a code keeps working as it is. */
const CODE_FOR = 900, CODES = 5;
const codeStamp = (env: Env, hub: string, address: string, code: string, until: number) => stamp(env, `notify-code:${hub}:${until}:${code}:${address}`);
async function notifyCode(env: Env, who: Who, body: Body, site: URL) {
  const clean = typedAddress(env, body, site), brake: [string, number][] = [[`notify-code:${who.hub.id}`, CODES]];
  if (await blocked(env, brake)) bad(429, 'Too many codes sent. Wait ten minutes.');
  await failed(env, brake);
  const code = newPin(), until = now() + CODE_FOR;
  const result = await sendTo(env, clean.address, 'code', `Your hub’s code is ${code}. Type it on the hub’s page to turn notifications on.`);
  if (result !== 'ok') bad(400, result === 'none' ? 'Nothing answered at that address. Check it and send again.' : `That address refused the code (${result}). Check it and send again.`);
  return {proof: `${until}.${await codeStamp(env, who.hub.id, clean.address, code, until)}`};
}
async function setNotify(env: Env, who: Who, body: Body, site: URL) {
  const clean = typedAddress(env, body, site), key: [string, number][] = [[`notify:${who.hub.id}`, 8]];
  const [until, made] = String(body.proof ?? '').split('.'), at = Number(until), code = String(body.code ?? '').replace(/\s/g, '');
  if (!made || !Number.isInteger(at)) bad(400, 'Send a code there first.');
  if (at <= now()) bad(400, 'That code is too old. Send a new one.');
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  if (!/^\d{6}$/.test(code) || !await same(made, await codeStamp(env, who.hub.id, clean.address, code, at))) {await failed(env, key); bad(400, 'That code isn’t right. Check it, or send a new one.');}
  await env.DB.batch([await putSecret(env, who.hub.id, HUB_OWNER, NOTIFY, clean.address), env.DB.prepare("UPDATE rows_cache SET items = json_remove(items, '$.sent') WHERE hub = ? AND person = ? AND kind = ? AND json_valid(items)").bind(who.hub.id, HUB_OWNER, FAILOVER)]);
  return {};
}
async function dropNotify(env: Env, who: Who) {
  await env.DB.batch([env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, NOTIFY), env.DB.prepare("UPDATE rows_cache SET items = json_remove(items, '$.sent') WHERE hub = ? AND person = ? AND kind = ? AND json_valid(items)").bind(who.hub.id, HUB_OWNER, FAILOVER)]);
  return {};
}
async function testNotify(env: Env, who: Who) {
  const result = await sendAddress(env, who.hub.id, 'test', 'A test from your hub. Its notifications come here.');
  if (result === 'off') bad(400, 'Paste the address first.');
  // (Its answer is the address's latest, as any line's: failover.ts, sentKept, as it is sent.)
  return {result};
}
/* The hub's SubSource key (native.ts, SUBSOURCE; learned:D-SS-1), under Hub, Sources: kept in the vault, never sent back, never logged. It is
   not checked with SubSource, which would spend one of the hub's daily lookups and send the key one place more; AIOStreams' preset takes
   it as given. Each Streams server the hub lists is asked first whether it offers SubSource (its status, one call each): one that does
   not, or does not answer, has SubSource noted among what it does not offer (`missing`), so the hub leaves it out there and says so on
   the Servers card. The one in use not answering saves nothing. */
async function subsourceKey(env: Env, who: Who, body: Body) {
  const key = text(body.key, 200, 'Key').trim() || bad(400, 'Paste the key');
  if (!/^[\x21-\x7e]{8,200}$/.test(key)) bad(400, 'That doesn’t look like a SubSource API key. Copy it from the API tab of your SubSource account.');
  const data = JSON.parse(who.hub.data) as HubData, up = hosted(env, data).UP_ORIGIN;
  const offers = async (url: string) => {const presets = (await asked(`${url}/api/v1/status`))?.data?.settings?.presets; return Array.isArray(presets) ? presets.some(item => item?.ID === SUBSOURCE && !item.DISABLED) : null;};
  const here = up ? await offers(up) : null;
  if (here === null) bad(502, 'Your AIOStreams server didn’t answer, so the key wasn’t saved. Try again in a moment.');
  const noted = (missing: string[] = [], offered: boolean) => offered ? missing.filter(id => id !== SUBSOURCE) : [...missing.filter(id => id !== SUBSOURCE), SUBSOURCE];
  const also = await Promise.all((data.streamsAlso ?? []).map(async one => ({...one, missing: noted(one.missing, !!await offers(one.url))})));
  const next: HubData = {...data, missing: noted(data.missing, !!here), ...(also.length ? {streamsAlso: also} : {})};
  await env.DB.batch([await putSecret(env, who.hub.id, HUB_OWNER, 'key:subsource', key), env.DB.prepare('UPDATE hubs SET data = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), who.hub.id)]);
  forgetHub(who.hub.code);
  return here ? {} : {warning: 'Saved. Your AIOStreams server doesn’t offer SubSource, so it’s left out.'};
}
async function dropKey(env: Env, who: Who, name: string) {
  await env.DB.prepare('DELETE FROM secrets WHERE hub = ? AND owner = ? AND kind = ?').bind(who.hub.id, HUB_OWNER, `key:${name}`).run();
  return {};
}
/* Deletes the hub and everything in it, here and on the streaming server. The password is asked for again: there is no undo. */
/* Advanced: the way into the hub's own setups on AIOStreams and AIOMetadata, for the manager only and only after their password
   again. These are the real keys to those setups, so they are handed over one deliberate time and never ride in page data. */
async function advanced(request: Request, site: Env, who: Who, body: Body) {
  const key = guesses(request, `site:${who.account!.username}`), stored = await site.DB.prepare('SELECT pass FROM accounts WHERE id = ?').bind(who.account!.id).first<{pass: string}>();
  if (await blocked(site, key)) bad(429, 'Too many tries. Wait ten minutes.');
  if (!await checkPassword(String(body.password ?? ''), stored!.pass)) {await failed(site, key); bad(403, 'That is not your password');}
  const env = hosted(site, JSON.parse(who.hub.data) as HubData);
  const players = await getSecret<{uuid: string; password: string; at?: string}>(env, who.hub.id, HUB_OWNER, 'players'), home = await getSecret<{uuid: string; password: string; at?: string}>(env, who.hub.id, HUB_OWNER, 'catalogs');
  // AIOStreams opens a setup already signed in from the address Stremio's own Configure button uses; it needs the password in AIOStreams' sealed form.
  const up = players?.at ?? env.UP_ORIGIN, sealed = players ? await fetch(`${up}/api/v1/user`, {headers: {authorization: `Basic ${btoa(`${players.uuid}:${players.password}`)}`, accept: 'application/json', 'user-agent': 'AIOHub/1.0'}}).then(r => r.ok ? r.json() as Promise<{data?: {encryptedPassword?: string}}> : null, () => null).then(j => j?.data?.encryptedPassword) : undefined;
  return {
    aiostreams: players ? {open: sealed ? `${up}/stremio/${players.uuid}/${encodeURIComponent(sealed)}/configure` : `${up}/stremio/configure`, id: players.uuid, password: players.password} : null,
    aiometadata: home ? {open: `${home.at ?? env.AIOM_ORIGIN}/stremio/${home.uuid}/configure`, id: home.uuid, password: home.password} : null,
    // The separate AIOMetadata setups a group or a person has while their Home, looks or accounts differ from the shared one.
    own: await ownDoors(env, who.hub.id, (JSON.parse(who.hub.data) as HubData).order),
  };
}
/* Every person's own setup, joined or not: whoever runs the hub keeps it working, and can see it, their MDBList key in it included
   (PRIVACY.md says so; each person sees their own). One whose person is gone is left out: removing someone deletes their setup on
   AIOMetadata in a while (native.ts), and nothing of theirs is handed out meanwhile. In the one order every page has (src/data.ts,
   peopleInOrder: learned:D-PE-6): the groups' as the manager put the groups (`order`, the hub's), the people's by their group in that
   order, A to Z within it. */
async function ownDoors(env: Env, hub: string, order: string[] | undefined) {
  const [found, groups] = await env.DB.batch([env.DB.prepare("SELECT s.owner, s.kind, coalesce(p.name, g.name) AS name, p.id AS person, p.grp FROM secrets s LEFT JOIN people p ON p.hub = s.hub AND p.id = s.owner LEFT JOIN groups g ON g.hub = s.hub AND s.owner = '#g:' || g.id WHERE s.hub = ? AND s.kind IN ('catalogs', 'aiom') AND s.owner != ?").bind(hub, HUB_OWNER),
    env.DB.prepare('SELECT id FROM groups WHERE hub = ? ORDER BY created, id').bind(hub)]);
  type Owner = {owner: string; name: string | null; kind: string; person: string | null; grp: string | null};
  const owners = peopleInOrder((found.results as Owner[]).map(row => ({...row, id: row.owner, name: row.name ?? ''})), groupsInOrder(groups.results as {id: string}[], order), row => row.owner.startsWith('#g:') ? row.owner.slice(3) : row.grp ?? '');
  const doors = [];
  for (const row of owners) {
    const group = row.owner.startsWith('#g:'), player = row.kind === 'aiom';
    if (!group && !row.person) continue;
    const made = await getSecret<{uuid: string; password: string; at?: string}>(env, hub, row.owner, row.kind);
    if (made) doors.push({name: row.name || 'A group removed', group, player, open: `${made.at ?? env.AIOM_ORIGIN}/stremio/${made.uuid}/configure`, id: made.uuid, password: made.password});
  }
  return doors;
}
/* Activity's sittings (GET /api/activity), as the page reads them, for the manager (`person` unset: everyone, with `used` on a paused player
   still using up requests) or a person (theirs). Read for Needs a look's notifications too (needs.ts), so its paused players are the
   page's. */
async function sittingsOf(env: Env, hub: string, person: string | undefined, time: number, to = time, whose: Whose = person ? {people: [person], groups: []} : null, often = false) {
  const folded = await readSittings(env, hub, time, to, whose);
  type Row = (typeof folded)[number];
  // One an app ticked as watched is never left out as brief: the app said it was finished (owner, 11 Dec), and the page says so.
  const kept = folded.sort((a, b) => b.updated - a.updated).filter(row => shownNow(row, time));
  // `over` and `reached` go only with a title known to run longer than listed (front.ts, note): how far any report of it got,
  // and how far it had been reached before this sitting began. The page draws and words such a sitting by those.
  // The parts played are kept as the reports went (front.ts, watched). For a title not known to run longer than listed they are
  // shown up to the listed length and no further; one known to (`over`) is shown whole, its first long sitting too.
  // (One with nothing left inside the listed length keeps an empty part there, so the page still knows parts are kept for it.)
  const shown = (parts: string | null, length: number) => !parts || !(length > 0) ? parts : parts.split(' ').flatMap(part => {
    const [a, b] = part.split('-').map(Number);
    return !(b > a) ? [part] : a >= length ? [] : [`${a}-${Math.min(b, length)}`];
  }).join(' ') || `${length}-${length}`;
  // `used`, for the manager: a paused player still using up the day's requests (Needs a look), and how many it has used in this
  // pause (front.ts, note). Said from USED_FROM, and only while it still reports often: OFTEN of them in the last quarter hour
  // or so (one a minute gives 15, one every ten seconds 90), and heard within it. A sleeping Mac wakes to report once every 16
  // or 17 minutes: one a wake, so it stops being said at its first.
  // `often` (asked by needsNow alone, never Activity's page): the reports of every paused player reporting that often, with no USED_FROM,
  // for its person's own notification, which weighs them against what is left of their daily limit (members.ts, `paused`); with since
  // when it has been at that spot (`rest`): its pause's start. And the same for a player saying it plays from one spot that often
  // (`stuck`: front.ts, `still`, from when a note first found it there): left as a paused one is (owner, 25 Dec: learned:D-NT-2).
  const USED_FROM = 1000, OFTEN = 10, reporting = (row: Row) => !!row.playing && !!row.paused && time - row.updated < 900 && row.pace >= OFTEN, using = (row: Row) => !person && reporting(row) && row.reports >= USED_FROM;
  const stuck = (row: Row) => !!row.playing && !row.paused && row.still > 0 && time - row.updated < 900 && row.pace >= OFTEN;
  const left = (row: Row) => !often ? {} : reporting(row) ? {often: row.reports, rest: Number(row.since) || 0} : stuck(row) ? {often: row.reports, rest: row.still, stuck: 1 as const} : {};
  // Watched together (front.ts, shared; learned:D-WT-1): a sitting counted in a session says which shared play it was (`together`, the same
  // for each person's sitting of it) and who it was with (`with`: everyone it counted for, the session's starter first, then whoever
  // played it, then the rest), and, where it was counted for this person rather than played by them, `counted` (their Not me). One that
  // carries on their own play of the title (front.ts, shared: on their own device, not the one it played on) is theirs too: no Not me.
  type Shared = {together: string | null; lead: string | null; lead_started: number | null};
  const sessions = [...new Set(kept.map(row => (row as Row & Shared).together).filter((id): id is string => !!id))], withOf = new Map<string, string[]>(), starters = new Map<string, string>(), playedOn = new Map<string, string>(), asks = new Set<string>();
  if (sessions.length) {
    // (`+t.hub`: by the sessions' own index, never every one of the hub's.)
    const links = await env.DB.prepare(`SELECT t.person, t.together, t.lead, t.item, t.lead_started, g.starter, g.why, CASE WHEN t.person = t.lead THEN (SELECT x.device FROM sittings x WHERE x.hub = t.hub AND x.person = t.person AND x.item = t.item AND x.started = t.started) END AS device
      FROM together_plays t JOIN together g ON g.id = t.together WHERE +t.hub = ?1 AND t.together IN (SELECT value FROM json_each(?2))`).bind(hub, JSON.stringify(sessions))
      .all<{person: string; together: string; lead: string; item: string; lead_started: number; starter: string; why: string | null; device: string | null}>();
    for (const link of links.results) {const key = `${link.together}/${link.lead}/${link.item}/${link.lead_started}`; withOf.set(key, [...(withOf.get(key) ?? []), link.person]); starters.set(link.together, link.starter); if (link.device !== null) playedOn.set(key, link.device); if (link.why === 'with') asks.add(link.together);}
  }
  // Watched with (together.ts; learned:D-WT-2): on the asker's own entry, who is still asked (`asked`: "waiting on Ben"); once someone says
  // yes they are in `with` as anyone watched with is, and a No or an ask run out is never said. And on a member's own page, each entry of
  // theirs Watched with… can be asked of (`askable`): played or ticked by them, finished or marked as watched, and in no watch session;
  // with the entry as its ask says it (`asking`: "Severance, Season 1" for episodes ticked in one go, together.ts, burstOf).
  const waiting = await waitingOn(env, hub, [...new Set(kept.filter(row => (row as Row & Shared).lead === row.person && asks.has((row as Row & Shared).together ?? '')).map(row => (row as Row & Shared).together!))], time);
  const askedOf = (row: Row & Shared) => row.together && row.lead === row.person && waiting.has(row.together) ? {asked: waiting.get(row.together)!} : {};
  const askable = (row: Row & Shared & {over: number; reached: number}) => !!person && row.person === person && !row.undone && (!row.together || (asks.has(row.together) && row.lead === row.person))
    && finishedIn(row) ? {askable: 1 as const, asking: groupSaid(entryLines(row))} : {};
  // (Its entry: the sittings of its record, or the burst of ticks it is in among their own not in one yet.)
  const loose = kept.filter(row => !!person && row.person === person && !row.undone && !(row as Row & Shared).together) as (Row & Shared & {title: string; detail: string})[];
  const entryLines = (row: Row & Shared) => row.together ? kept.filter(one => one.person === row.person && (one as Row & Shared).together === row.together && !one.undone) as (Row & {title: string; detail: string})[] : burstOf(loose, row as Row & Shared & {title: string; detail: string});
  const sharedOf = (row: Row & Shared) => {
    if (!row.together || !row.lead) return {};
    const key = `${row.together}/${row.lead}/${row.item}/${row.lead_started}`, starter = starters.get(row.together) ?? '', people = [...new Set(withOf.get(key) ?? [row.person])], rank = (id: string) => id === starter ? 0 : id === row.lead ? 1 : 2;
    // (A play left counted for nobody else, its one counted sitting given way to their own, is no shared play.)
    if (people.length < 2) return {};
    const counted = row.lead !== row.person && (!playedOn.has(key) || playedOn.get(key) === row.device);
    return {together: key, with: people.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)), ...(counted ? {counted: 1} : {})};
  };
  // For a sitting still on (heard in the last PAUSED_HEARD): every report its app sent in it (`sent`, front.ts, note), and, saying it plays
  // from one spot, since when it has been there (`still`); its lead's rate and whether it is left (src/data.ts, leadOf; learned:D-CO-7).
  const lead = (row: Row) => time - row.updated < PAUSED_HEARD ? {...(row.sent ? {sent: row.sent} : {}), ...(row.playing && !row.paused && row.still && row.still < row.updated ? {still: row.still} : {})} : {};
  return kept.map(row => {const {over, reached, undone, reports, sent: _sent, pace: _, cut: _cut, still: _still, version, source, subtitles, trail, carried, together: __, lead: ___, lead_started: ____, ...bare} = row as typeof row & {over: number; reached: number; version: string | null; source: string | null; subtitles: string | null; trail: Trail; carried: number} & Shared, moments = momentsOf(trail), whole = {...bare, ...(carried ? {carried: 1} : {}), ...(version ? {version} : {}), ...(source ? {source} : {}), ...(subtitles ? {subtitles} : {}), ...(moments.length ? {moments} : {}), ...sharedOf(row as Row & Shared), ...askedOf(row as Row & Shared), ...askable(row as Row & Shared & {over: number; reached: number})}, rest = {...whole, ...lead(row), ...(using(row) ? {used: reports} : {}), ...left(row)}; return undone ? {...rest, undone: 1} : over ? {...rest, over, reached} : {...rest, parts: shown(rest.parts, rest.duration)};});
}
/* ---------- backups (backup.ts) ---------- */
/* A backup is begun with the manager's password again, as Advanced is: it holds the hub's keys and everyone's app passwords. It answers
   what it starts with and a stamp for its pages (GET /api/backup/<table>), each read on its own; the page seals the file. When the last
   one was begun is kept, for General to say. */
async function startBackup(request: Request, env: Env, who: Who, body: Body, url: URL) {
  const key = guesses(request, `site:${who.account!.username}`), stored = await env.DB.prepare('SELECT pass FROM accounts WHERE id = ?').bind(who.account!.id).first<{pass: string}>();
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  if (!await checkPassword(String(body.password ?? ''), stored!.pass)) {await failed(env, key); bad(403, 'That is not your password');}
  await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, '#hub', 'backup', ?, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at").bind(who.hub.id, now()).run();
  return {format: FORMAT, version: VERSION, tables: BACKUP_TABLES, stamp: await stampFor(env, 'backup', who.hub.id), ...await backupHeader(env, who.hub, url.origin)};
}
/* A restore, in steps: begun (the setup code, if the site has one, as for a new hub; anything a restore broken off left of this hub is
   cleared), each page of the file put back, then the hub itself with the manager's new password, signed in. Only while this copy has no
   hub at all, every step. */
async function restore(request: Request, env: Env, step: string, body: Body): Promise<{answer: unknown; account?: string}> {
  if (await hubCount(env) > 0) bad(403, 'This site already has a hub. A backup goes only into a copy of the site with none yet.');
  const given = (body.hub && typeof body.hub === 'object' ? body.hub : {}) as Record<string, unknown>, unread = () => bad(400, 'That backup is not one this site can read');
  const id = /^[0-9a-f]{32}$/.test(String(given.id)) ? String(given.id) : unread(), code = /^[a-z0-9]{3,16}$/.test(String(given.code)) ? String(given.code) : unread();
  if (!step) {
    if (!(Number(body.version) <= VERSION)) bad(400, 'That backup was made by a newer version of AIOHub. Update this site first.');
    const key = guesses(request, 'claim');
    if (env.CLAIM_CODE) {
      if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
      if (!await same(String(body.code ?? ''), env.CLAIM_CODE)) {await failed(env, key); bad(403, 'That setup code is not right');}
    }
    await env.DB.batch(unrestored(env, id));
    return {answer: {stamp: await stampFor(env, 'restore', id, now() + 3600)}};
  }
  if (!await stamped(env, 'restore', id, body.stamp)) bad(403, 'That took too long. Start the restore again.');
  if (step !== 'done') return {answer: await restorePage(env, id, step, body)};
  const account = newId(), pass = await hashPassword(cleanPassword(body.password));
  await env.DB.batch(await restoreHub(env, {id, code, data: String(given.data ?? '{}'), server: String(given.server ?? ''), theme: String(given.theme ?? ''), accent: String(given.accent ?? '')}, account, pass)).catch(() => bad(409, 'That did not work. Try again.'));
  const [counts] = await env.DB.batch([env.DB.prepare('SELECT (SELECT count(*) FROM groups WHERE hub = ?1) AS groups, (SELECT count(*) FROM people WHERE hub = ?1) AS people, (SELECT count(*) FROM people WHERE hub = ?1 AND joined = 1) AS joined, (SELECT count(*) FROM plays WHERE hub = ?1) AS plays').bind(id)]);
  return {answer: {code, ...counts.results[0] as Record<string, number>}, account};
}
async function removeHub(request: Request, env: Env, who: Who, body: Body) {
  const key = guesses(request, `site:${who.account!.username}`), stored = await env.DB.prepare('SELECT pass FROM accounts WHERE id = ?').bind(who.account!.id).first<{pass: string}>();
  if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
  if (!await checkPassword(String(body.password ?? ''), stored!.pass)) {await failed(env, key); bad(403, 'That is not your password');}
  // Every setup the hub has is removed from its server first. One whose server does not confirm (it may be down for good) is said, once,
  // with where it is; "Delete anyway" (anyway) then deletes the hub all the same, and those stay on that server.
  const stays = await removePlayers(env, who.hub);
  if (stays.length && body.anyway !== true) bad(409, `${stays.map(one => `${one.count === 1 ? 'One setup' : `${one.count} setups`} on ${one.host}`).join(' and ')} could not be removed: the server did not confirm. Nothing else was deleted. Try again, or delete anyway and leave ${stays.reduce((all, one) => all + one.count, 0) === 1 ? 'it' : 'them'} there.`);
  const hub = who.hub.id;
  await env.DB.batch([...['devices', 'plays', 'sittings', 'subtitles', 'starts', 'fetches', 'watchlist_taps', 'heard_fields', 'quick', 'secrets', 'rows_keys', 'trakt_outbox', 'rows_cache', 'drift', 'sync', 'favs', 'hearts', 'drops', 'sent', 'level', 'foryou', 'foryou_sync', 'pick_days', 'shown_lists', 'shown', 'opens', 'credits', 'row_days', 'notices', 'person_passkeys', 'pushes', 'notes_sent', 'requests_people', 'server_minutes', 'server_trouble', 'server_people', 'stream_counts', 'source_counts', 'open_counts', 'shared_lists', 'kept', 'kept_people', 'server_history', 'answers', 'together', 'together_people', 'together_plays', 'clips', 'circles', 'circle_members', 'circle_managers', 'circle_invites', 'circle_links', 'circle_gates', 'circle_seen', 'person_pins', 'addon_checks', 'versions', 'id_moves', 'people', 'groups', 'ops', 'passkey_challenges'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ?`).bind(hub)), env.DB.prepare('DELETE FROM sessions WHERE hub = ? OR account = ?').bind(hub, who.account!.id),
    env.DB.prepare("DELETE FROM passkey_challenges WHERE hub = '' AND owner = ?").bind(who.account!.id),
    // Each Home's order and each day of starts (migration 0127).
    ...['home_days', 'start_days'].map(table => env.DB.prepare(`DELETE FROM ${table} WHERE hub = ?`).bind(hub)),
    env.DB.prepare('DELETE FROM hubs WHERE id = ?').bind(hub), env.DB.prepare('DELETE FROM passkeys WHERE account = ?').bind(who.account!.id), env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(who.account!.id)]);
  // Player apps stop reaching it at once, not when this copy of the Worker next looks the hub up.
  forgetHub(who.hub.code);
  return {stays};
}

/* A change to one person's accounts that changes their rows (Trakt connected or removed, an MDBList key saved or removed): the hub's setups are flagged to be saved again (foryou.ts, flag) before it is answered. A page that is
   open saves them at once, as ever (POST /api/sync), and lets the flag go. With no page, the hub does it itself a few seconds
   on (PUSH_AFTER, within the same request's time), if the flag is still there: no cron run needed. The setups are saved as one
   piece of work for the hub (native.ts), which writes only a setup that changed, so this is that person's alone; within a few
   calls (PUSH), the rest left to the cron (foryou.ts, resend), as is everything when other work on the setups is under way. */
const PUSHED = /^(scrobble(\/link)?|mdblist(\/key)?)$/, PUSH = 16, PUSH_AFTER = 4000;
async function pushed(env: Env, hub: string, origin: string, at: number) {
  await new Promise(done => setTimeout(done, TESTING(env) && Number(env.PUSH_AFTER) || PUSH_AFTER));
  // (The flag as it is before the setups are read: one made again while they are saved moves on (foryou.ts, flag), and stays.)
  const row = await env.DB.prepare('SELECT h.id, h.data, s.at FROM foryou_sync s JOIN hubs h ON h.id = s.hub WHERE s.hub = ?').bind(hub).first<{id: string; data: string; at: number}>();
  if (!row) return;
  const got = await syncInTurn(env, row, origin, PUSH).catch(() => null);
  await homeChanged(env, hub, got);
  if (got?.state === 'ok' && !got.more) await env.DB.batch([env.DB.prepare('DELETE FROM foryou_sync WHERE hub = ? AND at <= ?').bind(hub, row.at), unrested(env, hub)]);
}
/* A sign-in renewed as it was used (whoIs): its cookie, sent again with the answer, lasts MONTH from now too. */
const renewed = new WeakMap<Request, {name: string; token: string}>();
/* The hub's maintenance switch (down.ts), by its manager alone: scripts/down.mjs asks it. GET: until when the hub is down (0 when up),
   and `running`, how long a background run under way can still hold its lease (0 when none: down.ts). POST {on: true} turns it on for
   DOWN_FOR from now (again, to keep it on longer), {on: false} off. This copy forgets what it held of the hub at once; other running
   copies read the hub again within a minute. */
export async function downAction(env: Env, who: Who, method: string, body: Record<string, unknown>) {
  if (!who.account || who.person) bad(403, 'Only the manager can turn it down.');
  const hub = who.hub.id;
  if (method === 'POST') {
    if (typeof body.on !== 'boolean') bad(400, 'Say on: true or on: false.');
    await env.DB.prepare('UPDATE hubs SET down = ? WHERE id = ?').bind(body.on ? now() + DOWN_FOR : 0, hub).run();
    forgetSeats(hub); forgetTallies(); forgetHub(who.hub.code);
  } else if (method !== 'GET') bad(405, 'Not allowed');
  const at = now(), [down, lease] = await env.DB.batch([env.DB.prepare('SELECT down FROM hubs WHERE id = ?').bind(hub), env.DB.prepare("SELECT until FROM runs WHERE job = 'cron'")]);
  const until = (down.results[0] as {down: number | null} | undefined)?.down ?? 0, held = (lease.results[0] as {until: number | null} | undefined)?.until ?? 0;
  return {down: isDown(until, at) ? until : 0, running: Math.max(0, held - at)};
}
export async function api(request: Request, env: Env, url: URL, ctx?: ExecutionContext): Promise<Response> {
  const answer = await routed(request, env, url, ctx), again = renewed.get(request);
  // (Not over an answer that sets that cookie itself: a sign-in or sign-out has the last word.)
  if (!again || (answer.headers.get('set-cookie') ?? '').includes(`${again.name}=`)) return answer;
  const out = new Response(answer.body, answer); out.headers.append('set-cookie', cookie(again.token, MONTH, again.name)['set-cookie']);
  return out;
}
async function routed(request: Request, env: Env, url: URL, ctx?: ExecutionContext): Promise<Response> {
  // What this request's work after the answer logs says which kind of request it came with (util.ts, routeOf).
  const logged = (what: string, work: Promise<unknown>) => loggedOn(what, work, url.pathname);
  try {
    const path = url.pathname.slice(5).split('/').map(decodeURIComponent), [first, second, third, fourth] = path, method = request.method;
    // Anything that changes something must come from this site's own pages.
    if (method !== 'GET' && request.headers.get('origin') !== url.origin) bad(403, 'Not allowed');
    // (A history file brought in goes on to their own setup as it came, never read here: brought.ts.)
    const raw = method === 'POST' && first === 'people' && !!second && third === 'import' && !fourth;
    const body = method === 'GET' || method === 'DELETE' || raw ? {} : await request.json().catch(() => bad(400, 'Not valid')) as Body;
    if (!body || typeof body !== 'object') bad(400, 'Not valid');
    if (first === 'open' && method === 'GET') {
      const signup = await hubCount(env) < Number(env.MAX_HUBS ?? 1), hub = newCode();
      // The setup code is asked only on the way in: with sign-up closed there is nothing to ask it for.
      return reply({signup, code: signup && !!env.CLAIM_CODE, ...(signup ? {hub, proof: await stamp(env, `hub:${hub}`)} : {})});
    }
    if (first === 'signup' && method === 'POST') return await signUp(request, env, body);
    if (first === 'signin' && method === 'POST') return await signIn(request, env, body);
    if (first === 'passkey' && method === 'GET') return reply(await challenge(env));
    if (first === 'passkey' && method === 'POST') {
      const key = guesses(request, 'passkey').slice(1);
      if (await blocked(env, key)) bad(429, 'Too many tries. Wait ten minutes.');
      // One button for everyone: a manager's passkey or a person's. Who is signed in comes only from the row whose key checked the
      // signature (never from anything the page sent), and a person's only while they are still in the hub and have joined.
      const id = String(body.id ?? ''), [managers, persons] = await env.DB.batch([
        env.DB.prepare('SELECT account, key, alg FROM passkeys WHERE id = ?').bind(id),
        env.DB.prepare('SELECT k.hub, k.person, k.key, k.alg, p.invite FROM person_passkeys k JOIN people p ON p.hub = k.hub AND p.id = k.person AND p.joined = 1 WHERE k.id = ?').bind(id),
      ]);
      const held = (managers.results[0] ?? persons.results[0]) as {account?: string; hub?: string; person?: string; invite?: string; key: string; alg: number} | undefined;
      const count = held ? await signed(env, url.origin, body, held.key, held.alg) : null;
      if (count === null) {await failed(env, key); bad(403, 'That passkey is not one this site knows');}
      // Its challenge is good once (firstUse), and its count must go up from the last sign-in's once it has been above 0: one that
      // doesn't may be a copy of the passkey signing beside the real one (WebAuthn's signCount). Many passkeys always say 0, which
      // stays 0 and is taken. Both are said only to whoever just signed with it.
      const table = held!.account ? 'passkeys' : 'person_passkeys';
      if (!await firstUse(env, held!.account ? {hub: '', owner: held!.account} : {hub: held!.hub!, owner: held!.person!}, body.challenge)) {await failed(env, key); bad(403, 'That sign-in was already used. Try again.');}
      if (!(await env.DB.prepare(`UPDATE ${table} SET signs = ?2 WHERE id = ?1 AND (signs = 0 OR signs < ?2)`).bind(id, count).run()).meta.changes) {await failed(env, key); bad(403, 'This passkey could not be trusted this time. Sign in with your password, then remove the passkey and add it again.');}
      // On someone's invite link (the page sends its token), only that person's passkey opens it. Said only to whoever just
      // proved they hold the passkey, so it tells nobody else anything.
      if (body.token !== undefined && (!held!.person || held!.invite !== await sha(String(body.token)))) bad(403, 'That passkey belongs to someone else. Pick your own, or type your password.');
      // On their link with their manager signed in in this browser: held beside the manager's, as a password there is (signedIn).
      if (body.token !== undefined) return await signedIn(request, env, await hereOf(request, env, await whoIs(request, env)), held!.hub!, held!.person!);
      return reply({who: held!.account ? '' : held!.person!}, 200, await startSession(env, request, held!.account ? {account: held!.account} : {hub: held!.hub!, person: held!.person!}));
    }
    // Back from Trakt's sign-in: straight on to the page, which finishes it (see Trakt in pages.tsx). The code is single-use and
    // worthless without the proof the page kept, and it travels in the fragment, which browsers never send anywhere.
    if (first === 'trakt' && path[1] === 'callback' && method === 'GET') {
      const back = new URLSearchParams(); for (const name of ['code', 'state', 'error']) {const value = url.searchParams.get(name); if (value) back.set(name, value.slice(0, 4000));}
      return new Response(null, {status: 302, headers: {location: `/#/trakt?${back}`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer'}});
    }
    // A person's Trakt rows, read by their AIOMetadata setup. The token in the address is the only key (see rows.ts).
    // Counted as the hub's whose rows they are, under AIOMetadata, which reads them (requests.ts): never as no hub's.
    if (first === 'rows' && method === 'GET') return await rows(env, path.slice(1), request.headers.get('x-test-ago'), hub => countAs(request, hub, 'AIOMetadata'), work => ctx?.waitUntil(work));
    // Starting a copy with no hub from a backup (backup.ts): behind the same setup code a new hub needs, and only into an empty copy.
    if (first === 'restore' && method === 'POST') {const got = await restore(request, env, second ?? '', body); return reply(got.answer, 200, got.account ? await startSession(env, request, {account: got.account}) : {});}
    const who = await whoIs(request, env);
    // The hub's maintenance switch on (down.ts): everything of the hub's waits, said as "back in a minute" (src/App.tsx), but the
    // manager's own switch (/api/hub/down), which turns it on and off. Read with the hub row whoIs reads already.
    if (who && isDown(who.hub.down) && !(first === 'hub' && second === 'down' && who.account && !who.person)) return downAnswer(false);
    // The web app manifest (index.html): named after the hub whoever is signed in here belongs to, else the site's own name; added to a
    // Home Screen or installed, it opens on its own. Nothing else is in it.
    if (first === 'manifest' && method === 'GET') {
      const name = (who ? (JSON.parse(who.hub.data) as HubData).serverName?.trim() : '') || 'AIOHub';
      return new Response(JSON.stringify({id: '/', name, short_name: name.slice(0, 12), start_url: '/', scope: '/', display: 'standalone', background_color: '#0d0e12', theme_color: '#0d0e12',
        icons: [{src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png'}, {src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml'}]}), {headers: {'content-type': 'application/manifest+json', 'cache-control': 'private, max-age=3600'}});
    }
    // A request counted for the hub's daily budget (requests.ts) is the signed-in hub's; its app stays this site.
    if (who) countAs(request, who.hub.id);
    if (first === 'join' && method === 'POST') return await join(request, env, body, who);
    if (first === 'quick' && method === 'POST') return reply(await tvAs(request, env, body));
    if (first === 'signout' && method === 'POST') {
      // From a person's sign-in held beside the manager's: only that person's session ends; the manager stays signed in.
      if (who?.manager?.beside) {await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(who.session).run(); return reply({}, 200, cookie('', 0, AS + who.person));}
      // Otherwise this browser signs out altogether, with any person's view it was holding.
      const held = heldOf(request), ends = [who?.session ?? '', who?.manager?.session ?? '', ...await Promise.all(held.map(h => sha(h.token)))];
      await env.DB.batch(ends.map(id => env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id)));
      const out = reply({}, 200, cookie('', 0));
      for (const h of held) out.headers.append('set-cookie', cookie('', 0, AS + h.person)['set-cookie']);
      return out;
    }
    if (!who) return reply({message: 'Sign in first'}, 401);
    // A custom source added by its manifest link: read its name and description here so the page's CSP and a host without CORS
    // cannot block it. The row shows the description, while Remove already says it was added by link. `configurable`: the manifest
    // says it has a page of its own to change its setup (behaviorHints.configurable), so the row offers Configure (src/settings.tsx).
    // The link comes in the body (POST) alone: an install link can hold the addon's setup and keys, and an address asked for is
    // logged with the request, a body never.
    if (first === 'addon-name' && method === 'POST') {
      const target = packManifest(body.url) ?? bad(400, 'That is not a manifest.json address');
      if (!/\/manifest\.json(?:\?|$)/.test(target)) bad(400, 'That is not a manifest.json address');
      // (ADDONS_VIA: the test run's stand-in for every addon host, read only there.)
      const where = TESTING(env) && env.ADDONS_VIA ? (at => `${env.ADDONS_VIA}/${at.host}${at.pathname}${at.search}`)(new URL(target)) : target;
      const res = await fetch(where, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(8000)}).catch(() => null);
      if (!res?.ok) return reply({name: '', description: '', configurable: false});
      const manifest = await res.json().catch(() => null) as {name?: unknown; description?: unknown; behaviorHints?: {configurable?: unknown}} | null;
      const clean = (value: unknown, most: number) => typeof value === 'string' ? value.trim().replace(/[\u0000-\u001f<>]/g, '').slice(0, most) : '';
      return reply({name: clean(manifest?.name, 80), description: clean(manifest?.description, 240), configurable: manifest?.behaviorHints?.configurable === true});
    }
    // Avatar packs (learned:D-PX-2): each manifest is fetched from here, so a stale Home Screen CSP or a pack host without CORS cannot
    // block the Picture sheet; images still come from their own https addresses. /api/avatars/sources is the hub's list, in order;
    // ?url= one of them, as it came, to AVATAR_MANIFEST_MAX bytes, for the page to read and merge (src/avatars.ts): the Worker never
    // parses a manifest, whose 610 KB would take much of a request's CPU. An address not on the list is read for the manager alone,
    // to check it before it is added. With neither, the first source, for a page older than the list. No shared cache: each hub's
    // list can differ.
    if (first === 'avatars' && method === 'GET') {
      const data = JSON.parse(who.hub.data) as HubData, sources = avatarSourcesOf(data);
      if (second === 'sources') return reply({sources});
      const asked = url.searchParams.get('url'), target = asked === null ? sources[0] ?? bad(404, 'This hub has no avatar packs.') : packManifest(asked) ?? bad(400, 'That is not an avatar source address');
      if (!sources.includes(target) && who.person) bad(403, 'Only the manager can try a new avatar source.');
      // (AVATARS_VIA: the test run's stand-in for every pack host, read only there.)
      const where = TESTING(env) && env.AVATARS_VIA ? (at => `${env.AVATARS_VIA}/${at.host}${at.pathname}${at.search}`)(new URL(target)) : target;
      const res = await fetch(where, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, redirect: 'manual', signal: AbortSignal.timeout(10000)}).catch(() => null);
      if (!res) return reply({message: 'Couldn’t reach that avatar source just now.'}, 502);
      if (!res.ok) {await res.body?.cancel().catch(() => null); return reply({message: `That avatar source answered with an error (${res.status}).`}, 502);}
      const body = await capped(res, AVATAR_MANIFEST_MAX).catch(() => undefined);
      if (body === undefined) return reply({message: 'Couldn’t reach that avatar source just now.'}, 502);
      if (!body) return reply({message: `That avatar source is over ${AVATAR_MANIFEST_MAX / 1024 / 1024} MB, more than the hub reads.`}, 502);
      return new Response(body, {status: 200, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store'}});
    }
    // Someone who left the hub (leave): their page says so, and nothing else is answered until whoever runs it brings them back. Signing
    // in and out, above, still go.
    if (who.left && who.person) {if (first === 'state' && method === 'GET') return reply(await leftState(env, {...who, person: who.person}) ?? bad(401, 'Sign in first')); bad(403, LEFT_SAID);}
    // Anyone signed in may ask for the players to be brought in step; what is sent comes only from what the hub has stored.
    if (first === 'lists' && method === 'POST') return reply(await findList(env, who, body));
    // (One piece of work on a hub's setups at a time; done, nothing is left for the hub to send by itself: pushed, above.)
    if (first === 'sync' && method === 'POST') {
      // (The test run may say how many calls a pass may make, x-test-most, to stop a move after any one of them.)
      // (Only the flag as it was before the setups were read goes: one made again meanwhile moves on, foryou.ts, flag, and stays.)
      const at = (await env.DB.prepare('SELECT at FROM foryou_sync WHERE hub = ?').bind(who.hub.id).first<{at: number}>())?.at ?? 0, {changed, others, ...got} = (await syncInTurn(env, who.hub, url.origin, Number(TESTING(env) && request.headers.get('x-test-most')) || 30, true))!;
      // (Nothing can play: nothing more to send until a debrid account is connected or a source added, which flags it again.)
      if ((got.state === 'ok' && !got.more) || got.state === 'nothing-plays') await env.DB.batch([env.DB.prepare('DELETE FROM foryou_sync WHERE hub = ? AND at <= ?').bind(who.hub.id, at), ...(got.state === 'ok' ? [unrested(env, who.hub.id)] : [])]);
      // A change that reached the apps is told to the address the hub's manager set, if any (notice.ts), once the page has its
      // answer. Whether anything was written is the hub's own business, and no part of the answer.
      const told = logged('notice', homeChanged(env, who.hub.id, {...got, changed}));
      if (ctx) ctx.waitUntil(told); else await told;
      // The hub's own Home setup may be on another server now (Use this one now, taken up by this sync): posters' address read again here.
      forgetHub(who.hub.code);
      // What needs the hub's manager (a debrid key to replace, or nothing that can play: native.ts) is said to anyone else as theirs to do: only the
      // manager can open Hub, Sources. The manager's own view, and a person's tab held beside it, get it as it is.
      return reply(who.person && !who.manager?.beside && others ? {...got, message: others} : got);
    }
    // An invited person gets their own rows; the manager can ask for anyone's.
    if (first === 'previews' && method === 'GET') {
      // A group's Home as someone in it starts with comes from the group's own setup (see homes in native.ts), for its manager.
      const group = !who.person ? url.searchParams.get('group') || undefined : undefined;
      const test = TESTING(env) ? {later: Number(request.headers.get('x-test-later')) || 0, settle: Number(request.headers.get('x-test-settle')) || 0} : undefined;
      return reply(await previews(env, who.hub, who.person ?? (group ? undefined : url.searchParams.get('person') || undefined), group, test));
    }
    // The rows the player puts first on a person's Home (Continue Watching, Next Up, Upcoming), as their own server has them now (approws.ts; learned:D-HM-4): a person's
    // own, or, for the manager, anyone's in this hub. Read only when one is opened on the site; nothing is kept.
    if (first === 'firstrows' && method === 'GET') {
      const whose = who.person ?? (url.searchParams.get('person') ?? '').trim().slice(0, 80);
      if (!whose) bad(400, 'Say whose rows.');
      const got = await appRows(env, who.hub.id, whose);
      return got ? reply(got) : bad(404, 'No one in this hub by that id.');
    }
    if (first === 'activity' && method === 'GET') {
      // A week at a time (WEEK, a page's size: everything is kept half a year, front.ts and forget.ts): the week to now, or with
      // `before`, the week to that moment (the page asks for the next as its reader reaches the end, learned:D-AC-1). `older`: the
      // newest moment of anything of theirs before this week, where the next week asked for ends (so weeks with nothing are
      // skipped); none, `oldest`: the earliest moment anything of theirs is kept from, for the page's last line.
      // Whose (learned:D-AC-2): the manager may ask for any people and groups of this hub at once (`show`, "group:<id>,person:<id>"),
      // everyone in any of them once, or, as before, one person's (`person`) or one group's (`group`). An invited person always gets
      // their own, whatever is asked. Each week, `older` and `oldest` are that scope's. Checked in one read, however many are asked.
      const askedPerson = url.searchParams.get('person'), askedGroup = url.searchParams.get('group'), shown = (url.searchParams.get('show') ?? '').split(',').filter(Boolean);
      let whose: Whose = who.person ? {people: [who.person], groups: []} : null;
      if (!who.person && (askedPerson || askedGroup || shown.length)) {
        if (askedPerson && askedGroup && !shown.length) bad(400, 'Ask for a person or a group, not both');
        if (shown.length > 200) bad(400, 'Too many picked');
        const people = new Set(askedPerson ? [askedPerson] : []), groups = new Set(askedGroup ? [askedGroup] : []);
        for (const one of shown) {const at = one.indexOf(':'), kind = one.slice(0, at), id = one.slice(at + 1); if (at < 1 || !id || (kind !== 'person' && kind !== 'group')) bad(400, 'Ask for person:<id> or group:<id>'); (kind === 'person' ? people : groups).add(id);}
        const found = await env.DB.prepare('SELECT (SELECT count(*) FROM people WHERE hub = ?1 AND id IN (SELECT value FROM json_each(?2))) AS people, (SELECT count(*) FROM groups WHERE hub = ?1 AND id IN (SELECT value FROM json_each(?3))) AS groups')
          .bind(who.hub.id, JSON.stringify([...people]), JSON.stringify([...groups])).first<{people: number; groups: number}>();
        if ((found?.people ?? 0) < people.size) bad(404, 'No such person');
        if ((found?.groups ?? 0) < groups.size) bad(404, 'No such group');
        whose = {people: [...people], groups: [...groups]};
      }
      const scoped = !who.person && !!whose;
      const time = now(), asked = Math.floor(Number(url.searchParams.get('before'))), to = asked > 0 && asked < time ? asked : time, from = to - WEEK, upto = to < time ? to : Number.MAX_SAFE_INTEGER;
      const sittings = await sittingsOf(env, who.hub.id, who.person, time, to, whose);
      // A title's file fetched with nothing heard around it (front.ts, fetched) was a download, or a play the app did not report
      // (`unreported`, learned:D-DL-2): rows.ts's interestRule, which For you and Recommended read them by too. Nothing heard: no
      // sitting of theirs with that title, however short, from ten minutes before the fetch to ten after, nor the same device's
      // player opened within a minute of it. One just made waits two minutes (learned:L-DL-08).
      // How far each got (front.ts, fetched; migration 0047). Downloaded: with the file's size known, its furthest read was bounded
      // and reached 95% of it or more. Stopped (`stopped`, in tens of percent; 0 under 5%): it stopped short of that and nothing has
      // been read of it for ten minutes. Anything whose end cannot be seen is a download started (`started`): the size not known,
      // its furthest read open-ended (a single `bytes=0-` read, or the download address asked once, as Streamyfin does, learned:L-DL-06: its
      // cancel throws the file away), or still under way. One from before how far was noted (`furthest` NULL), or before reads
      // were counted (`reads` 0), stays downloaded.
      const DONE = 0.95, QUIET = 600;
      const endOf = (row: {last: number; reads: number; furthest: number | null; open: number; size: number | null}): {started: 1} | {stopped: number} | object => {
        if (row.furthest == null || row.reads === 0) return {};
        if (row.open || !(row.size! > 0)) return {started: 1};
        const share = Math.min(1, (row.furthest + 1) / row.size!);
        return share >= DONE ? {} : time - row.last < QUIET ? {started: 1} : {stopped: Math.round(share * 10) * 10};
      };
      const fetched = await env.DB.prepare(`SELECT f.person, f.item, f.at, f.last, f.reads, f.title, f.detail, f.art, f.device, f.place, f.net, f.furthest, f.open, f.size, f.version, f.source, ${PLAYED} AS played, ${PLAYED_ON} AS after, f.after_at FROM fetches f WHERE f.hub = ?1 AND f.at > ?2 AND f.at <= ?5 AND f.title IS NOT NULL ${within(whose, 'f.person', 4)}
        AND ${interestRule('?3')} ORDER BY f.at DESC LIMIT 200`)
        .bind(who.hub.id, from, time - 120, whoseOf(whose), upto).all<{person: string; item: string; at: number; last: number; reads: number; title: string; detail: string; art: string | null; device: string; place: string | null; net: string | null; furthest: number | null; open: number; size: number | null; version: string | null; source: string | null; played: number; after: number; after_at: number}>();
      const downs = {results: fetched.results.filter(row => !row.played)};
      // A play the app did not report: when its file was first and last read (how long it was watched, about), the device, where,
      // and the version when known. No position and no finish: nothing more was heard (learned:D-DL-C). One that went on after the title's
      // last report (rows.ts, PLAYED_ON: `after`) runs from the first read since that report; the page makes one line of it and the
      // app's tick of that title, where there is one (src/activity.tsx, unreported).
      const unreported = fetched.results.filter(row => row.played).map(({person, item, at, last, title, detail, art, device, place, net, version, source, after, after_at}) => ({person, item, at: after ? after_at : at, last, title, detail, art, device, place, net, ...(version ? {version} : {}), ...(source ? {source} : {}), ...(after ? {after: 1} : {})}) as Record<string, unknown>);
      // When each person last played or ticked anything (plays keeps one row per person and title, for good; sittings go after
      // half a year): the People page says how long ago that was. Scoped like the rest, and only for the answer that carries it (this
      // week, the whole hub's or a person's own). Asked of each person with the people, their newest play by their own plays
      // (plays_person_recent): a row a person. `max(updated) ... GROUP BY person` read every play of the hub (learned:L-CO-03).
      const last = to < time || scoped ? {results: [] as {person: string; at: number | null}[]} : await env.DB.prepare(`SELECT p.id AS person, (SELECT updated FROM plays WHERE hub = ?1 AND person = p.id ORDER BY updated DESC LIMIT 1) AS at
        FROM people p WHERE p.hub = ?1 ${who.person ? 'AND p.id = ?2' : ''}`).bind(...(who.person ? [who.hub.id, who.person] : [who.hub.id])).all<{person: string; at: number | null}>();
      // Someone with no play has no line (`at` null). A play the app did not report is a play here too (the last week's).
      const played: Record<string, number> = Object.fromEntries(last.results.filter(row => row.at != null).map(row => [row.person, row.at!]));
      for (const row of fetched.results) if (row.played) played[row.person] = Math.max(played[row.person] ?? 0, row.last);
      // And when each last downloaded something, of the downloads above (the last week): the People page says so when it is newer.
      const down: Record<string, number> = {};
      for (const row of downs.results as {person: string; at: number}[]) down[row.person] = Math.max(down[row.person] ?? 0, row.at);
      // Each app signed in during the week (a device of theirs, devices: made when the app signs in), for a line of its own.
      // Sign-ins on the same app and platform within five minutes of the first are one line (an app that signs several profiles
      // in at once, as Nuvio Web does): `people` in the order they signed in, `person` the first, `at` the latest, the place the first one known.
      const signedIn = await env.DB.prepare(`SELECT person, app, name, place, net, created AS at FROM devices WHERE hub = ?1 AND created > ?2 AND created <= ?4 ${within(whose, 'person', 3)} ORDER BY created DESC LIMIT 100`)
        .bind(who.hub.id, from, whoseOf(whose), upto).all<{person: string; app: string; name: string; place: string; net: string; at: number}>();
      const signins: {person: string; people: string[]; app: string; name: string; place: string; net: string; at: number; from: number}[] = [];
      for (const row of [...signedIn.results].sort((a, b) => a.at - b.at)) {
        const line = [...signins].reverse().find(line => line.app === row.app && line.name === row.name && row.at - line.from <= 300);
        if (!line) {signins.push({...row, people: [row.person], from: row.at}); continue;}
        if (!line.people.includes(row.person)) line.people.push(row.person);
        line.at = row.at; if (!line.place) Object.assign(line, {place: row.place, net: row.net});
      }
      signins.reverse();
      // Each title added to or taken off a watchlist in an app during the week (front.ts, tapped), and each show dropped or
      // un-dropped and each title cleared from Continue Watching there (`what`: front.ts, dropped and cleared), for a line of its
      // own. An add and a remove (a drop and an un-drop) of the same title by the same person within ten minutes undo each other,
      // and neither shows (a tap taken back); the same tap again within ten minutes is one. Read from ten minutes before the week,
      // so a pair across its start still meets.
      const taps = await env.DB.prepare(`SELECT person, item, at, off, title, detail, art, kind, device, place, net, what FROM watchlist_taps WHERE hub = ?1 AND at > ?2 AND at <= ?4 ${within(whose, 'person', 3)} ORDER BY at DESC LIMIT 400`)
        .bind(who.hub.id, from - 600, whoseOf(whose), upto).all<{person: string; item: string; at: number; off: number; title: string | null; what: string}>();
      const standing = new Map<string, {at: number; off: number; title: string | null} | null>(), dropped = new Set<object>();
      for (const tap of [...taps.results].sort((a, b) => a.at - b.at)) {
        const key = `${tap.person}/${tap.item}/${tap.what}`, before = standing.get(key);
        if (before && tap.at - before.at <= 600) {dropped.add(tap); if (before.off !== tap.off) {dropped.add(before); standing.set(key, null);} continue;}
        standing.set(key, tap);
      }
      const watchlist = taps.results.filter(tap => !dropped.has(tap) && tap.title && tap.at > from).slice(0, 200);
      const downloads = downs.results.map(({last, reads, furthest, open, size, version, source, played: _, after: __, after_at: ___, ...row}) => ({...row, ...(version ? {version} : {}), ...(source ? {source} : {}), ...endOf({last, reads, furthest, open, size})}));
      // What is kept from before this week, in the same scope: the newest of it, or with none, the earliest of all. The whole hub's by
      // the first entry of an index in time order (the downloads' by the one of titled ones alone: a hub's oldest were noted untitled);
      // some people's by their own sittings (`+`: in time order, the hub's would be walked until one is theirs: tests/plans.mjs).
      const mine = within(whose, 'person', 3), own = mine ? '+' : '', kept = await env.DB.prepare(`SELECT max(at) AS older, (SELECT min(at) FROM (
        SELECT min(${own}updated) AS at FROM sittings WHERE hub = ?1 ${mine} UNION ALL SELECT min(at) FROM fetches ${mine ? '' : 'INDEXED BY fetches_titled_at '}WHERE hub = ?1 AND title IS NOT NULL ${mine}
        UNION ALL SELECT min(at) FROM watchlist_taps WHERE hub = ?1 ${mine} UNION ALL SELECT min(created) FROM devices WHERE hub = ?1 ${mine})) AS oldest FROM (
        SELECT max(${own}updated) AS at FROM sittings WHERE hub = ?1 AND ${own}updated <= ?2 ${mine} UNION ALL SELECT max(at) FROM fetches WHERE hub = ?1 AND at <= ?2 AND title IS NOT NULL ${mine}
        UNION ALL SELECT max(at) FROM watchlist_taps WHERE hub = ?1 AND at <= ?2 ${mine} UNION ALL SELECT max(created) FROM devices WHERE hub = ?1 AND created <= ?2 ${mine})`)
        .bind(...(whose ? [who.hub.id, from, whoseOf(whose)] : [who.hub.id, from])).first<{older: number | null; oldest: number | null}>();
      const before = kept?.older ? {older: kept.older} : kept?.oldest ? {oldest: kept.oldest} : {};
      return reply({now: time, ...(to < time ? {to} : {}), ...before, sittings, downloads, ...(unreported.length ? {unreported} : {}), watchlist, signins, ...(to < time || scoped ? {} : {last: played, down})});
    }
    // What each stream source did for the hub (found.ts; learned:D-AD-4), for the line under each on Hub, Sources: the manager's own page,
    // read as it opens. Counted for the whole hub, so nobody else is answered.
    if (first === 'sources' && method === 'GET') {if (who.person) bad(403, 'Only the manager can see that.'); return reply(await sourcesFound(env, who.hub.id, (JSON.parse(who.hub.data) as HubData).addons));}
    if (first === 'state' && method === 'GET') {
      // The hub's time zone (year.ts, ZONE): its manager's browser's, as the page says it (src/live.ts, x-time-zone), checked as a real time
      // zone, never where the request seems to come from (wrong behind a VPN). Kept only when it moves. What a notification's evening, and a
      // year's latest night, go by; none known, UTC.
      const zone = !who.person && !who.manager?.beside ? knownZone(request.headers.get('x-time-zone')) : null;
      if (zone) {if (ctx) ctx.waitUntil(logged('zone', keepZone(env, who.hub.id, zone).run())); else await logged('zone', keepZone(env, who.hub.id, zone).run());}
      return reply(await state(env, who) ?? bad(401, 'Sign in first'));
    }
    // TEMPORARY, until 15 Jan 2027 (stops.ts, which says how to remove it): where stops between 70% and 95% land and what came next, as
    // counts. The manager's own sign-in only; linked from nowhere on the site.
    if (first === '__report-stops' && method === 'GET') {if (who.person) bad(403, 'Only the manager can see that.'); return reply(await reportStops(env, who.hub.id));}
    // TEMPORARY, until 15 Jan 2027 (look.ts, which says how to remove it): what a person's own server says of one title (its episodes'
    // watched marks, resume points, Continue Watching and Next Up), read as them, GETs only; with left=1, the hub's setups left behind as
    // leaving() weighs them, never a uuid or password. The manager's own sign-in only; linked from nowhere on the site.
    if (first === '__look' && method === 'GET') {
      if (who.person) bad(403, 'Only the manager can see that.');
      if (url.searchParams.get('left') === '1') return reply(await leftBehind(env, who.hub));
      const got = await look(env, who.hub.id, (url.searchParams.get('person') ?? '').trim().slice(0, 200), (url.searchParams.get('title') ?? '').trim().slice(0, 200));
      return typeof got === 'string' ? bad(404, got) : reply(got);
    }
    // Watching together (together.ts; learned:D-WT-1): a person's own, from their page. Start, Join or Not now, Leave, End; Not me on a
    // play counted for them.
    if (first === 'together') {
      try {
        // Not me on a guest's copy (learned:D-WT-2): whoever runs the hub, for a profile nobody opened as their own (a TV's), which has
        // nobody else to say it. Anyone who opened their page says it themselves.
        if (!who.person && second === 'notme' && method === 'POST') {
          const person = String(body.person ?? ''), item = String(body.item ?? ''), started = Number(body.started);
          if (!person || !item || !(started > 0)) bad(400, 'Which play?');
          if (!await env.DB.prepare('SELECT 1 FROM people WHERE hub = ? AND id = ? AND joined = 0').bind(who.hub.id, person).first()) bad(403, 'Only they can say it wasn’t them.');
          const got = await notMe(env, who.hub.id, person, item, started); if (got === 'theirs') bad(409, 'They played this themselves, so it stays in their history.'); if (!got) bad(404, 'That play wasn’t shared with them.'); return reply({});
        }
        if (!who.person) bad(403, 'Watching together is for the people of a hub.');
        const me = who.person!, hubId = who.hub.id;
        // (A watch session's copies closed where they were sent, as it ends or someone leaves, once the page has its answer: together.ts, closing.)
        const later = ctx ? (work: Promise<unknown>) => ctx.waitUntil(logged('together', work)) : undefined;
        if (!second && method === 'POST') {const session = await startTogether(env, hubId, me, body.people); return reply({id: session.id});}
        // Their own switch, "Let anyone in the hub find me" (owner, 26 Dec: learned:D-PE-16; `open`, the address of the switch it replaced).
        if ((second === 'findable' || second === 'open') && method === 'PUT') {if (typeof body.on !== 'boolean') bad(400, 'On or off?'); await setFindable(env, hubId, me, body.on as boolean); return reply({});}
        // Watched with (learned:D-WT-2): whom an entry of theirs was watched with, the sheet's whole pick; and an ask answered, on their page
        // by its id, or from a notification's button (public/sw.js), which holds no id: by whose name and which title it said, and when shown.
        if (second === 'with' && !third && method === 'POST') {
          const item = String(body.item ?? ''), started = Number(body.started);
          if (!item || !(started > 0) || !Array.isArray(body.people)) bad(400, 'Which entry, and who?');
          await shareEntry(env, hubId, me, item, started, body.people, later); return reply({});
        }
        if (second === 'with' && third && (fourth === 'yes' || fourth === 'no') && method === 'POST') {
          if (third === 'ask' && (typeof body.from !== 'string' || !body.from || typeof body.what !== 'string' || !body.what || !(Number(body.before) > 0))) bad(400, 'Which ask?');
          const id = third === 'ask' ? await askedBy(env, hubId, me, body.from as string, body.what as string, Number(body.before)) : third;
          return reply({added: await answerAsk(env, hubId, me, id, fourth === 'yes', later)});
        }
        if (second === 'notme' && method === 'POST') {const item = String(body.item ?? ''), started = Number(body.started); if (!item || !(started > 0)) bad(400, 'Which play?'); const got = await notMe(env, hubId, me, item, started); if (got === 'theirs') bad(409, 'You played this yourself, so it stays in your history.'); if (!got) bad(404, 'That play wasn’t shared with you.'); return reply({});}
        if (second && (third === 'join' || third === 'no') && method === 'POST') {
          // From a notification's Join or Not now (public/sw.js), which holds no id: the invite from whoever it named, begun before it was shown.
          if (second === 'invite' && (typeof body.from !== 'string' || !body.from || !(Number(body.before) > 0))) bad(400, 'Which invite?');
          const id = second === 'invite' ? await invitedBy(env, hubId, me, body.from as string, Number(body.before)) : second;
          const got = await answerTogether(env, hubId, me, id, third === 'join', later);
          // What it counted before they joined is theirs too, from its start (front.ts, copied), once the page has its answer.
          if (got.joined) {if (ctx) ctx.waitUntil(logged('together', copied(env, hubId, got.session, me))); else await logged('together', copied(env, hubId, got.session, me));}
          return reply({});
        }
        // Leave from a notification's button (public/sw.js), which holds no id: the one they are in, if it began before that was shown.
        if (second === 'now' && third === 'leave' && method === 'POST') {const before = Number(body.before); if (!(before > 0)) bad(400, 'Since when?'); if (!await leaveNow(env, hubId, me, before, later)) bad(404, 'That has ended.'); return reply({});}
        if (second && third === 'leave' && method === 'POST') {await leaveTogether(env, hubId, me, second, later); return reply({});}
        if (second && third === 'end' && method === 'POST') {await endTogether(env, hubId, me, second, later); return reply({});}
      } catch (error) {if (error instanceof Said) bad(error.status, error.message); throw error;}
      bad(404, 'Not found');
    }
    // Notifications on this device (push.ts): the site's public key; this sign-in's subscription kept or dropped; a test sent to it alone.
    // Each sign-in's own, the manager's or a person's (one held beside the manager's too).
    if (first === 'push') {
      const whose = who.person ?? HUB_OWNER;
      if (second === 'key' && method === 'GET') return reply({key: await publicKey(env, url.origin)});
      // Turned on by a tap (the page says so with `on`; a new sign-in taking up a device it had on does not): one notification to this
      // device at once, so they see what the hub's look like. Once: the same device sent again for this sign-in is not told again.
      if (!second && method === 'PUT') {
        const device = await cleanDevice(body);
        if (typeof device === 'string') bad(400, device);
        else if (await keepPush(env, who.hub.id, whose, who.session, device) && body.on === true) {
          const told = pushTo(env, who.hub.id, whose, {...TURNED_ON, open: who.person ? '#/me' : '#/hub/status'}, who.session, undefined, {kind: 'on'});
          if (ctx) ctx.waitUntil(told); else await told;
        }
        return reply({});
      }
      if (!second && method === 'DELETE') {await dropPush(env, who.session).run(); return reply({});}
      // The kinds turned off on this device, the whole list each time: a member's (src/data.ts, MEMBER_KINDS), or the manager's (HUB_KINDS:
      // learned:D-NT-6).
      // (A kind off until turned on is listed as '+<id>' while it is on: src/data.ts, MEMBER_KINDS, optIn.)
      if (second === 'off' && method === 'PUT') {const kinds: readonly {id: string; optIn?: true}[] = who.person ? MEMBER_KINDS : HUB_KINDS, off = list(body.off, kinds.length, 20, 'Kinds').filter(id => kinds.some(kind => (kind.optIn ? `+${kind.id}` : kind.id) === id)); if (!await turnedOff(env, who.session, [...new Set(off)])) bad(400, 'Turn notifications on for this device first.'); return reply({});}
      // What the hub sent them (push.ts, sentOf; learned:D-NT-7): only ever the one asking's own, a member's or the manager's, so neither
      // reads the other's. A member's sign-in held beside the manager's is that member's (their password or passkey made it), as their
      // sign-ins are.
      if (second === 'sent' && !third && method === 'GET') return reply(await sentOf(env, who.hub.id, whose, (kind, key) => sentKindOf(!who.person, kind, key), url.searchParams.get('before')));
      if (second === 'test' && method === 'POST') {const [result = 'off'] = await pushTo(env, who.hub.id, whose, {...A_TEST, open: who.person ? '#/me' : '#/hub/status'}, who.session, undefined, {kind: 'test'}); return reply({result});}
      bad(404, 'Not found');
    }
    if (first === 'people' && second && third) {
      const done = await personAction(request, env, who, second, third, fourth, body, url.origin);
      // (Switching where progress is kept changes what their setup passes on: the same.)
      if (ctx && method !== 'GET' && (PUSHED.test([third, fourth].filter(Boolean).join('/')) || third === 'moving' || (done as {switched?: boolean} | null)?.switched)) {
        const at = now(); await env.DB.batch(marks(env, 'accounts', {hub: who.hub.id}));
        ctx.waitUntil(logged('push', pushed(env, who.hub.id, url.origin, at)));
      }
      // Someone brought back: their setups go out now, as an account's do (back flagged them already).
      if (ctx && method === 'POST' && third === 'back') ctx.waitUntil(logged('push', pushed(env, who.hub.id, url.origin, now())));
      return reply(done);
    }
    // A save is a change of `rows` (graph.ts, spread; src/graph.ts says what it reaches): it flags the hub's setups (foryou.ts, flag) before
    // it is answered. The page syncs at once, and that lets the flag go; one whose page was closed, or whose servers did not answer, is sent
    // by the cron (resend). Whoever it leaves with a change to pick for is noted too (foryou.ts, noteChanges), so the cron takes the oldest
    // change first and the page can say when it is ready; never failing the save.
    const saved = async (work: Promise<unknown>) => {const done = await work; await spread(env, 'rows', {hub: who.hub.id}); return reply(done);};
    if (first === 'people' && second && method === 'PUT') return await saved(savePerson(env, who, second, body));
    // Profile circles: the manager sees all circles, with their logins and invitations; a person sees only their own circles and invitations.
    if (first === 'circles') return reply(await circleAction(request, env, who, second, third, fourth, body, url.origin));
    if (first === 'circle-order' && method === 'PUT') return reply(await reorderCircles(env, who, body));
    if (who.person) bad(403, 'Not allowed');
    // Public AIOMetadata servers' uptime, for the manager's server picker (uptime.ts): asked when it opens.
    if (first === 'uptime' && method === 'GET') return reply(await uptimeOf(env, who.hub.id));
    if (first === 'hub' && second === 'down') return reply(await downAction(env, who, method, body));
    // The sleeve (setSleeve): before the page's save, which would take it for one.
    if (first === 'hub' && second === 'sleeve' && method === 'PUT') return reply(await setSleeve(env, who, body));
    if (first === 'hub' && method === 'PUT') return await saved(saveHub(env, who, body));
    if (first === 'hub' && method === 'POST' && second === 'advanced') return reply(await advanced(request, env, who, body));
    if (first === 'hub' && method === 'POST' && second === 'extra') return reply(await hubExtra(env, who));
    if (first === 'host' && second === 'pick' && method === 'POST') return await saved(pickServers(env, who));
    if (first === 'host' && second === 'streams' && method === 'PUT') return reply(await setStreams(env, who, body));
    if (first === 'host' && second === 'homes' && method === 'PUT') return reply(await setHomes(env, who, body));
    if (first === 'host' && second === 'name' && method === 'PUT') return reply(await setHostName(env, who, body));
    if (first === 'host' && second === 'notify' && !third && method === 'PUT') return reply(await setNotify(env, who, body, url));
    if (first === 'host' && second === 'notify' && third === 'code' && method === 'POST') return reply(await notifyCode(env, who, body, url));
    if (first === 'host' && second === 'notify' && !third && method === 'DELETE') return reply(await dropNotify(env, who));
    if (first === 'host' && second === 'notify' && third === 'test' && method === 'POST') return reply(await testNotify(env, who));
    if (first === 'host' && method === 'PUT') return await saved(setHost(env, who, body));
    if (first === 'hub' && method === 'POST' && second === 'delete') return reply(await removeHub(request, env, who, body), 200, cookie('', 0));
    if (first === 'backup' && method === 'POST' && !second) return reply(await startBackup(request, env, who, body, url));
    if (first === 'backup' && method === 'GET' && second) return reply(await stamped(env, 'backup', who.hub.id, url.searchParams.get('stamp')) ? await backupPage(env, who.hub.id, second, Number(url.searchParams.get('after')) || 0) ?? bad(404, 'Not found') : bad(403, 'That took too long. Start the backup again.'));
    if (first === 'groups' && second && method === 'PUT') return await saved(saveGroup(env, who, second, body));
    if (first === 'groups' && second && method === 'DELETE') return await saved(removeGroup(env, who, second));
    if (first === 'people' && second && method === 'DELETE') return await saved(removePerson(env, who, second));
    if (first === 'services' && second) return await saved(service(request, env, who, second, body));
    if (first === 'keys' && second && KEYS[second] && method === 'PUT') return await saved(catalogKey(env, who, second, body));
    if (first === 'keys' && second === SUBSOURCE && method === 'PUT') return await saved(subsourceKey(env, who, body));
    if (first === 'keys' && (second === 'mdblist' || second === SUBSOURCE) && method === 'DELETE') return await saved(dropKey(env, who, second));
    if (first === 'notice' && !second && method === 'PUT') return reply(await setNotice(env, who, body, url));
    if (first === 'notice' && !second && method === 'DELETE') return reply(await dropNotice(env, who));
    // Call it now (the Refresh address card): the call the hub makes after a Home change, made now, within the same five minutes between calls.
    if (first === 'notice' && second === 'call' && method === 'POST') return reply(await callNow(env, who.hub.id));
    if (first === 'notice' && second === 'page' && method === 'PUT') return reply(await setNoticePage(env, who, body, url));
    if (first === 'notice' && second === 'page' && method === 'DELETE') return reply(await dropNoticePage(env, who));
    if (first === 'account') return reply(await account(request, env, who, second, third, body, url.origin));
    return reply({message: 'Not found'}, 404);
  } catch (error) {
    if (error instanceof Bad) return reply({message: error.message, ...(error.until ? {until: error.until} : {})}, error.status);
    console.error('api', routeOf(url.pathname), plain(error));
    return reply({message: 'Something went wrong on our side'}, 500);
  }
}
