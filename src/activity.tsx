import {Fragment, useEffect, useId, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {FINISHED_AT, FINISHED_PCT, NEAR_END, heardNow, inGroups, span} from './data';
import type {Hub, Person, Pickable, Play} from './data';
import {lastShow, picture} from './live';
import type {Live} from './live';
import {Avatar, Confirm, Posters, Sheet, useDismiss, useRoute} from './ui';
import type {Toast} from './ui';

/* What the hub noted as players reported it, put into the words the screen uses: one entry each time someone sat down to watch a
   title (a sitting, front.ts). Times are shown in this device's own time zone. */
export interface Noted {art?: string; person: string; item: string; started: number; title: string; detail: string; position: number; duration: number; device: string; playing: number; paused?: number; since?: number; updated: number; place?: string | null; net?: string | null; parts?: string; pauses?: number; idle?: number; over?: number; reached?: number; moved?: number;
  /* It picks up a finish where that kept its place: the same watch going on (worker/front.ts, carriedFrom; learned:D-MK-2). */
  carried?: number;
  /* Paused and still reporting often: how many requests this pause has used so far (worker/api.ts; the manager's only). */
  used?: number;
  /* Still on: every report its app sent in it, and, saying it plays from one spot, since when (worker/api.ts, sittingsOf; its lead: src/data.ts, leadOf). */
  sent?: number; still?: number;
  /* A line of its own for a title marked unwatched after it was played here (worker/front.ts, unmarked): nothing was played in it. */
  undone?: number; reopened?: number;
  /* The version played in this sitting, in brief: its resolution and size ("1080p · 12.4 GB"; worker/front.ts, versionOf), and where it
     came from, in one word: the source that found it, else the service that served it ("Torrentio"; worker/front.ts, sourceWord). */
  version?: string; source?: string;
  /* What changed as it played, in the order it happened (worker/sittings.ts, momentsOf; learned:D-AC-8): none when nothing did. */
  moments?: Moment[];
  /* The subtitle it started with as the hub chose it by their Subtitles, said: the track, or none, and why ("English · Full (Always)";
     worker/front.ts, subtitlePick). Kept, not shown (the owner, 9 Dec: it is for finding a fault; learned:L-PL-04). */
  subtitles?: string;
  /* Watched together (worker/api.ts, sittingsOf; learned:D-WT-1): the shared play it was, everyone it counted for (the starter first), and
     whether it was counted for this person rather than played by them. */
  together?: string; with?: string[]; counted?: number;
  /* Watched with (worker/api.ts, sittingsOf; learned:D-WT-2): on the asker's own entry, who is asked and has not answered; and whether this
     entry of the reader's own can say whom it was watched with. */
  asked?: string[]; askable?: number; asking?: string}
/* One thing that changed as a sitting played (worker/sittings.ts, Moment): `t` seconds into it, `at` the position then; heard from
   another network (`net`) or place (`place`), from and to; or another version started (`was` and `now`, each in brief with its source;
   `on`: how long the sitting had been on the one left; `unplayed`: that one's position never moved). */
interface Version {version?: string; source?: string}
interface Moment {t: number; at?: number; net?: [string, string]; place?: [string, string]; was?: Version; now?: Version; on?: number; unplayed?: number}
/* A title whose file runs longer than its listing (`over`: the furthest second any report of it reached; worker/util.ts): its
   listed length says nothing about how far in a sitting is. Its bar is drawn against the furthest point reached, where it is is
   said as a time, never a share, and it is finished only when an app ticked it as watched during the sitting, or the sitting got
   to within 5% of where earlier sittings of it had (`reached`). The first sitting to pass the listed length cannot know where the
   end is: it reads as stopped. Until someone plays past the listed end, nothing here knows: a stop between 80% (FINISHED_AT) and 100%
   of the listed length reads as finished. */
const ticked = (row: Noted) => !!row.parts?.split(' ').includes('marked');
const finishedLong = (row: Noted) => (ticked(row) && partsOf(row).length > 0) || (!!row.reached && row.position >= row.reached * NEAR_END);
/* Finished by the one line (learned:D-MK-1), as the Worker decides it (worker/finished.ts): by how far it got, not by the share as shown
   rounded, so 79.6% is not finished here while it is not there. */
const finished = (row: Noted) => row.over ? finishedLong(row) : row.duration > 0 && row.position / row.duration >= FINISHED_AT;
/* A time of day, in this device's own zone. */
const hm = (seconds: number) => new Date(seconds * 1000).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
/* A moment said with its day when it was not today (in this device's zone): "7:21 AM", "yesterday 7:21 AM", "Monday 7:21 AM". */
/* A day said by its weekday within the week ("Monday"), by its date before that ("Mon, 23 Nov"), as an earlier week's lines are. */
const dayOf = (date: Date, now: number) => date.toLocaleDateString(undefined, daysAgo(date, now) > 6 ? {weekday: 'short', day: 'numeric', month: 'short'} : {weekday: 'long'});
const dayHm = (seconds: number, now: number) => {const days = daysAgo(new Date(seconds * 1000), now); return days <= 0 ? hm(seconds) : `${days === 1 ? 'yesterday' : dayOf(new Date(seconds * 1000), now)} ${hm(seconds)}`;};
/* When a play ran, as a span from when it started to when its player was last heard: "3:12 PM to 3:50 PM"; "Since 3:12 PM"
   while it is on; "3:12 PM, last heard 3:50 PM" for one that went quiet today without saying it stopped, or was left paused on any
   day; and, before yesterday, the weekday first. One time only (the end) for a moment: a tick in an app (nothing played), or a start and end within the same
   minute.
   A sitting that ran past midnight began on an earlier day than the one it is listed under, so its start says which:
   "Yesterday 11:40 PM to 12:20 AM" or "Yesterday 11:40 PM, last heard 12:20 AM" under Today, and both weekdays under an earlier
   day ("Thursday 11:40 PM to Friday 12:20 AM"). `dated`: it names its days itself. `days`: how many days ago it was last heard;
   `now`: the hub's own time. */
function ran(row: Noted, days: number, heard: boolean, quiet: boolean, now: number): {text: string; dated?: boolean} {
  const from = hm(row.started), to = hm(row.updated), at = new Date(row.updated * 1000), began = new Date(row.started * 1000), weekday = (date: Date) => dayOf(date, now);
  // Still on since an earlier day: that day is said ("Since Sunday 11:19 PM").
  if (heard) {const back = daysAgo(new Date(row.started * 1000), now); return back > 0 ? {text: `Since ${back === 1 ? 'yesterday' : weekday(new Date(row.started * 1000))} ${from}`, dated: true} : {text: `Since ${from}`};}
  const apart = began.toDateString() !== at.toDateString(), moment = !!row.undone || (ticked(row) && !partsOf(row).length) || (!apart && from === to);
  const left = quiet && (days === 0 || !!row.paused);
  if (apart && !moment) {
    const start = `${days === 0 && daysAgo(began, now) === 1 ? 'Yesterday' : weekday(began)} ${from}`;
    return {text: `${start}${left ? ', last heard' : ' to'} ${days === 0 ? to : `${weekday(at)} ${to}`}`, dated: true};
  }
  if (left) {const day = days > 1 ? `${weekday(at)}, ` : ''; return {text: !moment ? `${day}${from}, last heard ${to}` : day ? `${day}last heard ${to}` : `Last heard ${to}`};}
  return {text: `${days > 1 ? `${weekday(at)}, ` : ''}${moment ? to : `${from} to ${to}`}`};
}
/* How many days before today (in this device's zone) a moment was. */
export const daysAgo = (at: Date, now: number) => {const today = new Date(now * 1000); return Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86400000);};
export {heardNow} from './data';
function told(row: Noted, now: number, code: string, old = false): Play | null {
  const days = daysAgo(new Date(row.updated * 1000), now);
  if (days > 6 && !old) return null;
  // Marked unwatched in an app, after it was played here: said quietly, with the device and time, like a tick as watched.
  if (row.undone) return {art: row.art ? picture(code, row.art) : undefined, id: `${row.person}/${row.item}/${row.started}`, stamp: row.updated, personId: row.person, title: row.title, detail: `${row.detail} · marked unwatched`, on: row.device || 'An app', where: placeOf(row),
    when: ran(row, days, false, false, now).text, day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week'};
  // `updated` is when the player was last heard from: a player left open keeps reporting, paused or not. One that went quiet
  // without saying it stopped is shown with when it was last heard, and, if it sat paused, when that pause began. Where it was
  // paused is said only when there is no bar of parts played to show it (its mark, and the times on hover); since when, only
  // when that was a while before it was last heard (otherwise "last heard" says it). A title with no listed length yet
  // (worker/front.ts, note; learned:L-MK-02) has no bar: where it was paused or stopped is said as a time, as for one that runs
  // longer than listed, and it is never finished, as nothing says where its end is; a tick in an app is said as one.
  const heard = heardNow(row, now), live = heard && !row.paused, whole = row.over || row.duration, share = whole ? Math.min(100, Math.round(row.position / whole * 100)) : 0;
  const quiet = !!row.playing && !heard;
  const end = live ? '' : row.paused && row.playing ? ` · paused${partsOf(row).length && row.duration && !row.over ? '' : ` at ${clock(row.position)}`}${row.since ? heard ? ` for ${span(now - row.since)}` : row.updated - row.since < 300 ? '' : ` since ${dayHm(row.since, now)}` : ''}${row.reopened ? ` · opened again ${dayHm(row.reopened, now)}` : ''}` : row.over ? (ticked(row) && !partsOf(row).length ? ' · marked as watched' : finishedLong(row) ? ' · finished' : row.position ? ` · stopped at ${clock(row.position)}` : '')
    : !row.duration ? ticked(row) ? ' · marked as watched' : row.position ? ` · stopped at ${clock(row.position)}` : ''
    : ticked(row) && Math.max(0, ...partsOf(row).map(([, b]) => b)) < row.duration * FINISHED_AT ? ' · marked as watched' : finished(row) ? row.carried ? ` · picked up again, to ${share >= 99 ? 'the end' : `${share}%`}` : ' · finished' : share ? ` · stopped at ${Math.min(share, FINISHED_PCT - 1)}%` : '';
  const when = ran(row, days, heard, quiet, now);
  const parts = joined(partsOf(row)), seen = whole && row.parts ? parts.map(([a, b]) => [a / whole * 100, (b - a) / whole * 100] as [number, number]) : undefined;
  return {art: row.art ? picture(code, row.art) : undefined, id: `${row.person}/${row.item}/${row.started}`, stamp: row.updated, personId: row.person, title: row.title, detail: row.detail + end, parts: seen, mark: whole ? Math.min(100, row.position / whole * 100) : undefined, ranges: parts.map(([a, b], n) => `${parts.length > 1 && row.started >= ORDERED ? `${nth(n + 1)} · ` : ''}${clock(a)}–${clock(b)}`), line: lineOf(row, parts), longer: row.over ? `Runs longer than listed (${span(row.duration, 'min')})` : undefined, clock: row.over ? clock(row.position) : undefined, progress: heard || (share && !finished(row)) ? share : undefined, on: row.device || 'An app', version: versionLine(row), where: placeOf(row), ...changesOf(row, seen ? whole : 0),
    live: heard, quiet: quiet && days === 0, when: when.text, dated: when.dated, day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week',
    ...(row.together && row.with && row.with.length > 1 ? {together: row.together, with: row.with, item: row.item, started: row.started, ...(row.counted ? {counted: true} : {})} : {}),
    ...(row.asked?.length ? {asked: row.asked} : {}), ...(row.askable ? {askable: true, item: row.item, started: row.started, ...(row.asking ? {asking: row.asking} : {})} : {})};
}
/* Everyone's or a group's feed says a play watched together once (learned:D-WT-1): the lines of one shared play become one, the one of
   whoever played it where it is there. On one person's own, each line is theirs, and says whom it was with. */
function sharedOnce(list: Play[]): Play[] {
  const seen = new Map<string, number>(), out: Play[] = [];
  for (const play of list) {
    if (!play.together) {out.push(play); continue;}
    const at = seen.get(play.together);
    if (at === undefined) {seen.set(play.together, out.length); out.push(play); continue;}
    if (out[at].counted && !play.counted) out[at] = play;
  }
  return out;
}
/* When a line that is a moment happened, as a play says it: the time, with the weekday first before yesterday ("Tuesday, 2:01 PM";
   the day heading says Today or Yesterday). */
const momentOf = (at: number, days: number, now: number) => days > 1 ? `${dayOf(new Date(at * 1000), now)}, ${hm(at)}` : hm(at);
/* A title's file fetched by an app with no play to go with it (api.ts): shown as its own entry, as a download. */
/* How far it got (api.ts): `stopped`, where it stopped, in tens of percent (0: near the start); `started`, its end could not be
   seen (its size not known, read in one go, or still under way). Neither: downloaded, the whole file read. */
interface Fetched {person: string; item: string; at: number; title: string; detail: string; art?: string | null; device: string; place?: string | null; net?: string | null; stopped?: number; started?: number; version?: string; source?: string}
function downloaded(row: Fetched, now: number, code: string, old = false): Play | null {
  const days = daysAgo(new Date(row.at * 1000), now);
  if (days > 6 && !old) return null;
  return {art: row.art ? picture(code, row.art) : undefined, id: `down/${row.person}/${row.item}/${row.device}/${row.at}`, personId: row.person, title: row.title, detail: `${row.detail} · ${row.stopped !== undefined ? row.stopped ? `download stopped at about ${row.stopped}%` : 'download stopped near the start' : row.started ? 'started a download' : 'downloaded'}`, on: row.device || 'An app', version: versionLine(row), where: placeOf(row), down: true, stamp: row.at,
    when: momentOf(row.at, days, now), day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week'};
}
/* A title an app played without reporting it (api.ts, `unreported`; learned:D-DL-2): a play's line, saying how long its file was
   read for ("watched about 37 min") where a play says where it stopped. No bar and no finish: nothing more was heard.
   One the app went on playing after its last report (`after`: the reads from the first since that report) says so: "kept playing about
   45 min without sending progress"; and where the app ticked it as watched (`marked`, see playedOn), that tick is its finish, said on
   the same line ("· marked as watched"), as a tick is said anywhere. */
interface Unreported {person: string; item: string; at: number; last: number; title: string; detail: string; art?: string | null; device: string; place?: string | null; net?: string | null; version?: string; source?: string; after?: number; marked?: boolean}
const UNREPORTED = 'unreported/';
function unreported(row: Unreported, now: number, code: string, old = false): Play | null {
  const days = daysAgo(new Date(row.last * 1000), now);
  if (days > 6 && !old) return null;
  const when = ran({started: row.at, updated: row.last} as Noted, days, false, false, now), long = span(row.last - row.at, 'min');
  return {art: row.art ? picture(code, row.art) : undefined, id: `${UNREPORTED}${row.person}/${row.item}/${row.device}/${row.at}`, personId: row.person, title: row.title, detail: `${row.detail} · ${row.after ? `kept playing about ${long} without sending progress${row.marked ? ' · marked as watched' : ''}` : `watched about ${long}`}`, on: row.device || 'An app', version: versionLine(row), where: placeOf(row), stamp: row.last,
    when: when.text, dated: when.dated, day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week'};
}
/* A title added to or taken off someone's watchlist in an app, a show dropped or un-dropped there, or a title cleared from Continue
   Watching there (api.ts: the last week, an add and a remove within ten minutes left out; `what` says which): a line of its own,
   said like a download, with the device and where. */
interface Tapped {person: string; item: string; at: number; off: number; title: string; detail: string; art?: string | null; device: string; place?: string | null; net?: string | null; what?: string}
const DID: Record<string, [string, string]> = {watchlist: ['added to watchlist', 'took off watchlist'], drop: ['dropped', 'un-dropped'], clear: ['cleared from Continue Watching', 'cleared from Continue Watching'], unwatch: ['marked unwatched', 'marked unwatched']};
function tappedLine(row: Tapped, now: number, code: string, old = false): Play | null {
  const at = new Date(row.at * 1000), days = daysAgo(at, now);
  if (days > 6 && !old) return null;
  return {art: row.art ? picture(code, row.art) : undefined, id: `list/${row.person}/${row.item}/${row.at}/${row.off}`, personId: row.person, title: row.title, detail: [row.detail, (DID[row.what ?? 'watchlist'] ?? DID.watchlist)[row.off ? 1 : 0]].filter(Boolean).join(' · '), on: row.device || 'An app', where: placeOf(row), stamp: row.at,
    when: momentOf(row.at, days, now), day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week'};
}
/* An app signed in (api.ts: a device made in the last week; several people on the same app and platform within five minutes are
   one line, `people`): "Signed in", who, then the app and platform and where, as a play's lines go. */
interface SignedIn {person: string; people?: string[]; app: string; name: string; place?: string | null; net?: string | null; at: number}
function signedIn(row: SignedIn, now: number, old = false): Play | null {
  const days = daysAgo(new Date(row.at * 1000), now);
  if (days > 6 && !old) return null;
  const people = row.people?.length ? row.people : [row.person];
  return {id: `in/${people.join(',')}/${row.at}/${row.app}/${row.name}`, personId: people[0], people, title: 'Signed in', detail: '', on: [row.app || 'An app', row.name].filter(Boolean).join(' · '), where: placeOf(row), signin: true, stamp: row.at,
    when: momentOf(row.at, days, now), day: days === 0 ? 'Today' : days === 1 ? 'Yesterday' : 'Earlier this week'};
}
/* Who, in a few words, each name in bold as a play's line has its person's: "Ada", "Ada and Ben", "Ada, Ben, Cy and Dev"; more
   than four, the first two and how many more. On one person's own Activity (`plain`) the names are not bold, as no line's is. */
const Together = ({people, name, plain}: {people: string[]; name: (id: string) => string; plain?: boolean}) => {
  const shown = people.length > 4 ? people.slice(0, 2) : people, more = people.length > 4 ? ` and ${people.length - 2} others` : '';
  return <>{shown.map((who, at) => <Fragment key={who}>{at ? (at === shown.length - 1 && !more ? ' and ' : ', ') : ''}{plain ? name(who) : <Whose id={who} name={name(who)}/>}</Fragment>)}{more}</>;
};
/* Whose line it is, on the hub's Activity and a group's: their name, and their picture beside it, open their own. The picture says the
   same as the name, so a keyboard and a screen reader meet it once. On one person's own there is nowhere to go: no link (`alone`). */
const ownOf = (id: string) => `#/person/${id}/activity`;
const Whose = ({id, name}: {id: string; name: string}) => <a className="whose" href={ownOf(id)} aria-label={`${name}’s activity`}>{name}</a>;
const Face = ({id, className, children}: {id: string; className?: string; children: ReactNode}) => <a className={`face${className ? ` ${className}` : ''}`} href={ownOf(id)} aria-hidden="true" tabIndex={-1}>{children}</a>;
/* Parts are kept in the order they were first played since this deploy (front.ts); earlier sittings kept them in the order they
   sit in the title, so they are not numbered. A part played on from later keeps its first number. */
const ORDERED = Date.UTC(2026, 10, 24, 16, 32) / 1000;
const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
/* The parts of a title that were played, as the hub noted them (front.ts): seconds, from and to. Rows from before it have none. */
const partsOf = (row: Noted) => (row.parts ?? '').split(' ').map(part => part.split('-').map(Number)).filter(([a, b]) => b > a) as [number, number][];
/* Parts less than half a minute apart along the title are shown as one: a skip-ahead tap, or a nudge while paused, says nothing
   about what was watched. In watch order, the joined part keeps the earlier one's place. */
const NEAR = 30;
function joined(parts: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of parts) {
    const at = out.findIndex(([x, y]) => a <= y + NEAR && x <= b + NEAR);
    if (at < 0) out.push([a, b]); else out[at] = [Math.min(out[at][0], a), Math.max(out[at][1], b)];
  }
  // A part that grew can now reach another kept before it.
  return out.length < parts.length ? joined(out) : out;
}
const played = (parts: [number, number][]) => parts.reduce((sum, [a, b]) => sum + b - a, 0);
const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));
export {span};
/* One line, only when something was skipped (the gaps between the parts played, not before the first, and only those behind
   where it is now: after a jump back, what lies ahead was not skipped yet). How often or how long it was paused is not said:
   only whether it is paused now (above). */
function lineOf(row: Noted, parts: [number, number][]) {
  const along = [...parts].sort((x, y) => x[0] - y[0]), skipped = along.slice(1).reduce((sum, [a], i) => sum + (a <= row.position ? Math.max(0, a - along[i][1]) : 0), 0);
  if (skipped < 60) return undefined;
  // (Out of how long is left unsaid for a title that runs longer than listed: the listed length is not it.)
  return `Watched ${row.duration && !row.over ? `${minutes(played(parts))} of ${span(row.duration, 'min')}` : span(played(parts), 'min')} · skipped ${span(skipped, 'min')}`;
}
/* 33:28, or 1:02:05 for an hour or more in. */
const clock = (seconds: number) => {const s = Math.max(0, Math.round(seconds)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, rest = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${rest}` : `${m}:${rest}`;};
/* A network's everyday name: "SpaceX Services, Inc." is SpaceX. Company endings are dropped; a name that would go empty is kept. */
const ENDINGS = /\s+(inc|llc|ltd|limited|plc|corp|corporation|gmbh|services|communications?|networks?)\.?$/i;
/* Where a line happened, as every line says it: the place, then the network in brief. */
const placeOf = (row: {place?: string | null; net?: string | null}) => row.place ? [row.place, brief(row.net)].filter(Boolean).join(' · ') : undefined;
/* The version a play or a download had, as its details say it: the version in brief, then where it came from in one word ("1080p ·
   706 MB · Torrentio"; learned:D-VR-2), either alone when only it is known. */
const versionLine = (row: {version?: string; source?: string}) => [row.version, row.source].filter(Boolean).join(' · ') || undefined;
/* What changed as a play went, as its details say it under where it is now (learned:D-AC-8): a line a moment, in the order they
   happened, each led by where in the title it was ("12:40", as the bar's parts say their times), then only what differed, from and to:
   "Spectranet → MTN Nigeria", "Ikeja, NG → Lagos, NG", "1080p → 720p", "Torrentio → Comet". A moment is a place in the title: changes
   within NEAR seconds of it, one after another, share a line, in the order they happened, so what led to what sits together; a network
   or a place that changed twice there is said once, from the first to the last, and not at all when it came back to where it was.
   A version says its resolution and its source where they differ; its size only when neither does ("647 MB → 397 MB"); both whole when
   the hub can name no one difference. Then what the hub knows of the one left (learned:D-VR-3), and nothing it can't know, such as why:
   "before the 1080p played" (its position never moved), "the same 1080p · 646 MB" (the same file from another source), else how long
   the play had been on it ("after 9 min on the 1080p"). A network said by its everyday name (brief): two names for one are no change.
   More than SHOWN moments: the first, how many more, and the last two. `ticks`: each moment's place along the bar, in percent, with
   how many changes it holds; moments closer than TICK_APART percent are one tick. Neither for a play nothing changed in. */
const SHOWN = 4, TICK_APART = 3;
const inBrief = (version: string | undefined, size: boolean) => (version ?? '').split(' · ').find(part => /\d [MG]B$/.test(part) === size) ?? '';
function switched(moment: Moment) {
  const was = moment.was ?? {}, now = moment.now ?? {}, sharp = [inBrief(was.version, false), inBrief(now.version, false)], size = [inBrief(was.version, true), inBrief(now.version, true)];
  const differs = ([a, b]: (string | undefined)[]) => !!a && !!b && a !== b, arrow = ([a, b]: (string | undefined)[]) => `${a} → ${b}`;
  const pairs = [differs(sharp) ? arrow(sharp) : '', differs([was.source, now.source]) ? arrow([was.source, now.source]) : ''].filter(Boolean);
  if (!pairs.length) pairs.push(differs(size) ? arrow(size) : differs([versionLine(was), versionLine(now)]) ? arrow([versionLine(was), versionLine(now)]) : versionLine(now) ? `another version, also ${versionLine(now)}` : 'another version');
  const left = differs(sharp) ? `the ${sharp[0]}` : differs([was.source, now.source]) ? `the ${was.source} one` : differs(size) ? `the ${size[0]} one` : 'the one before';
  const same = !differs(sharp) && differs([was.source, now.source]) && !!now.version && was.version === now.version;
  const why = moment.unplayed ? `before ${left} played` : same ? `the same ${now.version}` : moment.on === undefined ? '' : `after ${moment.on < 60 ? 'less than a minute' : span(moment.on)} on ${left}`;
  return `${pairs.join(' · ')}${why ? `, ${why}` : ''}`;
}
function changesOf(row: Noted, whole: number): {changes?: Play['changes']; ticks?: Play['ticks']} {
  type Span = {from: string; to: string};
  const groups: {at?: number; said: (string | Span)[]; net?: Span; place?: Span}[] = [];
  for (const moment of row.moments ?? []) {
    const last = groups[groups.length - 1], group = last && last.at !== undefined && moment.at !== undefined && Math.abs(moment.at - last.at) <= NEAR ? last : groups[groups.push({at: moment.at, said: []}) - 1];
    const moved = (kind: 'net' | 'place', pair: [string, string] | undefined, name: (value: string) => string) => {
      if (!pair) return;
      const had = group[kind];
      if (had) had.to = name(pair[1]); else group.said.push(group[kind] = {from: name(pair[0]), to: name(pair[1])});
    };
    moved('net', moment.net, brief); moved('place', moment.place, value => value);
    if (moment.was || moment.now) group.said.push(switched(moment));
  }
  const told = groups.map(group => ({at: group.at, said: group.said.map(one => typeof one === 'string' ? one : one.from && one.to && one.from !== one.to ? `${one.from} → ${one.to}` : '').filter(Boolean)})).filter(group => group.said.length);
  if (!told.length) return {};
  const line = (group: typeof told[number]) => ({at: group.at === undefined ? '' : clock(group.at), said: group.said.join(' · ')});
  const changes = told.length > SHOWN ? [line(told[0]), {at: '', said: `and ${told.length - 3} more`, more: true}, ...told.slice(-2).map(line)] : told.map(line);
  const ticks: NonNullable<Play['ticks']> = [];
  if (whole) for (const group of [...told].filter(group => group.at !== undefined).sort((a, b) => a.at! - b.at!)) {
    const left = Math.min(100, group.at! / whole * 100), last = ticks[ticks.length - 1];
    if (last && left - last.left < TICK_APART) last.count += group.said.length; else ticks.push({left, count: group.said.length});
  }
  return {changes, ...(ticks.length ? {ticks} : {})};
}
function brief(net?: string | null) {
  let name = (net ?? '').split(',')[0].trim();
  for (let shorter = name.replace(ENDINGS, ''); shorter && shorter !== name; shorter = name.replace(ENDINGS, '')) name = shorter;
  return name;
}
/* A device as a feed says it (learned:D-AC-3): "<app> · <device>", the device's name without its owner's possessive ("Ada's MacBook Pro",
   "Adas MacBook Pro" and "Ada Lovelace's MacBook Pro" are "MacBook Pro" for Ada, whatever the case), then at most DEVICE_SHORT
   characters, with an ellipsis. A name otherwise kept as it is (one the manager gave it under Connect, where the full name always
   shows). One rule for every feed: plays, unreported plays, downloads, Watching now, and a person's, a group's and a title's. */
const DEVICE_SHORT = 18;
export function shortDevice(on: string, owner = '') {
  const at = on.indexOf(' · '), app = at < 0 ? '' : on.slice(0, at), device = at < 0 ? on : on.slice(at + 3);
  const names = [owner.trim(), owner.trim().split(/\s+/)[0]].filter(Boolean).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const bare = names.length ? device.replace(new RegExp(`^(?:${names.join('|')})(?:['’]s|['’]|s)?\\s+(?=\\S)`, 'i'), '') : device;
  const short = [...bare].length > DEVICE_SHORT ? `${[...bare].slice(0, DEVICE_SHORT - 1).join('').trimEnd()}…` : bare;
  return app ? `${app} · ${short}` : short;
}
/* A device's name as a feed shows it: in short, and where that left something out, the full name for a pointer's hover or the keyboard
   (the site's own tooltip, as a bar's parts have) and for a screen reader; nothing more on a phone. Not shortened: the name alone. */
function DeviceName({on, short}: {on: string; short: string}) {
  if (short === on) return <>{on}</>;
  return <span className="device-name" tabIndex={0} data-full={on}><span aria-hidden="true">{short}</span><span className="unseen">{on}</span></span>;
}
/* The device line: the device in short (shortDevice), then one quiet ⋯ when more is known: where it was when it last reported (place ·
   network), then the version it played or fetched and where that came from ("1080p · 12.4 GB · Torrentio": versionLine); under that,
   for a play something changed in, a line for each moment it did (changesOf; learned:D-AC-8). The line itself is always one line (cut with an ellipsis), the ⋯ at its end. Hovered (a pointer) or its ⋯ reached from
   the keyboard, the details show in a small card under it, over the page, so nothing moves; the ⋯ pressed (or tapped), they unfold on
   their own line under it, and pressed again they fold (learned:D-AC-3). None known, no ⋯. No count of someone's screens follows it
   (learned:D-AC-5): the same name on two lines, each with its device, says it already. */
/* Watched together (learned:D-WT-1): `beside`, said right after the device on one person's own line ("with Nora", each name a link
   to their Activity where the reader can open it); `notMe`, last in the details unfolded (never in the card: it is not pressed there), on a
   play counted for whoever is looking. The details are the place and the version only (owner, 10 Dec): who else was in it is said on the
   line itself. */
/* Watched with (learned:D-WT-2): `waiting`, said after whom it was with on the asker's own line ("waiting on Ben"); `watchedWith`, last
   in the details unfolded, as Not me is, on an entry of their own they finished or marked as watched. */
function DeviceLine({on, owner, where, version, changes, beside, notMe, waiting, watchedWith}: {on: string; owner?: string; where?: string; version?: string; changes?: Play['changes']; beside?: ReactNode; notMe?: () => void; waiting?: string; watchedWith?: () => void}) {
  const [open, setOpen] = useState(false), id = useId(), short = shortDevice(on, owner), more = [where, version].filter(Boolean).join(' · ');
  // What changed as it played, under where it is now: a line a moment (changesOf). What is seen and what is read out are said apart, as a
  // shortened device name is: an arrow is read as "to", and the time as where in the title it was.
  const moments = changes?.length ? <span className="moments" role="list">{changes.map((line, at) => <span key={at} className={`moment${line.more ? ' more' : ''}`} role="listitem">
    <span className="at" aria-hidden="true">{line.at}</span><span className="what" aria-hidden="true">{line.said}</span><span className="unseen">{line.at ? `At ${line.at}: ` : ''}{line.said.replaceAll(' → ', ' to ')}</span></span>)}</span> : null;
  const acts = (watchedWith || notMe) && <span className="device-acts">{watchedWith && <>{more && !moments ? ' · ' : ''}<button type="button" className="not-me" onClick={watchedWith}>Watched with…</button></>}{notMe && <>{(more && !moments) || watchedWith ? ' · ' : ''}<button type="button" className="not-me" onClick={notMe}>Not me</button></>}</span>;
  const text = <span className="device-text"><DeviceName on={on} short={short}/>{beside ? <> · with {beside}</> : ''}{waiting ? ` · waiting on ${waiting}` : ''}</span>;
  if (!more && !moments && !notMe && !watchedWith) return <small className="on-device"><span className="device-line">{text}</span></small>;
  return <small className={`on-device folds${open ? ' open' : ''}`}><span className="device-line">{text}
    <button type="button" className="details" aria-label="Show details" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>⋯</button></span>
    {(more || moments) && <span className="device-peek" aria-hidden="true">{more}{moments}</span>}<span className="device-more" id={id}>{more}{moments}{acts}</span></small>;
}
/* Who watched a shared play, on everyone's and a group's feed (learned:D-WT-1, owner 10 Dec): "Nora +1" is one button. Hovered, every
   name in the site's tooltip; pressed, a small menu of everyone in it, the starter first, each a link to their Activity. It stays open until
   a press elsewhere, Escape (back to the button) or the keyboard leaving it; opened, the first name has focus. */
function WhoMenu({ids, name}: {ids: string[]; name: (id: string) => string}) {
  const [open, setOpen] = useState(false), id = useId(), box = useRef<HTMLSpanElement>(null), button = useRef<HTMLButtonElement>(null), all = listed(ids.map(name));
  useDismiss(open, setOpen, node => !!box.current?.contains(node), () => button.current);
  useEffect(() => {if (open) box.current?.querySelector('a')?.focus();}, [open]);
  return <span className="who-many" ref={box}>
    <button type="button" ref={button} className="whose-many" data-full={all} aria-label={`Watched together: ${all}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{name(ids[0])} +{ids.length - 1}</button>
    {open && <span className="who-menu" id={id} role="group" aria-label="Watched together">{ids.map(one => <Whose key={one} id={one} name={name(one)}/>)}</span>}
  </span>;
}
/* Names in a list: "Ada", "Ada and Ben", "Ada, Ben and Cy". */
const listed = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
/* A week per person, shown on their own Activity and, in brief, under their name on People, from the same notes: how many titles, roughly how long (the parts played in each sitting, or, for one noted
   before parts were kept, up to where it was last left), how many were finished, how many times they sat down to watch, and the
   device used most. Rough on purpose; it is for spotting who watches what, not for billing. */
interface Week {person: string; titles: number; seconds: number; finished: number; mostly: string; last: number; plays: number; when: string; streak: string}
/* The part of the day most sittings started in, in this device's time zone; said only once there are a few to go on. */
const PARTS: [number, string][] = [[5, 'late at night'], [12, 'in the mornings'], [17, 'in the afternoons'], [22, 'in the evenings'], [24, 'late at night']];
function partOf(starts: number[]) {
  if (starts.length < 3) return '';
  const count = new Map<string, number>(); for (const at of starts) {const hour = new Date(at * 1000).getHours(), part = PARTS.find(([end]) => hour < end)![1]; count.set(part, (count.get(part) ?? 0) + 1);}
  return [...count].sort((a, b) => b[1] - a[1])[0][0];
}
/* The most episodes of one show someone watched one after another (each started within half an hour of the one before last
   being heard), said when it is three or more: "4 episodes in a row on Sunday". The same episode again does not add one. */
function inARow(mine: Noted[], now: number) {
  let best = {count: 0, at: 0}, run = {count: 0, at: 0}, prev: Noted | undefined;
  for (const row of [...mine].sort((a, b) => a.started - b.started)) {
    if (row.detail === 'Movie') {prev = undefined; continue;}
    const follows = !!prev && prev.title === row.title && row.started - prev.updated <= 1800;
    if (follows && prev!.item === row.item) {prev = row; continue;}
    run = follows ? {count: run.count + 1, at: run.at} : {count: 1, at: row.started};
    if (run.count > best.count) best = run;
    prev = row;
  }
  if (best.count < 3) return '';
  const at = new Date(best.at * 1000), today = new Date(now * 1000), days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime()) / 86400000);
  return `${best.count} episodes in a row ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `on ${at.toLocaleDateString(undefined, {weekday: 'long'})}`}`;
}
function weeks(rows: Noted[], now: number): Week[] {
  const by = new Map<string, Noted[]>();
  for (const row of rows) if (!row.undone && now - row.updated < 7 * 86400) by.set(row.person, [...(by.get(row.person) ?? []), row]);
  return [...by].map(([person, list]) => {
    const count = new Map<string, number>(); for (const row of list) count.set(row.device || 'An app', (count.get(row.device || 'An app') ?? 0) + 1);
    return {person, plays: list.length, when: partOf(list.map(row => row.started)), streak: inARow(list, now), titles: new Set(list.map(row => row.item)).size, finished: new Set(list.filter(finished).map(row => row.item)).size, mostly: [...count].sort((a, b) => b[1] - a[1])[0][0], last: Math.max(...list.map(row => row.updated)),
      seconds: list.reduce((sum, row) => sum + (row.parts ? played(partsOf(row)) : finished(row) ? row.over || row.duration : row.duration && !row.over ? Math.min(row.position, row.duration) : row.position), 0)};
  }).sort((a, b) => b.seconds - a.seconds);
}
/* Each person's week in brief, for their line on People ("6 h this week"); none for under a minute (only ticks, say). */
export const weeksInBrief = (rows: Noted[], now: number): Record<string, string> => Object.fromEntries(weeks(rows, now).filter(week => week.seconds >= 60).map(week => [week.person, `${span(week.seconds, 'h')} this week`]));
/* One person's week in full, at the top of their own Activity. */
function WeekOf({week}: {week: Week}) {
  const rest = [week.finished ? `${week.finished} finished` : '', week.plays > 1 ? `pressed play ${week.plays} times` : ''].filter(Boolean).join(' · '), when = week.when ? `${rest ? ', ' : ''}mostly ${week.when}` : '';
  return <><h2 className="sub first">This week</h2><ul className="feed week"><li><div><strong>{week.titles} {week.titles === 1 ? 'title' : 'titles'} · {minutes(week.seconds) < 60 ? '' : 'about '}{span(week.seconds, 'h')}</strong>
    {(rest || when) && <small>{rest}{when}</small>}{week.streak && <small>{week.streak}</small>}<small className="on-device">Mostly on {week.mostly}</small></div></li></ul></>;
}
/* How far in, or, once parts are kept, only the parts played, with a mark where it was left. Shown for past plays too. */
function Bar({play}: {play: Play}) {
  // Each part played names its times in a small tooltip, when pointed at or tapped (a tap focuses it on a phone).
  // Under it, for a play something changed in (changesOf; learned:D-AC-8): a small dot where each change was, with how many when they
  // are several, below the bar so the mark stays the one place that says where it is now. Shown under Watching now, and on a line
  // whose details are unfolded (styles.css): the details say what each was.
  return <span className={`bar${play.parts && play.ticks ? ' ticked' : ''}`} role="progressbar" aria-valuenow={play.progress} aria-valuemin={0} aria-valuemax={100} aria-label={play.clock ? `Now at ${play.clock}` : play.parts ? `${Math.round(play.parts.reduce((sum, [, width]) => sum + width, 0))}% watched, now at ${play.progress}%` : `${play.progress}% watched`}>
    {play.parts ? <>{play.parts.map(([left, width], index) => <i key={left} className="part" tabIndex={play.ranges?.[index] ? 0 : undefined} data-time={play.ranges?.[index]} style={{left: `${left}%`, width: `${width}%`}}/>)}{play.mark !== undefined && <b style={{left: `${play.mark}%`}}/>}{play.ticks?.map(tick => <span key={tick.left} className={`tick${tick.count > 1 ? ' many' : ''}`} aria-hidden="true" style={{left: `${tick.left}%`}}>{tick.count > 1 ? tick.count : ''}</span>)}</> : <i style={{width: `${play.progress}%`}}/>}</span>;
}
/* The title's own picture, as the player apps show it. */
const Picture = ({url}: {url: string}) => <div className="posters" aria-hidden="true"><span style={{backgroundImage: `url(${JSON.stringify(url)})`}}/></div>;
/* One week of Activity as the Worker answers it (worker/api.ts): the week to now, or with `to`, an earlier one. `older`: where the
   next earlier week with anything in it ends; none, `oldest`: when the earliest thing kept is from. */
/* How often a page with something playing reads its feed again (Activity, `moving`): one read of everyone's week was about 600 rows
   (measured 14 Dec: the sittings 313, downloads 72 and the rest), so a page left open on a screen through eight hours of playing
   reads under half a million, a tenth of the day's limit, at worst. */
export const LIVE_EVERY = 60_000;
interface Found {now: number; to?: number; older?: number; oldest?: number; sittings: Noted[]; downloads?: Fetched[]; unreported?: Unreported[]; watchlist?: Tapped[]; signins?: SignedIn[]}
/* A play that went on unreported (`after`) and the app's tick of that title on the same device are one line (owner, 11 Dec): a tick in
   the sitting its reads came after (begun before the first of them, heard within the half hour before it or since: a later tick with
   nothing played folds into it, api.ts, sittingsOf), or a tick alone from when they began to half an hour after the last. Those sittings' own lines go; the line says it was marked as watched. Without a tick it stays a line of its own, beside
   any sitting that played long enough to show. (This week's counts still go by the sittings: weeks.) Never a sitting watched together. */
const bare = (item: string) => item.toLowerCase().replace(/-/g, '');
function playedOn(found: Found): {sittings: Noted[]; unreported: Unreported[]} {
  const gone = new Set<Noted>(), unreported = (found.unreported ?? []).map(row => {
    if (!row.after) return row;
    const ticks = found.sittings.filter(sat => sat.person === row.person && sat.device === row.device && bare(sat.item) === bare(row.item) && ticked(sat) && !sat.undone && !sat.together
      && ((sat.started <= row.at && sat.updated >= row.at - 1800) || (!partsOf(sat).length && sat.started >= row.at && sat.started <= row.last + 1800)));
    for (const sat of ticks) gone.add(sat);
    return ticks.length ? {...row, marked: true} : row;
  });
  return {sittings: found.sittings.filter(sat => !gone.has(sat)), unreported};
}
export const linesOf = (all: Found, code: string, old = false) => {const found = {...all, ...playedOn(all)}; return [...found.sittings.map(row => told(row, found.now, code, old)), ...(found.downloads ?? []).map(row => downloaded(row, found.now, code, old)), ...(found.unreported ?? []).map(row => unreported(row, found.now, code, old)), ...(found.watchlist ?? []).map(row => tappedLine(row, found.now, code, old)), ...(found.signins ?? []).map(row => signedIn(row, found.now, old))].filter((play): play is Play => !!play).sort((a, b) => (b.stamp ?? 0) - (a.stamp ?? 0));};
/* A date in brief: "23 Nov". */
const dated = (seconds: number) => new Date(seconds * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
/* Whose the hub's Activity shows (learned:D-AC-2, owner 9 Dec): one pick of groups and people, everyone in any of them once; nothing
   picked, Everyone. A picked group is whoever is in it now, so someone added to it later shows without picking again. */
type Pick = {kind: 'person' | 'group'; id: string};
const showOf = (picked: Pick[]) => picked.map(item => `${item.kind}:${encodeURIComponent(item.id)}`).join(',');
/* The address keeps it: #/activity?show=group:<id>,person:<id>; the older #/activity/person/<id> and #/activity/group/<id> still read. */
export function pickedOf(hash: string): Pick[] {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?'), parts = path.split('/').filter(Boolean);
  if (parts[0] !== 'activity') return [];
  if ((parts[1] === 'person' || parts[1] === 'group') && parts[2]) return [{kind: parts[1], id: decodeURIComponent(parts[2])}];
  return (new URLSearchParams(query).get('show') ?? '').split(',').flatMap(one => {
    const at = one.indexOf(':'), kind = one.slice(0, at), id = one.slice(at + 1);
    return (kind === 'person' || kind === 'group') && id ? [{kind, id} as Pick] : [];
  });
}
const addressOf = (picked: Pick[]) => `#/activity${picked.length ? `?show=${showOf(picked)}` : ''}`;
/* A pick as the hub has it now: none it does not have, each once, and someone in a picked group folded into it (their own chip goes). */
function tidy(picked: Pick[], hub: Hub): Pick[] {
  const groups = new Set(picked.filter(item => item.kind === 'group' && hub.groups.some(group => group.id === item.id)).map(item => item.id)), seen = new Set<string>();
  return picked.filter(item => {
    const key = `${item.kind}:${item.id}`; if (seen.has(key)) return false; seen.add(key);
    if (item.kind === 'group') return groups.has(item.id);
    const person = hub.people.find(one => one.id === item.id); return !!person && !groups.has(person.groupId);
  });
}
/* "Ada", "Ada and Ben", "Ada, Ben and Cy". */
const andOf = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
/* A pick of people (and, for Activity's Show, groups), closed as one control (learned:D-AC-2): `none` with nothing picked, or a chip for each
   pick (pressed, it goes), then + Add and Clear; on a phone it says how many are picked and the chips wrap under it. Open: a search, then
   what `children` lists for it, each with a tick box (null: nothing matches). It closes as every popover does (useDismiss, src/ui.tsx): a
   press or tap anywhere but its panel and its own buttons (the empty space beside them is outside), the keyboard leaving, or Escape,
   which puts focus back on + Add (on a phone, the count). A tick never closes it: each is a pick of several. A chip with no `remove`
   is picked and stays so (Watched with's people who said yes). Activity's Show, watching together's pick (src/together.tsx), Watched
   with's, a circle's add-people pick and Connect's Add to a circle are this one control. `opened`: open from the start, for a pick
   shown because someone just asked for it (Add to a circle). `actions`: buttons under it that act on the pick, inside it, so pressing
   one is no press outside: the list stays as it is until they act, and nothing moves under the finger (Add to a circle). `onIdle`: once
   it sits closed with nothing picked (its list closed with nothing ticked, the last chip taken off, Clear), for a pick that is only there
   to be made (a circle's add, opened straight onto its list, goes back to its button). */
export function Picker({label, none, search, chips, onClear, children, opened = false, actions, onIdle}: {label: string; none: string; search: string; chips: {key: string; name: string; remove?: () => void}[]; onClear: () => void; children: (match: (name: string) => boolean) => ReactNode; opened?: boolean; actions?: ReactNode; onIdle?: () => void}) {
  const [open, setOpen] = useState(opened), [find, setFind] = useState(''), box = useRef<HTMLDivElement>(null), panel = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement | null>(null);
  // Back to the button it was opened with, or, when that one is gone or hidden now (a first pick shows + Add), the one showing.
  const back = () => [opener.current, ...box.current?.querySelectorAll<HTMLButtonElement>('.show-add, .show-open') ?? []].find(button => button?.isConnected && button.getClientRects().length);
  useDismiss(open, setOpen, node => !!panel.current?.contains(node) || (!!box.current?.contains(node) && !!(node as Element).closest?.('button')), back);
  const opens = (event: {currentTarget: HTMLButtonElement}) => {opener.current = event.currentTarget; if (open) setOpen(false); else {setFind(''); setOpen(true);}};
  useEffect(() => {if (!open && !chips.length) onIdle?.();}, [open, chips.length]);
  const listed = open ? children(name => name.toLowerCase().includes(find.trim().toLowerCase())) : null;
  return <div className={`show-pick${chips.length ? ' some' : ''}`} ref={box}>
    <button type="button" className="show-open" aria-expanded={open} aria-label={`${label}: ${chips.length ? andOf(chips.map(chip => chip.name)) : none}`} onClick={opens}>{chips.length ? `${chips.length} picked` : none}</button>
    {!!chips.length && <div className="show-chips">
      {/* (A chip with nothing to remove it by is one that stays: a Watched with copy someone said yes to is theirs.) */}
      {chips.map(chip => chip.remove ? <button key={chip.key} type="button" className="show-chip" aria-label={`Remove ${chip.name}`} onClick={chip.remove}>{chip.name}<span aria-hidden="true">×</span></button>
        : <span key={chip.key} className="show-chip fixed">{chip.name}</span>)}
      <button type="button" className="show-add" aria-expanded={open} onClick={opens}>+ Add</button>
      <button type="button" className="show-clear" onClick={onClear}>Clear</button>
    </div>}
    {open && <div className="show-panel" role="dialog" aria-label={label} ref={panel}>
      <input type="search" autoFocus placeholder={`${search}…`} aria-label={search} value={find} onChange={event => setFind(event.target.value)}/>
      {listed ?? <p className="muted small">Nothing matches “{find.trim()}”.</p>}
    </div>}
    {actions && <div className="show-actions">{actions}</div>}
  </div>;
}
/* Activity's Show control (Picker). Open: the groups (how many are in each) and the people, under their group's name in the hub's order
   (src/data.ts, inGroups: learned:D-PE-6). While a group is picked, its people show ticked and greyed, "in" it, and cannot be ticked on
   their own: to see only some of a group, unpick it and pick them. With one group there is nothing to pick it for (it is Everyone): only
   people are listed. A search keeps a person under their group's name whether or not the group's name matches. */
function ShowPick({hub, picked, onChange}: {hub: Hub; picked: Pick[]; onChange: (picked: Pick[]) => void}) {
  const shownName = (p: {name: string; alias?: string}) => !hub.together ? (p.alias && p.alias !== p.name ? `${p.name} (${p.alias})` : p.name) : p.alias || p.name;
  const nameOf = (item: Pick) => item.kind === 'group' ? hub.groups.find(one => one.id === item.id)?.name ?? '' : (person => person ? shownName(person) : '')(hub.people.find(one => one.id === item.id));
  const isPicked = (kind: Pick['kind'], id: string) => picked.some(item => item.kind === kind && item.id === id);
  const toggle = (item: Pick) => onChange(isPicked(item.kind, item.id) ? picked.filter(other => other.kind !== item.kind || other.id !== item.id) : tidy([...picked, item], hub));
  const count = (id: string) => {const n = hub.people.filter(person => person.groupId === id).length; return n === 0 ? 'Nobody yet' : n === 1 ? '1 person' : `${n} people`;};
  const line = (person: Person) => {
    const within = isPicked('group', person.groupId) ? hub.groups.find(group => group.id === person.groupId)?.name : undefined;
    return <li key={person.id}><label className={within ? 'within' : undefined}>
      <input type="checkbox" aria-label={within ? `${shownName(person)}, in ${within}` : shownName(person)} checked={!!within || isPicked('person', person.id)} disabled={!!within} onChange={() => toggle({kind: 'person', id: person.id})}/><Avatar name={shownName(person)} avatar={person.avatar} size={24}/><span className="show-name">{shownName(person)}</span>{within && <small>in {within}</small>}</label></li>;
  };
  return <Picker label="Show" none="Everyone" search="Search people and groups" onClear={() => onChange([])}
    chips={picked.map(item => ({key: `${item.kind}:${item.id}`, name: nameOf(item), remove: () => onChange(picked.filter(other => other !== item))}))}>{match => {
      const groups = hub.groups.length > 1 ? hub.groups.filter(group => match(group.name)) : [], people = hub.people.filter(person => match(shownName(person)));
      if (!groups.length && !people.length) return null;
      return <>{!!groups.length && <><h3>Groups</h3><ul>{groups.map(group => <li key={group.id}><label>
        <input type="checkbox" aria-label={`${group.name}, ${count(group.id)}`} checked={isPicked('group', group.id)} onChange={() => toggle({kind: 'group', id: group.id})}/><span className="show-name">{group.name}</span><small>{count(group.id)}</small></label></li>)}</ul></>}
      {!!people.length && (hub.groups.length > 1 ? inGroups(hub.groups, people, line, (group, drawn) => <Fragment key={group.id}><h3>{group.name}</h3><ul>{drawn}</ul></Fragment>) : <><h3>People</h3><ul>{people.map(line)}</ul></>)}</>;
    }}</Picker>;
}
/* People alone (Picker): watching together's pick (src/together.tsx), Watched with's (WatchedWith, below) and a circle's. Closed with nobody picked, `none`. Each person with their picture and, with `where` (the two picks of
   learned:D-PE-16), under their name, the circles they share with whoever is picking ("Den"), or that anyone in
   the hub can find them (learned:D-PE-16): two profiles of one name, two Guests, are told apart by it, never by a TV's name; a chip says
   the circle too while another of that name is listed ("Guest · Den"). `note`: a word of its own after that line ("Added at once" for a
   guest). `fixed`: picked and staying so (no tick to take, no chip to remove). */
export const whereOf = (person: Pickable) => person.circles?.length ? person.circles.join(' · ') : 'Anyone in the hub can find them';
export function PeoplePick({people, picked, onChange, label, none, where, note, fixed = [], opened, actions, onIdle}: {people: Pickable[]; picked: string[]; onChange: (picked: string[]) => void; label: string; none: string; where?: boolean; note?: (person: Pickable) => string | undefined; fixed?: string[]; opened?: boolean; actions?: ReactNode; onIdle?: () => void}) {
  const twice = (person: Pickable) => people.some(other => other.id !== person.id && other.name.toLowerCase() === person.name.toLowerCase());
  const chipOf = (id: string) => {const person = people.find(one => one.id === id); return !person ? '' : twice(person) && person.circles?.length ? `${person.name} · ${person.circles[0]}` : person.name;};
  return <Picker label={label} none={none} search="Search people" opened={opened} actions={actions} onIdle={onIdle} onClear={() => onChange(picked.filter(id => fixed.includes(id)))}
    chips={picked.map(id => ({key: id, name: chipOf(id), ...(fixed.includes(id) ? {} : {remove: () => onChange(picked.filter(other => other !== id))})}))}>{match => {
      const shown = people.filter(person => match(person.name));
      return shown.length ? <ul>{shown.map(person => {const said = [where ? whereOf(person) : '', note?.(person)].filter(Boolean).join(' · '); return <li key={person.id}><label className={fixed.includes(person.id) ? 'within' : undefined}>
        <input type="checkbox" aria-label={said ? `${person.name}, ${said}` : person.name} checked={picked.includes(person.id)} disabled={fixed.includes(person.id)} onChange={() => onChange(picked.includes(person.id) ? picked.filter(id => id !== person.id) : [...picked, person.id])}/><Avatar name={person.name} avatar={person.avatar} size={24}/><span className="show-who"><span className="show-name">{person.name}</span>{said && <small>{said}</small>}</span></label></li>;})}</ul> : null;
    }}</Picker>;
}
/* Watched with… (learned:D-WT-2): whom an entry of theirs was watched with, picked from those they can pick (PeoplePick). Picked to start
   with: everyone it is with already and everyone still asked; someone who said yes stays (their copy is theirs), anyone else can be
   unticked (an ask taken back, a guest's copy gone). Each new person is asked on their own devices; a guest, at once. The Worker takes the
   whole pick (worker/together.ts, shareEntry). */
function WatchedWith({together, play, me, live, toast, onClose, onDone}: {together: NonNullable<Hub['together']>; play: Play; me: string; live: Live; toast: Toast; onClose: () => void; onDone: () => void}) {
  const guest = (id: string) => !!together.people.find(one => one.id === id)?.guest, had = [...(play.with ?? []).filter(id => id !== me), ...(play.asked ?? [])];
  const [picked, setPicked] = useState(had.filter(id => together.people.some(one => one.id === id))), [busy, setBusy] = useState(false);
  const fixed = (play.with ?? []).filter(id => id !== me && !guest(id)), asking = picked.filter(id => !had.includes(id)), named = (ids: string[]) => listed(ids.map(id => together.people.find(one => one.id === id)?.name ?? '').filter(Boolean));
  const save = () => {setBusy(true); void live.call('POST', '/api/together/with', {item: play.item, started: play.started, people: picked}).then(() => {toast(asking.some(id => !guest(id)) ? `Asked ${named(asking.filter(id => !guest(id)))}` : 'Saved'); onDone();}, (error: Error) => toast(error.message, true)).finally(() => setBusy(false));};
  return <Sheet title="Who watched it with you?" onClose={onClose}>
    <p className="muted sheet-lead">{play.asking ?? play.title}, {play.day === 'Earlier this week' || play.dated ? play.when : `${play.day.toLowerCase()} ${play.when}`}.</p>
    {together.people.length ? <>
      <PeoplePick people={together.people} picked={picked} onChange={setPicked} label="Watched with" none="Pick people" where fixed={fixed} note={person => person.guest ? 'Added at once' : undefined}/>
      <p className="muted small watched-with-hint">Each person you pick is asked on their own devices, and it goes into their history once they say yes.{picked.some(guest) ? ' A profile nobody uses as their own, like a TV’s guest, has nobody to ask, so it goes into theirs at once.' : ''}</p>
    </> : <p className="muted">Nobody to pick yet. People in your circles show here, and so does anyone who lets the whole hub find them.</p>}
    {/* Its one finish, Ask or Save: the sheet's × closes it with nothing changed, as every sheet does (learned:D-UI-6). */}
    <div className="split"><button type="button" className="primary" disabled={busy || !together.people.length} onClick={save}>{asking.some(id => !guest(id)) ? 'Ask' : 'Save'}</button></div>
  </Sheet>;
}
export function Activity({hub, personId: tabPerson, groupId: tabGroup, pick, toast, live}: {hub: Hub; personId?: string; groupId?: string; pick?: boolean; toast: Toast; live: Live}) {
  const [title, setTitle] = useState<string | null>(null), [real, setReal] = useState<Play[]>([]), [turn, setTurn] = useState(0), [noted, setNoted] = useState<{now: number; sittings: Noted[]}>({now: 0, sittings: []});
  // Whose lines (learned:D-AC-2): a person's or a group's own tab, else on the hub's Activity what is picked (ShowPick). The address
  // keeps the pick (addressOf), replaced as it changes, so Back from elsewhere and a reload keep it without a history entry per tick;
  // a new address (the Activity link, Back) is read again. The Worker reads that scope alone, in one request (worker/api.ts).
  // An address that picks nothing (the Activity link) opens on the last pick on this browser (lastShow), kept as the pick changes.
  const opened = () => {const said = pickedOf(location.hash); return said.length ? said : pickedOf(`#/activity?show=${lastShow.get(hub.code)}`);};
  const [parts] = useRoute(), [chosen, setChosen] = useState<Pick[]>(() => pick ? opened() : []);
  useEffect(() => {if (pick) setChosen(opened());}, [parts]);
  // As the hub has it now (one it does not have, removed or mistyped, goes), and the address said that way (an older one too).
  const picked = pick ? tidy(chosen, hub) : [], address = addressOf(picked);
  useEffect(() => {if (pick && /^#\/?activity(?:[/?]|$)/.test(location.hash) && location.hash !== address) history.replaceState(history.state, '', address);}, [address, parts]);
  // (Not before the hub's people are known: the pick would read as gone.)
  useEffect(() => {if (pick && hub.code && hub.people.length) lastShow.set(hub.code, showOf(picked));}, [address, hub.people.length]);
  const choose = (next: Pick[]) => setChosen(tidy(next, hub));
  const pickedPeople = picked.filter(item => item.kind === 'person').map(item => item.id), pickedGroups = tabGroup ? [tabGroup] : picked.filter(item => item.kind === 'group').map(item => item.id);
  // One person picked alone reads as their own Activity (their week first, no names on the lines).
  const personId = tabPerson ?? (picked.length === 1 && pickedPeople.length ? pickedPeople[0] : undefined), groupId = tabGroup;
  // Whose lines show: everyone in any group picked (as each is now) and everyone picked, once; null, everyone.
  const shownIds = tabPerson ? new Set([tabPerson]) : pickedGroups.length || pickedPeople.length ? new Set(hub.people.filter(item => pickedPeople.includes(item.id) || pickedGroups.includes(item.groupId)).map(item => item.id)) : null;
  const scopeOf = tabPerson ? `person=${encodeURIComponent(tabPerson)}` : groupId ? `group=${encodeURIComponent(groupId)}` : picked.length ? `show=${showOf(picked)}` : '';
  const asked = (before?: number) => `/api/activity${[before ? `before=${before}` : '', scopeOf].filter(Boolean).reduce((all, part, n) => `${all}${n ? '&' : '?'}${part}`, '')}`;
  // Earlier weeks, each as it was loaded (`to`: its last moment), and where the next one ends or when the earliest kept is from.
  const [earlier, setEarlier] = useState<{to: number; plays: Play[]}[]>([]), [next, setNext] = useState<{older?: number; oldest?: number}>({}), [loading, setLoading] = useState(false);
  const busy = useRef(false), sentinel = useRef<HTMLDivElement>(null), scopeNow = useRef(scopeOf);
  scopeNow.current = scopeOf;
  // "Up to date" answers a press of Refresh alone (`refreshed`): the feed read again after Not me or Watched with says nothing, so the
  // toast that says what was done ("Asked Wren", "Removed from your history") stays its 2.6 s instead of giving way to it at once.
  const refreshed = useRef(false);
  useEffect(() => {
    let on = true;
    void live.call<Found>('GET', asked()).then(found => {if (on) {setNoted(found); setReal(linesOf(found, hub.code)); setEarlier([]); setNext({older: found.older, oldest: found.oldest}); if (refreshed.current) {refreshed.current = false; toast('Up to date');}}}, (error: Error) => toast(error.message, true));
    return () => {on = false;};
  }, [live, turn, scopeOf]);
  // The week before what is shown, once the reader reaches the end (the observer, below) or presses Show earlier: a week at a time,
  // the week default a page's size, not how long anything is kept (learned:D-AC-1).
  const loadEarlier = () => {
    if (!next.older || busy.current) return;
    busy.current = true; setLoading(true);
    // A week asked for before the pick changed is not the new pick's.
    const was = scopeOf;
    void live.call<Found>('GET', asked(next.older)).then(found => {if (scopeNow.current !== was) return; setEarlier(weeks => [...weeks, {to: found.to ?? next.older!, plays: linesOf(found, hub.code, true)}]); setNext({older: found.older, oldest: found.oldest});}, (error: Error) => toast(error.message, true))
      .finally(() => {busy.current = false; setLoading(false);});
  };
  useEffect(() => {
    const at = sentinel.current;
    if (!at || !next.older || loading || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver(seen => {if (seen.some(item => item.isIntersecting)) loadEarlier();}, {rootMargin: '200px'});
    watch.observe(at);
    return () => watch.disconnect();
  }, [next.older, loading]);
  const person = (id: string) => hub.people.find(item => item.id === id);
  // Someone looking at their own page: Not me on a play counted for them (learned:D-WT-1). The names of the others they watched with come
  // from their page's list (Hub.together), the only other people a member's page knows.
  const me = hub.together ? hub.people[0]?.id : undefined, [notMe, setNotMe] = useState<Play | null>(null);
  // A sign-in of several people keeps only those shown: filtered to one person, only their own sign-ins are left.
  const only = (play: Play, keep: (id: string) => boolean): Play[] => {
    if (!play.people) return keep(play.personId) ? [play] : [];
    const people = play.people.filter(keep); return people.length ? [{...play, people, personId: people[0]}] : [];
  };
  const ours = (list: Play[]) => list.flatMap(play => only(play, id => !!person(id))), shownOf = (list: Play[]) => list.flatMap(play => only(play, id => !shownIds || shownIds.has(id)));
  // (The lines of one play watched together are one on everyone's and a group's feed: sharedOnce.)
  const once = (list: Play[]) => personId || shownIds?.size === 1 ? list : sharedOnce(list);
  const plays = once(shownOf(ours(real))), before = earlier.map(week => ({to: week.to, plays: once(shownOf(ours(week.plays)))}));
  const all = ours([...real, ...earlier.flatMap(week => week.plays)]);
  const shownName = (p: {name: string; alias?: string}) => !hub.together ? (p.alias && p.alias !== p.name ? `${p.name} (${p.alias})` : p.name) : p.alias || p.name;
  const name = (id: string) => {const one = person(id); return one ? shownName(one) : hub.together?.people.find(item => item.id === id)?.name ?? hub.together?.now?.people.find(item => item.id === id)?.name ?? '';};
  const faceOf = (id: string) => person(id)?.avatar;
  // One person's Activity opens with their week; the hub's and a group's are only the feed (People says each week in brief).
  const week = personId ? weeks(noted.sittings, noted.now).find(item => item.person === personId) : undefined;
  const now = plays.filter(play => play.live), days = ['Today', 'Yesterday', 'Earlier this week'] as const;
  /* While something shown is playing (heard at the last read, not paused) and the page can be seen, the feed is read again every
     LIVE_EVERY, quietly (owner, 14 Dec: Watching now went stale; learned:D-AC-4): this week's lines alone are replaced, so earlier
     weeks loaded, an open sheet and where the reader is stay as they are; no toast, and a failed read waits for the next. Hidden, it
     waits; seen again, it reads at once. A paused player keeps no page reading: one that reports while paused (Odin) would keep a
     page open on a screen reading all day, for a line that does not move. */
  const moving = noted.sittings.some(row => !row.paused && (!shownIds || shownIds.has(row.person)) && heardNow(row, noted.now)), weeksIn = useRef(0);
  weeksIn.current = earlier.length;
  useEffect(() => {
    if (!moving) return;
    let on = true;
    const was = scopeOf, again = () => {
      if (document.visibilityState !== 'visible') return;
      void live.call<Found>('GET', asked()).then(found => {
        if (!on || scopeNow.current !== was) return;
        setNoted(found); setReal(linesOf(found, hub.code));
        if (!weeksIn.current) setNext({older: found.older, oldest: found.oldest});
      }, () => {/* the next read */});
    }, seen = () => {if (document.visibilityState === 'visible') again();};
    const timer = window.setInterval(again, LIVE_EVERY);
    document.addEventListener('visibilitychange', seen);
    return () => {on = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', seen);};
  }, [moving, live, scopeOf]);
  /* Whose line it is: their name leads the line, in the text colour, and their initial sits on the poster's corner in their own
     colour (sign-ins aside: their picture slot is the person already). Filtered to one person (their own view, or a pick that comes
     to one), both are left out: every line is theirs. */
  const alone = !!personId || shownIds?.size === 1;
  // A play watched together, on everyone's or a group's feed (learned:D-WT-1): whose it was says the starter and how many more ("Nora
  // +2"), one button with every name in its tooltip and a menu of them (WhoMenu); its picture's corner, the first two's initials, then how many more.
  const shared = (play: typeof plays[number]) => !alone && !!play.with && play.with.length > 1;
  const text = (play: typeof plays[number]) => play.people ? <Together people={play.people} name={name} plain={alone}/> : alone ? play.detail
    : shared(play) ? <><WhoMenu ids={play.with!} name={name}/> · {play.detail}</>
    : <><Whose id={play.personId} name={name(play.personId)}/> · {play.detail}</>;
  const badge = (play: typeof plays[number]) => !alone && !play.signin && (shared(play) ? <span className="whose-badge stacked" aria-hidden="true">{play.with!.slice(0, 2).map(id => <Avatar key={id} name={name(id)} size={16}/>)}{play.with!.length > 2 && <b>+{play.with!.length - 2}</b>}</span>
    : <Face id={play.personId} className="whose-badge"><Avatar name={name(play.personId)} avatar={faceOf(play.personId)} size={16}/></Face>);
  // On one person's own, whom a shared play was with, after the device: each a link to their Activity where this page can open it (the
  // manager's; a member's own page opens no one else's, so there the names are plain). Someone whose name this page doesn't have is left out.
  const beside = (play: typeof plays[number]) => {
    const others = alone && play.with && play.with.length > 1 ? play.with.filter(id => id !== play.personId && name(id)) : [];
    return others.length ? <>{others.map((id, at) => <Fragment key={id}>{at ? (at === others.length - 1 ? ' and ' : ', ') : ''}{person(id) && !me ? <Whose id={id} name={name(id)}/> : name(id)}</Fragment>)}</> : undefined;
  };
  // Not me: theirs, on a play counted for them; or, for whoever runs the hub on one person's Activity, on a copy counted for a profile nobody
  // opened as their own (a TV's guest), which has nobody else to say it (learned:D-WT-2).
  const mineToUndo = (play: typeof plays[number]) => play.counted && ((me && play.personId === me) || (!me && !hub.together && alone && person(play.personId)?.joined === false)) ? () => setNotMe(play) : undefined;
  // Watched with (learned:D-WT-2): on their own entries they finished or marked as watched, once there is someone to pick (or it names someone already); who is still asked, on the line itself.
  const [sharing, setSharing] = useState<Play | null>(null);
  const waiting = (play: typeof plays[number]) => alone && play.asked?.length ? listed(play.asked.map(name).filter(Boolean)) || undefined : undefined;
  const lineOn = (play: typeof plays[number]) => <DeviceLine on={play.on} owner={name(play.personId)} where={play.where} version={play.version} changes={play.changes} beside={beside(play)} notMe={mineToUndo(play)}
    waiting={waiting(play)} watchedWith={me && play.askable && play.personId === me && hub.together && (hub.together.people.length || play.with?.length || play.asked?.length) ? () => setSharing(play) : undefined}/>;
  // A sign-in's picture is the person (several people's: nobody's in particular).
  const face = (play: typeof plays[number]) => {const several = !!play.people && play.people.length > 1, tile = <Avatar name={several ? '' : name(play.personId)} avatar={several ? undefined : faceOf(play.personId)} size={30}/>; return alone || several ? tile : <Face id={play.personId}>{tile}</Face>;};
  const head = <div className="activity-bar">
    {pick && hub.people.length > 1 ? <ShowPick hub={hub} picked={picked} onChange={choose}/> : <span/>}
    <button type="button" className="ghost small" onClick={() => {refreshed.current = true; setTurn(turn + 1);}}>Refresh</button>
  </div>;
  // One line of the feed, this week's or an earlier one's.
  const entry = (play: Play) => <li key={play.id}>
    {/* The title's picture everywhere, with whose it is on its corner (badge, above). */}<span className="thumb">{play.signin ? face(play) : play.art ? <Picture url={play.art}/> : <Posters seed={play.title}/>}{badge(play)}</span>
    <div>{play.signin ? <strong className="title">{play.title}</strong> : <button type="button" className="title" onClick={() => setTitle(play.title)}>{play.title}</button>}<small>{text(play)}</small>{play.line && <small>{play.line}</small>}{play.longer && <small>{play.longer}</small>}{lineOn(play)}</div><time>{play.when}</time>{play.parts && <Bar play={play}/>}</li>;
  // Only groups picked, with nobody in any of them.
  const nobody = !!shownIds && !shownIds.size, group = andOf(pickedGroups.map(id => hub.groups.find(item => item.id === id)?.name ?? ''));
  if (!plays.length && !before.some(week => week.plays.length) && !next.older) return <section>{head}<p className="empty">{nobody ? `Nobody is in ${group} yet.` : `Nothing watched yet. It shows up here once ${personId && name(personId) ? name(personId) : 'someone'} presses play.`}</p></section>;
  return <section>
    {head}
    {week && <WeekOf week={week}/>}
    {!!now.length && <><h2 className="sub">Watching now</h2><ul className="now">{now.map(play => <li key={play.id}><span className="now-thumb">{play.art ? <Picture url={play.art}/> : <Posters seed={play.title}/>}{badge(play)}</span><div className="now-text">
      <button type="button" className="title" onClick={() => setTitle(play.title)}>{play.title}</button><small>{text(play)}</small>{play.line && <small>{play.line}</small>}{play.longer && <small>{play.longer}</small>}{lineOn(play)}<time>{play.when}</time>
      <Bar play={play}/></div></li>)}</ul></>}
    {days.map(day => {
      const items = plays.filter(play => play.day === day && !play.live);
      return items.length ? <div key={day}><h2 className="sub">{day}</h2><ul className="feed plays">{items.map(entry)}</ul></div> : null;
    })}
    {/* Earlier weeks, as each was loaded, under the dates they run between. */}
    {before.map(week => week.plays.length ? <div key={week.to}><h2 className="sub">{dated(week.to - 7 * 86400 + 1)} to {dated(week.to)}</h2><ul className="feed plays">{week.plays.map(entry)}</ul></div> : null)}
    {/* The next week loads as the reader reaches this (the observer above); the button does the same from a keyboard or a screen
        reader, or where the observer never fires. With nothing older kept, the page says how far back it goes. */}
    {next.older ? <div className="earlier" ref={sentinel}>{loading ? <p className="muted small" role="status">Loading earlier…</p> : <button type="button" className="ghost small" onClick={loadEarlier}>Show earlier</button>}</div>
      : next.oldest ? <p className="muted small earlier-end">That’s everything since {dated(next.oldest)}.</p> : null}
    <p className="muted small foot">Each time a title is watched, it gets its own entry, with the parts played. Carrying on after half an hour away counts as another time.{plays.some(play => play.down) ? ' A title saved to a device to watch later shows as downloaded once the whole file was read, as a download started when the hub can’t see how far it got, and with where it stopped when it ended early.' : ''}{plays.some(play => play.id.startsWith(UNREPORTED)) ? ' When an app plays something without saying how far it got, its entry says about how long it played.' : ''}</p>
    {notMe && (me ? <Confirm title="Not you?" body={`${notMe.title} comes off your history here, and off your Trakt if it went there. Nothing else changes.`} action="Remove" onClose={() => setNotMe(null)}
      onYes={() => {const play = notMe; setNotMe(null); void live.call('POST', '/api/together/notme', {item: play.item, started: play.started}).then(() => {toast('Removed from your history'); setTurn(turn + 1);}, (error: Error) => toast(error.message, true));}}/>
      : <Confirm title={`Not ${name(notMe.personId)}?`} body={`Nobody uses ${name(notMe.personId)} as their own, so nobody else can say it wasn’t them. ${notMe.title} comes off their history here, and off their Trakt if it went there.`} action="Remove" onClose={() => setNotMe(null)}
        onYes={() => {const play = notMe; setNotMe(null); void live.call('POST', '/api/together/notme', {person: play.personId, item: play.item, started: play.started}).then(() => {toast(`Removed from ${name(play.personId)}’s history`); setTurn(turn + 1);}, (error: Error) => toast(error.message, true));}}/>)}
    {sharing && hub.together && <WatchedWith together={hub.together} play={sharing} me={me!} live={live} toast={toast} onClose={() => setSharing(null)} onDone={() => {setSharing(null); setTurn(turn + 1);}}/>}
    {title && <Sheet title={title} onClose={() => setTitle(null)}>
      <p className="muted sheet-lead">Who watched it</p>
      <ul className="feed plays who">{all.filter(play => play.title === title).map(play => <li key={play.id}><span className="thumb">{personId ? <Avatar name={name(play.personId)} size={30} tile/> : <Face id={play.personId}><Avatar name={name(play.personId)} avatar={faceOf(play.personId)} size={30} tile/></Face>}</span>
        <div><strong className="title">{personId ? name(play.personId) : <Whose id={play.personId} name={name(play.personId)}/>}</strong><small>{play.live ? `${play.detail} · watching now, ${play.clock ? `at ${play.clock}` : `${play.progress}% in`}` : play.detail}</small>{play.line && <small>{play.line}</small>}{play.longer && <small>{play.longer}</small>}<DeviceLine on={play.on} owner={name(play.personId)} where={play.where} version={play.version} changes={play.changes}/></div>
        <time>{play.live || play.quiet || play.dated || play.day === 'Earlier this week' ? play.when : `${play.day}, ${play.when}`}</time>{(play.live || play.parts) && <Bar play={play}/>}</li>)}</ul>
    </Sheet>}
  </section>;
}
