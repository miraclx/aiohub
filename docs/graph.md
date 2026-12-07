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
  - Trakt and MDBList pages, for Watchlist, Recently Watched, Up Next and New for you, read when the row is asked for and its page
    is 5 to 15 minutes old (rows.ts, fill). So opening those rows can wait on Trakt.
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
2. **The hub's own rows become sources.** Watchlist, Recently Watched, Up Next and New for you are made behind like the rest, each
   from its declared inputs, so opening a row never waits on Trakt or MDBList. Gains: no row makes a call when opened.
3. **The AIOMetadata-made rows move under the hub.** The hub serves Trending, Top Rated, Popular and each Mixed Genre folder as it
   serves Recommended (rows.ts, `/api/rows/<token>`): made once per hub and content limit, shared, with a stand-in each (a second
   list, or TMDB's own for the theme, as the Genres folders have). Each person's setup goes on giving the apps their posters and
   details. Through the test hub first: it changes what every setup reads. Gains: shared, refreshed, never one way to exist.
4. **Change spreads along the inputs.** A background step marks stale what depends on what changed, and remakes only that, within
   each run's calls. The hand-written hours and `moved` go. Gains: one rule instead of many; the Background work rows say what each
   node waits on.

## What it costs

- Step 1: a column on each kept copy and a tighter rule where copies are set aside and remade.
- Step 2: the four rows' pages read behind instead of on request; a little more each run, much less on each Home.
- Step 3: one request to the hub per such row per setup cache period (AIOMetadata keeps each answer for its `cacheTTL`), against
  one outside call per person today; the shared row is made once.
- Step 4: the graph's edges are declared once in code; the triggers that exist today are removed as each node takes them over.

Measured as the history copy was (docs/limits.md): rows read and written a day at 50 and 100 people, before and after each step.
