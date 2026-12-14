/* Watching together (learned:D-WT-1; docs/features.md, Watching together). Someone starts a session on their page and picks people of
   their hub; each is asked on their devices, and counts in it only once they Join. While it runs, the one play that counts for the group
   (the first one playing, front.ts, shared) is written for everyone in it as if each had played it: their history here, their own
   server's watched marks and resume point, their Trakt with its sync on. A session is people and time, never a title or a screen: titles
   change and it stays together; a screen can't be told apart (one Nuvio device id is shared by seven people, learned:D-WT-1).
   It ends when the starter ends it, after IDLE with no play in it moving, or LONGEST after it began, whichever is first (worked out
   when it is next read, so nothing runs on a timer), or as soon as only the starter is left in it. Leave ends it for one person. One
   session per person at a time. Someone leaving is told to the starter alone; the starter ending it, to everyone else still in it; an
   end by itself (IDLE, LONGEST, alone) to nobody. Each change of who is there (a leave, an end) cuts what it counted, so an Activity
   entry names exactly who was there for that stretch (cut).
   It is each person's to turn on (setOpen, owner 10 Dec): off, they are not listed for others to pick, can't be asked, start one or join
   one, and their name reaches no other member's page; turned off in a session, they stay in it.
   This file keeps the sessions; front.ts does the counting, as it notes plays. */
import type {Env} from './util';
import {newId, now} from './util';
import {pushTo} from './push';
import type {Note} from './push';

/* IDLE: nothing in it moving this long ends it. LONGEST: the most a session runs (autoplay overnight). HANDOFF and LEAD_QUIET: when the
   play that counts gives way (free, below). */
export const IDLE = 45 * 60, LONGEST = 8 * 3600, HANDOFF = 60, LEAD_QUIET = 5 * 60;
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
/* A session found over is written as over, once, with why, and what it counted cut where it ended. */
async function settle(env: Env, session: Session, time: number) {
  if (running(session, time) || session.ended) return;
  const at = endOf(session), why = at === session.started + LONGEST ? 'longest' : 'idle';
  const got = await env.DB.prepare('UPDATE together SET ended = ?, why = ? WHERE id = ? AND ended = 0').bind(at, why, session.id).run();
  Object.assign(session, {ended: at, why});
  if (got.meta.changes) await cut(env, session.id, at);
}
/* Per running copy: hub/person with no session, so a play's report costs no read while nobody is watching together (NONE ms). Forgotten
   here when this copy starts or joins one; another copy finds it within NONE. */
const none = new Map<string, number>(), NONE = 20_000;
export const forgetNone = (hub: string, person?: string) => {if (person) none.delete(`${hub}/${person}`); else for (const key of none.keys()) if (key.startsWith(`${hub}/`)) none.delete(key);};
/* The session someone is in now (joined, not left), or null. `quick`: may answer null from what this copy knew a moment ago. */
export async function sessionOf(env: Env, hub: string, person: string, time = now(), quick = false): Promise<Session | null> {
  const key = `${hub}/${person}`;
  if (quick && (none.get(key) ?? 0) > Date.now() - NONE) return null;
  const rows = (await env.DB.prepare('SELECT t.* FROM together_people m JOIN together t ON t.id = m.together WHERE m.hub = ? AND m.person = ? AND m.joined > 0 AND m.left_at = 0 AND t.ended = 0 AND t.started > ? ORDER BY t.started DESC')
    .bind(hub, person, time - LONGEST - 86400).all<Session>()).results;
  let found: Session | null = null;
  for (const session of rows) {if (running(session, time)) found ??= session; else await settle(env, session, time);}
  if (!found) {if (none.size > 5000) none.clear(); none.set(key, Date.now());} else none.delete(key);
  return found;
}
export interface Member {person: string; invited: number; joined: number; answered: number; left_at: number}
export const membersOf = async (env: Env, id: string) => (await env.DB.prepare('SELECT person, invited, joined, answered, left_at FROM together_people WHERE together = ? ORDER BY joined = 0, joined, invited, person').bind(id).all<Member>()).results;
/* Those it counts for now: joined and not left. */
export const inIt = (members: Member[]) => members.filter(member => member.joined > 0 && !member.left_at).map(member => member.person);
const nameOf = async (env: Env, hub: string, person: string) => (await env.DB.prepare('SELECT name FROM people WHERE hub = ? AND id = ?').bind(hub, person).first<{name: string}>())?.name ?? 'Someone';
/* The people of a hub still in it, not `but`, with whether each turned watching together on. */
const others = async (env: Env, hub: string, but: string) => new Map((await env.DB.prepare('SELECT id, together_open FROM people WHERE hub = ? AND id != ? AND left_at = 0').bind(hub, but).all<{id: string; together_open: number}>()).results.map(row => [row.id, !!row.together_open]));
/* Whether someone turned it on: "Let people invite me to watch together", under You. */
const isOpen = async (env: Env, hub: string, person: string) => !!(await env.DB.prepare('SELECT together_open FROM people WHERE hub = ? AND id = ? AND left_at = 0').bind(hub, person).first<{together_open: number}>())?.together_open;
/* Turned on or off by them alone. Off: no new invites; any not answered yet are answered Not now; a session they are in goes on. */
export async function setOpen(env: Env, hub: string, person: string, on: boolean) {
  await env.DB.batch([env.DB.prepare('UPDATE people SET together_open = ? WHERE hub = ? AND id = ?').bind(on ? 1 : 0, hub, person),
    ...(on ? [] : [env.DB.prepare('UPDATE together_people SET answered = ? WHERE hub = ? AND person = ? AND joined = 0 AND answered = 0').bind(now(), hub, person)])]);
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
   for their own other device; these words only when that is not known. Its clip (public/together.mp4) is one fixed video for everyone,
   made with the words of 11 Dec ("Another screen is playing for your watch session. Leave it to play something else."), kept as it is. */
export const GATE_LINES: [string, string] = ['Another screen is leading your watch session.', 'Leave the session to play something else.'];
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

/* Starts a session: the starter in it from now, each person picked asked once on their devices. Where a device shows a notification's
   buttons (Android, a computer; not an iPhone) the invite has Join and Not now, answered from there (public/sw.js; invitedBy): it holds
   the starter's name, as its line says it, and no id. */
export async function start(env: Env, hub: string, starter: string, picked: unknown): Promise<Session> {
  const can = await others(env, hub, starter), people = [...new Set(Array.isArray(picked) ? picked.filter((id): id is string => typeof id === 'string') : [])];
  if (!people.length) throw new Said(400, 'Pick someone to watch with.');
  if (people.length > 20 || people.some(id => !can.has(id))) throw new Said(400, 'Pick people from this hub.');
  if (!await isOpen(env, hub, starter)) throw new Said(403, 'Turn on watch together first.');
  if (people.some(id => !can.get(id))) throw new Said(403, 'Pick people who have turned on watch together.');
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
async function asked(env: Env, hub: string, person: string, id: string, time: number) {
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (session) await settle(env, session, time);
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
  const found = (await env.DB.prepare('SELECT t.* FROM together_people m JOIN together t ON t.id = m.together JOIN people p ON p.hub = t.hub AND p.id = t.starter WHERE m.hub = ? AND m.person = ? AND m.joined = 0 AND m.answered = 0 AND t.ended = 0 AND t.started > ? AND t.started <= ? AND p.name = ?')
    .bind(hub, person, time - LONGEST, before + SKEW, from).all<Session>()).results.filter(one => running(one, time));
  if (!found.length) throw new Said(404, 'That has ended.');
  if (found.length > 1) throw new Said(409, 'Answer it on your page.');
  return found[0].id;
}
/* Join (`yes`) or Not now. Joining while in another session leaves that one (ends it, for its starter). The starter is told who joined.
   What the session counted before they joined is theirs too: the caller copies it (front.ts, copied), from the session's start. */
export async function answer(env: Env, hub: string, person: string, id: string, yes: boolean): Promise<{session: Session; joined: boolean}> {
  const time = now(), {session, me} = await asked(env, hub, person, id, time);
  if (!yes) {if (!me.joined) await env.DB.prepare('UPDATE together_people SET answered = ? WHERE together = ? AND person = ?').bind(time, id, person).run(); return {session, joined: false};}
  if (me.joined && !me.left_at) return {session, joined: false};
  if (!await isOpen(env, hub, person)) throw new Said(403, 'Turn on watch together first.');
  const other = await sessionOf(env, hub, person, time);
  if (other && other.id !== id) await leave(env, hub, person, other.id);
  await env.DB.prepare('UPDATE together_people SET joined = ?, answered = ?, left_at = 0 WHERE together = ? AND person = ?').bind(time, time, id, person).run();
  forgetNone(hub, person);
  await tell(env, hub, session.starter, `${await nameOf(env, hub, person)} joined.`, 'together');
  return {session, joined: true};
}
/* Leave: counting stops for them only, and the starter is told ("Ben left."), once, of someone who had joined. What it counted so far is
   cut then (cut, above): theirs ends there, and the play going on is a new entry for those still in it. Left with only the starter, it
   is over by itself at that moment (why 'alone', owner 11 Dec), telling nobody more: the starter was just told who left, and their play
   goes on as their own. The starter leaving ends it for everyone (End). */
export async function leave(env: Env, hub: string, person: string, id: string) {
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (!session) throw new Said(404, 'That has ended.');
  if (session.starter === person) return end(env, hub, person, id);
  const time = now();
  await settle(env, session, time);
  const gone = await env.DB.prepare('UPDATE together_people SET left_at = ? WHERE together = ? AND person = ? AND left_at = 0 RETURNING joined').bind(time, id, person).first<{joined: number}>();
  if (!gone?.joined || session.ended) return;
  await cut(env, id, time);
  const still = inIt(await membersOf(env, id));
  if (still.length === 1 && still[0] === session.starter) await env.DB.prepare("UPDATE together SET ended = ?, why = 'alone' WHERE id = ? AND ended = 0").bind(time, id).run();
  await tell(env, hub, session.starter, `${await nameOf(env, hub, person)} left.`, 'together');
}
/* Leave from a notification (public/sw.js: its Leave, with no id in it): the session they are in now, if it began before that notification
   was shown (`before`, unix seconds), so an old one never leaves a later session. False when there is none such. */
export async function leaveNow(env: Env, hub: string, person: string, before: number) {
  const session = await sessionOf(env, hub, person);
  if (!session || session.started > before) return false;
  await leave(env, hub, person, session.id);
  return true;
}
/* End: the starter's, for everyone; everyone else still in it is told ("Ada ended the watch session."), once. */
export async function end(env: Env, hub: string, person: string, id: string) {
  // (One that ran out by itself before this is written so first, and nobody is told: an end by itself says nothing.)
  const session = await env.DB.prepare('SELECT * FROM together WHERE id = ? AND hub = ?').bind(id, hub).first<Session>();
  if (session) await settle(env, session, now());
  const time = now(), got = await env.DB.prepare("UPDATE together SET ended = ?, why = 'end' WHERE id = ? AND hub = ? AND starter = ? AND ended = 0").bind(time, id, hub, person).run();
  if (!got.meta.changes && !await env.DB.prepare('SELECT 1 FROM together WHERE id = ? AND hub = ? AND starter = ?').bind(id, hub, person).first()) throw new Said(403, 'Only whoever started it can end it.');
  if (!got.meta.changes) return;
  await cut(env, id, time);
  const others = inIt(await membersOf(env, id)).filter(one => one !== person);
  if (!others.length) return;
  const said = `${await nameOf(env, hub, person)} ended the watch session.`;
  await Promise.all(others.map(one => tell(env, hub, one, said, 'together')));
}
/* A loose hold (owner, 14 Dec; learned:D-WT-1, amended 14 Dec): `lead_stopped` is 0 for a play heard playing or paused, 1 for one that
   said it stopped, and ASKED for a screen that has only asked for a title's versions (PlaybackInfo) and has not been heard playing since.
   Odin asks for a title's versions as its page loads, and asks again while it stays open: on prod (14 Dec, 23:01) a page left open on
   one profile held the session for two minutes against another profile on the same Mac pressing play, served the clip four times. So
   an ask holds loosely: free to everyone (free, below), so any other screen's ask, file or start takes it at once; its own screen's next
   report says what it is (a start or a progress report, playing or paused, holds firmly; a stop or a tick from it is counted for nobody
   and leaves it loose, as nothing was heard playing: front.ts, shared), as does its file read through the hub (front.ts, apart: claimed
   as playing). A new value in the column, not a new column:
   the claim's compare-and-set already reads it. */
export const ASKED = 2;
/* The one moment the play that counts for the group gives way (learned:D-WT-1, amended 11 and 14 Dec): the gate (front.ts, apart) and
   the claim below decide by this alone, so they never disagree. Free when nothing has claimed it yet, whoever played it is no longer in it
   (`members`: those in it now, inIt), its screen has only asked for a title's versions and has not been heard playing since (ASKED,
   above), or its screen said it stopped HANDOFF ago (owner, 11 Dec: a seek far, which Strand sends as a stop and a new start 30 to 40
   seconds later, and the next episode starting, are within it). A play last heard paused holds until its screen stops, or the session
   ends (IDLE with nothing moving, or LONGEST), however long it says nothing (owner, 14 Dec: Nuvio sends its pause and then nothing at
   all, so a pause there freed the session 5 minutes on). Only a play last heard playing gives way once unheard LEAD_QUIET (the app gone
   mid-play without a stop: the slowest app seen, Strand on a Mac, reports every 60 to 70 seconds, so that is four missed reports and a
   blip). Kept in the database (`lead_stopped`, `lead_paused`), as two requests can reach two running copies. Until then its own screen
   alone goes on to anything; others are held to the same title. */
export const free = (session: Session, time: number, members: string[]) => !session.lead_person || !members.includes(session.lead_person) || session.lead_stopped === ASKED
  || (session.lead_stopped ? session.lead_at <= time - HANDOFF : !session.lead_paused && session.lead_at <= time - LEAD_QUIET);
/* The screen whose play counts: that person on that device, by its sign-in (`screen`: devices.ref, front.ts, Seat), never its name
   (owner, 14 Dec: two of one person's devices can have the same name). */
export const leads = (session: Session, person: string, screen: string) => session.lead_person === person && session.lead_on === screen;
/* The play that counts, claimed for this screen: taken when it is this screen's already, or when it is free. Claimed by a play started
   once it is free (its start report: front.ts, shared; or its versions or its file asked for: front.ts, apart), so the first to start has
   it from then and the rest are held; a progress report only keeps it for the screen that has it, so a play already going when someone
   joins never takes the session (owner, 14 Dec). `stopped`: true when the report says it stopped, so it is free again HANDOFF from now
   unless it starts; ASKED when only its versions were asked for (a loose hold, above).
   `moving`: it says it is playing, which keeps the session from going idle. `paused`: it says it is paused, so it holds until it stops
   (free). Written only if the session is still as it was read (`session`, which is kept up to date): two screens claiming at once, one
   wins and the other reads it again, and is refused unless the winner holds loosely. True when this screen leads now. */
export async function claim(env: Env, session: Session, members: string[], person: string, item: string, screen: string, at: number, stopped: boolean | typeof ASKED, moving: boolean, paused = false) {
  for (let tries = 0; tries < 3; tries++) {
    if (session.ended || (!leads(session, person, screen) && !free(session, at, members))) return false;
    const hold = stopped === ASKED ? ASKED : stopped ? 1 : 0;
    const got = await env.DB.prepare(`UPDATE together SET lead_person = ?2, lead_item = ?3, lead_on = ?4, lead_at = ?5, lead_stopped = ?6, lead_paused = ?12, moved = CASE WHEN ?7 THEN max(moved, ?5) ELSE moved END
      WHERE id = ?1 AND ended = 0 AND lead_person IS ?8 AND lead_on IS ?9 AND lead_at = ?10 AND lead_stopped = ?11 AND lead_paused = ?13 RETURNING *`)
      .bind(session.id, person, item, screen, at, hold, moving ? 1 : 0, session.lead_person, session.lead_on, session.lead_at, session.lead_stopped, paused && !hold ? 1 : 0, session.lead_paused ?? 0).first<Session>();
    if (got) {Object.assign(session, got); return true;}
    const again = await env.DB.prepare('SELECT * FROM together WHERE id = ?').bind(session.id).first<Session>();
    if (!again) return false;
    Object.assign(session, again);
  }
  return false;
}
/* Who is playing, told (owner, 11 Dec; words and every switch, 14 Dec): when the play that counts becomes another's (another person or
   screen: the first play of the watch session, or one taking over once it was free) or another title (another film or show: never the
   next episode of the same show), everyone else still in it (`others`, those it can be counted for) gets "Ada is playing Blade Runner."
   ("Ada is playing Late Show S1 E3." for an episode; "... on another screen." when only her screen changed, the title the same, so the
   line says what is new). Whoever it became (owner, 14 Dec), another person or screen taking it, is told too: "You’re leading your watch
   session with Ben and Cyn." (never for their own screen moving to another title: they did that). Never for a pause, a seek, the next
   episode or its own screen starting it again: `said` keeps what was last told (person, screen, title, film or show), so only a change
   says anything, written only if still as read, so two reports at once tell once. Every real switch is told (owner, 14 Dec: it was at
   most once in 5 minutes, so a second switch went unsaid); PLAYING_EVERY is only a floor against a burst (titles tried one after another
   within seconds), for each person, for each of the two notes. Of their 'together' kind, no buttons, opening their page. Called by the
   play's report once it leads (front.ts, shared), so its title is known. */
export const PLAYING_EVERY = 20, PLAYING = 'together-playing', PLAYING_YOU = 'together-playing-you';
export async function nowPlaying(env: Env, hub: string, session: Session, person: string, screen: string, item: string, others: string[]) {
  const was = session.said.split('\n');
  if (was[0] === person && was[1] === screen && was[2] === item) return;
  const play = await env.DB.prepare('SELECT title, detail, art FROM plays WHERE hub = ? AND person = ? AND item = ?').bind(hub, person, item).first<{title: string; detail: string; art: string}>();
  if (!play) return;
  const show = play.art || item, said = [person, screen, item, show].join('\n');
  if (!(await env.DB.prepare('UPDATE together SET said = ? WHERE id = ? AND said = ?').bind(said, session.id, session.said).run()).meta.changes) return;
  const own = was[0] === person && was[1] === screen, same = own && was[3] === show, moved = was[0] === person && was[1] !== screen && was[2] === item;
  session.said = said;
  if (same || !others.length) return;
  const season = /Season (\d+)/.exec(play.detail)?.[1], episode = /Episode (\d+)/.exec(play.detail)?.[1];
  const body = `${await nameOf(env, hub, person)} is playing ${season && episode ? `${play.title} S${season} E${episode}` : play.title}${moved ? ' on another screen' : ''}.`;
  for (const one of others) if (await due(env, hub, one, PLAYING, PLAYING_EVERY)) await tell(env, hub, one, body, 'together');
  if (!own && await due(env, hub, person, PLAYING_YOU, PLAYING_EVERY)) await tell(env, hub, person, `You’re leading your watch session with ${listed(await Promise.all(others.map(one => nameOf(env, hub, one))))}.`, 'together');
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

/* What a person's page shows (src/data.ts, Hub.together): whether they turned it on, the hub's other people who did, to pick from (names
   only: nobody else's name reaches a member's page), whom they last asked (those still on), the session they are in with who is in it and
   who was asked (named, whoever turned it off since), and each running session they were asked into and have not answered. */
export async function shownTo(env: Env, hub: string, person: string, time = now()) {
  // (Not a session recorded afterwards, why 'backfill': the one-off used once, for 8 Dec, kept as it was recorded.)
  const [people, last, mine] = await env.DB.batch([env.DB.prepare('SELECT id, name FROM people WHERE hub = ? AND id != ? AND left_at = 0 AND together_open = 1 ORDER BY created, id').bind(hub, person),
    env.DB.prepare("SELECT m.person FROM together_people m JOIN people p ON p.hub = m.hub AND p.id = m.person AND p.left_at = 0 AND p.together_open = 1 WHERE m.together = (SELECT id FROM together WHERE hub = ?1 AND starter = ?2 AND coalesce(why, '') != 'backfill' ORDER BY started DESC LIMIT 1) AND m.person != ?2").bind(hub, person),
    env.DB.prepare('SELECT together_open FROM people WHERE hub = ? AND id = ?').bind(hub, person)]);
  const session = await sessionOf(env, hub, person, time);
  const pending = (await env.DB.prepare('SELECT t.* FROM together_people m JOIN together t ON t.id = m.together WHERE m.hub = ? AND m.person = ? AND m.joined = 0 AND m.answered = 0 AND t.ended = 0 AND t.started > ? ORDER BY t.started DESC')
    .bind(hub, person, time - LONGEST).all<Session>()).results.filter(one => running(one, time));
  const members = session ? (await membersOf(env, session.id)).filter(member => !member.left_at && (member.joined || !member.answered)) : [];
  // The names of those in their session and of whoever asked them: theirs to see while it runs, on or off since.
  const ids = [...new Set([...members.map(member => member.person), ...pending.map(one => one.starter)])];
  const named = new Map(ids.length ? (await env.DB.prepare('SELECT id, name FROM people WHERE hub = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(hub, JSON.stringify(ids)).all<{id: string; name: string}>()).results.map(row => [row.id, row.name]) : []);
  const withName = (id: string) => named.has(id) ? {name: named.get(id)!} : {};
  return {
    open: !!(mine.results[0] as {together_open: number} | undefined)?.together_open,
    people: people.results as {id: string; name: string}[], last: (last.results as {person: string}[]).map(row => row.person),
    ...(session ? {now: {id: session.id, starter: session.starter, started: session.started, people: members.map(member => ({id: member.person, ...withName(member.person), ...(member.joined ? {joined: true} : {})}))}} : {}),
    invites: pending.map(one => ({id: one.id, starter: one.starter, started: one.started, ...withName(one.starter)})),
  };
}
