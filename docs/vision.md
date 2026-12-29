# What AIOHub is for

Everything here is checked against this page. A change that doesn’t serve it, or works against it, isn’t made.

**AIOHub sits above your servers and makes them one streaming service.** AIOStreams finds what plays. AIOMetadata speaks to the
apps. Trakt and MDBList remember what was watched. The hub knows everyone it looks after and what’s worth watching, and keeps all of
it working together, whatever is down.

## Where it stands (December 2026)

This page says where AIOHub is going, and not all of it is built yet.

- **Built:** Home opens at once from saved copies, which also stand in while AIOMetadata is down.
- **Built:** one meaning of watched, and daily rows from one pool, scored by one rule, each saying why.
- **Built:** streams switch server per request, and Home moves everyone to the next server by itself, history included.
- **Built:** the source graph’s four steps so far, with Trending, Top Rated, Popular and Learning Corner made by the hub, each with a stand-in.
- **Not yet:** a stand-in for every list, and moving a person, or a live hub, to another hub.

The detail, step by step: [The source graph, What there is today](dev/graph.md#what-there-is-today).

## What we hold to

1. **One person, anywhere.** Each person has one of everything: their Home, their rows, their posters, what they’ve watched, their
   settings. They take it into any app, on any device, beside anyone, and they’re the same person on every screen. The hub keeps
   them whole above every server, so changing a server never changes anyone.
2. **It sees everything, and makes the most of it.** The hub stands between every server, service and app, so it knows what each
   one is doing for each person. It doesn’t redo their work. It checks it, keeps the last good answer, and fills any gap, so people
   get the best there is in every situation, and nobody has to notice that something went wrong.
3. **Instant.** Home is there when the app opens. Nobody waits for a refresh, because it happens behind the scenes.
4. **Nothing has only one way to exist.** Anything worth showing has a saved copy, and a second way to make it where there is one.
   Servers can be changed. People and whole hubs can move.
5. **No useless calls.** Something is read once, when it changed, for everything that needs it. What nothing uses isn’t made.
6. **Remarkable recommendations.** Personal, timely, and able to say why they are there. Never a particular title written in by hand.
7. **One meaning per word.** “Watched”, “new” and “popular” mean the same thing on every row and every page, whatever is behind them.
8. **No corners.** A new source, service, server or kind of row goes in beside what is there, without changing it.
9. **Each person’s is theirs.** What someone watches never reaches the others in their hub unless they choose to share it, by
   watching together or by publishing a list. Their sign-ins reach nobody: their manager learns only on how many devices their
   notifications are on.
10. **Say what is happening.** Work in the background says how far it is (“4 of 11 Homes”), how old a thing is, and what stood in.
11. **Simple to look at.** All of the above is inside. On the outside there are rows, people and a few plain choices.
12. **Every choice can be defended.** Nothing here is a guess. Each idea is researched, including what Netflix, YouTube, Plex
    and others learned before us, measured on real titles, real apps and the hub’s own numbers, and written down with its evidence
    and the decision behind it ([what we learned](dev/learned.md)). Every failure someone sees is counted, because each one shows
    what to make better.

## How it works inside

```
source := what it needs + how to make it + when it is stale + the last good copy
row    := sources → blend → leave out → order
```

- **Made once, at the widest scope that is safe:** this site, one hub, or one person. Nothing personal widens its scope.
- **Made only if something uses it,** and what it needs likewise.
- **Made again only when something changed,** where the service can say so, and by age where it can’t.
- **The last good copy answers at once.** One mechanism makes it fast and keeps it up.
- **A source may have several ways to be made,** tried in order. What uses it never knows which one answered, but the site shows
  it.
- **A row makes no calls.** It is a function of its sources.

## What people see

- **Their own rows:** what they saved, what’s next, what’s new in what they follow, what they watched, their lists.
- **Recommendations:** from what they watch and from the world (what’s coming out, the season, who we’re remembering, what’s new and what’s on
  top). They all compete in one pool. What each person is likeliest to watch goes highest, each says why it’s there, and a row
  with nothing good enough that day is not shown.
- **Discovery:** services and genres, movies and shows together.
- **What they’ve watched** is one choice: left out of suggestions, left out everywhere, or shown everywhere.

## How a decision is made

Is it defensible: what evidence, on real titles, real apps, real numbers, and what did others learn before us? Does it hold with no Trakt, no MDBList, a content limit, a
hundred people? What happens when each thing it uses is down? Does it say the same as the rest? Is there a simpler way?

[What every row is made of](dev/rows.md) · [What happens, step by step](dev/flows.md) · [Cost and capacity](dev/limits.md)

Next: [The source graph](dev/graph.md).
