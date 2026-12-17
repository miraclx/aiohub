# How daily rows are picked

A daily row is picked for one person each day, from what they watch and what’s going on in film, and it says why it’s there. A
new Home has five daily rows. Nobody hand-picks titles for them, and a row with nothing good enough that day isn’t shown.

<img src="images/daily-row.png" width="320" align="right" alt="A daily row’s sheet on a phone: why it was picked, Keep, and the day’s other options">

## The kinds

Each kind of daily row offers its best candidates, and the best of all of them goes highest. The kinds are:

- **More from a movie series** they’ve started.
- **Before a big release:** the earlier films of a series with a new one out in the next two weeks or the last three.
- **Because you watched** a title, or because one is on their watchlist.
- **Pick back up:** a show they left partway, three weeks to a year ago.
- **Remembering someone:** an actor who died in the last week.
- **More with an actor** in two or more of their latest films and shows.
- **More from a director** of one of their two latest films.
- **Seasonal:** Christmas and Halloween films, only in season.
- **Best of the year:** from 15 December to the 31st, the year’s best-reviewed films and shows they haven’t seen, out to watch now.
  The rest of the year it waits (“Back from 15 December”).
- **New to stream** where they watch, and the **Top 10** on a streaming service there.
- **Your genres**, and **Something different:** a genre they haven’t been watching, a new one each day.
- **Someone in the news**, off until whoever runs the hub turns it on.

<br clear="right">

## The score

Each candidate gets a score out of 100, from four parts:

- **About them.** How much it comes from their own watching, and how lately: a film they finished last week counts more than one
  from last spring. A title they stopped a quarter of the way in counts for less. Under a quarter, it was a peek and counts for
  nothing.
- **Timely.** Whether now is its moment: a release days away, a film they finished an hour ago, the week of Christmas, the last
  days of the year. It fades within a day for a finished film, and day by day for a release.
- **Its kind’s place.** Kinds ranked higher in Kinds of pick start with more points.
- **Already seen.** A row that was on Home on each of the last three days scores lower each time. This only moves it down, and
  never takes it off Home.

**The bar:** a candidate needs 40 or more, with at least 15 of those points from being about them or being timely. So no row gets
onto Home on its kind’s place alone. Then each daily row on Home, in order, takes the best candidate left. No more than three can be
of one kind, and no more than two can come from one title they watched.

On a quiet day with nothing over the bar, the best Top 10 or New to stream takes the first place, so there is always at least one
daily row.

## Theirs to change

On the **Home** tab of their page, a person can tap a daily row to open its sheet. The sheet says what the row holds today and
why, such as “Because you watched Percy Jackson and the Olympians: you watched part of it today”. It offers:

- **Keep “Because you watched Percy Jackson and the Olympians”:** it stays until they let it change.
- **Today’s other options,** best first. Any one of them goes in at once, even one that wouldn’t clear the bar by itself.
- **Not from … again:** nothing more is picked from the title or person the row came from.
- **Less**, which moves that kind one step down the order, or **Don’t pick**, which stops that kind for them altogether.

Under the rows, **Today** lists everything the day had to choose from. Their daily rows come first, in their order on Home, then a
line, “Your daily rows end here”, then everything else, best first. Each line says where it landed (“Row 2”, “6th”), what it is
(“Before Dune: Part Three”) and why, in a few words. A daily row’s line opens that row’s sheet. At first it shows the rows and three
more; **Show more** has the rest. A line below the rows says why it didn’t get one:

- **Kept:** they chose to keep it, so it stays at its place on Home.
- **Your year in review: here until 10 January:** from 26 December their year holds the first daily row, so the day’s picks fill
  the rows after it.
- **Already three of this kind:** three rows of that kind are on Home already.
- **Same title as Row 2:** two rows already come from the title it came from.
- **Same series as Row 1:** another row is from the same movie series.
- **Not strong enough today:** it isn’t enough about them, or timely enough, to get a row by itself. Sometimes it says more, such as
  “little to go on yet” or “timely, but not about you”.
- **A quiet day:** nothing was strong enough, so the best Top 10 or New to stream got the first row anyway.
- A line with its usual reason was good enough, but every daily row was taken.

Under Today, **Kinds of pick** says where each kind’s best landed today (“Row 2”, “6th”), or why it has nothing. Drag a kind and
Today is laid out again at once, so they can see where it would land. Below it, **Left out of your daily rows** lists every title or
person they said no to, each with **Allow again**.

Who may change their own Home is up to whoever runs the hub. Kinds of pick, Less and Don’t pick are part of their Home, so they go
with Arrange their Home, not with Change playback. Without it, Kinds of pick shows the order and which kinds are on, but can’t be
changed. Today shows either way.

## Fresh after a finish

When someone finishes a film or an episode, their daily rows are picked again at once from the day’s options and what they just
finished, and their apps get the new rows within seconds. A row from what they just finished can lead, and moves down as the day
goes on. This happens up to three times a day. Rows they chose to keep stay put.

Each day’s rows are picked in the morning, from 05:00 UTC, a person at a time. They stay in the right order all day: as a release
comes nearer or a fresh watch fades, Home is laid out again from the day’s rows, at most once an hour.

## For whoever runs the hub

**Kinds of pick**, under the rows of a Home, ranks the kinds for the hub, a group or a person. A kind higher up wins more often,
and any kind can be switched off. Someone in the news starts switched off. After a change here, or a new daily row added from
**Add row**, the row is picked within minutes, and says when it will be ready (“Being picked, ready by 9:45 PM”).

On the site, the daily rows on the hub’s Home and on each group’s Home show what is going on in film that clears the bar for
anyone. A person’s Home shows that person’s own daily rows.

Picking reads each person’s watchlist, what they watched (here, on Trakt and on MDBList) and their downloads. What is going on in
film comes from public data alone: TMDB, FlixPatrol’s Top 10 and Wikipedia’s readers. [Privacy](../PRIVACY.md#what-a-hub-keeps) says what is
kept of each day’s rows, and for how long.

---

**The exact rules:** [Daily rows, as formulas](dev/rows.md#5-daily-rows-one-pool-for-each-person-each-day) (every number of the
score) and [A pick, step by step](dev/flows.md#9-a-pick).

Next: [Watching](watching.md).
