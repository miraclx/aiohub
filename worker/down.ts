/* The hub's maintenance switch: "The hub is updating. Back in a minute." For work on the database that must not meet the hub's own
   writes, a hub can be taken down for a few minutes by whoever runs it, and nobody loses anything meanwhile: every app is told to wait
   and ask again, and the site says so and comes back by itself.

   The switch is the hub's `down` (migrations/0119), until when, read with the hub row each request already reads. While it holds,
   player apps are answered 503 with Retry-After (front.ts), and so are AIOMetadata's calls for rows and streams (rows.ts, streams.ts);
   the site shows "Back in a minute" and loads afresh once the hub answers again (api.ts; src/App.tsx, src/live.ts); the background
   work does not start (index.ts: its lease is not taken while any hub is down) and failover leaves the hub alone (failover.ts). It
   lapses DOWN_FOR after it was last turned on, so one left on never keeps the hub down for good.

   Whoever runs the hub turns it on and off with scripts/down.mjs, which signs in as them and asks /api/hub/down (api.ts, downAction).
   A background run already under way when it goes on keeps going until it ends (`running`: how long it can still hold its lease).
   It was made for the move of ids made from names (26 Dec 2026, learned:D-PE-15), whose code is gone; the switch stays for the next
   such work. */
import {now} from './util';

/* How long the hub stays down once turned on, by itself; what a player app or the site is told to wait before asking again (seconds). */
export const DOWN_FOR = 600, RETRY_AFTER = 30;
/* Whether a hub's `down` holds now. */
export const isDown = (down: number | null | undefined, at = now()) => (down ?? 0) > at;
/* What is answered while it does: 503 with Retry-After. `player`: a player app's answer, in the shape it reads errors in. */
export const DOWN_SAID = 'The hub is updating. Back in a minute.';
export const downAnswer = (player: boolean) => new Response(JSON.stringify(player ? {Message: DOWN_SAID} : {message: DOWN_SAID, down: true}),
  {status: 503, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': String(RETRY_AFTER), 'x-hub-down': '1', ...(player ? {'access-control-allow-origin': '*'} : {})}});
