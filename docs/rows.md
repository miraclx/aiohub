# What every row is made of

How each Home row gets its titles, as short formulas. Read the first two parts once; after that each row is one line.

```
:=   is made of              ∪   put together, each title once
−    leave out               |   only where
⟶    read by (whose server asks, with whose key)
```

## 1. Where titles come from

| Source | What it knows | Who asks it |
|---|---|---|
| **Here** | what was played or downloaded in the apps | the hub, from its own database |
| **Trakt** | history, watchlist, lists, up next, recommendations, calendars | the hub, with the person's Trakt sign-in |
| **MDBList** | history, watchlist, lists (own, liked, and ready-made ones) | the hub with the person's key; AIOMetadata with theirs, else the hub's |
| **TMDB** | recommendations, film series, searches, ratings, popularity | the hub and AIOMetadata, with the hub's key |
| **FlixPatrol** | Top 10 by service and country, through a public copy on GitHub | the hub and AIOMetadata, no key |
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
downloads  := files fetched here and not played, last 180 days, newest 200
interest   := watched ∪ downloads, newest first
seen       := every film and show Trakt has as watched (read once a day) ∪ watched ∪ everything ever finished here ∪ downloads
              one set a person: whatever suggests something new leaves it out, when it is picked and when it is served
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
                       none?   shows whose newest episode is after the last one they finished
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

None of these leaves out what someone watched, unless AIOMetadata's own "Hide what's been watched" is on.

```
Trending            := no limit:  Trakt's trending list
                       limit:     TMDB, by popularity, rated for it          ⟶ AIOMetadata
Top Rated           := TMDB's top rated                                      ⟶ AIOMetadata
Popular (off)       := TMDB by popularity; films of the last 180 days, shows aired in the last month
                                                                             ⟶ AIOMetadata
By Service          := one list per service (MDBList), in the list's own order
By Genre, Mixed     := one list per genre or theme (MDBList or Letterboxd), in the list's own order
                       limit: a few services become TMDB searches; the rest only where made for it
                                                                             ⟶ AIOMetadata
Add row's ready-made rows := an MDBList list (its order) or a TMDB series (release order) or a TMDB search
                                                                             ⟶ AIOMetadata
  "Because you watched" in Add row := ready-made world and studio rows | they watched or saved something in it
                                      (which titles each holds is learnt from the row itself, once a week)
```

## 5. For you: three rows, picked each day for each person

```
For you := for each place in turn: the best pick of the next KIND, in this order, then round again
           1 series   2 pickup   3 because   4 crew   5 genres   6 seasonal   7 top10   8 new   9 different
           (a kind with nothing is skipped; the order and each kind can be changed)

  within a kind, the best :=  not shown in the last 12 picks first
                              then score = how lately it was watched + how much is in it + how well rated
  still nothing             := a popular-films, popular-shows or well-liked stand-in (the first three places)
```

| Kind | What it is | Needs |
|---|---|---|
| **series** · More from X | the film series of their 4 newest films − seen | 1 left, and 1 seen |
| **pickup** · Pick back up | shows last watched 3 weeks to a year ago with an episode left | 1 |
| **because** · Because you watched | TMDB recommendations of 4 newest seeds and 2 older ones − seen | 4 |
| **crew** · More from a director | films the directors of their 2 newest films worked on (any job), by popularity | 4 unseen |
| **genres** · Your genres | the genre most of their 4 newest films share, best rated | 4 unseen |
| **seasonal** | TMDB's Christmas (15 Nov to 31 Dec) or Halloween (1 Oct to 1 Nov) keyword, by popularity | 4 unseen |
| **top10** | FlixPatrol's Top 10 for a service, in the country they last played from, else the world | 4 unseen |
| **new** · New to stream | out to stream or buy in the last month, in their country, by popularity | 4 unseen |
| **different** | a genre they haven't been watching, a different one each day, best rated | 4 unseen |

*− seen* means watched titles are taken out of the row. *unseen* means a pick must have that many unwatched titles to be chosen,
but the row itself can still list watched ones.

## 6. Right now: one row, there only while something is on

```
Right now := first of   2  someone who died this week          (off until a manager turns it on)
                        1  a series this person has seen some of, with a new film out
                        0  any other such series, or someone in the news    (the news: off)
             several in the first lot: a different one each week
             nothing on: no row

  before X   := the earlier films of a series whose new film is out in the next 14 days or the last 21
                the new film is one of the 12 most popular; two earlier films with 2,000 votes or more on TMDB
  remember X := an actor among TMDB's most popular, up 1.8 times or new there; died within 7 days by TMDB and Wikidata;
                Wikipedia readers 8 times usual and 500,000 in a day; 6 films or more
  news X     := the same, 50,000 readers, and a film within 120 days
  watched titles stay in the row, unlike For you. A new film it comes from is not in it.
```

## 7. What is hand-kept

| What | How much | Where |
|---|---|---|
| **Particular titles** | **none** | |
| Film series, by TMDB id | 5: Harry Potter, Fantastic Beasts, The Lord of the Rings, The Hobbit, James Bond | `src/data.ts` |
| Lists made by other people | 14 ready-made MDBList lists; 88 MDBList or Letterboxd lists behind the service and genre folders | `src/data.ts`, `worker/collections.json` |
| Studios, networks, streaming services, genres, keywords | TMDB ids | `src/data.ts`, `worker/foryou.ts` |
| Season dates | Christmas and Halloween | `src/data.ts`, `worker/foryou.ts` |
| Folder pictures | files in two public art collections | `worker/collections.json`, `src/data.ts` |
| Numbers (how many, how long) | every one above | beside the code that uses it |
