# How daily rows are picked

A daily row is picked for one person each day, from what they watch and what’s going on in film, and says why it’s there. A new
Home has five. Nobody hand-picks a title for them, and a row with nothing good enough that day isn’t shown.

<img src="images/daily-row.png" width="320" align="right" alt="A daily row’s sheet on a phone: why it was picked, Keep, and the day’s other options">

## The kinds

Every kind offers what it has, and the best of all goes highest:

- **More from a movie series** they’ve started.
- **Before a big release:** the earlier films of a series with a new one out in the next two weeks or the last three.
- **Because you watched** a title, or because one is on their watchlist.
- **Pick back up:** a show they left partway, three weeks to a year ago.
- **Remembering someone:** an actor who died in the last week.
- **More with an actor** in two or more of their latest films and shows.
- **More from a director** of one of their two latest films.
- **Seasonal:** Christmas and Halloween films, only in season.
- **New to stream** where they watch, and the **Top 10** on a streaming service there.
- **Your genres**, and **Something different:** a genre they haven’t been watching, a new one each day.
- **Someone in the news**, off until whoever runs the hub turns it on.

<br clear="right">

## The score

Each candidate gets a score out of 100, from four parts:

- **About them.** How much it comes from their own watching, and how lately: a film they finished last week counts more than one
  from last spring. A title they stopped a quarter of the way in counts for less. Under a quarter, it was a peek and counts for
  nothing.
- **Timely.** Whether now is its moment: a release days away, a film they finished an hour ago, the week of Christmas. It fades
  within a day for a finished film, and day by day for a release.
- **Its kind’s place.** Kinds higher in Kinds of pick start higher.
- **Already seen.** A row placed on each of the last three days goes lower each time. It only drops, never off Home.

**The bar:** 40 or more, and at least 15 from being about them or being timely. A row can’t get onto Home on its kind’s place alone.
Then, in Home order, each daily row takes the best left: at most three of one kind, and at most two from one title they
watched.

On a quiet day with nothing over the bar, the best Top 10 or New to stream takes the first place, so there is always one.

## Theirs to change

Tap a daily row on the **Home** tab of their page to open its sheet. It says what the row holds today and why (“Because you watched Percy Jackson and the Olympians”: you
watched part of it today), and offers:

- **Keep “Because you watched Percy Jackson and the Olympians”:** it stays until they let it change.
- **Today’s other options,** best first: any one goes in at once, good enough by itself or not.
- **Not from … again:** nothing more is picked from the title or person it came from.
- **Less** of that kind, one step down the order, or **Don’t pick** it at all.

Under the rows, **Kinds of pick** shows what each kind would give them today and which row holds it. Every title or person they
said no to is listed below it, under **Left out of your daily rows**, with **Allow again**.

Who may change their own Home is up to whoever runs the hub.

## Fresh after a finish

When someone finishes a film or an episode, their daily rows are picked again at once from the day’s options and what they just
finished, and their apps get the new rows within seconds. A row from what they just finished can lead, and moves down as the day
goes on. This happens up to three times a day. Rows they kept stay put.

Each day’s rows are picked in the morning, from 05:00 UTC, a person at a time. They stay in the right order all day: as a release
comes nearer or a fresh watch fades, Home is laid out again from the day’s rows, at most once an hour.

## For whoever runs the hub

**Kinds of pick**, under the rows of a Home, ranks the kinds for the hub, a group or a person. Higher wins more often, and a kind can
be switched off. Someone in the news starts off. A change here, or a new daily row from Add row, is picked within minutes, and the row
says when (“Being picked, ready by 9:45 PM”).

On the site, the hub’s and a group’s Home show in their daily rows what is going on in film that clears the bar for anyone. A
person’s Home shows their own.

Picking reads each person’s watchlist, what they watched here, on Trakt and on MDBList, and their downloads. What is going on in film comes
from public data alone: TMDB, FlixPatrol’s Top 10 and Wikipedia’s readers. [Privacy](../PRIVACY.md#what-a-hub-keeps) says what is
kept of each day’s rows, and for how long.

---

**The exact rules:** [Daily rows, as formulas](dev/rows.md#5-daily-rows-one-pool-for-each-person-each-day) (every number of the
score) and [A pick, step by step](dev/flows.md#9-a-pick).

Next: [Watching](watching.md).
