# How daily rows are picked

A daily row is picked for one person each day, from what they watch and what’s going on in film, and it says why it’s there. A
new Home has five daily rows. Nobody hand-picks titles for them, and a row with nothing to offer that day isn’t shown.

Two questions decide them, and each has one answer:

- **Is it worth a row today?** The hub decides, by the same rule for every kind: it must be about them or timely.
- **Which comes first?** They decide, with the order of **Kinds of pick**. The daily rows go down that list.

<img src="images/daily-row.png" width="320" align="right" alt="A daily row’s sheet on a phone: why it was picked, Keep, and the day’s other options">

## The kinds

Each kind of daily row offers its ideas for the day. In the order a hub starts with, what has its moment comes first, so it is there
while it lasts:

- **Before a big release:** the earlier films of a series with a new one out in the next two weeks or the last three. A release
  that’s on their watchlist, or from a series they watch, is theirs; one that isn’t gets a row only as the one big release of the
  moment, so it never crowds out rows of their own. Nor does it take their first daily row: while they have a row of their
  own, it comes just after the first one.
- **Remembering someone:** an actor who died in the last week.
- **Because you watched** a title, or because one is on their watchlist.
- **More from a movie series** they’ve started.
- **Pick back up:** a show they left partway, three weeks to a year ago.
- **Seasonal:** Christmas and Halloween films, only in season.
- **Best of the year:** from 15 December to the 31st, the year’s best-reviewed films and shows they haven’t seen, out to watch now.
  The rest of the year it waits (“Back from 15 December”).
- **More with an actor** in two or more of their latest films and shows.
- **More from a director** of one of their two latest films.
- **New to stream:** films out to watch at home in the last month where they watch, streaming or on disc, and the **Top 10** on a streaming service there.
- **Your genres:** top-rated films in the genre they watch most lately. **Something different:** a genre they haven’t been
  watching, a new one each day.
- **Someone in the news**, off until whoever runs the hub turns it on.

<br clear="right">

## Worth a row

An idea is worth a row when it has a reason of its own: it comes from their own watching (a film they finished lately, a series
they started, their watchlist, their genres), or now is its moment (a release days away, the week of Christmas, the last days of
the year, this week’s charts). A film they finished last spring, or a remembrance a week on, has none. Where its kind sits in the
order never makes an idea worth a row, or not.

Each kind makes sure its row is worth watching before it offers it: enough titles, rated well enough, less what they’ve seen.

A show they drop on Trakt stops giving rows as soon as the hub hears of it, and their Home is laid out again. One they drop within
a day of finishing its last episode is a show they finished, so it keeps giving rows.

## The order

The daily rows go down Kinds of pick: the first kind with an idea worth a row takes Row 1, then its next idea if it has another, and
so on down the list. A kind can take three rows at most, and no more than two rows come from one title they watched.

Within a kind, its best idea comes first: the one most about them and most timely.

One thing goes ahead of the order. Right after they finish something they are back on Home deciding what next, so the rows from it
(“Because you watched” the film they just finished, “More from” its series) come first for about half a day, then take their kinds’
places again.

Something on Home on each of the last three days steps aside for a day: it goes after everything else, so no row holds its place
for weeks. It is never taken off Home for it.

## Theirs to change

On the **Home** tab of their page, a person can tap a daily row to open its sheet. The sheet says what the row holds today and
why, such as “Because you watched Percy Jackson and the Olympians: you watched part of it today”. It offers:

- **Keep “Because you watched Percy Jackson and the Olympians”:** it stays until they let it change.
- **Today’s other options,** best first. Any one of them goes in at once.
- **Not from … again:** nothing more is picked from the title or person the row came from.
- **Less**, which moves that kind one step down the order, or **Don’t pick**, which stops that kind for them altogether.

Under the rows, **Kinds of pick** is the day itself, kind by kind, in their order. Each line says what the kind found today
(“Before a big release · Dune: Part Three”, “Your genres · Drama”) and the rows it holds, or why it has none:

- **No row left today:** it had something worth a row, but every row went to kinds above it. Drag it higher to give it one.
- **Like a row above:** what it had is the same series, or the same title they watched, as a row above.
- **Not strong enough today:** what it had isn’t about them, or timely, enough.
- **One at a time when none is about them:** a big release that isn’t theirs already has a row, and the others wait their turn.
- A line of its own when it has nothing at all, such as “No big release this week” or “Not enough watched or downloaded yet”.

Drag a kind and the rows are laid out again at once: it takes the row its place gives it, and the kinds after it move down. When
their year in review holds the first daily row (26 December to 10 January), a line above the list says so, and the kinds fill the
rows after it. Below the list, **Left out of your daily rows** lists every title or person they said no to, each with **Allow
again**.

Who may change their own Home is up to whoever runs the hub. Kinds of pick, Less and Don’t pick are part of their Home, so they go
with Arrange their Home, not with Change playback. Without it, Kinds of pick still says their day, but can’t be changed.

## Fresh after a finish

When someone finishes a film or an episode, their daily rows are picked again at once from the day’s options and what they just
finished, and their apps get the new rows within seconds, the rows from what they just finished first. This happens up to three
times a day. Rows they chose to keep stay put.

Each day’s rows are picked in the morning, from 05:00 UTC, a person at a time. They stay right all day: as a release comes nearer or
a fresh watch fades, Home is laid out again from the day’s rows, at most once an hour.

## For whoever runs the hub

**Kinds of pick**, under the rows of a Home, orders the kinds for the hub, a group or a person: the daily rows go down it. Any kind
can be switched off. Someone in the news starts switched off. After a change here, or a new daily row added from
**Add row**, the row is picked within minutes, and says when it will be ready (“Being picked, ready by 9:45 PM”).

On the site, the daily rows on the hub’s Home and on each group’s Home show what is going on in film that is worth a row for
anyone, by the same order. A person’s Home shows that person’s own daily rows.

Picking reads each person’s watchlist, what they watched (here, on Trakt and on MDBList) and their downloads. What is going on in
film comes from public data alone: TMDB, FlixPatrol’s Top 10 and Wikipedia’s readers. [Privacy](../PRIVACY.md#what-a-hub-keeps) says what is
kept of each day’s rows, and for how long.

---

**The exact rules:** [Daily rows, as formulas](dev/rows.md#5-daily-rows-one-pool-for-each-person-each-day) (every number) and [A pick, step by step](dev/flows.md#9-a-pick).

Next: [Watching](watching.md).
