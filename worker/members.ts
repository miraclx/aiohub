/* What a member of a hub is told on their own devices (learned:D-NT-2; src/data.ts, MEMBER_KINDS, each with a switch per device), worked out
   in the same look as the manager's Needs a look lines (needs.ts, from api.ts's needsNow), so it reads nothing more:
   - near: past NEAR of their daily limit today and not at it: "You’ve used 80% of today’s limit, with 20% left." (the share used, whole,
     rounded down, and the rest of the 100). With something added to it today (`extra`: Add 10% today), "More was added to today’s limit.
     You’ve used 90% of it, with 10% left.": a raise that leaves them past NEAR of the new whole is told at once, so they hear what is left.
   - limit: at it: "You’ve reached today’s limit. Plays start again in about 6 hours.", or with something added today "You’ve reached
     today’s limit, with what was added today. ..." A length of time, never a clock time (src/data.ts, inAbout,
     as everywhere the reset is said): the hub cannot be sure of a device's time zone. Limits start again at 00:00 UTC (requests.ts).
     Both are keyed by the UTC day and the whole they are measured against (`limit`: their limit with what was added today), so each
     whole they have today gets its own near and its own reached, once each (learned:D-NT-9: someone who runs out is told each time,
     and warned before). Never again just because time passed.
   - trakt: Trakt asked them to sign in again (the Needs a look line 'trakt-again'): opens their Accounts.
   - silent: an app of theirs stopped reporting plays (the line `silent <device>`): "Looks like you’re watching on Strand, but it isn’t sending
     your progress. Check it’s up to date."
   - refused: Trakt refused their own account in the last day (`refused`, its status: trakt.ts, ACCOUNT_REFUSED), so it isn't taking their
     plays: locked (423), or a list or their watchlist full (420). Theirs alone to put right, so them alone (owner, 11 Dec: learned:D-ST-2).
   - paused: a player of theirs left (owner, 25 Dec: learned:D-NT-2): its reports have kept the same spot for over LEFT (30 minutes),
     paused or saying it plays (a stuck "playing" report counts too: front.ts, `still`), and it still reports often (api.ts, sittingsOf:
     the manager's own rule for `used`, so a sleeping Mac, waking to report once in a while, is never said, but from the first report, not
     from 1,000). Told once for each player and each time it is left (its key holds when it came to rest), at the first of two moments:
     when, at the pace it has kept, it would use up what is left of their daily limit before it starts again (00:00 UTC; only with a
     daily limit and not past it), or when it has been left LONG (2 hours) whatever their limit, so someone with none hears too. Its pace
     is its own: its reports at that spot over how long it has been there, to when it was last heard. Not the quarter hour's fading count
     (`pace`), which is written only with a note, so it reads higher or lower by where the last note fell. Keyed by device and rest, so
     two players left at once are each told (the day's one-of-a-kind does not hold here: on 24 Dec a paused Odin's notice kept a paused
     Strand's from going out for a day). "Strand on your Mac has been paused for 4 hours. Leave the player to save your daily limit;
     you’ll pick up where you left off.", or "has been stopped at the same spot for" when it says it plays; with no daily limit left to
     save (none, or past it), "Leave the player if you’re done; you’ll pick up where you left off." (the hub's budget is never theirs to
     hear of: learned:D-UI-1). Leave the player, not close the app: only the player screen reports (owner, 12 Dec). How long in whole
     hours, or minutes under one (src/data.ts, spanSaid).
   Not while they play nothing (`paused`: Pause playing, theirs or their group's, or they left: the one rule, util.ts, pausedOf,
   beside the seat's pausedSql), and never about any of it: every kind here is about playing, and a group's pause is a pause too.
   - paused, widened (owner, 30 Dec: learned:D-CO-7): their apps busy while nothing of theirs plays (`busy`: src/data.ts, busyOf, at 10 a
     minute or more for half an hour with no report of a play of theirs), at the same two moments by that pace: "Nuvio on your Mac is busy
     while nothing plays. Leave that screen or close the app to save your daily limit." That screen or the app, as what stops one differs
     by app (Fable, 30 Dec). Once a day for each limit they have that day.
   Each kind but the two limits and `paused` at most once a day for each person (by `last`, the kind's last send); the two limits once for
   each day and whole (their key holds both); `paused` once for each player each time it is left; the others once while they stay, as
   Needs a look lines are told, and again only a day after going. Pure: what to send, and what is kept, from what is given. */
import {appOn, inAbout, spanSaid, untilReset} from '../src/data';
export const NEAR = 0.8, DAY = 86400;
/* A player of theirs left on one spot and still reporting often (api.ts, needsNow), by device: since when it has been at that spot and when it
   was last heard (unix seconds), its reports there, and `stuck` when it says it plays (else it is paused). */
export interface Player {device: string; since: number; heard: number; reports: number; stuck?: boolean}
/* Their apps busy while nothing of theirs plays (api.ts, needsNow; src/data.ts, busyOf): at what pace (requests a minute) over the last
   half hour, whether for BUSY_LONG (2 hours) too, and the apps of theirs seen lately ("Nuvio · Mac"). */
export interface Busy {pace: number; long: boolean; devices: string[]}
/* `limit`: their daily limit with what was added to it today (0: none); `extra`: what was added today (requests_people, `extra`). */
export interface Facts {id: string; count: number; limit: number; extra?: number; paused?: boolean; left?: boolean; needs: string[]; refused?: number; players?: Player[]; busy?: Busy}
// A player is left once its reports have kept one spot for over LEFT (seconds): a shorter stop is someone stepping away. Told whatever
// their limit once left LONG.
export const LEFT = 1800, LONG = 7200;
// Whether they have a daily limit with some of it left today.
const room = (person: Facts) => person.limit > 0 && person.count < person.limit;
// Whether a left player, at the pace it has kept there, would use up what is left of their limit before it starts again.
const usesUp = (person: Facts, player: Player, time: number) => room(person) && player.reports / (player.heard - player.since) * untilReset(time) >= person.limit - person.count;
const told = (person: Facts, player: Player, time: number) => time - player.since > LEFT && player.heard > player.since && (usesUp(person, player, time) || time - player.since >= LONG);
export interface Line {person: string; kind: 'near' | 'limit' | 'trakt' | 'silent' | 'refused' | 'paused'; key: string; title: string; body: string; open: string}
// A paused player's device as a member reads it: "Strand · Mac" is "Strand on your Mac"; no device, "One of your apps".
const yourDevice = (device: string) => appOn(device, 'your');
// What Trakt refusing their account is said as, by its status.
export const REFUSED_SAID: Record<number, string> = {423: 'Trakt isn’t taking your plays: your Trakt account is locked.', 420: 'Trakt isn’t taking your plays: a list or your watchlist is full on Trakt.'};
const day = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
/* Each line a member's state says now (`time`: unix seconds). `needs`: the keys of their Needs a look lines. */
export function linesOf(person: Facts, time: number): Line[] {
  if (person.paused || person.left) return [];
  const out: Line[] = [], line = (kind: Line['kind'], key: string, title: string, body: string, open: string) => out.push({person: person.id, kind, key, title, body, open});
  // (Keyed by the day and the whole: a whole raised today is a new one, with its own near and reached.)
  const added = (person.extra ?? 0) > 0, ceiling = `${day(time)} ${person.limit}`;
  if (person.limit > 0 && person.count >= person.limit) line('limit', `limit ${ceiling}`, 'Daily Limit', `You’ve reached today’s limit${added ? ', with what was added today' : ''}. Plays start again ${inAbout(untilReset(time))}.`, '#/me/you');
  else if (person.limit > 0 && person.count >= person.limit * NEAR) {
    const used = Math.floor(person.count / person.limit * 100);
    line('near', `near ${ceiling}`, 'Daily Limit', added ? `More was added to today’s limit. You’ve used ${used}% of it, with ${100 - used}% left.` : `You’ve used ${used}% of today’s limit, with ${100 - used}% left.`, '#/me/you');
  }
  if (person.needs.includes('trakt-again')) line('trakt', 'trakt-again', 'Trakt', 'Trakt needs you to sign in again.', '#/me/accounts');
  else if (person.refused && REFUSED_SAID[person.refused]) line('refused', `refused ${person.refused}`, 'Trakt', REFUSED_SAID[person.refused], '#/me/accounts');
  for (const need of person.needs) if (need.startsWith('silent ')) {const device = need.slice(7), app = device.split(' · ')[0] || 'one of your apps'; line('silent', need, 'Your Apps', `Looks like you’re watching on ${app}, but it isn’t sending your progress. Check it’s up to date.`, '#/me/connect');}
  for (const player of (person.players ?? []).filter(one => told(person, one, time))) {
    const how = player.stuck ? 'has been stopped at the same spot for' : 'has been paused for', leave = room(person) ? 'Leave the player to save your daily limit' : 'Leave the player if you’re done';
    line('paused', `paused ${player.device} ${player.since}`, 'Your Apps', `${yourDevice(player.device)} ${how} ${spanSaid(time - player.since)}. ${leave}; you’ll pick up where you left off.`, '#/me/connect');
  }
  // Their apps busy while nothing plays (owner, 30 Dec: learned:D-CO-7), under the same switch: at the first of the same two moments, by
  // the same pace over the last half hour, or busy for LONG with none left to save. Once a day for each limit they have that day (Add 10%
  // today makes it another), as when it began cannot be told from hour counts.
  const busy = person.busy;
  if (busy && busy.pace > 0 && (room(person) ? busy.pace / 60 * untilReset(time) >= person.limit - person.count : busy.long)) {
    const app = busy.devices.length === 1 ? `${yourDevice(busy.devices[0])} is` : 'Your apps are';
    line('paused', `busy ${day(time)} ${person.limit}`, 'Your Apps', `${app} busy while nothing plays. ${room(person) ? 'Leave that screen or close the app to save your daily limit.' : 'Leave that screen or close the app if you’re done.'}`, '#/me/connect');
  }
  return out;
}
/* - last: a play starting that may use up the rest of their daily limit (owner, 30 Dec, "let a play already under way finish past the
     limit": yes; learned:D-CO-7), told as it starts (front.ts, note: the report that opens a sitting), once a play, opening You. Its need
     is LEAD_RATE reports a minute for what is left of the title, to the reset at most, against what is left as counted (every request,
     one by one: learned:D-CO-9), with nothing added for a count's error. Every app alike: a play under way runs
     to its end, so it is their last of the day. No limit, or past it already: nothing (the gate says so then). */
export const lastPlay = (need: number, left: number) => left > 0 && need >= left;
export const lastPlayNote = (title: string) => ({title: 'Daily Limit', body: `${title || 'This'} is likely your last play today. Your daily limit runs out while it plays, and it still plays to the end.`, open: '#/me/you'});
/* How each kind goes to the push service (needs.ts): how long it may wait there for the device (`ttl`, seconds), and how soon it should
   wake one (`urgency`, RFC 8030). The two limits and `paused` (a left player, apps busy while nothing plays) are about requests going now,
   so they go 'high', as the manager's Needs a look lines do (failover.ts, PUSHED): an iPhone holds a 'normal' one until something else
   wakes it. On 31 Dec (learned:L-NT-01) the owner's near line, sent 16:30, and busy line, sent 17:15, showed at 17:30 beside the
   manager's 'high' reached line, and the paused line sent at 01:45 never showed: its hour at the push service ran out first. The limits
   wait six hours, `paused` an hour (told later, the player may be closed: learned:D-NT-2); the others, a day at 'normal'. */
export const deliveryOf = (kind: Line['kind']): {ttl: number; urgency: 'normal' | 'high'} =>
  kind === 'near' || kind === 'limit' ? {ttl: 6 * 3600, urgency: 'high'} : kind === 'paused' ? {ttl: 3600, urgency: 'high'} : {ttl: DAY, urgency: 'normal'};
/* What is kept between looks, by person and key (`told`) and by person and kind (`last`). */
export interface Told {told: Record<string, number>; last: Record<string, number>}
/* Which of `lines` to send now, and what is kept after: a line already told while it stays is not sent again; nor is a kind sent within a
   day of its last, but for those whose key says when they may come again (KEYED): the two limits, once for each day and whole, and
   `paused`, one for each player each time it is left. What went over a day ago is forgotten. One a kind a person a look, KEYED aside. */
const KEYED: readonly Line['kind'][] = ['near', 'limit', 'paused'];
export function pick(lines: Line[], kept: Partial<Told>, time: number): {send: Line[]; kept: Told} {
  const told: Record<string, number> = {}, last: Record<string, number> = {};
  for (const [key, at] of Object.entries(kept.told ?? {})) if (time - at < DAY) told[key] = at;
  for (const [key, at] of Object.entries(kept.last ?? {})) if (time - at < DAY) last[key] = at;
  const send: Line[] = [];
  for (const line of lines) {
    const key = `${line.person} ${line.key}`, kind = `${line.person} ${line.kind}`;
    if (told[key]) {told[key] = time; continue;}
    if (last[kind] && !KEYED.includes(line.kind)) continue;
    send.push(line); told[key] = time; last[kind] = time;
  }
  return {send, kept: {told, last}};
}
/* Their account's safety (owner, 25 Dec: learned:D-NT-4), told whether or not they are paused: it is not about playing.
   - signin: a player app signed in as them (front.ts, letIn): its app and the device's name as Connect lists them, and when, as a clock
     time in the hub's time zone (year.ts, the zone its manager's page last said), with "UTC" after it when none is known.
   - pin: whoever runs the hub set, changed or took off their profile PIN (api.ts, the person's `pin`); never when they did it themselves.
     The PIN is under Connect (Profile circles), so that is where it says to go. */
export const signedInNote = (app: string, device: string, clock: string) => ({title: 'New Sign-In',
  body: `${app || 'An app'}${device ? ` on ${device}` : ''} signed in as you at ${clock}. Not you? Rotate your app password under Connect.`, open: '#/me/connect'});
export const PIN_NOTES = {
  set: {title: 'Profile PIN Changed', body: 'Your profile PIN was changed. The hub’s manager set a new PIN on your profile; ask them for it, or set your own under Connect.', open: '#/me/connect'},
  removed: {title: 'Profile PIN Removed', body: 'Your profile PIN was removed. The hub’s manager took the PIN off your profile, so anyone at a shared device can now open it. Set a new one under Connect.', open: '#/me/connect'},
} as const;
/* - circle-out: they were taken out of a profile circle by someone else (api.ts, a circle's members): never when they left it themselves.
     Who did it by name, or "Whoever runs the hub". What it means in plain words: their profile is no longer offered on its devices.
   - circle-in: for each of a circle's managers but the one who came in, someone in it now: by accepting an invitation, or added directly by
     whoever runs the hub. No pronoun for them: the hub knows none, so their name is said again. */
/* - pin-tries: their profile PIN typed wrong PIN_TOLD times running on one circle's TVs (front.ts, pinOpens; owner, 25 Dec: learned:D-PE-9),
     told once, as the first hour's wait begins: on which TV (its name as Connect lists it), that it now waits an hour, and that Connect
     (where the notification opens) clears it. No blame: it may have been them, or a child at the remote.
   - circle-manager: they manage a circle now (api.ts, a circle's `managers`, and forgetCircles; owner, 25 Dec: learned:D-NT-4): made so by
     someone (by name, or whoever runs the hub), or handed it because its last manager is no longer in the hub and they have been in it
     longest. What it lets them do, in a few words, and where. */
export const pinTriesNote = (tv: string, wrong: number) => ({title: 'Someone Got Your PIN Wrong',
  body: `${wrong} wrong tries on ${tv || 'a TV'}, so it waits an hour between tries now. Was it you? Clear it in Connect.`, open: '#/me/connect'});
/* - opened: their profile picked on a circle's TV, or switched to there (front.ts, circleToken; owner, 25 Dec: learned:D-NT-4), off until
     they turn it on (src/data.ts, MEMBER_KINDS, optIn): which TV and which circle, and the way to their PIN, as it stands. Never their own
     devices; never when the TV was on them already. Whoever picked it is not known, so it goes whoever it was. */
export const openedNote = (tv: string, circle: string, pin: boolean) => ({title: 'Your Profile Was Opened',
  body: `On ${tv || 'a TV'}, in ${circle}. Wasn’t you? ${pin ? 'Change your PIN' : 'Set a PIN'} in Connect.`, open: '#/me/connect'});
export const managerNote = (circle: string, by: string | null) => ({title: 'Circle Manager',
  body: by === null ? `You manage ${circle} now. Its last manager is no longer in the hub, and you’ve been in the circle longest, so it passed to you. Open it under Connect to invite people or sign its devices out.`
    : `${by || 'The hub’s manager'} made you a manager of ${circle}. Open it under Connect to invite people or sign its devices out.`, open: '#/me/connect'});
export const circleOutNote = (circle: string, by: string) => ({title: 'Removed From a Circle', body: `You’re no longer in ${circle}. ${by || 'The hub’s manager'} removed you from the circle, so your profile isn’t offered on its devices any more.`, open: '#/me/connect'});
export const circleInNote = (name: string, circle: string, invited: boolean) => ({title: 'New in Your Circle', body: invited ? `${name} joined ${circle}. ${name} accepted the invitation and can now pick their profile on the circle’s devices.` : `${name} was added to ${circle}.`, open: '#/me/connect'});
