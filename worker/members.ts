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
   Not while they are paused or have left (nothing of theirs runs then), and never about either. Each kind at most once a day for each
   person (by `last`, the kind's last send); the two limits once a UTC day (their key holds the day); the other two once while they stay,
   as Needs a look lines are told, and again only a day after going. Pure: what to send, and what is kept, from what is given. */
import {inAbout, untilReset} from '../src/data';
export const NEAR = 0.8, DAY = 86400;
export interface Facts {id: string; count: number; limit: number; paused?: boolean; left?: boolean; needs: string[]; refused?: number}
export interface Line {person: string; kind: 'near' | 'limit' | 'trakt' | 'silent' | 'refused'; key: string; title: string; body: string; open: string}
// What Trakt refusing their account is said as, by its status.
export const REFUSED_SAID: Record<number, string> = {423: 'Trakt isn’t taking your plays: your Trakt account is locked.', 420: 'Trakt isn’t taking your plays: a list or your watchlist is full on Trakt.'};
const day = (time: number) => new Date(time * 1000).toISOString().slice(0, 10);
/* Each line a member's state says now (`time`: unix seconds). `needs`: the keys of their Needs a look lines. */
export function linesOf(person: Facts, time: number): Line[] {
  if (person.paused || person.left) return [];
  const out: Line[] = [], line = (kind: Line['kind'], key: string, title: string, body: string, open: string) => out.push({person: person.id, kind, key, title, body, open});
  if (person.limit > 0 && person.count >= person.limit) line('limit', `limit ${day(time)}`, 'Daily limit', `You’ve reached today’s limit. Plays start again ${inAbout(untilReset(time))}.`, '#/me/you');
  else if (person.limit > 0 && person.count >= person.limit * NEAR) line('near', `near ${day(time)}`, 'Daily limit', `You’ve used ${Math.floor(person.count / person.limit * 100)}% of today’s limit.`, '#/me/you');
  if (person.needs.includes('trakt-again')) line('trakt', 'trakt-again', 'Trakt', 'Trakt needs you to sign in again.', '#/me/accounts');
  else if (person.refused && REFUSED_SAID[person.refused]) line('refused', `refused ${person.refused}`, 'Trakt', REFUSED_SAID[person.refused], '#/me/accounts');
  for (const need of person.needs) if (need.startsWith('silent ')) {const device = need.slice(7), app = device.split(' · ')[0] || 'one of your apps'; line('silent', need, 'Your apps', `Looks like you’re watching on ${app}, but it isn’t sending your progress. Check it’s up to date.`, '#/me/devices');}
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
