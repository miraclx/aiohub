# Moving to another server by itself (a design, not built)

Nothing on this page is built yet. It says how the hub would move everyone to another AIOMetadata server on its own when the one
they are on stops answering, what that rests on, and what it leaves out. It is checked against [What AIOHub is for](vision.md):
"Nothing has only one way to exist. Servers can be changed."

It comes from a look at a real move on 6 December 2026, made by hand while the server everyone was on was failing.

## What the evidence says

- **Making setups is not the weak part.** Eleven setups and two catalogs were made on the new server and switched to in about a
  minute, while the old one failed.
- **History was.** The old server's answers came and went: a setup that answered one minute said 401 or 404 the next. The move read
  each person's history from the server that was failing, so for several people it switched without it. The hub's own copy existed
  for one person in nine, because a copy was only made after something changed.
- **The failing server was a public one with a good month.** It was up 98.2% over 30 days, 95.3% over the last 7, and 77% over the
  last day. The server moved to was up 99.88% over 30 days.
- **The hub saw it first.** In the week before (29 November to 5 December), the hub's own traffic to that server had bursts of fast
  404s and 5xx most evenings, 18:00 to 21:00 UTC: 14 to 222 failed app requests a day. The worst stretches, on the evenings of 2 and
  4 December, are where the trigger below would most likely have moved the hub; who failed is not kept today, so its two-person rule
  could not be checked against them (see the last section).

## What it rests on (built)

1. **A copy of everyone's history** (worker/history.ts, [flows](flows.md) 14): MDBList sync or not, a first copy at once, then half an
   hour after each change and weekly regardless. A failing server cannot be read, so the copy is what the new server is filled from.
2. **Moves that are safe for history** (worker/native.ts, moveHome): each person's outcome is kept; their old setup is not removed
   until the new one holds at least as many of each kind as the copy; one short is sent the history again until it does. A move the
   hub did not need costs one move and loses nothing.

## The trusted list

- The manager chooses an ordered list of AIOMetadata servers to move to, on the Servers card. Each server is tried as one is today
  when its address is saved (api.ts, setHost; native.ts, tryServer): it must take setups, speak to player apps, and have people's
  pages on, which carry history.
- The hub only ever moves to a server on the list, in its order, skipping the one it is leaving. An empty list (the default) means
  nothing moves by itself.
- Kept with the hub's settings (hubs.data), beside the server in use. Taking a server off the list never moves anyone.

## When it moves

Three things, in this order. The first alone never moves anyone.

1. **The hub's own evidence.** The calls apps make through the hub already show how the server is doing (worker/servers.ts: a fast
   404 on a route that is always there, a 5xx, no answer, or more than 10 seconds). The trigger: such failures for **two or more
   people** over **about 20 minutes**, in at least three of its four five-minute parts, with no clean answer from that server in the
   last five. Two people, so one person's broken app or deleted setup never moves a hub; twenty minutes, so a short blip, which kept
   copies already cover (Homes and pages opened lately answer from their last copy), never does.
   - Who failed (built, 6 December): with each minute some copy of the Worker saw two or more failures in, a row for each person
     whose app had a failure on a sure route (servers.ts; server_people), a keyed hash different every minute, so people are counted,
     never named or followed. Kept eight days so a week of real trouble can be replayed against this trigger before it is built (an
     hour of trouble with ten people is at most 600 rows). The replay cannot check "no clean answer in the last five" (clean minutes
     write nothing); the direct probe below covers it.
2. **A direct probe of the failing server,** from the background run, by the hub itself: its own setup there loaded twice, two minutes
   apart (two calls). Both must fail. An answer means the trouble is in between, not the server, and nothing moves.
3. **A passing probe of the next server on the list:** what tryServer does today (a setup made there, its public info asked as a
   player app would, people's pages asked whether they are on, the setup removed: four calls). Failing that, the one after it.

**The uptime tracker breaks ties only.** It is read once the three above agree, and only to hold a move back: a next server it lists
as down right now is passed over for the one after. It never starts a move, and when it does not answer nothing changes.

## Never back by itself

Once moved, the hub stays. The server it left is not moved back to without the manager, even when it answers again: the evidence
above shows a failing server answering and failing again for hours, and a hub that followed it would move all evening. The manager
moves back by hand, as today, when they choose.

## The move itself

It is the move the manager makes today (worker/native.ts, moveHome: make, check, switch, then leave), started by the background run
instead of the Servers card, a few people a run within its calls, and by any page that asks for a sync meanwhile.

- **Filled from the hub's copy.** The old server is failing, so its history is read with a short wait and once only; otherwise each
  person's new setup is filled from the copy the hub keeps. Their old setup stays until the new one holds all of it (built), so
  anything the copy lacked can still come from the old server once it answers.
- **One setup per person on each server, reused, never kept in step.** Moving by itself over a list means going back and forth: on
  B, when B fails, the next on the list may be A again. A fresh setup at every move would leave a trail of them on each server (the
  one left is held until its history is read, then removed 30 days on), more with every flap. So the setup a person left on a server
  stays there while that server is on the list, and moving back to it reuses it: checked that it still opens (a setup a server
  silently lost, as six on 6 December were, is made anew), given their current settings, filled from the hub's copy, switched to.
  Taken off the list, or the person gone: removed as today.
  - It is not a standby: nothing is sent to a setup while it is not in use. Keeping it in step would cost every save twice, a
    weekly import, and two servers' versions drifting apart, to save the minute making setups takes, which was the easy part.
  - The cost is their keys staying on a server the manager chose to trust while it is not in use, as they already do for 30 days
    after any move.

## What the manager sees

- On the Servers card: the list, and after a move, when and why ("moved at 19:42: the server stopped answering for 3 people for 20
  minutes"), and how many people's history is brought over (built).
- Under Needs a look: a move that was due and could not happen (no server on the list passed its probe).
- Background work: a row for the trigger's look, as every job has one.

## What it costs

- **Nothing while all is well:** the trigger reads what servers.ts already writes, in the run, only when trouble is noted.
- **During trouble:** the per-person minute rows above, and the probes (six calls at most) once the trigger arms.
- **A move:** what a manual move costs (a few calls a person), once.

## Decided (6 December)

- **The thresholds are replayed first:** two people, 20 minutes, three of four parts, checked against a week of who failed (above)
  before anything moves by itself, as servers.ts's own rule was. It must move on the failing evenings and never on a quiet one.
- **A hub of one person may move,** on that person's evidence, only with both probes agreeing: two people is there so one person's
  broken app never moves everyone, and with one person the probes are what tell the server from the app.
- **An old setup waits at most 30 days** (built): never let go before it is read once into the copy, and a new setup still short
  after 30 days is let be, the copy keeping the rest.
- **History is copied half an hour after watching settles,** and weekly regardless (built): sooner is mostly redone while someone
  is still watching; later can lose an evening when a server fails that night.
