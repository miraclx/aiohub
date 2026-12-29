# How Home is made

Home opens at once, and stays up while a server is down. This page says how, and what is still to come.

## Where the titles come from

| Rows | Made by | From |
| --- | --- | --- |
| Continue Watching, Next Up, Upcoming | the person’s own AIOMetadata setup | what they watched, here and on Trakt or MDBList |
| Watchlist, Recently Watched, Up Next, New for you, their lists | the hub | their Trakt and MDBList, and what they watch here |
| Recommended, the daily rows | picked by the hub | what they watch, TMDB, FlixPatrol’s Top 10, Wikipedia’s readers |
| Trending, Top Rated, Popular | the hub, once for everyone with the same content limit | TMDB and Trakt’s charts |
| Services and Genres folders | the hub, refreshed daily | TMDB, MDBList and Letterboxd lists |

AIOMetadata still gives every row its posters, title pages and search. The hub decides what goes in a row, and AIOMetadata decides
how it looks.

## Saved copies: instant, and up while a server is down

For each part of a person’s Home, the hub saves the last answer their apps got. When an app opens, that saved copy answers at once,
and the hub fetches a fresh one in the background, so nobody waits. After someone watches, ticks or saves something, or changes a setting,
their app waits for the fresh answer instead, so nothing they just did looks undone.

The same saved copies stand in while AIOMetadata is down. A Home up to three days old can still be shown, and so can Continue
Watching, Next Up and every title opened in the last three days. Nothing new plays until a server answers, which is what [the backup](../keep-it-running.md#servers-and-the-backup)
is for.

Saved copies take up to 8 MB a person, and 300 MB for the whole site. When space runs out, the ones used longest ago go first. A
person’s saved copies only ever answer that person’s own apps.

## Stand-ins

Most rows the hub makes have a second way to be made, called a stand-in, for when the usual source fails:

- **Trending** comes from the streaming Top 10s where each person watches (learned:D-RC-2), with the world’s Top 10s, Trakt’s chart
  and TMDB’s trending standing in, in that order. Under a content limit it comes from TMDB, with Trakt’s chart standing in.
- **Top Rated** and **Popular** come from TMDB, with Trakt’s charts standing in.
- **Services and Genres** folders blend several lists and TMDB, and each has a stand-in.
- **Any TMDB answer** the hub has saved stands in for up to 30 days while TMDB is down.
- **Each person’s own rows** answer from what the hub last read of their Trakt and MDBList, however slow Trakt is, while the hub
  reads them again in the background.

A few rows still depend on a single list: the ready-made rows, a Genres folder with no TMDB theme, and the Mixed Genre folders made
from Letterboxd lists. Those lists are checked weekly, and Background work names any that has gone or is nearly empty.

## The source graph

This is the design underneath, in plain words. Every row is made from **sources**. A source knows what it needs, how to make it, and
when it is out of date, and it keeps its last good copy. A row blends its sources, leaves out what shouldn’t be there (watched
titles, or titles over a content limit), and puts the rest in order. When something changes, only what depends on it is made again.

| Step | What it gives | |
| --- | --- | --- |
| 1. Each saved copy knows what it depends on | After a watch, only the rows that depend on it wait for a fresh answer, and the rest open at once | Built |
| 2. Each person’s own rows become sources | Opening the Watchlist or Up Next never waits on Trakt or MDBList | Built |
| 3. The rows everyone shares move under the hub | Trending, Top Rated and Popular are made once and shared, each with a stand-in | Built |
| 4. A change spreads only to what declares it as an input | One rule instead of many, and Background work says what each job waits on | Built |
| A stand-in for every list | No row with only one way to be made | Not yet |
| Moving a person, or a live hub, to another hub | People and whole hubs can move | Not yet |

[What AIOHub is for](../vision.md) explains why it is built this way.

---

**The exact rules:** [The source graph](graph.md) (each step, what it cost, what is left) and
[What every row is made of](rows.md) (each row as a formula).

For people working on AIOHub. Each person’s side of it: [Your Home](../your-home.md).
