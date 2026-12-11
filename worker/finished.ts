/* When a title counts as finished, as SQL: the same numbers the site's Activity goes by (src/data.ts). What it says of a title that
   runs longer than its listing is explained at pastListed (util.ts). (Apart from util.ts, which imports nothing.) */
import {FINISHED_AT, NEAR_END} from '../src/data';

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
