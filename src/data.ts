// Shapes shared by the site and the Worker, and the defaults a new hub starts with.
import labels from './labels.json';
import {newKey} from '../worker/keys.ts';
import shipped from './collections.json';
/* The preview: this same site with a pretend hub behind it, at an address ending in ?sample, or on the public site's preview page
   (site/preview/index.html, built with `npm run build:site`), which says so in a meta tag. Only src/live.ts and the one bar in
   src/App.tsx read this; no page does.
   (No name of its own at the top level: the Worker bundles this file, and a top-level name here makes the bundler rename a local of
   the same name elsewhere, and so the words of an error a test reads.) */
export const SAMPLE = (({location, document} = globalThis as {location?: {search: string}; document?: {querySelector: (what: string) => unknown}}) =>
  new URLSearchParams(location?.search ?? '').has('sample') || !!document?.querySelector('meta[name="aiohub-preview"]'))();
export type Level = 'hub' | 'group' | 'own';
/* A folder of a shared collection, known by its picture. `hidden`: kept in its place, and not sent to the apps. */
export interface Cover {title: string; image: string; hidden?: boolean}
/* What a Home chose for one folder of a row whose folders are not its own (a person's lists, lists shared with the hub, a suggested
   row): known by the list's or the part's id, so a list that goes and comes back is as it was left. In the order chosen; `title`
   only where it was renamed here. `after`, as a Home is put together (homeAt, below): its place, right after that list or part (null:
   first); without it, it keeps its place among the rest. A Home kept before 13 Dec 2026 holds them in its order instead, each after
   the one before it, and is read so (chainOf). */
export interface Tile {id: string; title?: string; hidden?: boolean; after?: string | null}
/* `shuffle`: a row shown shuffled on this Home (shuffleSaid, below), not in its own order. Inherited like the rest of a row: a Home that
   follows another shows it as that one does. */
/* `auto`: a pick place a Home kept whole before 13 Dec 2026 never held, put where withForYou puts one, as that Home was read then; the
   rows for children go where they would have gone before it was put there (withKids), and a person's goes where the rows that can be
   filled for them put it (rowsOf). */
/* `young`: a row for children put in for the Kids limit of the Home it is on (withKids), never changed there: someone it reaches who is
   not under the Kids limit has none of it (rowsOf). */
/* `link`: a row added by a list's link (worker/api.ts, findList), the page of that list on its service, as listLink takes it: shown in
   the row's sheet to open and copy, so the list can be found again and passed on (learned:D-RW-5). */
export interface Row {id: string; title: string; kind: string; source: string; origin: Level; on: boolean; core?: boolean; covers?: Cover[]; tiles?: Tile[]; shuffle?: true; auto?: true; young?: true; link?: string;
  /* Site only, never saved: on a person's Home, the kind of today's For you pick in this place (FOR_YOU_KINDS id, or 'popular'). */
  pick?: string;
  /* Site only, never saved: on a person's Home, the place a row that goes by where they watch is filled for ('Nigeria', 'the world':
     placedTitle, below). */
  where?: string}
export interface Template {name: string; description: string}
/* How each stream is named in a player app's list of versions: one of the three ready-made labels, or text the manager wrote
   (`custom`, in AIOStreams' formatter syntax: the first line, and the rest).
   - Standard is what a new hub starts with. Full is the label every hub started with until 2026-11-28 (kept as it was in
     `fullWas`), with one addition since 2026-11-29: like the other two, its first line says when a file holds two episodes or
     more ("Episodes 7 and 8", "3 episodes"), and since 2026-12-08 each of its line breaks sits inside the condition of the line it
     starts, as Standard's do. Compact is two lines.
   - A hub saved before the ready-made labels holds a bare {name, description} with no `custom` mark. One that is exactly the label
     hubs used to start with (`fullWas`) means Standard (labelKind, below); any other is custom, its text as it was.
   - A label saved as custom from now on carries `custom: true` and is always custom, whatever its text. (The test copy's hub still
     holds the bare old starting label, so `fullWas` is read.) */
export type Label = 'standard' | 'full' | 'compact' | (Template & {custom?: true});
export type LabelKind = 'standard' | 'full' | 'compact';
/* The three ready-made labels, as AIOStreams formatter text, and six streams as each shows them (`examples`: the first line,
   then the rest, as an app lists a version). The examples are not worked out here: all of them, Full's too, were rendered with
   AIOStreams v2.37.0's own formatter (on 2026-11-28; the fourth, already in the library, and the fifth, two episodes in one
   file, on 2026-11-29) and copied in, so they are what a server really sends. The sixth, a film from a direct link, was rendered
   with v2.39.4's on 2026-12-31, when the other five came out the same as before. Every field and modifier used is also in
   AIOStreams main (v2.38.1). tests/api.test.mjs checks the shape of them.
   MARKS are the first mark of a first line: ☁️ already in the debrid library, ⏳ has to be fetched first (both on a library copy
   not ready yet), ⚡ plays at once from anywhere else. A direct link, such as Pithos's, has no debrid service to say it is ready,
   and until 2026-12-31 carried no mark, looking slower than it is (SETUPS_VERSION 33). In Standard and Compact the mark after it is the picture: 🔥 4K, ✨ 1440p,
   🚀 1080p, 💿 720p, 💩 lower or not known. A line with nothing to show has no line break either: each break is inside the
   condition of the line it starts (a stream with no sound, channels or languages ends on its size line, not on an empty one).
   AIOStreams v2.37.0's own formatter also drops an empty line (formatters/base.ts, compileTemplate); one that doesn't shows none. */
// (Changing a template in src/labels.json changes what every setup is sent: bump SETUPS_VERSION in worker/native.ts with it.)
export const LABELS: Record<LabelKind, Template> = {standard: labels.standard, full: labels.full, compact: labels.compact};
export const LABEL_EXAMPLES: ({what: string} & Record<LabelKind, string>)[] = labels.examples, MARKS: {ready: string; waiting: string; library: string} = labels.marks;
const isKind = (value: unknown): value is LabelKind => value === 'standard' || value === 'full' || value === 'compact';
/* A ready-made label by its name; undefined for anything else. */
export const labelNamed = (value: unknown): LabelKind | undefined => isKind(value) ? value : undefined;
/* Which label a stored value means. Bare text equal to the label hubs started with until 2026-11-28 (`fullWas`, never marked
   custom: nobody chose it) means Standard, so every hub that never picked a label follows the default; what is stored is left
   as it is. Full is the id 'full'. Text saved through the Custom box is marked custom and stays custom, whatever it says. */
export const labelKind = (value: Label | undefined): LabelKind | 'custom' => !value ? 'standard' : typeof value === 'string' ? labelNamed(value) ?? 'standard'
  : !value.custom && value.name === labels.fullWas.name && value.description === labels.fullWas.description ? 'standard' : 'custom';
/* The text AIOStreams is given for a label. */
export const labelText = (value: Label | undefined): Template => {const kind = labelKind(value); return kind === 'custom' ? {name: (value as Template).name, description: (value as Template).description} : LABELS[kind];};
/* What they've watched is one choice ("Watched titles", under Playback), inherited like the rest: left out of the rows that suggest
   something new ('suggestions', the default), left out everywhere ('everywhere'), or shown everywhere ('shown'). Kept as the switch
   it grew from was, so nothing saved before changes and anything that read the switch still reads it right: false (or nothing) is
   'suggestions', true 'everywhere', and the one new value is kept as 'shown' (storedWatched). Where AIOMetadata fills a row,
   'everywhere' goes by what it reads (their MDBList, with MDBList sync on; their Trakt where it is connected there), never by the
   hub's seen (worker/native.ts): watchedReach says how far that goes for someone. */
export const WATCHED = ['suggestions', 'everywhere', 'shown'] as const;
export type Watched = typeof WATCHED[number];
export const watchedTitles = (settings: {hideWatched?: unknown}): Watched => settings.hideWatched === true || settings.hideWatched === 'everywhere' ? 'everywhere' : settings.hideWatched === 'shown' ? 'shown' : 'suggestions';
export const storedWatched = (value: Watched): boolean | 'shown' => value === 'shown' ? 'shown' : value === 'everywhere';
/* When subtitles come on (src/settings.tsx, Subtitles; worker/front.ts, subtitled), as Jellyfin's SubtitleMode: when the audio isn't in
   their language (Smart, the default), always, only forced lines (OnlyForced), never (None), or as the file says (Default). */
export const SUBTITLE_MODES = ['smart', 'always', 'forced', 'never', 'file'] as const;
export type SubtitleMode = typeof SUBTITLE_MODES[number];
/* Which audio track each version starts with (src/settings.tsx, Audio; worker/front.ts, startingAudio): the title's original language
   ('original', the default: the owner, 9 Dec 2026), one of the person's audio languages when the file has one ('mine'), else the
   original's choice, or the file's own default track ('file'). Subtitles then go by the track chosen. */
export const AUDIO_MODES = ['original', 'mine', 'file'] as const;
export type AudioMode = typeof AUDIO_MODES[number];
/* The language subtitles are wanted in, as the apps are told it (SubtitleLanguagePreference): the first subtitle language, else the first
   audio one; '' for none. */
export const subtitleLanguage = (settings: {subtitles?: string[]; languages?: string[]}) => settings.subtitles?.[0] ?? settings.languages?.[0] ?? '';
export interface Settings {
  quality: 'saver' | 'balanced' | 'best'; maxSizeGb: number; languages: string[]; cachedFirst: boolean; search: 'fast' | 'balanced' | 'thorough';
  subtitles: string[]; skip: boolean;
  // When subtitles come on (SUBTITLE_MODES), inherited like the rest; missing everywhere: 'smart'.
  subtitleMode?: SubtitleMode;
  // Which audio track each version starts with (AUDIO_MODES), inherited like the rest; missing everywhere: 'original'.
  audioMode?: AudioMode;
  limit: 'all' | 'teen' | 'kids'; hideWatched: boolean | 'shown'; spoilers: boolean; unreleased: boolean; posters: 'better' | 'plain'; ageBadge?: boolean;
  debrid: string; sources: string[]; formatter: Label;
  // The daily limit: a share of the hub's daily budget (Hub's dailyBudget), in whole percent from 5 to 100 in steps of 5
  // (worker/requests.ts), inherited like the rest: set on a group or the hub, each person in it gets that share of requests a day
  // across their own apps, measured against their own count. Past it, nothing new plays for them until the count starts again at
  // 00:00 UTC. No budget: nothing is limited. 0: no limit, set on purpose. Missing: as the level above (the hub's missing or 0:
  // none). Set by the manager only.
  dailyShare?: number;
  // The kinds of pick switched at this level, each on its own (FOR_YOU_KINDS id: on or off), over the level above's: a person who
  // switches one kind still follows the hub and their group for every other. Only the kinds switched here are kept; a kind not in
  // it is as the level above has it, and at the hub as it starts (on, or off until asked for: `ask`). Missing: none switched here.
  forYouKinds?: Record<string, boolean>;
  // Kinds of For you pick left out. As stored, from before forYouKinds: the kinds switched off at this level, read as that level's
  // switches (switchesOf); no longer saved once that level switches a kind. In settings put together (settingsOf): every kind left
  // out, from all levels. Missing or empty: every kind may be picked.
  forYouOff?: string[];
  // Kinds that are off until asked for (FOR_YOU_KINDS, `ask`) and were: stored and read as forYouOff is, switched on.
  forYouOn?: string[];
  // The kinds of pick in the order they count for (orderOf). In settings put together (settingsOf): the whole order, every level's
  // places in it. As stored, from before 13 Dec 2026: the whole order as this level set it, read once as its places (placesFrom).
  forYouOrder?: string[];
  // Each kind whose place was changed at this level: right after that kind (null: first), the latest last. Every other kind follows
  // the order above (learned:D-HM-1). Empty: this level follows it all; missing, forYouOrder above is read as its places.
  forYouPlaces?: {id: string; after: string | null}[];
  // Retired: where Because you watched looked ('lately' or 'any'). Still accepted where it was saved; it changes nothing now (the
  // daily rotation gives older watching its turn).
  forYouBecause?: 'lately' | 'any';
}
export type Overrides = Partial<Settings>;
/* `circle`: signed in with a circle's login (a shared TV on them now), listed under that circle on Connect, apart from their own sign-ins. */
/* What kind of device a sign-in is on, for its icon (Connect's sign-ins and a circle's devices: owner, 27 Dec), read from the app's name
   and the device's as the app sends them (worker/front.ts, clientOf: Client and Device), e.g. "AIOStreams Android TV", "Jellyfin Web" on
   "Chrome", Streamyfin on "Nora’s iPhone". A TV first (any "TV", Roku, Chromecast, tvOS), then a tablet, a phone (Android that isn't a TV,
   iPhone, iOS), a browser (a web app, or a browser's own name), a computer (a desktop app, Mac, Windows); anything else is a screen.
   Apps on more than one kind (Swiftfin, Strand, Nuvio) go by the device's name, else a screen. */
export type DeviceKind = 'tv' | 'tablet' | 'phone' | 'browser' | 'laptop' | 'screen';
export function deviceKind(app: string, name = ''): DeviceKind {
  const said = `${app} ${name}`;
  if (/\bTV\b|tvOS|Roku|Chromecast|\bShield\b/i.test(said)) return 'tv';
  if (/iPad|tablet/i.test(said)) return 'tablet';
  if (/iPhone|\biOS\b|Android|\bphone\b/i.test(said)) return 'phone';
  if (/\bWeb\b|Chrome|Firefox|Safari|\bEdge\b|Opera|Brave|browser/i.test(said)) return 'browser';
  if (/Desktop|\bMac\b|macOS|MacBook|Windows|Linux|Media Player|Steam Deck|laptop|\bPC\b/i.test(said)) return 'laptop';
  return 'screen';
}
/* `seen`: when it was last used, as the page says it ("3 h ago": worker/api.ts, ago); `used`: the same moment in unix seconds, for
   sorting and for Connect's fold of those not used this week. */
export interface Device {id: string; app: string; name: string; seen: string; used: number; place?: string; net?: string; circle?: string}
/* A profile circle (worker/api.ts, worker/front.ts): a set of hub people with its own app sign-in gate. A member sees its
   username and invites no one. `canManage`: whoever runs the hub for every circle, and the person who made it for their own.
   `mine`: made by the viewer (a manager-made circle is the manager's). `invites` are pending invitations, for whoever can manage. */
export interface CircleMember {id: string; name: string; manager: boolean}
/* A circle's TV (worker/api.ts, tvsOf; learned:D-PE-10): a device signed in with its login, on someone or at its profile picker, by its
   sign-in's handle (`id`). `on`: who it is on now, and `last`: when each person was last on it (unix seconds); a member is given only
   their own. `seen` (when it was last used) and `picker` (at the profile picker now) for whoever manages the circle. A circle's
   `pinWaits`: a wait standing on someone's profile PIN there after wrong ones (worker/front.ts, pinOpens; learned:D-PE-9), until when,
   by person: a member's own alone, everyone's for whoever runs the hub. */
export interface CircleTv {id: string; name: string; app: string; on?: string; onName?: string; last?: Record<string, number>; seen?: number; picker?: true}
export interface Circle {id: string; name: string; username?: string; owner: string; created: number; mine: boolean; canManage: boolean; members: CircleMember[]; invites?: {id: string; person: string; name: string; by: string; created: number}[]; tvs?: CircleTv[]; pinWaits?: Record<string, number>}
export interface CircleInvite {id: string; circle: {id: string; name: string}; by: string; created: number}
/* What a pick says of itself on the site: its key, kind and name, and what it came from (`why`, worded on the site, so a time reads
   in the viewer's own days: reasonOf). `seed`: the title it was worked out from, which can be left out for good; `keep`: the place
   keeps it at the daily pick. `how`: the title it came from was downloaded, played without a report or saved to a watchlist, not
   watched; `who`, for a Top 10, the service, for a director or an actor, their name. `list`: its own title is on their watchlist
   (a big release's new film); `had`: titles of theirs it goes on (a series' films they saw, an actor's films they watched lately, the
   season's film they played); `out`: the day it is about (a release in their country, the season's holiday), YYYY-MM-DD; `where`: a
   release's day is not their country's (none listed for it, or no country known for them), so it is TMDB's own date for the film, and
   this is the country listed with that day (two letters, lower case; the US first), said with it; `n`: how
   many of theirs (titles on their watchlist in a chart, films of someone remembered they saw); `since`: when someone in the news was
   first in it (unix seconds), for its T as the day goes on (timelyAt); `genres`: the genres they watch most that much of a row of
   the year's best is in (Best of the year). `parts` and `score`: how it scored
   (scoreOf), kept so the site can lay the day out again by another order without asking anything. */
export interface Why {title?: string; seen?: number; who?: string; more?: number; how?: 'downloaded' | 'played' | 'saved' | 'partly'; list?: true; had?: string[]; out?: string; where?: string; n?: number; since?: number; genres?: string[]}
/* `from`: the title a row from what they watched goes on ('m603'), where that is not its `seed` (More with an actor, whose seed is the
   actor: the newest title of theirs the actor is in), for the cap of PER_TITLE rows a title (arrange). */
export interface Shown {key: string; kind: string; name: string; why?: Why; seed?: string; from?: string; keep?: boolean; parts?: Partial<Parts>; score?: number}
/* A person's For you today (foryou.ts): each place's pick, the other options from the day's pick, the kinds with nothing today and
   why ('off', 'watching', 'none'), and the titles they never want picked from again. */
export interface ForYouDetail {places: Record<string, Shown>; options: Shown[]; none: Record<string, string>; never: {seed: string; title: string}[]}
/* A pick after a change (worker/foryou.ts, pickingOf), for their own Home: the cron runs every PICK_RUN seconds, and a change to their
   For you or Right now rows is picked in the first run that has nothing owed to go first, oldest change first, one person a run.
   PICK_MARGIN: how long after its run's time a pick is on the site. A run starts at its time or moments after, and a pick's reads and
   its few dozen calls take seconds; two minutes leaves room for a slow one, and being under a run, a time names one run.
   `due`: a change of theirs waits for its pick, ready by `at` (unix seconds); `late`: that is later than first said (a run that
   failed, a rest, someone's watching that could not be read). Not due: `at` is when a change made now would be ready, `now` the same
   for a Right now row when what is going on is still to be looked up today. `places`: the places their last pick was made for, so a
   row the pick left empty is told from one it has yet to see. */
export interface Picking {due?: boolean; at: number; now?: number; late?: boolean; places: string[]}
export const PICK_RUN = 300, PICK_MARGIN = 120;
// The first run after a time (unix seconds), and the first at it or after it.
export const runAfter = (at: number) => Math.floor(at / PICK_RUN) * PICK_RUN + PICK_RUN, runFrom = (at: number) => Math.ceil(at / PICK_RUN) * PICK_RUN;
/* pickedAt: when their For you places were last picked (unix seconds); shelfAt: when their Trakt lists rows were last worked out,
   0 while they wait to be again; shelfTiles: each list's name and picture (`liked`: one they liked, not their own).
   empty: the rows the hub fills for them that are known to have nothing in it now, by row id, so on none of their apps until they
   have something (worker/rows.ts, EMPTY; learned:D-RW-4); missing when none are. */
/* Whether their Trakt sync is on (worker/sync.ts: off, nothing of their watching moves either way), and how that stands: `ask` while they have yet to answer,
   the last good pass, since when it has failed and why, since when a call has waited for Trakt, and until when Trakt asked the
   hub to wait (unix seconds). */
// `earlier`: they agreed to send what they watched here before turning sync on; `passed`: they said "Not now" to that, for the
// plays from before this turning on.
export interface Matching {on: boolean; earlier: boolean; passed?: boolean; ask: boolean; good: number; failing: number | null; why: string | null; waiting: number | null; queued?: number; refusing?: number; moves?: boolean; until?: number}
// hearts: "Sync my watchlist too" (worker/hearts.ts), on or off. Given when it can do something
// for them (a setup of their own and Trakt connected), to them and to their manager: null or missing otherwise. `extra`:
// titles they saved that their Trakt watchlist lacks, as last counted, for the offer to add them (`more`: more than the offer
// holds), on their own page only.
/* passkeys: how many passkeys they have for their page on the site. A count only; which, and where, is theirs alone to see. */
/* Bringing their places level (worker/level.ts), while it is under way: how many titles and episodes to add in all, how many
   are done, how many are still to go to their own server (`suggest`: enough that MDBList would be quicker), and since when it
   has not been able to go on, and why. */
export interface Levelling {total: number; done: number; home: number; suggest: boolean; failing: number | null; why: string | null}
/* over: past the daily limit that applies to them today (worker/requests.ts; manager only). made: when they were added (unix
   seconds; manager only). */
/* historyOwed: since when (unix seconds) the copy of their history kept by the hub has been owed to their setup, made again, that has not
   taken it in (worker/history.ts), once that is over a day; the hub keeps sending it by itself. */
/* `left`: they left the hub (worker/api.ts, leave), when (unix seconds): nothing of theirs plays, syncs or is made until whoever runs it
   brings them back, and nothing of theirs is deleted. Their own page then shows only that (pages.tsx, JoinPage). */
// seeNow: their see-now list (worker/seenow.ts), on their own page only: which of their Trakt lists, its name, and how many titles it
// holds as far as the hub read it. null for none.
export interface SeeNow {list: string; name: string; count: number}
/* `findable`: on the manager's view only, whether they let anyone in the hub find them (worker/together.ts, setFindable): shown, never changed there.
   Where they watch (learned:D-RC-3): `where`, the place their Trending rows are filled for ('Nigeria', 'the world': placedTitle);
   `country`, the country chosen for them (a two-letter code; none, automatic); `countryFound`, the one worked out for them from where
   they play (worker/where.ts), what automatic is. */
export interface Person {left?: number; alias?: string; avatar?: string; findable?: boolean; historyOwed?: number; silent?: {device: string; since: number | null; partway?: boolean}[]; over?: boolean; made?: number; passkeys?: number; pin?: boolean; level?: Levelling | null; matching?: Matching | null; hearts?: {on: boolean; extra?: number; more?: boolean} | null; forYou?: Record<string, string>; forYouKinds?: Record<string, string>; where?: string; country?: string; countryFound?: string; pickedAt?: number; picking?: Picking; forYouDetail?: ForYouDetail; empty?: string[]; shelfAt?: number; shelfTiles?: {id: string; title: string; image: string; liked?: boolean}[]; seeNow?: SeeNow | null; played?: boolean; fetched?: boolean; moving?: 'mdblist' | 'here' | null; listsKept?: boolean; v?: number; ready?: boolean; history?: {username: string; again: boolean} | null; listsName?: string; id: string; name: string; groupId: string; joined: boolean; paused?: boolean; trakt: boolean; lists: boolean; rows: Row[] | null; home?: HomeChange[]; picks?: Record<string, boolean>; settings: Overrides; can: {arrange: boolean; add: boolean; playback: boolean; limit?: boolean}; password: string; devices: Device[]}
/* Someone in the hub who shared lists with it (worker/shared.ts): the row their lists make on everyone else's Home
   (`shared-by.<id>`), their name, and each list as it is served (`shared.<id>`), named and pictured. `by`: whose it is, told to
   the sharer themselves and to the manager only; `list`: which of their own lists each is (trakt-mine.<id> or trakt-liked.<id>),
   told to the sharer alone. */
export interface Shared {id: string; from: string; by?: string; lists: {id: string; title: string; cover?: string; list?: string}[]}
export const SHARED = /^shared-by\.[a-f0-9]{12}$/;
/* One of those lists as a row of its own: the row's id is the list's served id. */
export const SHARED_LIST = /^shared\.[a-f0-9]{12}$/;
export const isShared = (id: string) => SHARED.test(id);
export const isSharedList = (id: string) => SHARED_LIST.test(id);
export const fromShare = (id: string) => isShared(id) || isSharedList(id);
/* Whether a row comes shuffled is how a Home shows it, not something of the row's (learned:D-RW-2): any row, one switch (Row.shuffle),
   and a list someone shared is shuffled only where the Home holding it says so, never by the sharer. The line under the switch says how.
   A row the hub serves takes a new order each day, the same all day and on every page (worker/turn.ts, shuffled). A list their Home
   server reads itself, straight from where it is (MDBList, a Trakt or TMDB list by its link, Letterboxd), and a ready-made row, are
   shuffled by AIOMetadata a page at a time, each time a page is asked for (worker/native.ts, mixedBy). A row of folders the hub makes
   says the hub's way: its other folders (the four Letterboxd lists of Mixed Genre, say) go AIOMetadata's. */
const readThere = (id: string) => /^(mdblist\.\d{1,12}\.(movie|series|all)|trakt\.list\.\d{1,12}|tmdb\.list\.\d{1,12}|letterboxd\..+)$/.test(id);
/* A row added by a list's link (worker/api.ts, findList): its id names the list where it lives, and its source is that service's
   name alone (a person's own MDBList list, "MDBList · your list", is theirs, never one of these). A ready-made row with the same
   shape of id (suggestionOf) is the hub's, never one of these either. */
export const LINK_SOURCES = ['MDBList', 'Trakt', 'Letterboxd', 'TMDB'] as const;
export const byLink = (row: Pick<Row, 'id' | 'source'>) => readThere(row.id) && (LINK_SOURCES as readonly string[]).includes(row.source) && !suggestionOf(row.id);
/* A list's page as a row keeps it: only an https address on the service its id names, the list's own page, nothing else (a save of
   anything else keeps no link: worker/api.ts, cleanRows). undefined: not a list's page for that row. */
const LIST_PAGES: [RegExp, RegExp][] = [
  [/^mdblist\./, /^https:\/\/mdblist\.com\/lists\/[\w.-]{1,80}\/[\w.-]{1,120}\/?$/],
  [/^trakt\.list\./, /^https:\/\/trakt\.tv\/(users\/[\w.-]{1,80}\/lists\/[\w.-]{1,120}|lists\/\d{1,12})\/?$/],
  [/^letterboxd\./, /^https:\/\/(letterboxd\.com\/[\w.-]{1,80}\/list\/[\w.-]{1,160}\/?|boxd\.it\/[\w-]{1,60})$/],
  [/^tmdb\.list\./, /^https:\/\/www\.themoviedb\.org\/list\/\d{1,12}[\w-]{0,120}$/],
];
export const listLink = (id: string, link: unknown) => typeof link === 'string' && LIST_PAGES.some(([row, page]) => row.test(id) && page.test(link)) ? link : undefined;
export const shuffleSaid = (id: string) => readThere(id) || suggestionOf(id) ? 'A new order each time it opens.' : 'A new order each day.';
/* A sharer's lists as a row on someone else's Home: one collection, a tile for each list, filled by the hub (worker/native.ts). */
export const sharedRow = (share: Shared): Row => ({id: share.id, title: `Shared by ${share.from}`, kind: `Collection · ${share.lists.length} ${share.lists.length === 1 ? 'list' : 'lists'}`, source: 'Trakt', origin: 'own', on: true});
export const sharedListRow = (share: Shared, list: {id: string; title: string}): Row => ({id: list.id, title: list.title, kind: 'List', source: `Shared by ${share.from}`, origin: 'own', on: true});
/* What others in the hub shared, as Add row offers it to this person: nobody is offered their own. Never put on a Home by itself:
   added from Add row (by them, or by the manager on their Home, a group's or the hub's). */
export const sharedWith = (shared: Shared[] | undefined, person: string) => (shared ?? []).filter(share => share.by !== person);
/* Every list shared in the hub, as the rows it can be on a Home: the sharer's own among them, as a row of theirs can come from the
   hub's or a group's Home (onceOn says how it shows for them). */
export const sharesFor = (shared: Shared[] | undefined): Row[] => (shared ?? []).flatMap(share => [sharedRow(share), ...share.lists.map(list => sharedListRow(share, list))]);
/* The sharer's own lists once on their Home (worker/shared.ts): a row of lists they shared, which reaches them only from the hub's or a
   group's Home, leaves out each list their My lists or Lists I liked row there shows already. `shelf`: their lists as those two rows
   hold them (worker/shelf.ts), only when the hub reads their Trakt, as only then do those rows show a Trakt list. Which list each is
   (`list`) is known to the Worker and to the sharer alone, so the manager's view of their Home shows the row whole. */
// (`seeNow`: their see-now list, which leads their Watchlist row, so it is left out too: worker/seenow.ts.)
export function onceOn(shared: Shared[] | undefined, person: string, rows: Row[], shelf: {id: string; title: string}[] = [], seeNow?: string): Shared[] {
  const shown = new Set(rows.filter(row => row.on && SHELF_TITLES[row.id]).flatMap(row => tilesOf(shelf.filter(list => /^(trakt|mdblist)-liked\./.test(list.id) === (row.id === 'trakt-liked-lists')), row.tiles).filter(list => !list.hidden).map(list => list.id)));
  if (seeNow) shown.add(seeNow);
  return (shared ?? []).map(share => share.by !== person ? share : {...share, lists: share.lists.filter(list => !list.list || !shown.has(list.list))});
}
/* A row's folders as this Home has them, `tiles` as put together (homeAt): in their own order, each one placed on some Home right after
   the one it was put after (ordered), under its names, hidden or not. A list nobody placed keeps its place among the rest; one new comes
   last, shown. */
export function tilesOf<T extends {id: string; title: string}>(lists: T[], tiles: Tile[] = []): (T & {hidden: boolean})[] {
  const by = new Map(lists.map(list => [list.id, list])), said = new Map(tiles.map(tile => [tile.id, tile]));
  return ordered(lists.map(list => list.id), tiles).map(id => {const list = by.get(id)!, tile = said.get(id); return {...list, title: tile?.title || list.title, hidden: !!tile?.hidden};});
}
/* `home`: the group's changes to the hub's Home (HomeChange, below); `rows`, the whole copy it kept before 13 Dec 2026, kept as it was
   and read only where it has no `home` yet (changesFrom). */
export interface Group {v?: number; id: string; name: string; rows: Row[] | null; home?: HomeChange[]; settings: Overrides; paused?: boolean}
export interface Addon {id: string; name: string; note: string; locked?: boolean; custom?: boolean; url?: string}
/* Player apps known to keep their own copy of the Home rows, by the app name a device shows under Connect (matched whatever
   the case). A label only: a quiet line beside such a device says so. No behaviour hangs off it. */
export const KEEPS_ROWS = ['Nuvio'];
/* A listed server's place under the top (worker/tiers.ts): the next in line, kept ready, or standing by; and whether the site's own checks
   find it failing, since when and why. `until`: one standing by that was the next in line still holds its setups until then (unix
   seconds), a week after (worker/api.ts, keptUntil). */
export interface Tier {role: 'next' | 'standby'; failing?: {since: number; why: 'no answer' | 'refused'}; until?: number; people?: number}
/* The kinds of notification a member of a hub (anyone but its manager) can be sent on their devices (worker/members.ts, worker/push.ts;
   learned:D-NT-2), each with a switch of its own on each device. This is the one gate: with none here, nothing offers a member
   notifications (their switch under You, the offer after joining) and their manager is not shown whether they have them on anywhere.
   Never about being paused or brought back, nor what is out or new to watch (owner, 9 Dec), but for a film they saved themselves
   becoming one they can play (owner, 20 Dec: learned:D-NT-3). Their account's safety too (owner, 25 Dec: learned:D-NT-4). */
/* `optIn`: off on every device until turned on there (kept on the device as '+<id>' among the kinds it lists: worker/push.ts, pushTo). */
export const MEMBER_KINDS: readonly {id: string; title: string; optIn?: true}[] = [
  {id: 'near', title: 'Nearing your daily limit'},
  {id: 'limit', title: 'Daily limit reached'},
  // A play starting that may use up the rest of their daily limit: likely their last today (worker/members.ts, lastPlay; owner, 30 Dec:
  // learned:D-CO-7).
  {id: 'last', title: 'Your last play today'},
  {id: 'trakt', title: 'Trakt needs you to sign in again'},
  // Trakt refusing their own account (worker/trakt.ts, ACCOUNT_REFUSED: locked, or a list or the watchlist full), theirs alone to put right.
  {id: 'refused', title: 'Trakt isn’t taking your plays'},
  {id: 'silent', title: 'An app isn’t sending your progress'},
  // A player of theirs left on one spot, paused or saying it plays, and still reporting, that would use up the rest of their daily limit or
  // has been left 2 hours (worker/members.ts, `paused`; owner, 12 and 25 Dec: learned:D-NT-2); and, widened 30 Dec, their apps busy while
  // nothing of theirs plays, by the same two moments (learned:D-CO-7).
  {id: 'paused', title: 'An app left paused or busy'},
  // Watching together (worker/together.ts): asked to join one; and their watch session: for whoever started it, who joined or left and who a
  // title isn't counted for; for everyone else in it, that the starter ended it; for anyone in it, a play refused while it runs, and how to leave,
  // whose play it is now ("Ada is playing ..."), and that they lead it once they take it.
  {id: 'invite', title: 'Asked to watch together'},
  // Watched with (worker/together.ts, shareEntry; owner, 26 Dec: learned:D-WT-2): someone saying they watched a title with them, with Yes, I
  // did and No, I didn't; their page's Needs a look has the same two.
  {id: 'with', title: 'Someone says you watched with them'},
  // Asked into a profile circle (worker/api.ts, invites): the banner on their page is the fallback.
  {id: 'circle', title: 'Invited to a circle'},
  {id: 'together', title: 'Your watch sessions'},
  // Their year in review, once, on 26 Dec in the evening (worker/year.ts, yearTold; owner, 17 Dec: learned:D-YR-1).
  {id: 'review', title: 'Your year in review'},
  // A film on their watchlist, not out when the hub first saw it there, that they can play now (worker/available.ts; owner, 20 Dec:
  // learned:D-NT-3).
  {id: 'available', title: 'A film you saved is out'},
  // Their account's safety, told whether or not they are paused (owner, 25 Dec: learned:D-NT-4): a player app signed in as them (worker/front.ts,
  // letIn, signedInTold), and whoever runs the hub setting, changing or taking off their profile PIN (worker/api.ts, the person's `pin`).
  {id: 'signin', title: 'A new sign-in on your account'},
  {id: 'pin', title: 'Your PIN changed by the hub’s manager'},
  // Their profile PIN typed wrong 9 times running on a circle's TVs, once, as the hour's wait begins (worker/front.ts, pinOpens; owner,
  // 25 Dec: learned:D-PE-9).
  {id: 'pin-tries', title: 'Someone got your PIN wrong'},
  // Their profile picked on a circle's TV, or switched to there (worker/front.ts, circleToken; owner, 25 Dec: learned:D-NT-4), off until
  // they turn it on.
  {id: 'opened', title: 'Your profile opened on a circle device', optIn: true},
  // Profile circles (worker/api.ts, a circle's members; owner, 25 Dec: learned:D-NT-4): taken out of one by someone else; and, for its
  // managers, someone in it now, by an invitation they accepted or added by whoever runs the hub; and made a manager of one, or handed
  // one whose last manager is no longer in the hub.
  {id: 'circle-out', title: 'Removed from a circle'},
  {id: 'circle-in', title: 'Someone joined your circle'},
  {id: 'circle-manager', title: 'Made a circle manager'},
];
/* The kinds of notification whoever runs the hub gets on their devices, each with a switch of its own on each device, as a member's are
   (owner, 25 Dec: learned:D-NT-6). Every device has them all on until a switch is turned off. The address (ntfy and the rest) gets every
   line, as it has no switches. The hub's own lines that are none of these (a busy database, old setups, no backup, Trakt refusing the
   hub's app) have no switch and always go. The budget's switch is for both of its lines: near it, and at it. */
export const HUB_KINDS: readonly {id: string; title: string}[] = [
  {id: 'budget', title: 'The hub near or at its daily budget'},
  {id: 'hand', title: 'Someone needs a hand'},
  {id: 'limit', title: 'Someone reached their daily limit'},
  {id: 'paused', title: 'A player left paused'},
  {id: 'left', title: 'Someone left the hub'},
  {id: 'servers', title: 'Switched to a backup server'},
  // A stream source added by link that stopped answering, or stopped finding streams, two checks in a row (worker/addons.ts; owner, 25 Dec:
  // learned:D-AD-2): once each time it happens.
  {id: 'addons', title: 'A stream source having trouble'},
];
/* Which of HUB_KINDS a Needs a look line is (worker/needs.ts), by whose it is (`hub`: the hub's own) and its key: the hub at its budget or
   near it (`budget <day> <whole>`, `near <day> <whole>`: hubNear; `budget` alone as kept before 29 Dec); someone past their limit (`limit
   <day> <whole>` as told, `limit` on the page); a paused player of theirs (`paused <device>`); someone who left;
   anything else of someone's (Trakt to sign in to again, MDBList refusing their key, a profile that can't sign in to an app, an app not
   sending progress, apps failing to sign in) needs a hand; a stream source having trouble (`addon <id> <since>`, the hub's own:
   worker/addons.ts) is its own. None: no switch. */
export const hubKindOf = (hub: boolean, key: string) => hub ? key === HUB_NEED || key.startsWith(`${HUB_NEED} `) || key.startsWith('near ') ? 'budget' : key.startsWith('addon ') ? 'addons' : undefined
  : key === 'limit' || key.startsWith('limit ') ? 'limit' : key.startsWith('paused ') ? 'paused' : key === 'left' ? 'left' : 'hand';
/* A notification the hub sent, as the Recent list under each person's own notifications shows it (worker/push.ts, sentOf; learned:D-NT-7):
   when (unix seconds), its title and words as sent, its kind (sentKindOf), and `missed` when it reached none of the places it went to. */
export interface SentNote {at: number; title: string; body: string; kind: string; missed?: true}
/* The kinds a sent notification can be beside those with a switch: the one sent as notifications are turned on, Send a test, and the hub's
   own lines that have no switch (learned:D-NT-6). */
const SENT_KINDS: Record<string, string> = {on: 'Notifications turned on', test: 'A test', hub: 'About the hub'};
/* Which kind a sent notification is, for the list, from what notes_sent keeps (worker/push.ts, noteSent): a member's is its own kind
   (MEMBER_KINDS). The manager's is kept as how it was sent (worker/failover.ts, send: 'acted' or 'needs') with the line it told (`key`):
   a server's line ('acted', and 'needs' keyed "nowhere home <url>", "cover streams <url>" and the like) is Switched to a backup server; a
   Needs a look line ("<person> <its key>", the hub's own under '#hub': worker/needs.ts) is the kind its switch goes by (hubKindOf), or
   About the hub. '' when none is known. */
export const sentKindOf = (manager: boolean, kind: string, key: string) => {
  if (kind === 'on' || kind === 'test') return kind;
  if (!manager) return MEMBER_KINDS.some(one => one.id === kind) ? kind : '';
  if (kind === 'acted' || (kind === 'needs' && /^(nowhere|cover) (home|streams) /.test(key))) return 'servers';
  if (kind !== 'needs') return '';
  const space = key.indexOf(' '), whose = key.slice(0, space), line = key.slice(space + 1);
  return space < 1 ? '' : hubKindOf(whose === '#hub', line) ?? 'hub';
};
/* Its name in the list. */
export const sentKindTitle = (manager: boolean, kind: string) => (manager ? HUB_KINDS : MEMBER_KINDS).find(one => one.id === kind)?.title ?? SENT_KINDS[kind] ?? '';
/* A sign-in to the site, as its list says it (worker/api.ts, signinsOf): its handle, the browser and device it is on, whether it is an
   installed app, when it began and was last used (unix seconds), whether it is this one, and whether notifications are on there. */
export interface SiteSignIn {id: string; label: string; app?: boolean; started: number; used: number; here?: boolean; push?: boolean}
/* Someone a person can pick, to watch with or to say they watched with (worker/together.ts, pickable). */
export interface Pickable {id: string; name: string; circles?: string[]; guest?: boolean; avatar?: string}
export interface Hub {
  /* Notifications on the devices of whoever is signed in (worker/push.ts), once there are any: how many, whether this device is one, and
     the kinds a member turned off on it (MEMBER_KINDS), when the last notification was sent to any (unix seconds), and to how many the
     last one sent did not go through. */
  push?: {devices: number; here?: boolean; off?: string[]; last?: number; failing?: number};
  /* The manifests the Picture sheet reads its avatar packs from, in order (manager only, worker/api.ts, avatarSourcesOf); may be
     empty. */
  avatarSources?: string[];
  /* The sleeve the hub hands the AIOStreams apps (manager only, worker/api.ts, setSleeve; learned:D-TV-3, D-TV-7): `version`, the AIO
     Sleeve built in; `off`; or `url`, a sleeve fetched from there `at` (unix seconds), its sheet `size` bytes, with `failed` when the
     last Fetch again didn't work. From a sleeve.json, `own` is its name and version and `settings` how many app settings it sets;
     a bare stylesheet has neither. Neither `off` nor `url`: AIO Sleeve, the default. */
  sleeve?: {version: string; off?: boolean; url?: string; at?: number; size?: number; own?: {name: string; version: string}; settings?: number; failed?: {at: number; message: string}};
  /* On a person's own page, the name of the hub's sleeve while it sets app settings: their "Use the sleeve’s" row (learned:D-TV-8). */
  sleeveName?: string;
  /* A page the manager set for people to open (Hub, General; worker/notice.ts), sent to everyone signed in to the hub. */
  setupPage?: string;
  /* Watching together and Watched with, on a person's own page (worker/together.ts, shownTo): whether they let anyone in the hub find them
     (`findable`); whom they can pick (learned:D-PE-16), by name, with the circles they share (`circles`, the picker's second line), `guest`
     for a profile nobody opened as their own, and their picture where they share a circle; whom they last asked into a watch session
     (still to be found), the session they are in (who is in it: joined, or asked and not answered yet, each named), each running one
     they were asked into (who asked, named), and each Watched with ask waiting on them (`asks`: who asked, named, the title as said, and
     when the entry was, unix seconds). */
  together?: {findable: boolean; people: Pickable[]; last: string[]; now?: {id: string; starter: string; started: number; people: {id: string; name?: string; joined?: boolean}[]}; invites: {id: string; starter: string; started: number; name?: string}[];
    asks: {id: string; from: string; name?: string; title: string; at: number}[]};
  /* The two servers this site uses unless the hub names its own (the site's settings; manager only). '' where it has none. */
  usual?: {aiostreams: string; aiometadata: string};
  // The hub's database today, against the Free plan's reads (worker/reads.ts, readsOf): the manager's only, and only on the Free plan.
  reads?: {read: number; share: number; past: boolean};
  /* Trakt refusing the hub's own app (worker/trakt.ts, APP_REFUSED; manager only): its first and last 403 since a good answer (hubNeedsOf). */
  traktApp?: {since: number; at: number};
  /* The stream sources added by link that are having trouble (worker/addons.ts; learned:D-AD-2; manager only, and only while one is):
     AddonTrouble, below. Never a source's link. */
  addonTrouble?: AddonTrouble[];
  /* Requests per hour of watching on this hub over its last seven days (worker/requests.ts, rateOf; 400 with too little watching
     to go on), for what a daily limit buys. */
  perHour?: number;
  /* The hub's daily budget (worker/requests.ts, budgetOf): the site's allowance or the hub's own, whichever is smaller; 0 for none,
     and then no daily limit holds. Everyone on the hub gets it, for what their share comes to. */
  dailyBudget?: number;
  /* Manager only: the daily budget they set under General (0 for none), and the site's allowance (DAILY_REQUESTS, 0 for none). */
  budget?: number; allowance?: number;
  /* Manager only: today's requests on this hub so far (worker/requests.ts, todayOf), by app as stored ('site' for this site,
     'other' for an app not known, last) and by person, most first, with what was added to their limit for today (`extra`), and what was
     added to the hub's budget for today (`extra` beside them). Every request, one by one, as written. With them, today's pace (`pace`: worker/requests.ts, paceOf;
     learned:D-CO-4): about where today's count ends (`end`), and when it would reach the budget with what was added (`out`, unix seconds)
     when it ends past it; null without a budget or before enough of the day is done. Each person's last three UTC hours (`hours`: this
     one, the one before, the one before that), as of `at` (unix seconds), for their lead (leadOf; learned:D-CO-7). */
  today?: {apps: {app: string; count: number}[]; people: {id: string; count: number; extra?: number; hours?: [number, number, number]}[]; extra?: number; pace?: {end: number; out: number | null} | null; at?: number};
  /* Manager only, when it did: the hub reached its daily budget today (worker/requests.ts, the cap), with what was added for today
     (`today.extra`). Plays wait for the reset; Needs a look says so, with Add 10% today for the hub. */
  reached?: boolean;
  /* Manager only, when there was any: spans of trouble at the hub's two servers in the last two days (worker/servers.ts), from the
     app calls that passed through the hub: when each started and last saw trouble (unix seconds), its calls and failures. `stood`: kept
     copies of Homes stood in; `opened`: kept copies of titles opened lately stood in (worker/kept.ts). */
  trouble?: {server: 'aiostreams' | 'aiometadata'; since: number; until: number; failed: number; total: number; stood?: boolean; opened?: boolean}[];
  /* Manager only, while there are any: setups left on servers the hub moved away from (worker/native.ts, leftShown), by server: how
     many are still to be removed, of them how many for over 30 days (`late`: tried weekly until the server confirms them gone), and how
     many were given up on before 8 Dec and stay there. By side (`side`): one host may serve both. */
  leaving?: {side: 'home' | 'streams'; host: string; count: number; gaveUp: number; late?: number; name?: string}[];
  /* Manager only, once any title was asked to play: what came back from AIOStreams through people's own setups, the last two weeks
     (worker/servers.ts, countStreams): asked, none because AIOStreams failed, none for a title nobody here has played, found only on
     another try within 10 minutes (`retried`); since (UTC day). */
  streams?: {asked: number; failed: number; none: number; retried: number; since: string};
  /* Manager only, once anyone opened a title to play: what people got, the last two weeks (worker/servers.ts, OPENS; learned:D-AD-5):
     opens, versions on the first ask (`found`), only on a later ask within 10 minutes (`retried`), the rest none; `played`: the app
     reported playing within those 10 minutes; `foundMs` and `playMs`: the waits from the first ask, summed (over found and retried, and
     over played); since (UTC day). Nothing shows it yet. */
  opens?: {opens: number; found: number; retried: number; played: number; foundMs: number; playMs: number; since: string};
  // The background work (manager only): last run (unix seconds), runs counted, calls waiting for Trakt, the last day the
  // Trakt/MDBList check finished, for how many people, and how many are part way through. `every`: how often it runs, in seconds
  // (300, or 60 with RUN_EVERY_MINUTE on: worker/util.ts, runEvery).
  jobs?: {shelved?: number | null; shelves?: number; shelfDue?: number | null; every?: number;
    /* The whole copy's background work (worker/index.ts, util.ts USED): each whole UTC day before today, newest first, the runs in
       which some step had work against the runs made; and the seconds Trakt made this copy wait today (worker/trakt.ts, hold). */
    used?: {day: string; used: number; runs: number}[]; traktWaited?: number;
    /* Which step took those runs, on each of the last three whole days (worker/index.ts, util.ts TOOK; learned:D-ST-3): the runs it took,
       how many it threw in, and for work someone waits on (`late`, how long it may wait for a run: worker/steps.ts) the longest it waited
       for one, in seconds. `spare`: a time-sensitive step's work nobody waits on, counted apart; `late` null for that and for a filler. */
    took?: {day: string; step: string; runs: number; threw: number; spare: boolean; waited: number; late: number | null}[];
    /* The hub's setups are from before an update, and the hub is yet to save them again by itself (worker/foryou.ts, catchUp). */
    updating?: boolean;
    /* The address called when Home changes (worker/notice.ts), as a manager is shown it: its host name, when it was last called
       (unix seconds, 0 for never) and how that went ('ok'; 'trouble', taken by a refresher with trouble of its own; '404'; 'none' for
       no answer; or '3xx', '4xx', '5xx': worker/notice.ts, learned:L-RF-01), and whether a call is
       waiting its turn (`again`: the one second try after a call that failed). null: none set. The address itself is sent to the
       manager's own session only. */
    notice?: {address: string; host: string; at: number; result: string | null; waiting: boolean; again: boolean} | null;
    /* Recommended rows worked out by the hub (worker/recs.ts): the last time for anyone here, for how many people, and the oldest still kept. */
    recsAt?: number | null; recs?: number; recsDue?: number | null;
    /* The last night's credits (worker/credits.ts): when, how many starts of something new, how many owed to a row, how many found by a
       search and carried on from Continue Watching or Next Up, and how many others in the hub had started in the fortnight before. */
    creditsAt?: number | null; creditsStarts?: number | null; creditsOwed?: number | null; creditsSearched?: number | null; creditsContinued?: number | null; creditsSpread?: number | null;
    /* With it, the last 7 days' new titles started, from a Home row and searched for (the headline: worker/credits.ts, start_days; as
       JSON), and how many people's country changed that night (worker/where.ts). */
    creditsWeek?: string | null; creditsMoved?: number | null;
    /* Up Next and New for you looked up by the hub for people without Trakt (worker/ahead.ts): the same three. */
    aheadAt?: number | null; aheads?: number; aheadDue?: number | null;
    /* Ratings looked up for content limits (worker/limit.ts): the last look for anyone here, and how many titles wait for one. */
    ratedAt?: number | null; titlesAt?: number | null; momentsAt?: number | null;
    /* When Activity's notes older than half a year last went, for every hub at once (worker/forget.ts). */
    forgotAt?: number | null;
    // When setups left on an old server were last removed, and how many of this hub's wait (worker/native.ts, leaving): only once there were any.
    leftAt?: number | null; leftDue?: number;
    // When the hub's AIOStreams setup was last given to another listed Streams server, and how many are behind (worker/native.ts, ready).
    streamsAt?: number | null; streamsBehind?: number;
    /* Each person's AIOMetadata setup kept on the other Home servers listed (worker/native.ts, homesReady): when that last ran, and how many
       people are behind on one of them. Only once there were any. */
    homesAt?: number | null; homesDue?: number;
    /* Copies of people's history on their own servers (worker/history.ts), only once there is one: when the last was made (unix seconds), how many are
       kept, and how many were too big to keep (the copy kept before stays). */
    historyAt?: number; historyKept?: number; historyBig?: number; historyToCopy?: number; historyMoving?: number; historyMoved?: number;
    // History brought from other apps (worker/brought.ts): when one was last read back here (seconds), and how many wait to be.
    broughtAt?: number | null; broughtDue?: number;
    // When the last backup was begun (worker/backup.ts), once there was one; when the hub was made (unix seconds), for Needs a look's
    // backup line (hubNeedsOf).
    backupAt?: number; made?: number;
    // When Needs a look was last read for the notification address (worker/needs.ts), once it was.
    needsAt?: number | null;
    // When a stream source added by link was last checked (worker/addons.ts), once one was.
    addonsAt?: number | null;
    /* A year in review (worker/year.ts): when someone's was last worked out here, for how many people, and when the notifications about
       it went and to how many (learned:D-YR-1). */
    yearAt?: number | null; yearMade?: number; yearToldAt?: number | null; yearTold?: number;
    /* "<title> Is Now Available" (worker/available.ts): when someone was last looked at for it, and how many films people were told of. */
    availableAt?: number | null; availableTold?: number;
    /* The lists under the ready-made folders and rows (worker/listcheck.ts): the last run, what the last whole check found gone or nearly
       empty (by where each shows, and why), how many did not answer in it, when it ended, and how many are left of the one under way. */
    listsAt?: number | null; listsBad?: string[]; listsUnknown?: number | null; listsChecked?: number | null; listsLeft?: number | null;
    /* The Services folders the last day's round made without everything they go on answering (worker/services.ts), by name. */
    servicesMissed?: string[];
    /* The Services folders (worker/services.ts): the last run of it, how many services a day's round is for, and how many are left of it. */
    keptAt?: number | null; keptDue?: number; servicesAt?: number | null; servicesOf?: number | null; servicesLeft?: number | null; rating?: number; last: number | null; runs: number | null; since: number | null; ran: number | null; waiting: number; checked: string | null; people: number; checking: number;
    /* For you (each person's apps on their own AIOMetadata only): people picked for today of everyone, the last pick, whether the
       hub's apps are waiting to be brought in step, and the UTC hour picking starts. */
    picked?: number; pickedAt?: number | null; everyone?: number; syncing?: number; syncingSince?: number | null; forYouHour?: number;
    /* The UTC hour the day's other work starts (src/graph.ts, DAILY_HOUR), and the Recommended rows' own (recs.ts, dayHour). */
    dailyHour?: number; recsHour?: number;
    /* Trakt sync (worker/sync.ts): the last good pass for anyone here, and how many have it on. */
    matched?: number | null; matching?: number;
    /* Bringing places level (worker/level.ts): the last step for anyone here, and for how many people it is under way. */
    levelAt?: number | null; levelling?: number;
    /* "Sync my watchlist too" (worker/hearts.ts): the last look that went well for anyone here, and how many have it on. */
    hearted?: number | null; hearting?: number;
    /* What was watched here and MDBList lacks (worker/sync.ts, leftovers): the last finished look for anyone here, and how many
       have MDBList sync on. */
    listed?: number | null; listers?: number;
    /* Until when Trakt asked the hub to wait (unix seconds; worker/trakt.ts, traktPause): one wait for the whole site, so nothing
       goes to Trakt for anyone until then. Missing when there is none, or it is over within seconds. */
    traktUntil?: number};
  // In a person's view: their manager's own sign-in is set aside in this browser, to go back to.
  manager?: boolean;
  /* People here who shared lists with the hub (worker/shared.ts), the first to share first; missing when there are none. */
  shared?: Shared[];
  /* Profile circles (worker/api.ts, worker/front.ts): to a person, the circles they are in with their usernames and their own
     pending invitations; to the manager, every circle with their logins and invitations; and a person's own pending invitations. */
  circles?: Circle[]; circleInvites?: CircleInvite[];
  // A member's own Needs a look, on their own page alone (worker/api.ts, state; learned:D-NT-8). Never in the manager's view.
  ownNeeds?: OwnNeed[];
  /* A member's own, with a daily limit (worker/api.ts, state; owner, 30 Dec: learned:D-CO-7): how much of it today's count has used, as a
     whole percent, and their lead (leadOf), its end as a percent of the limit too (`ends`), never a count or the hub's budget. */
  ownToday?: {used: number; lead?: Omit<Lead, 'end'> & {ends: number}};
  // forYouHour: the UTC hour the day's For you picking starts.
  // syncEvery: about how many minutes pass between one person's looks at Trakt while they use their apps (worker/sync.ts, turnEvery;
  // about an hour otherwise). subsource: the hub keeps a SubSource key (worker/api.ts, subsourceKey); never the key itself.
  forYouHour?: number; syncEvery?: number; v?: number; serverName?: string; tmdb?: boolean; mdblist?: boolean; mdblistAccount?: string | null; subsource?: boolean; scrobble?: boolean; webPlayer?: string; traktClient?: string; metaUrl?: string; missing?: string[];
  // The other Streams servers listed, in order, for the manager: the sources each does not offer, and whether the hub's setup there is in step.
  // `refused`: one not in step keeps turning the hub's setup down (worker/native.ts, REFUSED).
  streamsAlso?: ({url: string; missing: string[]; ready: boolean; refused?: boolean} & Tier)[];
  // The other Home servers listed, in order, for the manager: how many of the people with a setup in use have theirs kept there in step, of how
  // many; `refused` as above.
  homesAlso?: ({url: string; ready: boolean; done?: number; of?: number; refused?: boolean} & Tier)[];
  // The names the manager gave servers on the lists, by host (worker/api.ts, setHostName), for the manager, once there are any: shown over
  // the tracker's name, and over the address.
  hostNames?: Record<string, string>;
  // What the hub did or needs by itself (worker/failover.ts), for the manager, only when there is any: the last move while it is on the
  // server it moved to (`done` of `of` switched while some are still to be), where streams come from while the first fails, Needs a look's
  // lines, the servers whose own check is failing (`failing`: the one in use, with the last time; a listed one's hourly check, `hourly`),
  // and where notifications go with how the last one went.
  failover?: {moved?: {at: number; from: string; to: string; people: number; done?: number; of?: number}; streams?: {from: string; since: number; was: string}; needs?: string[]; failing?: {side: 'home' | 'streams'; url: string; at?: number}[]; leaving?: {side: 'home' | 'streams'; url: string; left: number; of: number; held?: true}[]; notify?: {address: string; host: string; at: number; result: string | null}}; traktLink?: string; name: string; code: string; hostUrl: string; services: string[]; addons: Addon[]; defaults: Settings; rows: Row[]; home?: HomeChange[]; groups: Group[]; people: Person[];
  me: {name: string; theme: 'dark' | 'light' | 'auto'; accent?: Accent; passkeys: {id: string; name: string; added: string}[]};
}

const row = (id: string, title: string, kind: string, source: string, on = true, covers?: Cover[]): Row => ({id, title, kind, source, origin: 'hub', on, core: true, ...(covers ? {covers} : {})});
// Collection names and cover art mirror a real layout; cover images are public artwork.
/* The shared rows of folders. Each folder opens films, shows, or both together (`kinds`: a source each, in worker/collections.json), and
   is known by its picture; `was` and `titles` are pictures and names it had before (scripts/covers.py keeps a replaced picture in `was`),
   read as what it is now (current, below). */
export type Kind = 'movie' | 'series' | 'all';
interface ShippedFolder {title: string; image: string; kinds: Kind[]; was?: string[]; titles?: string[]}
const collections = shipped as {row: string; title: string; folders: ShippedFolder[]}[];
const COLLECTION = new Map(collections.map(item => [item.row, item])), folderOf = (row: string, image: string) => COLLECTION.get(row)?.folders.find(folder => folder.image === image || folder.was?.includes(image));
const countOf = (id: string) => `${COLLECTION.get(id)!.folders.length} folders`, coversOf = (id: string): Cover[] => COLLECTION.get(id)!.folders.map(({title, image}) => ({title, image}));
const folders = (id: string): Row => row(id, COLLECTION.get(id)!.title, 'Collection', countOf(id), true, coversOf(id));
/* The Home a new hub starts with, top to bottom, in the order someone uses it of an evening:
   - act on it tonight: New for you (what just came out of what they watch), their Watchlist, then two pick places, the day's best two;
   - chosen for you: the two Recommended rows;
   - what's popular: the two Trending rows, then a pick place;
   - browse: by service and by genre, then a pick place;
   - evergreen: the two Top Rated rows, then a pick place, the day's weakest;
   - the themed collections, opened least, so lowest of the rows that are on;
   - look back: Recently Watched.
   Off, at the end: Up Next (the player's own Continue watching and Next Up cover most of it) and the two Popular rows.
   The person's own rows are in it like any other, each in its place, for everyone (rowsOf).
   The pick places are in it too, filled for each person on their own setup, best first (learned:L-PK-03). One rule for every row
   here that has nothing for someone right now (learned:D-RW-4): it is on none of their apps, it waits in its place on their Home on
   the site saying why and what fills it (waitingRows), and it comes onto their apps by itself once it has something, so a row on this
   Home costs nothing to someone it has nothing for. Their own rows, whether known empty or not fillable yet (no account, nothing
   watched or downloaded), stay in their setup and the list of their libraries leaves them out (worker/rows.ts, EMPTY). A pick place
   with no pick today and My lists or Lists I liked with no list are not sent to their setup at all (worker/native.ts, forYouOf,
   homeOf): there is no catalog to keep for them.
   Only a new hub: a Home saved before keeps its rows as they are, and a row it does not hold still takes its place and its
   start from traktRows and withForYou, below, as it did. */
const mine = (id: string, on?: boolean): Row => {const from = traktRows().find(item => item.id === id)!; return {...from, origin: 'hub', ...(on === undefined ? {} : {on})};};
export const defaultRows = (): Row[] => [
  mine('new-for-you', true), mine('watchlist'),
  nowRow(), placeRow(1), mine('recommended-movies'), mine('recommended-series'),
  row('trakt-lists', 'My lists', 'Collection', 'Trakt or MDBList'), row('trakt-liked-lists', 'Lists I liked', 'Collection', 'Trakt or MDBList'),
  row('trending-movies', 'Trending Movies', 'Movies', 'TMDB'),
  row('trending-series', 'Trending Shows', 'Series', 'TMDB'),
  placeRow(2),
  folders('movies-by-service'), folders('movies-by-genre'),
  placeRow(3),
  row('top-movies', 'Top Rated Movies', 'Movies', 'TMDB'),
  row('top-series', 'Top Rated Shows', 'Series', 'TMDB'),
  placeRow(4),
  folders('mixed-genre'),
  mine('recently-watched'), mine('up-next', false),
  row('popular-movies', 'Popular Movies', 'Movies', 'TMDB', false),
  row('popular-series', 'Popular Shows', 'Series', 'TMDB', false),
];
// A person's own rows, from their accounts and their watching, sit above the shared ones: saved first, then picked for them.
// Up Next and New for you start off: the player's own Continue watching and Next Up cover most of it.
// One Watchlist, from Trakt, MDBList or both merged. Recommended is worked out from what they watched (recs.ts on the Worker),
// with Trakt's own recommendations mixed in when Trakt is connected. Up Next and New for you are Trakt's, or without Trakt worked out from what they watch here and their
// watchlist (ahead.ts). Recently Watched is one row fed by whichever of their accounts and their watching here they have (feedOf, below).
export const traktRows = (): Row[] => [
  {id: 'watchlist', title: 'Watchlist', kind: 'Movies & shows, newest first', source: 'Trakt', origin: 'own', on: true, core: true},
  {id: 'recommended-movies', title: 'Recommended Movies', kind: 'Movies', source: 'Trakt', origin: 'own', on: true, core: true},
  {id: 'recommended-series', title: 'Recommended Shows', kind: 'Series', source: 'Trakt', origin: 'own', on: true, core: true},
  {id: 'up-next', title: 'Up Next', kind: 'Series', source: 'Trakt', origin: 'own', on: false, core: true},
  // New episodes of the shows they watch, and movies on their watchlist that are out to stream now (rows.ts on the Worker).
  {id: 'new-for-you', title: 'New for you', kind: 'Movies & shows, newest first', source: 'Trakt', origin: 'own', on: false, core: true},
  // Looking back comes last: Continue Watching and Next Up already cover picking something up again.
  {id: 'recently-watched', title: 'Recently Watched', kind: 'Movies & shows, latest first', source: 'Trakt', origin: 'own', on: true, core: true},
];
export const TRAKT_IDS = new Set(traktRows().map(row => row.id));
/* What each account-driven row is and how it is put together, as one plain line: shown where the row is edited and in Add row.
   The facts are the Worker's: New for you, Up Next, the Watchlist and Recently Watched in rows.ts, Recommended in recs.ts (worked
   out from what was watched, with Trakt's own mixed in), the two rows of Trakt lists in shelf.ts. `source` is the row's own, as
   their Home has it (personRows, below): it says which form a row with more than one takes. `mine`: said to the person
   themselves. One rule for the rows that follow their watching (Recently Watched, Up Next, New for you): the line names each
   account that feeds the row for this person, and their watching here where that adds to it (feedOf, below). */
export const said = (parts: string[]) => parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? '';
export function aboutRow(row: {id: string; source: string}, mine = true, limit: Limit = 'all'): string | undefined {
  const you = mine ? 'you' : 'they', your = mine ? 'your' : 'their', Your = mine ? 'Your' : 'Their', kind = row.id === 'recommended-movies' ? 'Movies' : 'Shows';
  // The account or accounts a row of their lists is filled from ("Trakt", "MDBList", "Trakt and MDBList"; "Trakt or MDBList" while it waits for one).
  const where = ['Trakt', 'MDBList', 'Trakt and MDBList', 'Trakt or MDBList'].find(name => name === row.source.split(' · ')[0]) ?? 'Trakt';
  // What feeds a row that follows their watching (fedBy, below), and what it has beyond their Trakt.
  const from = fedBy(row.source), beyond = [...(from.lists ? [`${your} MDBList`] : []), ...(from.here ? [`${your} apps`] : [])].join(' or ');
  switch (row.id) {
    // Shows they downloaded here count as followed too (ahead.ts), as interest: never as watched.
    case 'new-for-you': return !from.trakt ? (from.lists ? `New episodes of shows ${you} ${from.here ? 'watch or download' : 'download'} in ${your} apps or have on ${your} MDBList, and watchlist movies now out to stream. Newest first, checked once a day. A title leaves once ${you} start it.`
        : `New episodes of shows ${you} watch or download in ${your} apps, newest first, checked once a day. A show leaves once ${you} start the new episode.`)
      : `From ${your} Trakt: new episodes of shows ${you} watch and watchlist movies out on disc or to stream, as Trakt dates them, newest first. A title leaves once ${you} start it.${beyond ? ` Anything only in ${beyond} is added, and shows ${you} downloaded in ${your} apps, checked once a day.` : ` Shows ${you} downloaded in ${your} apps are added, checked once a day.`}`;
    case 'recommended-movies': case 'recommended-series': return row.source !== 'Trakt'
      ? `${kind} like the ones ${you} watched or downloaded lately, a few from each in turn, worked out once a day. What ${you} watched, downloaded or have on a watchlist is left out.`
      : `${kind} Trakt recommends for ${mine ? 'you' : 'them'}, mixed with ${kind.toLowerCase()} like the ones ${you} watched or downloaded lately. What both suggest comes first. What ${you} watched, downloaded or have on a watchlist is left out.`;
    case 'up-next': return !from.trakt ? `Shows ${you} watch ${[...(from.here ? [`in ${your} apps`] : []), ...(from.lists ? [`on ${your} MDBList`] : [])].join(' or ') || `in ${your} apps`} that have a next episode out, the ones ${you} watched most lately first.`
      : `From ${your} Trakt: shows with an episode ${you} haven’t watched yet, the ones ${you} watched most lately first.${beyond ? ` Shows only in ${beyond} come after.` : ''}`;
    case 'watchlist': return row.source === 'Trakt and MDBList' ? `${Your} Trakt and MDBList watchlists as one list, newest added first. A title on both shows once.` : `${Your} ${['MDBList', 'Trakt or MDBList'].includes(row.source) ? row.source : 'Trakt'} watchlist, newest added first.`;
    case 'recently-watched': return `What ${you} watched lately, newest first, each show once. From ${said([...(from.trakt ? [`${your} Trakt history`] : []), ...(from.lists ? [`${your} MDBList`] : []), ...(from.here || !(from.trakt || from.lists) ? [`what ${you} finished in ${your} apps`] : [])])}.`;
    case 'trakt-lists': return `${Your} own ${where} lists, a tile for each. Opening a tile shows that list. Checked once a day.`;
    case 'trakt-liked-lists': return `${where} lists ${you} liked, a tile for each. Opening a tile shows that list. Checked once a day.`;
    // The shared rows of folders (worker/native.ts, homeOf): each folder is a public list of films and one of shows, taken in turn,
    // each asked for in the list's own order (sort 'default'), so the hub does not choose the order. Under a content limit a
    // service's folder is two TMDB searches instead, sorted by popularity (serviceOf, below).
    case 'movies-by-service': return limit === 'all' ? 'A tile for each streaming service, movies and shows in turn. Most start with what’s on top on it in the US, worked out once a day: its Top 10, its most popular and well rated, what’s new on it and what’s trending. The rest, and what comes after, is a public list in its own order, or TMDB’s most popular first.'
      : 'A tile for each streaming service. Each opens the movies and shows on that service that fit the content limit, in turn, the most popular on TMDB first.';
    // Without a limit most folders are the hub's (worker/services.ts): the list and TMDB's most popular of the theme, rated, together.
    case 'movies-by-genre': return limit === 'all' ? 'A tile for each genre or theme, movies and shows in turn. Most start with a public list mixed with TMDB’s most popular and well rated in that genre, the list counting twice, worked out once a day. The rest, and what comes after, is the list in its own order, or TMDB’s most popular first. Some have only movies, or only shows.'
      : 'A tile for each genre or theme. Each opens the movies and shows in it, in turn, in the order their source has them: a public list’s, or TMDB’s most popular first. Some have only movies, or only shows.';
    // The world's Trending rows, by where each person watches (PLACED, below; worker/where.ts; learned:D-RC-2). Under a limit, nothing
    // more than its line.
    case 'trending-movies': case 'trending-series': {
      if (limit !== 'all') return undefined;
      return `The ${row.id === 'trending-movies' ? 'movies' : 'shows'} most watched on streaming services where ${you} watch: each service’s latest Top 10 there, put together, a title on several first. Where that is: the country most of ${your} plays came from in the last 30 days, changing only when most come from somewhere else, or the one picked under Where ${you} watch. With no country known, or none with Top 10s, the world’s.`;
    }
    // Themes rather than genres, movies and shows together: public lists too (Letterboxd's, and one of MDBList's), each as it comes.
    case 'mixed-genre': return 'A tile for each theme, each opening a public list of movies and shows on that theme, in that list’s own order.';
  }
  // Lists someone here shared (worker/shared.ts): read from their Trakt, so it needs no account of the viewer's.
  if (isSharedList(row.id)) return 'A Trakt list someone here shared with the hub. If they stop sharing it, it goes.';
  if (isShared(row.id)) return 'Trakt lists someone here shared with the hub, a tile for each. Opening a tile shows that list in its own order. A list they share later is added, and one they stop sharing goes.';
  return undefined;
}
/* Which accounts a person has connected: Trakt (to the hub, or the older way through AIOMetadata), and an MDBList key; whether
   the hub can show something they watched (Trakt connected to the hub, an MDBList key, or a play here); and `interest`, whether a
   title's file was fetched here (played or downloaded), which Recommended and New for you go on too. */
export interface Linked {trakt: boolean; lists: boolean; watched: boolean; kids?: boolean; interest?: boolean; synced?: boolean}
/* Up Next (Trakt's progress, made by the hub) is offered only to someone with Trakt connected and their Trakt sync off: the one case
   their app's own Next Up cannot cover, as it knows only what they play here. With sync on, what they watch anywhere is marked here
   too; without Trakt, the hub's Up Next is what they play here, as the app's is. A hub's or group's Home with it on gives it to those
   people alone; a Home of someone's own with it on keeps it, to switch off (learned:D-RW-1). `synced`: their Trakt sync is on. */
export const nextFor = (has: Linked) => has.trakt && !has.synced;
/* Whether a person's own row can be filled for them yet: the Watchlist with Trakt or MDBList, Recently Watched once there is
   something to put in it (from Trakt, else MDBList, else what they played here), Up Next with Trakt or once they watched something,
   and Recommended and New for you also once they downloaded something (a download is interest, never watched). None of them needs
   Trakt. One that can't be filled yet is on their Home all the same, in its place, and waits there as any row with nothing in it
   does (waitingRows, below; learned:D-RW-4). */
export const reaches = (id: string, has: Linked) => id === 'recently-watched' ? has.watched : id === 'watchlist' ? has.trakt || has.lists
  : id === 'up-next' ? has.trakt || has.watched : has.trakt || has.watched || !!has.interest;
/* The account a row waits for, as Add row and the row's sheet say it ("Needs Trakt or MDBList"): '' when it can be filled already,
   or waits for watching rather than an account. Only the Watchlist waits for an account. */
export const needOf = (id: string, has: Linked) => id === 'watchlist' && !reaches(id, has) ? 'Trakt or MDBList' : '';
/* One rule for a row on someone's own Home that has nothing for them right now (learned:D-RW-4): it is on none of their apps, it
   stays in its place on their Home here, dimmed, and says why and what fills it: a short `line` on the row, the whole of it as a
   sentence (`said`) in its sheet, always in one shape ("<why>, so it’s on none of your apps. It comes on by itself once <what
   fills it>."). It comes onto their apps by itself once it has something. `connect`: the account it waits for, to connect under
   Accounts. `mine`: said to the person themselves ("you"), else to their manager ("they").
   waitingRows gives the rows that can't be filled yet, from what they have connected and done (reaches), and the two rows of their
   lists from what the hub last found of those (`shelf`: when that was worked out, 0 or missing while it is not, and each list's
   kind). A row the hub found empty from a whole read (emptyWait; worker/rows.ts, EMPTY) and a daily row with no pick today
   (src/home.tsx, placeWait) say theirs in the same shape. */
export interface Waiting {line: string; said: string; connect?: string}
export const waitIn = (why: string, fills: string, mine: boolean) => `${why}, so it’s on none of ${mine ? 'your' : 'their'} apps. It comes on by itself once ${fills}.`;
export const emptyWait = (mine: boolean): Waiting => ({line: 'Nothing in it now', said: waitIn('Nothing in it now', 'it has something', mine)});
export function waitingRows(rows: Row[], has: Linked, mine = true, shelf?: {at?: number; tiles?: {liked?: boolean}[]}): Record<string, Waiting> {
  const you = mine ? 'you' : 'they', your = mine ? 'your' : 'their', out: Record<string, Waiting> = {};
  // What they have yet to do in their apps, for a row that follows their watching.
  const doing: Record<string, string> = {'recently-watched': `${you} finish something in ${your} apps`, 'up-next': `${you} watch a show in ${your} apps`,
    'recommended-movies': `${you} watch or download something in ${your} apps`, 'recommended-series': `${you} watch or download something in ${your} apps`, 'new-for-you': `${you} watch or download a show in ${your} apps`};
  const account = (need: string): Waiting => ({line: `Needs ${need}`, said: waitIn(`Needs ${need}`, `${you} connect one`, mine), connect: need});
  for (const row of rows) {
    if (!row.on) continue;
    if (TRAKT_IDS.has(row.id) && !reaches(row.id, has)) out[row.id] = needOf(row.id, has) ? account(needOf(row.id, has)) : {line: `Fills once ${doing[row.id]}`, said: waitIn('Nothing in it yet', doing[row.id], mine)};
    else if (SHELF_TITLES[row.id] && !has.trakt && !has.lists) out[row.id] = account('Trakt or MDBList');
    else if (SHELF_TITLES[row.id] && shelf?.at && !shelf.tiles?.some(tile => !!tile.liked === (row.id === 'trakt-liked-lists'))) {
      // Where their lists come from (personRows: the row's source), "Trakt or MDBList" with both.
      const from = row.source.split(' · ')[0], on = from === 'Trakt and MDBList' ? 'Trakt or MDBList' : from === 'MDBList' ? 'MDBList' : 'Trakt';
      out[row.id] = row.id === 'trakt-lists' ? {line: `Fills once ${you} make a list on ${on}`, said: waitIn('No list yet', `${you} make one on ${on}`, mine)}
        : {line: `Fills once ${you} like a list on ${on}`, said: waitIn('No liked list yet', `${you} like one on ${on}`, mine)};
    }
  }
  return out;
}
/* The two rows of a person's own lists (shelf.ts on the Worker): "My lists" and "Lists I liked", from their Trakt, their MDBList
   or both in one row. Their pill says which ("Your Trakt", "Your Trakt and MDBList": pillOf), so the name does not need to; one the
   person renamed keeps their name. Ids, addresses and catalogs are as they were when only Trakt filled them. */
export const SHELF_TITLES: Record<string, string> = {'trakt-lists': 'My lists', 'trakt-liked-lists': 'Lists I liked'};
/* A Home's rows as they read today, with nothing stored rewritten: a folder row's count and folders from what ships now (foldersNow), the
   Watchlist's source from today's, and every pick place by the one name (PLACE_SHOWN). */
export const current = (rows: Row[]): Row[] => rows.map(row => {
  if (COLLECTION.has(row.id)) return {...row, source: countOf(row.id), ...(row.covers ? {covers: foldersNow(row.id, row.covers)} : {})};
  if (row.id === 'watchlist') return {...row, source: traktRows().find(item => item.id === 'watchlist')!.source};
  return isPlace(row.id) && row.title !== PLACE_SHOWN.title ? {...row, ...PLACE_SHOWN} : row;
});
/* A row's folders as they are known now, each once: one known by a picture or a name it had before reads as it is now. */
function foldersNow(id: string, covers: Cover[]): Cover[] {
  const out = new Map<string, Cover>();
  for (const cover of covers) {
    const folder = folderOf(id, cover.image), image = folder?.image ?? cover.image, hidden = 'hidden' in cover && cover.hidden;
    if (!out.has(image)) out.set(image, {title: folder?.titles?.includes(cover.title) ? folder.title : cover.title, image, ...(hidden ? {hidden: true} : {})});
  }
  return [...out.values()];
}
/* Rows on the same Home with the same name, on together and from different places, each say where they come from ("Top 250 ·
   TMDB", "Top 250 · MDBList"); otherwise the plain name. Only what is shown changes: the name kept stays the plain one. */
const placeOf = (row: Row) => row.source.split(' · ')[0];
const plainName = (row: Row) => {const tail = ` · ${placeOf(row)}`; return row.title.endsWith(tail) ? row.title.slice(0, -tail.length) : row.title;};
export function named(rows: Row[]): Row[] {
  const places = new Map<string, Set<string>>(), key = (row: Row) => plainName(row).trim().toLowerCase();
  for (const row of rows) if (row.on) places.set(key(row), (places.get(key(row)) ?? new Set()).add(placeOf(row)));
  return rows.map(row => {
    const title = row.on && (places.get(key(row))?.size ?? 0) > 1 ? `${plainName(row)} · ${placeOf(row)}` : plainName(row);
    return title === row.title ? row : {...row, title};
  });
}
/* A Home's rows with each of a person's own rows in its place: where this Home put it, else right after the one before it in
   traktRows() (the first at the top). A hub or group Home keeps them for everyone, filled for each
   person from their own accounts and watching (one with nothing for them waits: waitingRows): that is how the manager places them and
   chooses whether each starts on. */
export const placed = (rows: Row[]): Row[] => named(placeAll(rows));
function placeAll(rows: Row[]): Row[] {
  const out = [...current(rows)], all = traktRows();
  all.forEach((row, n) => {if (!out.some(item => item.id === row.id)) out.splice(n ? out.findIndex(item => item.id === all[n - 1].id) + 1 : 0, 0, {...row, origin: 'hub'});});
  return out;
}
/* A row of what someone here shared, as it stands now: whose it is and how many lists, and the name it came with unless it was
   renamed on this Home (a collection's name, by not starting with "Shared by"; a list's, by its tile). `core` is from when every
   Home was given the collection (until 2026-12-03); now it is a row like any other that was added. */
const sharedNow = ({core: _, ...row}: Row, now: Row): Row => ({...row, kind: now.kind, source: now.source, title: isSharedList(row.id) ? row.tiles?.[0]?.title ?? now.title : row.title.startsWith('Shared by ') ? now.title : row.title});
/* A hub's or a group's Home with the lists shared in the hub as they stand now: one no longer shared leaves, the rest named and
   counted as now (learned:D-SH-1). */
export function sharesOn(rows: Row[], shared: Shared[] | undefined): Row[] {
  const offered = new Map(sharesFor(shared).map(row => [row.id, row]));
  return rows.filter(row => !fromShare(row.id) || offered.has(row.id)).map(row => fromShare(row.id) ? sharedNow(row, offered.get(row.id)!) : row);
}
/* ---------- a Home kept as its changes (learned:D-HM-1) ---------- */
/* Every Home is the one above it with this level's changes: the hub's on the starting Home (START), a group's on the hub's, a person's
   on their group's (the hub's, where the group changed nothing). Each part of a row is changed here or follows the Home above on its
   own, as a setting does: on or off, its name, its place and Shuffle, and each of its folders' place, name and switch. A change above
   reaches every Home below that has not changed that part, and never one that has.
   - `after`: a place changed here, right after that row (null: first), so dragging one row changes that row alone, and every other
     keeps the order above. A row moved again is the latest moved (ordered).
   - `added`: a row added here, whole: this Home's own (a list, a shared row, a ready-made row, a daily row from Add row). Removing it
     drops the entry. Its other fields change it as they change any row.
   - `folders`: a folder's place, name and switch, known by its picture (a collection's folder) or its list's or part's id (tiles).
   An entry that sets nothing follows wholly, and is not kept. */
export interface FolderChange {id: string; after?: string | null; title?: string; hidden?: boolean}
export interface HomeChange {id: string; added?: Row; on?: boolean; title?: string; shuffle?: boolean; after?: string | null; folders?: FolderChange[]; auto?: true}
/* A level's Home as stored: its changes (`home`) since 13 Dec 2026. Before that, a whole copy (`rows`), or for a person following the
   Home above, the rows they switched (`picks`, until 3 Dec). The copy is kept as it was; a level with `home` never reads it again. */
export interface Kept {rows?: Row[] | null; home?: HomeChange[]; picks?: Record<string, boolean>}
type Move = {id: string; after?: string | null};
/* An order: `natural` with each of `moves` put right after the one it names (null: first). Moves are taken in turn, so of two after the
   same one the later is nearer to it; one after a row that moves too waits for that row. One after a row not here is after where that
   row was put, where it was moved too, else it keeps its natural place; so does one in a loop. Only ids in `natural` come out. */
export function ordered(natural: string[], moves: Move[] = []): string[] {
  const known = new Set(natural), last = new Map<string, string | null>();
  for (const move of moves) if (move.after !== undefined) {last.delete(move.id); last.set(move.id, move.after);}
  const anchor = (after: string | null): string | null | undefined => {
    for (const seen = new Set<string>(); after !== null && !known.has(after);) {
      if (seen.has(after) || !last.has(after)) return undefined;
      seen.add(after); after = last.get(after)!;
    }
    return after;
  };
  const out = natural.filter(id => !last.has(id));
  const back = (id: string) => {const n = natural.indexOf(id); let at = 0; for (let k = n - 1; k >= 0; k--) {const i = out.indexOf(natural[k]); if (i >= 0) {at = i + 1; break;}} out.splice(at, 0, id);};
  let left = [...last].filter(([id]) => known.has(id)).map(([id, after]) => ({id, after: anchor(after)}));
  while (left.length) {
    const wait: typeof left = [];
    for (const move of left) {
      if (move.after === undefined) back(move.id);
      else if (move.after === null) out.unshift(move.id);
      else {const at = out.indexOf(move.after); if (at >= 0) out.splice(at + 1, 0, move.id); else wait.push(move);}
    }
    if (wait.length === left.length) {wait.forEach(move => back(move.id)); break;}
    left = wait;
  }
  return out;
}
/* The fewest places that turn `base` into `target`: the longest run both keep in the same order stays, and each other one is put right
   after the one before it in `target` (an id only in `target` too). For a Home, or an order of kinds, kept whole until 13 Dec 2026. */
export function movesFrom(target: string[], base: string[]): {id: string; after: string | null}[] {
  const at = new Map(base.map((id, n) => [id, n])), both = target.filter(id => at.has(id)), seq = both.map(id => at.get(id)!);
  const runs = seq.map(() => 1), back = seq.map(() => -1);
  seq.forEach((value, i) => {for (let j = 0; j < i; j++) if (seq[j] < value && runs[j] + 1 > runs[i]) {runs[i] = runs[j] + 1; back[i] = j;}});
  const stays = new Set<string>();
  for (let i = runs.length ? runs.indexOf(Math.max(...runs)) : -1; i >= 0; i = back[i]) stays.add(both[i]);
  return target.flatMap((id, n) => stays.has(id) ? [] : [{id, after: n ? target[n - 1] : null}]);
}
/* A Home as every level reads it: its rows under today's ids (current), each of a person's own rows in its place (placed, without the
   names said twice) and the pick places (withForYou). A copy kept before is read the same way, so the two compare row by row. */
const whole = (rows: Row[]) => auto(rows, withForYou(placeAll(rows)));
/* A copy that held no pick place (for-you-N) had them put in by withForYou as it was read: those are `auto` (Row). */
const auto = (copy: Row[], rows: Row[]) => copy.some(row => PLACE.test(row.id)) ? rows : rows.map(row => isPlace(row.id) && !copy.some(item => item.id === row.id) ? {...row, auto: true as const} : row);
/* The starting Home (defaultRows), which the hub's Home is kept against. */
export const START = () => whole(defaultRows());
/* Tiles kept in their order before 13 Dec 2026 (each first of the rest), as places: each right after the one before it. */
export const chainOf = (tiles: Tile[] = []): Tile[] => tiles.map((tile, n) => ({...tile, after: n ? tiles[n - 1].id : null}));
/* A collection's folders, every one, in the row's order: as it has them (foldersNow), then any it was saved without, in their shipped
   order and shown, as the apps get them (worker/native.ts, foldersOf). */
const coversAll = (row: Row): Cover[] => {const now = foldersNow(row.id, row.covers ?? []); return [...now, ...coversOf(row.id).filter(cover => !now.some(item => item.image === cover.image))];};
// A folder known by a picture it had before is the same folder (learned:D-PX-1).
const coverKey = (row: string, image: string) => folderOf(row, image)?.image ?? image;
function coversAt(row: Row, folders: FolderChange[]): Cover[] {
  const all = coversAll(row), by = new Map(all.map(cover => [cover.image, cover])), key = (id: string | null | undefined) => id ? coverKey(row.id, id) : id;
  const said = new Map(folders.map(folder => [key(folder.id)!, folder]));
  return ordered(all.map(cover => cover.image), folders.map(folder => ({id: key(folder.id)!, after: key(folder.after)}))).map(image => {
    const cover = by.get(image)!, change = said.get(image), hidden = change?.hidden ?? cover.hidden;
    return {title: change?.title ?? cover.title, image, ...(hidden ? {hidden: true} : {})};
  });
}
/* A row's tiles with this level's changes on those of the Home above: a tile placed here is the latest placed (tilesOf lays them out). */
function tilesAt(tiles: Tile[] = [], folders: FolderChange[]): Tile[] {
  let out = [...tiles];
  for (const folder of folders) {
    const at = out.findIndex(tile => tile.id === folder.id), next: Tile = {...(at >= 0 ? out[at] : {}), ...folder};
    out = folder.after !== undefined ? [...out.filter(tile => tile.id !== folder.id), next] : at >= 0 ? out.map((tile, n) => n === at ? next : tile) : [...out, next];
  }
  return out;
}
function changedBy(row: Row, change: HomeChange): Row {
  const out: Row = {...row};
  if (change.on !== undefined) out.on = change.on;
  // A pick place is named by its pick; a shared list as a row of its own keeps its name on its tile (sharedNow).
  if (change.title !== undefined && !isPlace(row.id)) {out.title = change.title; if (isSharedList(row.id)) out.tiles = [{id: row.id, title: change.title}];}
  if (change.shuffle === true) out.shuffle = true; else if (change.shuffle === false) delete out.shuffle;
  if (change.folders?.length) {if (COLLECTION.has(row.id)) out.covers = coversAt(row, change.folders); else out.tiles = tilesAt(row.tiles, change.folders);}
  if (change.auto) out.auto = true;
  // Switched, named, shuffled or arranged on this Home, a row for children is its own (young, Row); its place alone is where the Kids
  // limit puts it on a Home read as it was kept (withKids), not a choice.
  if (Object.keys(change).some(key => !['id', 'auto', 'after'].includes(key))) delete out.young;
  return out;
}
/* A Home: `base`, the Home above put together, with this level's changes. A row added here without a place comes last. A row added here
   that a Home above added since (or a daily row under the same id) is this Home's own, as added here: it wins (ownOn reads it so). */
export function homeAt(base: Row[], changes: HomeChange[] = []): Row[] {
  const by = new Map(changes.map(change => [change.id, change])), end = base.at(-1)?.id ?? null;
  const added = changes.filter(change => change.added).map(change => ({...change.added!, id: change.id}));
  const rows = new Map([...base, ...added].map(row => [row.id, row]));
  const moves = changes.filter(change => change.after !== undefined || change.added).map(change => ({id: change.id, after: change.after !== undefined ? change.after : end}));
  return ordered([...rows.keys()], moves).map(id => {const row = rows.get(id)!, change = by.get(id); return change ? changedBy(row, change) : row;});
}
/* A row's name as it reads: a shared collection named for its sharer follows their name, a shared list as a row of its own its list's. */
const nameOf = (row: Row) => isSharedList(row.id) ? row.tiles?.[0]?.title ?? '' : isShared(row.id) && row.title.startsWith('Shared by ') ? '' : row.title;
function foldersChanged(row: Row, was: Row): FolderChange[] {
  if (COLLECTION.has(row.id)) {
    const mine = coversAll(row), theirs = new Map(coversAll(was).map(cover => [cover.image, cover]));
    const places = new Map(movesFrom(mine.map(cover => cover.image), [...theirs.keys()]).map(move => [move.id, move.after]));
    return mine.flatMap(cover => {
      const before = theirs.get(cover.image), change: FolderChange = {id: cover.image, ...(places.has(cover.image) ? {after: places.get(cover.image)} : {})};
      if (cover.title !== before?.title) change.title = cover.title;
      if (!!cover.hidden !== !!before?.hidden) change.hidden = !!cover.hidden;
      return Object.keys(change).length > 1 ? [change] : [];
    });
  }
  // A tile the copy never held is as the list is, shown and under its own name; where it stands among the rest the copy did not say.
  const theirs = new Map((was.tiles ?? []).map(tile => [tile.id, tile])), mine = chainOf(row.tiles);
  return [...mine, ...[...theirs.values()].filter(tile => !mine.some(item => item.id === tile.id)).map(({id}) => ({id}) as Tile)].flatMap(tile => {
    const before = theirs.get(tile.id), held = mine.includes(tile), change: FolderChange = {id: tile.id, ...(held && before?.after !== tile.after ? {after: tile.after} : {})};
    if ((tile.title ?? '') !== (before?.title ?? '')) change.title = tile.title ?? '';
    if (!!tile.hidden !== !!before?.hidden) change.hidden = !!tile.hidden;
    return Object.keys(change).length > 1 ? [change] : [];
  });
}
/* A Home kept whole (`copy`, read as every Home is: whole) as its changes to `base`: each part that is the same follows from now on,
   each that differs is kept as changed here (learned:D-HM-1). Put together again (homeAt) they give the copy back, with any row on
   above that the copy did not hold there, off. */
export function changesOf(copy: Row[], base: Row[]): HomeChange[] {
  const above = new Map(base.map(row => [row.id, row])), places = new Map(movesFrom(copy.map(row => row.id), base.map(row => row.id)).map(move => [move.id, move.after]));
  const out: HomeChange[] = [];
  for (const {pick: _, ...row} of copy) {
    const was = above.get(row.id), after = places.get(row.id);
    if (!was) {const {young: _y, auto: _a, ...own} = row; out.push({id: row.id, added: {...own, ...(row.tiles ? {tiles: chainOf(row.tiles)} : {})}, after: after ?? null}); continue;}
    const change: HomeChange = {id: row.id, ...(after !== undefined ? {after} : {})};
    if (row.on !== was.on) change.on = row.on;
    if (!isPlace(row.id) && nameOf(row) !== nameOf(was)) change.title = nameOf(row) || row.title;
    if (!!row.shuffle !== !!was.shuffle) change.shuffle = !!row.shuffle;
    if (row.auto && !was.auto) change.auto = true;
    const folders = isSharedList(row.id) ? [] : foldersChanged(row, was);
    if (folders.length) change.folders = folders;
    if (Object.keys(change).length > 1) out.push(change);
  }
  for (const row of base) if (row.on && !copy.some(item => item.id === row.id)) out.push({id: row.id, on: false});
  return out;
}
/* A person's Home kept whole, read as rowsOf read it until 13 Dec 2026: a shared collection given to every Home then and never
   switched on is not kept; under the Kids limit the rows for children it lacks come last, off; and each of their own rows it lacks
   too, the Watchlist first and on, the rest last and off. */
function ownCopy(rows: Row[], kids: boolean): Row[] {
  const kept = current(rows).filter(row => !(isShared(row.id) && row.core && !row.on)), out = auto(kept, withForYou(kept));
  if (kids) for (const row of kidsRows()) if (!out.some(item => item.id === row.id)) out.push({...row, on: false});
  for (const row of traktRows()) if (!out.some(item => item.id === row.id)) {if (row.id === 'watchlist') out.unshift(row); else out.push({...row, on: false});}
  return out;
}
/* A level's changes: as kept, else worked out from what it kept before 13 Dec 2026 against the Home above as it is now (changesOf),
   the same answer each time until they are kept (worker/homes.ts, settle). `kids`: whether the level is under the Kids limit, so its
   copy is read with the rows for children as it was (withKids); `own`: a person's, with what they have connected (picks kept before
   3 Dec named rows of before) and the lists shared in the hub, as rows (sharesFor). Up Next a person had on stays on for them, as it
   did on a Home of their own (nextFor). */
export function changesFrom(kept: Kept | null | undefined, base: Row[], how: {kids?: boolean; own?: boolean; has?: Linked; shares?: Row[]} = {}): HomeChange[] {
  if (!kept) return [];
  if (kept.home) return kept.home;
  if (kept.rows) {
    const copy = how.own ? ownCopy(kept.rows, !!how.kids) : withKids(whole(kept.rows), !!how.kids), out = changesOf(copy, base), next = copy.find(row => row.id === 'up-next');
    const pin = (id: string, on: boolean) => {const at = out.find(change => change.id === id); if (at) at.on = on; else out.push({id, on});};
    if (how.own && next?.on) pin('up-next', true);
    // A group under the Kids limit whose copy held the rows for children held them for everyone in it, whatever their own limit: its
    // own. Those it did not hold are put in for each person under the Kids limit, as before (withKids; groupHome, `forPerson`).
    if (!how.own && how.kids) for (const row of current(kept.rows)) if (KIDS_IDS.has(row.id)) pin(row.id, row.on);
    return out;
  }
  if (!how.own || !kept.picks) return [];
  const chosen = kept.picks, out: HomeChange[] = [];
  for (const row of base) if (pickable(row.id) && chosen[row.id] !== undefined && (chosen[row.id] !== row.on || row.id === 'up-next' && chosen[row.id])) out.push({id: row.id, on: chosen[row.id]});
  let end = base.at(-1)?.id ?? null;
  for (const row of how.shares ?? []) if (isShared(row.id) && chosen[row.id] && !base.some(item => item.id === row.id)) {out.push({id: row.id, added: row, after: end}); end = row.id;}
  return out;
}
/* The hub's Home: the starting Home with the hub's changes. */
export const hubHome = (hub: Kept) => {const start = START(); return homeAt(start, changesFrom(hub, start));};
/* A group's Home: the hub's (`top`, put together) with the group's changes; with none, the hub's. Under the Kids limit (`kids`, the
   group's) the rows for children are in it as the group's own Home shows them (withKids), so they can be changed there too; those it
   did not change reach only those in it under the Kids limit (young, Row; rowsOf). */
export const groupHome = (group: Kept | null | undefined, top: Row[], kids = false) => {const base = withKids(top, kids); return homeAt(base, changesFrom(group, base, {kids}));};
/* The Home above as it reaches one person, their own changes kept against it: the rows for children their group has only for its own
   Kids limit (young) for someone under it, put in for them where the group has none (withKids). */
export const personBase = (above: Row[], kids: boolean) => withKids(above.filter(row => !row.young || kids), kids);
/* A person's rows: their group's Home (`above`, put together; the hub's, where the group changed nothing) with their own changes, each
   row of their own in its place whether or not it can be filled for them yet (one that can't waits there: waitingRows, reaches; their
   setup has it, and their apps leave it out while it has nothing: learned:D-RW-4). Under the Kids limit the rows for children come too, right after their own rows (withKids),
   unless a Home above has them. `shares`: every list shared in their hub, as rows (sharesFor). A shared row is on a Home only where
   it was added, to theirs or to the hub's or their group's; one no longer shared leaves, wherever it was (learned:D-SH-1). Up Next from
   the Home above reaches only someone it is offered to (nextFor); switched on by them, it stays. */
export function rowsOf(own: Kept | null | undefined, above: Row[], has: Linked, shares: Row[] = []): Row[] {
  const offered = new Map(shares.map(row => [row.id, row])), base = personBase(above, !!has.kids), changes = changesFrom(own, base, {kids: !!has.kids, own: true, has, shares});
  const theirs = changes.some(change => change.id === 'up-next' && (change.on ?? change.added?.on));
  // Their own rows that can't be filled yet stay, in their places, and wait there (waitingRows; learned:D-RW-4).
  const fits = (row: Row) => (!fromShare(row.id) || offered.has(row.id)) && (row.id !== 'up-next' || nextFor(has) || theirs);
  const out = homeAt(base, changes).filter(fits), placed = new Set(changes.filter(change => change.auto).map(change => change.id));
  // Pick places their own copy never held were put in, until 13 Dec 2026, after the rows that could be filled for them (withForYou):
  // with no Watchlist they could have, last. A Watchlist that waits keeps its own place among the rest.
  const list = out.find(row => row.id === 'watchlist'), kept = out.filter(row => !placed.has(row.id)), before = list ? kept[kept.indexOf(list) - 1]?.id : undefined;
  const laid = placed.size && !(list && reaches(list.id, has)) ? withForYou(kept.filter(row => row !== list)) : out;
  if (laid !== out && list) laid.splice(before ? laid.findIndex(row => row.id === before) + 1 : 0, 0, list);
  return named(laid.map(row => fromShare(row.id) ? sharedNow(row, offered.get(row.id)!) : row));
}
/* One row's or folder's entry with `change` made (from a bare one where it has none); one left setting nothing is not kept, so that part
   follows the Home above wholly again (data.ts, HomeChange). */
export const kept = <T extends {id: string}>(item: T): T | null => {const out = Object.fromEntries(Object.entries(item).filter(([key, value]) => value !== undefined && !(key === 'folders' && !(value as unknown as unknown[]).length))) as T; return Object.keys(out).length > 1 ? out : null;};
export function put<T extends {id: string}>(list: T[], id: string, change: (was: T) => T): T[] {
  const at = list.findIndex(item => item.id === id), next = kept(change(at >= 0 ? list[at] : {id} as T));
  return !next ? list.filter(item => item.id !== id) : at >= 0 ? list.map((item, n) => n === at ? next : item) : [...list, next];
}
/* One row, folder or kind put right after `after` (null: first), as the latest placed (data.ts, ordered). Any placed right after it at
   this level goes after the one that was before it (`before`), so nothing else moves. */
export function placedAfter<T extends {id: string; after?: string | null}>(list: T[], id: string, after: string | null, before: string | null): T[] {
  const was = list.find(item => item.id === id) ?? {id} as T;
  return [...list.filter(item => item.id !== id).map(item => item.after === id ? {...item, after: before} : item), {...was, after}];
}

/* Where a part of a Home's row is from, for its pill (home.tsx): the nearest of `levels` (those above this Home, the hub's first) whose
   changes set it, else the hub, whose starting Home it is. `part`: a part of the row; without one, any of it, or the row itself
   where it was added there. */
export type RowPart = 'on' | 'title' | 'shuffle' | 'after' | {folder: string};
/* Whether an entry changes anything a person sees as changed (`auto` alone is how a copy was read: Row). */
export const seen = (change: HomeChange) => Object.keys(change).some(key => key !== 'id' && key !== 'auto');
export const anyChange = (changes: HomeChange[]) => changes.some(seen);
export const sets = (change: HomeChange | undefined, part?: RowPart) => !!change && (part === undefined ? seen(change) : (typeof part === 'string' ? change[part] !== undefined : !!change.folders?.some(folder => folder.id === part.folder)));
export const whence = (levels: [Level, HomeChange[]][], id: string, part?: RowPart): Level => [...levels].reverse().find(([, changes]) => sets(changes.find(change => change.id === id), part))?.[0] ?? 'hub';
/* Whether a row of a Home added at its own level is on: the two rows of a person's own lists are only ever added there (worker/shelf.ts). */
export const ownOn = (kept: Kept, ids: string[]) => kept.home ? kept.home.some(change => ids.includes(change.id) && (change.on ?? change.added?.on)) : !!kept.rows?.some(row => ids.includes(row.id) && row.on);
/* A Home's changed parts in words, for the manager to read through once it was turned into its changes (scripts/homes.mjs): each row
   added here, and each part of a row changed here. `base`: the Home above, put together. */
export function changedParts(changes: HomeChange[], base: Row[]): string[] {
  const at = homeAt(base, changes), was = new Map(base.map(row => [row.id, row])), title = (id: string) => {const row = at.find(item => item.id === id) ?? was.get(id); return isPlace(id) ? `${PLACE_SHOWN.title} (${id})` : `“${row?.title ?? id}”`;};
  const placeOf = (after: string | null) => after === null ? 'first' : `after ${title(after)}`;
  return changes.flatMap(change => {
    if (change.added && !was.has(change.id)) return [`${title(change.id)}: added here${(change.on ?? change.added.on) ? '' : ', switched off'}`];
    const before = was.get(change.id), folder = (id: string) => before?.covers?.find(cover => cover.image === coverKey(change.id, id))?.title ?? id;
    const parts = [change.on === undefined ? '' : change.on ? 'switched on' : 'switched off', change.title === undefined ? '' : `named “${change.title}” (above: “${before?.title ?? ''}”)`,
      change.shuffle === undefined ? '' : change.shuffle ? 'shuffled' : 'in its own order', change.after === undefined ? '' : `placed ${placeOf(change.after)}`,
      ...(change.folders ?? []).map(item => `folder “${folder(item.id)}” ${[item.after === undefined ? '' : `placed ${item.after === null ? 'first' : `after “${folder(item.after)}”`}`, item.title === undefined ? '' : `named “${item.title}”`, item.hidden === undefined ? '' : item.hidden ? 'hidden' : 'shown'].filter(Boolean).join(', ')}`)].filter(Boolean);
    return parts.length ? [`${title(change.id)}: ${parts.join('; ')}`] : [];
  });
}
/* Collection folders under a content limit, known by their row and cover, and by what they open: a folder may be let in for its
   films alone, or its shows. Kids get only the folders made for children: the others are filtered title by title after fetching, so
   they come thin, and shows with a rating read loosely slip through. Teen loses Adult Animation. The site shows the same folders the
   player apps get (native.ts). */
// (By the folder's name, as its picture is named by its content: scripts/covers.py.)
const pictureOf = (row: string) => (title: string) => COLLECTION.get(row)!.folders.find(folder => folder.title === title)!.image, GENRE = pictureOf('movies-by-genre'), SERVICE = pictureOf('movies-by-service');
const KIDS_ONLY: Record<string, {[K in Kind]?: string[]}> = {
  'movies-by-genre': {movie: ['Kids', 'Family Movie Night', 'Favorite Cartoons', 'Lovable Monsters', 'Animated Comedies', 'Animation'].map(GENRE), series: ['Kids', 'Nature'].map(GENRE)},
};
const NOT_FOR_TEEN: Record<string, {[K in Kind]?: string[]}> = {'movies-by-genre': {movie: [GENRE('Adult Animation')]}};
/* By-service folders under a limit come from TMDB's where-to-watch instead of the public lists, asking for rated films only (and
   for Kids, what is made for children): the lists let mature shows through. Shows TMDB cannot be asked to rate: AIOMetadata takes
   out what is rated above the limit (worker/native.ts). Provider ids as AIOMetadata 4.1.0 uses them, each asked for in the one country
   the Services folders go by for everyone (SERVICE_COUNTRY; worker/services.ts): all six are there. */
export const SERVICE_COUNTRY = 'US';
const SERVICES: Record<string, {provider: string; region: string}> = Object.fromEntries(Object.entries({'Apple TV': '350', Netflix: '8', 'Disney+': '337', 'HBO Max': '1899', 'Prime Video': '9', 'Paramount+': '2303'}).map(([title, provider]) => [SERVICE(title), {provider, region: SERVICE_COUNTRY}]));
/* The US ratings each content limit lets through, for movies and for shows: what a TMDB search for films is asked
   for under it (native.ts), and what the US's ratings mean for a title the hub lists itself (RATINGS_BY, below; worker/limit.ts). */
export const CERTS: Record<string, Record<'movie' | 'series', string>> = {kids: {movie: 'G|PG', series: 'TV-Y|TV-Y7|TV-G|TV-PG'}, teen: {movie: 'G|PG|PG-13', series: 'TV-Y|TV-Y7|TV-G|TV-PG|TV-14'}};
/* What each country's ratings mean for the two limits, for a title the hub judges itself (worker/limit.ts: the person's country, then
   the US, then the country the title is from; the first of them that rates it decides; learned:D-LM-1). Each rating is one of three:
   `kids` (Kids and Teens let it through), `teen` (Teens only) or `out` (neither).
   - By the age a rating names (12, 15, MA 15+, R18+, PG12, N-13, U/A 13+ and so on): Kids at most 10, Teens at most 14. That is the
     US line: G and PG are for children (a PG about eight and up: the BBFC's own words for its PG), PG-13 and TV-14 for teens (Teens
     at 14 and under, as US TV-14: the owner's call, learned:D-LM-1). A rating for everyone, for children, or with parental guidance
     and no age (U, PG, TP, ATP, Btl, AL) is Kids. An 11 is Teens (DK, SE), and so is a 14 (CA 14A, BR 14, NL 14, IT 14+). A 15 is
     neither, nor is a rating that recommends 15 or 16 and up without barring anyone (AU M, NZ M).
   - The US is CERTS above, exactly: G, PG, TV-Y, TV-Y7, TV-G and TV-PG are Kids; PG-13 and TV-14 Teens; R, NC-17 and TV-MA neither.
     Puerto Rico and the US Virgin Islands use the US's scales.
   - Every country in TMDB's own lists of film and TV ratings (/3/certification/movie/list and /tv/list as TMDB's reference gives
     them, read 8 Dec 2026), and two those lists lack: Nigeria (the NFVCB's G, PG, 12, 12A, 15, 18, RE) and Iceland.
   - A rating not here (NR, Unrated, Exempt, E, a spelling TMDB never listed) is no rating from that country: the next country in the
     chain decides. Ratings are matched in capitals with spaces and hyphens taken out (MA15+ is MA 15+, K12 is K-12).
   - Rated nowhere along the chain: Teens lets it in, Kids leaves it out (UNRATED). */
const RATINGS_BY: Record<string, {kids: string; teen: string; out: string}> = {
  AR: {kids: 'ATP', teen: '+13|SAM 13', out: '+16|+18|C|SAM 16|SAM 18'},
  AU: {kids: 'P|C|G|PG', teen: '', out: 'M|MA 15+|AV 15+|R 18+|X 18+|RC'},
  BG: {kids: 'A|B', teen: 'C|12|14', out: 'D|X|16|18'},
  BR: {kids: 'L|10', teen: '12|14', out: '16|18'},
  CA: {kids: 'G|PG|C|C8', teen: '14A|14+', out: '18A|R|A|18+'},
  CH: {kids: '0|6|8|10', teen: '12|14', out: '16|18'},
  DE: {kids: '0|6', teen: '12', out: '16|18'},
  DK: {kids: 'A|7', teen: '11', out: '15'},
  ES: {kids: 'A|Ai|7|7i|ERI|TP|10', teen: '12|13', out: '16|18|X'},
  FI: {kids: 'S|K-7', teen: 'K-12', out: 'K-16|K-18|KK'},
  FR: {kids: 'TP|U|10', teen: '12', out: '16|18'},
  GB: {kids: 'U|PG', teen: '12A|12', out: '15|18|R18'},
  GR: {kids: 'K|8', teen: 'K12|12', out: 'K15|K18|16|18'},
  HK: {kids: 'I', teen: 'IIA', out: 'IIB|III'},
  HU: {kids: 'KN|Children|6', teen: '12', out: '16|18|X'},
  ID: {kids: 'SU|P|A', teen: '13+|R', out: '17+|21+|D'},
  IE: {kids: 'G|PG', teen: '12A|12', out: '15A|15|16|18'},
  IL: {kids: 'All|G', teen: '12|12+|14', out: '15+|16|18|18+'},
  IN: {kids: 'U|U/A 7+', teen: 'UA|U/A 13+', out: 'U/A 16+|A|S'},
  IS: {kids: 'L|6|9', teen: '12|14', out: '16|18'},
  IT: {kids: 'T|6+|BA', teen: 'VM12|14+|VM14', out: '18+|VM18'},
  JP: {kids: 'G', teen: 'PG12', out: 'R15+|R18+'},
  KR: {kids: 'All|7', teen: '12', out: '15|18|19|Restricted Screening'},
  LT: {kids: 'V|N-7', teen: 'N-13|N-14', out: 'N-16|N-18|S'},
  LU: {kids: 'EA|6', teen: '12', out: '16|18'},
  LV: {kids: 'U|7+', teen: '12+', out: '16+|18+'},
  MA: {kids: '10', teen: '12', out: '16'},
  MO: {kids: 'A', teen: 'B', out: 'C|D'},
  MX: {kids: 'AA|A', teen: 'B', out: 'B-15|C|D'},
  MY: {kids: 'U', teen: 'P13', out: '18|18SG|18SX|18PA|18PL'},
  NG: {kids: 'G|PG', teen: '12|12A', out: '15|18|RE'},
  NL: {kids: 'AL|6|9', teen: '12|14', out: '16|18'},
  NO: {kids: 'A|6|9', teen: '12', out: '15|18'},
  NZ: {kids: 'G|PG', teen: 'R13|RP13', out: 'M|R15|R16|RP16|R18|RP18|R|16|18'},
  PH: {kids: 'G|PG', teen: 'R-13|SPG', out: 'R-16|R-18|X'},
  PL: {kids: '0|7', teen: '12', out: '16|18'},
  PT: {kids: 'Públicos|M/3|M/6|T|10AP', teen: 'M/12|12AP|M/14', out: 'M/16|M/18|P|16|18'},
  RU: {kids: '0+|6+', teen: '12+', out: '16+|18+'},
  SE: {kids: 'Btl|7|Från 7 år', teen: '11|Från 11 år', out: '15|Från 15 år'},
  SG: {kids: 'G|PG', teen: 'PG13', out: 'NC16|M18|R21'},
  SK: {kids: 'U|7', teen: '12', out: '15|18'},
  TH: {kids: 'P|G|ส|ท', teen: '13|น 13+', out: '15|18|20|Banned|น 15+|น 18+|ฉ 20-'},
  TR: {kids: 'Genel İzleyici Kitlesi|Genel İzleyici|6A|6+|7+|10A|10+', teen: '13A|13+', out: '16+|18+'},
  TW: {kids: '0+|6+', teen: '12+', out: '15+|18+'},
  ZA: {kids: 'A|All|PG|7-9PG|10-12PG', teen: '13', out: '16|18|X18|XX'},
};
// The US's, from CERTS, for both its scales (a film is rated on one, a show on the other).
for (const cc of ['US', 'PR', 'VI']) RATINGS_BY[cc] = {kids: `${CERTS.kids.movie}|${CERTS.kids.series}`, teen: 'PG-13|TV-14', out: 'R|NC-17|TV-MA'};
export type RatedFor = 'kids' | 'teen' | 'out';
/* A rating as it is matched: in capitals, with no spaces or hyphens. */
export const certKey = (cert: string) => cert.toUpperCase().replace(/[\s-]+/g, '');
const RATED: Record<string, Record<string, RatedFor>> = Object.fromEntries(Object.entries(RATINGS_BY).map(([cc, levels]) =>
  [cc, Object.fromEntries((['out', 'teen', 'kids'] as const).flatMap(level => levels[level].split('|').filter(Boolean).map(cert => [certKey(cert), level])))]));
/* What a country's rating means for the limits: undefined for a country or a rating the table does not have (no rating from there). */
export const ratedFor = (country: string, cert: string): RatedFor | undefined => RATED[country]?.[certKey(cert)];
/* Whether the table has a country: only those are kept from TMDB's answers (worker/limit.ts). */
export const ratesIn = (country: string) => country in RATED;
/* Whether a limit lets through what a rating means. */
export const fitsLimit = (rated: RatedFor, limit: Limit) => limit === 'kids' ? rated === 'kids' : limit === 'teen' ? rated !== 'out' : true;
/* A title rated nowhere along the chain: Teens lets it in, Kids leaves it out (learned:D-LM-1), as AIOMetadata's own rows do
   (worker/native.ts sends allowUnratedContent false for Kids only). */
export const UNRATED: Record<string, boolean> = {kids: false, teen: true};
export const serviceOf = (row: string, image: string, limit: Limit) => limit !== 'all' && row === 'movies-by-service' ? SERVICES[image] ?? null : null;
/* Whether a folder is on a Home under a content limit: for one of the kinds it opens, or for any of them. */
export const folderFits = (row: string, image: string, limit: Limit, kind?: Kind): boolean => kind ? !!serviceOf(row, image, limit) || (limit === 'kids' ? !!KIDS_ONLY[row]?.[kind]?.includes(image) : limit !== 'teen' || !NOT_FOR_TEEN[row]?.[kind]?.includes(image))
  : (folderOf(row, image)?.kinds ?? []).some(each => folderFits(row, image, limit, each));
/* The rows for children a Home under the Kids limit gets without anyone adding them: on, right after a person's own rows, where the
   Home follows its group's; off, at the end, where it is the person's own (rowsOf). Any Home that has them keeps its own place and choice. */
export const KIDS_IDS = new Set(['sg.kids-channels', 'sg.animation-studios']);
/* A Home's rows with the rows for children added, under the Kids limit, where the Home does not have them already. */
export const withKids = (rows: Row[], kids: boolean) => {
  // (Before any pick place a copy never held: auto, Row. They were put in after these, as it was read.)
  const young = kids ? kidsRows().filter(row => !rows.some(item => item.id === row.id)) : [], first = rows.findIndex(row => !TRAKT_IDS.has(row.id) && !row.auto), out = [...rows];
  out.splice(first < 0 ? out.length : first, 0, ...young);
  return out;
};
const kidsRows = (): Row[] => [...KIDS_IDS].map(id => suggestionOf(id)!).map(item => ({id: item.id, title: item.title, kind: item.kind, source: item.source, origin: 'hub', on: true, young: true}));
/* What "popular" asks TMDB, for the Popular rows and for what a For you place holds until its first pick (worker/foryou.ts): the most
   popular among what is new, films out in the last six months with a hundred votes and shows with an episode in the last month.
   (Talk, news and soaps are left out: a new episode most weekdays keeps them high on TMDB, yet Trakt's Trending, what people's
   players report, had none of them. They stay searchable.) */
export const POPULAR: Record<'movie' | 'series', Record<string, string>> = {
  movie: {sort_by: 'popularity.desc', 'vote_count.gte': '100', 'primary_release_date.gte': '__tmdb_date__:last_180_days:from', 'primary_release_date.lte': '__tmdb_date__:today:to'},
  series: {sort_by: 'popularity.desc', 'vote_count.gte': '50', 'air_date.gte': '__tmdb_date__:last_month:from', without_genres: '10767,10763,10766'},
};
/* Pick places: rows on a Home the hub fills for each person every day with the best of what it picked for them (foryou.ts on the
   Worker), only where each person's apps sign in to their own AIOMetadata setup. A place has no name of its own (its pick names it),
   holds nothing on a day with nothing good enough, and is then on no Home in the apps (arrange, below); its switch takes it off Home
   in its place, Add row adds one more at the top, and one added so can be removed (home.tsx, removable). The ids of the two kinds of
   place there were until 8 Dec 2026 (`for-you-N`, and `right-now`, `right-now-N`) are kept as they are, so no Home, setup or kept
   copy needs a rewrite: both are pick places now, alike (learned:D-PK-1). `isNow` only tells the old families apart. */
export const PLACE = /^for-you-(\d{1,2})$/;
export const NOW = 'right-now';
export const NOW_PLACE = /^right-now(?:-(\d{1,2}))?$/;
export const isNow = (id: string) => NOW_PLACE.test(id);
export const isPlace = (id: string) => isNow(id) || PLACE.test(id);
/* How every pick place reads on a Home, whichever id it has (current, below, says so of a place kept under its old name). */
export const PLACE_SHOWN = {title: 'Daily row', kind: 'Daily row', source: 'New each day'} as const;
export const nowRow = (n = 1): Row => ({id: n === 1 ? NOW : `right-now-${n}`, ...PLACE_SHOWN, origin: 'hub', on: true, core: true});
/* A Home's rows with `right-now` where it has none: before its first `for-you-N` place, else last (every Home has had it since 3 Dec). */
export function withNow(rows: Row[]): Row[] {
  if (rows.some(row => row.id === NOW)) return rows;
  const at = rows.findIndex(row => PLACE.test(row.id));
  return at < 0 ? [...rows, nowRow()] : [...rows.slice(0, at), nowRow(), ...rows.slice(at)];
}
export const placeRow = (n: number, on = true): Row => ({id: `for-you-${n}`, ...PLACE_SHOWN, origin: 'hub', on, core: true});
/* The next free place on a Home. */
export const nextPlace = (rows: Row[]) => {let n = 1; while (rows.some(row => row.id === `for-you-${n}`)) n++; return placeRow(n);};
/* A Home's rows with the five pick places added where it has none, where a new hub's Home has them (defaultRows): two right after
   Watchlist, one each after Trending Shows, the Genres folders and Top Rated Shows (one whose row this Home lacks goes last), numbered
   from the top. */
export function withForYou(rows: Row[]): Row[] {
  if (rows.some(row => PLACE.test(row.id))) return withNow(rows);
  let out = [...rows];
  for (const [after, n] of [['watchlist', 2], ['trending-series', 1], ['movies-by-genre', 1], ['top-series', 1]] as const) {
    const at = out.findIndex(row => row.id === after), fresh = Array.from({length: n}, () => placeRow(0));
    out = at < 0 ? [...out, ...fresh] : [...out.slice(0, at + 1), ...fresh, ...out.slice(at + 1)];
  }
  // The first is `right-now`, or none where the Home has it already.
  let n = -1;
  const now = rows.some(row => row.id === NOW);
  return out.flatMap(row => row.id !== 'for-you-0' ? [row] : ++n ? [placeRow(n)] : now ? [] : [nowRow()]);
}
/* The kinds of pick, in the order a new hub starts with (PICK_ORDER). `now`: from what is going on (what is coming out, the season, what
   is new and on top, who is remembered or in the news), not from what someone watches. `ask`: off until switched on, kept in forYouOn:
   the hub can't tell good news from bad, so a row about someone in the news is for the manager to want. What fills each is the
   Worker's (foryou.ts). Every kind may be picked under a content limit. */
export const FOR_YOU_KINDS: {id: string; title: string; now?: true; ask?: true}[] = [
  {id: 'ahead', title: 'Before a big release', now: true}, {id: 'remember', title: 'Remembering someone', now: true},
  {id: 'because', title: 'Because you watched'}, {id: 'series', title: 'More from a movie series'}, {id: 'pickup', title: 'Pick back up'},
  {id: 'seasonal', title: 'Seasonal', now: true}, {id: 'year', title: 'Best of the year', now: true},
  {id: 'actor', title: 'More with an actor'}, {id: 'crew', title: 'More from a director'},
  {id: 'new', title: 'New to stream', now: true}, {id: 'top10', title: 'Top 10', now: true},
  {id: 'genres', title: 'Your genres'}, {id: 'different', title: 'Something different'},
  {id: 'talked', title: 'Someone in the news', now: true, ask: true},
];
export const isNowKind = (kind: string) => !!FOR_YOU_KINDS.find(item => item.id === kind)?.now;
/* One level's own switches of the kinds of pick: forYouKinds, over a list saved there before it (forYouOff, those kinds off;
   forYouOn, those on), which still counts for the kinds the level has not switched since. */
export function switchesOf(level: Partial<Settings> = {}): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const id of level.forYouOn ?? []) out[id] = true;
  for (const id of level.forYouOff ?? []) out[id] = false;
  return {...out, ...level.forYouKinds};
}
/* A kind as it starts at the hub, before anyone switched it: on, or off until asked for. */
export const startsOn = (id: string) => !FOR_YOU_KINDS.find(kind => kind.id === id)?.ask;
/* Settings put together from the hub's down to a person's: each setting from the nearest level that has it, and each kind of pick
   from the nearest level that switched it (switchesOf), so the switches of one level never hide the rest of the level above's.
   forYouKinds is then every kind's switch, and forYouOff and forYouOn every kind off and every kind asked for, so offOf reads them
   as it always has. */
export function settingsOf(...levels: (Partial<Settings> | undefined)[]): Settings {
  const switches: Record<string, boolean> = Object.assign({}, ...levels.map(level => switchesOf(level)));
  const on = (id: string) => switches[id] ?? startsOn(id);
  return {...Object.assign({}, ...levels) as Settings, forYouOrder: orderAt(levels), forYouKinds: Object.fromEntries(FOR_YOU_KINDS.map(kind => [kind.id, on(kind.id)])),
    forYouOff: FOR_YOU_KINDS.filter(kind => !kind.ask && !on(kind.id)).map(kind => kind.id), forYouOn: FOR_YOU_KINDS.filter(kind => kind.ask && on(kind.id)).map(kind => kind.id)};
}
/* One level's places in the order of kinds: as kept (forYouPlaces), else from the whole order it kept before 13 Dec 2026 (forYouOrder)
   against the order above as it is now (movesFrom), the same every time until they are kept (worker/homes.ts). The order is each
   level's places on the one above, from PICK_ORDER (learned:D-HM-1). */
export const placesFrom = (level: Partial<Settings> | undefined, above: string[]): {id: string; after: string | null}[] => level?.forYouPlaces ?? (level?.forYouOrder !== undefined ? wholeAsPlaces(level.forYouOrder, above) : []);
/* The kinds there were while an order of kinds was kept whole (forYouOrder, until 13 Dec 2026). */
const KEPT_WHOLE = ['series', 'ahead', 'because', 'pickup', 'remember', 'actor', 'crew', 'seasonal', 'new', 'top10', 'genres', 'different', 'talked'];
/* A whole order (forYouOrder: kept before 13 Dec 2026, or sent by a page loaded before then) as places on the order above (movesFrom). A
   kind added since (Best of the year, 17 Dec 2026) that the order never had is no place of its own: it follows the order above, as a
   row added above arrives in its place (learned:D-HM-1), so it never shows as changed there and moves no kind the order did keep. */
export function wholeAsPlaces(saved: string[], above: string[]): {id: string; after: string | null}[] {
  const had = (id: string) => KEPT_WHOLE.includes(id) || saved.includes(id);
  return movesFrom(orderOf(saved).filter(had), above.filter(had));
}
export const orderAt = (levels: (Partial<Settings> | undefined)[]) => levels.reduce<string[]>((order, level) => ordered(order, placesFrom(level, order)), [...PICK_ORDER]);
/* The kinds not picked from: those switched off, and those off until asked for that nobody asked for. */
export const offOf = (settings: {forYouOff?: string[]; forYouOn?: string[]}): string[] => [...new Set([...settings.forYouOff ?? [], ...FOR_YOU_KINDS.filter(kind => kind.ask && !settings.forYouOn?.includes(kind.id)).map(kind => kind.id)])];
/* The one order of the kinds, nobody having changed it, the order their daily rows go in (learned:D-PK-10): first what has its moment
   and is gone after it (a release this week, someone remembered), so it is there while it lasts; then what they just watched, the
   series they started and the show they left partway; then the time of year (the season, the year's best); then the people behind
   what they watch; then the world (what is new, the charts); then their genres and something different; someone in the news, asked
   for, last. (Until 18 Dec a series of theirs came first, when the order only weighed a little.) */
export const PICK_ORDER = FOR_YOU_KINDS.map(kind => kind.id);
// The two orders there were until 8 Dec 2026 (For you's, then Right now's), for reading one saved then.
const SIDES = [['series', 'because', 'pickup', 'crew', 'genres', 'different'], ['ahead', 'seasonal', 'new', 'top10', 'remember', 'talked']];
// Kinds as saved, each once, any missing put back at its place in `all` among the rest.
const filled = (saved: string[], all: string[]) => {
  const out = [...new Set(saved.filter(id => all.includes(id)))];
  for (const [at, id] of all.entries()) if (!out.includes(id)) out.splice(Math.min(at, out.length), 0, id);
  return out;
};
/* The order from what is saved (forYouOrder): the kinds as saved, unknown ones dropped, each once, any it lacks at its place in
   PICK_ORDER among the rest. One saved before there was one order (it has no More with an actor) keeps each side's kinds in that side's
   order, in the places of that side's kinds in PICK_ORDER: For you's third kind as saved takes For you's third place in it, and so on;
   More with an actor stays in its own. A side saved as it started says nothing, so its kinds keep PICK_ORDER's places. */
export function orderOf(saved: string[] = []): string[] {
  const known = saved.filter(id => PICK_ORDER.includes(id));
  if (!known.length || known.includes('actor')) return filled(known, PICK_ORDER);
  const sides = SIDES.map(side => {const was = filled(known, side); return was.join() === side.join() ? PICK_ORDER.filter(id => side.includes(id)) : was;});
  return PICK_ORDER.map(id => {const n = SIDES.findIndex(side => side.includes(id)); return n < 0 ? id : sides[n].shift()!;});
}

/* ---------- the day's picks: one pool, scored (learned:D-PK-1) ---------- */
/* What a pick scored, by part (the Worker works out A, T, Q and F: foryou.ts; K is the order's, so the site can lay the day out again
   by an order being edited, asking nothing):
   K  the kind's place in the order (weightOf), 0 to 26: which kind's ideas take rows first;
   A  how much it is about them: their watchlist, a series or people they watch, what they watched lately, 0 to 40;
   T  how timely it is: a release or a death near, the season, this week's chart, a title they just finished, 0 to 30;
   Q  how good the row is: how full, how well rated, 0 to 6 (a tiebreaker within a kind, never a reason on its own);
   F  fresh first: 5 less for each of the last three days it was shown, for every pick. It only orders a kind's own ideas, so a row
      is never off Home for having been shown.
   A or T makes a pick good enough (clears); the score, the parts added, orders a kind's own ideas. */
export interface Parts {K: number; A: number; T: number; Q: number; F: number}
/* K: two for each kind below it in the order: which kind's idea takes a row first (data.ts, arrange; learned:D-PK-10), never whether
   one is good enough (clears). A kind switched off keeps its place, so no other kind's moves. */
export const weightOf = (order: string[], kind: string) => {const at = order.indexOf(kind); return at < 0 ? 0 : 2 * (order.length - 1 - at);};
/* The parts' formulas, each a sentence (learned:D-PK-1; the Worker gives them what it read: foryou.ts, candidates and goingFrom). */
// How recent a title they watched or downloaded is, as it counts towards a pick about them: 1 that day, less each day (about a third in
// a month), never under RECENT_LEAST, so an older one still counts a little.
export const RECENT_LEAST = 0.35;
export const recency = (seen: number | undefined, at: number) => seen ? Math.max(RECENT_LEAST, Math.exp(-Math.max(0, at - seen) / 86400 / 30)) : RECENT_LEAST;
// A film or an episode played here PARTLY of its length or more and not finished seeds picks as watched, by how far (`share`): half
// of what a finished one counts for at a quarter, rising to all of it at FINISHED_AT (learned:D-PK-5). Under PARTLY it was a peek, and
// counts for nothing. A title they finished (share undefined) counts in full. It scales how recent, so A as each kind works it out.
export const PARTLY = 0.25;
export const partOf = (share?: number) => share === undefined ? 1 : Math.min(1, 0.5 + 0.5 * Math.max(0, share - PARTLY) / (FINISHED_AT - PARTLY));
export const ABOUT_THEM = {
  // A big release: its new film on their watchlist; else an earlier film of the series watched; else one downloaded or played.
  ahead: (listed: boolean, watched: boolean, fetched: boolean) => listed ? 40 : watched ? 30 : fetched ? 20 : 0,
  // A series of theirs, by how recent the film of it they watched is.
  series: (r: number) => 20 + 15 * r,
  // Because: watched, by how recent; downloaded or played with no report, a little less; on their watchlist only, 20.
  because: (how: string | undefined, r: number) => how === 'saved' ? 20 : (how === 'downloaded' || how === 'played' ? 30 : 35) * r,
  pickup: () => 30,
  // A director of a film they watched, by how recent.
  crew: (r: number) => 35 * r,
  // An actor in `shared` of their newest films and shows: 30, and 5 for each past two, by how recent the newest is; 35 at most.
  actor: (shared: number, r: number) => Math.min(35, (30 + 5 * (shared - 2)) * r),
  // Someone remembered or in the news: 10 for each of their films they watched or downloaded, 30 at most.
  people: (theirs: number) => Math.min(30, 10 * theirs),
  // The season: they watched or played one of its films in the last month.
  seasonal: (theirs: boolean) => theirs ? 15 : 0,
  // A Top 10 or what is new to stream with a title of it on their watchlist.
  listed: (theirs: number) => theirs ? 10 : 0,
  // The year's best: 15 by how much of the row (its first ten) is in the genres they watch most (`share`, 0 to 1), a weak reason as
  // their genres' row is; and 10 with a title of it on their watchlist, as a Top 10's.
  year: (share: number, theirs: number) => 15 * share + (theirs ? 10 : 0),
  // Their genres, something different: chosen by their watching, a weak reason.
  genre: () => 15,
};
// A big release `d` days ahead (less than 0: since) in their country: 30 less a point a day before (16 two weeks ahead), 30 on the day and
// the week after (a Before row stays about a week once out), then 3 less a day, none from day 17, when its row is over (foryou.ts, goingFrom).
const release = (d: number) => d >= 0 ? Math.max(0, 30 - d) : -d <= 7 ? 30 : Math.max(0, 30 - 3 * (-d - 7));
// How timely a release with nothing of theirs in it (A 0) is at most: still over the bar for everyone in its weeks (K 22 + 20 + Q), never
// above a row of their own as a film they watched this week would be (learned:D-PK-2).
export const NOT_THEIRS = 20;
export const TIMELY = {
  release,
  // A big release as it counts for this person, with `about` (A) what of it is theirs: with nothing, NOT_THEIRS at most.
  ahead: (d: number, about: number) => about > 0 ? release(d) : Math.min(NOT_THEIRS, release(d)),
  // Someone who died `days` ago: 30, 4 less each day (2 on day 7).
  death: (days: number) => Math.max(0, 30 - 4 * Math.max(0, days)),
  // Someone first in the news `days` ago: 20, a point less each day.
  news: (days: number) => Math.max(0, 20 - Math.max(0, days)),
  // The season: in its heart, 28; in the rest of its window 14, under the bar's reason, so alone it is not picked there.
  season: (heart: boolean) => heart ? 28 : 14,
  // This week's Top 10, what is new to stream this month: the bar's reason, no more.
  chart: () => 15,
  // A row from a title they finished `ago` seconds ago (learned:D-PK-7): right after, as timely as anything is (30, a release on its
  // day), fading smoothly (half a cosine) to none FRESH_FOR after, so the next day it sits where it would anyway. 29.5 two hours on,
  // 25.6 at six, 15 at twelve.
  finished: (ago: number) => ago >= FRESH_FOR ? 0 : 15 * (1 + Math.cos(Math.PI * Math.max(0, ago) / FRESH_FOR)),
  // The year's best, on `day` (YYYY-MM-DD): 24 on the first day of YEAR_END, rising evenly to 30 on its last (as timely as a release
  // on its day), none outside it.
  year: (day: string) => {const year = yearOf(day); if (!year) return 0; const from = `${year}-${YEAR_END.from}`, all = daysFrom(from, `${year}-${YEAR_END.to}`); return 24 + 6 * daysFrom(from, day) / all;},
};
/* The weeks the year's best is picked in (MM-DD, inclusive), each year: from mid-December to the year's last day. */
export const YEAR_END = {from: '12-15', to: '12-31'};
/* How the year's best is ranked: TMDB is asked for what is rated YEAR_LEAST or more, most voted first (worker/foryou.ts, yearSearch),
   and the hub ranks it by a weighted rating, the IMDb Top 250 formula: wr = v/(v+m)·R + m/(v+m)·C, R a title's average, v its votes,
   C YEAR_MEAN and m YEAR_WEIGHT (by type). An average alone puts titles few people rated on top, fans' votes for an anime or a
   direct-to-video film over the year's widely seen best; weighed so, a title needs many votes to rise far above the mean
   (learned:D-PK-8). */
export const YEAR_LEAST = 7, YEAR_MEAN = 6.8, YEAR_WEIGHT = {movie: 2000, series: 600};
export const yearRating = (type: 'movie' | 'series', average: number, votes: number) => {const m = YEAR_WEIGHT[type]; return votes / (votes + m) * average + m / (votes + m) * YEAR_MEAN;};
/* What Kinds of pick says of the year's best outside its weeks (YEAR_END.from, in words). */
export const YEAR_BACK = 'Back from 15 December';
/* The year whose best is picked on `day` (YYYY-MM-DD), '' outside YEAR_END. */
export const yearOf = (day: string) => day.slice(5) >= YEAR_END.from && day.slice(5) <= YEAR_END.to ? day.slice(0, 4) : '';
/* The kinds a title they watched seeds (a pick's `seed`): the ones a finish can bring, and the ones a fresh watch makes timely. */
export const SEEDED = ['because', 'series', 'crew', 'actor'];
/* How long a finished title stays timely (TIMELY.finished), in seconds: about a day. */
export const FRESH_FOR = 86400;
/* The seasons (MM-DD, inclusive) and the TMDB keyword behind each, checked on themoviedb.org on 2026-11-22. `heart`: from when it is
   most timely, to its holiday (`day`). */
export const SEASONS = [{id: 'christmas', name: 'Christmas movies', from: '11-15', to: '12-31', heart: '12-01', day: '12-25', keyword: '207317'}, {id: 'halloween', name: 'Halloween movies', from: '10-01', to: '11-01', heart: '10-15', day: '10-31', keyword: '3335'}];
export type Season = typeof SEASONS[number];
// Whether a day (YYYY-MM-DD) is in the season's heart (TIMELY.season).
export const inHeart = (season: Season, day: string) => day.slice(5) >= season.heart && day.slice(5) <= season.day;
const isoAt = (at: number) => new Date(at * 1000).toISOString().slice(0, 10);
export const daysFrom = (day: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000);
/* T of a pick at `at` (unix seconds), from what the pick says of itself (learned:D-PK-7: picked once a day, its time parts roll). The
   rest of a pick (K, A, Q, F) is worked out when its candidates are found, once a day and at a finish; T moves with the clock, so it is
   worked out each time the day is laid out (foryou.ts, choose), never kept from an earlier one:
   - a row a title they finished seeds (SEEDED; `why.seen`, when they watched it; not one only downloaded, saved or watched part of):
     TIMELY.finished, by the hours since. These kinds have no other T, so nothing is counted twice. A, by the same time, is how much
     the title is about them and fades over a month (recency); T is whether now is its moment, and is gone in a day;
   - a big release (`why.out`, its day where they watch): TIMELY.ahead, by the days to it, with its A;
   - someone remembered (`why.seen`, when they died): TIMELY.death; someone in the news (`why.since`): TIMELY.news;
   - the season (by its key): TIMELY.season, by whether the day is in its heart; the year's best: TIMELY.year, by the day (none once
     the year is over);
   - anything else (a Top 10, New to stream, a pick made before it said what its T goes by): as it is. */
export function timelyAt<T extends {kind: string; key?: string; why?: Why; parts?: Partial<Parts>}>(pick: T, at: number): T {
  const why = pick.why ?? {}, {T: was, ...parts} = pick.parts ?? {}, days = (from: number) => (at - from) / 86400;
  const season = pick.kind === 'seasonal' ? SEASONS.find(item => pick.key === `seasonal:${item.id}`) : undefined;
  const T = SEEDED.includes(pick.kind) ? (why.seen && !why.how ? TIMELY.finished(at - why.seen) : 0)
    : pick.kind === 'ahead' && why.out ? TIMELY.ahead(daysFrom(isoAt(at), why.out), parts.A ?? 0)
    : pick.kind === 'remember' && why.seen ? TIMELY.death(days(why.seen))
    : pick.kind === 'talked' && why.since ? TIMELY.news(days(why.since))
    : season ? TIMELY.season(inHeart(season, isoAt(at)))
    : pick.kind === 'year' ? TIMELY.year(isoAt(at))
    : was;
  const rounded = T === undefined ? undefined : Math.round(T * 10) / 10;
  return {...pick, parts: rounded ? {...parts, T: rounded} : parts};
}
/* A big release over for them at `at`: past its day where they watch and no longer timely (day 17), as a day's pick leaves it out
   (foryou.ts, goingFrom). */
export const overAt = (pick: {kind: string; why?: Why}, at: number) => pick.kind === 'ahead' && !!pick.why?.out && daysFrom(isoAt(at), pick.why.out) < 0 && !TIMELY.release(daysFrom(isoAt(at), pick.why.out));// A director's row: "Denis Villeneuve, director of Dune"; over NAMED characters with their surname alone; still over, "More from" them.
const NAMED = 40;
export const directorRow = (who: string, title: string) => [`${who}, director of ${title}`, `${who.split(' ').at(-1)}, director of ${title}`].find(name => name.length <= NAMED) ?? `More from ${who}`;
// REASON: what a pick needs to be used at all (clears): about them or timely, this much at least. PER_KIND: of a kind among someone's
// places, as many as the day's options keep of a kind (foryou.ts, choose).
// PER_TITLE: of the rows from one title they watched (Because you watched, its film series, its director, an actor in it), on their
// Home at once (arrange; owner, 11 Dec).
// STALE: F of a pick shown on each of the last three days (worker/foryou.ts: 5 less a day, three days), which goes after the rest of its
// round (arrange).
export const STALE = -15;
// NOT_MINE: of the Before rows with nothing of theirs (a big release only timely by being big, A 0: NOT_THEIRS), on their Home at once
// (arrange; learned:D-PK-11). A Before row of theirs (on their watchlist, a series they watch) is any other pick of its kind.
export const REASON = 15, PER_KIND = 3, PER_TITLE = 2, NOT_MINE = 1;
/* A Before row with nothing of theirs in it: a big release shown to everyone (D-PK-2 (2)), timely by being big alone. */
export const notMine = (pick: {kind: string; parts?: Partial<Parts>}) => pick.kind === 'ahead' && !((pick.parts?.A ?? 0) > 0);
/* A row of their own (learned:D-PK-12): from what they watch (a kind not `now`: FOR_YOU_KINDS), a Before row of theirs (A over 0), or
   their year in review. Never one from what is going on alone (a remembrance, the season, the year's best, the charts, the news), nor a
   Popular titles row kept from before 8 Dec 2026. */
export const theirOwn = (pick: {kind: string; parts?: Partial<Parts>}) => pick.kind === REVIEW_KIND || (pick.kind === 'ahead' ? !notMine(pick) : FOR_YOU_KINDS.some(kind => kind.id === pick.kind && !kind.now));
/* How picks are scored and chosen (scoreOf, arrange, the candidates in worker/foryou.ts), as a number in each person's pick signature
   (foryou.ts, placesOf): bumped with a change to them, it makes every Home a change, re-picked once through the changes queue, one
   person a run (learned:D-PK-3). 2: the one pool of 8 Dec 2026. 3: the vetted formula of 9 Dec 2026 (the bar before F, F on every row,
   each place the best, a release with nothing of theirs 20 at most, a Before row over at T 0 or once its film is seen, series slots).
   4: a title just finished is timely (TIMELY.finished), every T rolls with the clock (timelyAt), two rows a title (11 Dec 2026).
   5: Best of the year, a kind of its own after the season, which also raises K by 2 for every kind above it (17 Dec 2026).
   6: the places go down the order of kinds (arrange, 4); good enough is a reason of its own (clears); the order
   starts with what has its moment (FOR_YOU_KINDS) (18 Dec 2026).
   7: one Before row with nothing of theirs at a time (arrange, NOT_MINE; learned:D-PK-11) (20 Dec 2026).
   8: that one is never Row 1 while a row of their own is on their Home: it goes just after the first (arrange, 5; learned:D-PK-12)
   (20 Dec 2026).
   9: a show they dropped seeds nothing, at every layout too, unless dropped within a day after they finished it (learned:D-PK-13);
   a director's row their films as director alone under a limit too; New to stream digital releases alone (25 Dec 2026).
   10: New to stream digital or disc releases again, as Best of the year (learned:D-PK-15); a show they dropped still seeds when they
   had finished it, however long ago (learned:D-PK-13) (25 Dec 2026). */
export const PICKS_VERSION = 10;
const tenth = (n: number) => Math.round(n * 10) / 10;
export function scoreOf<T extends {kind: string; parts?: Partial<Parts>}>(pick: T, order: string[]): T & {parts: Parts; score: number} {
  const {A = 0, T = 0, Q = 0, F = 0} = pick.parts ?? {}, K = weightOf(order, pick.kind);
  return {...pick, parts: {K, A, T, Q, F}, score: tenth(Math.min(100, K + A + T + Q + F))};
}
/* Good enough for a row (learned:D-PK-10): a reason of its own, about them or timely, REASON at least. Nothing else: never its kind's
   place in the order (K says which kind comes first, never whether a pick is worth a row), nor how good its row is (Q: a movie series
   has two to five films and a genre twenty, so Q tells a kind's own ideas apart and is no bar across kinds; a row too thin or too
   poorly rated is not offered at all, as each kind finds it: foryou.ts, ENOUGH and its searches' least votes and ratings), nor F, which
   orders a kind's own and never takes a row off Home. A kind from what is going on (`now`: a release, someone remembered or in the
   news, the season, the year's best, what is new, the charts) needs its moment too, T over 0: a remembrance a week on is over, however
   many of their films they watched. */
export const clears = (pick: {kind: string; parts?: Partial<Parts>}) => {const {A = 0, T = 0} = pick.parts ?? {}; return (A >= REASON || T >= REASON) && (T > 0 || !isNowKind(pick.kind));};
// The film series a pick is of ('' for none): a Before row's and a More from row's of the same series are one pick. By what it serves,
// else by its key (series:<series>, ahead:<series>: worker/foryou.ts, worker/moments.ts), as the site has it (Shown has no `serve`).
const seriesOf = (pick: {kind: string; key: string; serve?: string}) => /^foryou_(?:before_upnext|series)_(\d+)/.exec(pick.serve ?? '')?.[1] ?? /^(?:series|ahead):(\d+)$/.exec(pick.kind === 'series' || pick.kind === 'ahead' ? pick.key : '')?.[1] ?? '';
type Placeable = {kind: string; key: string; serve?: string; why?: Why; seed?: string; from?: string; parts?: Partial<Parts>; score?: number};
/* The title a row from what they watched goes on ('m603'), for PER_TITLE: its `from`, else its seed for the kinds a title seeds; ''
   for any other row. */
export const titleOf = (pick: {kind: string; seed?: string; from?: string}) => pick.from ?? (SEEDED.includes(pick.kind) && pick.kind !== 'actor' ? pick.seed ?? '' : '');
/* The day's picks put in their places (foryou.ts picks with it; the site lays the day out again with it):
   1. a kept pick stays where it is, and counts for its kind and its film series;
   2. what is under the bar goes; one pick a key; a Before row and a More from row of one film series are one, the higher (a More from
      row keeps the Before row's release day and watchlist with its own reason);
   3. PER_KIND of a kind at most, and PER_TITLE from one title they watched (titleOf: the third goes to the next best that clears);
      of the Before rows with nothing of theirs (notMine), NOT_MINE at most, the best (learned:D-PK-11): a big release everyone is
      shown is one row, not three that leave no room for their own;
   4. the places, in Home order, go first to the rows from a title they finished in the last half day (T from the finish, REASON or
      more: learned:D-PK-7), then down the order of kinds (K: the higher, the first), each kind's best first, and one shown the last
      three days running after every other (STALE) (learned:D-PK-10; it was the best left whatever its kind, D-PK-2, so dragging a
      kind changed little that could be seen);
   5. one exception to the order, narrow: where the first place would hold a Before row with nothing of theirs (notMine) and a row of
      their own (theirOwn, a kept one too) is on their Home, the release goes just after the first such row, the rows between moving
      up one (learned:D-PK-12): a big release everyone is shown never leads a Home that has something of its person's. It moves
      down, never off: with every place after a kept row of their own kept too, it takes the last place not kept above that row (and
      stays where that is the first). A kept pick in the first place stays; with no row of their own, the order holds as it is;
   6. a place left over holds nothing, so it is on no Home in the apps. (A Top 10 and New to stream are timely by being this week's,
      so a quiet day's rows come from them where they are switched on; until 18 Dec, under a bar they never cleared, one took the
      first place as a floor.)
   `found`: scored (scoreOf), the kinds switched off and what the content limit bars already out; `places`: all of them, in Home order;
   `kept`: those that stay, by place. `left`: every other option, best first. `passed`: by key, why one in `left` was passed over (Passed;
   none for one over the bar that only found no place left), for Kinds of pick on a person's page (settings.tsx, ForYouEditor), so
   the site says why a kind has no row by the picker's own rules. */
export interface Passed {why: 'bar' | 'kind' | 'title' | 'series' | 'release'; by?: string[]}
export function arrange<T extends Placeable>(found: T[], places: string[], kept: Record<string, Placeable> = {}): {picks: Record<string, T>; left: T[]; passed: Record<string, Passed>} {
  // (`series` and `titles` keep which picks took a series or a title, so a pick passed over for one can say which.)
  const held = Object.values(kept), taken = new Set(held.map(pick => pick.key)), count = new Map<string, number>(), series = new Map(held.flatMap((pick): [string, string][] => seriesOf(pick) ? [[seriesOf(pick), pick.key]] : [])), titles = new Map<string, string[]>();
  let releases = held.filter(notMine).length;
  for (const pick of held) {count.set(pick.kind, (count.get(pick.kind) ?? 0) + 1); const title = titleOf(pick); if (title) titles.set(title, [...titles.get(title) ?? [], pick.key]);}
  const best = [...found].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)), pool: T[] = [], keys = new Set(taken), passed: Record<string, Passed> = {};
  for (const pick of best) {
    if (keys.has(pick.key)) continue;
    if (!clears(pick)) {passed[pick.key] ??= {why: 'bar'}; continue;}
    keys.add(pick.key);
    const of = seriesOf(pick), n = count.get(pick.kind) ?? 0, title = titleOf(pick), by = title ? titles.get(title) ?? [] : [];
    const said: Passed | undefined = of && series.has(of) ? {why: 'series', by: [series.get(of)!]} : n >= PER_KIND ? {why: 'kind'} : by.length >= PER_TITLE ? {why: 'title', by} : notMine(pick) && releases >= NOT_MINE ? {why: 'release'} : undefined;
    if (said) {passed[pick.key] = said; continue;}
    delete passed[pick.key];
    if (notMine(pick)) releases++;
    if (title) titles.set(title, [...by, pick.key]);
    const other = of ? best.find(item => item.kind === 'ahead' && pick.kind === 'series' && seriesOf(item) === of) : undefined;
    if (of) series.set(of, pick.key);
    count.set(pick.kind, n + 1);
    pool.push(other?.why ? {...pick, why: {...pick.why, ...(other.why.out ? {out: other.why.out} : {}), ...(other.why.where ? {where: other.why.where} : {}), ...(other.why.list ? {list: true as const} : {})}} : pick);
  }
  // A row from a title they finished in the last half day first (fresh: its moment, learned:D-PK-7); then down the order (K), each
  // kind's best first (three of a kind at most already, a kept one among them: above); one shown on each of the last three days (F at
  // STALE or less) after every other, so nothing holds a row for weeks.
  const fresh = (pick: T) => Number(!(SEEDED.includes(pick.kind) && (pick.parts?.T ?? 0) >= REASON)), stale = (pick: T) => Number((pick.parts?.F ?? 0) <= STALE);
  pool.sort((a, b) => fresh(a) - fresh(b) || stale(a) - stale(b) || (b.parts?.K ?? 0) - (a.parts?.K ?? 0) || (b.score ?? 0) - (a.score ?? 0));
  const picks: Record<string, T> = {};
  for (const place of places) if (!kept[place] && pool.length) picks[place] = pool.shift()!;
  // (5) A release with nothing of theirs in the first place while a row of their own is on Home: it takes the first place not kept at
  // or after that row (the row's own where it was picked, not kept), and every pick from the second place to there moves up one place
  // not kept, that row among them (learned:D-PK-12).
  const first = places[0], lead = first !== undefined && !kept[first] ? picks[first] : undefined;
  if (lead && notMine(lead)) {
    const at = places.findIndex(place => {const pick = kept[place] ?? picks[place]; return !!pick && theirOwn(pick);}), free = places.filter(place => !kept[place]);
    const next = free.findIndex(place => places.indexOf(place) >= at), to = at < 0 ? 0 : next < 0 ? free.length - 1 : next;
    if (to > 0) {
      const after = free.slice(1, to + 1).map(place => picks[place]);
      free.slice(0, to).forEach((place, n) => {if (after[n]) picks[place] = after[n]; else delete picks[place];});
      picks[free[to]] = lead;
    }
  }
  const on = new Set([...taken, ...Object.values(picks).map(pick => pick.key)]), once = new Set<string>();
  return {picks, left: best.filter(pick => !on.has(pick.key) && !once.has(pick.key) && !!once.add(pick.key)), passed};
}
/* A pick's reason in a line, for whoever is looking (`mine`: their own page), with a day in the viewer's own days: "on your watchlist ·
   you've seen Dune and Dune: Part Two · out 15 Dec" (where they watch; "out 18 Dec in the US" when that is not known: Why, `where`).
   Said from what the pick says of itself (Why); one made before it said so has none. */
/* A country by its two-letter code, as a sentence says it ("the US", "Nigeria"). */
const THE: Record<string, string> = {US: 'the US', GB: 'the UK', AE: 'the UAE', NL: 'the Netherlands', PH: 'the Philippines', CZ: 'the Czech Republic'};
export function regionName(code: string): string {
  const cc = code.toUpperCase();
  try {return THE[cc] ?? new Intl.DisplayNames(['en'], {type: 'region'}).of(cc) ?? cc;} catch {return cc;}
}
export function reasonOf(pick: {kind: string; why?: Why}, mine = true, now = Date.now()): string {
  if (!pick.why) return '';
  const {title = '', seen, who = '', more = 0, how, list, had = [], out, where, n = 0, genres = []} = pick.why, you = mine ? 'you' : 'they', your = mine ? 'your' : 'their', youve = mine ? 'you’ve' : 'they’ve';
  const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0), daysTo = (at: number) => Math.round((midnight(at) - midnight(now)) / 86_400_000);
  const short = (at: number) => new Date(at).toLocaleDateString(undefined, {day: 'numeric', month: 'short', ...(new Date(at).getFullYear() !== new Date(now).getFullYear() ? {year: 'numeric'} : {})});
  const dayOf = (iso: string) => Date.parse(`${iso}T12:00:00`), on = (at: number) => {const days = -daysTo(at); return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? `on ${new Date(at).toLocaleDateString(undefined, {weekday: 'long'})}` : `on ${short(at)}`;};
  const did = how === 'downloaded' ? 'downloaded' : how === 'played' ? 'played' : how === 'partly' ? 'watched part of' : 'watched', when = seen ? ` ${on(seen * 1000)}` : '', there = where ? ` in ${regionName(where)}` : '';
  const parts: (string | false | undefined)[] = ({
    ahead: [list && `on ${your} watchlist`, !!had.length && (how === 'downloaded' || how === 'played' ? `${you} ${how} ${had[0]}` : `${youve} seen ${said(had)}`), out && `out ${short(dayOf(out))}${there}`],
    series: [`${you} ${did} ${title}`, more > 0 && `${more} more out`, list && `the new one is on ${your} watchlist`, out && `the new one out ${short(dayOf(out))}${there}`],
    because: [how === 'saved' ? `${title} is on ${your} watchlist` : `${you} ${did} ${title}${when}`],
    pickup: [`${title}${more ? ` and ${more} more` : ''} left partway`],
    crew: [`${who} directed ${title}, which ${you} ${did}${when}`],
    actor: [`in ${said(had)}, which ${you} ${did} lately`],
    remember: [n > 0 && `${youve} seen ${n === 1 ? 'one' : n} of their films`, seen && `died ${short(seen * 1000)}`],
    talked: [more > 1 && `${more} times as many readers as usual`],
    seasonal: [!!had.length && `${you} ${how === 'played' ? 'played' : 'watched'} ${had[0]}`, out && daysTo(dayOf(out)) > 1 ? `${daysTo(dayOf(out))} days to ${title.replace(/ movies$/, '')}` : 'in season'],
    top10: [n > 0 && `${n} on ${your} watchlist`, `this week in ${title}`],
    year: [n > 0 && `${n === 1 ? 'one is' : `${n} are`} on ${your} watchlist`, !!genres.length && `${said(genres)}, which ${you} watch most`, `the best of ${title} ${you} haven’t seen`],
    new: [n > 0 && `${n === 1 ? 'one is' : `${n} are`} on ${your} watchlist`, `out to stream lately in ${title}`],
    genres: [`most of what ${you} watch lately is ${title}`],
    different: ['a change from the usual'],
    // Their year in review, held in the first place from 26 Dec to 10 Jan (worker/foryou.ts, stayOf; learned:D-YR-1).
    review: [`the titles that made ${your} ${title.replace(/^Your /, '')}`, 'here until 10 Jan'],
  } as Record<string, (string | false | undefined)[]>)[pick.kind] ?? [];
  return parts.filter(Boolean).join(' · ');
}
/* Rows whose switching was kept as a choice on top of the Home above until 2026-12-03 (picks, in rowsOf): a person's own account
   rows, the rows for children, the For you places, and the collections of lists others in the hub shared. Nothing is kept this way
   any more. */
export const PICKABLE = new Set([...TRAKT_IDS, ...KIDS_IDS]);
export const pickable = (id: string) => PICKABLE.has(id) || isPlace(id) || isShared(id);
/* Where a row's titles come from, as shown: Trending is the Top 10s where each person watches, or under a content limit a TMDB search
   (native.ts). */
/* The pill of a row that comes from the person's OWN account or watching, in their words ("Your Trakt") or their manager's
   ("Their Trakt"); nothing for a row from a public source, which names its source in plain text after its kind instead
   (home.tsx, lineOf). One rule for every place a row is listed. Which account, for the rows that follow a person's accounts, is
   the row's `source` as their Home has it (personRows, below):
   - Watchlist: Trakt, MDBList, or both. Recommended: Trakt, or what they watched. My lists and Lists I liked: Trakt, MDBList,
     or both.
   - Recently Watched, Up Next and New for you, by one rule (feedOf): each account that feeds the row for them, Trakt then
     MDBList, and "your apps" where what they watch in their apps adds to it.
   - Each Trakt list of their own or that they liked: Trakt.
   - A list of their own on MDBList, added from Add row ("MDBList · your list"): MDBList. One added by its link is public.
   A For you row has no source: its line says why it was picked. */
const FEEDS = new Set(['Trakt', 'MDBList', 'Trakt and MDBList', 'Trakt and your apps', 'MDBList and your apps', 'Trakt, MDBList and your apps', 'Your apps',
  // (As a row saved before 11 Dec may still say it.)
  'Trakt and played here', 'MDBList and played here', 'Trakt, MDBList and played here', 'Played here']);
const FOLLOWS = new Set(['watchlist', 'recommended-movies', 'recommended-series', 'recently-watched', 'up-next', 'new-for-you']);
const ACTIVITY = new Set(['recommended-movies', 'recommended-series', 'recently-watched', 'up-next', 'new-for-you']);
export function pillOf(row: {id: string; source: string}, mine = true): string | undefined {
  const Your = mine ? 'Your' : 'Their', you = mine ? 'you' : 'they', your = mine ? 'your' : 'their';
  // A row of their lists says its accounts ahead of anything else ("Trakt and MDBList · your lists" in Add row; on Home, fromOf). One
  // that waits for an account ("Trakt or MDBList") has no pill: its line says what it needs (waitingRows).
  const from = FOLLOWS.has(row.id) ? row.source : SHELF_TITLES[row.id] ? (['MDBList', 'Trakt and MDBList', 'Trakt or MDBList'].find(name => name === row.source.split(' · ')[0]) ?? 'Trakt') : /^trakt-(mine|liked)\./.test(row.id) ? 'Trakt' : / · your list$/.test(row.source) ? row.source.split(' · ')[0] : '';
  // The rows made from what someone does (Recommended, Recently Watched, Up Next, New for you) say only that: which accounts feed
  // them is in the row's own line (aboutRow), for whoever wants it. A watchlist or list names its account: it is that account's.
  if (from === 'What was watched') return `From ${your} activity`;
  if (!FEEDS.has(from)) return undefined;
  if (ACTIVITY.has(row.id)) return `From ${your} activity`;
  const fed = fedBy(from), accounts = [...(fed.trakt ? ['Trakt'] : []), ...(fed.lists ? ['MDBList'] : [])];
  return accounts.length ? `${Your} ${said([...accounts, ...(fed.here ? [`${your} apps`] : [])])}` : fed.here ? `What ${you}’ve watched in ${your} apps` : undefined;
}
/* The world's Trending rows, filled by where each person watches (worker/everyone.ts, placeOf; learned:D-RC-2): without a content
   limit each person's are the Top 10s of the streaming services where they watch, put together, named for that place ("Most watched
   movies in Nigeria"), and the world's where no country with Top 10s is known for them ("Most watched movies in the world"). A name
   someone gave the row is kept as it is. Under a limit the row is as it was: TMDB's search, named as the Home names it. */
export const PLACED: Record<string, {title: string; type: 'movie' | 'series'; word: string}> = {
  'trending-movies': {title: 'Trending Movies', type: 'movie', word: 'movies'}, 'trending-series': {title: 'Trending Shows', type: 'series', word: 'shows'}};
export const placedName = (id: string, place: string) => `Most watched ${PLACED[id]?.word ?? 'titles'} in ${place}`;
/* The name a row is shown by for someone whose rows go by `place` (none: the row's own). */
export const placedTitle = (row: {id: string; title: string}, place: string | undefined, limit: Limit = 'all') => place && limit === 'all' && PLACED[row.id]?.title === row.title ? placedName(row.id, place) : row.title;
export const sourceShown = (row: Row, limit: Limit = 'all') => PLACED[row.id] && limit === 'all' ? row.where ? 'Streaming Top 10s' : 'Streaming Top 10s where each person watches' : row.source;
export const isTrakt = (item: Row) => item.source === 'Trakt' || item.source.startsWith('Trakt ·');
/* ---------- suggested rows ("Ready-made rows" in Add row) ----------
   Each is a real row: its id is the Home row it makes, so one already on a Home shows as on it. A part is one source:
   a public MDBList list (read with the hub's MDBList key, or the person's own), a TMDB collection or a TMDB search (the TMDB key
   only). A row with folders is a collection, one folder per part. Ids and lists were checked on 2026-11-20. */
/* `slug`: the list's user/name on MDBList, which its public export is read by without a key (worker/suggest.ts), for the rows
   "Because you watched" can point to. */
export type Part = {mdblist: number; type: 'movie' | 'series'; slug?: string} | {collection: number} | {discover: string; type: 'movie' | 'series'; params: Record<string, string>};
export type Limit = Settings['limit'];
export interface Suggestion {
  id: string; title: string; kind: string; source: string; parts: {title: string; part: Part; cover?: string}[];
  // section: where Add row lists it (SECTIONS); hide: limits under which most of it would be filtered out; season: [from, to] as MM-DD.
  section: Section; hide?: Limit[]; season?: [string, string];
}
/* Add row lists the suggestions in small labelled sections, in this order; under a content limit "For children" comes first. */
export const SECTIONS = [{id: 'season', title: 'In season'}, {id: 'worlds', title: 'Worlds and series'}, {id: 'regions', title: 'Countries and languages'},
  {id: 'studios', title: 'Studios and channels'}, {id: 'acclaimed', title: 'Acclaimed and new'}, {id: 'children', title: 'For children'}] as const;
export type Section = typeof SECTIONS[number]['id'];
// AIOMetadata works this out each day (tmdbDiscoverDateTokens.ts): only what is out already.
const TODAY = '__tmdb_date__:today:to';
const partSource = (part: Part) => 'mdblist' in part ? 'MDBList' : 'TMDB';
const sourceOf = (parts: Suggestion['parts']) => [...new Set(parts.map(({part}) => partSource(part)))].join(' and ');
const one = (id: string, title: string, kind: string, part: Part, extra: Partial<Suggestion> & {section: Section}): Suggestion => ({id, title, kind, source: partSource(part), parts: [{title, part}], ...extra});
// Folder art for suggested collections, shown as each folder's tile in the apps and on the site, from the hub's own address at twice
// the size an app shows it (worker/native.ts; learned:D-PX-1): Kometa's default images (Kometa-Team/Default-Images at ab842c4,
// public/art/kometa), and ours where it has none (public/art/aiohub, made from scripts/art/cbbc.jpg: the 2023 CBBC logo, public
// domain), each made 400x600 by ffmpeg as scripts/covers.py makes the rest.
const POSTERS: Record<string, string> = {'Disney Channel': 'kometa/poster-disney-channel-ece46951', 'Disney Junior': 'kometa/poster-disney-junior-8f0c11ec',
  'Disney XD': 'kometa/poster-disney-xd-48825d3f', 'Cartoon Network': 'kometa/poster-cartoon-network-28a94c0c', Nickelodeon: 'kometa/poster-nickelodeon-89fa1263',
  'Nick Jr.': 'kometa/poster-nick-jr-df993fbe', 'PBS Kids': 'kometa/poster-pbs-kids-d9c48f2f', CBeebies: 'kometa/poster-cbeebies-f5a0567e', CBBC: 'aiohub/poster-cbbc-2668f513',
  Pixar: 'kometa/poster-pixar-0b81b86a', 'Disney Animation': 'kometa/poster-disney-animation-97158fdc', DreamWorks: 'kometa/poster-dreamworks-4db7f7db',
  Illumination: 'kometa/poster-illumination-a0077e91', 'Sony Animation': 'kometa/poster-sony-animation-e52a5090', 'Studio Ghibli': 'kometa/poster-studio-ghibli-21e9ad35',
  Aardman: 'kometa/poster-aardman-6c0d3df1', LAIKA: 'kometa/poster-laika-a8972fc2'};
export const posterOf = (title: string) => `/art/${POSTERS[title]}.jpg`;
const tabs = (id: string, title: string, parts: Suggestion['parts'], extra: Partial<Suggestion> & {section: Section}): Suggestion => ({id, title, kind: `Collection · ${parts.length} folders`, source: sourceOf(parts), parts, ...extra});
const list = (id: number, type: 'movie' | 'series', title: string, extra: Partial<Suggestion> & {section: Section}) => one(`mdblist.${id}.${type}`, title, type === 'movie' ? 'Movies' : 'Series', {mdblist: id, type}, extra);
// The order is the fixed popularity order: what most households reach for first.
export const SUGGESTED: Suggestion[] = [
  list(8113, 'movie', 'Christmas Movies', {section: 'season', season: ['11-15', '12-31']}),
  list(41422, 'movie', 'Halloween Movies', {section: 'season', season: ['10-01', '11-01'], hide: ['kids', 'teen']}),
  // Under a content limit, Halloween films made for children instead.
  list(7942, 'movie', 'Halloween Movies for Kids', {section: 'season', season: ['10-01', '11-01'], hide: ['all']}),
  // Star Wars shows: a list with the animated ones too (Clone Wars, Rebels, The Bad Batch), not live action alone (checked 3 Dec).
  tabs('sg.star-wars', 'Star Wars', [{title: 'Movies', part: {mdblist: 198749, type: 'movie', slug: 'mouad-alr-e76a0d/star-wars-movies-release-order'}}, {title: 'Shows', part: {mdblist: 162861, type: 'series', slug: 'pawdog/star-wars-tv-series-collection'}}], {section: 'worlds', hide: ['kids']}),
  tabs('sg.mcu', 'Marvel Cinematic Universe', [{title: 'Movies', part: {discover: 'mcu', type: 'movie', params: {with_keywords: '180547', sort_by: 'primary_release_date.asc', 'with_runtime.gte': '60', 'primary_release_date.lte': TODAY}}}, {title: 'Shows', part: {mdblist: 32047, type: 'series', slug: 'lt3dave/marvel-cinematic-universe-mcu-shows-in-order'}}], {section: 'worlds', hide: ['kids']}),
  tabs('sg.wizarding-world', 'Wizarding World', [{title: 'Harry Potter', part: {collection: 1241}}, {title: 'Fantastic Beasts', part: {collection: 435259}}], {section: 'worlds', hide: ['kids']}),
  tabs('sg.middle-earth', 'Middle-earth', [{title: 'The Lord of the Rings', part: {collection: 119}}, {title: 'The Hobbit', part: {collection: 121938}}], {section: 'worlds', hide: ['kids']}),
  one('sg.bond', 'James Bond', 'Movies, in order', {collection: 645}, {section: 'worlds', hide: ['kids']}),
  one('sg.pixar', 'Pixar', 'Movies', {discover: 'pixar', type: 'movie', params: {with_companies: '3', sort_by: 'popularity.desc', 'with_runtime.gte': '40', 'primary_release_date.lte': TODAY}}, {section: 'studios'}),
  one('sg.ghibli', 'Studio Ghibli', 'Movies', {discover: 'ghibli', type: 'movie', params: {with_companies: '10342', sort_by: 'popularity.desc', 'with_runtime.gte': '60', 'primary_release_date.lte': TODAY}}, {section: 'studios'}),
  list(33459, 'movie', 'Best Picture Winners', {section: 'acclaimed', hide: ['kids', 'teen']}),
  list(101881, 'movie', 'IMDb Top 250 Movies', {section: 'acclaimed', hide: ['kids', 'teen']}),
  list(101882, 'series', 'IMDb Top 250 Shows', {section: 'acclaimed', hide: ['kids', 'teen']}),
  list(86934, 'movie', 'New on Digital', {section: 'acclaimed', hide: ['kids']}),
  // Kids' TV channels and animation studios, from TMDB (network and company ids checked on 2026-11-21): under a limit each folder
  // asks TMDB for rated titles only, so they come full.
  tabs('sg.kids-channels', 'Kids’ Channels', ([['Disney Channel', 54], ['Disney Junior', 281], ['Disney XD', 44], ['Cartoon Network', 56], ['Nickelodeon', 13], ['Nick Jr.', 35], ['PBS Kids', 122], ['CBeebies', 166], ['CBBC', 15]] as [string, number][])
    .map(([title, id]) => ({title, cover: posterOf(title), part: {discover: `network-${id}`, type: 'series' as const, params: {with_networks: String(id), sort_by: 'popularity.desc', 'vote_count.gte': '5'}}})), {section: 'studios'}),
  tabs('sg.animation-studios', 'Animation Studios', ([['Pixar', 3], ['Disney Animation', 6125], ['DreamWorks', 521], ['Illumination', 6704], ['Sony Animation', 2251], ['Studio Ghibli', 10342], ['Aardman', 297], ['LAIKA', 11537]] as [string, number][])
    .map(([title, id]) => ({title, cover: posterOf(title), part: {discover: `studio-${id}`, type: 'movie' as const, params: {with_companies: String(id), sort_by: 'popularity.desc', 'with_runtime.gte': '40', 'primary_release_date.lte': TODAY}}})), {section: 'studios'}),
  // For children. Suggested only, never on by default. (The hub's "Popular Animated Shows" list is not for children.)
  list(13621, 'movie', 'Kids’ Movies, around 7', {section: 'children'}),
  list(154863, 'series', 'Kids’ Shows, around 7', {section: 'children'}),
  list(185001, 'movie', 'Movies for 9 to 12', {section: 'children'}),
  list(65386, 'series', 'Kids’ Shows, up to 12', {section: 'children'}),
];
/* Countries and languages as a general, opt-in layer: all ISO countries and ISO 639-1 languages, each with TMDB movies and
   shows rows generated from its code, the same for every one. Nothing here is a default row; existing Homes stay as they are. */
const COUNTRY_CODES = `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`.split(' ');
const LANGUAGE_CODES = `aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu`.split(' ');
// Static English names keep the chooser readable where a browser's Intl data lacks an obscure code.
const COUNTRY_NAMES: Record<string, string> = {
  "AD":"Andorra", "AE":"United Arab Emirates", "AF":"Afghanistan", "AG":"Antigua & Barbuda", "AI":"Anguilla", "AL":"Albania", "AM":"Armenia", "AO":"Angola",
  "AQ":"Antarctica", "AR":"Argentina", "AS":"American Samoa", "AT":"Austria", "AU":"Australia", "AW":"Aruba", "AX":"Åland Islands", "AZ":"Azerbaijan",
  "BA":"Bosnia & Herzegovina", "BB":"Barbados", "BD":"Bangladesh", "BE":"Belgium", "BF":"Burkina Faso", "BG":"Bulgaria", "BH":"Bahrain", "BI":"Burundi",
  "BJ":"Benin", "BL":"St. Barthélemy", "BM":"Bermuda", "BN":"Brunei", "BO":"Bolivia", "BQ":"Caribbean Netherlands", "BR":"Brazil", "BS":"Bahamas",
  "BT":"Bhutan", "BV":"Bouvet Island", "BW":"Botswana", "BY":"Belarus", "BZ":"Belize", "CA":"Canada", "CC":"Cocos (Keeling) Islands", "CD":"Congo - Kinshasa",
  "CF":"Central African Republic", "CG":"Congo - Brazzaville", "CH":"Switzerland", "CI":"Côte d’Ivoire", "CK":"Cook Islands", "CL":"Chile", "CM":"Cameroon", "CN":"China",
  "CO":"Colombia", "CR":"Costa Rica", "CU":"Cuba", "CV":"Cape Verde", "CW":"Curaçao", "CX":"Christmas Island", "CY":"Cyprus", "CZ":"Czechia",
  "DE":"Germany", "DJ":"Djibouti", "DK":"Denmark", "DM":"Dominica", "DO":"Dominican Republic", "DZ":"Algeria", "EC":"Ecuador", "EE":"Estonia",
  "EG":"Egypt", "EH":"Western Sahara", "ER":"Eritrea", "ES":"Spain", "ET":"Ethiopia", "FI":"Finland", "FJ":"Fiji", "FK":"Falkland Islands",
  "FM":"Micronesia", "FO":"Faroe Islands", "FR":"France", "GA":"Gabon", "GB":"United Kingdom", "GD":"Grenada", "GE":"Georgia", "GF":"French Guiana",
  "GG":"Guernsey", "GH":"Ghana", "GI":"Gibraltar", "GL":"Greenland", "GM":"Gambia", "GN":"Guinea", "GP":"Guadeloupe", "GQ":"Equatorial Guinea",
  "GR":"Greece", "GS":"South Georgia & South Sandwich Islands", "GT":"Guatemala", "GU":"Guam", "GW":"Guinea-Bissau", "GY":"Guyana", "HK":"Hong Kong SAR China", "HM":"Heard & McDonald Islands",
  "HN":"Honduras", "HR":"Croatia", "HT":"Haiti", "HU":"Hungary", "ID":"Indonesia", "IE":"Ireland", "IL":"Israel", "IM":"Isle of Man",
  "IN":"India", "IO":"British Indian Ocean Territory", "IQ":"Iraq", "IR":"Iran", "IS":"Iceland", "IT":"Italy", "JE":"Jersey", "JM":"Jamaica",
  "JO":"Jordan", "JP":"Japan", "KE":"Kenya", "KG":"Kyrgyzstan", "KH":"Cambodia", "KI":"Kiribati", "KM":"Comoros", "KN":"St. Kitts & Nevis",
  "KP":"North Korea", "KR":"South Korea", "KW":"Kuwait", "KY":"Cayman Islands", "KZ":"Kazakhstan", "LA":"Laos", "LB":"Lebanon", "LC":"St. Lucia",
  "LI":"Liechtenstein", "LK":"Sri Lanka", "LR":"Liberia", "LS":"Lesotho", "LT":"Lithuania", "LU":"Luxembourg", "LV":"Latvia", "LY":"Libya",
  "MA":"Morocco", "MC":"Monaco", "MD":"Moldova", "ME":"Montenegro", "MF":"St. Martin", "MG":"Madagascar", "MH":"Marshall Islands", "MK":"North Macedonia",
  "ML":"Mali", "MM":"Myanmar (Burma)", "MN":"Mongolia", "MO":"Macao SAR China", "MP":"Northern Mariana Islands", "MQ":"Martinique", "MR":"Mauritania", "MS":"Montserrat",
  "MT":"Malta", "MU":"Mauritius", "MV":"Maldives", "MW":"Malawi", "MX":"Mexico", "MY":"Malaysia", "MZ":"Mozambique", "NA":"Namibia",
  "NC":"New Caledonia", "NE":"Niger", "NF":"Norfolk Island", "NG":"Nigeria", "NI":"Nicaragua", "NL":"Netherlands", "NO":"Norway", "NP":"Nepal",
  "NR":"Nauru", "NU":"Niue", "NZ":"New Zealand", "OM":"Oman", "PA":"Panama", "PE":"Peru", "PF":"French Polynesia", "PG":"Papua New Guinea",
  "PH":"Philippines", "PK":"Pakistan", "PL":"Poland", "PM":"St. Pierre & Miquelon", "PN":"Pitcairn Islands", "PR":"Puerto Rico", "PS":"Palestinian Territories", "PT":"Portugal",
  "PW":"Palau", "PY":"Paraguay", "QA":"Qatar", "RE":"Réunion", "RO":"Romania", "RS":"Serbia", "RU":"Russia", "RW":"Rwanda",
  "SA":"Saudi Arabia", "SB":"Solomon Islands", "SC":"Seychelles", "SD":"Sudan", "SE":"Sweden", "SG":"Singapore", "SH":"St. Helena", "SI":"Slovenia",
  "SJ":"Svalbard & Jan Mayen", "SK":"Slovakia", "SL":"Sierra Leone", "SM":"San Marino", "SN":"Senegal", "SO":"Somalia", "SR":"Suriname", "SS":"South Sudan",
  "ST":"São Tomé & Príncipe", "SV":"El Salvador", "SX":"Sint Maarten", "SY":"Syria", "SZ":"Eswatini", "TC":"Turks & Caicos Islands", "TD":"Chad", "TF":"French Southern Territories",
  "TG":"Togo", "TH":"Thailand", "TJ":"Tajikistan", "TK":"Tokelau", "TL":"Timor-Leste", "TM":"Turkmenistan", "TN":"Tunisia", "TO":"Tonga",
  "TR":"Türkiye", "TT":"Trinidad & Tobago", "TV":"Tuvalu", "TW":"Taiwan", "TZ":"Tanzania", "UA":"Ukraine", "UG":"Uganda", "UM":"U.S. Outlying Islands",
  "US":"United States", "UY":"Uruguay", "UZ":"Uzbekistan", "VA":"Vatican City", "VC":"St. Vincent & Grenadines", "VE":"Venezuela", "VG":"British Virgin Islands", "VI":"U.S. Virgin Islands",
  "VN":"Vietnam", "VU":"Vanuatu", "WF":"Wallis & Futuna", "WS":"Samoa", "YE":"Yemen", "YT":"Mayotte", "ZA":"South Africa", "ZM":"Zambia",
  "ZW":"Zimbabwe"
};
const LANGUAGE_NAMES: Record<string, string> = {
  "aa":"Afar", "ab":"Abkhazian", "ae":"Avestan", "af":"Afrikaans", "ak":"Akan", "am":"Amharic", "an":"Aragonese", "ar":"Arabic",
  "as":"Assamese", "av":"Avaric", "ay":"Aymara", "az":"Azerbaijani", "ba":"Bashkir", "be":"Belarusian", "bg":"Bulgarian", "bh":"Bhojpuri",
  "bi":"Bislama", "bm":"Bambara", "bn":"Bangla", "bo":"Tibetan", "br":"Breton", "bs":"Bosnian", "ca":"Catalan", "ce":"Chechen",
  "ch":"Chamorro", "co":"Corsican", "cr":"Cree", "cs":"Czech", "cu":"Church Slavic", "cv":"Chuvash", "cy":"Welsh", "da":"Danish",
  "de":"German", "dv":"Divehi", "dz":"Dzongkha", "ee":"Ewe", "el":"Greek", "en":"English", "eo":"Esperanto", "es":"Spanish",
  "et":"Estonian", "eu":"Basque", "fa":"Persian", "ff":"Fula", "fi":"Finnish", "fj":"Fijian", "fo":"Faroese", "fr":"French",
  "fy":"Western Frisian", "ga":"Irish", "gd":"Scottish Gaelic", "gl":"Galician", "gn":"Guarani", "gu":"Gujarati", "gv":"Manx", "ha":"Hausa",
  "he":"Hebrew", "hi":"Hindi", "ho":"Hiri Motu", "hr":"Croatian", "ht":"Haitian Creole", "hu":"Hungarian", "hy":"Armenian", "hz":"Herero",
  "ia":"Interlingua", "id":"Indonesian", "ie":"Interlingue", "ig":"Igbo", "ii":"Sichuan Yi", "ik":"Inupiaq", "io":"Ido", "is":"Icelandic",
  "it":"Italian", "iu":"Inuktitut", "ja":"Japanese", "jv":"Javanese", "ka":"Georgian", "kg":"Kongo", "ki":"Kikuyu", "kj":"Kuanyama",
  "kk":"Kazakh", "kl":"Kalaallisut", "km":"Khmer", "kn":"Kannada", "ko":"Korean", "kr":"Kanuri", "ks":"Kashmiri", "ku":"Kurdish",
  "kv":"Komi", "kw":"Cornish", "ky":"Kyrgyz", "la":"Latin", "lb":"Luxembourgish", "lg":"Ganda", "li":"Limburgish", "ln":"Lingala",
  "lo":"Lao", "lt":"Lithuanian", "lu":"Luba-Katanga", "lv":"Latvian", "mg":"Malagasy", "mh":"Marshallese", "mi":"Māori", "mk":"Macedonian",
  "ml":"Malayalam", "mn":"Mongolian", "mr":"Marathi", "ms":"Malay", "mt":"Maltese", "my":"Burmese", "na":"Nauru", "nb":"Norwegian Bokmål",
  "nd":"North Ndebele", "ne":"Nepali", "ng":"Ndonga", "nl":"Dutch", "nn":"Norwegian Nynorsk", "no":"Norwegian", "nr":"South Ndebele", "nv":"Navajo",
  "ny":"Nyanja", "oc":"Occitan", "oj":"Ojibwa", "om":"Oromo", "or":"Odia", "os":"Ossetic", "pa":"Punjabi", "pi":"Pali",
  "pl":"Polish", "ps":"Pashto", "pt":"Portuguese", "qu":"Quechua", "rm":"Romansh", "rn":"Rundi", "ro":"Romanian", "ru":"Russian",
  "rw":"Kinyarwanda", "sa":"Sanskrit", "sc":"Sardinian", "sd":"Sindhi", "se":"Northern Sami", "sg":"Sango", "si":"Sinhala", "sk":"Slovak",
  "sl":"Slovenian", "sm":"Samoan", "sn":"Shona", "so":"Somali", "sq":"Albanian", "sr":"Serbian", "ss":"Swati", "st":"Southern Sotho",
  "su":"Sundanese", "sv":"Swedish", "sw":"Swahili", "ta":"Tamil", "te":"Telugu", "tg":"Tajik", "th":"Thai", "ti":"Tigrinya",
  "tk":"Turkmen", "tl":"Filipino", "tn":"Tswana", "to":"Tongan", "tr":"Turkish", "ts":"Tsonga", "tt":"Tatar", "tw":"Akan",
  "ty":"Tahitian", "ug":"Uyghur", "uk":"Ukrainian", "ur":"Urdu", "uz":"Uzbek", "ve":"Venda", "vi":"Vietnamese", "vo":"Volapük",
  "wa":"Walloon", "wo":"Wolof", "xh":"Xhosa", "yi":"Yiddish", "yo":"Yoruba", "za":"Zhuang", "zh":"Chinese", "zu":"Zulu"
};
export const COUNTRIES = COUNTRY_CODES.map(code => ({code, name: COUNTRY_NAMES[code] || code})).sort((a, b) => a.name.localeCompare(b.name));
/* A country's name by its two-letter code, as Where you watch lists it (learned:D-RC-3). */
export const countryName = (code: string) => COUNTRY_NAMES[code] || code;
export const SPOKEN_LANGUAGES = LANGUAGE_CODES.map(code => ({code, name: LANGUAGE_NAMES[code] || code})).sort((a, b) => a.name.localeCompare(b.name));
const countryOf = (code: string) => COUNTRIES.find(item => item.code === code);
const languageOf = (code: string) => SPOKEN_LANGUAGES.find(item => item.code === code);
const regionCountryRow = (country: {code: string; name: string}, type: 'movie' | 'series'): Suggestion => {
  const code = country.code.toLowerCase(), movie = type === 'movie';
  return one(`country.${code}.${movie ? 'movies' : 'shows'}`, `${movie ? 'Movies' : 'Shows'} from ${country.name}`, movie ? 'Movies' : 'Series',
    {discover: `country-${code}-${movie ? 'movies' : 'shows'}`, type, params: movie
      ? {with_origin_country: country.code, sort_by: 'popularity.desc', 'vote_count.gte': '5', 'primary_release_date.lte': TODAY}
      : {with_origin_country: country.code, sort_by: 'popularity.desc', 'vote_count.gte': '2', 'first_air_date.lte': TODAY}}, {section: 'regions'});
};
const regionLanguageRow = (language: {code: string; name: string}, type: 'movie' | 'series'): Suggestion => {
  const code = language.code.toLowerCase(), movie = type === 'movie';
  return one(`language.${code}.${movie ? 'movies' : 'shows'}`, `${movie ? 'Movies' : 'Shows'} in ${language.name}`, movie ? 'Movies' : 'Series',
    {discover: `language-${code}-${movie ? 'movies' : 'shows'}`, type, params: movie
      ? {with_original_language: language.code, sort_by: 'popularity.desc', 'vote_count.gte': '5', 'primary_release_date.lte': TODAY}
      : {with_original_language: language.code, sort_by: 'popularity.desc', 'vote_count.gte': '2', 'first_air_date.lte': TODAY}}, {section: 'regions'});
};
const COUNTRY_ROWS: Suggestion[] = COUNTRIES.flatMap(country => [regionCountryRow(country, 'movie'), regionCountryRow(country, 'series')]);
const LANGUAGE_ROWS: Suggestion[] = SPOKEN_LANGUAGES.flatMap(language => [regionLanguageRow(language, 'movie'), regionLanguageRow(language, 'series')]);
const REGION_BY_ID = new Map([...COUNTRY_ROWS, ...LANGUAGE_ROWS].map(item => [item.id, item]));
// Old ids for the two Nigeria discovery rows now generated as any country's rows; saved Homes keep working.
const REGION_ALIASES: Record<string, string> = {'sg.nigeria-movies': 'country.ng.movies', 'sg.nigeria-shows': 'country.ng.shows'};
/* Every ready-made row the Worker checks or reads by id: the static set, and any generated country or language row. */
export const suggestionOf = (id: string) => {const key = REGION_ALIASES[id] ?? id; return SUGGESTED.find(item => item.id === key) ?? REGION_BY_ID.get(key);};
const plainSearch = (text: string) => text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const regionFits = (item: Suggestion, lists: boolean, limit: Limit) => !item.hide?.includes(limit) && (lists || needsLists(item) !== 'all');
/* Region chooser: the same two rows for every country (movies and shows from it) and every language (movies and shows in it), made
   from its code; no country has rows of its own (owner, 30 Dec: learned:D-RW-5). A hub's own picks for a place are its lists, added by
   their link. A query searches every country and language by name or code. Nothing is changed just by searching. */
export function regionSuggestions(query = '', lists = true, limit: Limit = 'all', exact = ''): Suggestion[] {
  const q = plainSearch(query.trim()), out: Suggestion[] = [], seen = new Set<string>(), add = (item: Suggestion) => {if (!seen.has(item.id) && regionFits(item, lists, limit)) {seen.add(item.id); out.push(item);}};
  if (exact) {
    const [kind, code] = exact.split(':');
    if (kind === 'country') {const country = countryOf(code.toUpperCase()); if (country) {add(regionCountryRow(country, 'movie')); add(regionCountryRow(country, 'series'));}}
    else if (kind === 'language') {const language = languageOf(code.toLowerCase()); if (language) {add(regionLanguageRow(language, 'movie')); add(regionLanguageRow(language, 'series'));}}
    return out;
  }
  if (!q) return [];
  for (const country of COUNTRIES) if (plainSearch(country.name).includes(q) || country.code.toLowerCase() === q) {add(regionCountryRow(country, 'movie')); add(regionCountryRow(country, 'series'));}
  for (const language of SPOKEN_LANGUAGES) if (plainSearch(language.name).includes(q) || language.code.toLowerCase() === q) {add(regionLanguageRow(language, 'movie')); add(regionLanguageRow(language, 'series'));}
  return out.slice(0, 120);
}
/* Whether a suggestion reads an MDBList list: all of it ('all'), some folders ('some'), or none. */
/* A folder of a suggested row, known by what fills it, so it is the same one under another name or in another place. */
export const partId = (part: Part) => 'mdblist' in part ? `mdblist.${part.mdblist}.${part.type}` : 'collection' in part ? `collection.${part.collection}` : `discover.${part.discover}`;
export const needsLists = (item: Suggestion) => item.parts.every(part => 'mdblist' in part.part) ? 'all' : item.parts.some(part => 'mdblist' in part.part) ? 'some' : 'none';
/* The suggestions for one Home, in order: in season and suited to its content limit, those on it already included (Add row shows
   them as on Home). `because`: suggestion id -> a title the person watched or saved (their own Home only); those lead their section. */
export function suggestedFor(has: (id: string) => boolean, limit: Limit, lists: boolean, today = new Date(), because: Record<string, string> = {}) {
  // (The day in UTC, as the hub picks a season by: worker/foryou.ts.)
  const day = today.toISOString().slice(5, 10), all = SUGGESTED;
  const fits = (item: Suggestion) => !item.hide?.includes(limit) && (!item.season || (day >= item.season[0] && day <= item.season[1]));
  const on = (id: string) => has(id) || Object.entries(REGION_ALIASES).some(([old, now]) => now === id && has(old));
  const shown = all.filter(item => fits(item) && (lists || on(item.id) || needsLists(item) !== 'all'));
  return {picks: shown.map((item, at) => ({item, at})).sort((a, b) => Number(!because[a.item.id]) - Number(!because[b.item.id]) || a.at - b.at).map(({item}) => item),
    // How many are held back only for want of an MDBList key.
    locked: lists ? 0 : all.filter(item => fits(item) && !on(item.id) && needsLists(item) === 'all').length};
}
/* When a title counts as finished, for the Worker and the site alike, the one line everywhere the hub decides it (learned:D-MK-1):
   played to FINISHED_AT of its listed length, the line Trakt and MDBList already count a watch from (a stop at 80% on Trakt; AIOMetadata
   marks MDBList at the first report from 80%), which the hub cannot move, so the hub, Trakt and MDBList mean the same by finished.
   FINISHED_PCT is the same line as Trakt and MDBList are told it, in percent (a stop's `progress`, a paused spot: PAUSED_MOST).
   For a file that runs longer than its listing: to NEAR_END of the furthest an earlier sitting of it had (worker/finished.ts). That
   furthest point is where someone got to, not where the file ends, so the line stays near it; Trakt is held under FINISHED_PCT for
   such a title until then (worker/front.ts, scrobble), so the two still agree. */
export const FINISHED_AT = 0.8, FINISHED_PCT = Math.round(FINISHED_AT * 100), NEAR_END = 0.95;
/* Finished is one thing and nothing left to resume another (learned:D-MK-2; owner, 30 Dec). A stop past the finished line counts as
   watched everywhere (above: Trakt, MDBList, Activity, Up Next), and still keeps its spot while the time left before the end is more
   than SPOT_LEFT seconds and more than SPOT_SHARE of the title: a film left 20 minutes from its end picks up there, an episode left in
   its credits does not. The end is the credits' start for a film whose credits the hub knows (worker/finished.ts, spotAfter), else its
   length (for a file that runs longer than listed, as far as it is known to run). */
export const SPOT_LEFT = 300, SPOT_SHARE = 0.05;
export const spotLeft = (position: number, length: number, credits = 0) => length > 0 && (credits > 0 && credits < length ? credits : length) - position > Math.max(SPOT_LEFT, length * SPOT_SHARE);
/* How long after a player was last heard from it still counts as on (Activity's Watching now, People's dot; worker/api.ts), in
   seconds. Playing, it reports every few seconds and is noted once a minute. Paused, it is noted once in ten minutes while it is
   awake; one on a sleeping Mac reports only as the Mac wakes, every 16 to 17 minutes (learned:L-CO-01). 45 minutes lets one such
   wake be missed (33 minutes) and leaves room, so a paused player never comes and goes between two of them. */
export const PLAYING_HEARD = 180, PAUSED_HEARD = 2700;
/* Whether a player is still on, the hub's one meaning of it (learned:D-ON-1): Activity's Watching now, the People page's dot, a
   player left paused (worker/api.ts, worker/members.ts). One playing was heard in the last three minutes, one paused in the last 45
   (PAUSED_HEARD), and gives way sooner than that once its person was heard playing anything else since it was last heard (`moved`,
   movedOn). (A paused sitting's stop ends it for the same 45 minutes: worker/front.ts, note.) (Here for the Worker too.) */
export interface Heard {person: string; device: string; item: string; started: number; updated: number; playing?: number | boolean | null; paused?: number | boolean | null; undone?: number | boolean | null; played?: number | null; moved?: number | boolean | null}
export const heardNow = (row: Heard, now: number) => !row.undone && !!row.playing && now - row.updated < (row.paused ? PAUSED_HEARD : PLAYING_HEARD) && !row.moved;
/* `moved` for each sitting as read (worker/api.ts, sittingsOf), from all of its person's before any is left out of the page (a brief
   one over): another of theirs was heard playing (`played`, migrations/0099_played.sql) since this one was last heard.
   - Paused: anywhere, whatever the title, MOVED_AFTER past when it was last noted. They moved on, and an app put to sleep paused (a
     phone's) never says it stopped. One still open goes on saying it is paused, every ten seconds or so, and a paused report comes
     to be noted only once in ten minutes; so once another sitting of theirs has played BEHIND_AFTER past its last note, its next
     report is noted at once (worker/front.ts, stepOf: `behind`). Another's `played` moves a minute at a time at most while it plays
     (noted once a minute), so it passes BEHIND_AFTER, and the open one is noted again, before it can pass MOVED_AFTER: an open
     player is never moved by play going on elsewhere. Only a start, or carrying on after a pause, elsewhere moves it at once, for
     the seconds until its next report. One gone quiet gives way within a minute or two of the other's play.
   - Any, on its own device, as soon as another sitting there played: a screen plays one thing at a time. (Two playing on two
     screens each report at least once a minute.)
   Not a play someone said was not theirs (`undone`); a tick plays nothing (`played` 0). */
export const MOVED_AFTER = 90, BEHIND_AFTER = 30;
export const movedOn = <Row extends Heard>(rows: Row[]): (Row & {moved: number})[] => {
  // The latest each person, and each of their devices, was heard playing. (A sitting's own `played` is never after its `updated`, so
  // none is moved by itself.)
  const latest = new Map<string, number>(), mark = (key: string, at: number) => latest.set(key, Math.max(latest.get(key) ?? 0, at));
  for (const row of rows) if (!row.undone && row.played) {mark(row.person, row.played); mark(`${row.person}\n${row.device}`, row.played);}
  return rows.map(row => Object.assign(row, {moved: (row.paused ? (latest.get(row.person) ?? 0) > row.updated + MOVED_AFTER : false) || (latest.get(`${row.person}\n${row.device}`) ?? 0) > row.updated ? 1 : 0}));
};

/* A length of time, the one way the site writes it: "45 min", "2 h", "3 days", rounded. `most`: the largest unit it goes to, where a smaller one
   says more (an hour and a half of a film in minutes, a week's watching in hours). A sentence about how often something runs, or what
   a limit buys, has it in words instead ("every 5 minutes", "about 5 hours of watching a day"). */
const minutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60));
export const span = (seconds: number, most: 'min' | 'h' | 'days' = 'days') => {
  const hours = Math.round(seconds / 3600), days = Math.round(seconds / 86400);
  return most === 'min' || minutesOf(seconds) < 60 ? `${minutesOf(seconds)} min` : most === 'h' || hours < 24 ? `${hours} h` : `${days} ${days === 1 ? 'day' : 'days'}`;
};
/* The Background work job each step of the background run is part of (worker/steps.ts, by step name), for Yesterday's runs and the
   job whose work waited longest (src/pages.tsx, runsOf). A step added there gets a name here too (tests/api.test.mjs checks). */
export const STEP_JOBS: Record<string, string> = {
  failover: 'Watching servers', resend: 'Updating Home', changed: 'Daily rows', streams: 'Keeping streams ready', homes: 'Keeping Homes ready',
  match: 'Trakt sync: Trakt to apps', hearts: 'Syncing watchlists', drift: 'Keeping Trakt and MDBList matched', moments: 'What’s going on in film',
  foryou: 'Daily rows', leftovers: 'Filling gaps in MDBList', nightly: 'Recommended, Up Next and New for you', year: 'Year in review',
  available: 'Telling people a saved film is out', level: 'Copying watch history', services: 'Services and Genres', titles: 'Ready-made rows',
  lists: 'Ready-made lists', kept: 'Homes ready to open', history: 'Keeping history safe', rate: 'Ratings for content limits', brought: 'History brought in',
};
/* The same length in words, in a sentence to a member (worker/members.ts, a paused player): minutes under an hour, as span has them, else
   whole hours however many ("45 minutes", "1 hour", "30 hours"). */
export const spanSaid = (seconds: number) => {const minutes = minutesOf(seconds), hours = Math.round(seconds / 3600); return minutes < 60 ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : `${hours} ${hours === 1 ? 'hour' : 'hours'}`;};
/* A count as it is said when it is an estimate: two figures past a hundred. */
export const roughly = (count: number) => (count < 100 ? count : Number(count.toPrecision(2))).toLocaleString('en-US');

/* ---------- Needs a look: the one rule ---------- */
/* What someone can do something about, on top of People and of Hub, Status alike (src/pages.tsx, NeedsLook), and what the hub
   tells the manager of as each comes (worker/needs.ts): a line for each thing, each the way to where it is put right: their accounts
   (Trakt, MDBList, their history), their devices (a profile no app can sign in to yet, a player left paused), or their settings (today's
   limit, with Add 10% today: `extra`). What waits by itself (Trakt asked for time or not answering, however long, changes on their way
   to it, a server having trouble) is not here: Background work says what waits for Trakt (owner, 11 Dec: learned:D-ST-2). Their Trakt
   sync is a line only when someone has to do something: Trakt wants them to sign in again, or MDBList refuses their key
   (MDBLIST_REFUSED). Trakt refusing their account itself (TRAKT_REFUSED) is told apart and kept, not yet a line. `key`: what the line is about, the same however its words change (how long a player has been
   paused), so it is told once. How long each is let be before it is said: a profile still being set up after it was made; and, in Background work only, a history
   copy that has stopped (it tries again by itself, so only once it has not managed for a day: backgroundNotes). */
export const LOOK_AFTER = 3600, STOPPED_AFTER = 86400;
/* What puts itself right but is worth knowing, said in Background work on Status (src/pages.tsx, Background) and nowhere else: never a Needs
   a look line nor a notification (owner, 11 Dec: learned:D-ST-2). Someone's history being copied (worker/level.ts) that has failed for over
   STOPPED_AFTER, and someone's history not yet back in their apps after their setup was made again (worker/history.ts, owed for over a
   day). One line each, by name. */
export const LEVEL_STOPPED = (name: string) => `Copying ${name}’s watch history has stopped for now. It tries again by itself.`;
export const OWED_SAID = (name: string) => `Some of ${name}’s history isn’t back in their apps yet. It keeps trying by itself.`;
export function backgroundNotes(people: NeedPerson[], now: number): string[] {
  const time = now / 1000;
  return people.filter(person => !person.left).flatMap(person => [
    ...(person.level?.failing && person.level.why && !person.history?.again && time - person.level.failing > STOPPED_AFTER ? [LEVEL_STOPPED(person.name)] : []),
    ...(person.historyOwed ? [OWED_SAID(person.name)] : [])]);
}
/* Trakt refusing a person's account itself, by the status its look at their account (worker/sync.ts, match) answered with, as Trakt's
   API names them: 420 over the account's limits, 423 locked, 426 for VIP accounts only. Anything else that fails (no answer, a fault on
   Trakt's side, being asked to wait, a 403, which Trakt's API gives for the hub's own app, not one account: learned:D-ST-2) is Trakt
   not answering, which goes by itself. `why`: kept as their sync's reason and said on their page as it is, so it reads for them
   and their manager alike. */
export const TRAKT_REFUSED: Record<number, {why: string}> = {
  420: {why: 'Trakt says this account is over its limits.'},
  423: {why: 'Trakt has locked this account. Trakt’s support can unlock it.'},
  426: {why: 'Trakt says this needs a VIP account.'},
};
export const refusedOf = (why?: string | null) => Object.values(TRAKT_REFUSED).find(one => one.why === why) ?? null;
/* MDBList refusing a person's key (401 or 403: worker/carry.ts, mdblistFailed), kept as their sync's `why` as it is. Any other answer
   but a good one (none, a fault on its side, too many calls) is MDBList not answering, which goes by itself (NO_ANSWER there). */
export const MDBLIST_REFUSED = 'MDBList refused this key. A new key from MDBList puts it right.';
/* Whether a sync's `why` is one someone has to act on (a refusal, not a wait): said over any other reason, however long that one has
   lasted (worker/api.ts, syncsOf). */
export const actsOn = (why?: string | null) => why === MDBLIST_REFUSED || !!refusedOf(why);
/* Needs a look's line, and its notification, for someone who left the hub; what their own page says then (worker/api.ts, leftState);
   what the manager is told on bringing them back, whose app password was replaced as they left (worker/api.ts, back). */
export const leftSaid = (name: string) => `${name} left the hub.`, LEFT_SAID = 'You left this hub. The manager can bring you back.';
export const backSaid = (name: string) => `${name} is back. Their apps need to sign in again with the new app password, under Connect.`;
/* `silent`: an app of theirs that stopped reporting plays (worker/api.ts, silentQuery): by device ("Strand · Mac"), when it last reported
   one (unix seconds; null for never); `partway`, one that reports a play and then goes on playing without sending its progress. `signin`: their apps failing to sign in (worker/front.ts, signInFailed): the first failure since
   the last good sign-in, and the latest (unix seconds). */
export const SIGNIN_FOR = 1800, SIGNIN_LAST = 86400, SIGNIN_SAID = 'Their apps can’t sign in. Check their debrid account and their setup.';
export interface NeedPerson {id: string; name: string; groupId?: string; left?: number; paused?: boolean; over?: boolean; added?: boolean; made?: number; ready?: boolean; historyOwed?: number; silent?: {device: string; since: number | null; partway?: boolean}[]; signin?: {since: number; at: number};
  history?: {again: boolean} | null; matching?: {on?: boolean; failing?: number | null; why?: string | null; until?: number} | null; level?: {failing?: number | null; why?: string | null} | null}
/* A paused player still using up requests (worker/api.ts, `used`), by device; never what was playing. */
export interface Left {person: string; device: string; since: number; used: number; now: number}
/* `left`: the line of someone who left the hub, with Bring back and Remove beside it; its words name them, so a notification sends them
   as they are (worker/needs.ts). */
export interface Need<P extends NeedPerson = NeedPerson> {person: P; key: string; text: string; to: string; extra?: boolean; left?: true}
/* Whether someone plays nothing now: Pause playing, theirs (`paused`) or their group's (`g`; none, not paused), or they left the hub
   (`left`, when). The rule their apps go by (worker/util.ts, pausedSql), as the Worker has it for what is read already (worker/util.ts,
   pausedOf); copied here, as this file is loaded on its own, and a test reads all three for every case (tests/api.test.mjs). */
export const pausedOf = (p: {paused?: number | boolean | null; left?: number | null}, g?: {paused?: unknown} | null) => !!(p.paused || (p.left ?? 0) > 0 || g?.paused);
/* `groups`: the hub's groups, for whether each person's is paused (pausedOf). */
export function needsOf<P extends NeedPerson>(people: P[], left: Left[], now: number, groups: readonly {id: string; paused?: boolean}[]): Need<P>[] {
  const time = now / 1000, groupOf = new Map((groups ?? []).map(group => [group.id, group]));
  return people.flatMap(person => {
    const out: Need<P>[] = [], matching = person.matching, on = !!matching?.on, failing = on && matching?.failing ? matching.failing : 0;
    const add = (key: string, tab: string, text: string, extra = false) => out.push({person, key, text, to: `#/person/${person.id}/${tab}`, ...(extra ? {extra} : {})});
    // Someone who left the hub (worker/api.ts, leave): that alone, until they are brought back or removed. Nothing else of theirs runs.
    if (person.left) {out.push({person, key: 'left', text: leftSaid(person.name), to: `#/person/${person.id}/settings`, left: true}); return out;}
    // Their sync only for what someone has to do. Trakt not answering, or asking the hub to wait, is no line however long it lasts.
    // (Trakt refusing their account, TRAKT_REFUSED, is kept and said on their own page; whether it is a line here, and for whom, is the
    // owner's to decide: learned:D-ST-2.)
    if (person.history?.again) add('trakt-again', 'accounts', 'Trakt needs them to sign in again.');
    else if (failing && matching!.why === MDBLIST_REFUSED) add('mdblist-key', 'accounts', 'MDBList isn’t accepting their key.');
    // (Their history being copied and stopped for now, or not yet back in their apps after their setup was made again: both put themselves
    // right, so neither is a line here nor told; Background work says each, as it says Trakt not answering: backgroundNotes, below.
    // Owner, 11 Dec: learned:D-ST-2.)
    if (person.ready === false && person.made && time - person.made > LOOK_AFTER) add('profile', 'connect', 'Their apps can’t sign in yet.');
    // Past today's limit (worker/requests.ts): the manager can give them a little more for today. Not while they play nothing anyway:
    // paused, or their group paused (pausedOf). Past it with something added today (`added`, as the notification reads it: worker/api.ts,
    // needsNow), it says so, as it is told again for each new whole (learned:D-NT-9).
    if (person.over && !pausedOf(person, groupOf.get(person.groupId ?? ''))) add('limit', 'settings', person.added ? 'Reached today’s limit, with what was added today.' : 'Reached today’s limit.', true);
    for (const item of left) if (item.person === person.id) add(`paused ${item.device}`, 'connect', `${item.device ? item.device.replace(' · ', ' on ') : 'An app'} has been paused for ${span(item.now - item.since)} and has used about ${roughly(item.used)} requests.`);
    // An app that plays without reporting (learned:L-DL-05): until it reports again. The date in UTC, as a notification says it too.
    // One that reports a play and then plays on without sending progress (`partway`): said so, as its own case.
    for (const item of person.silent ?? []) add(`silent ${item.device}`, 'connect', item.partway ? `Looks like they’re watching on ${item.device.replace(' · ', ' on ')}, but it stops sending their progress partway through. Ask them to check it’s up to date.`
      : `Looks like they’re watching on ${item.device.replace(' · ', ' on ')}, but it isn’t sending their progress${item.since ? ` (none since ${new Date(item.since * 1000).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'})})` : ''}. Ask them to check it’s up to date.`);
    // Their apps failing to sign in (worker/front.ts, signInFailed: refused by the server, or its brake), only once it keeps failing:
    // failures over SIGNIN_FOR with none good since, the last within SIGNIN_LAST. A good sign-in ends it.
    if (person.signin && person.signin.at - person.signin.since >= SIGNIN_FOR && time - person.signin.at < SIGNIN_LAST) add('signin', 'connect', SIGNIN_SAID);
    return out;
  });
}
/* The hub's own lines, nobody's (Needs a look on top, told as the rest: worker/needs.ts, under the hub): old setups on a server still
   there after 30 days (`late`, by host with the server's name: worker/native.ts, leaving), and no backup downloaded in BACKUP_EVERY (7 days, the
   database's own restore window, owner 11 Dec; the
   last begun, else when the hub was made: a new hub is not asked at once). And Trakt refusing the hub's own app (`traktApp`: worker/trakt.ts, APP_REFUSED, its first and last 403 since the last
   good answer, unix seconds): only once every call has been refused for APP_FOR, the last within APP_LAST, so a refusal here and there
   (one address turned away for a while) is never said (owner, 11 Dec: learned:D-ST-2). */
export const BACKUP_EVERY = 7 * 86400, APP_FOR = 1800, APP_LAST = 3600;
export const APP_SAID = 'Trakt is refusing the hub’s Trakt app. Check its keys on trakt.tv.';
export interface HubNeed {key: string; text: string; to: string}
/* A stream source added by link having trouble (worker/addons.ts; learned:D-AD-2): two checks in a row that found it not answering
   (`answer`: no answer, an error status, or an answer that isn't JSON) or answering with no streams for a film its last good answer had
   streams for (`streams`), since the first of them (unix seconds), with the source's own words for it when it gave any (`reason`, trimmed
   and cut short, links taken out). The manager's alone: on the source's row under Sources (its own line, no name) and under Status, Needs
   a look (with its name), and told once each time (addonToldSaid); it stands until two good checks in a row (owner, 29 Dec). Said in plain words that blame nobody: the words after "It says" are
   the source's, quoted. `when`: since when, as the page says a time (the device's own clock). */
export interface AddonTrouble {id: string; name: string; what: 'answer' | 'streams'; since: number; reason?: string}
export const addonTroubleSaid = (one: Pick<AddonTrouble, 'what' | 'reason'>, when: string) => `${one.what === 'answer' ? 'Not answering' : 'Not finding streams'} since ${when}${one.reason ? `. It says: “${one.reason}”` : ''}`;
// Since when, on the page: the time today, else the day and the time (this device's clock).
export const addonWhen = (ms: number, now = Date.now()) => {const at = new Date(ms), clock = at.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}); return at.toDateString() === new Date(now).toDateString() ? clock : `${at.toLocaleDateString(undefined, {day: 'numeric', month: 'short'})}, ${clock}`;};
export const addonToldSaid = (name: string, one: Pick<AddonTrouble, 'what' | 'reason'>) => one.what === 'streams' && one.reason ? `${name} isn’t finding streams. It says: “${one.reason}”`
  : `${name} ${one.what === 'answer' ? 'isn’t answering' : 'isn’t finding streams'}, so it adds nothing to anyone’s streams for now.`;
export const lateSaid = (name: string) => `Old setups on ${name} couldn’t be removed yet. The hub keeps trying weekly; your keys may still be there.`;
export function hubNeedsOf(hub: {late?: {host: string; name: string}[]; backupAt?: number | null; made?: number; reads?: {share: number; when: string} | null; traktApp?: {since: number; at: number} | null; plays?: boolean}, now: number): HubNeed[] {
  const time = now / 1000, out: HubNeed[] = [], last = hub.backupAt || hub.made || 0;
  // Nothing can play for anyone (playsAnywhere; learned:D-AD-6): first, as nobody can watch anything until it is put right.
  if (hub.plays === false) out.push({key: 'plays', text: NOTHING_PLAYS, to: '#/hub/sources'});
  // The hub's database past 70% of the reads it may make today (worker/reads.ts): first, as it stops everything when it runs out.
  if (hub.reads) out.push({key: 'reads', text: readsSaid(hub.reads.share, hub.reads.when), to: '#/hub/status'});
  if (hub.traktApp && time - hub.traktApp.at < APP_LAST && hub.traktApp.at - hub.traktApp.since >= APP_FOR) out.push({key: 'trakt-app', text: APP_SAID, to: '#/hub/status'});
  for (const one of hub.late ?? []) out.push({key: `late ${one.host}`, text: lateSaid(one.name), to: '#/hub/status'});
  if (last && time - last > BACKUP_EVERY) out.push({key: 'backup', text: 'No backup downloaded in 7 days.', to: '#/hub/general'});
  return out;
}
/* When every daily count starts again (00:00 UTC: the allowance, the hub's budget, each daily limit), said as a length of time, never a
   clock time, wherever it is said: the site, the apps and notifications (learned:D-CO-2). `untilReset`: the seconds left from `time` (unix
   seconds); `inAbout`: those seconds in words, "in under an hour", "in about an hour", "in about 6 hours" (to the nearest hour). */
export const untilReset = (time: number) => 86400 - (((time % 86400) + 86400) % 86400);
/* A wait on a profile PIN after wrong ones (worker/front.ts, pinOpens; learned:D-PE-9), as the TV and the site say it: whole minutes,
   rounded up, or an hour. And the line their own Needs a look gives it (worker/api.ts, state; learned:D-NT-8), on the TV the last wrong one
   was typed on (`tv`; the circle's name when that is not known). */
export const waitSaid = (seconds: number) => {const minutes = Math.max(1, Math.ceil(seconds / 60)); return minutes >= 60 ? 'an hour' : minutes === 1 ? 'a minute' : `${minutes} minutes`;};
export const pinWaitSaid = (seconds: number, tv: string, wrong: number) => `Your PIN is waiting ${waitSaid(seconds)} on ${tv}, after ${wrong} wrong tries.`;
/* A member's own Needs a look (worker/api.ts, state; learned:D-NT-8): their PIN waiting in a circle, with Clear it; and the lines their
   notifications say (worker/members.ts, linesOf) that are theirs to put right: Trakt to sign in to again or refusing their account, an
   app not sending their progress, a player left on one spot. */
export type OwnNeed = {kind: 'pin'; key: string; circle: string; until: number; wrong: number; tv: string} | {kind: 'trakt' | 'refused' | 'silent' | 'paused'; key: string; text: string; open: string};
export const inAbout = (seconds: number) => seconds < 3600 ? 'in under an hour' : (hours => hours === 1 ? 'in about an hour' : `in about ${hours} hours`)(Math.round(seconds / 3600));
/* Today's pace past the day's limit (worker/requests.ts, paceOf; learned:D-CO-4): when the hub's count would reach it, `out` (unix seconds),
   from `time`, said as a length of time as the reset is. */
export const paceSaid = (out: number, time: number) => `At today’s pace, it runs out ${inAbout(out - time)}.`;
/* ---------- A person's lead (owner, 30 Dec: learned:D-CO-7) ---------- */
/* Where a person's count will be once what they are doing now runs its course, and, when that passes their daily limit (with what was
   added for today) before the count starts again, the moment it would: the faint stretch on their bar and the one line under it (the
   manager's Today, By person: src/pages.tsx; their own bar under You), and the rule a member's notification for an app busy while
   nothing plays goes by (worker/members.ts). Worked out from what is read anyway: their count and its last three UTC hours
   (worker/requests.ts, hoursAsked), and their sittings as Activity has them. Three cases, in this order:
   - playing: a sitting of theirs still on (heardNow), playing, or paused under LEAD_HELD (a short break is still watching). The stretch
     goes to where they will be when it ends: its own rate (leadRate) times what is left of the title, the position moved on by the time
     since it was last heard playing. Several at once add, to the latest end; anything of theirs left (below) adds its own rate for the
     same minutes. A title of no known length says nothing.
   - left: a sitting of theirs still on, paused LEAD_HELD or more, or saying it plays from one spot that long (`still`). To the reset, at
     its own rate.
   - busy: nothing of theirs on, and their apps have asked at BUSY_PACE a minute or more for the last BUSY_FOR with no report of a play of
     theirs in that time (busyOf). To the reset, at that pace.
   Capped at the reset (00:00 UTC), when the count starts again. None with no limit, or once they are past it (the gate says so then).
   `end`: the count at the stretch's end; `until`: when that is (unix seconds); `out`: when the count reaches the limit, 0 if it does not
   before `until`. `devices`: the app or apps it is about (as sittings name them, "Strand · Mac"), for left and busy. */
export const LEAD_RATE = 6, LEAD_KNOWN = 300, LEAD_HELD = 600, BUSY_PACE = 10, BUSY_FOR = 1800, BUSY_LONG = 7200, BUSY_SEEN = 900;
export interface LeadPlay extends Heard {title?: string; position: number; duration: number; over?: number | null; since?: number | null; sent?: number; still?: number}
/* A person's counts in this UTC hour (`now`), the one before (`last`) and the one before that (`before`), as of `at` (unix seconds). */
export interface LeadHours {now: number; last: number; before: number; at: number}
export interface Lead {kind: 'playing' | 'paused' | 'stuck' | 'busy'; end: number; until: number; out: number; title?: string; devices: string[]}
/* A play's own rate, in reports a minute: every report its app sent in it (`sent`: worker/front.ts, note) over its time, once it has
   LEAD_KNOWN of it; until then LEAD_RATE, about what Strand, Nuvio and the AIOStreams apps send (Odin about twice that). Its own, so an app
   that changes how often it reports, or one never measured, is read as it is. */
export const leadRate = (play: {started: number; updated: number; sent?: number}) => play.sent && play.updated - play.started >= LEAD_KNOWN ? play.sent / ((play.updated - play.started) / 60) : LEAD_RATE;
/* Whether a person's apps are busy while nothing of theirs plays, and at what pace (requests a minute; 0 for no): over the last `span`
   seconds to `hours.at`, they asked at BUSY_PACE a minute or more by their hour counts (each hour taken as even within itself), with no
   report of a play of theirs in that time (any sitting heard from: `updated`), and steadily: this hour at that pace once it is ten
   minutes in (before then the whole last hour), and each whole hour the span covers too. Nothing before the day is `span` old: the
   hours before 00:00 UTC are another day's. Strict on purpose (Fable, 30 Dec): the hour after an Odin play holds a play's worth, and a
   few minutes of browsing in the day's first hour would read as a day's runaway. */
export function busyOf(hours: LeadHours | undefined, plays: {updated: number; undone?: number | boolean | null}[], span = BUSY_FOR): number {
  if (!hours) return 0;
  const into = ((hours.at % 3600) + 3600) % 3600, sinceDay = ((hours.at % 86400) + 86400) % 86400;
  if (sinceDay < span || span > into + 7200) return 0;
  if (plays.some(play => !play.undone && play.updated > hours.at - span)) return 0;
  let got = 0, rest = span;
  for (const [count, length] of [[hours.now, into], [hours.last, 3600], [hours.before, 3600]]) {const take = Math.min(rest, length); if (length > 0) got += count * take / length; rest -= take;}
  const steady = (into >= 600 ? hours.now >= BUSY_PACE * into / 60 : hours.last >= BUSY_PACE * 60) && (span <= into + 3600 || hours.last >= BUSY_PACE * 60);
  const pace = got / (span / 60);
  return steady && pace >= BUSY_PACE ? pace : 0;
}
/* Their lead now (`time`: when their count was read, unix seconds); `seen`: their apps seen in the last BUSY_SEEN, for naming a busy one. */
export function leadOf(person: {count: number; limit: number; hours?: LeadHours; plays: LeadPlay[]; seen?: string[]}, time: number): Lead | null {
  if (!(person.limit > 0) || person.count >= person.limit) return null;
  const reset = time + untilReset(time), on = person.plays.filter(play => heardNow(play, time));
  const rests = (play: LeadPlay) => play.paused ? time - (play.since ?? time) >= LEAD_HELD : !!play.still && time - play.still >= LEAD_HELD;
  const left = on.filter(rests), playing = on.filter(play => !rests(play)).map(play => {
    const whole = play.over || play.duration, at = play.position + (play.paused ? 0 : Math.max(0, time - play.updated));
    return {play, to: whole > 0 ? Math.min(reset, time + Math.max(0, whole - at)) : 0};
  }).filter(one => one.to > time);
  const devicesOf = (plays: LeadPlay[]) => [...new Set(plays.map(play => play.device))];
  let flows: {rate: number; to: number}[], lead: Pick<Lead, 'kind' | 'title' | 'devices'>, until = reset;
  if (playing.length) {
    const last = playing.reduce((a, b) => b.to > a.to ? b : a); until = last.to;
    flows = [...playing.map(one => ({rate: leadRate(one.play), to: one.to})), ...left.map(play => ({rate: leadRate(play), to: until}))];
    lead = {kind: 'playing', title: last.play.title ?? '', devices: devicesOf(playing.map(one => one.play))};
  } else if (left.length) {
    flows = left.map(play => ({rate: leadRate(play), to: reset}));
    lead = {kind: left.some(play => play.paused) ? 'paused' : 'stuck', devices: devicesOf(left)};
  } else {
    const pace = busyOf(person.hours, person.plays);
    if (!pace) return null;
    flows = [{rate: pace, to: reset}]; lead = {kind: 'busy', devices: [...new Set(person.seen ?? [])]};
  }
  const end = person.count + flows.reduce((sum, flow) => sum + flow.rate * (flow.to - time) / 60, 0);
  // When it reaches the limit: through each stretch of time in which the same flows run, in order.
  let out = 0;
  if (end >= person.limit) {
    let count = person.count, from = time;
    for (const to of [...new Set(flows.map(flow => flow.to))].sort((a, b) => a - b)) {
      const rate = flows.filter(flow => flow.to >= to).reduce((sum, flow) => sum + flow.rate, 0) / 60;
      if (rate > 0 && count + rate * (to - from) >= person.limit) {out = Math.round(from + (person.limit - count) / rate); break;}
      count += rate * (to - from); from = to;
    }
  }
  return {...lead, end: Math.round(end), until, out};
}
/* An app as a person's line names it: "Strand on their Mac" ("on your Mac" on their own page and in their notifications); with no
   device known, "One of their apps". */
export const appOn = (device: string, whose: 'their' | 'your') => {const [app, on] = device.split(' · '); return !device ? `One of ${whose} apps` : on ? `${app || 'An app'} on ${whose} ${on}` : app;};
/* The one line under a person's bar when their lead runs out their limit (`lead.out`), said as a length of time as the reset is
   (learned:D-CO-2): to whoever runs the hub ('their'), or to them on their own page ('your'). Playing: before what they watch ends (Add 10%
   today beside it, on the manager's page). An app left or busy: the app first and what stops it (Fable, 30 Dec), the player for one left in
   it (only the player screen reports: owner, 12 Dec), that screen or the app for one busy with nothing playing. */
export function leadSaid(lead: Lead, time: number, whose: 'their' | 'your') {
  if (lead.kind === 'playing') return `At this pace, ${whose} limit runs out before ${lead.title || 'this play'} ends.`;
  const one = lead.devices.length === 1, app = one ? appOn(lead.devices[0], whose) : `${whose === 'your' ? 'Your' : 'Their'} apps`;
  const state = `${one ? 'is' : 'are'} ${lead.kind === 'busy' ? 'busy while nothing plays' : lead.kind === 'stuck' ? 'stopped at the same spot' : 'left paused'}`;
  const busy = lead.kind === 'busy', when = `runs out ${inAbout(lead.out - time)} at this pace`;
  return whose === 'your' ? `${app} ${state}. ${busy ? 'Leave that screen or close the app' : 'Leave the player'} to save your limit, which ${when}.`
    : `${app} ${state}. ${busy ? 'Leaving that screen or closing the app' : 'Leaving the player'} saves their limit, which ${when}.`;
}
/* Where the stretch goes, for a screen reader beside the share used: "about 100% by the end of The Long Night", or by the reset. */
export const leadTo = (lead: Lead) => lead.kind === 'playing' && lead.title ? `by the end of ${lead.title}` : lead.kind === 'playing' ? 'by the end of this play' : 'by the time it starts again';

/* The hub's database past 70% of today's reads (worker/reads.ts): on Needs a look and told once a day, `when` the day starts again
   (inAbout). Every hub on this copy shares the database, so it is the copy's day, whichever hub reads most. */
// The Today card's line, on the Free plan, whatever the share: so the manager can see the day coming before it is a Needs a look line.
export const readsToday = (reads: {read: number; share: number}) => `AIOHub has used ${reads.share}% of today’s database allowance (about ${roughly(reads.read)} of 5,000,000 reads).`;
export const readsSaid = (share: number, when: string) => `AIOHub has used ${share}% of today’s database allowance. If it runs out, apps and this site stop until the day starts again, ${when}.`;
/* The hub at its daily budget (worker/requests.ts, the cap): one line of its own on top of Needs a look, with Add 10% today for the hub
   (src/pages.tsx, NeedsLook), told once for each day and whole as the near line is (worker/needs.ts, `budget <day> <whole>`: HUB_NEED, the
   day, the budget with what was added today; learned:D-NT-9), so reached again after Add 10% today, it is told again. `when`: when plays
   come back (inAbout), on the page and in a notification alike; `added`: something was added for today, said so. */
export const HUB_NEED = 'budget';
export const hubReached = (when: string, added = false) => `The hub reached today’s budget${added ? ', with what was added today' : ''}. Plays start again ${when}.`;
/* The hub near its daily budget (owner, 29 Dec: learned:D-NT-6): past HUB_NEAR of it as the manager sees it (`whole`: budgetOf, with what was
   added for today) and not at it, so they hear before plays stop. A line of its own in the reached line's place, with Add 10% today
   beside it (src/pages.tsx, NeedsLook), told once for each day and whole (`near <day> <whole>`: worker/api.ts, needsNow; learned:D-NT-9),
   to the devices with the budget's switch on (hubKindOf): Add 10% today that leaves the hub past 80% of its new whole tells it at once,
   with what is left. It goes once the reached line takes over, or the day starts again. The count is every request, so it and what is
   left are said as they are, as Today says them; `when`: when the count starts again (inAbout). */
export const HUB_NEAR = 0.8;
export const hubNear = (count: number, whole: number) => whole > 0 && count >= whole * HUB_NEAR && count < whole;
export const hubNearSaid = (count: number, whole: number, when: string) => `The hub has used ${count.toLocaleString('en-US')} of today’s ${whole.toLocaleString('en-US')}, with ${(whole - count).toLocaleString('en-US')} left. It resets ${when}.`;
/* The paused players still using up requests, from Activity's sittings (worker/api.ts, sittingsOf: `used` on those): only those still on. */
export const leftOf = <T extends Heard & {used?: number; since?: number | null}>(sittings: T[], now: number): Left[] =>
  sittings.filter(play => heardNow(play, now)).flatMap(play => play.used && play.since ? [{person: play.person, device: play.device, since: play.since, used: play.used, now}] : []);
/* The furthest a paused spot is sent as: Trakt and MDBList both take FINISHED_PCT (80%) for a watch. `spotAt`: how far in, as a spot to send. */
export const PAUSED_MOST = FINISHED_PCT - 0.01;
export const spotAt = (pct: number) => Math.min(PAUSED_MOST, Math.max(1, pct));
// Where to get an account. The first two are the site owner's referral links.
export const signUp: Record<string, string> = {'TorBox': 'https://torbox.app/subscription?referral=79f669d0-a38c-4d10-96d7-52864fea5f1e', 'Real-Debrid': 'http://real-debrid.com/?id=14676327', 'AllDebrid': 'https://alldebrid.com/', 'Premiumize': 'https://www.premiumize.me/', 'Debrid-Link': 'https://debrid-link.com/', 'EasyDebrid': 'https://easydebrid.com/'};
export const allServices = ['TorBox', 'Real-Debrid', 'AllDebrid', 'Premiumize', 'Debrid-Link', 'EasyDebrid'];
// Which sources ship, and in what order, comes from a measurement on staging (40 titles, one host,
// one debrid service). Only sources that work with no setup of their own are listed; anything else is added by its link.
// Each says what it is in a plain line (shippedNote, below); what it does for this hub is the sentence under it on Hub, Sources
// (worker/found.ts; learned:D-AD-4).
export const defaultAddons = (): Addon[] => [
  {id: 'library', name: 'Your library', note: 'What is already saved in the debrid account.', locked: true},
  {id: 'torrentio', name: 'Torrentio', note: 'Torrent sources, played through your debrid account.'},
  {id: 'comet', name: 'Comet', note: 'Torrent sources, played through your debrid account.'},
  {id: 'meteor', name: 'Meteor', note: 'Torrent sources, played through your debrid account.'},
  {id: 'torz', name: 'StremThru Torz', note: 'Torrent sources, played through your debrid account.'},
];
/* A built-in source's line on Sources, with the debrid account it plays through there by its service's name (`debrid`: the hub's, a
   group's or a person's, as that page has it): "Torrent sources, played through TorBox." With no debrid account connected for that page
   (`keyed` false: keyedFor, below), it says it plays once one is (learned:D-AD-6). */
export const shippedNote = (id: string, debrid: string, keyed = true) => !keyed
  ? id === 'library' ? 'What is already saved in a debrid account. It plays once one is connected.' : 'Torrent sources, played through a debrid account. They play once one is connected.'
  : id === 'library' ? 'What is already saved in the debrid account.' : `Torrent sources, played through ${debrid || 'your debrid account'}.`;
/* What can play (owner, 31 Dec: learned:D-AD-6). The built-in sources (Your library and the torrent sources) play through a debrid
   account, so they count only where one with its key is connected; a source added by its link that is on counts always, with no
   guess at what it needs (owner, the same day: "abs not. just KISS man"). A hub needs at least one source that can play, and builds
   everyone's setups once it has one, debrid key or not.
   `keyedFor`: a level plays through its own account when that is connected, else through the hub's default when that is (as
   worker/native.ts, patch and differences, send it). `services`: the accounts connected (Hub.services, the vault's keys on the Worker). */
export const viaDebrid = (addon: Pick<Addon, 'custom'>) => !addon.custom;
export const keyedFor = (services: readonly string[], debrid: string | undefined, hubDebrid: string) => (!!debrid && services.includes(debrid)) || services.includes(hubDebrid);
type Playing = {services: readonly string[]; addons: readonly Addon[]; missing?: readonly string[]; defaults: Pick<Settings, 'sources' | 'debrid'>};
/* The sources on for one level (its resolved sources and debrid account) that can play there: on, offered by the server, and a source
   added by link, or a built-in with a debrid key. Your library is always on (locked), so it counts wherever there is a key. */
export const playingOf = (hub: Playing, settings: Pick<Settings, 'sources' | 'debrid'>): Addon[] => {
  const keyed = keyedFor(hub.services, settings.debrid, hub.defaults.debrid);
  return hub.addons.filter(addon => !hub.missing?.includes(addon.id) && (!!addon.locked || settings.sources.includes(addon.id)) && (viaDebrid(addon) ? keyed : true));
};
/* Whether anything can play for anyone: the hub's own sources, or any group's or person's (their own over their group's over the hub's). */
export const playsAnywhere = (hub: Playing, groups: readonly {id: string; settings?: Overrides}[], people: readonly {groupId: string; settings?: Overrides}[]): boolean => {
  const at = (...levels: (Overrides | undefined)[]) => playingOf(hub, {sources: levels.reduce<string[]>((was, level) => level?.sources ?? was, hub.defaults.sources), debrid: levels.reduce<string>((was, level) => level?.debrid ?? was, hub.defaults.debrid)}).length > 0;
  return at() || groups.some(group => at(group.settings)) || people.some(person => at(groups.find(group => group.id === person.groupId)?.settings, person.settings));
};
/* Said when nothing can play: to whoever runs the hub, where they put it right; to anyone else only that the hub isn't ready, with no
   word of debrid or sources, which are the manager's alone (owner, 31 Dec: "why tell members about debrid? tmi"; worker/api.ts, sync).
   The hub's own line on Needs a look says the first (hubNeedsOf). */
export const NOTHING_PLAYS = 'Nothing can play yet. Connect a debrid account under Hub, Sources, or add a source there by its link.';
export const NOTHING_PLAYS_OTHERS = 'Nothing can play yet. Your hub is still being set up.';
/* What each source did for the hub, as Hub, Sources shows it on each one that is on (worker/found.ts, sourcesFound; learned:D-AD-4,
   D-AD-5): per source id, the plays and downloads it found (`found`), of those the ones no other source had (`only`), and on the
   lookups of a title's versions, how many it was asked on, had streams on, failed on, and was said to have timed out on (`late`);
   `plays`, every play found, whichever source; `since`, while plays have been counted less than 30 days, when that began; `looked`,
   the same for lookups. Shown as one bar of the hub's plays over the sources (playsBar) and a sentence on each (sourceSaid). */
// `retried`: of `had`, the lookups where it had streams only on another try within 10 minutes (learned:D-AD-5, amended 29 Dec).
// `switched`: its versions a play started and left for another in the same sitting; `early`, of those, the ones left before the app said
// they played on from where they began (learned:D-VR-3).
export interface SourceCount {found: number; only: number; asked: number; had: number; failed: number; late: number; retried: number; switched: number; early: number}
// `subtitlesFailed`: the subtitles OpenSubtitles couldn't give that someone picked in the last 7 days, when any (learned:D-SS-2).
export interface SourcesFound {counts: Record<string, SourceCount>; plays: number; since?: number; looked?: number; subtitlesFailed?: number}
/* Said under Subtitles on Hub, Sources when there were any (learned:D-SS-2): "OpenSubtitles couldn’t give 3 subtitles people picked in
   the last 7 days. Their apps showed none, and they could pick another." */
export function subtitlesFailedSaid(n: number) {
  return n === 1 ? 'OpenSubtitles couldn’t give 1 subtitle someone picked in the last 7 days. Their app showed none, and they could pick another.'
    : `OpenSubtitles couldn’t give ${n.toLocaleString('en-US')} subtitles people picked in the last 7 days. Their apps showed none, and they could pick another.`;
}
const dayWord = (at: number) => new Date(at * 1000).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
/* The window the counts are of, said once under the sources: "Counted for everyone in the hub since 25 Dec.", "… in the last 30
   days.", or each its own while they differ, "Counted for everyone in the hub: plays since 25 Dec, lookups since 28 Dec." */
export function foundWhen(found: Pick<SourcesFound, 'since' | 'looked'>) {
  const plays = found.since ? `since ${dayWord(found.since)}` : 'in the last 30 days', lookups = found.looked ? `since ${dayWord(found.looked)}` : 'in the last 30 days';
  return plays === lookups ? `Counted for everyone in the hub ${plays}.` : `Counted for everyone in the hub: plays ${plays}, lookups ${lookups}.`;
}
/* A source's share of the hub's plays, as a percentage (unrounded) and as said ("38%", "<1%" for some but under a half). */
export function shareOf(found: number, plays: number) {
  const share = plays ? Math.min(100, found / plays * 100) : 0;
  return {share, said: found && share < 0.5 ? '<1%' : `${Math.round(share)}%`};
}
/* The colours the hub's plays bar gives its sources (learned:D-AD-5, amended 28 Dec), by each source's place in the hub's list, so a
   source keeps its colour whatever its share: eight hues, a step for each theme (styles.css, --source-1 to 8), told apart by most colour
   vision (checked with the dataviz palette check: every adjacent pair ΔE 10 or more; four of the light steps are under 3:1 on white, so
   the legend always names each part beside its colour). A ninth source and on, and plays from a source no longer listed, are one grey
   part, "Other". */
export const SOURCE_HUES = Array.from({length: 8}, (_, n) => `var(--source-${n + 1})`), OTHER_HUE = 'var(--track)';
/* The hub's plays split by source, for the one bar over the sources: each listed source with any plays (on or off: the plays were
   the hub's), the most first, and what is left, plays from a source no longer listed or past the eighth hue, as "Other". */
export function playsBar(found: SourcesFound, addons: {id: string; name: string}[]) {
  const parts: {id: string; name: string; found: number; hue: string}[] = [];
  let other = found.plays;
  addons.forEach((addon, at) => {
    const n = found.counts[addon.id]?.found ?? 0; if (!n || at >= SOURCE_HUES.length) return;
    parts.push({id: addon.id, name: addon.name, found: n, hue: SOURCE_HUES[at]}); other -= n;
  });
  parts.sort((a, b) => b.found - a.found);
  if (other > 0) parts.push({id: '', name: 'Other', found: other, hue: OTHER_HUE});
  return parts.map(part => ({...part, ...shareOf(part.found, found.plays)}));
}
/* A source's sentence on its card, what it did for the hub in words that say what to do about it (learned:D-AD-5, amended 28 Dec):
   "Played 49 times, 75% of plays. 2 of them nothing else had." (the second only when some), "Never played. It had streams on 27 of
   42 lookups, but every play came from another source.", "No streams on any of 42 lookups.", "No lookups counted yet.", and off,
   "Off, so nothing is counted for it." (with what it played while on, when it did). Lookups are counted only while it is on. */
export function sourceSaid(count: SourceCount, plays: number, on: boolean) {
  const n = count.found, times = n === 1 ? 'once' : `${n.toLocaleString('en-US')} times`, share = shareOf(n, plays).said;
  if (!on) return n ? `Off now. Played ${times} while it was on, ${share} of plays.` : 'Off, so nothing is counted for it.';
  if (n) return `Played ${times}, ${share} of plays.${!count.only ? '' : count.only >= n ? n === 1 ? ' Nothing else had it.' : ' Nothing else had any of them.' : ` ${count.only.toLocaleString('en-US')} of them nothing else had.`}`;
  if (!count.asked) return 'No lookups counted yet.';
  if (!count.had) return `No streams on any of ${counted(count.asked, 'lookup', 'lookups')}.`;
  return `Never played. It had streams on ${count.had.toLocaleString('en-US')} of ${counted(count.asked, 'lookup', 'lookups')}${plays ? ', but every play came from another source' : ''}.`;
}
/* What went wrong on its lookups and in its plays, or '' when nothing did: "Failed on 12 of 42 lookups · no answer in time on at least
   2", "No answer in time on at least 2 of 42 lookups", then, when a play left one of its versions for another (learned:D-VR-3),
   "switched away from 3 times, 2 before it played" ("Switched away from once" alone). "At least": only an answer that says a source timed
   out counts (worker/streams.ts). */
export function failedSaid(count: Pick<SourceCount, 'failed' | 'late' | 'asked'> & Partial<Pick<SourceCount, 'switched' | 'early'>>) {
  const of = counted(count.asked, 'lookup', 'lookups'), n = count.switched ?? 0, early = Math.min(n, count.early ?? 0);
  const lookups = !count.failed ? count.late ? `No answer in time on at least ${count.late.toLocaleString('en-US')} of ${of}` : ''
    : `Failed on ${count.failed.toLocaleString('en-US')} of ${of}${count.late ? ` · no answer in time on at least ${count.late.toLocaleString('en-US')}` : ''}`;
  if (!n) return lookups;
  const switched = `${lookups ? 'switched' : 'Switched'} away from ${n === 1 ? 'once' : `${n.toLocaleString('en-US')} times`}${!early ? '' : n === 1 ? ', before it played' : early === n ? ', each before it played' : `, ${early.toLocaleString('en-US')} before it played`}`;
  return lookups ? `${lookups} · ${switched}` : switched;
}
export const defaultSettings = (): Settings => ({
  quality: 'balanced', maxSizeGb: 25, languages: ['English'], cachedFirst: true, search: 'balanced',
  subtitles: ['English'], subtitleMode: 'smart', audioMode: 'original', skip: true,
  limit: 'all', hideWatched: false, spoilers: false, unreleased: true, posters: 'better', ageBadge: false, dailyShare: 40,
  debrid: 'TorBox', sources: ['library', 'torrentio', 'comet', 'meteor'], formatter: 'standard', forYouOff: [], forYouOrder: [],
});
/* The hub's daily budget as it stands on this page (worker/requests.ts, budgetOf): for the manager, from the budget they set and
   the site's allowance, so a change shows at once; for a person, as the hub sent it. 0 for none. */
export function budgetOf(hub: Hub) {
  if (hub.allowance === undefined) return hub.dailyBudget ?? 0;
  const site = hub.allowance, own = hub.budget ?? 0;
  return site && own ? Math.min(site, own) : site || own;
}
/* What a new hub starts with (worker/api.ts): a daily budget of 20,000 requests, and 40% of it for each person (defaultSettings),
   8,000 a day: about 13 hours of the busiest app's playback reports, so real watching never meets it and a player left running
   all day is stopped by evening. The manager changes either; a hub made before keeps what it had. */
/* The languages a person can pick for audio and subtitles, in one place: the name the site shows and stores, the codes OpenSubtitles
   is asked in (worker/native.ts), the codes a subtitle track names its language by (ISO 639-2 and 639-1; worker/front.ts), and the
   names SubSource is asked in (AIOStreams' subsource preset lists them by name, v2.38.1: its spelling, "Brazillian" and all). */
export const LANGUAGES: {name: string; asked: string[]; tracks: string[]; subsource: string[]}[] = [
  {name: 'English', asked: ['en'], tracks: ['eng', 'en'], subsource: ['English']}, {name: 'French', asked: ['fr'], tracks: ['fre', 'fra', 'fr'], subsource: ['French']},
  {name: 'Spanish', asked: ['es'], tracks: ['spa', 'es'], subsource: ['Spanish']}, {name: 'German', asked: ['de'], tracks: ['ger', 'deu', 'de'], subsource: ['German']},
  {name: 'Portuguese', asked: ['pt-pt', 'pt-br'], tracks: ['por', 'pob', 'pt'], subsource: ['Portuguese', 'Brazillian Portuguese']}, {name: 'Arabic', asked: ['ar'], tracks: ['ara', 'ar'], subsource: ['Arabic']},
  {name: 'Hindi', asked: ['hi'], tracks: ['hin', 'hi'], subsource: ['Hindi']}, {name: 'Japanese', asked: ['ja'], tracks: ['jpn', 'ja'], subsource: ['Japanese']},
  {name: 'Korean', asked: ['ko'], tracks: ['kor', 'ko'], subsource: ['Korean']}, {name: 'Chinese', asked: ['zh-cn', 'zh-tw'], tracks: ['chi', 'zho', 'zh'], subsource: ['Chinese (Simplified)', 'Chinese (Traditional)']},
];
export const STARTING_BUDGET = 20000;
/* How long after its last bad minute a server's trouble counts as still going, in seconds (the same as worker/servers.ts, QUIET). */
export const TROUBLE_QUIET = 600;
/* The accent colours an account may pick (Account, Appearance; styles.css has each for dark and light). Violet is the default. */
export const ACCENTS = ['violet', 'amber', 'sky', 'teal', 'rose'] as const;
export type Accent = typeof ACCENTS[number];
/* A share of the budget as requests a day (worker/requests.ts, limitOf): at least one; 0 without a share or a budget. */
export const shareLimit = (share: number, budget: number) => share > 0 && budget > 0 ? Math.max(1, Math.round(share * budget / 100)) : 0;
/* `kinds`: where each kind of pick's switch is from, as `from` is for each setting (switchesOf): the nearest level that switched it. */
/* `kinds`: where each kind of pick is from, its switch or its place, whichever was set nearest; `places`, this level's places in their
   order (placesFrom), and `placedAt`, the level each kind's place was set at, where any was. */
export interface Resolved {values: Settings; from: Record<keyof Settings, Level>; kinds: Record<string, Level>; places: {id: string; after: string | null}[]; placedAt: Record<string, Level>}
export function resolve(hub: Hub, group?: Group, person?: Person): Resolved {
  const values = settingsOf(hub.defaults, group?.settings, person?.settings);
  const from = {} as Record<keyof Settings, Level>, mine = switchesOf(person?.settings), theirs = switchesOf(group?.settings);
  for (const key of Object.keys({...defaultSettings(), ...hub.defaults}) as (keyof Settings)[]) from[key] = person && key in person.settings ? 'own' : group && key in group.settings ? 'group' : 'hub';
  // Each level's places in the order of kinds (placesFrom); a kind is from the nearest level that switched it or placed it.
  const levels: [Level, Partial<Settings> | undefined][] = [['hub', hub.defaults], ...(group || person ? [['group', group?.settings] as [Level, Partial<Settings> | undefined]] : []), ...(person ? [['own', person.settings] as [Level, Partial<Settings> | undefined]] : [])];
  let order = [...PICK_ORDER], places: {id: string; after: string | null}[] = [];
  const placedAt: Record<string, Level> = {};
  for (const [level, settings] of levels) {places = placesFrom(settings, order); order = ordered(order, places); for (const place of places) placedAt[place.id] = level;}
  const rank = (level?: Level) => level ? ['hub', 'group', 'own'].indexOf(level) : -1, switched = (id: string): Level | undefined => person && id in mine ? 'own' : group && id in theirs ? 'group' : undefined;
  const kinds = Object.fromEntries(FOR_YOU_KINDS.map(kind => [kind.id, rank(placedAt[kind.id]) > rank(switched(kind.id)) ? placedAt[kind.id] : switched(kind.id) ?? 'hub'])) as Record<string, Level>;
  return {values, from, kinds, places, placedAt};
}
/* A group's Home put together (groupHome) on the hub's, as the site shows and edits it. */
export const groupRows = (hub: Hub, group: Group | undefined) => groupHome(group, hubHome(hub), settingsOf(hub.defaults, group?.settings).limit === 'kids');
/* Each level's changes as the site edits them (changesFrom): the hub's, a group's and a person's, the last on their group's Home as
   it reaches them (withKids). */
export const hubChanges = (hub: Hub) => changesFrom(hub, START());
export const groupChanges = (hub: Hub, group: Group | undefined) => {const kids = settingsOf(hub.defaults, group?.settings).limit === 'kids', base = withKids(hubHome(hub), kids); return changesFrom(group, base, {kids});};
export const ownChanges = (hub: Hub, person: Person) => {const has = linkedOf(hub, person); return changesFrom(person, personBase(groupRows(hub, hub.groups.find(item => item.id === person.groupId)), !!has.kids), {kids: !!has.kids, own: true, has, shares: sharesFor(hub.shared)});};
// Trakt rows come with either Trakt connection: the hub's own (history), or the older one made through AIOMetadata (trakt).
export const hasTrakt = (person: Person) => person.trakt || (!!person.history && !person.history.again);
// MDBList rows come with their own key saved, whether or not progress is kept there.
export const hasLists = (person: Person) => person.lists || !!person.listsKept;
/* What feeds the rows that follow a person's watching (Recently Watched, Up Next, New for you), as the Worker puts them
   together (rows.ts, watchedOf; ahead.ts): their Trakt when it is connected to the hub, their MDBList when they keep a key, and
   what they watched here. Their watching here is
   named where it adds to the row: always without Trakt, and with Trakt only while their Trakt sync is off (with it on, Trakt
   has what they watch here already). As a row's `source`: "Trakt", "MDBList", "Trakt and MDBList", each with "and your apps"
   where that holds, or "Your apps" alone (said so to everyone, the manager too: a row's source, as its pill says "Their Trakt and their
   apps"). Before 11 Dec "and played here" and "Played here", which a row saved then may still say (FEEDS, fedBy). */
export const TRAKT_AND_HERE = 'Trakt and your apps', HERE_AND_LISTS = 'MDBList and your apps', ALL_THREE = 'Trakt, MDBList and your apps';
/* Whether the hub itself reads their Trakt: connected to the hub, and not waiting for them to sign in again. */
const hubTrakt = (person: Person) => !!person.history && !person.history.again;
export const feedOf = (person: Person) => {
  const trakt = hubTrakt(person), lists = hasLists(person), here = trakt ? !!person.history && !person.matching?.on : !!person.played || !lists;
  return trakt ? (lists ? (here ? ALL_THREE : 'Trakt and MDBList') : here ? TRAKT_AND_HERE : 'Trakt') : lists ? (here ? HERE_AND_LISTS : 'MDBList') : 'Your apps';
};
export const fedBy = (source: string) => ({trakt: /^Trakt\b/.test(source), lists: /\bMDBList\b/.test(source), here: /(layed here|our apps)$/.test(source)});
/* How far Watched titles "Left out everywhere" reaches for someone (worker/native.ts, wantedOf). The rows the hub serves go by the
   hub's own seen; every other AIOMetadata leaves it out of by what it reads: their MDBList with MDBList sync on (what they play here
   goes there). It reads no Trakt: the hub's Trakt connection is never handed to it.
   'whole': MDBList sync on and Trakt not connected to the hub; 'mdblist': MDBList sync on and Trakt connected to the hub (a watch only
   Trakt has stays in those rows); 'none': neither, so only the rows that suggest leave it out. */
export type Reach = 'whole' | 'mdblist' | 'none';
export const watchedReach = (person: Person): Reach => person.lists ? (hubTrakt(person) ? 'mdblist' : 'whole') : 'none';
/* What can be filled for a person, from their accounts and their watching. */
export const linkedOf = (hub: Hub, person: Person): Linked => ({trakt: hasTrakt(person), lists: hasLists(person), watched: hasLists(person) || !!person.history && !person.history.again || !!person.played, interest: !!person.fetched, synced: !!person.matching?.on,
  kids: resolve(hub, hub.groups.find(item => item.id === person.groupId), person).values.limit === 'kids'});
/* Where each of a person's own rows comes from, as their Home says it: the one Watchlist from whichever of Trakt and MDBList they
   have, Recommended from Trakt or else from what they watched, Recently Watched, Up Next and New for you from what feeds them
   (feedOf), and the rows of their lists from
   whichever accounts the hub reads. With neither account, the Watchlist and their lists rows wait for one (waitingRows), and say
   "Trakt or MDBList" (aboutRow). */
const WAITS_FOR = 'Trakt or MDBList';
const fromOf = (id: string, person: Person): string | undefined => id === 'recently-watched' ? feedOf(person)
  : id === 'watchlist' ? (hubTrakt(person) ? hasLists(person) ? 'Trakt and MDBList' : 'Trakt' : hasTrakt(person) ? 'Trakt' : hasLists(person) ? 'MDBList' : WAITS_FOR)
  : id === 'recommended-movies' || id === 'recommended-series' ? (hasTrakt(person) ? 'Trakt' : 'What was watched')
  : id === 'up-next' || id === 'new-for-you' ? (hasTrakt(person) && !hubTrakt(person) ? 'Trakt' : feedOf(person))
  : SHELF_TITLES[id] ? (hubTrakt(person) ? hasLists(person) ? 'Trakt and MDBList' : 'Trakt' : hasLists(person) ? 'MDBList' : hasTrakt(person) ? 'Trakt' : WAITS_FOR) : undefined;
/* As their page shows them: Up Next switched off is listed (in Add row) only where it is offered (nextFor). */
/* (The Trending rows by the name their apps show, for where they watch: placedTitle.) */
export const personRows = (hub: Hub, person: Person) => {const has = linkedOf(hub, person), limit = resolve(hub, hub.groups.find(item => item.id === person.groupId), person).values.limit;
  return rowsOf(person, groupRows(hub, hub.groups.find(item => item.id === person.groupId)), has, sharesFor(hub.shared))
  .filter(row => row.id !== 'up-next' || row.on || nextFor(has)).map(row => fromOf(row.id, person) ? {...row, source: fromOf(row.id, person)!} : isPlace(row.id) && person.forYou?.[row.id] ? {...row, title: person.forYou[row.id], pick: person.forYouKinds?.[row.id] ?? 'popular'}
    : PLACED[row.id] && person.where && limit === 'all' ? {...row, title: placedTitle(row, person.where), where: person.where} : row);};
/* A quiet line for a row on someone's Home that is there and adds nothing now: Up Next while their Trakt sync is on (nextFor), and a
   row of their own shared lists whose every list their own lists rows there show already (`once`: the lists as onceOn left them).
   `mine`: said to the person themselves. */
export function quietOf(rows: Row[], has: Linked, once: Shared[], mine = true): Record<string, string> {
  const left = new Set(once.flatMap(share => share.lists.map(list => list.id))), out: Record<string, string> = {};
  for (const row of rows) {
    if (row.id === 'up-next' && row.on && has.trakt && has.synced) out[row.id] = `${mine ? 'Your' : 'Their'} app’s Next Up covers this now.`;
    else if (isShared(row.id) && once.some(share => share.id === row.id && !share.lists.length) || isSharedList(row.id) && !left.has(row.id)) out[row.id] = 'On this Home already, in My lists or Lists I liked.';
  }
  return out;
}

/* One order for people, on every page (learned:D-PE-6): the groups as the manager put them (Reorder groups: the hub's `order`; a group
   not in it goes after the rest, in the order given, oldest first as the hub reads them), and within each group A to Z by name, whatever
   the case or accents, the same on every device (one collation, not the browser's own), ties by id. The hub sorts once, in the state it
   sends (worker/api.ts, state), and the page keeps it so as it changes things on screen (orderPeople); no list sorts on its own. */
const NAMES = new Intl.Collator('en', {sensitivity: 'base'});
export function groupsInOrder<G extends {id: string}>(groups: readonly G[], order: readonly string[] | undefined): G[] {
  const rank = (id: string) => {const at = order?.indexOf(id) ?? -1; return at < 0 ? order?.length ?? 0 : at;};
  return groups.map((group, at) => ({group, at})).sort((a, b) => rank(a.group.id) - rank(b.group.id) || a.at - b.at).map(item => item.group);
}
/* `groups` already in their order (groupsInOrder); `groupOf`, a person's group id. Someone whose group is not among them goes last. */
export function peopleInOrder<P extends {id: string; name: string}>(people: readonly P[], groups: readonly {id: string}[], groupOf: (person: P) => string): P[] {
  const rank = new Map(groups.map((group, at) => [group.id, at])), at = (person: P) => rank.get(groupOf(person)) ?? groups.length;
  return [...people].sort((a, b) => at(a) - at(b) || NAMES.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
/* The hub on screen, its people put back in that order after a change (someone added, renamed or moved, the groups reordered). */
export const orderPeople = <H extends {groups: readonly {id: string}[]; people: Person[]}>(hub: H) => {hub.people = peopleInOrder(hub.people, hub.groups, person => person.groupId); return hub;};
/* A list of people as a page shows them, in that order: under their group's name once the hub has more than one group, else the people
   alone. `people`, some of the hub's, already in order (a search's matches); `one` draws a person, `under` a group with what was drawn of
   its people (a group with none of them is left out). Someone whose group is not among `groups` comes last, under none. */
export function inGroups<P extends {groupId: string}, G extends {id: string}, T>(groups: readonly G[], people: readonly P[], one: (person: P) => T, under: (group: G, drawn: T[]) => T): T[] {
  if (groups.length < 2) return people.map(one);
  const known = new Set(groups.map(group => group.id));
  return [...groups.flatMap(group => {const drawn = people.filter(person => person.groupId === group.id).map(one); return drawn.length ? [under(group, drawn)] : [];}), ...people.filter(person => !known.has(person.groupId)).map(one)];
}

/* The login an app signs in with, made from a name (learned:D-PE-18): made clean when it is made, because what someone copies from
   Connect is what has to work (owner, 27 Dec), and sign-in forgives only capitals. Lower case; apostrophes, straight or curly, dropped
   ("Ada’s TV" is adas-tv, never ada-s-tv); accents read as their plain letters (José is jose); any other run of what is no letter or
   digit one dash, none at either end; 30 characters at most; "person" when nothing is left. A login made by it comes back as it is. */
export const loginOf = (name: string) => name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['‘’ʼ]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '') || 'person';
/* A circle's login before any code is put after it: `circle-` and its name's login, 30 characters at most (worker/api.ts, circleLogin). */
export const circleBase = (name: string) => `circle-${loginOf(name)}`.slice(0, 30).replace(/-+$/, '');
/* A new group's id: a short code, unique among the hub's groups, and its page's address, as a person's is (worker/keys.ts;
   learned:D-PE-15): it says nothing of the group's name, so a rename never shows an earlier one. */
export const newGroupId = (hub: {groups: readonly {id: string}[]}) => newKey(key => hub.groups.some(item => item.id === key));
export function newPerson(hub: Hub, name: string, groupId: string): Person {
  // Their id a short code, unique among the hub's people, and their page's address (worker/keys.ts; learned:D-PE-14): it says nothing
  // of their name, which makes their app login instead.
  const id = newKey(key => hub.people.some(item => item.id === key));
  // Playback is theirs to change from the start, all but the content limit, which their manager opens up separately.
  return {id, name, groupId, joined: false, trakt: false, lists: false, rows: null, settings: {}, can: {arrange: true, add: true, playback: true, limit: false}, password: '', devices: []};
}
/* A hub with nothing in it yet: what first-time setup starts from, before the hub's own answer has come. */
export const emptyHub = (): Hub => ({name: '', code: '', hostUrl: '', services: [], addons: defaultAddons(), defaults: defaultSettings(), rows: defaultRows(), groups: [], people: [], me: {name: '', theme: 'auto', passkeys: []}});

/* One entry on Activity, in the words the screen uses (src/activity.tsx). What a player last reported, not a full play-by-play log. */
export interface Play {art?: string; id: string; personId: string; title: string; detail: string; when: string; dated?: boolean; live?: boolean; quiet?: boolean; day: 'Today' | 'Yesterday' | 'Earlier this week'; progress?: number; on: string; version?: string; where?: string; parts?: [number, number][]; ranges?: string[]; mark?: number; line?: string; longer?: string; clock?: string; down?: boolean; signin?: boolean; people?: string[]; stamp?: number;
  /* What changed as it played (src/activity.tsx, changesOf; learned:D-AC-8): `changes`, a line a moment for its details, `at` where in
     the title it was and `said` what differed (`more`: the line that says how many are left out); `ticks`, where along its bar each
     was, in percent, and how many changes it holds. */
  changes?: {at: string; said: string; more?: boolean}[]; ticks?: {left: number; count: number}[];
  /* Watched together (worker/api.ts, sittingsOf): the shared play it was, everyone it counted for (the starter first), and whether it was counted
     for this person rather than played by them (their Not me: `item` and `started` name the sitting). */
  together?: string; with?: string[]; counted?: boolean; item?: string; started?: number;
  /* Watched with (learned:D-WT-2): on the asker's own entry, who is asked and has not answered yet ("waiting on Ben"); `askable`, an entry
     of their own, finished or marked as watched, whose details offer Watched with… (`item` and `started` name it); `asking`, that entry
     as its ask says it ("Severance, Season 1" for episodes ticked in one go). */
  asked?: string[]; askable?: boolean; asking?: string}

/* ---------- a year in review (worker/year.ts; learned:D-YR-1) ---------- */
/* Each person's year, worked out by the hub from 19 Dec, a person a run, and kept as it was once the year is over. Their Trakt history
   for the year (when Trakt is connected to the hub) and what they did in their apps here (sittings, watching together, downloads), as one.
   Without Trakt it covers only since they joined. Days are UTC days, as the picks' are; a time of day (the latest night) is the hub's own
   (worker/year.ts, zoneOf). It is shown:
   - on their own page and their manager's view of it (Activity), from 26 Dec to 31 Jan (yearShown);
   - as the first daily row place on their Home, its ten titles, from the pick of 26 Dec to that of 10 Jan (yearOnHome), for someone with a
     real year (realYear); a person with no daily row place on their Home gets no row;
   - in one notification, on 26 Dec in the evening, again only for a real year. */
// The held place's kind, and the notification's (MEMBER_KINDS): `review`, never Best of the year's kind of pick (`year`).
export const REVIEW_KIND = 'review';
/* A title of their year: what it is (its id as the apps know it), how much of their year it was (minutes, and films finished or
   episodes), and why it is there: binged (four episodes or more in a day), returned to (a film seen twice or more, a show across three
   months or more), finished (a film), or most watched. */
export interface YearTitle {id: string; type: 'movie' | 'series'; name: string; why: 'binged' | 'returned' | 'finished' | 'most'; minutes: number; n: number}
/* A person's year. `whole`: the whole year (their Trakt history); else only since `since` (unix seconds: when they joined, or when the
   hub's own record begins). `made`: when it was worked out; `frozen`: after the year ended, so it is kept as it was. `minutes` watched,
   films and episodes finished, from how many shows, how many different titles. `month` (0 to 11) and `streak` by UTC day; `late`: the
   latest they were still watching, its minutes after midnight in the hub's time (under 300: before 5 AM), only where the hub's time zone is
   known; `binge`: the most episodes of one show in a day; `together`: who they watched together with most (people in the hub, by id:
   named as they are now where it is read), with how many times; `first` and `last` of the year (so far); `downloads`: titles downloaded in
   their apps (the hub's own record). */
export interface YearFacts {
  year: number; whole: boolean; since?: number; joined?: boolean; made: number; frozen?: boolean;
  minutes: number; films: number; episodes: number; shows: number; titles: number; top: YearTitle[];
  month?: {month: number; minutes: number}; streak?: {days: number; from: string; to: string}; late?: {day: string; clock: number; name: string};
  binge?: {name: string; episodes: number; day: string}; together?: {id: string; times: number}[]; first?: {name: string; day: string}; last?: {name: string; day: string};
  downloads: number;
}
/* A real year to show: 10 hours or more, or 10 different titles or more. Below it, their page still shows what there is, but no row is
   held for it and no notification is sent. */
export const YEAR_ENOUGH = {minutes: 600, titles: 10};
export const realYear = (facts: Pick<YearFacts, 'minutes' | 'titles'> | null | undefined) => !!facts && (facts.minutes >= YEAR_ENOUGH.minutes || facts.titles >= YEAR_ENOUGH.titles);
const monthDay = (at: number) => new Date(at * 1000).toISOString().slice(5, 10);
const utcYear = (at: number) => new Date(at * 1000).getUTCFullYear();
/* The year a review is about at `at` (unix seconds) while the window is open (`from`, month-day, to `to` the January after), else null. */
const windowed = (at: number, from: string, to: string) => {const day = monthDay(at); return day >= from ? utcYear(at) : day <= to ? utcYear(at) - 1 : null;};
/* Worked out (worker/year.ts): from 19 Dec to 31 Jan. Shown on their page: from 26 Dec to 31 Jan. On their Home: from 26 Dec to 10 Jan. */
export const yearWorked = (at: number) => windowed(at, '12-19', '01-31');
export const yearShown = (at: number) => windowed(at, '12-26', '01-31');
export const yearOnHome = (at: number) => windowed(at, '12-26', '01-10');
/* The year's first and last second (UTC), as unix seconds: [start, end). */
export const yearSpan = (year: number): [number, number] => [Date.UTC(year, 0, 1) / 1000, Date.UTC(year + 1, 0, 1) / 1000];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/* A day as a line says it: "4 Dec" (a UTC day, YYYY-MM-DD). */
export const daySaid = (day: string) => `${Number(day.slice(8, 10))} ${MONTH_NAMES[Number(day.slice(5, 7)) - 1].slice(0, 3)}`;
/* A time of day from minutes after midnight: "3:12 AM". */
export const clockSaid = (minutes: number) => {const h = Math.floor(minutes / 60) % 24, m = minutes % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;};
const hoursSaid = (minutes: number) => minutes >= 90 ? `${Math.round(minutes / 60).toLocaleString('en-US')} hours` : minutes >= 60 ? 'an hour' : `${Math.max(1, Math.round(minutes))} minutes`;
export const counted = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/* What their page says of their year, and the notification's line (its first): plain, short, warm, one fact a line, said to them
   (`mine`) or of them; `named`: a person of the hub by id, as named now (none: left out). `lead`: what it covers. Only what is there and
   true: a line with nothing behind it is not said. */
export function yearLines(facts: YearFacts, mine = true, named: (id: string) => string | undefined = () => undefined): {lead: string; lines: string[]} {
  const you = mine ? 'You' : 'They', your = mine ? 'your' : 'their', Your = mine ? 'Your' : 'Their', out: string[] = [];
  const since = new Date((facts.since ?? 0) * 1000).toISOString().slice(0, 10);
  const lead = facts.whole ? `${Your} ${facts.year}, from ${your} Trakt history and ${your} apps.`
    : `${facts.joined ? `Since ${mine ? 'you' : 'they'} joined in ${MONTH_NAMES[Number(since.slice(5, 7)) - 1]}` : `Since ${daySaid(since)}, when the hub began keeping track`}, from what ${mine ? 'you' : 'they'} watched in ${your} apps.`;
  if (facts.minutes > 0) out.push(`${you} watched for ${hoursSaid(facts.minutes)}${facts.whole ? ' this year' : ''}.`);
  const made = [facts.films && counted(facts.films, 'film', 'films'), facts.episodes && `${counted(facts.episodes, 'episode', 'episodes')}${facts.shows ? ` of ${counted(facts.shows, 'show', 'shows')}` : ''}`].filter(Boolean);
  if (made.length) out.push(`That’s ${said(made as string[])} seen to the end.`);
  const top = facts.top[0];
  if (top) out.push(`${Your} top title was ${top.name}${top.type === 'series' && top.n ? `, with ${counted(top.n, 'episode', 'episodes')}` : top.n === 2 ? ', seen twice' : top.n > 2 ? `, seen ${top.n} times` : ''}.`);
  if (facts.month && facts.month.minutes >= 60) out.push(`${MONTH_NAMES[facts.month.month]} was ${your} biggest month, with ${hoursSaid(facts.month.minutes)}.`);
  if (facts.binge) out.push(`${Your} biggest binge: ${facts.binge.episodes} episodes of ${facts.binge.name} on ${daySaid(facts.binge.day)}.`);
  if (facts.streak && facts.streak.days >= 3) out.push(`${Your} longest run was ${facts.streak.days} days in a row, ${daySaid(facts.streak.from)} to ${daySaid(facts.streak.to)}.`);
  if (facts.late) out.push(`${Your} latest night: still watching ${facts.late.name} at ${clockSaid(facts.late.clock)} on ${daySaid(facts.late.day)}.`);
  const company = (facts.together ?? []).map(one => ({name: named(one.id), times: one.times})).filter((one): one is {name: string; times: number} => !!one.name);
  if (company.length) out.push(`${you} watched together most with ${company[0].name}, ${company[0].times === 1 ? 'once' : company[0].times === 2 ? 'twice' : `${company[0].times} times`}.`);
  if (facts.first && facts.last && facts.first.name !== facts.last.name) out.push(`${Your} first was ${facts.first.name}, on ${daySaid(facts.first.day)}, and ${facts.frozen ? `${your} last was` : `${your} latest is`} ${facts.last.name}.`);
  if (facts.downloads > 0) out.push(`${you} downloaded ${counted(facts.downloads, 'title', 'titles')} to watch later.`);
  return {lead, lines: out};
}
