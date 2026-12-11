import {useEffect, useRef, useState} from 'react';
import type React from 'react';
import {DragDropProvider} from '@dnd-kit/react';
import {isSortableOperation, useSortable} from '@dnd-kit/react/sortable';
import {FOR_YOU_KINDS, PICK_MARGIN, PLACE_SHOWN, SECTIONS, TRAKT_IDS, aboutRow, addFrom, arrange, clears, defaultRows, differences, folderFits, isPlace, isShared, isSharedList, nextPlace, orderOf, partId, pillOf, reasonOf, runAfter, said as andOf, scoreOf, sharedListRow, sharedRow, shuffleSaid, sourceShown, suggestedFor, suggestionOf, tilesOf} from './data';
import type {Differences, ForYouDetail, Level, Limit, Picking, Row, Shared, Shown} from './data';
import {Art, Confirm, Covers, NameField, Posters, Segments, Sheet, Switch, goingArt, goingOf} from './ui';
import type {Said} from './ui';

type Pick = {id: string; title: string; kind: string; source: string};
export function Grip({handleRef, label}: {handleRef: (element: Element | null) => void; label: string}) {
  return <button type="button" ref={handleRef} className="grip" aria-label={label}><i/><i/><i/></button>;
}
// On a hub or group Home, a person's own row is a place kept for it: it fills for each person from their own accounts.
const LATER: Record<string, string> = {
  'recently-watched': 'Fills for each person from Trakt, MDBList or what they watch in their apps',
  'watchlist': 'Appears once someone connects Trakt or MDBList. With both, it is one list',
  'recommended-movies': 'Fills for each person from what they watch, and from Trakt', 'recommended-series': 'Fills for each person from what they watch, and from Trakt',
  // Up Next reaches only those whose app's own Next Up can't cover it (data.ts, nextFor).
  'up-next': 'Shown only to people whose Trakt sync is off', 'new-for-you': 'Fills for each person from Trakt, or from what they watch in their apps and their watchlist',
};
// On a hub or group Home a pick place is kept for each person too: what fills it is picked for them every day.
const laterOf = (row: Row) => isPlace(row.id) ? `${PLACE_SHOWN.title} · ${EACH}` : LATER[row.id] ?? `${row.source} · Appears once someone connects Trakt`;
const EACH = 'Each person’s best pick of the day, from what they watch and what’s going on in film';
/* On a real person's Home, when their rows that change on their own last did and next will: the UTC hour the day's For you
   picking starts, when they were last picked for, and when their My lists row was last worked out (0 while it waits to be
   again). Unix seconds. `picking`: a change of theirs being picked, or when one made now would be (worker/foryou.ts, pickingOf). */
export interface Times {hour: number; pickedAt?: number; shelfAt?: number; tiles?: {id: string; title: string; image: string; liked?: boolean}[]; picking?: Picking}
// The two rows of a person's own lists, from Trakt, MDBList or both: the ones they made, and the ones they liked (shelf.ts on the Worker).
const DAY_MS = 86_400_000, LIKED_ROW = 'trakt-liked-lists', isShelf = (id: string) => id === 'trakt-lists' || id === LIKED_ROW;
// A day in the viewer's own words, and a time with its day when that is not today ("yesterday at 6:04 AM").
const dayOf = (ms: number) => {const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY_MS); return days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});};
const clockOf = (ms: number) => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), atOf = (ms: number) => `${dayOf(ms) === 'today' ? '' : `${dayOf(ms)} `}at ${clockOf(ms)}`;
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
  return {because: `Nothing new to suggest from ${mine ? 'your' : 'their'} latest watching`, series: 'No movie series with more to watch', pickup: 'Nothing left partway in the last year', crew: 'No director with enough left to watch',
    genres: 'No genre stands out yet', different: 'Nothing left to suggest today', seasonal: 'No season right now', top10: 'No Top 10 to show today', new: 'Too little new out to stream'}[kind] ?? 'Nothing today';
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
   is picked for depends on the places), or nothing was good enough today, so it is on none of their apps until something is. */
const SOON = 'Picked soon', NOTHING = 'Nothing good enough today, so it’s on none of the apps. It fills when something is';
// On the row itself the first words are enough: its Picked pill says what the row is, and its sheet says the rest (NOTHING).
const NOTHING_ROW = 'Nothing good enough today';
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
/* What a row keeps of its folders as arranged. Names that are still the lists' own are not kept, so they follow theirs; what was
   chosen for a list that is gone for now is kept for when it is back. */
function arranged(row: Row, next: Folder[], lists: Folder[] = []): Partial<Row> {
  if (row.covers) return {covers: next.map(({title, image, hidden}) => ({title, image, ...(hidden ? {hidden} : {})}))};
  const own = new Map(lists.map(list => [list.id, list.title]));
  return {tiles: [...next.map(({id, title, hidden}) => ({id, ...(title !== own.get(id) ? {title} : {}), ...(hidden ? {hidden} : {})})), ...(row.tiles ?? []).filter(tile => !own.has(tile.id))].slice(0, 80)};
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
/* A row on Home: one line, to drag, switch on or off, or open (its sheet has the rest: every picture, what it is, its name,
   Remove). Where it comes from is said in grey before its kind: the account it is from, or "Yours" (lineOf, above). */
/* `mark`: how this row differs from the Home above, on a Home with its own changes (data.ts, differences): a filled dot for a row
   on here only, an outlined one for a row moved, renamed or arranged here; its words on hover, or on a tap of the dot.
   `place`: a pick place's number among those on this Home, as Kinds of pick numbers them (settings.tsx, ForYouEditor), in the same
   pill, where other rows have their switch: a pick place has none (Remove only switches it off). It tells a row named by its pick
   ("Remembering Michael Caine") from the rest. */
function RowCard({row, index, tag, pill, locked, later, held, person, limit = 'all', times, lists, kept, reason = '', waiting, mark, place, onToggle, onOpen}: {row: Row; index: number; tag?: string; pill?: string; locked: boolean; later?: boolean; held?: Held; person?: string; limit?: Limit; times?: Times; lists?: Folder[]; kept?: boolean; reason?: string; waiting?: string; mark?: Differences['marks'][string]; place?: number; onToggle: () => void; onOpen: () => void}) {
  const none = emptyOf(row, limit, lists), sortable = useSortable({id: row.id, index, disabled: locked}), [word, setWord] = useState(false);
  // Rows that are always current (the watchlist, lists, Recently Watched) say nothing of times.
  // A pick place is named by today's pick, and says why it is there (reasonOf): the pick is today's, not the row's.
  // A row whose account is said (pill) does not say it twice (lineOf).
  const line = row.pick ? pickOf(reason, row.pick, times, kept) : waiting ? waiting : times && isShelf(row.id) ? `${pill ? '' : `${row.source.split(' · ')[0]} · `}${listsOf(times.shelfAt)}` : lineOf(row, limit, pill);
  const said = later ? undefined : pill ?? tag, name = placeName(row);
  const going = held?.now;
  return <li ref={sortable.ref} className={`row${sortable.isDragging ? ' dragging' : ''}${locked ? ' locked' : ''}${later && !going ? ' later' : ''}`} data-place={isPlace(row.id) ? row.id : undefined}>
    {!locked && <Grip handleRef={sortable.handleRef} label={`Move ${name}`}/>}
    <button type="button" className="row-open" aria-label={`${locked ? 'About' : 'Edit'} ${name}`} onClick={onOpen}>
      <span className="row-art" aria-hidden="true">{going ? !!going.posters.length && <Posters seed={goingArt(going.key)} person={person}/> : !later && !none && <RowArt row={row} limit={limit} lists={lists} person={person}/>}</span>
    </button>
    <div className="row-text">{mark ? <div className="row-name"><h3>{name}</h3><button type="button" className={`diff ${mark.added ? 'added' : 'changed'}`} title={mark.says} aria-label={mark.says} aria-expanded={word} onClick={() => setWord(!word)}/>{word && <small className="diff-word">{mark.says}</small>}</div> : <h3>{name}</h3>}<p>{said && <em className="whence">{said}</em>}<span>{held ? heldLine(held) : later ? laterOf(row) : none || line}</span></p></div>
    {!locked && !isPlace(row.id) && <Switch checked={row.on} onChange={onToggle} label={`Show ${row.title} on Home`}/>}
    {place && <em className="mark picked">{row.pick ? <><span>Picked</span><span className="sep"> · </span></> : null}<span>Row {place}</span></em>}
    <span className="row-more" aria-hidden="true">›</span>
  </li>;
}
/* A pick place's name on the site. On a person's Home it is named by today's pick ("Before Dune: Part Three"), and its pill says
   "Picked · Row 1". Where it has no pick to name it (a hub's or a group's Home, a person's place with nothing today) it is "Today's
   pick" and its pill "Row 1": never "Picked" twice on one line. The pill's number is the one Kinds of pick uses. */
const TODAYS = 'Today’s pick', placeName = (row: Row) => isPlace(row.id) && !row.pick ? TODAYS : row.title;
/* The rows the player puts first, above everything here: not the hub's to move or switch off. */
const FirstRow = () => <li className="row locked fixed"><div className="row-text"><h3>Continue watching and Upcoming</h3><p><span>Always first. The player adds these itself.</span></p></div></li>;
function FolderItem({folder, index, onRename, onHide}: {folder: Folder; index: number; onRename: (title: string) => void; onHide: (hidden: boolean) => void}) {
  const sortable = useSortable({id: folder.id, index});
  return <li ref={sortable.ref} className={`${sortable.isDragging ? 'dragging' : ''}${folder.hidden ? ' hidden-folder' : ''}`}>
    <Grip handleRef={sortable.handleRef} label={`Move ${folder.title}`}/><span className="folder-art" style={folder.image ? {backgroundImage: `url(${folder.image})`} : undefined}/><NameField label={`Name of ${folder.title}`} value={folder.title} onSave={onRename}/>
    <Switch checked={!folder.hidden} label={`Show ${folder.title} in this row`} onChange={on => onHide(!on)}/>
  </li>;
}
export function moved<T>(list: T[], from: number, to: number) {const next = [...list]; const [item] = next.splice(from, 1); next.splice(to, 0, item); return next;}

export interface HomeProps {
  rows: Row[]; level: Level; onChange: (rows: Row[], note: string) => void;
  tag: (row: Row) => string | undefined; lists?: Pick[];
  /* On a person's own Home: the pill of a row that comes from their own account or watching (pillOf). */
  pill?: (row: Row) => string | undefined;
  /* On a person's own Home: the rows that wait for an account they have not connected, each with what it needs ("Trakt"), and
     the address of their Accounts tab. Add row lists them greyed, with the way to connect. */
  needs?: {id: string; title: string; needs: string}[]; accounts?: string;
  followLabel?: string; onFollow?: () => void; followBody?: string; canAdd?: boolean; canArrange?: boolean; mine?: boolean;
  /* On a person's own page, when they may not add rows: a quiet line where the Add row button would be, saying who can turn it on. */
  addHint?: string;
  /* What people in the hub shared (worker/shared.ts), for the rows of it this Home has, and for Add row to offer: on a person's Home
     everyone's but their own (sharedWith in data.ts), on the hub's or a group's everyone's. */
  shared?: Shared[];
  /* A quiet line for a row that is there and adds nothing now, by its id (data.ts, quietOf). */
  notes?: Record<string, string>;
  /* Whose Home this is, when it is a person's: their own rows' posters show only here. */
  person?: string;
  /* On a real hub: looks a pasted link up, and only what really reaches the player apps is offered. */
  find: (link: string) => Promise<Pick>; fail?: (text: string) => void;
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
  /* On a Home with its own changes, below the hub's: the Home above it as this one would be if it followed it, and that Home's name
     ("the hub’s Home", "the Family group’s Home"). It says how this one differs (data.ts, differences); Reset is onFollow. */
  above?: {rows: Row[]; name: string};
}
export function HomeEditor({rows, level, onChange, tag, pill, lists = [], needs = [], accounts, followLabel, onFollow, followBody, canAdd = true, canArrange = true, mine = false, addHint, person, find, fail, limit = 'all', listsOk = true, because = {}, keyHint, onMute, onLess, order = [], times, shared = [], notes = {}, forYou, onPlace, onCheckLists, onRefresh, above}: HomeProps) {
  const [adding, setAdding] = useState(false), [allLists, setAllLists] = useState(false), [link, setLink] = useState(''), [arranging, setArranging] = useState<string | null>(null);
  // A pick place switched off is listed among the switched off only for someone without Add row, who could not bring one back
  // otherwise; with Add row, "Another daily row" does that, and the pick places already on Home say there are some.
  const on = rows.filter(row => row.on), off = rows.filter(row => !row.on && !(isPlace(row.id) && canAdd));
  const set = (id: string, next: Partial<Row>, note: string) => onChange(rows.map(row => row.id === id ? {...row, ...next} : row), note);
  // Following the Home above again, or removing a row, throws work away: both ask first.
  const [following, setFollowing] = useState(false), [dropping, setDropping] = useState<Row | null>(null), [placeOpen, setPlaceOpen] = useState<string | null>(null);
  const place = rows.find(row => row.id === placeOpen), placeKind = FOR_YOU_KINDS.find(item => item.id === place?.pick), now = place && forYou?.places[place.id];
  const reason = place ? whyOf(now ?? {key: '', kind: place.pick ?? 'popular', name: place.title}, mine) : '';
  // The day's other options, best first by the order as it is now (data.ts, scoreOf), never one on another of their places, those good
  // enough first; and the kinds with nothing today.
  const by = orderOf(order), options = (forYou?.options ?? []).filter(option => !Object.values(forYou?.places ?? {}).some(pick => pick.key === option.key)).map(option => scoreOf(option, by))
    .sort((a, b) => Number(clears(b)) - Number(clears(a)) || b.score - a.score).slice(0, 5), none = Object.entries(forYou?.none ?? {});
  const closing = (place: string, asked: {use?: string; keep?: boolean; never?: boolean}, note: string) => {setPlaceOpen(null); onPlace?.(place, asked, note);};
  const apps = mine ? 'Your apps have it in a few minutes.' : 'Their apps have it in a few minutes.';
  // Home with one more pick place: one switched off back on, else a new one at the top.
  const withOne = (): Row[] => {const asleep = rows.find(row => isPlace(row.id) && !row.on); return asleep ? rows.map(row => row.id === asleep.id ? {...row, on: true} : row) : [{...nextPlace(rows), origin: level}, ...rows];};
  // On a person's own Home, what a place with nothing in it says: being picked (a change of theirs waits on it, or the hub has yet to
  // see it, just added: when it is ready by), nothing good enough today (it was there at their last pick), or picked soon. undefined
  // for any other row.
  const picking = level === 'own' ? times?.picking : undefined, beingPicked = (row: Row) => !!picking && (!!picking.due || !picking.places.includes(row.id));
  const waitingOf = (row: Row, short = false) => level !== 'own' || !times || row.pick || !isPlace(row.id) ? undefined : beingPicked(row) ? pickingWords(picking!)
    : forYou && (!picking || picking.places.includes(row.id)) ? short ? NOTHING_ROW : NOTHING : SOON;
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
  const arrange = (row: Row, next: Folder[], note: string) => set(row.id, arranged(row, next, listsOf(row)), note);
  const back = (row: Row) => {set(row.id, {on: true}, `“${row.title}” is on Home`); setAdding(false);};
  function add(item: Pick) {
    if (rows.some(row => row.id === item.id)) return;
    onChange([{...item, origin: level, on: true}, ...rows], `Added “${item.title}”`); setAdding(false); setLink('');
  }
  // A person's own lists are offered to them alone, on their own Home: never on a hub or group Home, nor to their manager.
  const theirs = mine ? lists : [], picked = suggestedFor(id => rows.some(row => row.id === id), limit, listsOk, new Date(), level === 'own' ? because : {});
  // What a row's sheet offers to take it off with. A For you place is one of several alike: removing it only switches it off, and it
  // can be brought back (that is arranging, so it needs no Add row). Other rows: only ones added at this level.
  const removal = (row: Row) => !canArrange ? null : isPlace(row.id) ? <button type="button" className="ghost risky remove" onClick={() => {setPlaceOpen(null); setArranging(null); set(row.id, {on: false}, 'Removed a daily row');}}>Remove</button>
    : row.origin === level && !row.core ? <button type="button" className="ghost risky remove" onClick={() => {setArranging(null); setDropping(row);}}>Remove</button> : null;
  const nows = nowsOf(rows, level, person, order), strip = (row: Row) => nows?.[row.id]?.now?.posters.length ? <div className="strip"><Posters seed={goingArt(nows[row.id].now!.key)} person={person}/></div> : !placeHeld(row, level) && !emptyOf(row, limit, listsOf(row)) && <div className="strip"><RowArt row={row} limit={limit} lists={listsOf(row)} person={person} all/></div>;
  const folder = rows.find(row => row.id === arranging), inside = folder && foldersOf(folder, listsOf(folder)), placesOn = rows.filter(row => isPlace(row.id) && row.on).length;
  // Each pick place on Home by its number, as Kinds of pick says which kind fills which (settings.tsx, ForYouEditor).
  const numbered = on.filter(row => isPlace(row.id)).map(row => row.id);
  // How this Home differs from the one above, where it has its own changes; nothing where it follows it.
  const diff = above && differences(rows, above.rows, level, above.name);
  /* Where a Home has its own changes, they are said in the list itself (learned:D-HM-1): dots on its rows (RowCard), and ghost rows at
     their places for rows only the Home above shows and rows added there since this one went its own way, each with Add here. A row
     new above takes its place after the nearest row before it there (addFrom). Reset is a quiet link in the header, only when there
     is something to reset. */
  const only = new Set(diff?.only.map(row => row.id)), fresh = new Set(diff?.fresh.map(row => row.id));
  const listed = (above && diff ? diff.fresh.reduce((list, row) => addFrom(list, above.rows, row), rows) : rows).filter(row => fresh.has(row.id) || row.on || only.has(row.id));
  const addHere = (row: Row) => onChange(fresh.has(row.id) ? addFrom(rows, above!.rows, row) : rows.map(each => each.id === row.id ? {...each, on: true} : each), fresh.has(row.id) ? `Added “${placeName(row)}”` : `“${placeName(row)}” is on Home`);
  const resetLabel = !onFollow ? undefined : above ? diff && (diff.count || diff.fresh.length) ? `Reset to ${above.name}` : undefined : followLabel;
  // Under a content limit the rows for children come first, open; without one they wait folded at the end.
  const sections = [...SECTIONS].sort((a, b) => limit === 'all' ? 0 : Number(b.id === 'children') - Number(a.id === 'children'))
    .map(section => ({...section, items: picked.picks.filter(item => item.section === section.id)})).filter(section => section.items.length);
  // Anything already on this Home stays where it is in Add row, dimmed, saying so; one that is switched off is put back on from
  // there too. Groups never shift.
  // An account-driven row (the two rows of their Trakt lists) says what it is instead of its kind (aboutRow, data.ts).
  const choice = (item: Pick, note: string) => {
    const row = rows.find(each => each.id === item.id), at = row && (row.on ? 'On Home' : 'Switched off'), about = aboutRow(item, mine, limit), own = level === 'own' ? pillOf(item, mine) : undefined;
    if (about && !at) note = about;
    return <li key={item.id}><button type="button" disabled={row?.on} onClick={() => row ? back(row) : add({id: item.id, title: item.title, kind: item.kind, source: item.source})}><span><strong>{item.title}{own && <em className="tag own">{own}</em>}</strong><small>{at || note}</small></span></button></li>;
  };
  /* The rows switched off, one tap from being back where they were: at the top of Add row, or on the page for someone without it.
     Off Home a row has no sheet to say what it is in, so it is said here. */
  const offList = !!off.length && <><h3 className="sheet-sub first">Switched off</h3>
    <ul className="picks compact switched-off">{off.map(row => {
      const held = placeHeld(row, level), from = held ? undefined : pill?.(row) ?? tag(row);
      return <li key={row.id}><button type="button" onClick={() => back(row)}><span><strong>{row.title}{from && <em className="tag own">{from}</em>}</strong><small>{held ? laterOf(row) : aboutRow(row, mine, limit) ?? (isPlace(row.id) ? `${PLACE_SHOWN.title} · ${PLACE_SHOWN.source}` : lineOf(row, limit, pill?.(row)))}</small></span></button></li>;
    })}</ul></>;
  return <section>
    <div className="section-head"><div><h2>Home</h2><p className="muted">{mine ? 'What you see first when you open the player.' : level === 'own' ? 'What they see first when they open the player.' : 'The Home everyone here starts with.'}{canArrange ? ' Drag to reorder.' : ''}{resetLabel && <> <button type="button" className="link quiet" onClick={() => setFollowing(true)}>{resetLabel}</button></>}</p></div>{canAdd ? <button type="button" className="primary" onClick={() => {setAllLists(false); setAdding(true);}}>+ Add row</button> : addHint && <p className="muted small add-hint">{addHint}</p>}</div>
    {following && onFollow && <Confirm title={`${followLabel}?`} body={followBody ?? 'This Home’s own changes are dropped: the order, which rows are on, rows added here and any new names. It shows the Home above it again, and follows its changes from then on.'} action={followLabel ?? 'Follow again'} onYes={() => {setFollowing(false); onFollow();}} onClose={() => setFollowing(false)}/>}
    {dropping && <Confirm title={`Remove “${dropping.title}”?`} body={foldersOf(dropping, listsOf(dropping)) && !isSharedList(dropping.id) ? 'It leaves this Home, with the order, names and hiding of its folders. It can be added again from Add row, as it first came.' : 'It leaves this Home. It can be added again from Add row.'} action="Remove" onYes={() => {const row = dropping; setDropping(null); onChange(rows.filter(item => item.id !== row.id), `Removed “${row.title}”`);}} onClose={() => setDropping(null)}/>}
    <DragDropProvider onDragEnd={event => {
      if (event.canceled || !canArrange || !isSortableOperation(event.operation) || !event.operation.source) return;
      const from = on.findIndex(row => row.id === String(event.operation.source!.id)), to = event.operation.source.index;
      // The rows that are off keep their places among the rest.
      const next = moved(on, from, to)[Symbol.iterator]();
      if (from >= 0 && from !== to) onChange(rows.map(row => row.on ? next.next().value! : row), 'Order saved');
    }}>
      <ol className="rows"><FirstRow/>{listed.map(row => fresh.has(row.id) || only.has(row.id) ? <Ghost key={row.id} name={placeName(row)} says={`${fresh.has(row.id) ? 'New on' : 'Only on'} ${above!.name}`} onAdd={canArrange ? () => addHere(row) : undefined}/>
        : <RowCard key={row.id} row={row} index={on.indexOf(row)} tag={tag(row)} pill={pill?.(row)} locked={!canArrange} later={placeHeld(row, level)} held={nows?.[row.id]} person={person} limit={limit} times={times} lists={listsOf(row)} kept={!!forYou?.places[row.id]?.keep} reason={forYou?.places[row.id] ? reasonOf(forYou.places[row.id], mine) : ''} waiting={waitingOf(row, true) ?? notes[row.id]} mark={diff?.marks[row.id]} place={numbered.indexOf(row.id) + 1 || undefined}
        onToggle={() => set(row.id, {on: false}, `“${row.title}” is off Home`)}
        onOpen={() => isPlace(row.id) && canArrange && row.pick && (onMute || onPlace) ? setPlaceOpen(row.id) : setArranging(row.id)}/>)}</ol>
    </DragDropProvider>
    {!on.length && <p className="empty">Nothing else on Home yet. {canAdd ? 'Add a row, or switch one back on from Add row.' : off.length && canArrange ? 'Switch a row back on below.' : ''}</p>}
    {!canAdd && canArrange && offList && <div className="off-rows">{offList}</div>}
    {adding && <Sheet title="Add a row" onClose={() => setAdding(false)}>
      {/* A daily row first. Never "On Home" like the rest: each tap adds one more, or brings back one that was removed. */}
      <ul className="picks compact quick-rows" aria-label="Daily rows"><li><button type="button" onClick={() => {
        const asleep = rows.find(row => isPlace(row.id) && !row.on), when = picking ? pickingWords(picking) : '';
        onChange(withOne(), `${asleep ? 'A daily row is on Home' : 'Added a daily row'}${when ? `. ${when}` : ''}`); setAdding(false);
      }}><span><strong>{placesOn ? 'Another daily row' : 'A daily row'}</strong><small>{mine ? 'The best of what’s picked for you each day, from what you watch and what’s going on in film. Empty on a day with nothing good enough' : 'The best of what’s picked for each person each day, from what they watch and what’s going on in film. Empty on a day with nothing good enough'}{placesOn ? ` · ${placesOn} on Home` : ''}</small></span></button></li></ul>
      {offList}
      <form className="link-form" onSubmit={event => {
        event.preventDefault(); const text = link.trim(); if (!text) return;
        void find(text).then(add, (error: Error) => fail?.(error.message));
      }}>
        <label htmlFor="add-link" className="sheet-sub">From a link</label>
        <div className="field-row"><input id="add-link" value={link} onChange={event => setLink(event.target.value)} placeholder="Trakt, Letterboxd, MDBList, TMDB…" autoComplete="off"/><button className="primary" disabled={!link.trim()}>Add</button></div>
      </form>
      {!!theirs.length && <><h3 className="sheet-sub">Your lists</h3>
        {/* The first five, the rest a tap away: someone with many lists still sees the ready-made rows without a long scroll. */}
        <ul className="picks compact">{(allLists ? theirs : theirs.slice(0, 5)).map(item => choice(item, pillOf(item, mine) ? item.kind.replace(/^List · /, '') : `${item.source.split(' · ')[0]} · ${item.kind.replace(/^List · /, '')}`))}</ul>
          {theirs.length > 5 && !allLists && <button type="button" className="link more" onClick={() => setAllLists(true)}>Show all {theirs.length}</button>}</>}
      {/* Lists others in the hub shared, by who shared them: all of theirs as one row, or any list as a row of its own. */}
      {shared.some(share => share.by !== person) && <><h3 className="sheet-sub">Shared in this hub</h3>
        {shared.filter(share => share.by !== person).map(share => {
          const item = (row: Row, title: string, note: string) => {const here = rows.find(each => each.id === row.id);
            return <li key={row.id}><button type="button" disabled={here?.on} onClick={() => here ? back(here) : add(row)}><span><strong>{title}</strong><small>{here ? here.on ? 'On Home' : 'Switched off' : note}</small></span></button></li>;};
          return <div key={share.id} className="pick-section"><h4>{share.from}</h4><ul className="picks compact">{item(sharedRow(share), `All of ${share.from}’s lists, as a collection`, `${share.lists.length} ${share.lists.length === 1 ? 'list' : 'lists'}, a folder for each`)}
            {share.lists.map(list => item(sharedListRow(share, list), list.title, 'List, as a row of its own'))}</ul></div>;
        })}</>}
      {/* Rows an account would add: not to be picked yet, so greyed, each saying what it needs and where to connect it. */}
      {!!needs.length && accounts && <><h3 className="sheet-sub">With an account</h3>
        <ul className="picks compact">{needs.map(item => <li key={item.id} className="needs"><span><strong>{item.title}</strong><small>{aboutRow({id: item.id, source: item.needs}, mine)} Needs {item.needs}.</small></span><a className="link" href={accounts} aria-label={`Connect ${item.needs}, for ${item.title}`}>Connect</a></li>)}</ul></>}
      {!!sections.length && <h3 className="sheet-sub">Ready-made rows</h3>}
      {sections.map(section => {
        const items = <ul className="picks compact">{section.items.map(item => choice(item, because[item.id] && level === 'own' ? `Because you watched or saved ${because[item.id]}` : item.kind === 'Series' ? 'Shows' : item.kind.replace(/^Collection · /, '')))}</ul>;
        return section.id === 'children' ? <details key={section.id} className="pick-section" open={limit !== 'all'}><summary>{section.title} <span className="count">{section.items.length}</span></summary>{items}</details>
          : <div key={section.id} className="pick-section"><h4>{section.title}</h4>{items}</div>;
      })}
      <div className="muted small foot">
        {!!picked.locked && <p>{picked.locked} more ready-made {picked.locked === 1 ? 'row reads' : 'rows read'} MDBList lists, so {picked.locked === 1 ? 'it shows' : 'they show'} once there’s an MDBList key. {keyHint}</p>}
        {limit !== 'all' && <p>Rows that do not suit this content limit are left out.</p>}
        {level === 'own' && !mine && <p>Their own Trakt and MDBList lists stay private, so only they can add those, from their own page.</p>}
      </div>
    </Sheet>}
    {folder && <Sheet title={folder.title} onClose={() => setArranging(null)}>
      {/* The name shown on Home and in the apps; what fills the row stays the same. */}
      {/* What the row is and how it is put together, for the rows that follow a person's accounts (aboutRow, data.ts). */}
      {strip(folder)}
      {(held => held?.now ? <div className="sheet-lead story"><p>This row takes one of each person’s best picks of the day. Of what’s going on in film, {held.now.each ? <>now it’s “{held.now.name}”, where each person watches.</> : <>now it’s “{held.now.name}”.</>}</p>{!held.now.each && whyOf(held.now, false) && <p className="muted">{whyOf(held.now, false)}</p>}
          <p className="muted">Someone’s own picks can come first: a release on their watchlist, a series they’ve seen some of, what they watched lately. Their own content limit and kinds of pick count.</p></div>
        : held ? <p className="muted sheet-lead">{heldLine(held)}.</p> : null)(nows?.[folder.id]) ?? (aboutRow(folder, mine, limit) ? <p className="muted sheet-lead about-row">{aboutRow(folder, mine, limit)}</p>
        : <p className="muted sheet-lead">{placeHeld(folder, level) || isPlace(folder.id) ? waitingOf(folder) ?? laterOf(folder) : lineOf(folder, limit, pill?.(folder))}</p>)}
      {canArrange && !isPlace(folder.id) && <><h3 className="sheet-sub first">Name</h3><NameField label="Name of this row" value={folder.title} onSave={title => set(folder.id, {title, ...(isSharedList(folder.id) ? {tiles: [{id: folder.id, title}]} : {})}, `Renamed to “${title}”`)}/></>}
      {/* Checked once a day; a list added or renamed since can be brought in at once. */}
      {canArrange && isShelf(folder.id) && onCheckLists && <><h3 className="sheet-sub">Lists</h3><p className="sheet-lead">Checked once a day for lists added, removed or renamed on {['MDBList', 'Trakt and MDBList'].find(name => name === folder.source.split(' · ')[0]) ?? 'Trakt'}.</p>
        <button type="button" className="ghost" onClick={() => {setArranging(null); onCheckLists();}}>{mine ? 'Check my lists now' : 'Check their lists now'}</button></>}
      {canArrange && !!inside?.length && !isSharedList(folder.id) && <><h3 className="sheet-sub">Folders</h3><p className="muted sheet-lead">Drag to choose what comes first. Tap a name to change it here. Switch one off to hide it. Inside a folder, titles {folder.shuffle ? 'come shuffled' : 'keep the list’s own order'}.{isShelf(folder.id) || isShared(folder.id) ? ' A new list comes last.' : ''}</p>
      <DragDropProvider onDragEnd={event => {
        if (event.canceled || !isSortableOperation(event.operation) || !event.operation.source) return;
        const from = inside.findIndex(item => item.id === String(event.operation.source!.id)), to = event.operation.source.index;
        if (from >= 0 && from !== to) arrange(folder, moved(inside, from, to), 'Order saved');
      }}><ol className="folders">{inside.map((item, index) => <FolderItem key={item.id} folder={item} index={index} onRename={title => arrange(folder, inside.map(each => each.id === item.id ? {...each, title} : each), 'Renamed')}
        onHide={hidden => arrange(folder, inside.map(each => each.id === item.id ? {...each, hidden} : each), hidden ? `“${item.title}” is hidden` : `“${item.title}” is shown`)}/>)}</ol></DragDropProvider></>}
      {canArrange && <ShuffleRow row={folder} onChange={shuffle => set(folder.id, {shuffle: shuffle || undefined}, shuffle ? `“${placeName(folder)}” is shuffled` : `“${placeName(folder)}” is in its own order`)}/>}
      {canArrange && !isPlace(folder.id) && <div className="show-row"><strong>Show on Home</strong><Switch checked={folder.on} label={`Show ${folder.title} on Home`} onChange={on => set(folder.id, {on}, on ? `“${folder.title}” is on Home` : `“${folder.title}” is off Home`)}/></div>}
      {removal(folder)}
    </Sheet>}
    {place && <Sheet title={PLACE_SHOWN.title} onClose={() => setPlaceOpen(null)}>
      {strip(place)}
      {/* Top to bottom: what the row does and holds today, why, when it picks again or that it is kept (and keeping it), what else
          there is today, what there isn't and why, and less like it. */}
      <div className="sheet-lead story">
        <p>This row takes one of the day’s best picks for {mine ? 'you' : 'them'}, from what {mine ? 'you' : 'they'} watch and what’s going on in film. Today it’s “{place.title}”{now && reasonOf(now, mine) ? `: ${reasonOf(now, mine)}` : ''}.</p>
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
      {canArrange && <ShuffleRow row={place} onChange={shuffle => set(place.id, {shuffle: shuffle || undefined}, shuffle ? 'This row is shuffled' : 'This row is in its own order')}/>}
      <p className="muted small note">The kinds of pick and their order are under Kinds of pick, below the rows.</p>
      {removal(place)}
    </Sheet>}
  </section>;
}

/* Shuffle, in a row's sheet (learned:D-RW-2): any row, the stored `shuffle` and inherited as the rest of it, styled as Show on Home, with
   one line of how (data.ts, shuffleSaid). */
function ShuffleRow({row, onChange}: {row: Row; onChange: (shuffle: boolean) => void}) {
  return <div className="show-row"><span><strong>Shuffle</strong><small className="muted">{shuffleSaid(row.id)}</small></span><Switch checked={!!row.shuffle} label={`Shuffle ${placeName(row)}`} onChange={onChange}/></div>;
}

/* A row the Home above shows and this one does not (only there, or new there since this Home went its own way), at its place among
   the rows, dimmed: what it is, and Add here for someone who may arrange. Not dragged, not switched. */
function Ghost({name, says, onAdd}: {name: string; says: string; onAdd?: () => void}) {
  return <li className="row ghost"><span className="grip-space" aria-hidden="true"/><div className="row-text"><h3>{name}</h3><p><span>{says}</span></p></div>
    {onAdd && <button type="button" className="link add-here" aria-label={`Add ${name} here`} onClick={onAdd}>Add here</button>}</li>;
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
