# The source graph (a design; parts built)

[What AIOHub is for](vision.md) says how rows should be made: `source := what it needs + how to make it + when it is stale + the
last good copy`, and `row := sources → blend → leave out → order`. This page is how the hub gets there from what it has, in steps
that each ship alone. Marked **(built)** where it is.

## What there is today

Two layers, wired by hand.

- **What makes a row's titles.** Three makers:
  - The hub, for For you, Right now, Recommended, and the Services and Genres blends. Their outside answers (TMDB, FlixPatrol)
    are sources already (worker/source.ts, **built**): each with an age, a last good copy, ways to be made, kept per hub and
    shared by everyone in it.
  - Trakt and MDBList pages, for Watchlist, Recently Watched, Up Next and New for you: kept per person, each with its age. A row
    asked for is answered from them at once, and a page past its age is read again behind (rows.ts, Opened: step 2, **built**).
    Before, opening those rows waited on Trakt whenever a page was 5 to 15 minutes old.
  - Each person's AIOMetadata setup, for Trending, Top Rated, Popular and Mixed Genre Collections, on its own cache. The hub
    cannot share these, refresh them, or stand in for them, and Mixed Genre Collections rests on one list per folder.
- **What answers the app: the kept copies** (kept.ts, **built**): one per person and request, answered at once, asked again behind
  when over five minutes old, made again by a background run when the person did something (only the copies that read what they do:
  step 1, **built**).
- **Triggers are written by hand:** "they did something" (`moved`) set aside every copy of theirs and remade all of it (now only those
  that read their activity: step 1); daily
  hours (01:00 Services and Genres, 04:00 Recommended and look-ups, 05:00 picks); a setup saved.

What that costs:
- **Not instant when it matters most:** after someone finished an episode, every row of theirs waited for the server on their next
  Home, though Top Rated, Trending and the folders cannot have changed (unless watched titles are left out everywhere). Step 1 ends
  this for those rows.
- **Calls nobody needed:** the same remake for rows whose inputs did not change (ended by step 1); the same Top Rated asked for by
  each person's setup.
- **Rows with one way to exist:** the AIOMetadata-made ones.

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
| A personal row (Recommended, For you, Up Next, Watchlist) | their activity, their accounts' lists, outside answers | an input is stale | per person |
| What leaves out watched titles | a row, their activity, Watched titles | either input is stale | per person, only where Watched titles says |
| A kept copy (what the app is answered) | its row as the app asked for it | its row is stale | per person and request |

The rule the triggers come from: **a node is stale when one of its inputs is.** A watch makes stale their activity, and so every row
that reads it, and, only where Watched titles leaves them out everywhere, the shared rows' "left out" step. A new Trakt chart makes
Trending stale for everyone at once, and nothing else.

## In what order

1. **Each kept copy says what it depends on (built).** When a copy is kept, the hub notes whether its row reads the person's activity:
   their own lists, the hub's personal rows (Recommended, For you, New for you, Up Next, Recently Watched), and every row when
   Watched titles leaves them out everywhere. A move of theirs sets aside and remakes only those; the rest stay answered at once and
   are asked again behind on age, as now. Smallest step; the served layer of the graph. Gains: Home instant after watching; fewer
   remakes. As built (kept.ts, `acts`; 7 Dec): everybody's rows are named by their catalog or folder (native.ts, everybodys), and any
   row not named counts as reading their activity, a For you or Right now place among them (its catalog changes with each day's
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
   answered once. The same rule covers their Trakt lists, Recommended's Trakt side and For you's look at what they watched. An empty
   page past its age is not known empty now, so it notes nothing (rows.ts, ownCatalog); the next ask, or kept.ts's recheck, does.
   No cron step: one that read every person's pages on age would read Trakt for rows nobody opens, and 50 calls a run (the Free
   plan) would cover a few people a run. The cron's readers (recs.ts, ahead.ts, hearts.ts) and the recheck read as before.
3. **The AIOMetadata-made rows move under the hub.** The hub serves Trending, Top Rated, Popular and each Mixed Genre folder as it
   serves Recommended (rows.ts, `/api/rows/<token>`): made once per hub and content limit, shared, with a stand-in each (a second
   list, or TMDB's own for the theme, as the Genres folders have). Each person's setup goes on giving the apps their posters and
   details. Through the test hub first: it changes what every setup reads. Gains: shared, refreshed, never one way to exist.
4. **Change spreads along the inputs.** A background step marks stale what depends on what changed, and remakes only that, within
   each run's calls. The hand-written hours and `moved` go. Gains: one rule instead of many; the Background work rows say what each
   node waits on.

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
- Step 3: one request to the hub per such row per setup cache period (AIOMetadata keeps each answer for its `cacheTTL`), against
  one outside call per person today; the shared row is made once.
- Step 4: the graph's edges are declared once in code; the triggers that exist today are removed as each node takes them over.

Measured as the history copy was (docs/limits.md): rows read and written a day at 50 and 100 people, before and after each step.
