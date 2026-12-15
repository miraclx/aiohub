# What AIOHub is for

Everything here is checked against this page. A change that doesn't serve it, or works against it, isn't made.

**AIOHub is the mind above your servers.** AIOStreams finds what plays. AIOMetadata speaks to the apps. Trakt and MDBList remember.
The hub knows everyone it looks after and what's worth watching, and keeps it all working together, whatever is down.

## Where it stands (December 2026)

This page says where AIOHub is going; not all of it is built.

- **Built:** a Home is there when the app opens (kept copies, which also stand in while AIOMetadata is down); one set of what
  each person has seen, and one choice, Watched titles, for what is done with it everywhere; daily rows, one pool of everything
  that could be shown, scored and placed by one rule, each saying why; Services, and the Genres folders with a TMDB theme, made from several sources, each with a stand-in; Trending, Top Rated,
  Popular and Learning Corner made once for the hub and limit, each with a stand-in;
  a hub can move to another AIOMetadata or AIOStreams server, even one that is down, taking each person's history along (from a
  copy the hub keeps of everyone's, when the old server is down), and a backup of it can start a new copy; streams through the hub,
  with the hub's AIOStreams setup kept ready on the next Streams server in line and the next asked when one fails a lookup
  ([failover](dev/failover.md), step 2); everyone's Home setup kept ready on the next Home server in line, Use this one now
  switching everyone there at once with their history following (step 3); only the next in line kept ready, failing servers sinking
  below the first that passes, each listed server checked hourly once for the whole site (tiered readiness, step 6);
  the hub moving everyone to the next listed Home server by itself when the one in use fails (the apps failing, its own check failing
  twice, the next passing), saying when streams come from another server, and telling the manager in one line on their own devices
  (step 4); and until it moves, every read the Home server in use fails answered from the person's setup kept ready on the next listed
  one, as streams are (step 5);
  Background work says how far each job is, and names a ready-made list gone or nearly empty;
  notifications on each person's own devices, nothing to install: the manager's when the hub acted or needs them, with an address of
  theirs (ntfy and the like) as an extra place they go, and a member's about their own daily limit, Trakt and apps.
- **Not built yet:** the source graph under "How it works inside" (rows are still made the way each was first written; the steps
  there: [the source graph](dev/graph.md), of which the first four are built: kept copies that say whether they follow what someone does,
  the hub's own rows answered from what is kept of Trakt and MDBList, read again behind, everybody's rows made by the hub, and each
  node's inputs, edges and clock declared once, with a change named once and one list for the background work); moving
  a person, or a live hub, to another hub; a stand-in for every
  list (the ready-made rows, the Genres folders with no TMDB theme or a list the hub can't read, and the Mixed Genre folders on
  Letterboxd lists, still rest on one list each, now checked weekly).

## What we hold to

1. **Instant.** Home is there when the app opens. Nobody waits for a refresh; it happens behind.
2. **Nothing has only one way to exist.** Anything worth showing has a kept copy, and a second way to make it where there is one.
   Servers can be changed. People and whole hubs can move.
3. **No useless calls.** Something is read once, when it changed, for everything that needs it. What nothing uses isn't made.
4. **Remarkable picks.** Personal, timely, and able to say why they are there. Never a particular title written in by hand.
5. **One meaning per word.** "Watched", "new" and "popular" mean the same thing on every row and every page, whatever is behind them.
6. **No corners.** A new source, service, server or kind of row goes in beside what is there, without changing it.
7. **Each person's is theirs.** What someone watches, and their sign-ins, never reach anyone else: their manager learns only on how many
   devices their notifications are on. Sharing is choosing to publish a list.
8. **Say what is happening.** Work in the background says how far it is ("4 of 11 Homes"), how old a thing is, and what stood in.
9. **Simple to look at.** All of the above is inside. On the outside there are rows, people and a few plain choices.

## How it works inside

```
source := what it needs + how to make it + when it is stale + the last good copy
row    := sources → blend → leave out → order
```

- **Made once, at the widest scope that is safe:** this copy of the hub, one hub, or one person. Nothing personal widens its scope.
- **Made only if something uses it,** and what it needs likewise.
- **Made again only when something changed,** where the service can say so; by age where it can't.
- **The last good copy answers at once.** One mechanism makes it fast and keeps it up.
- **A source may have several ways to be made,** tried in order. What uses it never knows which one answered; the site does.
- **A row makes no calls.** It is a function of its sources.

## What people see

- **Their own rows:** what they saved, what's next, what's new in what they follow, what they watched, their lists.
- **Picks:** from what they watch and from the world (what's coming out, the season, who we're remembering, what's new and what's on
  top), in one pool: the best goes highest, each says why, and a row with nothing good enough that day is not shown.
- **Discovery:** services and genres, movies and shows together.
- **What they've watched** is one choice: left out of suggestions, left out everywhere, or shown everywhere.

## How a decision is made

Is it defensible: what evidence, on real titles, real apps, real numbers? Does it hold with no Trakt, no MDBList, a content limit, a
hundred people? What happens when each thing it uses is down? Does it say the same as the rest? Is there a simpler way?

[What every row is made of](dev/rows.md) · [What happens, step by step](dev/flows.md) · [Limits](dev/limits.md)
