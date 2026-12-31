# What every row is made of

For people working on AIOHub. The plain version: [How Home is made](how-home-is-made.md) and
[Your Home](../your-home.md#daily-rows-and-why-each-is-there).

How each Home row gets its titles, as short formulas. Read the first two parts once; after that each row is one line.

```
:=   is made of              ∪   put together, each title once
−    leave out               |   only where
⟶    read by (whose server asks, with whose key)
⇄    in turn, one title each
```

## 1. Where titles come from

| Source | What it knows | Who asks it |
|---|---|---|
| **Here** | what was played or downloaded in the apps | the hub, from its own database |
| **Trakt** | history, watchlist, lists, up next, recommendations, calendars; its public trending and popular charts | the hub, with the person's Trakt sign-in; the charts with the site's own Trakt app |
| **MDBList** | history, watchlist, lists (own, liked, and ready-made ones) | the hub with the person's key; AIOMetadata with theirs, else the hub's |
| **TMDB** | recommendations, film series, searches, ratings, popularity | the hub and AIOMetadata, with the hub's key |
| **FlixPatrol** | Top 10 by service and country, one file a country, through a public copy on GitHub | the hub and AIOMetadata, no key |
| **Letterboxd** | a few genre lists | AIOMetadata |
| **Wikidata, Wikipedia** | a death date, and how many people read a page | the hub, no key, never with anything about a person here |

**AIOMetadata** is each person's own setup. The hub either hands it a finished list, or tells it which list or search to show.
What it does after that (its own filters, art, caching) is its own.

## 2. Words used below

```
watched    := Trakt history (if connected) ∪ MDBList history (if connected) ∪ played here to the end (80%, Trakt's line: learned:D-MK-1; or ticked)
              newest first: what a row lists, or starts from
              Trakt: read back until enough different titles, 1,000 entries at most
              MDBList: the newest 2,000 titles      here: the newest 300 plays
downloads  := files fetched here with no play heard, last 180 days, newest 200: a download (asked, or asked for plainly with no seek
              within a minute, by any app) or a play the app never reported (3+ reads over 5+ minutes)
interest   := watched ∪ downloads, newest first
seen       := every film and show Trakt has as watched (read once a day; an hour after a refusal) ∪ watched ∪ everything ever finished here ∪ downloads
              one set a person: whatever suggests something new leaves it out, when it is picked and when it is served
              (with Watched titles Shown everywhere it is served after the rest instead)
              a title is matched by its IMDb id or its TMDB id (where only one is known the other is looked up)
              − films marked unwatched in an app since
              Trakt's lists not read yet: what is known so far; an account that never answered: the row waits
started    := two minutes or more played here, or ticked
dropped    := shows hidden or dropped on Trakt
              seeds nothing from then on (daily rows, Recommended), unless they had finished it (the furthest episode
              they finished is its last one out, however long ago): it still seeds; dropped partway or with the finish
              not known, it stops (learned:D-PK-13)
watchlist  := Trakt watchlist ∪ MDBList watchlist
limit      := the person's content limit, else their group's, else the hub's
              judged by the first rating along a chain: their country, the US, where the title is from (learned:D-LM-1)
              Kids: G, PG, TV-Y to TV-PG, or 10 and under     Teens: also PG-13, TV-14, or 14 and under (RATINGS_BY in data.ts)
              every rating that country gives it must pass; rated nowhere along the chain: Teens in, Kids out; not looked up = out
              put on every list the hub serves, at the moment it is served
seeds      := films in interest ∪ shows in interest | 3 episodes finished, or all of it
turn       := the first page moves on every 6 hours, so the same titles don't always lead
shuffled   := as the Home holding the row says (one switch, any row; its own, else its group's, else the hub's; never a sharer's):
              a row the hub serves (⟶ hub): read whole, then ordered by day (UTC), hub, person and row, the same at every page all
              day; it does not turn
              a row AIOMetadata makes (⟶ AIOMetadata): its randomizePerPage, each page in a new order each time it is asked for
              a row of folders: each folder its way (the four Letterboxd ones of Mixed Genre: AIOMetadata's); the same catalog as
              a row and as a folder: the row's choice
```

**What leaves out what they've seen goes by what a row is for, and by one choice, Watched titles (theirs, else their group's, else
the hub's; kept as the switch it grew from: off or none = suggestions, on = everywhere, and 'shown'):**

```
                         suggestions (default)   everywhere                      shown
suggests something new   − seen                  − seen                          seen after the rest
everybody's              everything              − what AIOMetadata reads        everything
an occasion, or a chart  everything              everything                      everything
finishes a series        everything              everything                      everything
their own                their own rule          their own rule                  their own rule

suggests something new := the picks because, actor, crew, genres, different and new; Recommended
                          picked by what they have not seen whatever the choice (4 left), so a row is never named as new for
                          titles they have watched; with shown, served with what they have seen after the rest
                          (a pick under a limit is AIOMetadata's search: not − seen; everywhere: − what AIOMetadata reads)
everybody's            := Trending, Top Rated, Popular, Services, Genres, Mixed Genre, Add a row's ready-made rows, lists
what AIOMetadata reads := MDBList sync on: what their MDBList has as watched (what they play here goes there)
                          else nothing, and their page says so; MDBList sync with Trakt connected to the hub: a watch only
                          Trakt has stays (their page says so)
                          in every row but those whose id says watchlist, up next or history (AIOMetadata 4.2.3,
                          catalogFilters.ts) and those that say so themselves (series, seasonal, top10)
an occasion, a chart   := the picks ahead, remember, talked, seasonal, top10
finishes a series      := the picks' series: what is left first, then what they have seen; gone once they have seen it all
their own              := Watchlist, Up Next, New for you, Recently Watched, Pick back up (each below)
```

## 3. Their own rows

```
Watchlist           := see-now ∪ watchlist                                   order: see-now's own, then newest added
                       watched titles stay on it                             ⟶ hub
see-now             := Trakt connected?  one of their own Trakt lists they chose (learned:D-RW-3), as that list as a row reads it
                                          (its kept pages, read again behind once 15 minutes old: a call to Trakt for each 100 titles the row reaches)
                       none?             nothing
                       − a title they start (a play of it, or of any episode of a show, comes to two minutes; or a tick):
                         taken off the list on Trakt, through the outbox, only with Trakt sync on
New for you         := Trakt?  new episodes and releases of what they follow, last 99 days (its calendars read hourly)
                                − dropped − started − watched
                                ∪ the same, for shows only known from here or MDBList
                       none?   shows they play or download, and their watchlist
                                | a new episode, or out to stream or buy, last 99 days
                                − started − watched − downloaded episodes
                       newest 50                                             ⟶ hub
Up Next             := Trakt?  Trakt's up next ∪ shows Trakt doesn't know of − dropped
                       none?   shows whose newest episode is after the furthest one they finished
                       offered only | Trakt connected and Trakt sync off; kept where on
                                                                             ⟶ hub
Recently Watched    := watched, newest first                                 ⟶ hub
Recommended Movies  := TMDB's recommendations for their 10 newest seeds − dropped − left out ("Not from this title again")
Recommended Shows      − seen − watchlist (first 100); one recommended by more seeds comes first; 60 at most, once a day
                       Movies, under 20 from films: ∪ after them, for each show seed, films of its country, language and
                       every genre films share, most voted first, 200 votes up (TMDB, kept a week per hub)
                       Trakt?  mixed one for one with Trakt's own 50 (read every 6 hours) − watchlist, those on both first
                       − seen − dropped − left out, again when served
                       then turn                                             ⟶ hub
My lists            := their Trakt ∪ MDBList lists − see-now, a folder each; 16 at most with Lists I liked
Lists I liked       := lists they liked on either
Shared by someone   := that person's Trakt list, read with that person's sign-in, under the viewer's limit
                       on any Home; on the sharer's own − what their My lists or Lists I liked shows
                                                                             ⟶ hub (Trakt), AIOMetadata (MDBList)
a list as a row     order: the list's, or shuffled (2): a Trakt list of theirs or one shared here by the day (⟶ hub); a list
                       AIOMetadata reads itself (MDBList, a Trakt or TMDB list by its link, Letterboxd) a page at a time.
                       The same list as a tile of a folder is the same catalog, so it shows as its row says.
                       One added by its link keeps the list's page (Row.link), shown in its sheet (learned:D-RW-5).
Continue watching   := the player's own. The hub adds nothing
Upcoming            := the player's own. The hub adds nothing
```

## 4. Everybody's rows

```
Trending            := no limit:  most watched where they watch (learned:D-RC-2): their country's streaming Top 10s, put together
                                  (each title by Σ 1 ÷ (20 + its place), a title on several first; never a kids' chart), named
                                  "Most watched movies in <country>"; one catalog a country (`trending_in_<cc>`), made once a hub
                                  stand-ins: the world's Top 10s, Trakt's trending chart, TMDB's trending of the week
                                  no country known, or none with a file: the world's Top 10s, named "… in the world", same stand-ins
                       limit:     TMDB, by popularity; films: rated for it    stand-in: Trakt's trending chart
                       country := where most of their plays came from over the last 30 days, else most of their devices, else none;
                                  changes only when that majority does; worked out nightly (worker/where.ts)
                       (the plain `trending` catalog, Trakt's chart then TMDB's week, still answers a setup from before)
Top Rated           := TMDB's best rated, 500 votes or more, no documentaries or news; films: rated for a limit
                                                                             stand-in: Trakt's popular chart
Popular (off)       := TMDB by popularity; films of the last 180 days, shows aired in the last month; films: rated for a limit
                                                                             stand-in: Trakt's trending chart
                       each made once for the hub and limit, the first 100 (TMDB: five pages), and handed to everyone's setup
                       at their rows address; the last good copy answers at once, made again behind once past its age
                       (Trakt's trending 3 hours, TMDB's a day, Trakt's popular a day); the stand-in only while the row's own
                       source has nothing within its keep (TMDB a month, Trakt's trending 2 days, its popular a month)
                       under a limit a film the rated search found counts as rated for it until its own rating is known;
                       shows wait for their ratings, as on any of the hub's rows                                       ⟶ hub
Services            := per service: its films ⇄ its shows; each its list: an MDBList list in its own order (HBO Max shows: a TMDB search)
                       no limit:  some kinds start with the hub's blend of 60, then their list − those, once a day for the hub:
                                  films of Netflix, Prime Video, Disney+, Apple TV, HBO Max, Crunchyroll;
                                  shows of Prime Video, Disney+, HBO Max, Discovery+            ⟶ hub
                                  then AIOMetadata's own two lists, films after films, shows after shows: nothing more while the
                                  hub's is whole; all of the folder while it is empty or does not answer
                       watched titles stay, as for any everybody's row
Genres              := per genre or theme: its films ⇄ its shows (or the one there is), each a list (MDBList or Letterboxd) in its own order
                       no limit:  a kind with a theme starts with the hub's themed, then its list − those, once a day for the hub ⟶ hub
                                  (37 folders, those below); then AIOMetadata's own lists, as for Services
                       limit, and a folder the hub does not make: as it always was                  ⟶ AIOMetadata
  themed := sum of weight ÷ (20 + place) over:
              today's list (read from MDBList's site, daily), its first 100, 2
            ∪ TMDB's most popular of the theme, rated 6 or more, its first 60, 1           (asked weekly)
  theme  := the folder's TMDB genre (both, when every word is one: Action Adventures, Action Thrillers),
            else the keyword that is the theme's own name; 100 votes (shows 50), keyword 50 (shows 20); shows without talk, news, soap
            (but Kids, Reality)
            counts only with 30 rated titles or more                     ⟶ none: High Seas Heroics, International, Robots and AI,
                                                                            Tearjerkers, VHS-Era Frightmares (rule; so none: Classics, Independent)
  a list the hub can't read (Letterboxd: Frontier Grit, Myths and Legends) ⟶ the folder as it is
  Zombie-O-Rama films := its search's 200, then the plain zombie search's (no rating), − those          (both weekly)
  a kind is: themed of today's list (else the list last read, 7 days at most; else none: the theme alone);
             no theme (TMDB down over 2 weeks, or under 30): its list alone; a folder with no theme at all is as it always was
  a TMDB answer is kept by what was asked: folders asking the same (Kids, Family Movie Night films) ask once
  study: genres-20261204 (held-out .470 today ⟶ .531; equal weights .565, but fewer of today's first 20 kept)

  Judged no better with a theme (left as they are):
  | Folder, kind            | Why                                                                     |
  |-------------------------|-------------------------------------------------------------------------|
  | Short Films             | the theme's titles and the list share nothing                           |
  | Favorite Cartoons       | the list and the theme mean different things                            |
  | Lovable Monsters        | the list and the theme mean different things                            |
  | Nature (shows)          | wrong titles went from 0 of 8 to 3 of 14                                |
  | Dark Fantasy            | worse on every measure                                                  |
  | Romance (shows)         | the theme brings in shows that aren't romance (The Legend of Korra)     |
  | War Stories (shows)     | wrong either way (TMDB's genre is War & Politics); kept as it is        |
  | Creature Features       | a search already; its theme ("monster") gives Monsters, Inc.            |
  | Anime (films)           | a search already, of that very theme                                    |
  | Animated Comedies       | a search already, of that very theme                                    |
  | Zombie-O-Rama (shows)   | a search already, of that very theme                                    |
Mixed Genre         := one list per theme, films and shows as it has them
                       Learning Corner: its MDBList list as the hub keeps it (from MDBList's site, daily; the last two weeks),
                                        then the setup's own read of it after                                          ⟶ hub
                       the other four: Letterboxd lists, which the hub cannot read                              ⟶ AIOMetadata
                       TMDB searches, by popularity, instead of a list: HBO Max shows (US); Anime films; Creature Features;
                       Animated Comedies (no anime); Zombie shows (no anime); Zombie movies (horror)
  blend := sum of weight ÷ (20 + place) over:                                          the US's, 40 titles at most of each
             the service's Top 10 (FlixPatrol), 2; none: the world's, those on the service there, 1
           ∪ popular on it: TMDB, in the subscription, rated 6 or more, 100 votes (shows 50), 1
           ∪ new on it: the same, films of 2 years and 50 votes, shows first aired within 5 years and 20 votes, 1
           ∪ TMDB's trending of the week, its first 100, only titles another has, 1
           − no picture − talk, news, soap (in popular and new) − reality (but Discovery+)
           − a Top 10's title over 60 days old that TMDB does not place on the service
           a list that did not answer, or a Top 10 over 4 days old, doesn't count; without both the Top 10 and popular, no blend
  a kind is the first of: today's blend, the last good one (7 days at most), its list as the hub last read it (7 days at most)
  a service goes to Homes while each of its kinds has one of those; else its folder is as it always was
  a service still short of a source after the day's last try ⟶ named under Background work
                       limit: a few services become TMDB searches in the US, as the blend's; the rest only where made for it, by kind
                       (a folder with only its films let in opens those)
                                                                             ⟶ AIOMetadata
A folder is known by its picture, or one it had before (`was`), and by a name it had before (`titles`), so it is there once.
Every folder's picture is the hub's own (learned:D-PX-1; scripts/covers.py): a JPEG in public/art/<source> (credited in its
CREDITS.md) at the row's house size for the site and twice that for the apps, sent from the hub's own address, never from GitHub; a
picture it had before, from there or at an old address here, is kept as one it had (`was`), so a saved Home still finds its folder,
and an old address here answers with the new one (public/_redirects).
A row is sent with up to 80 folders, or as many as it is kept with if more: a Home left as it is always saves.
Under a limit a search for films asks TMDB for rated ones. TMDB's search for shows takes no rating: AIOMetadata takes out what is
rated above the limit after, and under Kids the search is kept to what is made for children.
Add a row's ready-made rows := an MDBList list (its order) or a TMDB series (release order) or a TMDB search
                                                                             ⟶ AIOMetadata
  "Because you watched or saved" in Add a row := ready-made world and studio rows | they watched or saved something in it
                                      (which titles each holds is learnt from the row itself, once a week; an empty answer
                                       keeps what was learnt, and is asked again in six hours)
The MDBList lists under them and under the folders := asked with the hub's MDBList key, once a week, 25 a run
                                      gone (404, 403) or under 10 titles ⟶ named under Background work
```

## 5. Daily rows: one pool, for each person each day

Every pick place on a Home (`right-now`, `for-you-1`… as kept; all alike since 8 Dec 2026) takes one of the day's picks for that
person. Every kind offers what it has; a candidate with a reason of its own (about them or timely) is good enough; the places go
down the order of kinds, each kind's best first, three of a kind at most, and one Before row with nothing of theirs (A 0) at a time,
never in the first place while a row of their own is on their Home (it goes just after the first)
([learned:D-PK-1](learned.md), the parts; the order and the bar since 18 Dec: [learned:D-PK-10](learned.md); the one Before row since
20 Dec: [learned:D-PK-11](learned.md); not first while one of theirs is on Home, since 20 Dec: [learned:D-PK-12](learned.md)).

```
kinds, in the one order (K: 2 for each kind below it; the order the places go down, never a part of good enough)
          ahead 26   remember 24   because 22   series 20   pickup 18   seasonal 16   year 14   actor 12   crew 10
          new 8   top10 6   genres 4   different 2   talked 0 (off until a manager turns it on)
          an order saved before there was one: each side's k-th kind as saved takes that side's k-th place here; a side saved as it
          started says nothing; More with an actor in its own place. A whole order kept before a kind was added (Best of the year,
          17 Dec) is read without it: the new kind follows the order above (learned:D-PK-8). A kind switched off keeps its place:
          no other weight moves.

score  := K + A + T + Q + F, 100 at most: orders a kind's own (K is the same within a kind); every pick keeps its parts and why
          (the site words its reason, and lays the day out again by an order being edited, asking nothing)
  A, about them (the largest that applies; r = how recent the title it came from is: e^(-days/30), 0.35 at least; for a film or
     an episode they played part of here (25% of it or more, not finished) and nothing more, r is also scaled by how far: half at
     25%, rising to all of it at 80%; under 25% it was a peek and counts for nothing (learned:D-PK-5))
          ahead     40 its new film on their watchlist; 30 an earlier film watched; 20 one downloaded or played; else 0
          series    20 + 15 r            because   35 r watched; 30 r downloaded or played unreported; 20 on their watchlist
          pickup    30                   crew      35 r            actor   (30 + 5 for each title past two) r, 35 at most
          remember, talked  10 for each of the person's films they watched or downloaded, 30 at most
          seasonal  15 if they watched or played one of its films in the last 30 days
          top10, new  10 if a title of it is on their watchlist            genres, different  15
          year      15 x the share of its first 10 in the 3 genres they watch most (as their genres', from their 4 newest films and
                    the shows they left partway), + 10 if a title of it is on their watchlist
  T, timely: picked once a day, T rolls (learned:D-PK-7): worked out from what each pick says of itself for the time the day is
     laid out (timelyAt), never kept from an earlier layout
          ahead     its first day in cinemas in their country d days away: 30 - d; that day and 7 after: 30; then 3 less a day;
                    none listed there, or no country known for them (a hub's or a group's Home too): TMDB's own date for the film,
                    and the reason says whose ("out 18 Dec in the US"); with nothing of theirs in it (A 0), 20 at most;
                    over for them once it is 0 after that day (day 17), and once they have seen the new film itself (anywhere
                    the hub counts it as seen)
          remember  30 - 4 a day since the death            talked  20 - a day since first in the news (`since`)
          seasonal  28 in its heart (Christmas 1 to 25 Dec, Halloween 15 to 31 Oct), 14 in the rest of its window
          year      15 to 31 Dec: 24 on the 15th, rising evenly to 30 on the 31st; 0 outside it, so a row of it leaves Home
                    with the year
          top10, new  15
          because, series, crew, actor  from a title they finished (watched; not one downloaded, saved or watched part of), h hours
                    ago: 15 (1 + cos(pi h / 24)), 0 from h 24: 30 right after, 29.5 at 2 h, 25.6 at 6, 15 at 12, 4.4 at 18
                    (learned:D-PK-7). These kinds have no other T: A is how much it is about them and fades over a month (r),
                    T is whether now is its moment and is gone in a day
  Q       3 x (how full: titles / 20, 1 at most, + mean vote / 10), 6 at most: a tiebreaker within a kind
  F       5 less for each of the last 3 days it was placed, for every pick (the day's log, pick_days): it orders a kind's own, and
          at -15 (placed on each of the last 3 days) the pick goes after every other (stale), never off Home

good enough := A or T 15 at least; a kind from what is going on (ahead, remember, talked, seasonal, year, new, top10) also needs
          T over 0, its moment not over. Never K, Q or F: the order says which comes first, a row's fullness only tells a kind's
          own apart (a series row has 2 to 5 films, a genre's 20), and a row too thin is not offered at all (ENOUGH titles)
places := kept picks stay where they are, and count
          their year in review (26 Dec to 10 Jan, a real year only) is held in the first place no kept pick holds, as a kept pick:
             history_review_<year>, its ten titles, served by the hub (learned:D-YR-1)
          not good enough goes; one a key; a Before row and a More from row of one film series are one (the higher; a More from row keeps
             the release's day and watchlist in its reason)
          3 of a kind among the candidates at most (as the options keep); 2 rows of one title they watched at most (its Because,
             series, director, an actor in it: an actor's by the newest title of theirs they are in), a kept one counting: the third
             goes to the next that is good enough (learned:D-PK-7)
          in Home order: first the rows from a title they finished in the last half day (Because, series, director or actor with T
             15 or more: learned:D-PK-7), then down the order of kinds, each kind's best first (score); a stale pick after every other (learned:D-PK-10; until 18 Dec each place the best left, D-PK-2)
          a place left over holds nothing: no catalog is sent for it, so no app lists it; the site says "No pick today, picks again
             <when>" as any row with nothing for them now says its own (learned:D-RW-4)
          a finished watch fills the places not kept again by this same rule (3 a day at most), over the day's pool (its picks, then
             its options) and the finish's own candidates (Because you watched, a series, a director, an actor, as of the day's pick,
             T as of the finish): at once, in the background of the report that said so, and its setups saved there too; what that
             cannot do (the whole pool to work out, a finish before the pick hour, a request cut off) the next run does
          each layout keeps the first hour on, before the next day's pick, at which T rolled on would fill the places otherwise
             (`roll`); the cron lays the day out again then, from the day's pool alone (nothing asked of anyone), at most once an
             hour, the setups saved only when the places change; nobody else is looked at. An option put in a place by hand
             stays until the next pick
          a row from a title left out for good, or from a show dropped since (− dropped, above), leaves the day's pool at every
             layout (a finish, a roll, a kept pick too); a show newly dropped has the day laid out again at the next run
options := everything not placed, best first, 3 of a kind at most, kept for the Edit sheet (Use this instead, good enough or not)
log     := each day's placed picks and every candidate with its parts and why, by hub, person and day, kept 60 days (forget.ts);
           a pick again the same day writes over the day

  a change   := never picked for, or their places, kinds of pick or limit changed: noted by the save (hub, person, when)
                picked in the next run, ahead of every step but the setups owed (resend); oldest change first, one a run;
                never two runs in a row: the run after one is the other steps' (and the picked hub's setups'); the day's step,
                when it has the run, takes a change first
                before it, in their turn: Trakt read again when due (a run); what is going on looked at when that is due today
                (moments, 2 runs at most; not when its look failed: that is tried again in an hour)
                4 runs a change at most, counted before each, whatever came of it (a fault too: then the step rests, 10 min
                and on); then its note goes, and the day's step picks for it among the rest
                the day's turns keep their place, after Trakt sync, drift and what is going on
  ready by   := the run it should fall in + 2 min (a run starts at its time or moments after, a pick takes seconds; under 5, so one run)
                run = the next, after the setups owed (one each), + 2 runs for each run of the step ahead: each change ahead,
                a Trakt read first, the look at what is going on (a ceiling: a run left may still pick)
                a run that threw, a rest after it, someone passed over (an hour), or a time later than first said: "taking longer",
                the time moved on; never a time gone by
                on their Home, under "Today's pick" (its pill "Row 2"): "Being picked, ready by 9:45 PM" (the viewer's own time), in the row's sheet, and in
                Add a row's toast; the page reads the hub again at that time, then each minute until it is filled, only while shown
```

| Kind | What it is | Needs | Filled by |
|---|---|---|---|
| **series** · More from X | the film series of each of their 4 newest films, all that is out: what is left first; the score picks among them, no cap a day (one with nothing left to show is no candidate) | 1 left, and 1 seen | hub |
| **ahead** · Before X | the earlier films of a series with a new film out soon (below) | 1 | hub |
| **because** · Because you watched | TMDB recommendations of 4 newest seeds and 2 older ones − seen; and one more from the newest title on their watchlist they have not seen (of the first 2 with enough), "Because X is on your watchlist" | 4 left | hub |
| **pickup** · Pick back up | shows last watched 3 weeks to a year ago with an episode left − watched again since | 1 | hub |
| **remember**, **talked** | someone remembered or in the news (below) | 4 | hub |
| **actor** · More with X | an actor among the first four billed in 2 or more of their 6 newest films and 4 newest shows (a show's over all its seasons), the one in most, then in the newest; never someone remembered or in the news today; their films as Remembering lists them − seen | 4 left | hub |
| **crew** · "Name, director of Title" | films the directors of their 2 newest films directed (TMDB's credits, job Director), by popularity − seen. Over 40 characters, the surname alone; still over, "More from Name" | 4 left | hub (a limit too) |
| **seasonal** | TMDB's Christmas (15 Nov to 31 Dec) or Halloween (1 Oct to 1 Nov) keyword, by popularity | 4 | AIOMetadata |
| **year** · Best films of 2026, Best shows of 2026 | 15 to 31 Dec, each year: films first out that year and out to stream or buy at home by today (release types 4, 5), 300 votes or more; shows first aired that year by today, 100 votes or more, no news, reality or talk; each rated 7 or more on TMDB, asked most voted first, 3 pages, then ranked by weighted rating wr = v/(v+m)·R + m/(v+m)·C (C 6.8; m 2000 films, 600 shows: an average alone favours titles few people rated); − seen. Outside its weeks it has nothing ("later": "Back from 15 December") | 4 left | hub (a limit too) |
| **new** · New to stream | out to watch at home in the last month (TMDB's digital or disc release, types 4, 5), in their country, by popularity − seen | 4 left | hub, or * |
| **top10** | FlixPatrol's Top 10 for a service, in the country they last played from, else the world | 4 | AIOMetadata; limit: hub |
| **genres** · Your genres | the genre most of their 4 newest films share, best rated − seen | 4 left | hub, or * |
| **different** | a genre they haven't been watching, a different one each day, best rated − seen | 4 left | hub, or * |

```
hub   TMDB's search, two pages, the first 40 left (crew: TMDB's credits, job Director), kept per hub: good 20 h (credits 3 days)
*     under a limit, a search AIOMetadata runs: TMDB is asked for rated films; not − seen
      (the hub's own ratings are looked up a few at a time, so its rows would start out short)
      crew stays the hub's under a limit: TMDB's search can ask only for any job, so only what is rated for the limit counts
a show's genre counts as a film's: Action & Adventure as Action, Sci-Fi & Fantasy as Sci-fi, War & Politics as War, Kids as Family
their watchlist is read for every pick (2 of the run's calls, kept 10 minutes), whatever kinds are on

what is going on (moments.ts, once a day per hub, from public data alone)
  before X   := the earlier films of a series whose new film is out in the next 14 days or the last 21 (TMDB's own date)
                the new film is one of the 12 most popular; two earlier films with 2,000 votes or more on TMDB
                its first day in cinemas in each country (TMDB's release dates, types 2 and 3), 3 calls a day at most
                on until 21 days after the last of those days, at most 28 after its own: a country it comes to later keeps its
                week; kept as it was, with no call, once TMDB's own date no longer brings it up (learned:L-PK-05); each
                person's row is over sooner, on day 17 after its day where they watch (T, above)
  remember X := an actor among TMDB's most popular, up 1.8 times or new there; died within 7 days by TMDB and Wikidata;
                Wikipedia readers 8 times usual and 500,000 in a day; 6 films or more
                someone in the news who dies: at once, by TMDB and Wikidata alone, and in the news no more
  news X     := the same, 50,000 readers, and a film within 120 days
  a hub's or a group's Home on the site shows in its pick places what is going on that clears the bar with nobody's own watching in it,
                under that level's limit, kinds and order, from what is kept (no call); New to stream and Top 10 said as kinds, as they go
                by where each person watches; or that nothing on fits; each person's own picks may come first
  watched titles stay in an event's row and the season's and a Top 10's: they are occasions. New to stream and an actor's films suggest,
                so − seen (Shown everywhere: after the rest).
  A new film a Before row comes from is not in it.
```

## 6. What is hand-kept

| What | How much | Where |
|---|---|---|
| **Particular titles** | **none** | |
| Film series, by TMDB id | 5: Harry Potter, Fantastic Beasts, The Lord of the Rings, The Hobbit, James Bond | `src/data.ts` |
| Lists made by other people | 14 ready-made MDBList lists; 83 MDBList or Letterboxd lists behind the service and genre folders; the MDBList ones checked weekly (`worker/listcheck.ts`) | `src/data.ts`, `worker/collections.json` |
| Studios, networks, streaming services, genres, keywords | TMDB ids | `src/data.ts`, `worker/foryou.ts`, `worker/services.ts` |
| Season dates | Christmas and Halloween | `src/data.ts`, `worker/foryou.ts` |
| Folder pictures | files in two public art collections | `worker/collections.json`, `src/data.ts` |
| Numbers (how many, how long) | every one above | beside the code that uses it |
