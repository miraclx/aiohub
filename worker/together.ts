/* Watching together (learned:D-WT-1; docs/dev/features.md, Watching together). Someone starts a session on their page and picks people of
   their hub; each is asked on their devices, and counts in it only once they Join. While it runs, the one play that counts for the group
   (the first one playing, front.ts, shared) is written for everyone in it as if each had played it: their history here, their own
   server's watched marks and resume point, their Trakt with its sync on. A session is people and time, never a title or a screen: titles
   change and it stays together; a screen can't be told apart (one Nuvio device id is shared by seven people, learned:D-WT-1).
   It ends when the starter ends it, after IDLE with no play in it moving, or LONGEST after it began, whichever is first (worked out
   when it is next read, so nothing runs on a timer), or as soon as only the starter is left in it. Leave ends it for one person. One
   session per person at a time. Someone leaving is told to the starter alone; the starter ending it, to everyone else still in it; an
   end by itself (IDLE, LONGEST, alone) to nobody. Each change of who is there (a leave, an end) cuts what it counted, so an Activity
   entry names exactly who was there for that stretch (cut), and a copy it no longer counts is stopped at once on that person's own
   server and Trakt (closing; owner, 15 Dec).
   Who can be picked (pickable; owner, 26 Dec: learned:D-PE-16, replacing each person's own switch of 10 Dec): anyone someone shares a
   circle with, always, and anyone else in the hub who turned on "Let anyone in the hub find me" (setFindable). Only they are listed, can
   be asked, and have their name on someone's page; anyone may start one, and joining is their own yes.
   Watched with (owner, 26 Dec: learned:D-WT-2), at the end of this file: an entry someone finished or marked as watched, said afterwards
   to have been watched with people they pick. Each is asked, and nothing is written for them until they say yes; then it is copied as
   a late joiner's is (front.ts, copiedWith). Its asks are watch-together records of their own kind (why 'with').
   This file keeps the sessions; front.ts does the counting, as it notes plays. */
import type {Env} from './util';
import {peopleInOrder} from '../src/data';
import {logged, newId, now} from './util';
import {pushTo} from './push';
import type {Note} from './push';
import made from './clips.json';
import {closeCopies, copiedWith, fits, notMe} from './front';
import {ZONE, clockIn, knownZone} from './year';
import {FINISHED_AT, NEAR_END} from '../src/data';

/* IDLE: nothing in it moving this long ends it. LONGEST: the most a session runs (autoplay overnight). LEAD_QUIET: when a play last heard
   playing gives way (free, below). CARRY_ON: how long after its last report the screen that led a title goes on with it unheld (front.ts,
   carriesOn). */
export const IDLE = 45 * 60, LONGEST = 8 * 3600, LEAD_QUIET = 5 * 60, CARRY_ON = 60;
export interface Session {id: string; hub: string; starter: string; started: number; ended: number; why: string | null; moved: number; lead_person: string | null; lead_item: string | null; lead_on: string | null; lead_at: number; lead_stopped: number; lead_paused: number; told: string; said: string}
export class Said extends Error {constructor(public status: number, message: string) {super(message);}}
/* When a session ends, or ended: its end, else IDLE after anything last moved in it (its start, before anything did), at most LONGEST. */
export const endOf = (session: Session) => session.ended || Math.min(Math.max(session.started, session.moved) + IDLE, session.started + LONGEST);
const running = (session: Session, time: number) => !session.ended && time < endOf(session);
/* Who is there changed (learned:D-WT-1, amended 11 Dec: an entry names exactly who was there for that stretch): someone in it left, or it
   ended (End, IDLE, LONGEST, or left with only the starter). Every sitting counted in it so far is cut at that moment, the leaver's and
   everyone else's, and a cut one is never carried on (front.ts, note): a play that goes on becomes a new entry, with whoever is in it
   from then (front.ts, shared), or nobody once it is over. Joining does not cut: a late joiner counts from its start, so their name is
   simply on the entry. Once for each sitting: one cut already keeps its moment. */
const cut = (env: Env, id: string, at: number) => env.DB.prepare('UPDATE sittings SET cut = ?2 WHERE cut = 0 AND (hub, person, item, started) IN (SELECT hub, person, item, started FROM together_plays WHERE together = ?1)').bind(id, at).run();
/* Work that may go on once the answer is given (api.ts: the request's waitUntil); without it, done before. */
export type Later = (work: Promise<unknown>) => void;
/* What is cut is closed at once where it was sent (learned:D-WT-1, amended 15 Dec): each copy still playing on their own server and
   their Trakt is stopped there (front.ts, closeCopies), every one when it ended (`person` ''), else the leaver's and those of their own
   play. Never in the way of the End or Leave it follows: a server or Trakt not answering is only logged. */
const closing = async (env: Env, hub: string, id: string, person: string, later?: Later) => {
  const work = logged('together', closeCopies(env, hub, id, person));
  if (later) later(work); else await work;
};
/* A session found over is written as over, once, with why, and what it counted cut where it ended. */
async function settle(env: Env, session: Session, time: number, later?: Later) {
  if (running(session, time) || session.ended) return;
  const at = endOf(session), why = at === session.started + LONGEST ? 'longest' : 'idle';
  const got = await env.DB.prepare('UPDATE together SET ended = ?, why = ? WHERE id = ? AND ended = 0').bind(at, why, session.id).run();
  Object.assign(session, {ended: at, why});
  if (got.meta.changes) {await cut(env, session.id, at); await closing(env, session.hub, session.id, '', later);}
}
/* Per running copy: hub/person with no session, so a play's report costs no read while nobody is watching together (NONE ms). Forgotten
   here when this copy starts or joins one; another copy finds it within NONE. */
const none = new Map<string, number>(), NONE = 20_000;
export const forgetNone = (hub: string, person?: string) => {if (person) none.delete(`${hub}/${person}`); else for (const key of none.keys()) if (key.startsWith(`${hub}/`)) none.delete(key);};
/* The session someone is in now (joined, not left), or null. `quick`: may answer null from what this copy knew a moment ago. */
export async function sessionOf(env: Env, hub: string, person: string, time = now(), quick = false, later?: Later): Promise<Session | null> {
  const key = `${hub}/${person}`;
  if (quick && (none.get(key) ?? 0) > Date.now() - NONE) return null;
  // The hub's sessions begun lately (together_hub), then whether they are in each (by its key): never every session they were ever in,
  // which grew with each one, read on every report of a play (learned:L-CO-05).
  const rows = (await env.DB.prepare('SELECT t.* FROM together t CROSS JOIN together_people m ON m.together = t.id AND m.person = ?2 WHERE t.hub = ?1 AND t.started > ?3 AND t.ended = 0 AND m.hub = ?1 AND m.joined > 0 AND m.left_at = 0 ORDER BY t.started DESC')
    .bind(hub, person, time - LONGEST - 86400).all<Session>()).results;
  let found: Session | null = null;
  for (const session of rows) {if (running(session, time)) found ??= session; else await settle(env, session, time, later);}
  if (!found) {if (none.size > 5000) none.clear(); none.set(key, Date.now());} else none.delete(key);
  return found;
}
export interface Member {person: string; invited: number; joined: number; answered: number; left_at: number}
export const membersOf = async (env: Env, id: string) => (await env.DB.prepare('SELECT person, invited, joined, answered, left_at FROM together_people WHERE together = ? ORDER BY joined = 0, joined, invited, person').bind(id).all<Member>()).results;
/* Those it counts for now: joined and not left. */
export const inIt = (members: Member[]) => members.filter(member => member.joined > 0 && !member.left_at).map(member => member.person);
const chosenSql = "coalesce(nullif(json_extract(data, '$.alias'), ''), name)";
const nameOf = async (env: Env, hub: string, person: string) => (await env.DB.prepare(`SELECT ${chosenSql} AS name FROM people WHERE hub = ? AND id = ?`).bind(hub, person).first<{name: string}>())?.name ?? 'Someone';
/* Who `person` can pick (owner, 26 Dec: learned:D-PE-16), to watch with now or to say they watched something with: everyone still in the
   hub they share a circle with, always, and everyone else still in it who turned on "Let anyone in the hub find me" (`findable`); never
   themselves. Each by their chosen name, with the names of the circles they share (the picker's second line: two profiles of one name,
   such as two Guests, are told apart by it, never by a TV's name), their group (for the one order: peopleInOrder), whether a person ever
   opened their page as their own (`joined`: a profile nobody did, as a TV's guest, has nobody to ask), and their own picture where they
   share a circle (the circle's TV shows it them already); someone found only by the switch shows the picture drawn from their name. */
export interface Pickable {id: string; grp: string; name: string; circles: string[]; joined: boolean; avatar?: string}
const CIRCLE_MATES = 'SELECT o.person FROM circle_members m JOIN circle_members o ON o.hub = m.hub AND o.circle = m.circle WHERE m.hub = ?1 AND m.person = ?2';
export async function pickable(env: Env, hub: string, person: string): Promise<Map<string, Pickable>> {
  const [people, shared] = await env.DB.batch([
    env.DB.prepare(`SELECT id, grp, ${chosenSql} AS name, joined, json_extract(data, '$.avatar') AS avatar FROM people WHERE hub = ?1 AND id != ?2 AND left_at = 0 AND (findable = 1 OR id IN (${CIRCLE_MATES}))`).bind(hub, person),
    env.DB.prepare('SELECT o.person, c.name FROM circle_members m JOIN circle_members o ON o.hub = m.hub AND o.circle = m.circle AND o.person != m.person JOIN circles c ON c.hub = m.hub AND c.id = m.circle WHERE m.hub = ?1 AND m.person = ?2 ORDER BY c.name, c.id').bind(hub, person)]);
  const circles = new Map<string, string[]>();
  for (const row of shared.results as {person: string; name: string}[]) circles.set(row.person, [...new Set([...(circles.get(row.person) ?? []), row.name])]);
  return new Map((people.results as {id: string; grp: string; name: string; joined: number; avatar: string | null}[]).map(row => {
    const mine = circles.get(row.id) ?? [];
    return [row.id, {id: row.id, grp: row.grp, name: row.name, circles: mine, joined: !!row.joined, ...(mine.length && row.avatar ? {avatar: row.avatar} : {})}];
  }));
}
/* "Let anyone in the hub find me", under You: theirs alone. Off, anyone they share no circle with can no longer pick them, and an invite
   to watch together from such a person that they have not answered yet is answered Not now; one they are in goes on. */
export async function setFindable(env: Env, hub: string, person: string, on: boolean) {
  await env.DB.batch([env.DB.prepare('UPDATE people SET findable = ? WHERE hub = ? AND id = ?').bind(on ? 1 : 0, hub, person),
    ...(on ? [] : [env.DB.prepare(`UPDATE together_people SET answered = ?3 WHERE hub = ?1 AND person = ?2 AND joined = 0 AND answered = 0
      AND EXISTS (SELECT 1 FROM together t WHERE t.id = together_people.together AND t.ended = 0 AND t.why IS NULL AND t.starter NOT IN (${CIRCLE_MATES}))`).bind(hub, person, now())])]);
}

/* A note on someone's devices, of one of their kinds (src/data.ts, MEMBER_KINDS: 'invite', 'together'). Managers get none as managers:
   these go to the person's own sign-ins only. Titled in title case, without a full stop, as Apple's guidelines have a notification's
   title (owner, 11 Dec); the body is a sentence. */
const tell = (env: Env, hub: string, person: string, body: string, kind: 'invite' | 'together', more: Pick<Note, 'act' | 'who'> = {}) => pushTo(env, hub, person, {title: 'Watch Together', body, open: '#/me/you', ttl: 3600, urgency: 'high', ...more}, undefined, kind);
/* A play the gate refused them (front.ts, apart: a title's versions or its file asked for, never its page opened): they are told on their
   devices, of their 'together' kind, as the other watch-session notes are, titled "Watch Together" (owner, 11 Dec: an iPhone shows a
   title on one line, and "You’re watching together with Family TV" was cut short), in the words of the version they were given (`lines`,
   heldBy): "Family TV is leading your watch session. Leave the session to play something else.", "Your other screen is leading ..." for
   their own other screen. It opens their page, whose bar has Leave; a device that shows a notification's buttons (Android, a computer;
   not an iPhone) has Leave on it too, which leaves from there (public/sw.js). At most once in PROMPT_EVERY for each person, by hub and
   person, across running copies (rows_cache, PROMPTED: only when it was last sent; one write a refused ask, and asks are refused only
   while someone tries another title). True when sent. */
export const PROMPT_EVERY = 600, PROMPTED = 'together-prompt';
/* What the gate says (owner, 11 Dec; "leading", 14 Dec), in a held title's version (front.ts, apart: its name, and its video and audio
   tracks' names) and in this note. The version and the note name whoever holds the session (owner, 14 Dec, heldBy): "Ben is leading
   your watch session." for another person in it (members see each other's names on their pages), "Your other screen is leading ..."
   for their own other device; these words only when that is not known. They are its clip's (public/together.mp4, one fixed video for
   everyone), read from worker/clips.json, which the clip is made from (scripts/clips.mjs). */
export const GATE_LINES = made.clips.together.lines as [string, string];
export const OWN_SCREEN = 'Your other screen';
export const heldBy = (who: string): [string, string] => who ? [`${who} is leading your watch session.`, GATE_LINES[1]] : GATE_LINES;
/* Whether a note of this `kind` may go to someone now, at most once in `every` seconds, by hub and person, across running copies
   (rows_cache: only when it was last sent). Taken as it is asked: true once, until `every` has passed. */
const due = async (env: Env, hub: string, person: string, kind: string, every: number) => !!(await env.DB.prepare("INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, '') ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at WHERE rows_cache.at <= excluded.at - ?5")
  .bind(hub, person, kind, now(), every).run()).meta.changes;
export async function refusedPlay(env: Env, hub: string, person: string, lines: [string, string]) {
  if (!await due(env, hub, person, PROMPTED, PROMPT_EVERY)) return false;
  await pushTo(env, hub, person, {title: 'Watch Together', body: lines.join(' '), open: '#/me/you', ttl: PROMPT_EVERY, urgency: 'high', act: 'leave'}, undefined, 'together');
  return true;
}

/* The ids a page sent, each once. */
const idsOf = (picked: unknown) => [...new Set(Array.isArray(picked) ? picked.filter((id): id is string => typeof id === 'string' && !!id) : [])];
/* People picked, each someone of the hub still in it and someone `person` can pick (pickable), at most 20. `kept`: those picked before,
   who stay picked whether or not they can be found now. */
async function pickedFrom(env: Env, hub: string, person: string, people: string[], kept: Set<string> = new Set()) {
  const can = await pickable(env, hub, person), fresh = people.filter(id => !kept.has(id));
  if (people.length > 20 || people.includes(person)) throw new Said(400, 'Pick people from this hub.');
  if (fresh.some(id => !can.has(id))) {
    const inHub = fresh.length ? (await env.DB.prepare('SELECT count(*) AS n FROM people WHERE hub = ?1 AND left_at = 0 AND id IN (SELECT value FROM json_each(?2))').bind(hub, JSON.stringify(fresh)).first<{n: number}>())?.n ?? 0 : 0;
    throw inHub < fresh.length ? new Said(400, 'Pick people from this hub.') : new Said(403, 'Pick people from your circles, or who let anyone in the hub find them.');
  }
  return can;
}
/* Starts a session: the starter in it from now, each person picked asked once on their devices. Where a device shows a notification's
   buttons (Android, a computer; not an iPhone) the invite has Join and Not now, answered from there (public/sw.js; invitedBy): it holds
   the starter's name, as its line says it, and no id. */
export async function start(env: Env, hub: string, starter: string, picked: unknown): Promise<Session> {
  const people = idsOf(picked);
  if (!people.length) throw new Said(400, 'Pick someone to watch with.');
  await pickedFrom(env, hub, starter, people);
  if (await sessionOf(env, hub, starter)) throw new Said(409, 'You’re watching together already. End it first.');
  const id = newId(), time = now();
  await env.DB.batch([env.DB.prepare('INSERT INTO together (id, hub, starter, started) VALUES (?, ?, ?, ?)').bind(id, hub, starter, time),
    env.DB.prepare('INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES (?, ?, ?, ?, ?, ?)').bind(id, hub, starter, time, time, time),
    ...people.map(person => env.DB.prepare('INSERT INTO together_people (together, hub, person, invited) VALUES (?, ?, ?, ?)').bind(id, hub, person, time))]);
  forgetNone(hub, starter);
  const name = await nameOf(env, hub, starter);
  await Promise.all(people.map(person => tell(env, hub, person, `${name} wants to watch together. Join?`, 'invite', {act: 'invite', who: name})));
  return (await env.DB.prepare('SELECT * FROM together WHERE id = ?').bind(id).first<Session>())!;
}
/* A running session someone was asked into, with them as asked. */
async function asked(env: Env, hub: string, person: string, id: string, time: number, later?: Later) {
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (session) await settle(env, session, time, later);
  if (!session || session.ended) throw new Said(410, 'That has ended.');
  const me = await env.DB.prepare('SELECT person, invited, joined, answered, left_at FROM together_people WHERE together = ? AND person = ?').bind(id, person).first<Member>();
  if (!me) throw new Said(404, 'You weren’t asked to that.');
  return {session, me};
}
/* The invite a notification's Join or Not now answers (public/sw.js), which holds no id: the one not answered yet, in a session still
   running, whose starter has the name the notification gave (`from`, as its line said it), begun before it was shown (`before`, unix
   seconds, the device's clock: SKEW of leeway, as it is shown a moment after the session begins). A starter has one session running at
   a time, so that is the one it asked about and never another person's; a later session of theirs only within SKEW of it (theirs too,
   and asking the same). None such (answered already, over, a name changed since): 404; two (two people of one name): 409. Either way
   the notification opens their page, which answers by id. */
export const SKEW = 60;
export async function invitedBy(env: Env, hub: string, person: string, from: string, before: number, time = now()) {
  const found = (await env.DB.prepare(`SELECT t.* FROM together_people m JOIN together t ON t.id = m.together JOIN people p ON p.hub = t.hub AND p.id = t.starter WHERE m.hub = ? AND m.person = ? AND m.joined = 0 AND m.answered = 0 AND t.ended = 0 AND t.started > ? AND t.started <= ? AND ${chosenSql.replace(/data/g, 'p.data').replace(/name/g, 'p.name')} = ?`)
    .bind(hub, person, time - LONGEST, before + SKEW, from).all<Session>()).results.filter(one => running(one, time));
  if (!found.length) throw new Said(404, 'That has ended.');
  if (found.length > 1) throw new Said(409, 'Answer it on your page.');
  return found[0].id;
}
/* Join (`yes`) or Not now. Joining while in another session leaves that one (ends it, for its starter). The starter is told who joined.
   What the session counted before they joined is theirs too: the caller copies it (front.ts, copied), from the session's start. */
export async function answer(env: Env, hub: string, person: string, id: string, yes: boolean, later?: Later): Promise<{session: Session; joined: boolean}> {
  const time = now(), {session, me} = await asked(env, hub, person, id, time, later);
  if (!yes) {if (!me.joined) await env.DB.prepare('UPDATE together_people SET answered = ? WHERE together = ? AND person = ?').bind(time, id, person).run(); return {session, joined: false};}
  if (me.joined && !me.left_at) return {session, joined: false};
  const other = await sessionOf(env, hub, person, time, false, later);
  if (other && other.id !== id) await leave(env, hub, person, other.id, later);
  await env.DB.prepare('UPDATE together_people SET joined = ?, answered = ?, left_at = 0 WHERE together = ? AND person = ?').bind(time, time, id, person).run();
  forgetNone(hub, person);
  await tell(env, hub, session.starter, `${await nameOf(env, hub, person)} joined.`, 'together');
  return {session, joined: true};
}
/* Leave: counting stops for them only, and the starter is told ("Ben left."), once, of someone who had joined. What it counted so far is
   cut then (cut, above): theirs ends there, and the play going on is a new entry for those still in it. Left with only the starter, it
   is over by itself at that moment (why 'alone', owner 11 Dec), telling nobody more: the starter was just told who left, and their play
   goes on as their own. The starter leaving ends it for everyone (End). */
export async function leave(env: Env, hub: string, person: string, id: string, later?: Later) {
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (!session) throw new Said(404, 'That has ended.');
  if (session.starter === person) return end(env, hub, person, id, later);
  const time = now();
  await settle(env, session, time, later);
  const gone = await env.DB.prepare('UPDATE together_people SET left_at = ? WHERE together = ? AND person = ? AND left_at = 0 RETURNING joined').bind(time, id, person).first<{joined: number}>();
  if (!gone?.joined || session.ended) return;
  await cut(env, id, time);
  const still = inIt(await membersOf(env, id));
  const alone = still.length === 1 && still[0] === session.starter;
  if (alone) await env.DB.prepare("UPDATE together SET ended = ?, why = 'alone' WHERE id = ? AND ended = 0").bind(time, id).run();
  await closing(env, hub, id, alone ? '' : person, later);
  await tell(env, hub, session.starter, `${await nameOf(env, hub, person)} left.`, 'together');
}
/* Leave from a notification (public/sw.js: its Leave, with no id in it): the session they are in now, if it began before that notification
   was shown (`before`, unix seconds), so an old one never leaves a later session. False when there is none such. */
export async function leaveNow(env: Env, hub: string, person: string, before: number, later?: Later) {
  const session = await sessionOf(env, hub, person, now(), false, later);
  if (!session || session.started > before) return false;
  await leave(env, hub, person, session.id, later);
  return true;
}
/* End: the starter's, for everyone; everyone else still in it is told ("Ada ended the watch session."), once. */
export async function end(env: Env, hub: string, person: string, id: string, later?: Later) {
  // (One that ran out by itself before this is written so first, and nobody is told: an end by itself says nothing.)
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (session) await settle(env, session, now(), later);
  const time = now(), got = await env.DB.prepare("UPDATE together SET ended = ?, why = 'end' WHERE id = ? AND hub = ? AND starter = ? AND ended = 0").bind(time, id, hub, person).run();
  if (!got.meta.changes && !await env.DB.prepare('SELECT 1 FROM together WHERE id = ? AND hub = ? AND starter = ?').bind(id, hub, person).first()) throw new Said(403, 'Only whoever started it can end it.');
  if (!got.meta.changes) return;
  await cut(env, id, time);
  await closing(env, hub, id, '', later);
  const others = inIt(await membersOf(env, id)).filter(one => one !== person);
  if (!others.length) return;
  const said = `${await nameOf(env, hub, person)} ended the watch session.`;
  await Promise.all(others.map(one => tell(env, hub, one, said, 'together')));
}
/* The one moment the play that counts for the group gives way (learned:D-WT-1, amended 11 and 14 Dec, "only a play leads"): the gate
   (front.ts, apart) and the claim below decide by this alone, so they never disagree. Free: anyone's play started (its start report)
   takes it at once, and nothing is held against anyone. Free when nothing has played in it yet (asking for a title's versions, or
   reading its file through the hub, never leads: Odin asks as a page loads, and again while it is open; Nuvio reads a file mid-play for
   each seek), whoever played it is no longer in it (`members`: those in it now, inIt), or its screen said it stopped (owner, 14 Dec: a
   stop lets go at once; every deliberate switch measured was tried 3.5 to 5 s after the other's stop, and a hand-over a minute on
   served each the clip). A play last heard paused holds until its screen stops, or the session ends (IDLE with nothing moving, or
   LONGEST), however long it says nothing (Nuvio sends its pause and then nothing). A play last heard playing gives way once unheard
   LEAD_QUIET (the app gone mid-play without a stop: the slowest app seen, Strand on a Mac, reports every 60 to 70 seconds, so that is
   four missed reports and a blip). Until then its own screen alone goes on to anything; others are held to the same title or show, but
   for the screen that led a moment before carrying on with its title (front.ts, carriesOn: passed, taking nothing). Kept in the
   database (`lead_stopped`, `lead_paused`), as two requests can reach two running copies. (`lead_stopped` 2, a versions ask's loose
   hold of 14 Dec no longer written, reads as a stop: free.) */
export const free = (session: Session, time: number, members: string[]) => !session.lead_person || !members.includes(session.lead_person) || !!session.lead_stopped
  || (!session.lead_paused && session.lead_at <= time - LEAD_QUIET);
/* The screen whose play counts: that person on that device, by its sign-in (`screen`: devices.ref, front.ts, Seat), never its name
   (owner, 14 Dec: two of one person's devices can have the same name). */
export const leads = (session: Session, person: string, screen: string) => session.lead_person === person && session.lead_on === screen;
/* The play that counts, claimed for this screen: taken when it is this screen's already, or when it is free. Only a play takes it
   (owner, 14 Dec): its start report (front.ts, shared), so the first to start has it from then and the rest are held; a progress
   report, playing or paused, a stop or a tick only keeps or ends it for the screen that has it, and an ask or a file read (front.ts,
   apart) is only checked against it, so a play already going when someone joins (or when the lead stops) never takes the session. `stopped`: the report says it stopped, so it is free from
   now (its screen carrying on within CARRY_ON takes it back with its next start unless another play took it meanwhile).
   `moving`: it says it is playing, which keeps the session from going idle. `paused`: it says it is paused, so it holds until it stops
   (free). Written only if the session is still as it was read (`session`, which is kept up to date): two screens claiming at once, one
   wins and the other reads it again, and is refused. True when this screen leads now. */
export async function claim(env: Env, session: Session, members: string[], person: string, item: string, screen: string, at: number, stopped: boolean, moving: boolean, paused = false) {
  for (let tries = 0; tries < 3; tries++) {
    if (session.ended || (!leads(session, person, screen) && !free(session, at, members))) return false;
    const got = await env.DB.prepare(`UPDATE together SET lead_person = ?2, lead_item = ?3, lead_on = ?4, lead_at = ?5, lead_stopped = ?6, lead_paused = ?12, moved = CASE WHEN ?7 THEN max(moved, ?5) ELSE moved END
      WHERE id = ?1 AND ended = 0 AND lead_person IS ?8 AND lead_on IS ?9 AND lead_at = ?10 AND lead_stopped = ?11 AND lead_paused = ?13 RETURNING *`)
      .bind(session.id, person, item, screen, at, stopped ? 1 : 0, moving ? 1 : 0, session.lead_person, session.lead_on, session.lead_at, session.lead_stopped, paused && !stopped ? 1 : 0, session.lead_paused ?? 0).first<Session>();
    if (got) {Object.assign(session, got); return true;}
    const again = await env.DB.prepare('SELECT * FROM together WHERE id = ?').bind(session.id).first<Session>();
    if (!again) return false;
    Object.assign(session, again);
  }
  return false;
}
/* Who is playing, told (owner, 11 Dec; words and every switch, 14 Dec): when the play that counts becomes another person's (the first play
   of the watch session, or one taking over once it was free) or another title (another film or show: never the next episode of the same
   show), everyone else still in it (`others`, those it can be counted for) gets "Ada is playing Blade Runner." ("Ada is playing Late Show
   S1 E3." for an episode). Whoever it became, when another person took it, is told too: "You’re leading your watch session with Ben and
   Cyn." (never for their own screens: they led already). Never for a pause, a seek, the next episode, its own screen starting it again,
   or the same person moving the same title or show to another of their screens (owner, 14 Dec: nothing new for anyone): `said` keeps what
   was last told (person, screen, title, film or show), so only a change says anything, written only if still as read, so two reports at
   once tell once. Every change is told, never throttled (owner, 14 Dec): only a play leads, so asks and pages tried one after another
   never reach here; a takeover is a real start. Of their 'together' kind, no buttons, opening their page. Called by the play's report
   once it leads (front.ts, shared), so its title is known. */
export async function nowPlaying(env: Env, hub: string, session: Session, person: string, screen: string, item: string, others: string[]) {
  const was = session.said.split('\n');
  if (was[0] === person && was[1] === screen && was[2] === item) return;
  const play = await env.DB.prepare('SELECT title, detail, art FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, person, item).first<{title: string; detail: string; art: string}>();
  if (!play) return;
  const show = play.art || item, said = [person, screen, item, show].join('\n');
  if (!(await env.DB.prepare('UPDATE together SET said = ? WHERE id = ? AND said = ?').bind(said, session.id, session.said).run()).meta.changes) return;
  const theirs = was[0] === person;
  session.said = said;
  if ((theirs && was[3] === show) || !others.length) return;
  const season = /Season (\d+)/.exec(play.detail)?.[1], episode = /Episode (\d+)/.exec(play.detail)?.[1];
  const body = `${await nameOf(env, hub, person)} is playing ${season && episode ? `${play.title} S${season} E${episode}` : play.title}.`;
  await Promise.all(others.map(one => tell(env, hub, one, body, 'together')));
  if (!theirs) await tell(env, hub, person, `You’re leading your watch session with ${listed(await Promise.all(others.map(one => nameOf(env, hub, one))))}.`, 'together');
}
// Names as said in a line: "Ben", "Ben and Cyn", "Ben, Cyn and Dee".
const listed = (names: string[]) => names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? '';
/* A title the starter is told once a session isn't counted for some of them, by their content limit (owner's words, 14 Dec): "Dune won’t
   count for Ben: it’s over their content limit." ("Dune won’t count for Ben and Cyn: it’s over their content limits."). Once per title
   per session, whoever the next skip is. */
export async function overLimit(env: Env, hub: string, session: Session, title: string, people: string[]) {
  if (!people.length || !title) return;
  const got = await env.DB.prepare("UPDATE together SET told = json_insert(told, '$[#]', ?2) WHERE id = ?1 AND NOT EXISTS (SELECT 1 FROM json_each(told) WHERE value = ?2)").bind(session.id, title).run();
  if (!got.meta.changes) return;
  const names = await Promise.all(people.map(person => nameOf(env, hub, person))), list = listed(names);
  await tell(env, hub, session.starter, `${title} won’t count for ${list}: it’s over their content ${names.length > 1 ? 'limits' : 'limit'}.`, 'together');
}

/* What a person's page shows (src/data.ts, Hub.together): whether they let anyone in the hub find them (`findable`), whom they can pick
   (pickable: by chosen name, the circles they share, `guest` for a profile nobody opened as their own, a picture where they share a
   circle; nobody else's name reaches a member's page), whom they last asked into a watch session (those they can still pick), the
   session they are in with who is in it and who was asked (named, whoever can no longer be picked since), each running session they
   were asked into and have not answered, and each Watched with ask waiting on their answer (asks: who asked, named, and the entry).
   `groups`: the hub's group ids in their order (src/data.ts, groupsInOrder), so the people come in the one order every page has
   (peopleInOrder: learned:D-PE-6), with no group named. */
export async function shownTo(env: Env, hub: string, person: string, groups: string[], time = now()) {
  // (Not a session recorded afterwards, why 'backfill' (the one-off used once, for 8 Dec, kept as it was recorded), nor a Watched with ask.)
  const [can, [last, mine]] = await Promise.all([pickable(env, hub, person), env.DB.batch([
    env.DB.prepare("SELECT person FROM together_people WHERE together = (SELECT id FROM together WHERE hub = ?1 AND starter = ?2 AND why IS NOT 'backfill' AND why IS NOT 'with' ORDER BY started DESC LIMIT 1) AND person != ?2").bind(hub, person),
    env.DB.prepare('SELECT findable FROM people WHERE hub = ? AND id = ?').bind(hub, person)])]);
  const session = await sessionOf(env, hub, person, time);
  const pending = (await env.DB.prepare('SELECT t.* FROM together_people m JOIN together t ON t.id = m.together WHERE m.hub = ? AND m.person = ? AND m.joined = 0 AND m.answered = 0 AND t.ended = 0 AND t.started > ? ORDER BY t.started DESC')
    .bind(hub, person, time - LONGEST).all<Session>()).results.filter(one => running(one, time));
  const members = session ? (await membersOf(env, session.id)).filter(member => !member.left_at && (member.joined || !member.answered)) : [];
  const asks = await asksOf(env, hub, person, time);
  // The names of those in their session and of whoever asked them: theirs to see while it runs or the ask waits, found or not since.
  const ids = [...new Set([...members.map(member => member.person), ...pending.map(one => one.starter), ...asks.map(one => one.from)])];
  const named = new Map(ids.length ? (await env.DB.prepare(`SELECT id, ${chosenSql} AS name FROM people WHERE hub = ?1 AND id IN (SELECT value FROM json_each(?2))`).bind(hub, JSON.stringify(ids)).all<{id: string; name: string}>()).results.map(row => [row.id, row.name]) : []);
  const withName = (id: string) => named.has(id) ? {name: named.get(id)!} : {};
  return {
    findable: !!(mine.results[0] as {findable: number} | undefined)?.findable,
    people: peopleInOrder([...can.values()], groups.map(id => ({id})), row => row.grp).map(row => ({id: row.id, name: row.name, ...(row.circles.length ? {circles: row.circles} : {}), ...(row.joined ? {} : {guest: true}), ...(row.avatar ? {avatar: row.avatar} : {})})),
    last: (last.results as {person: string}[]).map(row => row.person).filter(id => can.has(id)),
    ...(session ? {now: {id: session.id, starter: session.starter, started: session.started, people: members.map(member => ({id: member.person, ...withName(member.person), ...(member.joined ? {joined: true} : {})}))}} : {}),
    invites: pending.map(one => ({id: one.id, starter: one.starter, started: one.started, ...withName(one.starter)})),
    asks: asks.map(one => ({id: one.id, from: one.from, ...withName(one.from), title: one.title, at: one.at})),
  };
}

/* ---------- Watched with (owner, 26 Dec: learned:D-WT-2) ----------
   An entry of someone's own Activity they finished or marked as watched (any app's tick, a cinema watch ticked afterwards among them)
   offers Watched with… in its details. They pick people (pickable, as for a watch session); each is asked, and nothing is written for
   anyone until they say yes. Then watch together's own copy runs for that entry (front.ts, copiedWith): their history here, their
   server's watched mark, their Trakt with its sync on, and so their picks. An entry is what Activity's line is, or, for episodes ticked
   in one go (a whole season ticked, or a run of ticks each within BURST of the last: burstOf), all of them: one ask, one notification
   ("Ada says you watched Severance, Season 1 with them"), one answer. One record an entry (`together`, why 'with': its asker the
   starter, begun when the entry began and ended when it was last heard, `lead_item` its first title, every sitting of it linked), so
   "with Ada", "Ada +3", Not me and its undo are watch together's own (api.ts, sittingsOf; front.ts, notMe), each episode on its own.
   - Asked: their devices are told, of their own kind ('with'), with Yes, I did and No, I didn't where a device shows a notification's
     buttons; the same two at the top of their own page (Needs a look, src/pages.tsx). An ask waits ASK_FOR, then is gone by itself
     (worked out as it is read: nothing runs on a timer).
   - A profile nobody opened as their own (`joined` 0: a guest, a TV's) has nobody to answer: it is copied at once. The asker can untick
     it (its copy goes, as Not me takes it), and whoever runs the hub has Not me on it.
   - Someone over their content limit for the title is never asked and nothing is kept of them; a No, an ask run out, and they read the
     same to the asker: never named again on the entry. The asker's line says "waiting on Ben" while an ask waits, then names only those
     who said yes.
   - Each person is asked once for an entry (unticked and ticked again, an ask still waiting is only kept again, never sent twice); No is
     final for it; at most ASKS_WAITING asks from one person wait on another; a copy they said yes to is theirs, and only their Not me
     takes it. */
export const ASK_FOR = 7 * 86400, ASKS_WAITING = 5;
interface Asked {id: string; from: string; title: string; at: number; invited: number}
/* The asks waiting on `person`: not answered, not taken back by the asker, asked within ASK_FOR, of an entry the asker still has. Newest first. */
async function asksOf(env: Env, hub: string, person: string, time: number): Promise<Asked[]> {
  const rows = (await env.DB.prepare(`SELECT t.id, t.starter AS "from", m.invited FROM together_people m JOIN together t ON t.id = m.together
    WHERE m.hub = ?1 AND m.person = ?2 AND m.joined = 0 AND m.answered = 0 AND m.left_at = 0 AND m.invited > ?3 AND t.why = 'with' ORDER BY m.invited DESC`).bind(hub, person, time - ASK_FOR).all<{id: string; from: string; invited: number}>()).results;
  const entries = await entriesOf(env, hub, rows.map(row => row.id));
  return rows.flatMap(row => {const entry = entries.get(row.id); return entry ? [{...row, title: groupSaid(entry), at: Math.max(...entry.map(one => one.updated))}] : [];});
}
/* The asker's sittings each Watched with record stands for, still in their history, by record. (`+t.hub`, here and in waitingOn: by
   the records' own ids, never every one of the hub's.) */
async function entriesOf(env: Env, hub: string, records: string[]) {
  const out = new Map<string, Tick[]>();
  if (!records.length) return out;
  const rows = (await env.DB.prepare(`SELECT l.together, s.item, s.started, s.updated, s.parts, p.title, p.detail FROM together_plays l JOIN together t ON t.id = l.together AND t.starter = l.person
    JOIN sittings s ON s.hub = l.hub AND s.person = l.person AND s.item = l.item AND s.started = l.started JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    WHERE l.together IN (SELECT value FROM json_each(?2)) AND +t.hub = ?1 AND s.undone = 0 ORDER BY s.started, s.item`).bind(hub, JSON.stringify(records)).all<Tick & {together: string}>()).results;
  for (const {together, ...row} of rows) out.set(together, [...(out.get(together) ?? []), row]);
  return out;
}
/* Episodes ticked in one go are one entry (owner, 26 Dec): the ticks alone (nothing played in them) of one show by one person, each
   within BURST of the one before, as a whole season ticked in an app (front.ts: every episode at one time) or one tick after another
   is. `rows`: that person's own sittings, none in a watch session; `row` among them. Anything else is an entry of its own. */
export const BURST = 600;
export interface Tick {item: string; started: number; updated: number; parts: string | null; title: string; detail: string}
const tickAlone = (row: Tick) => !!row.parts && row.parts.split(' ').every(part => part === 'marked') && /Episode \d+/.test(row.detail);
export function burstOf<T extends Tick>(rows: T[], row: T): T[] {
  if (!tickAlone(row)) return [row];
  const same = rows.filter(one => tickAlone(one) && one.title === row.title).sort((a, b) => a.started - b.started || a.item.localeCompare(b.item));
  let from = same.findIndex(one => one.item === row.item && one.started === row.started), to = from;
  if (from < 0) return [row];
  while (from > 0 && same[from].started - same[from - 1].started <= BURST) from--;
  while (to < same.length - 1 && same[to + 1].started - same[to].started <= BURST) to++;
  return same.slice(from, to + 1);
}
/* An entry as its line and its ask say it: a film by its name, an episode as its show and where it is in it ("Late Show S1 E3"), and
   episodes ticked in one go as their show and season ("Severance, Season 1", or "Severance, Seasons 1 and 2"). */
export function groupSaid(rows: {title: string; detail: string}[]) {
  if (rows.length === 1) return titleSaid(rows[0].title, rows[0].detail);
  const seasons = [...new Set(rows.map(row => /Season (\d+)/.exec(row.detail)?.[1]).filter((n): n is string => !!n))].sort((a, b) => Number(a) - Number(b));
  return seasons.length === 1 ? `${rows[0].title}, Season ${seasons[0]}` : `${rows[0].title}, Seasons ${listed(seasons)}`;
}
/* A title as a line says it: a film by its name, an episode as its show and where it is in it ("Late Show S1 E3"). */
const titleSaid = (title: string, detail: string) => {const season = /Season (\d+)/.exec(detail)?.[1], episode = /Episode (\d+)/.exec(detail)?.[1]; return season && episode ? `${title} S${season} E${episode}` : title;};
/* When an entry was, as a day is said on the site (src/activity.tsx, dayOf): "today", "yesterday", "on Monday" within the week, "on Mon,
   23 Nov" before, in the hub's time zone (year.ts, ZONE: its manager's browser's; UTC when none is known). */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function daySaid(at: number, time: number, zone: string | null) {
  const clock = clockIn(zone), then = Date.parse(clock(at).day), today = Date.parse(clock(time).day), days = Math.round((today - then) / 86400000), date = new Date(then);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : days <= 6 ? `on ${WEEKDAYS[date.getUTCDay()]}` : `on ${WEEKDAYS[date.getUTCDay()].slice(0, 3)}, ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}
const zoneOf = async (env: Env, hub: string) => knownZone((await env.DB.prepare("SELECT items FROM rows_cache WHERE hub = ? AND person = '#hub' AND kind = ?").bind(hub, ZONE).first<{items: string}>())?.items);
/* The ask, said (owner's words, 26 Dec): titled "Watched With Ada" (title case, no full stop, as every notification's title), "Ada says you
   watched Dune: Part Two with them yesterday." Opens their page, whose Needs a look has the same two answers. */
export const askNote = (name: string, title: string, when: string) => ({title: `Watched With ${name}`, body: `${name} says you watched ${title} with them ${when}.`});
/* An entry of `person`'s own, as Watched with takes it: theirs (never a copy counted for them), still in their history, finished or
   ticked as watched, and not part of a watch session (one record of who was there for each entry). With its record, if it has one, and
   every sitting it stands for: the record's, or the tick's whole burst (burstOf) of sittings in no record yet. */
interface Entry {items: Tick[]; together: string | null}
const DONE_SQL = `s.item, s.started, s.updated, s.position, s.parts, s.reached, s.undone, p.duration, p.over, p.title, p.detail, t.together, t.lead, g.why FROM sittings s JOIN plays p ON p.hub = s.hub AND p.person = s.person AND p.item = s.item
    LEFT JOIN together_plays t ON t.hub = s.hub AND t.person = s.person AND t.item = s.item AND t.started = s.started LEFT JOIN together g ON g.id = t.together`;
type Done = Tick & {position: number; reached: number; undone: number; duration: number; over: number; together: string | null; lead: string | null; why: string | null};
export async function entryOf(env: Env, hub: string, person: string, item: string, started: number): Promise<Entry> {
  const row = await env.DB.prepare(`SELECT ${DONE_SQL} WHERE s.hub = ? AND s.person = ? AND s.item = ? AND s.started = ?`).bind(hub, person, item, started).first<Done>();
  if (!row || row.undone) throw new Said(404, 'That isn’t in your Activity.');
  if (row.together && (row.why !== 'with' || row.lead !== person)) throw new Said(409, 'That was watched together already, so it says who with.');
  const marked = (row.parts ?? '').split(' ').includes('marked'), done = marked || (row.over ? row.reached > 0 && row.position >= row.reached * NEAR_END : row.duration > 0 && row.position >= row.duration * FINISHED_AT);
  if (!done) throw new Said(409, 'Only something you finished or marked as watched can say who watched it with you.');
  if (row.together) return {items: (await entriesOf(env, hub, [row.together])).get(row.together) ?? [row], together: row.together};
  // (Their own sittings around it, for a burst of ticks: those in no record and no watch session.)
  const near = (await env.DB.prepare(`SELECT ${DONE_SQL} WHERE s.hub = ? AND s.person = ? AND s.started BETWEEN ? AND ?`).bind(hub, person, started - 6 * 3600, started + 6 * 3600).all<Done>()).results
    .filter(one => !one.undone && !one.together);
  return {items: burstOf(near, near.find(one => one.item === row.item && one.started === row.started) ?? row), together: null};
}
/* Who an entry is shared with now (the page's sheet sends whom it has picked, whole). Someone picked for the first time is asked (a
   guest: copied at once); someone over their content limit is left out, with nothing kept. Someone the sheet no longer picks: an ask
   still waiting is taken back (kept, so ticking them again keeps it again and sends nothing); a guest's copy goes (as Not me takes it);
   anyone who said yes stays (theirs to take back). Refused whole when an ask would be past ASKS_WAITING for someone. */
export async function shareEntry(env: Env, hub: string, asker: string, item: string, started: number, picked: unknown, later?: Later) {
  const entry = await entryOf(env, hub, asker, item, started), people = idsOf(picked), time = now(), first = entry.items[0];
  const began = Math.min(...entry.items.map(one => one.started)), ended = Math.max(...entry.items.map(one => one.updated)), said = groupSaid(entry.items);
  let id = entry.together;
  const members = id ? await membersOf(env, id) : [], had = new Map(members.map(member => [member.person, member]));
  const can = await pickedFrom(env, hub, asker, people, new Set(had.keys()));
  const guests = new Set((await env.DB.prepare('SELECT id FROM people WHERE hub = ?1 AND joined = 0 AND id IN (SELECT value FROM json_each(?2))').bind(hub, JSON.stringify([...new Set([...people, ...had.keys()])])).all<{id: string}>()).results.map(row => row.id));
  // (Ticked again: an ask taken back while it still waits is kept again, never sent again; a guest's copy unticked is made again.)
  const fresh = people.filter(person => !had.has(person)), again = people.filter(person => {const one = had.get(person); return !!one && one.left_at > 0 && (guests.has(person) || (!one.joined && !one.answered && one.invited > time - ASK_FOR));});
  // (Over their content limit: never asked, nothing kept. One that doesn't fit stays out, as a No does.)
  const fitting: string[] = [];
  for (const person of [...fresh, ...again]) if (await fits(env, hub, person, first.item, `with:${asker}:${first.item}:${began}`)) fitting.push(person);
  const asking = fitting.filter(person => fresh.includes(person) && !guests.has(person));
  for (const person of asking) {
    const waiting = (await env.DB.prepare("SELECT count(*) AS n FROM together_people m JOIN together t ON t.id = m.together WHERE m.hub = ?1 AND m.person = ?2 AND m.joined = 0 AND m.answered = 0 AND m.left_at = 0 AND m.invited > ?3 AND t.why = 'with' AND t.starter = ?4")
      .bind(hub, person, time - ASK_FOR, asker).first<{n: number}>())?.n ?? 0;
    if (waiting >= ASKS_WAITING) throw new Said(429, `${can.get(person)?.name ?? 'They'} hasn’t answered your last ${ASKS_WAITING} yet. Once they answer one, you can ask again.`);
  }
  const writes: D1PreparedStatement[] = [];
  if (!id && fitting.length) {
    id = newId();
    writes.push(env.DB.prepare("INSERT INTO together (id, hub, starter, started, ended, why, lead_person, lead_item, lead_at) VALUES (?1, ?2, ?3, ?4, ?5, 'with', ?3, ?6, ?4)").bind(id, hub, asker, began, Math.max(ended, began + 1), first.item),
      env.DB.prepare('INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES (?, ?, ?, ?, ?, ?)').bind(id, hub, asker, time, time, time),
      ...entry.items.map(one => env.DB.prepare('INSERT OR IGNORE INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES (?1, ?2, ?3, ?4, ?5, ?2, ?4)').bind(hub, asker, one.item, one.started, id)));
  }
  for (const person of fitting) writes.push(fresh.includes(person)
    ? env.DB.prepare('INSERT OR IGNORE INTO together_people (together, hub, person, invited, joined, answered) VALUES (?, ?, ?, ?, ?, ?)').bind(id, hub, person, time, guests.has(person) ? time : 0, guests.has(person) ? time : 0)
    : guests.has(person) ? env.DB.prepare('UPDATE together_people SET left_at = 0, joined = ?3, answered = ?3 WHERE together = ?1 AND person = ?2').bind(id, person, time)
    : env.DB.prepare('UPDATE together_people SET left_at = 0 WHERE together = ?1 AND person = ?2').bind(id, person));
  // (A guest's copy unticked is no longer one they were in: joined 0, as for anyone never in it.)
  const dropped = members.filter(one => one.person !== asker && !people.includes(one.person) && !one.left_at && (!one.joined ? !one.answered : guests.has(one.person)));
  for (const one of dropped) writes.push(env.DB.prepare('UPDATE together_people SET left_at = ?3, joined = 0 WHERE together = ?1 AND person = ?2').bind(id, one.person, time));
  if (writes.length) await env.DB.batch(writes);
  const session = id ? (await env.DB.prepare('SELECT * FROM together WHERE id = ?').bind(id).first<Session>())! : null;
  // A guest's copy, made now; one unticked, taken back (front.ts, notMe: their history here, their Trakt, their server as far as it changed it).
  for (const one of dropped.filter(one => one.joined)) for (const each of entry.items) await notMe(env, hub, one.person, each.item, each.started);
  const work = (async () => {for (const person of fitting.filter(person => guests.has(person))) await copiedWith(env, hub, session!, person);})();
  if (later) later(work); else await work;
  if (asking.length) {
    const name = await nameOf(env, hub, asker), note = askNote(name, said, daySaid(ended, time, await zoneOf(env, hub)));
    await Promise.all(asking.map(person => pushTo(env, hub, person, {...note, open: '#/me/activity', ttl: ASK_FOR, urgency: 'normal', act: 'with', who: name, what: said}, undefined, 'with')));
  }
}
/* Yes, I did (`yes`) or No, I didn't, from the one asked: once. Yes copies that entry for them (front.ts, copiedWith); No is final for it.
   Taken back by the asker, run out, or answered already: gone. True when it was copied. */
export async function answerAsk(env: Env, hub: string, person: string, id: string, yes: boolean, later?: Later) {
  const time = now(), row = await env.DB.prepare("SELECT t.*, m.invited, m.joined, m.answered, m.left_at FROM together_people m JOIN together t ON t.id = m.together WHERE m.together = ?1 AND m.person = ?2 AND t.hub = ?3 AND t.why = 'with'")
    .bind(id, person, hub).first<Session & {invited: number; joined: number; answered: number; left_at: number}>();
  if (!row || person === row.starter) throw new Said(404, 'You weren’t asked about that.');
  if (row.joined && yes) return false;
  if (row.joined || row.answered || row.left_at || row.invited <= time - ASK_FOR) throw new Said(410, 'That ask has gone.');
  const got = await env.DB.prepare('UPDATE together_people SET answered = ?3, joined = ?4 WHERE together = ?1 AND person = ?2 AND joined = 0 AND answered = 0 AND left_at = 0').bind(id, person, time, yes ? time : 0).run();
  if (!yes || !got.meta.changes) return false;
  const {invited: _i, joined: _j, answered: _a, left_at: _l, ...session} = row, work = copiedWith(env, hub, session, person);
  if (later) later(logged('together', work)); else await work;
  return true;
}
/* The ask a notification's Yes, I did or No, I didn't answers (public/sw.js), which holds no id: the one waiting on them from whoever has the
   name it gave (`from`), of the title as it said it (`what`), asked before it was shown (`before`, SKEW of leeway). None: 404; two (the same
   title twice from one person, or two people of one name): 409. Either way the notification opens their page, which answers by id. */
export async function askedBy(env: Env, hub: string, person: string, from: string, what: string, before: number, time = now()) {
  const found = (await asksOf(env, hub, person, time)).filter(one => one.title === what && one.invited <= before + SKEW);
  const names = new Map(found.length ? (await env.DB.prepare(`SELECT id, ${chosenSql} AS name FROM people WHERE hub = ?1 AND id IN (SELECT value FROM json_each(?2))`).bind(hub, JSON.stringify([...new Set(found.map(one => one.from))])).all<{id: string; name: string}>()).results.map(row => [row.id, row.name]) : []);
  const theirs = found.filter(one => names.get(one.from) === from);
  if (!theirs.length) throw new Said(404, 'That ask has gone.');
  if (theirs.length > 1) throw new Said(409, 'Answer it on your page.');
  return theirs[0].id;
}
/* What the asker's own line says of an entry's asks (api.ts, sittingsOf): who is still asked and not answered, by record. */
export async function waitingOn(env: Env, hub: string, records: string[], time = now()) {
  if (!records.length) return new Map<string, string[]>();
  const rows = (await env.DB.prepare("SELECT m.together, m.person FROM together_people m JOIN together t ON t.id = m.together WHERE m.together IN (SELECT value FROM json_each(?2)) AND +t.hub = ?1 AND t.why = 'with' AND m.person != t.starter AND m.joined = 0 AND m.answered = 0 AND m.left_at = 0 AND m.invited > ?3 ORDER BY m.invited, m.person")
    .bind(hub, JSON.stringify(records), time - ASK_FOR).all<{together: string; person: string}>()).results;
  const out = new Map<string, string[]>();
  for (const row of rows) out.set(row.together, [...(out.get(row.together) ?? []), row.person]);
  return out;
}
