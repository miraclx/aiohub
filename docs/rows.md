# What every row is made of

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
watched    := Trakt history (if connected) ∪ MDBList history (if connected) ∪ played here to the end (90%, or ticked)
              newest first: what a row lists, or starts from
              Trakt: read back until enough different titles, 1,000 entries at most
              MDBList: the newest 2,000 titles      here: the newest 300 plays
downloads  := files fetched here with no play heard, last 180 days, newest 200: a download (asked, or read from the start)
              or a play the app never reported (3+ reads over 5+ minutes)
interest   := watched ∪ downloads, newest first
seen       := every film and show Trakt has as watched (read once a day; an hour after a refusal) ∪ watched ∪ everything ever finished here ∪ downloads
              one set a person: whatever suggests something new leaves it out, when it is picked and when it is served
              (with Watched titles Shown everywhere it is served after the rest instead)
              a title is matched by its IMDb id or its TMDB id (where only one is known the other is looked up)
              − films marked unwatched in an app since
              Trakt's lists not read yet: what is known so far; an account that never answered: the row waits
started    := two minutes or more played here, or ticked
dropped    := shows hidden or dropped on Trakt
watchlist  := Trakt watchlist ∪ MDBList watchlist
limit      := the person's content limit, else their group's, else the hub's
              Kids: G, PG, TV-Y to TV-PG     Teens: also PG-13, TV-14     every US rating must pass; not rated = left out
              put on every list the hub serves, at the moment it is served
seeds      := films in interest ∪ shows in interest | 3 episodes finished, or all of it
turn       := the first page moves on every 6 hours, so the same titles don't always lead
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

suggests something new := For you's because, crew, genres, different and stand-ins; Right now's new; Recommended
                          picked by what they have not seen whatever the choice (4 left), so a row is never named as new for
                          titles they have watched; with shown, served with what they have seen after the rest
                          (a pick under a limit is AIOMetadata's search: not − seen; everywhere: − what AIOMetadata reads)
everybody's            := Trending, Top Rated, Popular, Services, Genres, Mixed Genre, Add row's ready-made rows, lists
what AIOMetadata reads := MDBList sync on: what their MDBList has as watched (what they play here goes there)
                          else nothing, and their page says so; MDBList sync with Trakt connected to the hub: a watch only
                          Trakt has stays (their page says so)
                          in every row but those whose id says watchlist, up next or history (AIOMetadata 4.2.3,
                          catalogFilters.ts) and those that say so themselves (series, seasonal, top10)
an occasion, a chart   := Right now's ahead, remember, talked, seasonal, top10
finishes a series      := For you's series: what is left first, then what they have seen; gone once they have seen it all
their own              := Watchlist, Up Next, New for you, Recently Watched, Pick back up (each below)
```

## 3. Their own rows

```
Watchlist           := watchlist                                             order: newest added
                       watched titles stay on it                             ⟶ hub
New for you         := Trakt?  new episodes and releases of what they follow, last 99 days
                                − dropped − started − watched
                                ∪ the same, for shows only known from here or MDBList
                       none?   shows they play or download, and their watchlist
                                | a new episode, or out to stream or buy, last 99 days
                                − started − watched − downloaded episodes
                       newest 50                                             ⟶ hub
Up Next             := Trakt?  Trakt's up next ∪ shows Trakt doesn't know of − dropped
                       none?   shows whose newest episode is after the furthest one they finished
                                                                             ⟶ hub
Recently Watched    := watched, newest first                                 ⟶ hub
Recommended Movies  := TMDB's recommendations for their 10 newest seeds − dropped − left out ("Not from this title again")
Recommended Shows      − seen − watchlist (first 100); one recommended by more seeds comes first; 60 at most, once a day
                       Trakt?  mixed one for one with Trakt's own 50 − watchlist, those on both first
                       − seen − dropped − left out, again when served
                       then turn                                             ⟶ hub
My lists            := their Trakt ∪ MDBList lists, a folder each; 16 at most with Lists I liked
Lists I liked       := lists they liked on either
Shared by someone   := that person's Trakt list, read with that person's sign-in, under the viewer's limit
                                                                             ⟶ hub (Trakt), AIOMetadata (MDBList)
Continue watching   := the player's own. The hub adds nothing
Upcoming            := the player's own. The hub adds nothing
```

## 4. Everybody's rows

```
Trending            := no limit:  Trakt's trending chart                      stand-in: TMDB's trending of the week
                       limit:     TMDB, by popularity; films: rated for it    stand-in: Trakt's trending chart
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
A Home saved while there was a row of films and one of shows is read as the one row: on if either was, where the first was;
a folder hidden only if both hid it; named as in the films' row unless only the shows' was changed; the films' order first.
A folder is known by its picture, or one it had before; a picture from fusion-starter-kit kept at refs/heads/main (before 3 Dec)
is the same as the pinned one, so the folder is there once (it was there twice: Genres 97 folders, and its Home not saved).
Every folder's picture is the hub's own (learned:D-PX-1; scripts/covers.py): a JPEG in public/covers at the row's house size for the
site and twice that for the apps, sent from the hub's own address, never from GitHub; a picture once taken from there is kept as one it
had before (`was`), so a saved Home still finds its folder.
A row is sent with up to 80 folders, or as many as it is kept with if more: a Home left as it is always saves.
Under a limit a search for films asks TMDB for rated ones. TMDB's search for shows takes no rating: AIOMetadata takes out what is
rated above the limit after, and under Kids the search is kept to what is made for children.
Add row's ready-made rows := an MDBList list (its order) or a TMDB series (release order) or a TMDB search
                                                                             ⟶ AIOMetadata
  "Because you watched or saved" in Add row := ready-made world and studio rows | they watched or saved something in it
                                      (which titles each holds is learnt from the row itself, once a week; an empty answer
                                       keeps what was learnt, and is asked again in six hours)
The MDBList lists under them and under the folders := asked with the hub's MDBList key, once a week, 25 a run
                                      gone (404, 403) or under 10 titles ⟶ named under Background work
```

## 5. For you and Right now, picked each day for each person

```
For you    := from what they watch      kinds  1 series   2 because   3 pickup   4 crew   5 genres   6 different
Right now  := from what's going on      kinds  1 ahead    2 seasonal  3 new      4 top10  5 remember 6 talked   (5, 6 off until a manager turns them on)
              (an order saved before the two sides keeps each side's kinds in their order; Before a big release, which none held, first)

each row  := the best of the next kind in its side's order that has something today, a kind with nothing skipped, then round again
             For you's first round: series, because, pickup, crew (in its order); then a second because (another seed); then genres,
                different (in its order); never a third because before them; the rounds after as before
             Right now's rows first, then For you's, in Home order
             a For you row with nothing of For you's takes Right now's next; still nothing: a stand-in
             a Right now row with nothing holds nothing, and is on no Home in the apps; the site says so: on a person's Home
                "empty" when no kind going on is left among their day's options, else "being picked" (a change, below); on a
                hub's or a group's by the rule below; Add row says it before one is added, and the change says it after
             events (ahead, remember, talked) change places among themselves only: tier 2 someone who died, 1 a series this person
             has seen some of, 0 the rest; of the nearest of a kind usually a different one each week
             nothing on two rows; a Right now row never holds the film series a For you row holds
             the order and each kind can be changed; Right now rows are added like For you's (right-now, right-now-2, …)

  a change   := never picked for, or their places, kinds of pick or limit changed: noted by the save (hub, person, when)
                picked in the next run, ahead of every step but the setups owed (resend); oldest change first, one a run;
                never two runs in a row: the run after one is the other steps' (and the picked hub's setups'); the day's step,
                when it has the run, takes a change first
                before it, in their turn: Trakt read again when due (a run); Right now waits for what is going on when that is due
                today (moments, 2 runs at most; not when its look failed: that is tried again in an hour)
                4 runs a change at most, counted before each, whatever came of it (a fault too: then the step rests, 10 min
                and on); then its note goes, and the day's step picks for it among the rest
                the day's turns keep their place, after Trakt sync, drift and what is going on
  ready by   := the run it should fall in + 2 min (a run starts at its time or moments after, a pick takes seconds; under 5, so one run)
                run = the next, after the setups owed (one each), + 2 runs for each run of the step ahead: each change ahead,
                a Trakt read first, Right now's look at what is going on (a ceiling: a run left may still pick)
                a run that threw, a rest after it, someone passed over (an hour), or a time later than first said: "taking longer",
                the time moved on; never a time gone by
                on their Home: "Right now · Being picked, ready by 9:45 PM" (the viewer's own time), in the row's sheet, and in Add
                row's toast; the page reads the hub again at that time, then each minute until it is filled, only while shown

  within a kind, the best :=  not shown in the last 12 picks first
                              then score = how lately it was watched + how much is in it + how well rated
  stand-in                := Popular films, Popular shows (as the rows), films of the last 5 years best rated − seen
                               (the first three For you places)
  kept for the site       := each place's pick and every other option, 3 of a kind at most: the page lays them out again by
                             another order with the same rule, asking nothing
```

| Kind | What it is | Needs | Filled by |
|---|---|---|---|
| **series** · More from X | the film series of their 4 newest films, all that is out: what is left first | 1 left, and 1 seen | hub |
| **pickup** · Pick back up | shows last watched 3 weeks to a year ago with an episode left − watched again since | 1 | hub |
| **because** · Because you watched | TMDB recommendations of 4 newest seeds and 2 older ones − seen; and one more from the newest title on their watchlist they have not seen (of the first 2 with enough), "Because X is on your watchlist", after every other of the kind | 4 left | hub |
| **crew** · More from a director | films the directors of their 2 newest films directed, by popularity − seen | 4 left | hub, or * |
| **genres** · Your genres | the genre most of their 4 newest films share, best rated − seen | 4 left | hub, or * |
| **different** | a genre they haven't been watching, a different one each day, best rated − seen | 4 left | hub, or * |
| *Right now's:* | | | |
| **ahead**, **remember**, **talked** | what is going on: below | 1 left (ahead), 4 | hub |
| **new** · New to stream | out to stream or buy in the last month, in their country, by popularity − seen | 4 left | hub, or * |
| **seasonal** | TMDB's Christmas (15 Nov to 31 Dec) or Halloween (1 Oct to 1 Nov) keyword, by popularity | 4 | AIOMetadata |
| **top10** | FlixPatrol's Top 10 for a service, in the country they last played from, else the world | 4 | AIOMetadata; limit: hub |

```
hub   TMDB's search, two pages, the first 40 left (crew: TMDB's credits, job Director), kept per hub: good 20 h (credits 3 days)
*     under a limit, a search AIOMetadata runs: TMDB is asked for rated films; not − seen, and crew is any job
      (the hub's own ratings are looked up a few at a time, so its rows would start out short)
a show's genre counts as a film's: Action & Adventure as Action, Sci-Fi & Fantasy as Sci-fi, War & Politics as War, Kids as Family
```

## 6. Right now: from what's going on

```
  before X   := the earlier films of a series whose new film is out in the next 14 days or the last 21
                the new film is one of the 12 most popular; two earlier films with 2,000 votes or more on TMDB
  remember X := an actor among TMDB's most popular, up 1.8 times or new there; died within 7 days by TMDB and Wikidata;
                Wikipedia readers 8 times usual and 500,000 in a day; 6 films or more
                someone in the news who dies: at once, by TMDB and Wikidata alone, and in the news no more
  news X     := the same, 50,000 readers, and a film within 120 days
  seasonal, new, top10 := as in the table above
  a hub's or a group's Home on the site shows its Right now rows as most people will see them: the same rule with nobody's watching
                in it, under that level's limit, kinds and order, from what is kept (no call); New to stream and Top 10 said as
                kinds, as they go by where each person watches; or that nothing is on, or that nothing on fits
  watched titles stay in an event's row and the season's and a Top 10's: they are occasions. New to stream suggests, so − seen
                (Shown everywhere: after the rest).
  A new film a Before row comes from is not in it.
```

## 7. What is hand-kept

| What | How much | Where |
|---|---|---|
| **Particular titles** | **none** | |
| Film series, by TMDB id | 5: Harry Potter, Fantastic Beasts, The Lord of the Rings, The Hobbit, James Bond | `src/data.ts` |
| Lists made by other people | 14 ready-made MDBList lists; 83 MDBList or Letterboxd lists behind the service and genre folders; the MDBList ones checked weekly (`worker/listcheck.ts`) | `src/data.ts`, `worker/collections.json` |
| Studios, networks, streaming services, genres, keywords | TMDB ids | `src/data.ts`, `worker/foryou.ts`, `worker/services.ts` |
| Season dates | Christmas and Halloween | `src/data.ts`, `worker/foryou.ts` |
| Folder pictures | files in two public art collections | `worker/collections.json`, `src/data.ts` |
| Numbers (how many, how long) | every one above | beside the code that uses it |
