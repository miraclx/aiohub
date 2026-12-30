/* When a title counts as finished, as SQL: the same numbers the site's Activity goes by (src/data.ts). What it says of a title that
   runs longer than its listing is explained at pastListed (util.ts). (Apart from util.ts, which imports nothing.) */
import {FINISHED_AT, NEAR_END, spotLeft} from '../src/data';
import {unpacked} from './here';
import type {Env} from './util';

/* Whether a title (a row of `plays`, by that name) was finished, in SQL: played to FINISHED_AT (80%, Trakt's and MDBList's line:
   learned:D-MK-1) or more of its listed length, or, for one
   that runs longer than listed, a sitting of it that got to within 5% of where earlier ones had. Never one marked unwatched in an
   app since (plays.unwatched, front.ts). */
export const FINISHED = `(plays.unwatched = 0 AND ((plays.over = 0 AND plays.duration > 0 AND plays.position >= plays.duration * ${FINISHED_AT}) OR (plays.over > 0 AND EXISTS (SELECT 1 FROM sittings z WHERE z.hub = plays.hub AND z.person = plays.person AND z.item = plays.item AND z.reached > 0 AND z.position >= z.reached * ${NEAR_END}))))`;
/* The same rule for one sitting of a title that runs longer than its listing, as Trakt's stop for it asks it, whether the app said stop
   (front.ts, scrobble) or went quiet (trakt.ts, sweep): it got to
   within 5% of where earlier sittings had (sittings.reached); a first sitting past the listed end, with nothing reached before it,
   reads as stopped. */
export const endedOver = (sitting: {position: number; reached: number} | null) => !!sitting && sitting.reached > 0 && sitting.position >= sitting.reached * NEAR_END;
/* Where an app picks a title up again after a stop the hub counts as finished (learned:D-MK-2; src/data.ts, spotLeft): `position`
   when enough is left before the end, else 0 (nothing left to resume). `length`: the title's listed length, or for one that runs
   longer than listed as far as it is known to run (plays.over). For a film, the end is where its credits start when the hub knows
   them (film_skips, kept when an app asked for its skip markers: skips.ts), read as kept, never asked of IntroDB here: one read by key,
   only for a film stopped past the finished line. */
export async function spotAfter(env: Env, item: string, position: number, length: number): Promise<number> {
  if (!(length > 0) || !(position > 0)) return 0;
  const film = unpacked(item), kept = film?.type === 'movie' && /^tt\d+$/.test(film.id) ? await env.DB.prepare('SELECT marks FROM film_skips WHERE film = ?').bind(film.id).first<{marks: string}>().catch(() => null) : null;
  let credits = 0;
  try {credits = Math.round(Number((JSON.parse(kept?.marks ?? '[]') as {type?: string; startMs?: number}[]).find(mark => mark.type === 'Outro')?.startMs ?? 0) / 1000) || 0;} catch {credits = 0;}
  return spotLeft(position, length, credits) ? position : 0;
}
