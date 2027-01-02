# Cost and capacity

For people working on AIOHub. The plain version: [What it costs](../setup.md#what-it-costs).

## What it costs

Nothing to run, for a household. AIOHub is built to fit Cloudflare's Free plan. You still pay for your own debrid
account, as before.

### What a hub uses

Measured on the author's hub (12 people) from Cloudflare's own counts, 28 November to 8 December 2026:

| | The quietest day | A typical day (1 to 6 Dec) | The busiest (7 Dec) | Free plan allows per day | Busiest share |
| --- | --- | --- | --- | --- | --- |
| Requests to the Worker | 2,600 | about 10,000 | 23,800 | 100,000 | 24% |
| Database rows written | 3,400 | about 8,800 | 17,000 | 100,000 | 17% |
| Database rows read, before 8 Dec | 220,000 | about 1,270,000 | 2,910,000 | 5,000,000 | **58%** |
| Database rows read, after 8 Dec (estimated) | | about 450,000 | about 1,000,000 | 5,000,000 | about 20% |
| Database size | | | 38 MB (8 Dec) | 500 MB | 8% |

The rows read were the first thing to come near a limit: on 7 December one evening's watching took the database to 58% of the day's
allowance, at 12 people. Most of it was a few statements reading far more than they needed (learned:L-CO-02): whether a fetch is a
download, what someone has seen, trimming kept copies, Background work's status. Since 8 December each reads by an index or a count
kept as it is written. The "after" row is worked out from the 7 December statements, each at its cost per call measured on the local
database (Miniflare's, the same engine) after the change; the first days after a deploy will say what it really is. The Worker counts
its own reads now and Today (under Hub, Status) says the day's so far; past 70% it is a Needs a look line and a notification.

**Late December, at 18 people:** 1.1 to 3 million rows read most days, about 130,000 a person, and 5,476,250 on 22 December, past the
Free plan's 5,000,000 (two hours of errors that evening; migration 0106 put it right that night: learned:D-CO-3). On 27 December three
reads that grow with the hub were a quarter of the day (learned:L-CO-05): when an app that stopped reporting last sent a report, which
read every sitting of the hub for an app that never sent one, on each Status page, member's page and Needs a look (about 507,000 rows);
how many people keep copies, counted inside every kept copy's writes (about 90,000); and whether someone is watching together, which
read every session they were ever in on each play report (about 60,000). Each now reads by its own key or is counted once a few minutes
by each running copy: about 550,000 rows a day less, leaving about 1.85 million at 27 December's use, about 100,000 a person
(estimated). Measured on 28 December, the first whole day after: 1,152,496 rows read by 22:05 UTC, about 1.25 million for the day,
about 70,000 a person. On a local copy of the hub as it was, rows read before / after:

| | 27 Dec's history | Four times as much |
| --- | --- | --- |
| The manager's Status page | 2,363 / 904 | 6,635 / 852 |
| A member's own page | 957 / 788 | 1,059 / 830 |
| Needs a look | 2,021 / 563 | 6,304 / 522 |
| A play report's look for a session together | 28 / 1 | 106 / 1 |
| A kept copy written (its small delete and trim) | 41 / 4 | the same |

The largest left is what someone has seen, worked out again for every For you and Recommended row an app asks for: about 250 rows a
row, about 470,000 a day. At about 70,000 rows a person a day (28 December), the Free plan's rows read run out at about 70 people on a typical day.

Kept copies of Homes (since 4 December) are in these. Each person keeps 8 MB at the most, less when many people use the hub: all
copies together never pass 300 MB (`KEPT_MB`) of the database's 500, the ones used longest ago going first. The Genres folders the
hub makes are about 75 calls out a day (48 lists, and some 180 TMDB pages a week), about 50 rows written a day, and one row read each
time a folder is opened.

### How many people one copy carries

Everything below is one Cloudflare account: every hub on the copy shares its 100,000 requests, 100,000 rows written and 5,000,000
rows read a day, and the background work's runs. Worked out from the author's hub (12 people) at its rate per person, so
**estimated**; the runs are measured (the local scale harness, 5 Dec, below).

| What runs out | Per person, typical day | People, typical day | Per person, busy day | People, busy day |
| --- | --- | --- | --- | --- |
| Requests (100,000) | about 830 | about 120 | about 2,000 | **about 50** |
| Rows written (100,000) | about 730 | about 135 | about 1,400 | about 70 |
| Rows read (5,000,000), after 8 Dec | about 37,000 | about 130 | about 83,000 | about 60 |
| Rows read (5,000,000), before 8 Dec | about 106,000 | about 47 | about 243,000 | about 20 |
| Background runs, every 5 minutes (288) | 6.3 to 10.3 runs | 35 to 40 (a third synced) | the same | 35 to 40 |
| Background runs, every minute (1,440) | the same | about 175 to 200 by runs | the same | requests first, at about 50 |

- **At the usual five-minute runs, the runs run out first,** at about 35 to 40 people with a third of them synced: nothing stops, but
  picks, rows and syncs come later in the day (Background work says so). Of the daily allowances, requests come first, at about 50
  people on a busy day.
- **With every-minute runs** the runs keep up with far more people, and each run reads the database whether or not it has work. At
  50 people the background work read about 1.8 million rows a day in the 5 December measurement, before the 8 December fixes took out
  its two largest statements (who has setups left on a server, about 570 rows a run at 100 people, now a few; the hourly look at all
  kept copies, now one row while under `KEPT_MB`). Requests still run out first, at about 50 people on a busy day; the rows read come
  next.
- **Before 8 December the rows read ran out first,** at about 20 people on a day like 7 December.
- **Several hubs on one copy** add up: about four hubs like the author's on a busy day, about ten on a typical one.

- **Requests in** come from the player apps (browsing Home, opening a title, reporting progress while something
  plays) and from the site's own pages. The background work's schedule adds 1,440 a day: it wakes the Worker every minute,
  and unless `RUN_EVERY_MINUTE` is on only 288 of those do the work (the rest end at once, after one
  read: whether any app failed lately, for moving a Home by itself, docs/dev/failover.md; 1,152 queries a day). That is 1.4% of the
  Free plan's requests, taken here as counted like any other request, as Cloudflare's own pricing examples count a scheduled
  run. Opening the site's pages themselves is free and not counted.
- **Calls out** go to AIOStreams, AIOMetadata, TMDB, MDBList and Trakt: about 9,000 on that day. Cloudflare does not
  cap these per day, only at 50 for each request or background run, which is why the slow work goes a person at a
  time.

All daily counts start again at midnight UTC. If a copy ever passed one, the apps and the site would get errors until
then, and nothing would be lost.

Cloudflare does not warn you before the daily limit, so the hub keeps under it: each hub's daily budget is at most
`DAILY_REQUESTS`, and its manager is told past 80% of that budget, once for each day and whole (the budget with what was added
today: src/data.ts, hubNear; learned:D-NT-9). On a paid plan set it to
what the plan allows (`setup.mjs` asks). Unset, nobody is limited by it. Several hubs on one copy share the allowance; nothing
says their total against it (learned:D-CO-1, 29 Dec).

### What the picks cost

The picks (one pool and five places since 8 December: rows.md, Daily rows) are measured with the local scale harness, as each step
of the source graph was (graph.md): one hub, a third of people with Trakt and MDBList sync, 100 plays of history each (a third films,
the rest episodes, over half a year), 5-minute runs, day 1, everyone without a limit, AIOMetadata asking each person's rows as their
Home opens. Before is the code of 8 December (a3b4e5e), after is the same with a pick reading a person's plays once (e99bacc,
migration 0085). learned:L-CO-03.

| People | Rows read a day, before / after | Rows written a day, before / after | Read by the picks a day, before / after (a pick) | Outside calls a day |
| --- | --- | --- | --- | --- |
| 50 | 1,919,097 / 599,144 | 10,288 / 10,307 | 937,796 / 94,717 (11,578 / 1,169) | 1,465, the same |
| 100 | 5,919,192 / 1,470,259 | 9,660 / 9,709 | 3,176,822 / 162,038 (21,759 / 1,110) | 1,510, the same |
| 6, about 3,090 plays each | 705,661 / 382,859 | 2,033 / 2,041 | 179,563 / 69,365 (17,956 / 6,936) | the same |

- **What a pick read was the whole hub's plays.** The two reads of a person's latest 300 plays (what they watched, and where: rows.ts,
  HERE, and foryou.ts) went by the hub's index of plays by time, stepping over everyone's plays newest first until 300 were theirs:
  every play of the hub for anyone with fewer, twice a pick (10,302 plays a read at 100 people). Now they are one read, by an index
  of the person's own plays (migration 0085), 300 rows at most. What they have seen (seen.ts), every title they ever finished here,
  was read whole twice a pick at about two rows a play (its GROUP BY sorted every play once more); now once a pick, at one row a
  play, and once more in their daily seen turn when it is due. So a pick costs about 1,000 rows and one for each play they have at
  each of those reads: someone with 3,000 plays, about 6,900 rows a pick, the day's seen turn counted in (it was about 18,000 on a
  hub of six such people, and grew with everyone's plays).
- **The same picks.** Each run's `pick_days` and `foryou` rows, every pick and every candidate with its parts, are the same before and
  after over both days: all of them at 6 and 50 people, and 199 of 200 at 100, where one person's pick was made 20 minutes later
  (which of those waiting goes first follows the clock, and a run of the faster code takes fewer seconds) and so scored its seed a
  tenth older. The harness writes every play at the same second in both runs (its history and setup are dated from the day, not
  from the clock as it runs). Plays of the same second keep their order: the new index is newest first, as plays_recent is.
- **The cost of the index:** a play's report that moves its time writes the index too, one row more: 128 a day at 50 people, 227 at
  100 (written rows are 100,000 a day on the Free plan; the day writes about 10,000).
- **The picks were then about 14% of the background work's reads** at 100 people (75% before). The largest reader left was the hub's
  setups saved again (`resend`): who has played anything, read from every play of the hub, about 790,000 rows a day at 100 people
  (What sending the setups costs, below). Since that is a row a person, the picks are 39%.
- **Earlier numbers.** The table measured with the redesign (8 December: before bc50db7, after bba7d76) had no history on the hub (the
  harness wrote it under no hub's id), so its reads leave out what each play costs: about 312,000 and 706,000 rows a day at 50 and 100
  people for d861411. What it compared still holds: the redesign wrote the day's log (`pick_days`), one row a pick (131 a day at 50
  people, 248 at 100), and called out 1% and 3% more (the release dates by country, once a day, 3 at most a hub); nobody is picked
  for more than before (130 runs a day at 50 people, 200 at 100).
- **The log's size:** about 2.6 KB a row (4 KB with this history), so 60 days of 100 people is about 16 to 25 MB (3 to 5% of the
  database's 500 MB); 12 people, about 2 to 3 MB. Letting the old days go reads every row of it once a day (6,000 at 100 people).
- **A new way of scoring re-picks everyone once** (`PICKS_VERSION`): one pick more for each person, through the day's runs one a run,
  ahead of their other steps. At 100 people about 110,000 rows read, 650 written and 500 calls, once, and about 100 runs of a day
  where the step already takes 200 of 288.

### Asking ahead for the next episode

In an episode's last two minutes the hub asks AIOStreams for the next episode's versions, as the person (worker/warm.ts,
learned:D-AD-7). It runs in the work of the progress report that found it due, so it is no Worker request and counts on nobody's
limit. Each one: one lookup at the person's Streams server, its sources and debrid service, as the app's own would be; one row written
(the person's record of what was asked ahead, by fingerprint and time; two rows the first time, with its index); about ten rows read
(their stream record, the hub's setups, that record); and the season's list from their server when the running copy does not hold it.
The app's lookup of a title's versions reads one row more, in a trip it makes anyway. On prod's 30 days to 30 Dec, 319 episodes were
played into their last two minutes: 11 a day, 32 on the busiest, so 11 to 32 lookups and rows written a day. 75% of them led to the
next episode within 3 minutes, while what was asked is still quick (learned:L-AD-01).

### What sending the setups costs

Each time the hub's setups are sent again (`resend`, 48 times a day at 50 people, 76 to 77 at 100), it asks who has played anything
here and who has fetched a title's file (their Home's watched and interest rows). It asked the hub's plays (`SELECT DISTINCT person
FROM plays UNION SELECT DISTINCT person FROM fetches`), so it read every play on the hub each time, the background work's largest
read. Since 8 December it is asked of each person with the people it already reads (native.ts, WHO_PLAYED): whether they have a play,
by their own plays (plays_person_recent), and only for someone with none, whether they have a fetch with a title, by an index of
those alone (migration 0087, fetches_titled). A row a person at most. Measured with the scale harness as the picks are (above),
day 1; before is 05464cd, after 55e997c. learned:L-CO-03.

| People | Rows read a day, before / after | Of it the background work | Who played, a send (a day) | Rows written a day |
| --- | --- | --- | --- | --- |
| 50 | 600,903 / 354,436 | 500,669 / 254,188 | 5,185 / 50 (248,876 / 2,400) | 10,304 / 10,305 |
| 100 | 1,485,552 / 691,122 | 1,210,241 / 415,435 | 10,363 / 100 (797,944 / about 7,600) | 9,728 / 9,707 |

- **The same people.** Who played and who fetched are the same sets as before in every run's database, and on a local hub of 100
  people with plays, fetches named, and titles opened and never fetched (8,000 plays, 7,700 fetches): someone with both plays and
  fetches is a player, as before. Sending the setups is now 28% of the background work's reads at 100 people (75% before).
- **The titles opened and never fetched.** A title opened in an app is a fetch row with no title until its file is asked for, and
  they come first in a person's fetches by time, so without the new index someone who only opened titles read every one of those
  rows (on the local hub, 1,249 rows a send instead of 291). Only fetches with a title are in the index, written once, as a fetch is
  named: one more row written for each fetch, once (none in the harness, which fetches nothing).
- **The picks** at 50 people are the same, each one; at 100, 117 of 200 days' picks are the same. The picks do not read this, but
  the day's runs went otherwise (`resend` busy in 76 runs instead of 79, the picks in 110 instead of 104), and which of those waiting
  is picked next follows the clock: picks were made at other times, their recency parts a tenth apart.

### When someone last played, and who has a title

Two reads made while answering read every play of the hub (learned:L-CO-03). Since 8 December each is asked of each person with the
people, by an index of their own rows; no index was added. Measured on a local D1 (wrangler's, the same engine) with 13,000 plays and
7,700 fetches (5,000 of them titles opened and never fetched), rows read a call, before / after:

| | 12 people | 100 people |
| --- | --- | --- |
| When each person last played (Activity's `last`) | 13,003 / 23 | 13,001 / 199 |
| The same, for one person (their own Activity) | 1,183 / 2 (someone with 1,183 plays) | 17 / 2 |
| Someone here has the title: nobody has | 20,707 / 12 | 20,701 / 100 |
| Someone here has the title: a play of theirs | 1,183 / 5 | 4,194 / 58 |
| Someone here has the title: a fetch only | 13,451 / 2 | |

- **When each person last played** (api.ts, activity: the People page says how long ago) is read with each week of Activity that
  carries it: the People page as it opens and after each save, Hub's Health (twice: Needs a look and Background work), the hub's
  Activity, and a person's own. On prod on 7 December, 117 calls, 113 rows each (the hub's plays then): about 13,300 rows a day, now
  about 23 a call at 12 people (about 2,700). Their newest play by their own plays (plays_person_recent), a row a person and one more
  for each person with a play; someone with none has no line, as before. It is no longer read for the answers that leave it out (a
  person's or a group's Activity opened by the manager, and each earlier week).
- **Whether someone here has a title** (servers.ts, countStreams), which says whether an empty answer to a title's versions is
  AIOStreams' failure (the Servers card), is asked only for such an answer: one through a person's own setup that holds no version and
  says no reason, not for each title played. It was not among the 25 statements that read the most on 7 December (each over 13,000
  rows). It is asked by the plays' and fetches' own keys (hub, person, title) for each person: a row a person at most, a key not found
  reads none.
- **No index on the title alone** (hub, item) on plays and fetches, which would answer it in one look: each would be one more row written
  with every new play (each title someone first plays or ticks, each episode of a season ticked) and every new fetch (each title opened
  in an app, before any file is asked for: 5,000 of the 7,700 above), and with each of those deleted, for a read the per-person look
  already makes a row a person.

### What shuffling costs

Any row can be shuffled (learned:D-RW-2). Worked out from the code and checked by the tests (tests/aiom.test.mjs, shuffle on any row),
not measured on a hub:

- **Database rows read: none more.** A shuffled page is made from the same kept pages a plain page reads (a long list's kept pages,
  ten at most, are read by key either way: the test checks they are the same rows), and nothing is read to know it is shuffled: the
  setup's address says so. The list rows shuffled before 8 December read the person's Home for every page (a row for each row on it,
  and three more); that read is gone.
- **Rows written: the same.** A kept copy of a Home row is written each time it is asked for anew (at most once a page in five
  minutes of someone opening it: kept.ts, FRESH), shuffled or not; only what it holds differs. A row the hub shuffles changes once a
  day, as its order does; one AIOMetadata shuffles, each time.
- **Outside calls: more of a long list.** A shuffled Watchlist, Recently Watched or list is read whole, so Trakt (or MDBList) is asked
  for its further pages as they go past their time while it is open (a hundred titles a page, ten pages at most, four in one ask and
  the rest behind), not only the pages someone scrolled to. A watchlist of 300 opened through an evening is about three calls each ten
  minutes where it was one. The rows the hub makes whole anyway (Recommended, Up Next, New for you, a pick, Trending, Top Rated,
  Popular, Services, Genres) cost nothing more.
- **Under a content limit,** every title of a shuffled long list waits to be rated, not only its first pages: more TMDB lookups the
  first day (the rating step's own pace, a few a run), then none.

### What the see-now list costs

A person's see-now list leads their Watchlist row (learned:D-RW-3, worker/seenow.ts). Worked out from the code and checked by the tests
(tests/aiom.test.mjs, the see-now list), not measured on a hub:

- **Outside calls: what the list as a row of its own costs.** It is read through the same kept pages as that list on their Home
  (`list_mine_<id>`): a hundred titles a page, read again behind once fifteen minutes old, and only while their Watchlist is opened;
  a further page only once the row reaches it. A short list opened through an evening is one call to Trakt each quarter of an hour at
  most; none while nobody opens the row. Without a list chosen, nothing.
- **Database rows read: one more per Watchlist page with Trakt connected** (their choice, by key), and with a list chosen its kept
  pages by key (two for a short list: its page and the empty page after it; ten at most).
- **A start that leaves it: one write to Trakt,** through the outbox (together with others of its kind waiting in their line), and one
  write here for the kept page it leaves. Nothing is read per play report: only a sitting that comes to two minutes played, with
  Trakt sync on, reads the database once (their choice and the title's ids), and its kept pages if they have a list.
- **Make one called See now:** one write to Trakt, once.
- **Their page:** one more query in the state (by key); the setups read it in the query they made already.

### What SubSource's cue costs

The hub takes the SubSource add-on's own cue out of its subtitle files on their way to the apps (learned:D-SS-1, worker/cue.ts).
Worked out from the code and checked by the tests (tests/aiom.test.mjs, SubSource's add-on's own cue), not measured on a hub:

- **Worker requests: none more.** An app already fetched each subtitle file from the hub, which passed it to AIOMetadata; it is
  cleaned in that same request.
- **Outside calls: none more.** AIOMetadata still fetches the file from the add-on server once, as before; the hub asks no one.
- **Database: nothing** read or written, and nothing of a file kept anywhere.
- **Work in the request:** the first 64 KB of a file are looked at for the add-on's name, a moment's work; only a file that has it
  is cut (by bytes, the rest copied as it came). A subtitle file is now read whole before it is passed on, where it used to stream
  through; AIOMetadata sends one of 5 MB at the most, most are under 100 KB.

### What a subtitle OpenSubtitles couldn't give costs

The hub answers a subtitle file with no line of a subtitle, the OpenSubtitles add-on's error, as a failure (learned:D-SS-2, worker/cue.ts, refused):

- **Worker requests and outside calls: none more.** It is the app's own request for the file; nothing is swapped or asked again.
- **Database:** one upsert by the subtitles table's key for each attempt that got the error; nothing for any other file. The
  manager's Sources reads the last 7 days of the hub's subtitle counts in the batch it reads anyway, by subtitles_hub_hour.
- **Work in the request:** the file is read whole already (above); its cues are read up to the 21st, where it can no longer be one with
  no line.

### Daily limits for people

A hub has a daily budget: `DAILY_REQUESTS` when it is set, or a number its manager sets under Hub, Status, at the foot of Today,
whichever is smaller (either alone when only one is set). In a person's or a group's Settings, or under the daily budget
for the whole hub, a manager can set a daily limit: a share of that budget, from 5% to 100% in steps of 5, on a slider whose far left is no limit.
It passes down like any other setting: set on a group or the hub, each person in it gets that share, and a person's own
beats their group's, which beats the hub's. Each person is measured against their own count, so one busy person only
stops themselves, and shares may add up to more than 100% on purpose: the budget itself holds the total.

The budget is the most the hub uses in a day. Once the hub's count for the day reaches it, nothing new plays for anyone on the
hub until midnight UTC, whatever is left of their own share: each title offers the same one version as past a limit, and browsing
still works. Needs a look says "The hub reached today's budget. Plays start again in about 2 hours." (how long until then, never a clock
time: learned:D-CO-2), with
Add 10% today for the hub: a tenth of the budget more, for today only, as often as pressed, kept on the hub's own row for the day so
it goes by itself at midnight UTC; a notification says it once, and again if the hub reaches the new whole too (learned:D-NT-9). Today offers the same button under the hub's count, by the rule Needs
a look goes by (past 80% of the budget, or at it). With no budget, there is no cap. The count is the one under Today:
every request, one by one, whatever the budget (learned:D-CO-9), so the cap holds to the request on the running copy that counts it,
and each running copy sees the others' requests within twenty seconds, less the few each still holds (under 20 a row: How the count
is written, below). The count goes on past the budget by what browsing and plays already going add,
so on a busy evening the day ends a little over it. With no budget at all, the slider cannot be moved,
it says "Set a daily budget for the hub first", and nothing is limited. Past a limit, browsing still works, but each
film or episode offers one version, "Today's limit is reached. Back in about 2 hours." (how long until the reset, the
same wherever the app is), whose clip says "Today's limit is reached. Try again later.", and nothing new plays or downloads until the
count starts again at midnight UTC. A play already under way on a device when its person gets there plays on to the end of its
title, through the hub as before, every request of it counted (front.ts, finishing; learned:D-CO-5): under way is that device's
latest sitting of the title, on by the one meaning (learned:D-ON-1) or stopped within a minute, and heard playing in the last half
hour, in the version it plays. The next episode, another title or device, a download, the same title reopened later, and a pause of
over half an hour carried on meet the gate. The hub at its budget lets one finish the same way, and so does Pause playing (learned:D-CO-8), whose gate says its own words and
plays its own clip. Every request an app makes counts
on the person it is for, the clip's own reads too (its link carries who it was sent to, sealed) and posters (learned:D-CO-6). A limit of
any size is counted to the request. People shows who is past theirs,
and Needs a look has a line for each, with Add 10% today: a tenth of that person's limit more, for today only (kept on their row for
the day, so it goes by itself at midnight UTC), as often as pressed; Today offers it too beside anyone at 80% of theirs. It reaches
their apps within twenty seconds. Their notifications and the manager's start again for the new whole: warned past 80% of it (at once,
when the raise still leaves them past that) and told when they reach it (learned:D-NT-9). Beside the share, the setting says about how many hours of
watching a day it buys ("40% · about 4 hours of watching a day"), at the hub's own rate over the last week (requests per
hour of watching, on days with both), or at 400 requests an hour until three hours have been watched.

Under the budget, a card says how much of it is used today and how long until the count starts again, then the hub's requests by app and by
person. The counts are every request, so it says them as they are ("8,612 of 10,000 used today"); someone whose apps asked nothing
today has no count, and the list says "Everyone else: nothing yet today". A poster fetched with a sign-in counts on that person and
their app, as their other requests do; one fetched without counts to the app its user agent names, if that is one signed in to the
hub, and the rest is under Other.

### How the count is written

Writing a row for every request would be two rows written a request (the app's and the person's): about 112,000 on 29 December's
55,888 requests, past the Free plan's 100,000 rows written a day before anything else writes. The one in twenty it replaces wrote
about 5,600 that day, with a spread of about ±760 at a limit of 30,400. So each running copy of the Worker holds what it counted, by
the UTC hour, hub and app or person, and writes a row's worth in one statement: once a row holds 20, once its hour is over, and once
the copy has had no request for 25 seconds (its last request waits that long after its answer, then writes whatever is left). The
gate adds what its own copy holds to the rows it reads. A copy stopped while it holds some loses them, so the count can only come out
low, by under 20 a row a copy (learned:D-CO-9).

Replayed over 29 December's 55,888 requests from the Workers logs (each app on a device and where it was taken as one running copy,
and every request as a person's too, so the most it could write): about 6,900 rows written with each device's requests on one copy,
about 10,400 with them spread at random over two copies and about 14,500 over three, against about 5,600 for the one in twenty. That
day wrote 41,363 rows in all, so the count adds 1,300 to 8,900 rows, leaving at least 46,000 of the 100,000. Writing a row once it
is 30 seconds old instead of when the copy goes quiet writes more (about 9,700 on one copy, 12,700 on two) and leaves the last of a
burst unwritten until the copy's next request.

When daily limits were numbers of requests, a hub that had any got a daily budget of the largest of them, and each number
became its share of that budget, rounded to 5% (at least 5%).

### When to pay

Cloudflare's paid plan is $5 a month and lifts every number above far past what a hub needs. A household does not
need it.

## Size

- **A hub has no set number of people.** What bounds it is how much they watch: Cloudflare's free plan takes 100,000 requests a day, and someone watching a lot makes 3,000 to 10,000.
- **A copy carries one hub** unless you raise `MAX_HUBS`.
- **Each person's history is copied into the database:** about 185 KB for someone with 3,000 titles watched (measured), so 100 such
  people come to under 20 MB. One copy is never more than 1,800 KB (`HISTORY_KB`); a bigger one is not kept, and Background work says so.

### Hosting for others

You can raise `MAX_HUBS` and let other people make hubs on your copy. Know what that means first:

- By the numbers above (How many people one copy carries), one Free account has room for about four hubs like the author's on a
  busy day. Past that, everyone on the copy gets
  errors until midnight UTC.
- Their debrid keys, accounts and watch history sit in your database, under your `VAULT_KEY`.
- Everyone's Trakt goes through your Trakt app.
- You are answerable to Cloudflare for what the copy is used for.

For anyone you do not know well, send them the Deploy button instead.

## Pace

- **Background work runs every five minutes, a person at a time.** The picks, Recommended, Up Next and New for you are
  worked out once a day for each person. Each person takes about 6 runs a day, or 8 to 10 with Trakt and MDBList sync, so at
  about 35 to 40 people (a third of them synced) the 288 runs a day are no longer enough, and rows and syncs come later.
  Background work says so once work someone waits on waited too long for a run three days running (learned:D-ST-3); the runs the
  fillers take (kept copies, history, ratings) are spare ones and never count.

### Every-minute runs

`RUN_EVERY_MINUTE` set to `on` runs the background work every minute: 1,440 runs a day, five times as many, so a copy keeps up
with about five times the people. It is off by default because each run reads the database whether or not it has work, so the
rows read each day grow with the runs and with the people. Measured on the local test setup (one hub, a third of the people with
Trakt and MDBList sync, three simulated days, 6 December 2026, with everyone's history copied), the background work alone, every
minute, after the first day:

| People | Rows read a day | Of the Free plan's 5,000,000 | Rows written a day |
| --- | --- | --- | --- |
| 50 | about 1,790,000 | 36% | about 7,300 |
| 100 | about 3,300,000 | 66% | about 10,200 |

Copying everyone's history (since 6 December) left these where they were the day before it (1,790,000 and 3,280,000 read; 7,400 and
10,200 written): its look for who is due reads the most of any step at 100 people (about 350,000 rows a day), and runs that would
have done nothing else do it instead.

The apps' own requests read more beside it: on the author's hub about 243,000 rows a person on its busiest day before the 8 December
fixes, about 83,000 after them (estimated: What a hub uses, above), so at 100 people the two together pass 5,000,000 on a busy day,
and 100 people already need more than the Free plan's 100,000 requests. These figures are from before 8 December; the fixes take out
the background work's largest statements (How many people one copy carries). Runs
never overlap: each holds the next ones off while it works (4 minutes at most, should one be cut short), and costs one write
more than a five-minute run.
- **Sync takes turns.** Something watched in another Trakt app can take a while to show up here. Background work shows
  where things stand.
- **Trakt can be slow to answer.** Trakt sometimes turns away the shared addresses Workers call from. The hub waits
  and tries again, and rows show the last list Trakt gave in the meantime.
- **Trakt takes one change a second from each person.** The hub sends a person's changes a second apart. Changes that
  pile up while Trakt asks it to wait go together where Trakt allows it, such as several watchlist adds in one call. A
  wait of a few seconds is sat out at once. Only a longer one waits for the next background run and shows under
  Background work.

## What it does not do

- **Not a player, not a media server.** AIOHub ships no app and stores no video. It needs AIOStreams, AIOMetadata and
  a debrid account behind it.
- **Content limits rely on ratings.** They use TMDB's ratings: in the rows the hub makes, the first along a chain (the person's
  country, the US, where the title is from); in AIOMetadata's own, the US's alone. A title rated nowhere along it is left out under
  Kids and let in under Teens. A newly limited person's own rows can look short for up to an hour while ratings are looked up. A search the hub answers goes by the same ratings, those already looked up for that person's rows
  (it looks none up itself): under a limit it lists only titles rated for it (a title named as typed too), and when that
  leaves nothing, their AIOMetadata's own search answers, which applies the limit its own way.
- **Real-Debrid allows one IP at a time.** People watching from different places can trip that. A proxy set in
  AIOStreams avoids it.
- **Unwatching on Trakt's own site does not reach the hub.** Unwatching in an app does reach Trakt.
- **Some apps only look for new rows when told to.** Hub, Status has an address (Refresh address) the hub can call when Home changes,
  for a helper that tells them.
