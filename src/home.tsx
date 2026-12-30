import {useEffect, useRef, useState} from 'react';
import type React from 'react';
import {DragDropProvider} from '@dnd-kit/react';
import {isSortableOperation, useSortable} from '@dnd-kit/react/sortable';
import {COUNTRIES, FOR_YOU_KINDS, emptyWait, waitIn, SPOKEN_LANGUAGES, YEAR_BACK, PICK_MARGIN, PLACE_SHOWN, SECTIONS, REVIEW_KIND, TRAKT_IDS, aboutRow, arrange, clears, defaultRows, folderFits, regionSuggestions, span, isPlace, isShared, isSharedList, nextPlace, orderOf, partId, pillOf, reasonOf, runAfter, said as andOf, anyChange, placedAfter, put, kept, scoreOf, sets, sharedListRow, sharedRow, shuffleSaid, sourceShown, suggestedFor, suggestionOf, tilesOf} from './data';
import type {FolderChange, ForYouDetail, HomeChange, Level, Limit, Picking, RowPart as Part, Row, Shared, Shown, Suggestion, Waiting} from './data';
import {AddButton, AddRow, Art, Confirm, Covers, FromPill, NameField, Posters, Segments, Sheet, Switch, copyText, goingArt, goingOf} from './ui';
import type {Said, Scope, Toast} from './ui';

type Pick = {id: string; title: string; kind: string; source: string};
export function Grip({handleRef, label}: {handleRef: (element: Element | null) => void; label: string}) {
  return <button type="button" ref={handleRef} className="grip" aria-label={label}><i/><i/><i/></button>;
}
// On a hub or group Home, a person's own row is a place kept for it: it fills for each person from their own accounts. Someone it has
// nothing for yet has it on their Home all the same, waiting in its place (data.ts, waitingRows; learned:D-RW-4).
const LATER: Record<string, string> = {
  'recently-watched': 'Fills for each person from Trakt, MDBList or what they watch in their apps',
  'watchlist': 'Fills for each person from Trakt or MDBList. With both, it is one list',
  'recommended-movies': 'Fills for each person from what they watch, and from Trakt', 'recommended-series': 'Fills for each person from what they watch, and from Trakt',
  // Up Next reaches only those whose app's own Next Up can't cover it (data.ts, nextFor).
  'up-next': 'Shown only to people whose Trakt sync is off', 'new-for-you': 'Fills for each person from Trakt, or from what they watch in their apps and their watchlist',
};
// On a hub or group Home a pick place is kept for each person too: what fills it is picked for them every day.
const laterOf = (row: Row) => isPlace(row.id) ? `${PLACE_SHOWN.title} · ${EACH}` : LATER[row.id] ?? `${row.source} · Appears once someone connects Trakt`;
const EACH = 'Each person’s best pick of the day, from what they watch and what’s going on in film';
/* On a real person's Home, when their rows that change on their own last did and next will: the UTC hour the day's For you
   picking starts, when they were last picked for, and when their My lists row was last worked out (0 while it waits to be
   again). Unix seconds. `picking`: a change of theirs being picked, or when one made now would be (worker/foryou.ts, pickingOf).
   `empty`: the rows the hub fills for them that have nothing in them now, so on none of their apps (worker/rows.ts, EMPTY). */
export interface Times {hour: number; pickedAt?: number; shelfAt?: number; tiles?: {id: string; title: string; image: string; liked?: boolean}[]; picking?: Picking; empty?: string[]}
// The two rows of a person's own lists, from Trakt, MDBList or both: the ones they made, and the ones they liked (shelf.ts on the Worker).
const DAY_MS = 86_400_000, LIKED_ROW = 'trakt-liked-lists', isShelf = (id: string) => id === 'trakt-lists' || id === LIKED_ROW;
// A day in the viewer's own words, and a time with its day when that is not today ("yesterday at 6:04 AM").
const dayOf = (ms: number) => {const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY_MS); return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});};
// (atOf: Today's "Picked at 4:00 AM" too, settings.tsx.)
export const clockOf = (ms: number) => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), atOf = (ms: number) => `${dayOf(ms) === 'today' ? '' : `${dayOf(ms)} `}at ${clockOf(ms)}`;
/* A place being picked after a change, in the viewer's own time, from what the hub said (Picking): "Being picked, ready by 9:45 PM",
   and "taking longer" once that moved on. A time gone by, with the page not read again yet, gives way to the next run's, said as
   taking longer: never a time past. (A change waits for what is going on in film, when that is still to be looked up today: `now`.) */
export function pickingWords(picking: Picking) {
  const said = picking.due ? picking.at : picking.now ?? picking.at, gone = said * 1000 <= Date.now(), at = gone ? runAfter(Date.now() / 1000) + PICK_MARGIN : said;
  return `Being picked, ${picking.late || gone ? 'taking longer, ' : ''}ready by ${dayOf(at * 1000) === 'today' ? '' : `${dayOf(at * 1000)} `}${clockOf(at * 1000)}`;
}
// How often the page is read again while a place is being picked, once its time has come.
const AGAIN_EVERY = 60_000;
/* When a For you place is picked again: the day's picking starts at the hour; someone not picked for since then is on one of the
   next runs (0). Nothing without times. */
function nextOf(times?: Times) {
  if (!times?.pickedAt) return undefined;
  const now = Date.now(), start = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T${String(times.hour).padStart(2, '0')}:00:00Z`);
  return now < start ? start : times.pickedAt * 1000 >= start ? start + DAY_MS : 0;
}
/* A place's line on a person's own Home: why today's pick is there (reasonOf), then when it changes, or that it is kept. (A stand-in
   kept from before 8 Dec 2026, 'popular', says what it was.) */
function pickOf(reason: string, kind: string, times?: Times, kept?: boolean) {
  const next = nextOf(times);
  return `${kind === 'popular' ? 'Popular titles · ' : reason ? `${reason.charAt(0).toUpperCase()}${reason.slice(1)} · ` : ''}${kept ? 'kept' : next === undefined ? 'picks again each day' : next ? `picks again ${atOf(next)}` : 'picks again soon'}`;
}
/* The same in the row's sheet, in a sentence, and what a finished watch does (worker/foryou.ts, again: 3 a day). */
function againOf(mine: boolean, times?: Times) {
  const next = nextOf(times), when = next === undefined ? 'Each day' : next ? atOf(next) : 'Soon';
  return `${when.charAt(0).toUpperCase()}${when.slice(1)} it picks again, and it could be any kind, or nothing if nothing is good enough. After ${mine ? 'you finish' : 'they finish'} something, ${mine ? 'your' : 'their'} daily rows are worked out again, up to three times a day.`;
}
const kindTitle = (kind: string) => FOR_YOU_KINDS.find(item => item.id === kind)?.title ?? 'Popular';
/* When a title was watched, in the viewer's own days: "today", "on Tuesday", "on 3 Nov". */
function seenOf(seconds?: number) {
  if (!seconds) return '';
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(seconds * 1000).setHours(0, 0, 0, 0)) / DAY_MS), at = new Date(seconds * 1000);
  return days <= 0 ? ' today' : days === 1 ? ' yesterday' : days < 7 ? ` on ${at.toLocaleDateString(undefined, {weekday: 'long'})}` : ` on ${at.toLocaleDateString(undefined, {day: 'numeric', month: 'short', ...(at.getFullYear() !== new Date().getFullYear() ? {year: 'numeric'} : {})})}`;
}
const dateOf = (seconds = 0) => new Date(seconds * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'long'});
/* What a pick came from, in plain words, for whoever is looking (`mine`: their own page). The pick says the facts (foryou.ts);
   a pick made before it did says nothing, rather than its kind again. */
function whyOf(pick: Shown, mine: boolean) {
  const you = mine ? 'you' : 'they', You = mine ? 'You' : 'They', your = mine ? 'your' : 'their', {title = '', seen, who, more = 0, how} = pick.why ?? {};
  if (pick.kind === 'popular') return 'Popular titles, from before rows were only filled with something good enough.';
  if (!pick.why && pick.kind !== 'seasonal') return '';
  // How the title it came from counts: watched, watched part of ('partly'), downloaded (interest, never watched) or on a watchlist ('saved').
  const did = how === 'downloaded' ? 'downloaded' : how === 'saved' ? `added to ${your} watchlist` : how === 'partly' ? 'watched part of' : 'watched';
  return {
    because: how === 'saved' ? `${You} added it to ${your} watchlist${seenOf(seen)}.` : `${You} ${did} it${seenOf(seen)}.`,
    series: `${You} ${did} ${title}${seenOf(seen)}. ${more === 1 ? 'One more film in the series is out' : `${more} more films in the series are out`}.`,
    pickup: `${title}${more ? ` and ${more} more ${more === 1 ? 'show' : 'shows'}` : ''} ${more ? 'have' : 'has'} episodes ${you} haven’t watched yet.`,
    crew: `${who} directed ${title}, which ${you} ${did}${seenOf(seen)}.`,
    actor: `${who} is among the first names in ${andOf(pick.why?.had ?? [])}, which ${you} ${did} lately.`,
    genres: `${title} comes up most in what ${you} watched or downloaded lately.`,
    different: `Well liked, and not a genre ${you}’ve been watching.`,
    seasonal: 'In season now.',
    year: `The year’s best-rated on TMDB, weighing how many people rated each, among what ${you} can watch now. What ${you}’ve seen is left out.`,
    top10: `Most watched on ${who ?? 'Netflix'} in ${title} today.`,
    new: `Out to stream or buy in ${title} in the last month.`,
    ahead: `${title} ${(seen ?? 0) * 1000 > Date.now() ? 'starts coming out' : 'came out'} on ${dateOf(seen)}. ${more} earlier films lead up to it.`,
    remember: `${title} died on ${dateOf(seen)}.`,
    talked: `${title}’s Wikipedia page lately had ${more} times its usual readers in a day.`,
  }[pick.kind] ?? '';
}
/* Why a kind has nothing today (foryou.ts): switched off, too little watched, or nothing left. */
function noneOf(kind: string, code: string, mine: boolean) {
  if (code === 'off') return 'Switched off';
  if (code === 'watching') return 'Not enough watched or downloaded yet';
  if (code === 'later') return YEAR_BACK;
  return {because: `Nothing new to suggest from ${mine ? 'your' : 'their'} latest watching`, series: 'No movie series with more to watch', pickup: 'Nothing left partway in the last year', crew: 'No director with enough left to watch',
    genres: 'No genre stands out yet', different: 'Nothing left to suggest today', seasonal: 'No season right now', top10: 'No Top 10 to show today', new: 'Too little new out to stream',
    year: `Too little of the year’s best left that ${mine ? 'you' : 'they'} haven’t seen`}[kind] ?? 'Nothing today';
}
/* My lists and Lists I liked: worked out once a day, and again soon after it is asked for (at 0) or when a day has gone by. */
const listsOf = (at = 0) => !at || Date.now() - at * 1000 >= DAY_MS ? 'Updating now' : `Lists checked ${atOf(at * 1000)} · next check ${dayOf(at * 1000 + DAY_MS)}`;
/* Where a row comes from, by one rule, wherever a row is listed (on Home, or in Add row):
   - from the person's OWN account or watching: a pill says so ("Your Trakt", "What you've watched": pillOf in data.ts), and the
     line under the name keeps only its kind and anything else useful (newest first, when it was last checked);
   - from a PUBLIC source (Trakt trending, TMDB, a collection, a list added by its link): the source in plain text after its kind
     ("Movies · TMDB"), and no pill.
   Never both on one row. `tag` is the other pill, "Yours" for a row the person added themselves: where a row has both, the
   account pill is the one shown. */
const lineOf = (row: Row, limit: Limit, pill?: string) => pill ? kindOf(row) : `${kindOf(row)} · ${sourceShown(row, limit)}`;
// A suggestion's kind as it reads now: rows saved earlier said "tabs" where it says "folders". A row of shows is kept as of 'Series'
// (its kind as stored), and said as shows, as its name and Add row say it: one word for one thing.
const kindOf = (row: Row) => {const kind = suggestionOf(row.id)?.kind ?? row.kind; return kind === 'Series' ? 'Shows' : kind;};
const placeHeld = (row: Row, level: Level) => level !== 'own' && (TRAKT_IDS.has(row.id) || isPlace(row.id));
/* The pick places on a hub's or a group's Home (`home`: '' or the group's key): what is going on that clears the bar there, by the same
   rule as each person's (data.ts, arrange), with nobody's own watching in it, the best highest; each person's own picks may come before
   it. Or that nothing going on fits the content limit. undefined: not known yet. */
type Held = {now: Said | null; barred?: boolean; first: boolean};
function nowsOf(rows: Row[], level: Level, home = '', order?: string[]): Record<string, Held> | undefined {
  const {going, barred} = goingOf(home), places = rows.filter(row => row.on && isPlace(row.id)).map(row => row.id);
  if (level === 'own' || !going) return undefined;
  const by = orderOf(order), {picks} = arrange(going.map(pick => scoreOf(pick, by)), places);
  return Object.fromEntries(places.map((place, n) => [place, {now: picks[place] ?? null, barred, first: n === 0}]));
}
/* A place on a person's own Home with nothing in it: its first pick is on its way (a place just added is picked within a few runs: what
   is picked for depends on the places), or nothing was good enough today. Either way it is on none of their apps until it has a pick. */
const SOON = 'Ready soon';
/* No pick today, as every row with nothing for them now says it (data.ts, waitingRows; learned:D-RW-4): "No pick today, picks again
   tomorrow at 6:00 AM" on the row, the same as a sentence in its sheet. A place has no catalog in their setup while it has no pick
   (worker/native.ts, forYouOf), as what fills it changes with each pick; the story is the same as any row's. */
function noPick(mine: boolean, times?: Times): Waiting {
  const next = nextOf(times), when = next === undefined ? 'each day' : next ? atOf(next) : 'soon';
  return {line: `No pick today, picks again ${when}`, said: `${waitIn('No pick today', 'something good enough is picked', mine)} It picks again ${when}.`};
}
const BARRED = 'Nothing that’s going on is known to fit this content limit', UNLESS = 'Unless something of their own is better';
/* What a place on a hub's or a group's Home holds, in a line: what is going on, or a kind that goes by where each person watches, or
   that it is each person's own. */
const heldLine = (held: Held) => held.now ? held.now.each ? `${held.now.name} · Where each person watches` : `${held.now.name} · ${UNLESS}` : held.barred && held.first ? BARRED : EACH;
/* A row's folders, whichever kind it is: a shared collection's own (known by their pictures, with any this Home was saved without
   after), else the lists or parts it is made of (`lists`, listsOf), as this Home arranged them (tilesOf). undefined: it has none. */
interface Folder {id: string; title: string; image: string; hidden?: boolean}
function foldersOf(row: Row, lists?: Folder[]): Folder[] | undefined {
  if (!row.covers) return lists && tilesOf(lists, row.tiles);
  const all = defaultRows().find(item => item.id === row.id)?.covers ?? [];
  return [...row.covers, ...all.filter(cover => !row.covers!.some(item => item.image === cover.image))].map(({title, image, hidden}) => ({id: image, title, image, hidden}));
}
/* Why a row of folders shows nothing, where it does: none suits the content limit, or all are hidden on this Home. */
function emptyOf(row: Row, limit: Limit, lists?: Folder[]) {
  const all = foldersOf(row, lists), fit = all?.filter(item => !row.covers || folderFits(row.id, item.image, limit));
  return !all?.length ? '' : !fit!.length ? 'Not shown under this content limit' : fit!.every(item => item.hidden) ? 'Every folder is hidden' : '';
}
/* A row's pictures, by one rule: what the row holds in the player apps, stacked the same way (owner, 11 Dec). A row of titles (any
   one catalog, a single list added as a row of its own among them, shared or not) shows its titles' posters. A collection (My lists,
   Lists I liked, Shared by <name>, a row of folders) shows its tiles as the apps show them, without the hidden ones and the ones its
   content limit leaves out: each list's own wide picture (a blank one until it is worked out), a suggested row's folders in small
   copies kept on this site (listsOf); without any, posters. `all`: every one there is, to scroll through (the row's sheet); otherwise
   as many as the row's line shows, stacked as its posters would be (styles.css, .row-art). */
function RowArt({row, limit, lists, person, all}: {row: Row; limit: Limit; lists?: Folder[]; person?: string; all?: boolean}) {
  const shown = foldersOf(row, lists)?.filter(item => !item.hidden && (isShared(row.id) || item.image) && (!row.covers || folderFits(row.id, item.image, limit)));
  return shown?.length || isShared(row.id) ? <Covers items={shown ?? []} tall={!!suggestionOf(row.id)} all={all}/> : <Art row={row.covers ? {...row, covers: undefined} : row} person={person} all={all}/>;
}
/* A row of this Home: one line, to drag, switch on or off, or open (its sheet has the rest: every picture, what it is, its name,
   Remove for a row added). A row switched off stays where it is, greyed, its switch off, and can still be dragged and opened: nothing
   is hidden (learned:D-HM-3). Where it comes from is said in grey before its kind: the account it is from, or "Yours" (lineOf, above). */
/* `from`: the row's pill, as a setting's (ui.tsx, FromPill): whose it follows, "Changed · reset" where any part of it was changed on
   this Home, "Added · remove" where it was added here (learned:D-HM-1).
   `waits`: on, with nothing for them right now (waitOf, below; learned:D-RW-4): dimmed, blank pictures, its line saying why.
   `place`: a pick place's number among those on this Home, as Kinds of pick numbers them (settings.tsx, ForYouEditor), in a pill
   before its switch. It tells a row named by its pick ("Remembering Michael Caine") from the rest. */
function RowCard({row, index, tag, pill, locked, later, held, person, limit = 'all', times, lists, kept, reason = '', waiting, waits, from, place, onToggle, onOpen}: {row: Row; index: number; tag?: string; pill?: string; locked: boolean; later?: boolean; held?: Held; person?: string; limit?: Limit; times?: Times; lists?: Folder[]; kept?: boolean; reason?: string; waiting?: string; waits?: boolean; from?: React.ReactNode; place?: number; onToggle: () => void; onOpen: () => void}) {
  const none = emptyOf(row, limit, lists), sortable = useSortable({id: row.id, index, disabled: locked});
  // Rows that are always current (the watchlist, lists, Recently Watched) say nothing of times.
  // A pick place is named by today's pick, and says why it is there (reasonOf): the pick is today's, not the row's.
  // A row whose account is said (pill) does not say it twice (lineOf).
  const line = row.pick ? pickOf(reason, row.pick, times, kept) : waiting ? waiting : times && isShelf(row.id) ? `${pill ? '' : `${row.source.split(' · ')[0]} · `}${listsOf(times.shelfAt)}` : lineOf(row, limit, pill);
  const said = later ? undefined : pill ?? tag, name = placeName(row);
  const going = held?.now;
  return <li ref={sortable.ref} className={`row${sortable.isDragging ? ' dragging' : ''}${locked ? ' locked' : ''}${later && !going ? ' later' : ''}${row.on ? '' : ' off'}${waits ? ' waits' : ''}`} data-place={isPlace(row.id) ? row.id : undefined}>
    {!locked && <Grip handleRef={sortable.handleRef} label={`Move ${name}`}/>}
    <button type="button" className="row-open" aria-label={`${locked ? 'About' : 'Edit'} ${name}`} onClick={onOpen}>
      <span className="row-art" aria-hidden="true">{going?.posters.length ? <Posters seed={goingArt(going.key)} person={person}/> : going || later || none || waits ? <Posters seed={row.id} blank/> : <RowArt row={row} limit={limit} lists={lists} person={person}/>}</span>
    </button>
    <div className="row-text">{from ? <div className="row-name"><h3>{name}</h3>{from}</div> : <h3>{name}</h3>}<p>{said && <em className="whence">{said}</em>}<span>{held ? heldLine(held) : later ? laterOf(row) : none || line}</span></p></div>
    {place && <em className="mark picked">{row.pick ? <><span>Daily</span><span className="sep"> · </span></> : null}<span>Row {place}</span></em>}
    {!locked && <Switch checked={row.on} onChange={onToggle} label={`Show ${name} on Home`}/>}
    <span className="row-more" aria-hidden="true">›</span>
  </li>;
}
/* A pick place's name on the site. On a person's Home it is named by today's pick ("Before Dune: Part Three"), and its pill says
   "Daily · Row 1" (the house word for these rows, learned:D-UI-1). Where it has no pick to name it (a hub's or a group's Home, a
   person's place with nothing today) it is "Today's pick" and its pill "Row 1": never the day said twice on one line. The pill's
   number is the one Kinds of pick uses. */
// In Add row, a row this Home has, switched off in its list.
const OFF_HERE = 'On the list, switched off';
const TODAYS = 'Today’s pick', placeName = (row: Row) => isPlace(row.id) && !row.pick ? TODAYS : row.title;
/* The rows the player puts first, above everything here: not the hub's to move or switch off, so one locked entry, first, greyed
   (learned:D-HM-4). On the hub's and a group's Home, one line: they are each person's own. On a person's Home, the same one entry
   opened like any row (AppRow, below). */
const FIRST = 'Continue Watching, Next Up and Upcoming';
const FirstRow = () => <li className="row locked fixed"><span className="row-art" aria-hidden="true"><Posters seed={FIRST} blank/></span><div className="row-text"><h3>{FIRST}</h3><p><span>Always first, and each person’s own. Their apps add these themselves.</span></p></div></li>;
/* Continue Watching, Next Up and Upcoming on a person's Home (learned:D-HM-4): the three lists their server keeps, which the apps
   draw their first rows from, each its own way (the apps can show Next Up inside Continue Watching, a setting in Odin; Upcoming is
   its own row). One locked, greyed entry (no switch, no name, no
   Shuffle, no moving), so the rows that can be arranged are not pushed down, but opened like any row, to see what the three hold now:
   read from the person's own server as the page opens and again when opened (worker/approws.ts), each a shelf of one sheet (AppSheet),
   and their posters on the line, in that order. */
// `art`: the id of its picture, as the hub answers; `poster`: its address on this site, made from it (pages.tsx).
export interface Seen {name: string; season?: number; episode?: number; title?: string; at?: number; runTime?: number; out?: string; art?: string; poster?: string}
// `kept`: a list shown from the copy the hub kept of it, as their server couldn't be read just then, and when that copy was made (ms).
export interface AppRowsRead {signedIn: boolean; refused?: boolean; continueWatching: Seen[] | null; nextUp: Seen[] | null; upcoming: Seen[] | null; kept?: Partial<Record<AppRowId, number>>}
type AppRowId = 'continueWatching' | 'nextUp' | 'upcoming';
const APP_LISTS: {id: AppRowId; title: string}[] = [{id: 'continueWatching', title: 'Continue Watching'}, {id: 'nextUp', title: 'Next Up'}, {id: 'upcoming', title: 'Upcoming'}];
const Pictures = ({urls}: {urls: string[]}) => <div className="posters" aria-hidden="true">{urls.map((url, n) => <span key={n} className={url ? '' : 'blank'} style={url ? {backgroundImage: `url(${JSON.stringify(url)})`} : undefined}/>)}</div>;
function AppRow({posters, onOpen}: {posters?: string[]; onOpen: () => void}) {
  return <li className="row locked fixed app-row"><button type="button" className="row-open" aria-label={`About ${FIRST}`} onClick={onOpen}>
    <span className="row-art" aria-hidden="true">{posters?.length ? <Pictures urls={posters}/> : <Posters seed={FIRST} blank/>}</span></button>
    <div className="row-text"><h3>{FIRST}</h3><p><span>Always first. Your apps add these themselves.</span></p></div><span className="row-more" aria-hidden="true">›</span></li>;
}
// A time into a title, as a player says it: 1:05, 42:10, 1:02:03.
const intoOf = (seconds: number) => {const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = Math.floor(seconds % 60), two = (n: number) => String(n).padStart(2, '0'); return h ? `${h}:${two(m)}:${two(s)}` : `${m}:${two(s)}`;};
/* The day a title comes out, as this page says a date (dateOf, above), its year too when it isn't this one. `short`: the chip on its
   poster ("8 Jan"); otherwise the whole of it, for the card's full text ("Out 8 January"). */
const outOn = (day: string, short = false) => {const at = new Date(`${day}T12:00:00Z`), said = at.toLocaleDateString(undefined, {day: 'numeric', month: short ? 'short' : 'long', ...(at.getUTCFullYear() !== new Date().getUTCFullYear() ? {year: 'numeric'} : {}), timeZone: 'UTC'}); return short ? said : `Out ${said}`;};
// A card's whole text, for its title and what a screen reader says: the episode's own name too, and "Out" with the whole date.
const seenLine = (item: Seen, resume: boolean) => [item.season !== undefined && item.episode !== undefined ? `Season ${item.season} · Episode ${item.episode}` : '', item.title ?? '', resume && item.at ? `${intoOf(item.at)} in` : '', item.out ? outOn(item.out) : ''].filter(Boolean).join(' · ');
// A card's short line under the name: "S1 · E8", and how far in for Continue Watching. A film there says only how far in.
const cardLine = (item: Seen, resume: boolean) => [item.season !== undefined && item.episode !== undefined ? `S${item.season} · E${item.episode}` : '', resume && item.at ? `${intoOf(item.at)} in` : ''].filter(Boolean).join(' · ');
/* One title as a poster card, as the player's own Home draws it: its poster (a show's for an episode), its name on one line, and the
   short line. Continue Watching has a thin bar under the poster for how far in, where both that and the length are known (a card
   without one keeps its place, so the names line up); Upcoming has the day it comes out as a chip on the poster. */
function SeenCard({item, resume}: {item: Seen; resume: boolean}) {
  const line = cardLine(item, resume), whole = [item.name, seenLine(item, resume)].filter(Boolean).join(' · '), part = resume && item.at && item.runTime ? Math.min(1, item.at / item.runTime) : undefined;
  return <li className="shelf-card" title={whole} aria-label={whole}>
    <span className="shelf-art">{item.poster ? <Pictures urls={[item.poster]}/> : <Posters seed={item.name}/>}{item.out && <em className="shelf-date">{outOn(item.out, true)}</em>}</span>
    {resume && <span className={`bar${part === undefined ? ' unknown' : ''}`} aria-hidden="true">{part !== undefined && <i style={{width: `${(part * 100).toFixed(1)}%`}}/>}</span>}
    <strong aria-hidden="true">{item.name}</strong>{line && <small aria-hidden="true">{line}</small>}
  </li>;
}
/* Continue Watching, Next Up and Upcoming, opened from the entry on a person's Home (AppRow; learned:D-HM-4): laid out as the player's
   own Home has them, three shelves, each a row of poster cards (SeenCard) and its count in its name. A shelf scrolls sideways on a
   phone and wraps into a grid where the sheet is wide (styles.css, .shelf). While it is read, and where nothing can be shown (not
   signed in, turned away, unread, or empty), each shelf keeps its place with blank cards, as a Home row with nothing does, and says
   why in one line. A shelf from the hub's copy (their server couldn't be read just then: worker/approws.ts) says how old it is. */
function AppSheet({mine, read, reading, error, onClose}: {mine: boolean; read?: AppRowsRead; reading: boolean; error?: string; onClose: () => void}) {
  // What was read last stays while it is read again.
  const your = mine ? 'your' : 'their', Your = mine ? 'Your' : 'Their', shown = !error && read?.signedIn ? read : undefined, anyKept = !!shown && APP_LISTS.some(({id}) => shown.kept?.[id] && shown[id]);
  const keptNote = (id: AppRowId) => {const at = shown?.kept?.[id]; return at && shown?.[id] ? <p className="muted shelf-note">As it was {span(Math.max(60, (Date.now() - at) / 1000))} ago. {Your} server couldn’t be read just now.</p> : null;};
  const blank = (id: AppRowId, say?: string) => <div className="shelf-empty"><Posters seed={id} blank/>{say && <p className="muted"><span>{say}</span></p>}</div>;
  const shelf = (id: AppRowId, list: Seen[] | null) => !list ? blank(id, 'Couldn’t read this just now.') : !list.length ? blank(id, 'Nothing here now.')
    : <ul className="shelf">{list.map((item, n) => <SeenCard key={n} item={item} resume={id === 'continueWatching'}/>)}</ul>;
  const status = reading && !read ? <p className="muted" role="status">Reading {your} server…</p>
    : error ? <p className="muted">{error}</p>
    : !read ? null
    : !read.signedIn ? <p className="muted">The hub isn’t signed in to {your} server yet. It is once {mine ? 'you sign' : 'they sign'} in to an app with this hub.</p>
    : read.refused ? <p className="muted">{mine ? 'Your' : 'Their'} server turned the hub’s sign-in away just now.</p>
    : null;
  return <Sheet title={FIRST} onClose={onClose} wide>
    <p className="muted sheet-lead">As {your} server has them{anyKept ? ', or last had them' : ' now'}. Your apps put these first.</p>
    {status}
    {APP_LISTS.map(({id, title}) => <section key={id} className="app-list" aria-label={title}>
      <h3 className="sheet-sub">{title}{shown?.[id] && <span className="shelf-count"> · {shown[id].length}</span>}</h3>
      {shown && (shown[id] || !shown.refused) ? <>{keptNote(id)}{shelf(id, shown[id])}</> : blank(id)}</section>)}
  </Sheet>;
}
function FolderItem({folder, index, from, onRename, onHide}: {folder: Folder; index: number; from?: React.ReactNode; onRename: (title: string) => void; onHide: (hidden: boolean) => void}) {
  const sortable = useSortable({id: folder.id, index});
  return <li ref={sortable.ref} className={`${sortable.isDragging ? 'dragging' : ''}${folder.hidden ? ' hidden-folder' : ''}`}>
    <Grip handleRef={sortable.handleRef} label={`Move ${folder.title}`}/><span className="folder-art" style={folder.image ? {backgroundImage: `url(${folder.image})`} : undefined}/><NameField label={`Name of ${folder.title}`} value={folder.title} onSave={onRename}/>{from}
    <Switch checked={!folder.hidden} label={`Show ${folder.title} in this row`} onChange={on => onHide(!on)}/>
  </li>;
}
export function moved<T>(list: T[], from: number, to: number) {const next = [...list]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next;}
export interface HomeProps {
  /* The Home as it is (`rows`), this level's changes to the Home above (`changes`, data.ts HomeChange) and what changing it sends them
     to; `base`, the Home above put together (the starting Home, for the hub's), against which the hub's own parts are said changed.
     `undo`, with a change that can be undone (a row removed): the toast offers it (ui.tsx, Toast). */
  rows: Row[]; level: Level; changes: HomeChange[]; base: Row[]; onChanges: (changes: HomeChange[], note: string, undo?: () => void) => void;
  /* Each part's pill, as a setting's (ui.tsx, FromPill): `from`, where a part this Home has not changed is from (data.ts, whence), named
     by `scope`. */
  from: (id: string, part?: Part) => Level; scope: Scope;
  tag: (row: Row) => string | undefined; lists?: Pick[];
  /* On a person's own Home: the pill of a row that comes from their own account or watching (pillOf). */
  pill?: (row: Row) => string | undefined;
  /* On a person's own Home: the rows that wait for an account they have not connected, each with what it needs ("Trakt"), and
     the address of their Accounts tab. Add row lists them greyed, with the way to connect. */
  needs?: {id: string; title: string; needs: string}[]; accounts?: string;
  followLabel?: string; onFollow?: () => void; followBody?: string; canAdd?: boolean; canArrange?: boolean; mine?: boolean;
  /* On a person's own page, when they may not add rows: a quiet line where + Add a row would be, saying who can turn it on. */
  addHint?: string;
  /* What people in the hub shared (worker/shared.ts), for the rows of it this Home has, and for Add row to offer: on a person's Home
     everyone's but their own (sharedWith in data.ts), on the hub's or a group's everyone's. */
  shared?: Shared[];
  /* A quiet line for a row that is there and adds nothing now, by its id (data.ts, quietOf). */
  notes?: Record<string, string>;
  /* On a person's own Home: their rows that can't be filled yet, each with why and what fills it (data.ts, waitingRows; learned:D-RW-4). */
  waits?: Record<string, Waiting>;
  /* Whose Home this is, when it is a person's: their own rows' posters show only here. */
  person?: string;
  /* On a person's Home: reads Continue Watching, Next Up and Upcoming from their own server, as the page opens and when the entry is opened (AppRow; learned:D-HM-4). */
  appRows?: () => Promise<AppRowsRead>;
  /* On a real hub: looks a pasted link up, and only what really reaches the player apps is offered. */
  find: (link: string) => Promise<Pick>;
  /* The content limit this Home is seen under, whether MDBList lists can be read for it, and (a person's own Home, in their own
     view only) which suggestions their watching points to. `keyHint`: what to say when picks wait for an MDBList key. */
  limit?: Limit; listsOk?: boolean; because?: Record<string, string>; keyHint?: React.ReactNode;
  /* On a person's own Home: stop a kind of pick, or move it one step down its side's order (`order`, both sides' as saved), from
     the place it filled. On a hub's or a group's, `order` lays out its Right now rows. On a real hub also: when their rows that change on their own last did, their For you today (`forYou`),
     a place asked to change (onPlace: an option, kept or not, a title left out), and their My lists checked now. */
  onMute?: (kind: string) => void; onLess?: (kind: string) => void; order?: string[];
  times?: Times; forYou?: ForYouDetail; onPlace?: (place: string, asked: {use?: string; keep?: boolean; never?: boolean}, note: string) => void; onCheckLists?: () => void;
  // Reads the page again (a place being picked fills in place, without a reload).
  onRefresh?: () => unknown;
  /* Below the hub's: the name of the Home above ("the hub’s Home", "the Family group’s Home"), for its Reset (onFollow). */
  above?: string;
  /* Says a link was copied (a row added by a list's link: its sheet's Copy link). */
  toast: Toast;
}
export function HomeEditor({rows, level, changes, base, onChanges, from, scope, tag, pill, lists = [], needs = [], accounts, followLabel, onFollow, followBody, canAdd = true, canArrange = true, mine = false, addHint, person, appRows, find, limit = 'all', listsOk = true, because = {}, keyHint, onMute, onLess, order = [], times, shared = [], notes = {}, waits = {}, forYou, onPlace, onCheckLists, onRefresh, above, toast}: HomeProps) {
  const [adding, setAdding] = useState(false), [allLists, setAllLists] = useState(false), [link, setLink] = useState(''), [arranging, setArranging] = useState<string | null>(null), [regionPicker, setRegionPicker] = useState<'country' | 'language' | null>(null), [regionChoice, setRegionChoice] = useState(''), [regionQuery, setRegionQuery] = useState('');
  // + Add a row opens its sheet, or a country's or language's after it; once neither is open (closed with Done, × or Escape), focus goes
  // back to the button, as every add's does (learned:D-UI-6).
  const addButton = useRef<HTMLButtonElement>(null), sheetOpen = useRef(false);
  // The rows added since + Add a row was pressed, ticked where they are offered (learned:D-HM-6). Never shrinks while the sheets are
  // open: a row taken off again is no longer ticked (it is no longer added), but Done stays.
  const [addedNow, setAddedNow] = useState<string[]>([]);
  const finish = () => {setAdding(false); setRegionPicker(null); setRegionChoice(''); setRegionQuery('');};
  useEffect(() => {const open = adding || !!regionPicker; if (sheetOpen.current && !open) addButton.current?.focus(); sheetOpen.current = open;}, [adding, regionPicker]);
  // Continue Watching, Next Up and Upcoming: read as the page opens, so the line shows their posters at once, and again each time the
  // entry is opened (one read for the three).
  const [appOpen, setAppOpen] = useState(false), [appRead, setAppRead] = useState<{read?: AppRowsRead; reading: boolean; error?: string}>({reading: false});
  const readApp = () => {
    if (!appRows) return;
    setAppRead(was => ({...was, reading: true, error: undefined}));
    void appRows().then(read => setAppRead({read, reading: false}), (error: Error) => setAppRead(was => ({...was, reading: false, error: error.message})));
  };
  const openApp = () => {setAppOpen(true); readApp();};
  useEffect(readApp, [person]);
  const on = rows.filter(row => row.on);
  /* A part of a row changed here. On the hub's Home a value the same as the starting Home's is not kept: as a setting at the hub, it is
     only changed while it differs (settings.tsx, fromDefault). */
  const set = (id: string, change: (was: HomeChange) => HomeChange, note: string) => onChanges(put(changes, id, was => level === 'hub' ? startless(id, change(was)) : change(was)), note);
  const startless = (id: string, change: HomeChange): HomeChange => {
    const was = base.find(row => row.id === id), covers = was && foldersOf(was), same = (folder: FolderChange) => covers?.find(item => item.id === folder.id);
    if (!was || change.added) return change;
    return {...change, on: change.on === was.on ? undefined : change.on, title: change.title === was.title ? undefined : change.title, shuffle: change.shuffle === !!was.shuffle ? undefined : change.shuffle,
      folders: change.folders?.flatMap(folder => {const next = kept({...folder, title: folder.title === same(folder)?.title ? undefined : folder.title, hidden: folder.hidden === !!same(folder)?.hidden ? undefined : folder.hidden}); return next ? [next] : [];})};
  };
  const entry = (id: string) => changes.find(change => change.id === id);
  // This level's changes as they are now, for an Undo pressed after the page has moved on.
  const latest = useRef(changes); latest.current = changes;
  // Following the Home above again throws work away: it asks first. Removing a row does not ask: its toast has Undo.
  const [following, setFollowing] = useState(false), [placeOpen, setPlaceOpen] = useState<string | null>(null);
  const place = rows.find(row => row.id === placeOpen), placeKind = FOR_YOU_KINDS.find(item => item.id === place?.pick), now = place && forYou?.places[place.id];
  const reason = place ? whyOf(now ?? {key: '', kind: place.pick ?? 'popular', name: place.title}, mine) : '';
  // The day's other options, best first by the order as it is now (data.ts, scoreOf), never one on another of their places, those good
  // enough first; and the kinds with nothing today.
  const by = orderOf(order), options = (forYou?.options ?? []).filter(option => !Object.values(forYou?.places ?? {}).some(pick => pick.key === option.key)).map(option => scoreOf(option, by))
    .sort((a, b) => Number(clears(b)) - Number(clears(a)) || b.score - a.score).slice(0, 5), none = Object.entries(forYou?.none ?? {});
  const closing = (place: string, asked: {use?: string; keep?: boolean; never?: boolean}, note: string) => {setPlaceOpen(null); onPlace?.(place, asked, note);};
  const apps = mine ? 'Your apps have it in a few minutes.' : 'Their apps have it in a few minutes.';
  // One more pick place, new, at the top (one switched off stays in its place in the list, to switch on there): added here.
  const withOne = (): HomeChange[] => {const row = {...nextPlace(rows), origin: level}; return [...changes, {id: row.id, added: row, after: null}];};
  // On a person's own Home, what a place with nothing in it says: being picked (a change of theirs waits on it, or the hub has yet to
  // see it, just added: when it is ready by), nothing good enough today (it was there at their last pick), or ready soon. undefined
  // for any other row.
  const emptyHere = (row: Row) => level === 'own' && row.on && !isPlace(row.id) && !!times?.empty?.includes(row.id);
  const picking = level === 'own' ? times?.picking : undefined, beingPicked = (row: Row) => !!picking && (!!picking.due || !picking.places.includes(row.id));
  const placeWait = (row: Row): Waiting | undefined => {
    if (level !== 'own' || !times || row.pick || !isPlace(row.id)) return undefined;
    const said = beingPicked(row) ? pickingWords(picking!) : !forYou || picking && !picking.places.includes(row.id) ? SOON : '';
    return said ? {line: said, said} : noPick(mine, times);
  };
  /* One rule for every row on a person's own Home with nothing for them right now (data.ts, waitingRows; learned:D-RW-4): on none of their
     apps, here in its place, dimmed, its line saying why and what fills it, the same as a sentence in its sheet. A row that can't be
     filled yet (waits), one the hub found empty (emptyHere), a daily row with no pick yet or today (placeWait). Only while it is on:
     one switched off is on none of their apps for that reason, and says what it is. */
  const waitOf = (row: Row): Waiting | undefined => level !== 'own' ? undefined : isPlace(row.id) ? placeWait(row) : !row.on ? undefined : waits[row.id] ?? (emptyHere(row) ? emptyWait(mine) : undefined);
  // While a change of theirs is being picked, the page is read again at the time it is ready by, then every minute until it is filled
  // (the hub says so), so the row swaps to its pick where it is. Never while the page is hidden: it is read on coming back (App.tsx).
  const due = !!picking?.due, dueAt = useRef(0); dueAt.current = picking?.at ?? 0;
  useEffect(() => {
    if (!due || !onRefresh) return;
    let timer = 0; const look = () => {if (!document.hidden) void onRefresh(); timer = window.setTimeout(look, AGAIN_EVERY);};
    timer = window.setTimeout(look, Math.max(1000, dueAt.current * 1000 - Date.now())); return () => window.clearTimeout(timer);
  }, [due, onRefresh]);
  /* What a row of lists is made of, before this Home arranges it: someone's shared lists, the person's own lists, or a suggested
     row's parts. A single list as a row of its own is a row of titles, not of lists: none. */
  const listsOf = (row: Row): Folder[] | undefined => {
    if (isShared(row.id)) return shared.filter(share => share.id === row.id).flatMap(share => share.lists).map(list => ({id: list.id, title: list.title, image: list.cover || ''}));
    if (isShelf(row.id)) return times?.tiles?.filter(tile => !!tile.liked === (row.id === LIKED_ROW));
    const parts = suggestionOf(row.id)?.parts ?? [];
    return parts.length > 1 ? parts.map(({title, part, cover}) => ({id: partId(part), title, image: cover ?? ''})) : undefined;
  };
  // A folder's place, name or switch changed here (data.ts, FolderChange).
  const folderSet = (row: Row, key: string, change: (was: FolderChange) => FolderChange, note: string) => set(row.id, was => ({...was, folders: put(was.folders ?? [], key, change)}), note);
  // Added at the top, this Home's own.
  function add(item: Pick) {
    if (rows.some(row => row.id === item.id)) return;
    // The sheet stays open for the next pick (learned:D-HM-6): the row is ticked where it is offered, and the toast says it was added.
    onChanges([...changes.filter(change => change.id !== item.id), {id: item.id, added: {...item, origin: level, on: true}, after: null}], `Added “${item.title}”`); setAddedNow(was => [...was, item.id]);
  }
  // A person's own lists are offered to them alone, on their own Home: never on a hub or group Home, nor to their manager.
  const theirs = mine ? lists : [], picked = suggestedFor(id => rows.some(row => row.id === id), limit, listsOk, new Date(), level === 'own' ? because : {});
  /* Remove, in a row's sheet and on its pill ("Added · remove"), for a row added at this level only (a pick place added from Add row
     too, never the ones every Home starts with): it leaves the list, with what was set for it, and Add row offers it again as new. Any
     placed right after it goes after the row before it. Undo, on its toast, puts it back as it was, where it was. A built-in row, or
     one from the Home above, has only its switch (learned:D-HM-3). */
  const removable = (row: Row) => canArrange && !!entry(row.id)?.added;
  const drop = (row: Row) => {
    const at = rows.findIndex(item => item.id === row.id), before = at > 0 ? rows[at - 1].id : null, was = entry(row.id)!, name = placeName(row);
    setArranging(null); setPlaceOpen(null);
    onChanges(changes.filter(item => item.id !== row.id).map(item => item.after === row.id ? {...item, after: before} : item), `Removed “${name}”.`, () => {
      const now = latest.current;
      if (!now.some(item => item.id === row.id)) onChanges([...now, was], `“${name}” is back`);
    });
  };
  /* The pills (learned:D-HM-1): a row's on its line, for all of it; in its sheet, its name's, its Shuffle's and each folder's. Changed
     here: "Changed · reset", and reset makes it follow the Home above again; else the name of whose it follows (at the hub, nothing
     while it is as it starts). A row added here: "Added · remove". Nothing for someone who may not arrange this Home. */
  const whose = (id: string, part?: Part) => from(id, part) === 'group' ? scope.names.group : scope.names.hub;
  const reset = (row: Row, part: Part | undefined, note: string) => {
    const name = placeName(row), now = level === 'hub' ? 'is as it starts again' : `follows ${whose(row.id, part)} again`;
    onChanges(part === undefined ? changes.filter(change => change.id !== row.id) : put(changes, row.id, was => typeof part === 'string' ? {...was, [part]: undefined} : {...was, folders: (was.folders ?? []).filter(folder => folder.id !== part.folder)}), `${note || `“${name}”`} ${now}`);
  };
  const partPill = (row: Row, part?: Part, note = '') => {
    const own = entry(row.id), here = sets(own, part), title = typeof part === 'object' ? note : part === 'title' ? 'Name' : part === 'shuffle' ? 'Shuffle' : placeName(row);
    if (!canArrange || own?.added && part !== undefined) return null;
    if (own?.added) return <button type="button" className="from own" aria-label={`Remove ${placeName(row)}`} onClick={() => drop(row)}>Added · remove</button>;
    return <FromPill title={title} from={here ? level : from(row.id, part)} scope={scope} changed={here} onReset={() => reset(row, part, typeof part === 'object' ? `“${note}”` : part ? `${title} of “${placeName(row)}”` : '')}/>;
  };
  const removal = (row: Row) => removable(row) && <div className="remove-row"><button type="button" className="ghost risky remove" onClick={() => drop(row)}>Remove</button><p className="muted small">Just want it hidden? Use its switch instead.</p></div>;
  const nows = nowsOf(rows, level, person, order), strip = (row: Row) => nows?.[row.id]?.now?.posters.length ? <div className="strip"><Posters seed={goingArt(nows[row.id].now!.key)} person={person}/></div> : !placeHeld(row, level) && !emptyOf(row, limit, listsOf(row)) && <div className="strip"><RowArt row={row} limit={limit} lists={listsOf(row)} person={person} all/></div>;
  const folder = rows.find(row => row.id === arranging), inside = folder && foldersOf(folder, listsOf(folder)), placesOn = rows.filter(row => isPlace(row.id) && row.on).length;
  // Each pick place on Home by its number, as Kinds of pick says which kind fills which (settings.tsx, ForYouEditor).
  const numbered = on.filter(row => isPlace(row.id)).map(row => row.id);
  // Everything at once: a quiet link in the header, only while this Home has a change of its own (asked first).
  const resetLabel = !onFollow || !anyChange(changes) ? undefined : above ? `Reset to ${above}` : followLabel;
  // Under a content limit the rows for children come first, open; without one they wait folded at the end.
  const sections = [...SECTIONS].sort((a, b) => limit === 'all' ? 0 : Number(b.id === 'children') - Number(a.id === 'children'))
    .map(section => ({...section, items: picked.picks.filter(item => item.section === section.id)}))
    .filter(section => section.id === 'regions' || section.items.length);
  const regionMatches = regionPicker && !regionChoice ? (regionPicker === 'country' ? COUNTRIES : SPOKEN_LANGUAGES).filter(item => !regionQuery.trim() || item.name.toLowerCase().includes(regionQuery.trim().toLowerCase()) || item.code.toLowerCase() === regionQuery.trim().toLowerCase()) : [];
  const regionRows = regionPicker && regionChoice ? regionSuggestions('', listsOk, limit, `${regionPicker}:${regionChoice}`) : [];
  const regionName = regionPicker && regionChoice ? (regionPicker === 'country' ? COUNTRIES : SPOKEN_LANGUAGES).find(item => item.code.toLowerCase() === regionChoice.toLowerCase())?.name ?? regionChoice : '';
  // Add row is for rows not on this Home's list at all. One already there, on or off, stays where it is in Add row, dimmed, saying
  // so (a switched-off one is switched on in the list). Groups never shift. One added since the sheet opened is ticked instead, and
  // pressed again it comes off, as its "Added · remove" does (learned:D-HM-6).
  const offered = (item: Pick, title: React.ReactNode, note: string, key = item.id) => {
    const row = rows.find(each => each.id === item.id || suggestionOf(each.id)?.id === item.id), ticked = !!row && addedNow.includes(row.id) && removable(row), at = row && !ticked && (row.on ? 'On Home' : OFF_HERE);
    return <li key={key}><button type="button" className={ticked ? 'added' : undefined} disabled={!!at} aria-pressed={ticked} onClick={() => ticked ? drop(row) : add(item)}>
      <span><strong>{ticked && <span className="tick" aria-hidden="true">✓ </span>}{title}</strong><small>{ticked ? 'Added · remove' : at || note}</small></span></button></li>;
  };
  // An account-driven row (the two rows of their Trakt lists) says what it is instead of its kind (aboutRow, data.ts).
  const choice = (item: Pick, note: string) => {
    const about = aboutRow(item, mine, limit), own = level === 'own' ? pillOf(item, mine) : undefined;
    return offered({id: item.id, title: item.title, kind: item.kind, source: item.source}, <>{item.title}{own && <em className="tag own">{own}</em>}</>, about || note);
  };
  return <section>
    <div className="section-head"><div><h2>Home</h2><p className="muted">{mine ? 'What you see first when you open your apps.' : level === 'own' ? 'What they see first when they open their apps.' : 'The Home everyone here starts with.'}{canArrange ? ' Drag to reorder.' : ''}{resetLabel && <> <button type="button" className="link quiet" onClick={() => setFollowing(true)}>{resetLabel}</button></>}</p></div></div>
    {following && onFollow && <Confirm title={`${followLabel}?`} body={followBody ?? 'This Home’s own changes are dropped: the places, which rows are on, rows added here, new names, Shuffle and folders. It shows the Home above it again, and follows its changes from then on.'} action={followLabel ?? 'Follow again'} onYes={() => {setFollowing(false); onFollow();}} onClose={() => setFollowing(false)}/>}
    {/* The list's add (learned:D-UI-6), above the rows, where what it adds lands: every row added goes to the top (add, above). Its sheet
        is a list to pick from, each pick an add, so it is AddRow's button alone. Where they may not add rows, a quiet line in its place
        says who can turn it on. */}
    {canAdd ? <AddButton ref={addButton} sheet label="Add a row" onClick={() => {setAllLists(false); setAddedNow([]); setAdding(true);}}/> : addHint && <p className="muted small add-hint">{addHint}</p>}
    <DragDropProvider onDragEnd={event => {
      if (event.canceled || !canArrange || !isSortableOperation(event.operation) || !event.operation.source) return;
      // Rows switched off are dragged like the rest: the order can be planned before they are on. Only the row dragged is placed here,
      // right after the row now before it (data.ts, HomeChange `after`).
      const at = rows.findIndex(row => row.id === String(event.operation.source!.id)), to = event.operation.source.index;
      if (at >= 0 && at !== to) {const next = moved(rows, at, to); onChanges(placedAfter(changes, rows[at].id, to ? next[to - 1].id : null, at ? rows[at - 1].id : null), 'Order saved');}
    }}>
      <ol className="rows">{appRows ? <AppRow posters={APP_LISTS.flatMap(({id}) => appRead.read?.[id] ?? []).slice(0, 3).map(item => item.poster ?? '')} onOpen={openApp}/> : <FirstRow/>}{rows.map(row => <RowCard key={row.id} row={row} index={rows.indexOf(row)} tag={tag(row)} pill={pill?.(row)} locked={!canArrange} later={placeHeld(row, level)} held={nows?.[row.id]} person={person} limit={limit} times={times} lists={listsOf(row)} kept={!!forYou?.places[row.id]?.keep} reason={forYou?.places[row.id] ? reasonOf(forYou.places[row.id], mine) : ''} waiting={waitOf(row)?.line ?? notes[row.id]} waits={row.on && !!waitOf(row)} from={partPill(row)} place={numbered.indexOf(row.id) + 1 || undefined}
        onToggle={() => set(row.id, was => ({...was, on: !row.on}), row.on ? `“${placeName(row)}” is off Home` : `“${placeName(row)}” is on Home`)}
        onOpen={() => isPlace(row.id) && canArrange && row.pick && (onMute || onPlace) ? setPlaceOpen(row.id) : setArranging(row.id)}/>)}</ol>
    </DragDropProvider>
    {!on.length && <p className="empty">Nothing else on Home yet.{canArrange && rows.length ? ' Switch a row on to show it.' : canAdd ? ' Add a row to show one.' : ''}</p>}
    {appOpen && <AppSheet mine={mine} read={appRead.read} reading={appRead.reading} error={appRead.error} onClose={() => setAppOpen(false)}/>}
    {/* Open until Done, × or Escape: several rows can be added in one go (learned:D-HM-6). */}
    {adding && <Sheet title="Add a row" done={!!addedNow.length} onClose={finish}>
      {/* A daily row first. Never "On Home" or ticked like the rest: each tap adds one more, at the top, its count saying so. */}
      <ul className="picks compact quick-rows" aria-label="Daily rows"><li><button type="button" onClick={() => {
        const when = picking ? pickingWords(picking) : '', next = withOne();
        onChanges(next, `Added a daily row${when ? `. ${when}` : ''}`); setAddedNow(was => [...was, next[next.length - 1].id]);
      }}><span><strong>{placesOn ? 'Another daily row' : 'A daily row'}</strong><small>{mine ? 'The best of what’s picked for you each day, from what you watch and what’s going on in film. Empty on a day with nothing good enough' : 'The best of what’s picked for each person each day, from what they watch and what’s going on in film. Empty on a day with nothing good enough'}{placesOn ? ` · ${placesOn} on Home` : ''}</small></span></button></li></ul>
      {/* A list by its link, read by the hub (worker/api.ts, the lists route), which says what is wrong with one it can't add. Added, the
          field closes back to its button, as every add's form does (learned:D-UI-6), the sheet staying open (learned:D-HM-6). */}
      <AddRow label="Add a list by link" hint="The link of a public list on Trakt, Letterboxd, MDBList or TMDB." submit="Add" busyLabel="Checking…" ready={!!link.trim()} onClose={() => setLink('')}
        onAdd={() => find(link.trim()).then(item => {if (rows.some(row => row.id === item.id)) throw new Error('That list is on this Home already.'); add(item);})}>
        <input aria-label="Link to a list" value={link} onChange={event => setLink(event.target.value)} placeholder="Trakt, Letterboxd, MDBList, TMDB…" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="url"/>
      </AddRow>
      {!!theirs.length && <><h3 className="sheet-sub">Your lists</h3>
        {/* The first five, the rest a tap away: someone with many lists still sees the ready-made rows without a long scroll. */}
        <ul className="picks compact">{(allLists ? theirs : theirs.slice(0, 5)).map(item => choice(item, pillOf(item, mine) ? item.kind.replace(/^List · /, '') : `${item.source.split(' · ')[0]} · ${item.kind.replace(/^List · /, '')}`))}</ul>
          {theirs.length > 5 && !allLists && <button type="button" className="link more" onClick={() => setAllLists(true)}>Show all {theirs.length}</button>}</>}
      {/* Lists others in the hub shared, by who shared them: all of theirs as one row, or any list as a row of its own. */}
      {shared.some(share => share.by !== person) && <><h3 className="sheet-sub">Shared in this hub</h3>
        {shared.filter(share => share.by !== person).map(share => {
          const item = (row: Row, title: string, note: string) => offered(row, title, note);
          return <div key={share.id} className="pick-section"><h4>{share.from}</h4><ul className="picks compact">{item(sharedRow(share), `All of ${share.from}’s lists, as a collection`, `${share.lists.length} ${share.lists.length === 1 ? 'list' : 'lists'}, a folder for each`)}
            {share.lists.map(list => item(sharedListRow(share, list), list.title, 'List, as a row of its own'))}</ul></div>;
        })}</>}
      {/* Rows an account would add: not to be picked yet, so greyed, each saying what it needs and where to connect it. */}
      {!!needs.length && accounts && <><h3 className="sheet-sub">With an account</h3>
        <ul className="picks compact">{needs.map(item => <li key={item.id} className="needs"><span><strong>{item.title}</strong><small>{aboutRow({id: item.id, source: item.needs}, mine)} Needs {item.needs}.</small></span><a className="link" href={accounts} aria-label={`Connect ${item.needs}, for ${item.title}`}>Connect</a></li>)}</ul></>}
      {!!sections.length && <h3 className="sheet-sub">Ready-made rows</h3>}
      {sections.map(section => {
        const note = (item: Suggestion) => because[item.id] && level === 'own' ? `Because you watched or saved ${because[item.id]}` : item.kind === 'Series' ? 'Shows' : item.kind.replace(/^Collection · /, '');
        const items = <ul className="picks compact">{section.items.map(item => choice(item, note(item)))}</ul>;
        if (section.id === 'regions') return <div key={section.id} className="pick-section regions-picker">
          <h4>{section.title}</h4>
          <ul className="picks compact">
            <li><button type="button" onClick={() => {setRegionPicker('country'); setRegionChoice(''); setRegionQuery(''); setAdding(false);}}><span><strong>Country</strong><small>Movies and shows from a country</small></span></button></li>
            <li><button type="button" onClick={() => {setRegionPicker('language'); setRegionChoice(''); setRegionQuery(''); setAdding(false);}}><span><strong>Language</strong><small>Movies and shows in a language</small></span></button></li>
          </ul>
        </div>;
        return section.id === 'children' ? <details key={section.id} className="pick-section" open={limit !== 'all'}><summary>{section.title} <span className="count">{section.items.length}</span></summary>{items}</details>
          : <div key={section.id} className="pick-section"><h4>{section.title}</h4>{items}</div>;
      })}
      <div className="muted small foot">
        {!!picked.locked && <p>{picked.locked} more ready-made {picked.locked === 1 ? 'row reads' : 'rows read'} MDBList lists, so {picked.locked === 1 ? 'it shows' : 'they show'} once there’s an MDBList key. {keyHint}</p>}
        {limit !== 'all' && <p>Rows that do not suit this content limit are left out.</p>}
        {level === 'own' && !mine && <p>Their own Trakt and MDBList lists stay private, so only they can add those, from their own page.</p>}
      </div>
    </Sheet>}
    {/* × goes back to Add a row; once a row was added, Done finishes, closing both (learned:D-HM-6). */}
    {regionPicker && <Sheet title={regionPicker === 'country' ? 'Choose a country' : 'Choose a language'} done={!!addedNow.length} onClose={addedNow.length ? finish : () => {setRegionPicker(null); setRegionChoice(''); setRegionQuery(''); setAdding(true);}}>
      {!regionChoice ? <>
        <input className="region-query" aria-label={`Search ${regionPicker === 'country' ? 'countries' : 'languages'}`} placeholder={`Search ${regionPicker === 'country' ? 'countries' : 'languages'}`} value={regionQuery} autoComplete="off" onChange={event => setRegionQuery(event.target.value)}/>
        <ul className="picks compact region-list">
          {regionMatches.map(item => <li key={item.code}><button type="button" onClick={() => {setRegionChoice(item.code); setRegionQuery('');}}><span><strong>{item.name}</strong><small>{item.code}</small></span></button></li>)}
        </ul>
        {!regionMatches.length && <p className="muted small">No {regionPicker === 'country' ? 'countries' : 'languages'} match “{regionQuery.trim()}”.</p>}
      </> : <>
        <button type="button" className="link back-region" onClick={() => {setRegionChoice(''); setRegionQuery('');}}>Back to {regionPicker === 'country' ? 'countries' : 'languages'}</button>
        <h3 className="sheet-sub">{regionName}</h3>
        <ul className="picks compact">{regionRows.map(item => choice(item, item.kind === 'Series' ? 'Shows' : item.kind.replace(/^Collection · /, '')))}</ul>
        {!regionRows.length && <p className="muted small">Nothing is offered for {regionName} under this content limit.</p>}
      </>}
    </Sheet>}
    {folder && <Sheet title={folder.title} onClose={() => setArranging(null)}>
      {/* The name shown on Home and in the apps; what fills the row stays the same. */}
      {/* What the row is and how it is put together, for the rows that follow a person's accounts (aboutRow, data.ts). */}
      {strip(folder)}
      {(held => held?.now ? <div className="sheet-lead story"><p>This row takes one of each person’s best recommendations of the day. Of what’s going on in film, {held.now.each ? <>now it’s “{held.now.name}”, where each person watches.</> : <>now it’s “{held.now.name}”.</>}</p>{!held.now.each && whyOf(held.now, false) && <p className="muted">{whyOf(held.now, false)}</p>}
          <p className="muted">Someone’s own picks can come first: a release on their watchlist, a series they’ve seen some of, what they watched lately. Their own content limit and kinds of pick count.</p></div>
        : held ? <p className="muted sheet-lead">{heldLine(held)}.</p> : null)(nows?.[folder.id]) ?? (aboutRow(folder, mine, limit) ? <p className="muted sheet-lead about-row">{aboutRow(folder, mine, limit)}</p>
        : <p className="muted sheet-lead">{placeHeld(folder, level) || isPlace(folder.id) ? placeWait(folder)?.said ?? laterOf(folder) : lineOf(folder, limit, pill?.(folder))}</p>)}
      {(wait => wait && !isPlace(folder.id) && <p className="muted sheet-lead waits-said">{wait.said}{wait.connect && accounts && <> <a className="link" href={accounts} aria-label={`Connect ${wait.connect}, for ${folder.title}`}>Connect</a></>}</p>)(waitOf(folder))}
      {canArrange && !isPlace(folder.id) && <><h3 className="sheet-sub first">Name{partPill(folder, 'title')}</h3><NameField label="Name of this row" value={folder.title} onSave={title => set(folder.id, was => ({...was, title}), `Renamed to “${title}”`)}/></>}
      {/* A row added by a list's link (learned:D-RW-5): the list's page, to open or pass on, for whoever sees the row. Public lists only, so
          anyone with the link can open it, and paste it into Add a list by link on any Home. */}
      {folder.link && <><h3 className={`sheet-sub${canArrange ? '' : ' first'}`}>Link</h3><p className="muted sheet-lead">This row is a list on {folder.source}. Anyone with the link can open it, or add it to a Home with Add a list by link.</p>
        <div className="link-actions"><a className="link" href={folder.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${folder.title} on ${folder.source}`}>Open</a>
          <button type="button" className="ghost small" onClick={() => copyText(folder.link!, toast, 'Link copied')}>Copy link</button></div></>}
      {/* Checked once a day; a list added or renamed since can be brought in at once. */}
      {canArrange && isShelf(folder.id) && onCheckLists && <><h3 className="sheet-sub">Lists</h3><p className="sheet-lead">Checked once a day for lists added, removed or renamed on {['MDBList', 'Trakt and MDBList'].find(name => name === folder.source.split(' · ')[0]) ?? 'Trakt'}.</p>
        <button type="button" className="ghost" onClick={() => {setArranging(null); onCheckLists();}}>{mine ? 'Check my lists now' : 'Check their lists now'}</button></>}
      {canArrange && !!inside?.length && !isSharedList(folder.id) && <><h3 className="sheet-sub">Folders</h3><p className="muted sheet-lead">Drag to choose what comes first. Tap a name to change it here. Switch one off to hide it. Inside a folder, titles {folder.shuffle ? 'come shuffled' : 'keep the list’s own order'}.{isShelf(folder.id) || isShared(folder.id) ? ' A new list comes last.' : ''}</p>
      <DragDropProvider onDragEnd={event => {
        if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
        // As rows are: only the folder dragged is placed here, right after the one now before it.
        const at = inside.findIndex(item => item.id === String(event.operation.source!.id)), to = event.operation.source.index;
        if (at >= 0 && at !== to) {const next = moved(inside, at, to); set(folder.id, was => ({...was, folders: placedAfter(was.folders ?? [], inside[at].id, to ? next[to - 1].id : null, at ? inside[at - 1].id : null)}), 'Order saved');}
      }}><ol className="folders">{inside.map((item, index) => <FolderItem key={item.id} folder={item} index={index} from={partPill(folder, {folder: item.id}, item.title)} onRename={title => folderSet(folder, item.id, was => ({...was, title}), 'Renamed')}
        onHide={hidden => folderSet(folder, item.id, was => ({...was, hidden}), hidden ? `“${item.title}” is hidden` : `“${item.title}” is shown`)}/>)}</ol></DragDropProvider></>}
      {canArrange && <ShuffleRow row={folder} from={partPill(folder, 'shuffle')} onChange={shuffle => set(folder.id, was => ({...was, shuffle}), shuffle ? `“${placeName(folder)}” is shuffled` : `“${placeName(folder)}” is in its own order`)}/>}
      {removal(folder)}
    </Sheet>}
    {/* Their year in review, held in this place from 26 Dec to 10 Jan (worker/foryou.ts, stayOf; learned:D-YR-1): what it is, and taking it
        off Home (its title left out, as any pick's; it can come back from the kinds of pick, below the rows). */}
    {place && now?.kind === REVIEW_KIND && <Sheet title={PLACE_SHOWN.title} onClose={() => setPlaceOpen(null)}>
      {strip(place)}
      <div className="sheet-lead story">
        <p>Until 10 Jan this row holds “{place.title}”: the ten titles that made {mine ? 'your' : 'their'} year, in order. The rest of {mine ? 'your' : 'their'} daily rows are picked as usual.</p>
        <p className="muted">The whole year is on {mine ? 'your' : 'their'} Activity.</p>
        {onPlace && now.seed && <button type="button" className="ghost" onClick={() => closing(place.id, {never: true}, `“${place.title}” is off Home. ${apps}`)}>Take it off Home</button>}
      </div>
      {canArrange && <ShuffleRow row={place} from={partPill(place, 'shuffle')} onChange={shuffle => set(place.id, was => ({...was, shuffle}), shuffle ? 'This row is shuffled' : 'This row is in its own order')}/>}
    </Sheet>}
    {place && now?.kind !== REVIEW_KIND && <Sheet title={PLACE_SHOWN.title} onClose={() => setPlaceOpen(null)}>
      {strip(place)}
      {/* Top to bottom: what the row does and holds today, why, when it picks again or that it is kept (and keeping it), what else
          there is today, what there isn't and why, and less like it. */}
      <div className="sheet-lead story">
        <p>This row takes one of the day’s best recommendations for {mine ? 'you' : 'them'}, from what {mine ? 'you' : 'they'} watch and what’s going on in film. Today it’s “{place.title}”{now && reasonOf(now, mine) ? `: ${reasonOf(now, mine)}` : ''}.</p>
        {reason && <p className="muted">{reason}</p>}
        <p className="muted">{now?.keep ? `Kept: it stays “${place.title}” until you let it change.` : againOf(mine, times)}</p>
        {/* Kept, the place holds this pick at the daily pick until let go; a kind switched off or a content limit still lets it go. */}
        {onPlace && <button type="button" className="ghost" onClick={() => closing(place.id, {keep: !now?.keep}, now?.keep ? 'It changes again from the next daily pick.' : 'Kept. It stays until you let it change.')}>{now?.keep ? 'Let it change again' : `Keep “${place.title}”`}</button>}
      </div>
      {onPlace && <><h3 className="sheet-sub">Today’s other options</h3>
        {/* Already worked out at the day's pick, best first: one goes in at once, as often as wanted, good enough or not. */}
        {options.length ? <ul className="picks compact options">{options.map(option => {
          // The kind, unless the name says it already ("Because you watched …", "Because … is on your watchlist", "Top 10 …"), then why,
          // and whether it was good enough to be picked by itself.
          const line = [option.kind === 'popular' || option.name.startsWith(kindTitle(option.kind)) || /^Because /.test(option.name) ? '' : kindTitle(option.kind), reasonOf(option, mine), option.parts && !clears(option) ? 'not picked by itself today' : ''].filter(Boolean).join(' · ');
          return <li key={option.key}><button type="button" onClick={() => closing(place.id, {use: option.key}, `“${option.name}” is on this row now. ${apps}`)}><span><strong>{option.name}</strong>{line && <small>{line}</small>}</span></button></li>;
        })}</ul> : <p className="muted small">Nothing else to choose from today.</p>}
        {!!none.length && <details className="none"><summary>Not available today <span className="count">{none.length}</span></summary>
          <ul>{none.map(([kind, code]) => <li key={kind}><strong>{kindTitle(kind)}</strong><small>{noneOf(kind, code, mine)}</small></li>)}</ul></details>}</>}
      {(placeKind && (onLess || onMute) || now?.seed) && <><h3 className="sheet-sub">Less like this</h3>
        <div className="sheet-actions">
          {now?.seed && onPlace && <button type="button" className="ghost" onClick={() => closing(place.id, {never: true}, `Nothing more from “${now.why?.title ?? place.title}”. ${apps}`)}>Not from {now.why?.title ?? 'this title'} again</button>}
          {/* One step down the order of kinds; at the bottom already, it can only be switched off. */}
          {placeKind && (by.indexOf(placeKind.id) < by.length - 1 && onLess ? <button type="button" className="ghost" onClick={() => {setPlaceOpen(null); onLess(placeKind.id);}}>Less “{placeKind.title}”</button>
            : onMute && <button type="button" className="ghost" onClick={() => {setPlaceOpen(null); onMute(placeKind.id);}}>Don’t pick “{placeKind.title}”</button>)}
        </div></>}
      {canArrange && <ShuffleRow row={place} from={partPill(place, 'shuffle')} onChange={shuffle => set(place.id, was => ({...was, shuffle}), shuffle ? 'This row is shuffled' : 'This row is in its own order')}/>}
      <p className="muted small note">The kinds of pick and their order are under Kinds of pick, below the rows.</p>
      {removal(place)}
    </Sheet>}
  </section>;
}

/* Shuffle, in a row's sheet (learned:D-RW-2): any row, the stored `shuffle` and inherited as the rest of it, a switch with one line of
   how (data.ts, shuffleSaid). */
function ShuffleRow({row, from, onChange}: {row: Row; from?: React.ReactNode; onChange: (shuffle: boolean) => void}) {
  return <div className="show-row"><span>{from ? <span className="name-line"><strong>Shuffle</strong>{from}</span> : <strong>Shuffle</strong>}<small className="muted">{shuffleSaid(row.id)}</small></span><Switch checked={!!row.shuffle} label={`Shuffle ${placeName(row)}`} onChange={onChange}/></div>;
}

/* The order groups are listed in, by dragging. */
function GroupLine({id, name, index}: {id: string; name: string; index: number}) {
  const sortable = useSortable({id, index});
  return <li ref={sortable.ref} className={sortable.isDragging ? 'dragging' : ''}><Grip handleRef={sortable.handleRef} label={`Move ${name}`}/><span>{name}</span></li>;
}
export function GroupOrder({groups, onChange}: {groups: {id: string; name: string}[]; onChange: (from: number, to: number) => void}) {
  return <DragDropProvider onDragEnd={event => {
    if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
    const from = groups.findIndex(group => group.id === String(event.operation.source!.id)), to = event.operation.source.index;
    if (from >= 0 && from !== to) onChange(from, to);
  }}><ol className="group-order">{groups.map((group, index) => <GroupLine key={group.id} id={group.id} name={group.name} index={index}/>)}</ol></DragDropProvider>;
}
