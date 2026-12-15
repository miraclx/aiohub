# How Home is made

Home opens at once and stays up while a server is down. This is how, and what is still to come.

## Where the titles come from

| Rows | Made by | From |
| --- | --- | --- |
| Continue Watching, Next Up, Upcoming | the person’s own AIOMetadata setup | what they watched, here and on Trakt or MDBList |
| Watchlist, Recently Watched, Up Next, New for you, their lists | the hub | their Trakt and MDBList, and what they watch here |
| Recommended, the daily rows | picked by the hub | what they watch, TMDB, FlixPatrol’s Top 10, Wikipedia’s readers |
| Trending, Top Rated, Popular | the hub, once for everyone with the same content limit | TMDB and Trakt’s charts |
| Services and Genres folders | the hub, refreshed daily | TMDB, MDBList and Letterboxd lists |

AIOMetadata still gives every row its posters, title pages and search. The hub decides what goes in a row, AIOMetadata how it looks.

## Kept copies: instant, and up while a server is down

The hub keeps the last answer each person’s apps got for each part of their Home. When an app opens, that copy answers at once and a
fresh one is fetched behind it, so nobody waits. After someone watches, ticks or saves something, or changes a setting, their app
waits for the fresh answer instead, so nothing they just did looks undone.

The same copies stand in while AIOMetadata is down: each Home up to three days old, and Continue Watching, Next Up and every title
opened in the last three days. Nothing new plays until a server answers, which is what [the backup](servers.md) is for.

Copies take up to 8 MB a person and 300 MB for the whole site; the ones used longest ago go first. Only that person’s apps are
ever answered from them.

## Stand-ins

A row the hub makes has a second way to be made:

- **Trending** comes from Trakt’s chart and TMDB’s trending, each standing in for the other.
- **Top Rated** and **Popular** come from TMDB, with Trakt’s charts standing in.
- **Services and Genres** folders blend several lists and TMDB, each with a stand-in.
- **Any TMDB answer** the hub keeps stands in for 30 days while TMDB is down.
- **Their own rows** answer from what the hub last read of Trakt and MDBList, however slow Trakt is, and read again behind.

The rest still rest on one list: the ready-made rows, a Genres folder with no TMDB theme, and the Mixed Genre folders on Letterboxd
lists. Those lists are checked weekly, and Background work names one gone or nearly empty.

## The source graph

The design underneath, in plain words. Every row is made from **sources**. A source knows what it needs, how to make it, when it is
out of date, and keeps its last good copy. A row blends its sources, leaves out what shouldn’t be there (watched titles, a content
limit), and puts the rest in order. When something changes, only what depends on it is made again.

| Step | What it gives | |
| --- | --- | --- |
| 1. Each kept copy knows what it depends on | After a watch, only the rows that read it wait; the rest open at once | Built |
| 2. Their own rows become sources | Opening the Watchlist or Up Next never waits on Trakt or MDBList | Built |
| 3. Everybody’s rows move under the hub | Trending, Top Rated and Popular made once, shared, each with a stand-in | Built |
| 4. A change spreads along declared inputs | One rule instead of many; Background work says what each waits on | Built |
| A stand-in for every list | No row with only one way to exist | Not yet |
| Moving a person, or a live hub, to another hub | People and whole hubs can move | Not yet |

[What AIOHub is for](vision.md) is why it is built this way.

---

**The exact rules:** [The source graph](dev/graph.md) (each step, what it cost, what is left) and
[What every row is made of](dev/rows.md) (each row as a formula).

Next: [How daily rows are picked](daily-rows.md).
