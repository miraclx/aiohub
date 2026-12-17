/* What a member of a hub is told on their own devices (learned:D-NT-2; src/data.ts, MEMBER_KINDS, each with a switch per device), worked out
   in the same look as the manager's Needs a look lines (needs.ts, from api.ts's needsNow), so it reads nothing more:
   - near: past NEAR of their daily limit today and not at it: "You’ve used 80% of today’s limit." (the share used, whole, rounded down).
   - limit: at it: "You’ve reached today’s limit. Plays start again in about 6 hours." A length of time, never a clock time (src/data.ts, inAbout,
     as everywhere the reset is said): the hub cannot be sure of a device's time zone. Limits start again at 00:00 UTC (requests.ts).
   - trakt: Trakt asked them to sign in again (the Needs a look line 'trakt-again'): opens their Accounts.
   - silent: an app of theirs stopped reporting plays (the line `silent <device>`): "Looks like you’re watching on Strand, but it isn’t sending
     your progress. Check it’s up to date."
   - refused: Trakt refused their own account in the last day (`refused`, its status: trakt.ts, ACCOUNT_REFUSED), so it isn't taking their
     plays: locked (423), or a list or their watchlist full (420). Theirs alone to put right, so them alone (owner, 11 Dec: learned:D-ST-2).
   - paused: a player of theirs left paused and still reporting often (api.ts, sittingsOf: the manager's own rule for `used`, so a sleeping
     Mac, waking to report once in a while, is never said, but from the first report, not from 1,000), for 15 minutes or more (SETTLED), that
     at the pace it has kept would use up what is left of their daily limit before it starts again (00:00 UTC). Only with a daily limit and
     not past it (`limit` says that): with none, nothing of theirs is used up, and the hub's budget is never theirs to hear of
     (learned:D-UI-1); the manager's line says it. Keyed by device as `silent` is: "Strand on your Mac has been paused for 4 hours. Leave
     the player to save your daily limit; you’ll pick up where you left off." Leave the player, not close the app: only the player screen
     reports (owner, 12 Dec: learned:D-NT-2). How long in whole hours, or minutes under one (src/data.ts, spanSaid).
     Its pace is the pause's own: its reports over its length to when it was last heard. Not the quarter hour's fading count (`pace`), which
     is written only with a note, once in ten minutes, so it reads higher or lower by where the last note fell; the pause's average moves
     little from one look to the next, and the quarter hour has said already that it still reports often.
   Not while they play nothing (`paused`: Pause playing, theirs or their group's, or they left: the one rule, util.ts, pausedOf,
   beside the seat's pausedSql), and never about any of it: every kind here is about playing, and a group's pause is a pause too.
   Each kind at most once a day for each person (by `last`, the kind's last send); the two limits once a UTC day (their key holds the
   day); the others once while they stay, as Needs a look lines are told, and again only a day after going. Pure: what to send, and what is kept, from what is given. */
import {inAbout, spanSaid, untilReset} from '../src/data';
export const NEAR = 0.8, DAY = 86400;
/* A player of theirs left paused and still reporting often (api.ts, needsNow), by device: when it was paused and last heard (unix seconds),
   and its reports in this pause. */
export interface Player {device: string; since: number; heard: number; reports: number}
export interface Facts {id: string; count: number; limit: number; paused?: boolean; left?: boolean; needs: string[]; refused?: number; players?: Player[]}
// A paused player is weighed once paused this long (seconds): a short pause is someone stepping away.
export const SETTLED = 900;
// Whether a paused player, at the pace this pause has kept, would use up what is left of their limit before it starts again.
const usesUp = (person: Facts, player: Player, time: number) => person.limit > 0 && person.count < person.limit && time - player.since >= SETTLED && player.heard > player.since
  && player.reports / (player.heard - player.since) * untilReset(time) >= person.limit - person.count;
export interface Line {person: string; kind: 'near' | 'limit' | 'trakt' | 'silent' | 'refused' | 'paused'; key: string; title: string; body: string; open: string}
// A paused player's device as a member reads it: "Strand · Mac" is "Strand on your Mac"; no device, "One of your apps".
const yourDevice = (device: string) => {const [app, on] = device.split(' · '); return !device ? 'One of your apps' : on ? `${app || 'An app'} on your ${on}` : app;};
// What Trakt refusing their account is said as, by its status.
export const REFUSED_SAID: Record<number, string> = {423: 'Trakt isn’t taking your plays: your Trakt account is locked.', 420: 'Trakt isn’t taking your plays: a list or your watchlist is full on Trakt.'};
const day = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
/* Each line a member's state says now (`time`: unix seconds). `needs`: the keys of their Needs a look lines. */
export function linesOf(person: Facts, time: number): Line[] {
  if (person.paused || person.left) return [];
  const out: Line[] = [], line = (kind: Line['kind'], key: string, title: string, body: string, open: string) => out.push({person: person.id, kind, key, title, body, open});
  if (person.limit > 0 && person.count >= person.limit) line('limit', `limit ${day(time)}`, 'Daily Limit', `You’ve reached today’s limit. Plays start again ${inAbout(untilReset(time))}.`, '#/me/you');
  else if (person.limit > 0 && person.count >= person.limit * NEAR) line('near', `near ${day(time)}`, 'Daily Limit', `You’ve used ${Math.floor(person.count / person.limit * 100)}% of today’s limit.`, '#/me/you');
  if (person.needs.includes('trakt-again')) line('trakt', 'trakt-again', 'Trakt', 'Trakt needs you to sign in again.', '#/me/accounts');
  else if (person.refused && REFUSED_SAID[person.refused]) line('refused', `refused ${person.refused}`, 'Trakt', REFUSED_SAID[person.refused], '#/me/accounts');
  for (const need of person.needs) if (need.startsWith('silent ')) {const device = need.slice(7), app = device.split(' · ')[0] || 'one of your apps'; line('silent', need, 'Your Apps', `Looks like you’re watching on ${app}, but it isn’t sending your progress. Check it’s up to date.`, '#/me/devices');}
  for (const player of (person.players ?? []).filter(one => usesUp(person, one, time))) line('paused', `paused ${player.device}`, 'Your Apps', `${yourDevice(player.device)} has been paused for ${spanSaid(time - player.since)}. Leave the player to save your daily limit; you’ll pick up where you left off.`, '#/me/devices');
  return out;
}
/* What is kept between looks, by person and key (`told`) and by person and kind (`last`). */
export interface Told {told: Record<string, number>; last: Record<string, number>}
/* Which of `lines` to send now, and what is kept after: a line already told while it stays is not sent again; nor is a kind sent within a
   day of its last. What went over a day ago is forgotten. One a kind a person a look. */
export function pick(lines: Line[], kept: Partial<Told>, time: number): {send: Line[]; kept: Told} {
  const told: Record<string, number> = {}, last: Record<string, number> = {};
  for (const [key, at] of Object.entries(kept.told ?? {})) if (time - at < DAY) told[key] = at;
  for (const [key, at] of Object.entries(kept.last ?? {})) if (time - at < DAY) last[key] = at;
  const send: Line[] = [];
  for (const line of lines) {
    const key = `${line.person} ${line.key}`, kind = `${line.person} ${line.kind}`;
    if (told[key]) {told[key] = time; continue;}
    if (last[kind]) continue;
    send.push(line); told[key] = time; last[kind] = time;
  }
  return {send, kept: {told, last}};
}
