# The source graph (a design; parts built)

For people working on AIOHub. The plain version: [How Home is made](how-home-is-made.md).

[What AIOHub is for](../vision.md) says how rows should be made: `source := what it needs + how to make it + when it is stale + the
last good copy`, and `row := sources → blend → leave out → order`. This page is how the hub gets there from what it has, in steps
that each ship alone. Marked **(built)** where it is.

## What there is today

- **Built:** a Home is there when the app opens (kept copies, which also stand in while AIOMetadata is down); one set of what
  each person has seen, and one choice, Watched titles, for what is done with it everywhere; daily rows, one pool of everything
  that could be shown, scored and placed by one rule, each saying why; Services, and the Genres folders with a TMDB theme, made
  from several sources, each with a stand-in; Trending, Top Rated, Popular and Learning Corner made once for the hub and limit,
  each with a stand-in; a hub can move to another AIOMetadata or AIOStreams server, even one that is down, taking each person's
  history along (from a copy the hub keeps of everyone's, when the old server is down), and a backup of it can start a new copy;
  streams through the hub, with the hub's AIOStreams setup kept ready on the next Streams server in line and the next asked when
  one fails a lookup ([failover](failover.md), step 2); everyone's Home setup kept ready on the next Home server in line, Use this
  one now switching everyone there at once with their history following (step 3); only the next in line kept ready, failing
  servers sinking below the first that passes, each listed server checked hourly once for the whole site (tiered readiness, step
  6); the hub moving everyone to the next listed Home server by itself when the one in use fails (the apps failing, its own check
  failing twice, the next passing), saying when streams come from another server, and telling the manager in one line on their
  own devices (step 4); and until it moves, every read the Home server in use fails answered from the person's setup kept ready
  on the next listed one, as streams are (step 5); Background work says how far each job is, and names a ready-made list gone or
  nearly empty; notifications on each person's own devices, nothing to install: the manager's when the hub acted or needs them,
  with an address of theirs (ntfy and the like) as an extra place they go, and a member's about their own daily limit, Trakt and
  apps.
- **Not built yet:** the source graph as "How it works inside" in [What AIOHub is for](../vision.md) has it (rows are still made
  the way each was first written; of the steps below, the first four are built: kept copies that say whether they follow what
  someone does, the hub's own rows answered from what is kept of Trakt and MDBList, read again behind, everybody's rows made by
  the hub, and each node's inputs, edges and clock declared once, with a change named once and one list for the background work);
  moving a person, or a live hub, to another hub; a stand-in for every list (the ready-made rows, the Genres folders with no TMDB
  theme or a list the hub can't read, and the Mixed Genre folders on Letterboxd lists, still rest on one list each, now checked
  weekly).

## Where it started

Two layers, wired by hand.

- **What makes a row's titles.** Three makers:
  - The hub, for the daily rows, Recommended, and the Services and Genres blends. Their outside answers (TMDB, FlixPatrol)
    are sources already (worker/source.ts, **built**): each with an age, a last good copy, ways to be made, kept per hub and
    shared by everyone in it.
  - Trakt and MDBList pages, for Watchlist, Recently Watched, Up Next and New for you: kept per person, each with its age. A row
    asked for is answered from them at once, and a page past its age is read again behind (rows.ts, Opened: step 2, **built**).
    Before, opening those rows waited on Trakt whenever a page was 5 to 15 minutes old.
  - Each person's AIOMetadata setup, for the four Mixed Genre folders on Letterboxd lists, one list each, which the hub cannot read.
    Until step 3 also Trending, Top Rated, Popular and Learning Corner, on AIOMetadata's own cache (one page per server and settings,
    whoever asks: learned:L-AM-04), with nothing standing in; now the hub's (everyone.ts, **built**).
- **What answers the app: the kept copies** (kept.ts, **built**): one per person and request, answered at once, asked again behind
  when over five minutes old, made again by a background run when the person did something (only the copies that read what they do:
  step 1, **built**).
- **Triggers were written by hand** (until step 4, which declares them once): "they did something" (`moved`) set aside every copy of
  theirs and remade all of it (now only those that read their activity: step 1); daily hours (01:00 Services and Genres, 04:00
  Recommended and look-ups, 05:00 picks); a setup saved.

What that costs:
- **Not instant when it matters most:** after someone finished an episode, every row of theirs waited for the server on their next
  Home, though Top Rated, Trending and the folders cannot have changed (unless watched titles are left out everywhere). Step 1 ends
  this for those rows.
- **Calls nobody needed:** the same remake for rows whose inputs did not change (ended by step 1). (The same Top Rated was not, it
  turned out, asked for by each person's setup: AIOMetadata keeps one page per server and settings, learned:L-AM-04.)
- **Rows with one way to exist:** the AIOMetadata-made ones (step 3 ends this for all but the Letterboxd folders).

## The graph

Every node is a **source**: what it needs (its inputs), how to make it, when it is stale, and its last good copy. A row is a source
whose inputs are other sources, blended, with what is left out and the order.

| Node | Inputs | Stale when | Scope |
| --- | --- | --- | --- |
| Outside answer (TMDB, FlixPatrol, a Trakt chart, an MDBList list) | none | its age passes (per source, built) | per hub (shared) |
| Their activity | plays here, ticks, saves, drops, Trakt and MDBList history | anything of theirs moves | per person |
| Their accounts' lists (Trakt watchlist, history, up next, calendar; MDBList) | none | their page's age passes; a change made here | per person |
| Their settings (content limit, Watched titles, languages) | none | saved | per person (inherited) |
| A shared row (Trending, Top Rated, Popular, a folder) | outside answers, their content limit | an input is stale | per hub and limit |
| A personal row (Recommended, Up Next, Watchlist) | their activity, their accounts' lists, outside answers | an input is stale | per person |
| A person's picks (every pick place, one pool: learned:D-PK-1) | their activity, their accounts' lists, their settings and places, what is going on, outside answers, the clock | the next pick hour; an input, by the edges below | per person; last good copy `foryou`, history `pick_days` |
| What leaves out watched titles | a row, their activity, Watched titles | either input is stale | per person, only where Watched titles says |
| A kept copy (what the app is answered) | its row as the app asked for it | its row is stale | per person and request |

The rule the triggers come from: **a node is stale when one of its inputs is.** A watch makes stale their activity, and so every row
that reads it, and, only where Watched titles leaves them out everywhere, the shared rows' "left out" step. A new Trakt chart makes
Trending stale for everyone at once, and nothing else.

## In what order

1. **Each kept copy says what it depends on (built).** When a copy is kept, the hub notes whether its row reads the person's activity:
   their own lists, the hub's personal rows (Recommended, the daily rows, New for you, Up Next, Recently Watched), and every row when
   Watched titles leaves them out everywhere. A move of theirs sets aside and remakes only those; the rest stay answered at once and
   are asked again behind on age, as now. Smallest step; the served layer of the graph. Gains: Home instant after watching; fewer
   remakes. As built (kept.ts, `acts`; 7 Dec): everybody's rows are named by their catalog or folder (native.ts, everybodys), and any
   row not named counts as reading their activity, a pick place among them (its catalog changes with each day's
   pick, so a place that lists watched titles too, a Top 10 or the season's, still waits); the libraries do not. Watched titles is
   read as a copy is looked at, not noted with it, so a change of it counts at once. A copy used at once after a move is also asked
   for again behind, so the watched marks on its titles catch up by the next open.
2. **The hub's own rows become sources (built).** Watchlist, Recently Watched, Up Next and New for you are made behind like the rest,
   each from its declared inputs, so opening a row never waits on Trakt or MDBList. Gains: no row makes a call when opened. As built
   (rows.ts, Opened; 7 Dec): the sources are the pages the hub already kept of each list (`rows_cache`, by hub, person and list, each
   with its age, 5 to 15 minutes). A row asked for reads them however old and answers at once; a page past its age is read again
   behind, on the request's waitUntil, with the same calls, reads and writes the request made before, after the answer instead of
   before it, one at a time for a hub, person and list in a running copy. A page never read (just connected, or a further page the
   first time) is still read while asked, as nothing kept can stand in; New for you likewise until every calendar it asked for has
   answered once. The same rule covers their Trakt lists, Recommended's Trakt side and the picks' look at what they watched. An empty
   page past its age is not known empty now, so it notes nothing (rows.ts, ownCatalog); the next ask, or kept.ts's recheck, does.
   No cron step: one that read every person's pages on age would read Trakt for rows nobody opens, and 50 calls a run (the Free
   plan) would cover a few people a run. The cron's readers (recs.ts, ahead.ts, hearts.ts) and the recheck read as before.
3. **The AIOMetadata-made rows move under the hub (built).** The hub serves Trending, Top Rated, Popular and each Mixed Genre folder as it
   serves Recommended (rows.ts, `/api/rows/<token>`): made once per hub and content limit, shared, with a stand-in each (a second
   list, or TMDB's own for the theme, as the Genres folders have). Each person's setup goes on giving the apps their posters and
   details. Through the test hub first: it changes what every setup reads. Gains: shared, refreshed, never one way to exist. As built
   (everyone.ts; 8 Dec; learned:D-AM-1):
   - **Sources.** What each person's setup asked (native.ts, AIOMetadata 4.2.3's getCatalog.ts), then a stand-in from another source:
     Trending, no limit: Trakt's trending chart, read with the site's own Trakt app (trakt.ts, lookup), TMDB's trending of the week
     standing in (the same pages the Services round reads: one answer for both); since 29 Dec on each person's own setup, the
     streaming Top 10s where they watch instead, one catalog a country, with the world's Top 10s, then those two, standing in
     (everyone.ts, placeOf; learned:D-RC-2); Trending under a limit: TMDB's search, recent and
     rated for it, Trakt's chart standing in; Popular: TMDB's search (POPULAR), Trakt's trending standing in; Top Rated: TMDB's search
     by vote average, 500 votes, no documentaries or news, as AIOMetadata's `tmdb.top_rated` asks, Trakt's popular chart standing in;
     Learning Corner: its MDBList list from MDBList's site (as a Genres folder's), the setup's own read of it after the hub's in the
     folder standing in (as Services have it). The first 100 of each (TMDB: five pages).
   - **Shared, by hub and limit.** Every answer is one kept answer (source.ts, `answers`, keyed by hub and what was asked, never a row
     id alone): two people with the same limit read the same; a search under a limit asks TMDB for its ratings (and, for Kids, its
     genres), so it is another answer, kept apart; Trakt's charts are the same for every limit, the limit applied where every row
     leaves (rows.ts, fitting). The in-memory guards are keyed `<hub>/everyone/<type>/<row>/<limit>`.
   - **Instant, made again behind.** A row asked for is answered from what is kept, however old within each answer's keep; one past its
     age (Trakt's trending 3 hours, TMDB's a day, Trakt's popular and the list a day) is made again on the request's waitUntil, once at a
     time per hub, row and limit in a running copy, and one whose making kept nothing new is not tried again there for a minute. Only a
     row with nothing kept is made while asked. The stand-in is read only while the row's own source has nothing within its keep (TMDB a
     month, Trakt's trending two days, its popular a month, the list two weeks): the last good copy answers first. No cron step: a
     row nobody's setup asks for is never made.
   - **Under a limit**, a film TMDB's rated search found counts as rated for it until its own rating is known (limit.ts, `fits`), so
     the films come at once as they did; a show waits for its rating, as on every row the hub makes (limit.ts, rate).
   - **The setups.** native.ts sends each person's setup the hub's row (catalogFor: their rows address, `cacheTTL` 3 hours for Trending,
     6 for Popular, a day for Top Rated and Learning Corner) instead of AIOMetadata's own, under every limit; one off is not sent. The
     hub's own setup and a group's, read by no app, keep AIOMetadata's. SETUPS_VERSION 15: the cron resends every hub's setups by itself
     (foryou.ts, catchUp: a hub every other run, a few people a pass). Step 1 holds: the new catalogs are named everybody's
     (native.ts, everybodys), so a play leaves them answered at once; they are never noted empty (rows.ts, ownCatalog).
   - **Left as it is:** the four Mixed Genre folders on Letterboxd lists. The hub has no way to read Letterboxd; AIOMetadata reads them
     through a public StremThru server, which would be a new outside service for the hub (the owner's call). A TMDB theme for each
     would need a study like the Genres folders' first.
4. **Change spreads along the inputs (built).** A change marks stale what depends on it, and only that is made again, within each
   run's calls. The hand-written hours and triggers go into one declaration. Gains: one rule instead of many; the Background work rows
   say what each node waits on. The design (8 Dec), then what it must declare for a person's picks (the first node it was written for),
   then what was built.
   - **Not a generic engine.** One would keep a row for every node of every person (hub, person, node, a stale mark), write one for
     each node a change reaches, and have the scheduler read the stale ones by an index. On the Workers Free plan it buys little:
     calls are already spent only on what is due, each step within its own budget, so it saves no calls; and it adds reads and writes
     until it replaces the steps' own looks at who is due. Those looks (about 35 rows a person each idle run, the 5 Dec scale
     measure) are where it could one day save reads, but each rests on things no change event says (whether a row is on someone's
     Home, worked out over hub, group and person; the day; what a pick depends on), so every save would have to work out everyone's
     again and write it, which is what noteChanges does for picks alone; and every step's ways (rests after a fault, someone passed
     over for an hour, oldest first, the time the site says a change is ready by) would be rewritten at once. So step 4 is the
     smallest version that still makes "one rule instead of many" true:
     - **The edges are declared once** (src/graph.ts, read by the Worker and the site): each node's inputs, how a change of each
       remakes it (all of it, one part with a most a day, only the parts that read it, or nothing until its clock), its clock or age,
       its outputs and its calls a run.
     - **A change names what changed** (worker/graph.ts, `spread`): "they finished a title", "a Home was saved", "their watchlist
       moved". It reaches each node the declaration says, by that node's own mark: no new table, no new read.
     - **One scheduler reads one list** (worker/steps.ts, the steps in order, each with its node and when it may run): index.ts walks
       it, as it walked its hand-written calls.
     - **Each node keeps its own mark,** which is its "stale" already: a pick's `fresh.due` and its noted change (`foryou_changed`),
       the copies' `kept_people.moved` against `made`, Up Next's kept row at 0, the setups' flag (`foryou_sync`).
   - **The nodes,** per hub unless said:

     | Node | Inputs | Stale when | A change remakes | Outputs | Calls a run |
     | --- | --- | --- | --- | --- | --- |
     | Outside answer (source.ts) | none | its age, per source | that answer | whatever reads it | its reader's |
     | Their pages (person: Trakt, MDBList, rows.ts) | their accounts | the page's age (5 to 15 minutes), found by an ask; a change made here (marked); Up Next, a finish Trakt took (read at once) | that page, behind an ask | their own rows, picks, Recommended, Up Next | the asking request's; one a finish |
     | What they have seen (person, seen.ts) | their activity, Trakt's history | a day, read ahead of their pick or Recommended | all | picks, Recommended, what leaves watched titles out | a run of its own |
     | What is going on (moments.ts) | outside answers | the clock: an hour before the pick hour | all, in two runs | picks, at the next pick | 34 |
     | Services and Genres folders (services.ts) | outside answers, charts, lists | the clock: 01:00; a genre's TMDB part weekly | a few folders a run | the folders the hub serves, setups | 36 |
     | Everybody's rows (per limit, everyone.ts) | outside answers | an answer's age | that row, behind an ask | kept copies, the apps | 8, on the request |
     | Recommended (person, recs.ts) | their activity and downloads, their limit and Watched titles, outside answers | a day, from 04:00; their limit or Watched titles changed (marked, any hour) | all | their rows | 16 |
     | Up Next and New for you (person, ahead.ts) | what they finish here, their pages, outside answers | a day, from 04:00; a finish Trakt does not hear of (marked, any hour) | all | their rows | 16 |
     | My lists rows (person, shelf.ts) | their accounts' lists | a day; their lists changed; Check now (marked) | all | setups | 38 |
     | Picks (person, foryou.ts) | below | the pick hour; by the edges below | below | setups, kept copies ahead, the day's log | 22 |
     | Ratings (person, limit.ts) | titles a limited row is waiting on | a title waiting | twenty titles | their limited rows | 20 |
     | Setups (native.ts, foryou.ts resend) | what picks fill, their rows and settings, their accounts, shared lists, SETUPS_VERSION | flagged | every setup of the hub | the apps (a write on AIOMetadata), kept copies, the refresher call, the next servers' setups | 16 |
     | Kept copies (person and request, kept.ts) | the row as the app asked it; their activity, for copies that read it; their setup saved | five minutes (asked again behind an open); their activity or setup moved, three quiet minutes after, in a run nothing else takes; a row made anew, at the next open past five minutes, behind AIOMetadata's cacheTTL where the row has one | the copies that read it, or all after a setup saved | the apps | 36 |
     | History copy (person, history.ts) | their activity | half an hour after it moved; weekly | all | their own server | 24 |
     | Next servers' setups (native.ts, ready, homesReady) | setups | a change; daily a person | a few people | failover | 12 |
     | The refresher call (notice.ts) | setups that reached the apps | at once | one call | the refresher | 1 |
     | Ready-made rows' titles, their lists (suggest.ts, listcheck.ts) | outside lists | weekly | a few a run | Add a row; Background work | 20 |

     The rest of the cron is not a node: it moves what people do between places (Trakt sends and reads, hearts, Trakt and MDBList
     matched, MDBList's gaps, bringing places level) or looks after the hub (server checks, old setups, Needs a look, clearing old
     activity). Each of those is a change to an input above (a tick, a heart), or nothing a row reads. They stay on their own clocks,
     in the same list.
   - **The changes and what each reaches** (the triggers of today, each a named change):

     | Today | A change of | Reaches |
     | --- | --- | --- |
     | A title played to its end (front.ts: `finished`, then `watchedMore`) | `finished` | picks: one place, 3 a day; Up Next: all, unless Trakt hears of it (their Trakt sync on) |
     | Something they did (`moved`: from the apps, or a list change Trakt took for them late: trakt.ts, LISTED) | `played` | kept copies: those that read their activity; history copy: half an hour on. Picks and Recommended: nothing until their clock. Their pages: the one a change here moved marked due (hidden shows, history), Up Next read at once after a finish Trakt took |
     | Their own lists may have moved (their page saw a list added, removed or renamed; Check now; an MDBList key saved or removed) | `mylists` | My lists rows: marked due |
     | Their watchlist (hearts kept in step with Trakt, saves sent to MDBList: hearts.ts, places.ts) | `watchlist` | kept copies that read it; picks: nothing until the pick hour |
     | A Home saved, or the hub moved to another Home server (api.ts, failover.ts: `flag`, `noteChanges`) | `rows` | setups: flagged; picks: all, for whoever's places, kinds of pick or limit changed |
     | A pick, a My lists row or a folder made anew that changes what the apps see | `picks`, `shelf`, `services` | setups: flagged |
     | Where someone watches changed, as worked out each night (where.ts; learned:D-RC-2) | `country` | setups: flagged (their Trending rows are another country's) |
     | Someone left the hub, or was brought back (api.ts: `leave`, `back`; 8 Dec) | `left`, `back` | left: every node made for a person stops for them; back: setups flagged, Ratings at once, the rest on their own clocks |
     | The daily hours | the clock | picks 05:00 (FORYOU_HOUR), what is going on an hour before it, Services and Genres 01:00, Recommended, Up Next and the daily Trakt and MDBList work 04:00 (RECS_HOUR moves Recommended and Up Next) |
     | Each source's own age | the clock | unchanged: an answer's age is its stale rule (source.ts) |

     What goes: the four hour constants in four files (one declaration); "what is going on" at a fixed 04:00 (an hour before the pick
     hour instead, so moving FORYOU_HOUR moves it too: today a pick hour set before 04:00 picks before it is looked up, the one change
     of behaviour); 3 a day written in foryou.ts; the pairs of calls each trigger made by hand; index.ts's hand-written order. What
     stays: `moved` itself, as the stamp of their activity that every reader of it compares with its own `made`; it stops being a
     trigger that names what to remake.
   - **What a person's picks declare** (one node since 8 Dec: every candidate of every kind in one pool, scored, placed; foryou.ts):
     - **Inputs:** their activity (plays, finished sittings, fetches: the seeds and what they have seen); their accounts' lists
       (watchlist, history, hidden shows, Up Next); their settings (content limit, the kinds on, the order, their places); and nodes per
       hub: what is going on (moments.ts), the kept TMDB answers it reads (recommendations, film series, credits with the first four
       billed, searches, release dates by country), the Top 10 charts.
     - **A clock input.** Unlike the other nodes, picks go stale with time alone: their timeliness changes daily (a release comes
       closer, a death recedes, a season starts). Stale at the pick hour, beside stale when an input is.
     - **Which input changes re-pick, and how much,** as declared edges with their limits, not "any input stale: remake": a finished
       watch fills every place not kept again by the daily rule over the day's pool and its own candidates (`again`, 3 a day; one
       place until 11 Dec: learned:D-PK-6), at once in the background of the report (`pickNow`, which saves the setups too; the
       cron when it cannot: learned:D-PK-7). Picked once a day, the time parts roll: T is worked out for the time the day is laid out,
       and the day is laid out again from its pool (`roll`) at the hour its layout said T would change the places; a change of settings or places re-picks all (`changed`); a new moment or a watchlist
       change waits for the daily pick (deliberate: a pick that moves under someone mid-evening is worse than one a day late). An input
       that did not change remakes nothing: a save that leaves what picks depend on as it was notes nothing, and a title finished
       again counts once.
     - **Outputs:** the place catalogs, which feed each person's setup (a remote write on AIOMetadata, the costliest edge, already batched
       per hub by `flag` and `resend`) and their kept copies (kept.ts, `picked`); through the setups, the refresher call. A pick that
       changes nothing the apps see (a reason, a score) does not take the setup edge (`same`, `bare`). A place with no pick sends no
       catalog.
     - **Budget:** its making fits one run's calls (22 for the pick, the watchlist's 2 among them; 3 a day per hub for release dates in
       moments.ts); the scheduler gives it a whole run, one person a run, as now. Measured 8 Dec (limits.md, What the picks cost):
       about 1,110 rows read and 5 outside calls a pick, and one row more for each play the person has; 39% of the background work's
       reads at 100 people since the setups read who played a row a person (learned:L-CO-03). Its history
       (`pick_days`, 60 days) is the replay any change to its scoring is checked against.
   - **As built** (8 Dec):
     - **src/graph.ts** declares the nodes above, each with its inputs, its edges (`remakes`: all, one with a `most` a day, the parts
       that read it, or nothing until its clock; `mark`: written by the change, else the node compares as it looks for who is due), its
       clock or age, its outputs and its calls a run. The steps read their hour, their limit and their budget from it: the picks' hour
       and 3 a day (foryou.ts), what is going on an hour before (moments.ts), the folders' 01:00 (services.ts), Recommended and Up Next
       at 04:00 (recs.ts, ahead.ts; DAILY_HOUR is the graph's), the copies' three quiet minutes and the history copy's half
       hour and week (kept.ts, history.ts), and every node's calls.
     - **worker/graph.ts** (`spread`, `marks`, `follow`): a finish (front.ts), a Home saved (api.ts) or the hub moved to another Home
       server (failover.ts), an account or a sync switched, a list shared or no longer shared (api.ts, rows.ts), something sent to Trakt
       (trakt.ts), a watchlist kept in step (hearts.ts, places.ts) each name their change; the marks are the statements written by hand
       before, so nothing reads or writes more.
     - **worker/steps.ts** is the background work's one list, each step with its node; index.ts walks it in the order it had.
     - **Background work** says, under "How often each runs", what each node's row waits for, from its declaration ("Waits for 5:00 AM
       each day. A finished watch works someone’s daily rows out again (3 a day); ...").
     - **Left as it was:** the picks' own edge to the setups (foryou.ts flags them where it keeps a pick that changes what the apps see,
       as before), and the jobs that are not nodes. `moved` is now the stamp of their activity, written by the change; the kept copies
       and the history copy compare their `made` with it, as they did.
     - **Leaving** (8 Dec; learned:D-PE-1): `left` reaches every node made for a person with `stops`, a kind of edge of its own: none
       of theirs is made at all, and what is kept of theirs (their setups, kept copies, picks, the Trakt calls waiting for them) stays as
       it is. Its mark is `people.left_at` itself, read by each step as it looks for who is due (util.ts, `stayed`; a join's
       `p.left_at = 0`), so nothing more is written or read, and the Background work counts (api.ts, state) go by the same rule, so
       nobody away is ever shown as waiting. The setups step makes everyone else's and leaves theirs on its server as it was, never
       removed as one whose person is gone (native.ts, syncFronts). `back` flags the setups (a mark, as `accounts`), and the page's
       route sends them at once; Ratings are looked up again at once; the rest come back on their own clocks, due at once when the
       absence outlasted them. The syncs that are not nodes (Trakt and MDBList looks, hearts, the daily look, bringing places level,
       the Trakt calls waiting) pass them by the same way.
     - **Direct or ticked** (14 Dec; learned:D-GR-1). An input reaches a node directly (the change is the signal) or by a tick (a clock,
     a daily cap, a quiet wait, an age, a refresh behind an ask: the tick is the signal). The declaration now says which, where it
     could not before: an edge's `tick` (`ask`: only when the app next asks past the node's age; `window`: only in a run every step
     ahead of it left free), an age's `by` (an `ask` finds it, or a `run`), and the outside cache in front of the kept copies
     (`cache`: AIOMetadata keeps a row the hub serves for the setup's cacheTTL, and none of one that follows an app at once: below).
     What it showed, and what changed:
     - **Up Next after a finish, Trakt connected,** was ticked by its page's age: the first open after a finish answered the page
       kept (often hours old) and read Trakt behind, and AIOMetadata then kept that old answer five minutes more. Now Trakt's 2xx for
       an episode's stop (80% or more, sent at once or late) has Up Next's one page read (`played` on their pages, `finish`: rows.ts,
       nextAgain): once a person at the end of the try that sent it, after what Trakt was told is noted (so a tick straight after
       adds no second play: trakt.ts, Took), within the try's calls, only for a page kept already, never sharing an earlier read; kept
       a minute short of its age, so a Trakt slow to show the finish is read again within a minute. A read that fails changes nothing.
     - **Up Next after a finish Trakt does not hear of, and Recommended after a new content limit or Watched titles,** were declared
       direct but waited for 04:00 (the step looked at nobody before its hour). Before the hour the step now takes whoever a change
       marked, found by one look by kind (rows_cache_kind; recs.ts, marked), nobody else. Recommended's change is now a mark: a save
       reads that hub's people and their Recommended rows once (recs.ts, limitsMoved) and marks those whose limit or Watched titles
       moved.
     - **`played` from Trakt** was stamped for every call Trakt took late, a start, pause or stop included, so each re-armed the kept
       copies' remake (up to 24 calls to AIOMetadata) and the history copy (24) for nothing: no row reads what a scrobble changes, and
       the app's report had stamped it. It is stamped now only for a list change (history, watchlist, dropped shows, a list).
     - **One place for every mark.** The marks written by hand (their pages due, My lists due, the setups flagged by a pick, a My lists
       row or a folder) are MARKS' in worker/graph.ts, each change named where it happens; a test fails if a statement that sets a
       kept page or row due, or flags the setups, is called anywhere else. The one left apart is not a node (the Streams servers'
       manifests, kept to stand in: streams.ts).
     - **The hub's own cacheTTL** (14 Dec; learned:L-AM-08). The hub's answers were direct (a watch recorded at once, Recently
       Watched and the rows made from what someone has seen read fresh at every ask), but the hub told AIOMetadata to keep each
       row's answer for 5 minutes to an hour (rows.ts, catalogFor), so a watch sat behind a lag the hub set itself, and a kept copy
       remade three quiet minutes after it could read that old answer. The rule: **a row gets cacheTTL 0 only when something the
       person does in an app changes it at once. A row whose inputs are themselves on a clock keeps its ttl.** With 0, AIOMetadata
       4.2.3 keeps nothing of a `custom.` catalog and asks the hub at every ask. So:
       - cacheTTL 0: the Watchlist and its MDBList side (adding from an app is the signal), Recently Watched (a watch), Up Next (a
         finish; D-GR-1 reads its page right after), each For you place and Right now (a finish reworks them at once).
       - Their own time: Recommended (Trakt's read every 6 hours, its seeds from the nightly and marked runs: a finish changes it
         only by dropping a title, and it is the busiest row, about 977 asks a day) 15 minutes; New for you (calendars, read hourly)
         15 minutes; their own and liked Trakt lists (the hub's pages, 15 minutes old at most) 15 minutes; and everybody's: Trending
         3 hours, Popular 6, Top Rated and Learning Corner a day, the Services and Genres folders an hour, a shared list 15 minutes.
       - Not this layer: the hub's own page ages between it and Trakt or MDBList (5, 10 and 15 minutes; rows.ts, readAge) stay as
         they are, and so does the kept copies' remake three quiet minutes after a watch, which now reads a true answer (no second
         remake). Rows.ts keeps the two apart: `ttl` is the page age, setupTtl what the setup is told.
       - Every setup takes it with no one touching anything: SETUPS_VERSION 23 (native.ts) has the cron save each hub's setups again
         once (foryou.ts, catchUp: a hub every other run), and a person's setup whose catalogs changed is written; one with no row
         the hub serves writes nothing.
       - Cost, measured (tests/aiom.test.mjs; the table in learned:L-AM-08): one answer of Recently Watched, Up Next or the
         Watchlist reads under 40 rows (Recently Watched about 310 at most, however long the history); a For you place about 25,
         plus one row for every title finished here, so thousands an open for someone with thousands (not cut yet; proposed there).
         At most one more ask of the rows address for each app row-page ask, about 7,100 a day in prod.
     - **Declared, left as they are:** the kept copies waiting for a free run after something moved, and for the next open after a
       row the hub makes anew, behind AIOMetadata's cacheTTL where a row has one.
   - **Tests:** api.test.mjs pins the declared edges, the clocks and that every edge a change marks has its mark; aiom.test.mjs pins
       that a save that changes nothing, or a watchlist that moved, re-picks nothing before the day's pick, and that a change of kinds
       of pick re-picks every place on the next run (beside the finished watch's places, 3 a day, pinned already).

## What it costs

- Step 1: a column on each kept copy and a tighter rule where copies are set aside and remade.
- Step 2 (built, measured 7 Dec): the same reads, writes and calls as before, moved after the answer; no cron step. The scale
  harness, one hub, a third of people with Trakt and MDBList, 5-minute runs, day 1, with AIOMetadata asking each person's own rows
  as their Home opens (each no more often than the `cacheTTL` it was given):

  | People | Rows read a day, before / after | Rows written a day, before / after | Of which the rows asked for (asks: read, written) | Trakt reads for them |
  | --- | --- | --- | --- | --- |
  | 50 | 341,617 / 341,562 | 5,924 / 5,905 | 398: 25,237 / 25,220, 588 / 571 | 119 / 119 |
  | 100 | 765,384 / 765,342 | 7,623 / 7,589 | 792: 73,866 / 73,832, 1,184 / 1,150 | 268 / 268 |

  The few writes fewer are pages two asks at once no longer both read again. With every Trakt read answered two seconds late (50
  people, day 1, 397 asks): before, 85 asks waited over a second (90th percentile 2.0 s, longest 6.0 s, 242 s waited in all);
  after, none (90th percentile 11 ms, longest 68 ms, 3.6 s in all). On day 0, with nothing kept yet, both wait alike: a page
  never read is read while asked.
- Step 3 (built, measured 8 Dec): the same harness, day 1, everyone without a limit, AIOMetadata asking each person's rows
  the hub serves (these now among them) as their Home opens, each no more often than its `cacheTTL`:

  | People | Rows read a day, before / after | Rows written a day, before / after | Asks of the rows address (of which these rows) | The hub's outside calls for them a day |
  | --- | --- | --- | --- | --- |
  | 50 | 341,247 / 345,190 | 5,905 / 6,093 | 397 / 564 (167) | 21: TMDB 10, Trakt 10, MDBList's site 1 |
  | 100 | 760,182 / 767,147 | 7,570 / 7,901 | 791 / 1,101 (310) | 21, the same |

  About 1% more rows read and 3 to 4% more written, nearly all of it the asks themselves (each ask writes one count of the requests made, as every
  request does). The hub's outside calls for these rows do not grow with people: per hub and limit, Top Rated's two five-page
  searches a day, Trakt's two trending charts every 3 hours while asked, the list once a day. Before, they were not one call per person
  either: AIOMetadata keeps a TMDB row or a Trakt chart once per server and settings (learned:L-AM-04), so about the same, about 20 a
  day for each AIOMetadata server and set of settings (Trakt's two charts every 3 hours, Top Rated's first pages once a day, the list
  once). What step 3 buys is not calls: it is a last good copy and a stand-in for each, the same rows on every Home server (a failover
  reads the hub's), and a row made once however many servers and settings there are. What it costs is the asks: AIOMetadata keeps a
  row from another addon per setup, so each person's setup asks the hub for each of these rows once per its `cacheTTL` when their Home
  is opened (167 and 310 a day here), each a request on the site's daily allowance and the hub's own count. An ask took 20 to 90 ms at
  the longest, as before. Every making is on a request's waitUntil, eight outside calls at most, within the Free plan's 50 a request;
  nothing in the cron.
- Step 4 (built, measured 8 Dec): the same harness as step 3's, day 1, a third of people with Trakt and MDBList, before (d861411) and
  after (cd27063):

  | People | Rows read a day, before / after | Rows written a day, before / after | Outside calls a day, before / after |
  | --- | --- | --- | --- |
  | 50 | 311,653 / 312,088 | 6,672 / 6,679 | TMDB 360 / 360, Trakt 620 read and 29 written / 622 and 29, MDBList's site 16 / 16 |
  | 100 | 705,020 / 705,024 | 8,957 / 8,961 | TMDB 361 / 361, Trakt 814 and 40 / 814 and 40, MDBList's site 1 / 1 |

  The same within a run's noise (0.14% more read at 50, nothing at 100): a change writes the statements its trigger wrote, the steps
  run in the order they did, and nothing new is read. What it buys is not rows or calls but one place that says what each node reads
  and when it goes stale. (Step 3's figures were taken on an earlier copy of the hub, before the day's later changes; the pair here is
  what compares.)
- A person's picks (one pool, measured 8 Dec, the same harness and day as step 3): rows read and written and outside calls a day
  within 1 to 3% of the picks before it, at 50 and 100 people; the day's log writes one row a pick (131 and 248 a day). The table is
  in limits.md, What the picks cost.

Measured as the history copy was (docs/dev/limits.md): rows read and written a day at 50 and 100 people, before and after each step.
