# Features

For people working on AIOHub. Using it? See [the docs](../README.md).

**Your hub keeps working when a server fails: streams switch per request, Home moves everyone in about three minutes, and you are told.**

![The manager's People page](../images/people.png)

## What the hub adds on top of the servers

AIOStreams finds what plays. AIOMetadata builds the rows and answers the player apps. Trakt and MDBList remember what was watched.
TMDB, MDBList, FlixPatrol, Wikipedia, IntroDB, OpenSubtitles and (with a key) SubSource know about titles. Each of them serves one setup at a time.

AIOHub puts a household or a group of friends on one address that any Jellyfin player app can sign in to. It gives each person a
setup of their own on those servers and keeps every one of them matching what is chosen on a small website. On top of what the
servers do, it adds rows and daily picks they don't make, one meaning of "watched" across every row and account, the right file
first, a Home that opens even while a server is down, servers that can be changed while apps stay signed in, and a site where
one manager sees and runs it all.

Most of it works with no account at all. Where something is off until switched on, or set by whoever runs the copy of the site,
it says so. Settings written `LIKE_THIS` are the copy's own: see [Settings](../configuration.md) and [Privacy](../../PRIVACY.md).

## Home and rows

![The Home editor: every row in order, each with its posters](../images/home-editor.png)

- **A Home of their own, kept as its changes.** Rows they can rename, reorder, switch off, shuffle or add, and folders they can
  rename, reorder or hide, on the Home tab of their page. A person's Home is their group's with their own changes, a group's the
  hub's with the group's, and the hub's the starting Home with the hub's. Each part follows the Home above on its own until it is
  changed here: a row's switch, name, place and Shuffle, and each folder's place, name and switch. A change above reaches every Home
  that has not changed that part, and never one that has. Dragging a row places that row alone, right after the row now before it;
  every other row keeps the order above. "Reset to the hub's Home" (a group's), "Reset to Family's Home" (a person's) and "Back to the
  starting Home" (the hub's) put all of it back at once, after asking (learned:D-HM-1).
- **Every row in its place, on or off.** The Home list holds all of a Home's rows in order: a drag handle, a picture, the name and
  a switch on each line. A row switched off stays where it is, greyed, and can still be dragged, so the order can be planned before
  it is on; nothing is hidden. Its folders, their order and names, and Shuffle are kept as they were. Add a row lists only rows the
  Home doesn't have yet (one there already, on or off, is dimmed and says so). Its sheet stays open for several picks: a row added
  since it opened is ticked ("Added · remove", pressed again to take it off), and its × reads Done once one is added; Done closes it
  and a country's or language's sheet together (learned:D-HM-6). A row someone added (a list, a ready-made or shared
  row, an extra daily row) says "Added · remove" on its line, and can also be removed from its sheet, under the line "Just want it
  hidden? Use its switch instead.": it
  leaves the list, and Add a row offers it again as new. Nothing is asked; the toast has Undo, which puts it back where it was, as it
  was. Built-in rows have only their switch. Someone who may arrange but not add rows switches rows on and off the same way.
- **Each row pictured as it is in the apps.** A row of titles, a single list added as a row included, shows its posters; a collection
  (My lists, Lists I liked, Shared by a name, a row of folders) shows its tiles' pictures as the apps do, stacked the same way, up to
  three (learned:D-HM-2). A row with nothing to picture here (one each person fills for themselves, a daily row with no posters yet)
  shows blank cards in their place, as a switched-off row does, so every name lines up.
- **Continue Watching, Next Up and Upcoming, seen.** The player puts these first on everyone's Home itself, each app its own way
  (the apps can show Next Up inside Continue Watching, a setting in Odin; Upcoming is its own row), so they can't be moved, renamed, shuffled or switched off: one locked, greyed entry, first. On a
  person's Home it opens like any row: one sheet with the three as shelves of poster cards, as the player's own Home has them, each
  named with its count: what they started (how far in, with a thin bar), the next episode of each show they watch, and what's
  coming out soon (new episodes of their shows, films on their watchlist, the day each comes out on its poster), read from
  that person's own server as the hub's kept sign-in for them reads it, as their Home opens and again when opened, so the entry
  shows their posters at once. Nothing
  is kept for it, and no new sign-in is made; without a kept sign-in, or with one their server turns away, it says so. A list their
  server doesn't give just then is shown from the copy the hub already keeps for their apps (the one an app gets when the server is
  down), saying how old it is ("As it was 2 h ago"), with where they got to brought up to what the hub heard since. The manager can open
  anyone's; a person, only their own. On the hub's and a group's Home it is the same line, without posters: they are each person's
  own (learned:D-HM-4).
- **Changed or following, as a setting.** Each row says on its line whose it follows ("Everyone", or the group's name), or "Changed ·
  reset" once anything of it was changed on this Home; reset makes that row follow again, wholly. In its sheet so do its Name, its
  Shuffle and each of its folders. On the hub's Home a part says "Changed · reset" only while it differs from the starting Home. A row
  added above simply arrives in its place. "Reset to …" sits beside "Drag to reorder", only while this Home has a change of its own.
  Homes kept whole before 13 Dec 2026 were each turned into their changes once, against the Home above as it was then, so nothing
  changed in anyone's apps; `node scripts/homes.mjs` lists every Home's changed parts, for the manager to read through once.
- **Opens at once.** The hub answers an app from the last good copy of that person's Home and asks for a fresh one behind it.
  After they watch, tick, save, drop or change a setting, the app waits for the new answer, so nothing looks undone. A daily row
  just picked is made ahead too, once its pick reaches their setup, so its first open is from a copy as well.
- **There while AIOMetadata is down.** The last good copy stands in, up to three days old, and the Servers card says so.
  Background work has a line, Homes ready to open. (`KEPT` set to `off` turns kept copies off.)
- **Titles opened lately open while AIOMetadata is down.** Continue Watching, Next Up, and the page, seasons and episodes of a
  title the person opened in the last three days are kept as their server last gave them, and stand in only when it fails; while
  it answers, the app always gets its fresh answer. Where they got to in a title is the latest the hub heard. Nothing new plays
  while it is down. The Servers card says when they stood in.
- **Their own rows.** Recently Watched, Up Next, New for you, Recommended Movies and Shows work with no account, from what they
  watch and download here. The Watchlist (Trakt, MDBList or both), My lists and Lists I liked need Trakt or MDBList.
- **Their own rows never wait on Trakt or MDBList.** The Watchlist, Recently Watched, Up Next, New for you and their Trakt lists
  open at once from what the hub last read of their accounts, however slow or down Trakt is; what is a few minutes old is read
  again behind, and is there the next time the row is read.
- **Trending, Top Rated and Popular never rest on one source.** The hub makes each once for everyone with the same content
  limit and hands it to each person's apps, which show their posters and details as before. The last good list answers at once and
  a fresh one is fetched behind; while its source is down that list stays, and with none kept another source stands in: TMDB's
  trending for Trakt's, Trakt's charts for TMDB's.
  Learning Corner, in Mixed Genre Collections, is kept by the hub too, with each person's own read of its list after it.
- **Trending fills by where each person watches** (learned:D-RC-2). With no content limit, Trending Movies and Trending Shows on
  someone's apps are the streaming Top 10s of their country put together, a title on several first, named for it: "Most watched
  movies in Nigeria". Their country is where most of their plays came from over the last 30 days, else where their devices are;
  it changes only when that majority does, so a weekend away moves nothing and every screen of theirs gets the same Home. With no
  country known, or one with no Top 10s, the world's, named so; the world's Top 10s, then Trakt's chart, then TMDB's week stand in.
  Each country's row is made once a hub, from files the hub already reads for the Top 10 picks. A renamed row keeps its name.
- **Where you watch** (learned:D-RC-3). Each person's country (above) is automatic until someone picks another, under
  **Where you watch** on their own page or **Where they watch** on their manager's view; then everything that goes by it does:
  Trending, the Top 10 and New to stream picks, and the ratings of a content limit. Under a content limit, only the manager
  changes it.
- **Each day's Home is noted, and Home's share of what gets watched is the headline** (learned:D-RC-2). The hub notes which rows
  each person's Home was given each day, in order (places and kinds only, never a title), and each night counts how the new titles
  started were found: from Home, Continue Watching, a search, elsewhere. Background work shows the last 7 days: how many came from
  Home against search. It should rise as Home gets better.
- **A row with nothing for them waits in its place.** One rule and one story (learned:D-RW-4): a row on someone's Home with nothing
  for them right now is on none of their apps, rather than an empty tile or row; on their Home on the site it stays where it is,
  dimmed, its line saying why and what fills it, and its sheet the same as a sentence ("Nothing in it now, so it's on none of your
  apps. It comes on by itself once it has something."). It comes onto their apps by itself once it has something, and the manager
  moves it or switches it off like any row. Each case says its own: "Nothing in it now" (known empty), "Needs Trakt or MDBList" (the
  Watchlist, My lists and Lists I liked without either, with Connect in the sheet), "Fills once they finish something in their
  apps" (Recently Watched), "Fills once they watch or download something in their apps" (Recommended), "Fills once they make a list
  on Trakt" (My lists with none), "No pick today, picks again tomorrow at 6:00 AM" (a daily row). Their own rows the hub serves stay
  in their setup and are left out of their libraries while empty, so nothing is saved when one empties or fills; it is looked at
  again every few minutes while their apps are open. A daily row with no pick, and a lists row with no list, have no catalog to
  keep, so they are not sent at all. A list that couldn't be read, or Recommended not worked out whole yet, is never taken for empty,
  and rows everyone shares are never left out. The same holds while someone is paused or past the day's limit.
- **Up Next** goes by the furthest episode they finished, so watching an early one again doesn't take a show back. It starts off,
  and is offered only to someone with Trakt connected and Trakt sync off: then their app's own Next Up knows only what they play
  here. Anyone who has it on keeps it; once their sync is on it says "Your app's Next Up covers this now." On the hub's or a group's
  Home it says it is shown only to people whose Trakt sync is off, and reaches only them.
- **Recommended** is the hub's own, worked out daily from what they watched, mixed one for one with Trakt's where Trakt is
  connected; titles both suggest come first. Someone who watches only shows still gets films, chosen from the shows they watch:
  well-known films from the same country, in the same language and genres, after any that come from films they watched.
- **One meaning of seen.** Every film and show Trakt has them as watched, their MDBList, everything finished here and their
  downloads, as one set per person that every row suggesting something new leaves out. Known by IMDb or TMDB id alike.
- **Watched titles** is one choice under Playback (the hub's, a group's or their own): left out of suggestions, left out
  everywhere, or shown everywhere. Rows for an occasion or a chart (a season, a Top 10, a big release, someone remembered) always show everything.
- **Daily rows.** Rows the hub fills daily for each person with the best of everything it could show them, from what they watch
  and what is going on in film: More from a movie series, Before a big release, Because you watched or downloaded, Pick back up,
  Remembering someone, More with an actor, a director's films ("Denis Villeneuve, director of Dune"), the season, Best of the year
  (from 15 December to the 31st: the year's best-reviewed films and shows on TMDB they haven't seen, out to watch now), New to
  stream, a Top 10 where they watch, their genres, Something different. A row is shown when it has a reason of its own: it is
  about them (their watchlist, a series they’ve seen, what they watched lately) or timely (a release in their country this week, a
  death, the season, the year’s last days). The order of Kinds of pick decides which comes first, each kind’s best first, three of a
  kind at most; the rows from a title they finished in the last half day go ahead of the order. The bar and the order are how the
  hub puts what each person is likeliest to watch highest today. A place with nothing worth showing
  that day is left off Home in the apps. A quiet day still has one row: this week’s Top 10 or what is new to stream. Each says why
  it is there ("On your watchlist · you've seen Dune and Dune: Part Two · out 15 Dec"). New to stream is films out to watch at home
  in the last month, streaming or on disc. A show dropped on Trakt gives no
  rows from then on, and their Home is laid out again at once; one dropped after they finished it still counts as watched, and
  still gives rows (learned:D-PK-13).
- **Five places.** A new Home has two daily rows right after Watchlist, then one each after Trending Shows, Genres and Top Rated
  Shows. Add a row adds another at the top ("A daily row"); each has a switch like any row, and one added that way can be removed.
  On the site each has a pill before its switch (on a phone, under the row’s name and line, so the name keeps the row’s width), with the number Kinds of pick uses: "Daily · Row 2" on a row named by its pick ("Remembering Michael Caine"), so it is told
  from the rest; "Row 2" on one titled "Today's pick" (on a hub's or group's Home, or a person's with nothing today, which reads
  "No pick today, picks again tomorrow at 6:00 AM" as any row with nothing for them does, or "Ready soon" while its first pick is
  on its way).
- **Remembering someone** and **Someone in the news** are kinds about an actor, from public data only. Someone in the news is off
  until switched on under Kinds of pick.
- **Kinds of pick.** One list under the rows, each kind in order: the daily rows go down it (learned:D-PK-10). A lead says so in a
  line ("Your daily rows go down this list: each kind with something good enough today takes the next row, three at most. A big
  release that isn’t about you comes after the first row that is. Drag to change the order."; the one exception to the order:
  learned:D-PK-12). Each kind's line says what it found today ("Your genres · Drama", "Before a big release · Dune: Part Three",
  "Best of the year · Films"), the rows it holds ("Row 2"; a kind in two rows or more names each row's pick beside its number), or
  why it has none: "No row left today" (every row went to kinds above it), "Like a row above", "Not strong enough today", or why it
  has nothing at all ("No big release this week"). On a person's page, "Picked at 4:00 AM" beside the heading, and a line above the
  list while their year in review holds Row 1. Dragging a kind lays the rows out again at once, from what the page has (data.ts,
  arrange), asking nothing. Switch a kind off and its place stays. Each kind's place and switch are set on
  their own, for the hub, a group or one person, as a Home's rows are: dragging one kind places that kind alone, someone who changes
  one kind still follows the hub or their group for every other, and each line says where it is from, or "Changed · reset".
  On a member's own page the list, and a daily row's Less and Don't pick, go with Arrange their Home, never with Change playback:
  without it the list is shown as it is, with no drag, switch or reset, and a line saying it is turned off (learned:D-PE-5).
- **The order stays true through the day.** Rows are picked once a day, but what makes a row timely moves with the clock: a release
  comes nearer, a fresh watch fades, the season's heart begins. When that would change the order, Home is laid out again from the
  day's rows, at most once an hour, with nothing looked up. A row swapped in by hand stays until the next pick.
- **A pick is theirs to change.** Keep it, swap it for one of the day's other options (best first, each with why, those good
  enough first), or ask never to be picked for from a title or a person again. A row with nothing good enough today says so.
- **A change is picked in the next run.** A daily row added, or kinds or a limit changed, is picked within minutes,
  ahead of the rest of the background work. The row says when it is ready by, in the viewer's own time, as Add a row's toast does,
  says so if it is taking longer, and fills where it is without a reload.
- **After they finish something.** Right away, their daily rows are worked out again by the same rule, from the day's options
  and what the finish brings (a new "Because you watched", a series or a director's row about it), and their apps' Home is sent
  the new rows within seconds: each row the best left, the best highest, kept rows where they are. What they just finished counts
  as timely, so its row comes first, above the day's usual leaders; as the day goes on it moves down, and by the next day it sits
  where it normally would. At most two rows come from one title, so the rest of Home stays varied. Up to three times a day; a title finished again counts once. When the hub can't do it at once (late at
  night before the day's picks, say), it happens within minutes, as before.
- **Rows that turn.** Recommended and Because you watched show a different part of their first page four times a day, so the
  same titles don't always lead. Nothing is added or removed.
- **Services.** One row, a folder per streaming service, films and shows in turn. Many folders start with what is on top there,
  blended daily from its Top 10, its popular and well rated, what is new on it and what is trending, then the list it had.
- **Genres.** One row, a folder per genre or theme. Most rest on two sources: their public list and TMDB's popular, well rated
  titles of that theme, blended daily. Under a content limit both rows stay as they were.
- **Folders.** On Services, Genres, My lists, Lists I liked, shared lists and the ready-made rows, any folder can be hidden,
  renamed or moved, for that Home.
- **Shuffle.** Any row can be shuffled, with one switch in its sheet. A row the hub makes takes a new order each day, the same all day
  and on every page, different for each person. A list the apps read straight from MDBList, TMDB, Trakt or Letterboxd, and a
  ready-made row, are shuffled a page at a time each time they open. Set on the hub's or a group's Home it reaches everyone following
  that Home; whoever shared a list has no say.
- **Ready-made rows.** Add a row offers rows for film series, studios, seasons, countries and languages, and more, and marks
  "Because you watched or saved" those holding something the person watched or saved. Countries and languages is a general
  opt-in chooser: every ISO country and ISO 639-1 language generates the same two TMDB rows, Movies and Shows (origin or original
  language), and no country has lists of its own (owner, 30 Dec: learned:D-RW-5). Add a row has Country and Language rows, each
  opening a picker sheet whose list can be searched by name or code. Old Nigeria discovery ids resolve to the generated rows.
  Nothing is on by default.
- **Rows by link.** Add a list by link takes the link of a public list on Trakt, Letterboxd (its page, or its boxd.it short link),
  MDBList or TMDB, checked where it lives, and keeps the list's page with the row. The row's sheet shows it under Link, with Open and
  Copy link, on any Home and for anyone who sees the row. Rows added before 30 Dec 2026 got their link once (worker/linkrows.ts);
  so did the four lists that were Nigeria's ready-made rows until then, which were stored as rows by link already.
- **A see-now list.** On their own Accounts page, under Trakt, a person can pick one of their own Trakt lists as their see-now list,
  or make one ("See now", private). Its titles come first in their Watchlist row, in the list's own order, then the rest of their
  watchlist, each title once; shuffling the row shuffles all of it. It is not in their My lists row. Once they start one of its
  titles (two minutes of a film, or of any episode of a show, or a tick), the hub takes it off the list on Trakt, with Trakt sync on,
  and Continue Watching or Next Up carry it from there. Off until they pick one; only with Trakt connected. A free Trakt account
  that is at its list limit is told so, and picks one it has. Reading it costs what that list as a row of its own would.
- **Lists shared with the hub.** A person can share their own Trakt lists, and lists they liked there, from their Accounts page.
  Others add them from Add a row ("Shared by Nora"), read with the sharer's Trakt and under the viewer's content limit. The manager
  can add them to a person's Home, a group's or the hub's, where they reach everyone who follows it. The sharer sees each of their
  lists once: one already in their My lists or Lists I liked is left out of the shared row on their Home. A list no longer
  shared leaves every Home that had it. One renamed or gone on Trakt (deleted, no longer liked, made private) follows Trakt when the
  cron next reads the sharer's lists (`worker/shelf.ts`, followed: a day at most, sooner when a row of it got a 404, which the read
  only notes); a page or an app reading them changes nothing of the hub's.
- **The hub's and a group's Home** show in their daily rows what is going on that is good enough for anyone, with its posters, and
  say each person's own picks may come first.

## Search

- **Understands what was typed.** In the apps' own search: a title even misspelt or with its year, a theme ("zombie films",
  "korean thrillers", "90s", "like Arrival"), a person, a company, a TV network or a streaming service. The hub reads it with TMDB.
- **Their own titles.** What it finds is shown by the person's own AIOMetadata (their posters, their watched ticks), within their
  content limit and Hide unreleased titles. A title named exactly as typed is listed even before it is out.
- **One answer for the same words.** When the hub finds nothing that fits, or takes over two seconds, their AIOMetadata's own
  search answers, every page and suggestion from the same side. A search of under five letters goes straight to it.
- **Suggestions in Odin**, and in any app that searches by suggestions, come from the hub, as AIOMetadata gives none.
- **Where the words go.** To TMDB, and to Wikipedia's suggestions only when TMDB finds nothing. The hub holds them in memory ten
  minutes and writes them nowhere; the site's request log, if kept, does hold them ([Privacy](../../PRIVACY.md)).

## Playing

- **The right file first**, so auto-play can stay on. Versions that are probably another title go below the rest, never out:
  a length far from the title's, a year from another time, another episode's title (of its season), two episodes in one file, a sample.
  AIOStreams apps keep each version's own id (`aiostreams.id`) when the order changes; other apps that play the version under the
  title's id get the two ids exchanged as before. learned:L-VR-02.
- **One version, one id.** Whichever id an app names a version by (its `aiostreams.id`, the Id it was shown, the one the exchange
  gave it, the title's own for the first), the hub turns it to the version's own id as the request comes in, and keeps one record a
  version by that id, for each person and title: what Activity says of it, its length, the subtitle it starts with, the address kept
  for a restart, where it comes from. Filled from their AIOMetadata's answer to the app and from AIOStreams' answer passing through
  on its way there, joined by a hash of the version's address; never a label, a file's name or an address kept. Kept 30 days.
  learned:D-VR-2.
- **The next episode, ready.** In an episode's last two minutes the hub asks AIOStreams for the next episode's versions as the
  person, so when the app asks at the end the answer comes in under a second, inside Nuvio's 3 seconds on a TV, not 4 to 10. The
  next in the season, or the first of the next; none not out yet. Not while paused, past a limit or held by a watch session; once a
  person and episode in 15 minutes. learned:D-AD-7.
- **Another show's files** go down too: a file named for a show whose longer name holds this one's ("Home Before Dark" for
  Dark), and all of an episode's versions under another show's name when their lengths are all wrong.
- **A film's series, and a film still in cinemas.** A version read under another film's shorter name that this one's holds (a
  series' first film offered for a later one) goes down when its length (more than 5% and 6 minutes off) or a year says so too.
  While TMDB lists no release of a film to watch at home, a version that says BluRay, WEB-DL or WEBRip is a fake and goes down; one
  filmed in a cinema stays. For a film out in the last half year the hub asks TMDB for its release dates and its series, kept by hub
  (learned:L-VR-01).
- **A film not out at home offers nothing.** Every Streams setup has AIOStreams' digital release filter on for films: until TMDB
  lists a digital, disc or TV release anywhere, a film of the last year gets no versions at all (episodes and older films are left
  alone; learned:D-VR-1).
- **Lengths judged fairly.** A length doesn't count against a film's other cut, an extended episode, a length the server misread,
  or an episode whose stated running time every version disagrees with while they agree with each other.
- **A first version they can follow.** When its audio is known and not in their languages, and it has no subtitle in theirs,
  the next version that plays as soon and that they can follow takes its place.
- **The original language first.** For a person on Original language (the default) whose audio languages don't include the title's
  own, a first version that names its audio and has none in that language gives its place to the next one that has a track in it,
  that they can follow, that isn't a likely wrong file, and that plays at once too (a library and a cached version may change places
  for this; one to be fetched never comes first), at 720p or better when the first is. So a one-track English dub no longer opens an
  anime ahead of a Japanese or dual-audio release. AIOStreams helps from its side: for these people their Streams setup ranks a file
  whose name says the title's language first ("Original"), then one that says two or more ("Dual Audio", "Multi"), then their own
  languages; My language and The file's default keep their languages first. Each version's audio languages are kept in its record
  (`l`), so a dub that opened can be seen. learned:D-AU-3. A file whose name says it is dubbed (and not also Original, Dual Audio or
  Multi) ranks after every other file at its resolution for these people, in any language, theirs too; never left out, so a dub
  still plays when it is all there is. learned:D-AU-4.
- **Plays through a server restart.** When their AIOMetadata forgets a version (it restarted) or doesn't answer for its stream,
  the app is sent to the address that version had a moment before, kept six hours, sealed, for that person and title.
- **Subtitle languages:** subtitles from OpenSubtitles in their languages only, beside the file's own tracks. A source that failed is
  not shown. A subtitle OpenSubtitles can't give, which its add-on sends as a file with no line (its stamp and its error, on screen two hours),
  reaches the app as a failure
  (404), as Jellyfin answers one, so the app shows no subtitle and the person picks another; it counts in their subtitle counts, and the manager's Sources
  says under Subtitles how many there were in the last 7 days. learned:D-SS-2.
- **SubSource subtitles**, with the hub's SubSource key, under Sources, Subtitles: SubSource's tracks beside OpenSubtitles', in each
  person's subtitle languages (five names at most), shown in the apps as "English (SubSource)" or "English - <release> (SubSource)", or in apps that name a track by its language and title (Strand), "English - SubSource", "English - SubSource 2". Off
  until a key is given; replaced or removed there, and never shown again. SubSource's come after OpenSubtitles' and two of a language at
  most, so the apps' limit of tracks a language never pushes out OpenSubtitles' best match. A Streams server without SubSource leaves it
  out, and the Servers card says so. One key is the whole hub's daily allowance (7,200 lookups on a free key). The add-on's own cue at
  the start of each file (its name, version and a supporter's note) is taken out on the way to the apps; the translator's lines are
  left exactly as they are, and Sources links to the add-on's page for anyone who wants to support it.
- **Which audio plays**, under Playback, Audio: Original language (the default), My language when there is one, or The file's
  default; for a person, a group or the whole hub. Each version of a title starts on that track: the language the title was made in
  (Japanese for most anime), else the file's default; or the first of the person's audio languages the file has, else the original
  language. Versions stay in their order. The subtitle each version starts with then goes by that audio: Japanese audio with "When the
  audio isn't in your language" starts with English subtitles, an English dub starts with none. Some apps keep a choice of their own:
  Strand goes by its own Audio Language only (English, with Anime Audio on Sub, is the closest to Original; learned:D-AU-1). Audio
  that names no language counts as the person's, unless the title's original language is known and isn't theirs: then it counts as
  the original's and gets their subtitles (learned:D-AU-3).
- **When subtitles come on**, under Playback, Subtitles: "When the audio isn't in your language" (the default), Always, Only forced
  lines, Never, or As the file says; for a person, a group or the whole hub. The apps are told it with the person's language, and
  each version of a title starts with the subtitle it calls for. Some apps keep a choice of their own (Players, Subtitles on or off).
  A track's name says what it holds before its flag does: "Full", "Dialogue" or "SDH" is every line, "Signs", "Songs", "Forced" or
  "Foreign parts" only the forced ones, so Always picks the full lines of an anime release that flags them forced. Forced lines come on
  only in the person's subtitle languages, or from a track that names no language: a French "forced" track on an English film stays
  off (learned:D-AU-3). What was chosen for
  each play is kept with it, for finding a fault, and not shown.
- **Skip credits on films.** When their AIOMetadata has no markers for a film, the hub asks IntroDB for its end credits. The
  server's own markers always win, and shows are left to it.
- **Playback settings**, under Playback: Quality (Data saver, Balanced, Best), Largest file, Audio languages, Instant streams
  first, How long to look, Audio, Subtitles, Subtitle languages, Hide episode spoilers, Hide unreleased titles, Posters (Better Posters, an age rating).
  Quality as AIOStreams holds it (native.ts QUALITY; learned:D-QL-1): each keeps files in a bitrate band per resolution under a size
  cap (Data saver 3 GB a film and 1.5 GB an episode, Balanced 15 GB and 6 GB, Best only the person's Largest file). Data saver lists
  any resolution, 4K first, by size; Balanced lists 1080p, 1440p, then 4K (films 1 to 12 Mbps, episodes 0.8 to 10), then 720p; Best
  4K first. Data saver and Balanced leave out AIOStreams' `DV Only` files (Dolby Vision with no HDR to fall back on). How long to look
  on Balanced stops early at five instant files among the resolutions the quality lists first: 1080p and 1440p on Balanced, those and
  4K on the others.
- **Skip buttons** for intros, recaps and credits where marked: one switch for the whole hub, under the hub's Playback.
- **Stream labels**, under Sources: Standard, Full or Compact, each shown with example streams, or Custom on the hub or a group.
  Standard and Compact start with how soon it plays (⚡ ⏳ ☁️) and the picture (🔥 4K to 💩 below 720p).
- **Custom sources by manifest URL**, named by the manifest's `name` and described by its `description` (`POST /api/addon-name`, the link in its body, fetches both server-side so a page CSP or a host without CORS does not break it, including Pithos), falling back to the host only if it cannot be read. The row shows the description in place of "Added by link.", including sources saved before descriptions, which fetch theirs once on the Sources page; Remove is only offered under the hub. The page asks `POST /api/addon-name` with the link in the body (GET `?url=` stays for an older page): an install link can hold the addon's setup and keys, and an address asked for is logged with the request. A source whose manifest says `behaviorHints.configurable: true` offers **Configure** under the hub (learned:D-AD-1): it opens the install link with `/configure` in place of `/manifest.json` in a new tab, and a field right there ("Change its setup on the page that opened, then paste the new link it gives you here.", its placeholder naming only the link's host) takes the new link, checked as an added one is (an https manifest.json, its manifest read for name and description), then the source keeps its place and who has it on, with a toast ("Tuned Streams link replaced"). The link itself is never shown. Each custom source on for someone is checked every 15 minutes (learned:D-AD-2; worker/addons.ts, sharing each cron run, three sources a run at most, side by side): its manifest (8 seconds to answer), then its streams (15 seconds, as AIOStreams and the apps give a source; owner, 29 Dec) for The Shawshank Redemption (tt0111161; Breaking Bad's first episode for a source that serves only shows; the manifest alone for one that takes no IMDb ids). Two problem checks in a row (no answer, an error status, not JSON; or no playable stream where its last good answer had some) put one line on its row for the manager ("Not finding streams since 2:10 AM. It says: “…”", "Not answering since 2:10 AM"), the same under Status, Needs a look, by its name, and one notification of its own kind; working again for two checks in a row (owner, 29 Dec), the line goes with nothing sent. One good check while it has trouble keeps the line and its time and sends nothing; a problem check between starts the count again. Members never see it; the link is never stored with it, logged or sent (only a 16-character hash of it, to see a new one). Its own Background work row, Checking stream sources. A member's state carries no source's link at all (learned:D-AD-3): each by its id, name, note and flags.
- **What each stream source did**, under Hub, Sources (learned:D-AD-4, D-AD-5): over the list, one bar of the hub's plays by
  source (its plays ÷ every play a source found), each part as wide as its share in its source's own colour (by its place in the hub's
  list; a ninth on, and a source no longer listed, are one grey "Other"), the most first, and a legend under it of each name and share
  ("Torrentio 45%"), wrapping on a phone; the bar says the same to a screen reader. Each source's name carries its colour. Under its
  description, one sentence: "Played 38 times, 45% of plays. 9 of them nothing else had." (the second only when some), "Never played.
  It had streams on 230 of 412 lookups, but every play came from another source.", "No streams on any of 148 lookups.", "No lookups
  counted yet.", or, switched off, "Off, so nothing is counted for it." ("Off now. Played once while it was on, 1% of plays." when it
  played in the window). A warning line in amber only when it failed ("Failed on 3 of 412 lookups · no answer in time on at least 2"),
  or when a play left one of its versions for another in the same sitting ("· switched away from 3 times, 2 before it played", or
  alone; before it played: the app never moved on from where it began; learned:D-VR-3).
  Most plays first, those off last, the order kept while the page is open. Had streams: lookups of a title's versions, while it was on
  for whoever looked, where AIOStreams' answer held a version of it; failed: an error stream naming it in that answer, or its own
  trouble message (a stream with no file, only a page to open, as Pithos sends when it can't reach Proteus); no answer in
  time: one whose error says it timed out (absence is never counted: Balanced and Fast stop waiting once they have enough). Counted as
  each lookup passes through the hub (worker/streams.ts, SOURCE_COUNTS: source_counts, by hub, day and source, 35 days; the same person's lookup of the same title
  again within a few seconds once, by its best, a had that came only on the app's own second lookup counted under `retried` too;
  a lookup the person makes later counts on its own), plays from
  the version record and what Activity keeps of each play (worker/found.ts), read once as the manager's Sources opens (GET
  /api/sources, the manager's alone). One line under the list says the window: "Counted for everyone in the hub in the last 30 days.",
  "… since 25 Dec.", or "Counted for everyone in the hub: plays since 25 Dec, lookups since 28 Dec." while the two differ. The built-in
  sources say what they are in a plain line ("What is already saved in the debrid account."; "Torrent sources, played through
  TorBox.", by the debrid account in use there; with none connected there, that they play once one is: learned:D-AD-6); a source added
  by link keeps its manifest's description.
- **Play reports kept going.** When the person's server fails or is slow to take an app's report (started, playing, stopped),
  the hub answers as Jellyfin would and sends it once more two seconds later, so the app goes on reporting.
- **AIO Sleeve, a look for the AIOStreams apps.** Every server info answer the hub gives (`/System/Info/Public`, before sign-in and after,
  a circle's gate token included, and `/System/Info`) carries one stylesheet as `aiostreams.css`: `worker/sleeve.css`, a pinned release of
  AIO Sleeve (github.com/miraclx/aio-sleeve, brought in by `npm run sleeve:pull <tag>`), minified, led by its version and a tag made from its
  content (`/*aio-sleeve v1.0.0 <8 hex>*/`; the tag is also the answer's `x-hub-sleeve` header). The app applies it under the
  person's own Custom CSS while "Use this server's CSS" is on (the default); every rule starts with the app's TV root, so only its TV
  layout wears it. Added last, after the step that drops strings naming their server and after the public answer is kept, so the
  kept copy never holds a stale sheet; their server's own CSS stays, before ours; a stock Jellyfin answer (no `aiostreams` object) is
  left as it is. Which sheet is the hub's choice under Hub, General (Sleeve, `PUT /api/hub/sleeve`, the manager's): AIO Sleeve with nothing kept;
  Off, none; or a stylesheet from an https address, fetched as it is saved and on Fetch again (to 100 KB, text/css or text/plain, 10 s,
  no redirects, nothing loaded from outside it: no @import, no url() but data:, learned:D-TV-4), its copy kept by hub (rows_cache `sleeve-css`) and led by `/*hub-css <8 hex>*/`; a fetch again that fails keeps the copy
  and says so; never fetched as apps ask (worker/sleeve.ts, sheetOf; worker/api.ts, setSleeve). learned:L-TV-01, D-TV-1, D-TV-3, D-TV-4, D-TV-6.
  A sleeve is its sheet plus the few app settings that finish the look (learned:D-TV-7): AIO Sleeve's are `worker/sleeve.json`, pinned
  from the same tag as the sheet; an address may be a `sleeve.json`'s (to 10 KB: `name`, `version`, `sheet`, a path beside it on the
  same host, and `settings` by the app's own names with plain values) or a bare stylesheet's. One reading of the file
  (`worker/sleevefile.ts`), the pull's and the save's, against the map of what a sleeve may set (`worker/sleeve-settings.json`:
  aio-sleeve's `settings.json`, pinned from that same tag, each setting with its place, name and values in the app's own words; the
  hub keeps no list of its own): only the settings on the map are taken, each checked against what the app takes
  (a switch, one of its options, a percentage on its steps) and kept as the app keeps it; one off the map is left out and named
  in the save's answer (`left`); a bad value refuses the save. They go out in the hub's everyone document, built as it is asked for:
  the chosen sleeve's, then the hub's own two (`autoPlayFirst`, trailer sound off), then an AIOStreams server's own everyone document
  (`worker/appdefaults.ts`, everyoneDoc). Off has none, and neither has a bare stylesheet.
- **Where to watch.** Their Connect page recommends apps per platform with links, four rows so the card is two by two (Apple TV, iPhone, iPad and Mac: Odin, Strand, then the AIOStreams app and Nuvio; Android TV and Android: the AIOStreams app, Nuvio, Strand; Samsung and LG TVs: the AIOStreams app, Nuvio), and a **Watch in a browser** button opens a web player (`WEB_PLAYER`; `off` hides it).
- **Profile pictures.** User DTOs carry a deterministic `PrimaryImageTag` (and `/AIOStreams/Users` an `avatar` URL); the hub serves a generated 256px PNG monogram with a subtle deterministic name pattern at `/Users/{id}/Images/Primary`, `/Users/{id}/Images/Primary/{n}` and `/UserImage?userId=…` (also `/Users/Me/Images/Primary` with a token; circle placeholders use `circle-<id>`), so Odin, AIOStreams and other Jellyfin apps show profile pictures. The site draws the same PNG bytes in the browser from the shared generator (`src/avatar.ts`) for its fallback avatar, so the page, the preview and the apps match without another request. A person can instead choose a remote `https://` picture URL (no bundled artwork, no legacy preset IDs or `/avatars/*` redirects; stale values render the generated monogram); the manager can set or clear another person's picture too. The site reads packs from the hub's avatar sources (learned:D-PX-2): an ordered list of https `packs.json` manifests, up to 10, kept as `avatarSources` (a hub with none kept has the default gallery alone: 69 DiceBear styles x 12 seeds, 22 animated DiceBear SVG styles x 12 seeds, 8 Brand packs and Nuvio, about 610 KB). `GET /api/avatars/sources` gives the list to anyone signed in; `GET /api/avatars?url=` proxies one manifest as it came, to 4 MB (by Content-Length or by counting, 502 past it) with a 10 s timeout and no redirects, for an address on the list, or any for the manager (to check before adding); with neither, the first source, for a page older than the list. The page fetches every source at once, reads each (`readManifest`: not JSON, no `packs` list or no usable pack is no manifest; a malformed pack or picture is left out) and merges them in list order (`mergePacks`: a pack id seen earlier is left out), labelling each pack with its manifest's top-level `name`, else its host, when more than one source was read. A source that fails is left out and named in one line; with none read the sheet offers Try again; with an empty list it offers Link alone. Under Hub General each source is named the same way, its manifest's `name`, else its host, the default gallery too (read through the same route when the page shows the list, once a page load; the preview reads nothing and names each by its host); it is moved by its grip (a pointer, a finger, or the keyboard: Space, the arrows, Space) with no up or down buttons, and removed with Remove, each with Undo; + Add a pack source (the shared add, learned:D-UI-6) reads the address first and says how many packs it holds, or in the form why it can't add it; and the reset beside the heading (`Changed · reset`, there only while the list is not the default gallery alone, as any hub setting's) goes back to it; each saved at once; the gallery link opens the gallery's page, never its manifest. The picker shows multi-pack sources as pack cards with 4 preview avatars in a mosaic (6 in the gallery), with a pack’s `creditUrl` linked from its details; one preview above the packs shows the picture to be used: a picture tapped in a grid fills it, and so does `Choose for me`, which rolls one from the current scope (open pack, search matches or chosen source), again on each press; it shows the picture, its name and its pack, with `Cancel` and `Use this picture`, stays while the person browses on, and nothing is saved until `Use this picture` (learned:D-PX-3); opening a card shows that pack’s full grid with Back to packs, while search returns flat matching results across all packs; single-pack sources keep category chips including All, and all avatar images are cover-cropped.
- **What they are called.** A person can set a display name (`PUT /api/people/:id/alias`), and it is what they are called: other members see it, and so do the apps. The manager sees the name they gave them qualified with it (`Name (chosen)`). A name already used by someone in a circle they share is refused ("Someone in Den is called Bram already. Pick another name, so the two can be told apart."), theirs or one the manager gives; anyone outside their circles may have it. Coming into a circle where someone goes by their name (by its code, link or an invitation,
  or put there by whoever runs the hub) is refused the same way. learned:D-PE-17.

## History and tracking

- **Activity** shows what was watched: how far in, which parts were played, on which device and roughly where, and which
  version played and where it came from ("1080p · 12.4 GB · Torrentio": the addon that found it, else the service that served it,
  as AIOStreams names them; learned:D-VR-2), quietly beside the device, where the app said. That line is how it is now. A play something
  changed in (another network or place, another version: learned:D-VR-3) says each moment it did on a line under it, in the order
  they happened, led by where in the title it was and saying only what differed ("3:05 Spectranet → MTN Nigeria", "12:40 1080p →
  720p, after 9 min on the 1080p"), with a small dot under its bar where each was (learned:D-AC-8). Also downloads
  ("download stopped at about 40%"), plays an app never reported ("watched about 37 min", from how long its file was read),
  plays an app went on with after it last sent their progress ("kept playing about 45 min without sending progress", from the first
  read after that to the last; "· marked as watched" too when the app ticked it, which is its finish), watchlist adds, drops and clears
  made in the apps. A title is finished from 80% of its listed length, as Trakt and MDBList count a watch (learned:D-MK-1); a sitting
  the app ticked as watched always shows, however short. It opens on the last week; scrolling to the end loads the week before,
  back to the earliest note kept (it says since when). Its Show control picks any groups and people at once (Everyone with
  none picked): a search, then the groups, then the people (under their group's name, once there is more than one group), each
  with a tick box. A picked group is whoever is in it now; its
  people show ticked and greyed while it is picked, so to see only some of a group, unpick it and pick them. The picks show as
  chips ("Family ×", "Priya ×", then + Add and Clear; "2 picked" on a phone) and stay in the address. Notes go after half a year.
  While something on it is playing and the page is in view, it brings itself up to date every minute (learned:D-AC-4).
- **Who can be picked.** For a watch session and for Watched with alike: everyone sharing a circle with the person, always, and anyone
  else in the hub who turned on "Let anyone in the hub find me" under You (each person's own, off to start with; whoever had the old
  "Let people invite me to watch together" on has it on). Their manager sees it on their Settings ("Anyone in the hub can find them ·
  On" or "Off") and can't change it. A member's name reaches another member's page only for someone they can pick; each is listed with
  their picture and, under their name, the circles shared or "Anyone in the hub can find them" (never a TV's name). Nobody to pick:
  "Nobody to pick yet. People in your circles show here, and so does anyone who lets the whole hub find them." Turned off, invites
  still waiting from people outside their circles are answered Not now. learned:D-PE-16.
- **Watch together.** Starting or joining needs no switch. Someone picks people they can pick
  in the same control as Activity's Show (chips, a search, pictures; whom they asked last time already picked) and
  presses Start. Each is asked on their devices ("Nora wants to watch together. Join?"), and a tap opens their page with Join and Not
  now; on Android and computers the notification has Join and Not now too, which answer that invite from there (Join says "You joined
  Nora’s watch session", "What Nora plays now counts for you too."; Not now closes quietly; when it can't be done, as signed out there or the watch session over, the page opens; an
  iPhone shows no buttons, so a tap opens the page there); the starter hears "Theo joined." While it runs, a slim bar on every page of theirs says "Watching with Theo" with Leave (the starter:
  End). The first play started in it counts for everyone who joined, whatever it is and whoever presses play, titles changing as they
  go (a play already going when someone joins takes nothing until a play is started): their
  history here (with the same times, on the device it played on), their own server's resume point and watched marks (so their Continue
  Watching and Next Up move), and their Trakt with their sync on. One play at a time: while it plays (paused too, however long),
  someone in the watch session who picks another title gets one version only, named for who leads it ("Theo is leading your watch
  session." and "Leave the session to play something else.", or "Your other screen is leading ..." for a device of their own), which
  plays a 3 second clip saying another screen is playing (the same title, the show's next episode and the screen playing it go on; a screen is
  the device's sign-in, so two of someone's devices with the same name are two screens). Only a play leads: a title's page that is
  only open holds nothing, even when its app asks for its versions as the page loads (Odin does, and again while it stays open), so
  two people picking titles at once both get their own versions and the first to press play leads. A pause
  holds it on every app, the ones that say nothing more while paused too, until that screen stops or the watch session ends. A stop
  lets go at once: whoever presses play next has it (as does a play last heard playing and not heard from for 5 minutes, the app
  gone), and everyone else, the screen that had it too, is held for other titles. The screen that just stopped carrying on within a
  minute (a seek, or the next episode starting) is never held: it keeps the watch session if nobody else's play took it meanwhile,
  else it plays on for that person alone. Moving a title to another of your own screens carries it over at once, telling nobody. Nothing is held once the watch session ends (by itself after
  45 minutes with nothing moving too). Pressing play on it also tells them on their devices, at most every ten minutes: "Watch
  Together", "Theo is leading your watch session. Leave the session to play something else." (the version's own words), which opens their
  page; on Android and computers it has a Leave button that leaves from there (an iPhone
  shows no buttons; a tap opens the page). Opening a title's page tells nothing. Someone playing
  something on their own screen (the same title, or another their app played anyway) has only their own in their history while it
  plays; once theirs stops, the watch session's play counts for them again, carrying on their own of the same title as one. Someone who joins late gets it from the start.
  A title someone's content limit doesn't let through isn't counted for them, and the starter is told once per title ("Late Show
  won’t count for Theo: it’s over their content limit."). It ends when the
  starter ends it, after 45 minutes with nothing playing in it, after 8 hours, or as soon as only the starter is left in it; Leave
  ends it for one. Someone leaving is told to the starter ("Theo left."), and the starter ending it to everyone else in it ("Nora ended
  the watch session."); an end by itself says nothing. An Activity entry names exactly who was there for that stretch: when someone
  leaves or the watch session ends, every entry of it closes then, and a play that goes on is a new entry, from where the last one
  ended, with whoever is still in it (or nobody, once it is over); the one who left has their entry end there. What was still
  playing for them as a copy is stopped at once on their own server and their Trakt, where it had got to, as a play gone quiet is
  half an hour on: the one who left, theirs (and everyone's copy of their play, which no longer counts); the watch session ending,
  everyone's (one over by itself, when it is next looked at). Nothing is marked watched by it, the one who played it plays on, and a
  play of someone's own on their own screen is never touched. Joining late splits
  nothing: their name is simply on the entry. One at a time each: an invite
  while in one says "Join Nora instead?". On Activity a shared play is one line on everyone's: "Nora +1" is one button, the names in its
  tooltip, and pressed, a small menu of everyone in it, each a link to their Activity (its ⋯ is the place and quality alone). On
  someone's own, their line says "with Nora" (a link to Nora's Activity on the manager's view); Not me, in its ⋯, takes a play counted for
  them off their history here and off their Trakt, and puts their own server back: the watched mark it set goes (not on a rewatch: a
  title watched before keeps it), and where it was left goes back to where it was before (their MDBList follows their server); on an
  entry split as above, that entry alone. When the play that counts changes hands or title, everyone else in it is told whose it is
  ("Theo is playing Blade Runner.", an episode as "Theo is playing Late Show S1 E3."; never for a pause, a seek or the next episode;
  every real switch, each told as it happens), and whoever it became is told they lead it ("You’re leading your
  watch session with Nora and Theo."; not when their own screen just moves to another title). learned:D-WT-1.
- **Watched with.** On their own Activity entry that they finished or that an app marked watched, the ⋯ has "Watched with…" (once
  there is someone to pick): a sheet, "Who watched it with you?", with the people they can pick. Each person picked is asked on their
  devices, a notification of its own kind ("Someone says you watched with them", on to start with): "Watched With Ada", "Ada says you
  watched Dune: Part Two with them yesterday.", with "Yes, I did" and "No, I didn't" (answered by the name and title it says), and the
  same at the top of their Needs a look. Episodes ticked in one go (a season ticked whole, or ticks each within 10 minutes of the last)
  are one entry: one ask, said as "Severance, Season 1" (or "Seasons 1 and 2"), and a yes copies every episode. Nothing is written for them until they say yes; then the entry is copied for them as for a
  late joiner of a watch session (their history with the same times and device, their own server's watched mark, their Trakt with
  their sync on, their picks). The asker's line says "waiting on Ben" while an ask waits, and afterwards names only those who said yes;
  a No, an ask gone after 7 days, or someone over their content limit is simply never named. A profile nobody uses as their own (a TV's
  guest) is added at once, and the asker can untick it; the manager has Not me on it. One ask a person an entry, No is final, at most
  5 waiting from one person to another; an ask still waiting can be unticked; a copy someone said yes to is theirs, and only their Not
  me removes it. learned:D-WT-2.
- **The last screen you used wins.** Someone who leaves a player paused on one device and goes on on another has the title follow
  what they did last: the paused player, still open and only saying so, never sends their Continue Watching, Trakt or their own server
  back to where it sits, and its stop goes no further than its own entry on Activity. Pressing play, pausing again or seeking there
  takes the title back to it. With one device nothing changes. learned:D-PB-1.
- **Downloads and unreported plays shape suggestions**, never marked watched: they seed daily rows and Recommended, and nothing
  downloaded or played without a report is marked watched or sent to Trakt or MDBList.
- **Connect** Trakt or MDBList, on the Accounts page, and the hub only reads: it fills their rows and sends nothing.
  (Trakt is offered only where the copy has its own Trakt app, `TRAKT_CLIENT_ID`.)
- **Sync** is three switches, each off until the person turns it on: Trakt sync, MDBList sync, and Sync my watchlist too
  (their Trakt watchlist shows as saved in their apps).
- **What syncs.** Watch, mark watched or unwatched, save or un-save, drop or un-drop a show, or clear Continue Watching in any
  app, and each account whose sync is on gets it. A tick reaches Trakt only once their own server has taken it.
- **Copying their watch history.** Turning a sync on, or a server move, brings every connected place level once, in the
  background, with a bar on their page. It only adds. Earlier plays go to Trakt only if they say Add them, and only the ones
  still ticked in the list: one they untick is left off Trakt for good and never offered again. With every one unticked, the button
  is Leave these off: all of them left off for good, nothing sent. An episode with no date of its own goes to Trakt dated by its
  airing; a film with none, a little over two weeks before this began. An episode numbered one way at one place and another way at
  the other (Cunk on Earth: its own show's season 1 at TMDB and MDBList, season 2 of "Cunk on..." at Trakt) is the same episode by
  the ids both give it, so what one has is never offered or sent to the other again.
- **From Trakt**, with Trakt sync on: what they watch in other Trakt apps reaches their apps within about 20 minutes while they
  are using them or something of theirs changed lately, and within about an hour otherwise.
- **A deleted play stays deleted.** The hub remembers what it sent where, and never sends it again.
- **Changes on Trakt's or MDBList's own site.** A show dropped on Trakt, and, with both syncs on, a title saved or a show
  dropped on MDBList, reach the other side. Only where the copy sets `LIST_MOVES` to `send`; otherwise nothing crosses.
- **Not followed, on purpose:** removals made on Trakt's own site (an un-watch, an un-drop). Finding them would mean reading whole
  histories again and again, and one short read would look like a mass un-watching.
- **A late finish keeps its time.** A finished watch that couldn't reach Trakt for over two minutes (Trakt down, or asking the hub to
  wait) is added to their Trakt history dated when it ended. If an earlier try may have got through anyway, the hub first reads their
  Trakt history for that title once, and adds it only if it isn't there, so it is never on Trakt twice (learned:L-TR-03;
  [Privacy](../../PRIVACY.md), Trakt).
- **Trakt's wait.** When Trakt asks the hub to wait, nothing goes to Trakt from the whole site until it ends, as a call during the
  wait makes it longer. What anyone does meanwhile waits and goes in order. Their page and Background work say until when.
- **Kind to Trakt.** A person's changes go a second apart, alike ones together in one call, so a burst of ticks or hearts in an
  app is never turned away. The Sync line says how many are waiting and when they go; Show them lists them.
- **What was synced** and **What sync does**, at the foot of Accounts, list what crossed and say plainly what crosses from each
  site and what stays there. [Privacy](../../PRIVACY.md) has every detail.
- **Bring your history** (learned:D-HI-1; worker/brought.ts, src/bring.tsx). A card on Accounts ("Bring your history", then the
  latest one's source, day and counts, with Bring more) and a first-day step on Home ("Bring what you’ve watched", until something
  is brought or Not now, kept on that browser). The flow replaces the tab: Where from (Stremio, AIOStreams, AIOMetadata, Trakt's
  export, Letterboxd, a list as CSV or JSON), Your history, Check, Bring, then done. Stremio is read by the page from Stremio with
  the person's email and password (sent to Stremio alone; every Stremio session opened is signed out once the library is read),
  each profile chosen, a PIN asked where one is set, and sent on as one library file; a file is chosen or dropped, with each
  source's own steps. The hub sends the file as it came to their own AIOMetadata setup's import (4.3 or later: the card shows
  only then), first to look (counts by kind, already-here count, what couldn't be matched and why, films whose name and year fit
  more than one to pick), then with Bring it over to import. Each profile in the file is theirs (Me) or left out, the hub making
  the map itself, all into their setup's main profile; two or more asks once. A switch for each kind: watched and where they
  stopped together, the watchlist, ratings, shows stopped. Progress shows while the page is open; closed, it carries on there.
  Refusals in place: a newer file, too big (32 MB, their setup's own limit), not readable ("Check it’s the one from step 3"),
  nothing new, nothing matched, one already running, can't reach. Once it is done there their history is read once: the titles
  watched there that the hub knew no other way are kept by hub and person (rows_cache `brought`) and left out of suggestions
  like Trakt's watched (seen.ts), the read is kept as their history copy, and Home is marked changed. The page reads it back as it
  waits; a page closed first is read back by a run within minutes (Background work: History brought in, shown once anyone has
  brought something: when last, and how many wait). Never sent to Trakt or MDBList, never on Activity or the year. The person
  only, or their manager until they join; after that the manager's Accounts says only "Nora brings their own history from other
  apps, from their page." No undo in the first version: a title brought by mistake is marked unwatched in an app.

## Your year

- **Your 2026.** Each person's year in review (learned:D-YR-1). Worked out by the hub from 19 Dec to 31 Jan (worker/year.ts, Background
  work's "Year in review"), one person a run, once a day each, and once more after the year ends, then kept as it was until the end of
  January. With Trakt connected to the hub it is the whole year: their Trakt history from 1 January (`/sync/history`, two pages of 100 a
  run, each play's length with it), read once and topped up from where it ended, merged with the hub's own record, which is richer
  (how long a play really ran, who it was with, downloads): a Trakt play the hub saw finished too (the same title, season and episode,
  within 12 hours) counts once, as the hub's. Without Trakt it covers only since they joined, and says so ("Since you joined in
  November"); someone who joined before the hub's own record began (17 Nov 2026) gets "Since 17 Nov, when the hub began keeping track".
- **On their page.** A section on Activity, above what they watched lately, from 26 Dec to 31 Jan: "Your 2026" on their own page,
  "Their 2026" on their manager's view of it. Never to another member (worker/api.ts, `people/<id>/year`, 403). A line on what it covers,
  then one fact a line, only those there is something behind: hours watched, films and episodes seen to the end and of how many shows,
  the top title, the biggest month, the biggest binge (3 episodes of a show or more in a day), the longest run of days in a row (3 or
  more), the latest night (still watching after midnight, before 5 AM, in the hub's time), who they watched together with most (people
  of the hub, named as they are now), the first and the latest (last, once the year is over) and how many titles they downloaded. Then
  the ten titles that made the year, each with why: binged (4 episodes or more in a day), kept coming back (a film seen twice or more,
  a show across three months or more), seen to the end (a film), or watched most. The order: hours watched, a film seen to the end
  (and again), a binge, and coming back.
- **On their Home.** From the daily pick of 26 Dec to that of 10 Jan, the ten titles fill their first daily row place, named "Your
  2026", held as a kept pick is (worker/foryou.ts, stayOf): it never competes on score, the other places are picked as usual. A place
  they kept a pick in keeps it, and the year takes the next. Only for a real year: 10 hours or more, or 10 different titles or more
  (src/data.ts, YEAR_ENOUGH). Someone with no daily row place on their Home gets no row. Sent as a row the hub serves,
  `history_review_<year>`, films and shows together, its id saying history so AIOMetadata hides nothing they watched from it, under any
  content limit (filtered there, as every row the hub serves). Its sheet says what it is, and **Take it off Home** leaves it out until
  they bring it back (as a title left out for good is, under Kinds of pick).
- **One notification.** "Your 2026 Is Ready", its line the first fact of their year ("You watched for 212 hours this year."), on
  26 Dec from 7 PM to midnight in the hub's time, once a person, only for a real year, only to the devices where they turned
  notifications on and left **Your year in review** on, never while they are paused or after they left. Opens their Activity.
- **A film you saved is out.** (learned:D-NT-3) "<title> Is Now Available", once a film, to a person whose watchlist film wasn't out
  at home when the hub first saw it and now has a version in their own streams (worker/available.ts): its day by AIOStreams' release
  filter (D-VR-1), one look-up a day from then, for 60 days at most. Only to devices with **A film you saved is out** on. Opens their page.
- **The hub's time.** Its manager's browser's time zone, as the page says it when the manager loads the site (src/live.ts,
  `x-time-zone`; checked as a real IANA zone), kept by hub when it moves; never where the request seems to come from, which is wrong
  behind a VPN. None known: UTC. The notification's evening and the latest night go by it.

## People and limits

![Activity: who is watching what, and which parts were played](../images/activity.png)

- **Invites.** Add a person, then send them a link or a code to scan. They choose their own password. To set a page up for a
  child or a shared TV, Open link on their Invite card and choose it yourself. A link that went somewhere it shouldn't is replaced
  with New link, on the same card: the old one stops working at once, and their password and sign-ins stay.
- **Groups.** Family, Friends, anything. Settings and Home rows pass from the hub to a group to a person, and each level can
  change anything for itself. A person or a group can be copied with Make a copy. A hub has no set number of people. Every list
  of people (People, Activity's Show, Watch with, Start from, a TV's Sign this TV in as…, Advanced's setups, Needs a look) has
  the one order: the groups as the manager put them with Reorder groups, and people A to Z by name within each (learned:D-PE-6).
- **Ids and addresses** (learned:D-PE-14). A new person's or circle's id is a short code, as a hub's is: 6 characters with no
  look-alikes, unique in the hub (`worker/keys.ts`, `newKey`, via `worker/util.ts`), and so is a group's. Ids from before, made from
  names, were moved to codes once on 26 Dec 2026 (learned:D-PE-15). A person's page and a group's are at their id (`#/person/<id>`, `#/group/<id>`), so a rename never moves them and no
  address shows a name; one that is no one's says so plainly.
- **Signing in.** Phones and laptops: the hub address, their login and an app password, on their Connect page. A login is made clean from their name when it is made (`loginOf`: lower case, apostrophes dropped, accents plain, any other run one dash, 30 at most), and sign-in forgives only capitals and spaces around it (learned:D-PE-18). TVs: Quick Connect,
  a six-digit code they approve on the site. The site: their password, or a passkey (fingerprint, face, screen lock).
- **Circles.** A hub person can create a user-owned set of people with its own app login (`circle-` and its name's login), managed from their
  own **Connect** tab. Its gate token lists only its active members in their stored order (`circle_members.position`), never the hub’s
  roster; `/Users/Public` stays empty. Each member can have an optional profile PIN (at least 4 digits, hashed, set or removed by
  that person or the manager) asked when picked or switched inside a circle; the manager sees only whether one is set. The owner, and the manager for every circle, invites by link/QR or a reusable 6-character join code (`GET/POST
  /api/circles/:id/link`; a circle gets its first link and code when it is made; `GET` returns the live ones and the code's `expires`, and makes or replaces nothing (with none, empty until a `POST`), `POST /api/circles/:id/code` or
  `POST /api/circles/:id/link` replaces it; entering it on Connect at `POST /api/circles/code` joins directly), or by choosing a person to
  invite (pending invitation on that person’s page; can be declined or canceled), removes members (adding someone directly, with no
  invitation, is the hub manager’s alone: learned:D-PE-8), reorders members
  (`POST /api/circles/:id/order`), rotates the password (username stays, gates and circle devices are revoked), renames, leaves or deletes.
  Its username follows its name (learned:D-PE-14): a rename (`PUT /api/circles/:id`, answering the new `username`) makes it `circle-`
  and the new name, unique among the hub's circles and people (with a short code after it where that is taken), and the old one
  stops signing a TV in at once. TVs signed in keep their tokens.
  When a member leaves or is removed their circle device rows become 30-day picker gates instead of being deleted, so the affected device
  keeps roster/picker answers (`/AIOStreams/Users`, `/AIOStreams/Token`, `/Users/Me` and empty GETs/204 writes) and stays in the circle
  picker instead of signing out, while other members' devices and gates are untouched. A member's own sign-outs (Sign out on a device,
  `POST /api/people/:id/signout`, a new app password, leaving the hub) do the same to a circle TV on them now, and leave one on anyone
  else (learned:D-PE-11); whoever manages a circle switches the profile on one of its TVs the same way (Switch profile: it goes to choosing
  who's watching, still signed in to the circle, nobody told) (`POST /api/circles/:id/picker/:ref`; 403 for a member, 409 at the picker already), or signs one out of it
  altogether (`DELETE /api/circles/:id/tvs/:ref`), and Rotate signs out them all. A TV keeps its handle (`ref`) from its first sign-in to the circle on, through every wait at the picker
  (`circle_gates.ref`). When the last manager of a circle a member made is removed from the hub, it passes to the member in it longest
  (earliest `joined`), who is told; one the hub made (`#hub`) is never handed down and needs no manager of its own (learned:D-PE-12). The last
  member leaving deletes a member's circle; a hub's stays. Wrong profile PINs wait longer each time after five free ones (1, 5, 15, then
  60 minutes), counted by profile and circle across its TVs, cleared by the right PIN, a day with none, a new PIN, or Clear it on their
  Connect or whoever runs the hub's (`DELETE /api/people/:id/pin-tries/:circle`; the circle's `pinWaits` in the state); never a lock, and
  told once at the 9th (learned:D-PE-9). Each member's Connect lists the circle's TVs (the circle's `tvs` in the state) under Where
  they're signed in, after their own apps, under "<circle>’s login", as on them now (with Switch profile: learned:D-UI-3), last on them (`circle_seen`, with a quiet "Wasn’t you? Set a PIN" or "Change your PIN"
  link to their PIN) or not yet, never who else (learned:D-PE-10). The circle's card shows whoever manages it, and whoever runs the hub,
  who each TV is on now by their chosen name (`on` and `onName` in its `tvs`) or that it waits at the picker. Members
  see the circle’s credentials from **Connect** later; each login/Quick Connect block is per login and per circle (no circle dropdown).
  Quick Connect for a circle approves one profile in it (`POST /api/people/:id/quick` with the circle): no profile PIN is asked because
  the site session authenticated the approver; the resulting person token carries the circle so switching inside it stays within its roster. The manager can make circles they run (`owner` `#hub`, no person owner), manage every circle at will, and reorder
  circles for every Connect page (`PUT /api/circle-order`). Circles are independent of groups and never proxy upstream
  `/AIOStreams/Token` or expose upstream ids/secrets.
- **Signed in on.** Under You for a person, and on the manager's own account: every sign-in to the site still on, as its browser and device ("Safari on iPhone · Home Screen app", "Chrome on Mac"), when it was last used ("Last used
  today", "3 days ago") and whether notifications are on there. Sign out on one ends it (and its notifications),
  after asking; Sign out everywhere else ends the rest. This device says so and is signed out with the page's own button. A person's
  sign-ins are theirs alone: their manager sees on their Settings only on how many devices they have notifications on ("Notifications
  · On 2 devices", or "Off"), never where they are signed in. A sign-in lasts 30 days from its last use, so one in use never ends by
  itself (learned:D-PE-2).
- **Their page is theirs.** A person's page asks for their own password or passkey, the manager's browser included, unless it was
  given in that browser already: a browser that holds their sign-in (made with it, beside the manager's or as the browser's own) opens
  their link straight in, in a new tab too. The manager's sign-in alone never opens it (learned:D-PE-3). Once they have joined, only
  they connect or disconnect their accounts and turn their syncs on.
- **Forgotten password.** The manager can reset a person's password (and passkeys) from their Settings. Reset makes a new invite
  link, which they choose a new password through; the old link stops working, so nobody else who has it can choose one.
- **Passkeys** sign in only once per challenge, and one whose device's count of signatures goes back is refused as a possible
  copy (sign in with the password, then add it again). Ten at most for each person and for the manager.
- **Connect.** Three sections, each headed as a Hub tab's are (a heading and a lead line), in this order. **Getting into the apps**:
  their app login, each item two short rows on every screen (the label small on top, the value with its Copy, or Show and Copy, on one
  row below; the server address wraps only before "/h/", after "https://" or before a dot of the host: Address), then the note under it
  with **Rotate the password** as a link (the same confirm; a circle's sheet has its Rotate the same way, for whoever manages it),
  Quick Connect, Where to watch (folded shut until opened), and on their own page the two docs links. **Your circles** ("Ada’s
  circles"): each circle's card (Open shows its sheet) with, under its people, its TVs on a quieter inset under the caption
  "Devices signed in with its login", each a compact row (an icon for its kind, deviceKind, the name in regular weight, and on the same line how it stands for
  them, learned:D-PE-10): "On you now", "Last on you 20 hours ago" (with "Wasn’t you? Set
  a PIN" on their own page) or "Not on you yet". One on them offers **Switch profile** ("Switch profile on Den TV?", "It goes to
  choosing who’s watching.", or for the manager "Ada is on it now. It goes to choosing who’s watching."; then "Den TV is choosing who’s
  watching"), through their own sign-out of it (`DELETE /api/people/:id/devices/:ref`; learned:D-PE-11, D-UI-3). Then + New circle
  and Join with a code side by side; on someone's page, whoever runs the hub has instead **Add to a circle** (shown while there is a
  circle they're not in: a pick of those circles, each with how many are in it, then "Add Ada", the circle's own add,
  `POST /api/circles/:id/members`, its name check included, learned:D-PE-17; one refused stays picked) and **+ New circle with Ada**.
  Then the Profile PIN card; someone in no circle sees the PIN as one line ("A profile PIN keeps your profile
  closed on shared devices. Set a PIN", or "Your profile PIN is set. It’s asked only on a circle’s devices. Change it") that opens the card.
  **Your sign-ins** ("Ada’s sign-ins"), last: every app signed in with their own login (never a circle's device), each with the icon
  for its kind as on a circle's card (learned:D-UI-5), with its name, when it
  was last used and roughly where, to rename or sign out, the most recently used first. Those used in the last 7 days show; the rest
  fold under one row ("6 more, not used this week") that opens in place, still by last use. With none older, or none recent, nothing
  folds. Rotating the password signs every app out and replaces the app password. The old Devices address opens Connect; the Circles address is gone.
- **One line per sign-in** (learned:D-PE-4). An app that signs in again with the device id it sent before replaces its line, as
  Jellyfin does. When another person in the same hub has a line with that device id (Nuvio sends one id from every install), the new
  sign-in is a line of its own, and the person's earlier lines stay signed in, each with its own name, renamed and signed out on its
  own. Which it is, is decided at each sign-in from the lines there are then. 30 lines a person at most; the one seen longest ago goes.
  A circle's TV is never found by its device id: it is the TV holding its own sign-in to the circle, so a sign-in or a pick with the
  same id elsewhere leaves it alone (learned:D-PE-13).
- **Content limits.** Kids or Teens for a person or a group. Rows, folders and search then show only titles rated for it, and
  Kids get rows and folders made for children. The manager decides whether a person may change their own.
  - **Which rating counts** (learned:D-LM-1). In the rows the hub makes (Watchlist, Recently Watched, Recommended, Up Next, New for
    you, their lists, a For you row it fills, and its search), a title is judged by the first rating along a chain: the person's
    own country (where they last played something here, else where they last downloaded something, as their picks go by it), then
    the US, then the country the title is from (TMDB's origin country, else its production countries). The first of those that
    rates it decides, and every rating that country gives it must pass (a film can carry one for each release). Rated nowhere
    along the chain (most anime and many foreign films and documentaries have no US rating): Teens lets it in, Kids leaves it out.
    Anything TMDB marks adult is out under either. A hub's or a group's Home, which is nobody's, goes by the US and then where
    the title is from.
  - **What each rating means.** The table beside the US ratings in `src/data.ts` (RATINGS_BY) covers every country in TMDB's own
    film and TV rating lists, and Nigeria and Iceland. By the age a rating names: Kids at most 10, by the US's G and PG; Teens: 14
    and under, as US TV-14. So the UK's U and PG are Kids, its 12A and 12 Teens, its 15 neither; Japan's G is Kids, PG12 Teens,
    R15+ neither; Germany's 6 is Kids and 12 Teens; Korea's 12 is Teens and 15 neither; a 14 (Canada's 14A, Brazil's 14, the
    Netherlands' 14, Italy's 14+) is Teens. The US is exactly as it was: G, PG and TV-Y to TV-PG Kids; PG-13 and TV-14 Teens. A
    rating the table does not have (NR, Exempt, a spelling TMDB never listed) is no rating from that country: the next decides.
  - **AIOMetadata's own rows** (search, More like this, lists added by link, the Letterboxd folders) are judged by AIOMetadata, by
    the US rating alone (4.2.3, read from its public source: catalogFilters.ts judges a title's `certification`, which is its US
    one wherever it comes from TMDB or TVDB, contentRating.ts and getSearch.ts; an anime from its MAL or Kitsu catalogs carries
    MAL's or Kitsu's own rating on the US scale, parseProps.js; the country a setup names, contentRatingCountry, only picks the
    rating it shows, never the one it judges by). Its rule for no US rating is the same as the hub's for
    none along the chain: Teens lets it in, Kids leaves it out (the hub sends Kids setups allowUnratedContent false, and Teens
    keeps AIOMetadata's default, true). What differs: a title with no US rating is let into Teens there whatever its own
    country or the person's says (an anime from TMDB rated R15+ in Japan alone shows in Teens there, not in the hub's rows); one rated by the
    US is judged by the US there even when the person's country rates it otherwise (an R film rated 12A in the UK stays out of
    Teens there for someone in the UK). AIOMetadata cannot be sent the chain, so this stays.
  - **What it costs.** No more calls: TMDB's one answer for a title has every country's ratings and where it is from (a film's
    details with its release dates, the same answer Before a big release reads; a show's details with its content ratings), as
    the US rating alone did. For each person only the countries the chain needs are kept (about 30 bytes a title against about
    20 before: some 90 KB at the 3,000 titles kept for one person at most, 25 KB at Recommended's 800); per hub, the ratings of
    every country the table has, with the answer.
  - **Ratings kept from before the chain** (the US rating alone) are judged as before, by the US, until looked up again, which
    happens as a row lists the title, a few a run (20 calls, one person a run, the ratings step: once every half hour for
    certain, and last in any run nothing else took, most minutes outside the day's picks). A title another person of the hub
    was looked up for costs no call. A limited person's rows list about 100 to 300 titles, so theirs are looked up again within
    5 to 15 of their runs: under an hour on a quiet day, half a day at most when only the half-hourly runs come. The
    Recommended rows' own ratings are made again from their next daily run, 16 calls a run and the next run ten minutes later
    while any are left (about 120 titles: under two hours). Someone who moves to another country has theirs made
    again the same way, from what the hub holds, mostly with no call.
- **Pause playing**, in a person's or a group's Settings. They can still browse; each title offers one version, "Not playing
  right now. Try again later.", which plays a short clip saying so. A play already under way on a device when the pause comes plays on
  to the end of its title, counted, as one does at a daily limit (learned:D-CO-8).
- **Leaving a hub.** A person can leave from their own page (You, Leave this hub), after a confirm that says what happens; only they
  can, never their manager for them. At once their apps are signed out (their app password is replaced) and nothing plays; their Trakt
  and MDBList syncs stop, with their connections kept; and the background work passes them by: no picks, Recommended, syncs or setups
  for them. Nothing of theirs is deleted: Home, history, connections and setups stay until the manager decides, with no timer. Their
  page then says only "You left this hub. The manager can bring you back." People marks them Left, and Needs a look says "Nora left
  the hub." (told as its other lines are) with **Bring back**, which turns it all on again (their apps sign in again with the new app
  password), and **Remove**, as anyone is removed.
- **Daily limits.** A share of the hub's daily budget, beside Pause playing (the hub's at the foot of Today, under Hub, Status), saying what it buys
  ("40% · about 4 hours of watching a day"). Past it, each title says when it's back, and plays a clip of its own: "Today's limit is
  reached. Try again later." A new hub starts at 40% of 20,000. **Add 10% today**, the manager's, beside someone who reached their
  limit under Needs a look and beside anyone near it (80%) under Today: a tenth of their limit more, for today only, as often as
  pressed; it goes at the reset (00:00 UTC) and reaches their apps within twenty seconds. It is said in place ("Added 800 for today:
  8,460 of 8,800 used") and the button is then Add 10% more; the Reached line leaves Needs a look once they are under their limit, and is not there while they or their group are paused.
- **Finish what's playing.** A play under way on a device when its person reaches their limit (or the hub its budget) goes on to the
  end of its title, its file reads and reports passing as before and each counted; the next episode, another title, another device,
  the same title reopened later and a pause of over half an hour carried on meet the gate (learned:D-CO-5).
- **A person's lead.** Each person's bar under Today has a faint stretch to where their count is headed (learned:D-CO-7): to the end
  of what they watch at that play's own rate (about 6 requests a minute until it has 5 minutes, then its own), or to the reset for
  an app left paused 10 minutes or more, saying it plays from one spot, or busy while nothing plays. Past their limit, one line: "At
  this pace, their limit runs out before The Long Night ends." with Add 10% today beside it and a line on Needs a look ("Last play
  today, likely: ..."); for an app left or busy, the app and what stops it, without Add 10%. Members see their own bar and line under
  You, Daily limit, as a share of their own limit only.
- **The daily budget is a cap.** The most the hub uses in a day: once it is reached, nothing new plays for anyone until the reset,
  with the same version and clip as past a limit; browsing still works. Needs a look says "The hub reached today's budget. Plays start
  again in about 2 hours.", with Add 10% today for the hub (a tenth of the budget, for today only, as often as pressed, said in place as a
  person's is). Today offers the same under the hub's own count while it is near its budget (80%) or at it. No budget, no cap.
- **When the day starts again** (00:00 UTC, for the budget, every daily limit and the site's allowance) is said as how long until
  then, never a clock time, everywhere it is said: the site, the apps and notifications ("in under an hour", "in about an hour", "in
  about 6 hours", to the nearest hour; learned:D-CO-2).
- **People** says where each person is in plain words ("Hasn't joined yet", "Watched today · 6 h this week", "Past today's
  limit", "Left"), with a green dot while they are watching. Each person's own Activity opens with their week.
- **Theme and accent.** Each person picks their own, under You.
- **Names are the manager's.** A person sees their name under You but can't change it: it is their sign-in name in the apps too.

## Servers and safety

- **Status and General.** The hub's tabs are Home, Playback, Sources, Status and General (Status was called Health until 9 Dec;
  #/hub/health still opens it). Status is how it all stands, top to bottom: Needs a look (the hub, people and servers in one card, only
  when there is something), Today (with the daily budget), the Servers lists, Background work, Notifications and the Refresh address.
  General is the hub's own settings: its name, backups and Advanced.
- **Quiet when fine, folded with what needs a look.** Each part of Status says how it stands in one line while all is well, with the
  rest one tap away (a button that says whether it is open). When something isn't, it stays folded and shows only that, with its own
  actions. Nothing remembers a tap: each load starts from how things stand. Today: the headline and only those near their limit (80%)
  or past it, then "Show everyone, apps and the budget"; open while the hub is near its budget or past it. Background work: "All 20
  jobs on time · last ran at 12:04" and "Show jobs"; while a job needs a look ("2 jobs need a look · last ran at 12:04"), those jobs
  alone under the line, each with an amber dot, and the warning when it is falling behind; Show jobs shows them all. Notifications:
  "On · ntfy.sh · Sent 8 Dec at 12:04" and Change, while the last line went through; otherwise the line that didn't go through (with
  Send a test for the address) and Change. Refresh address: "On · host · Last called 12:01" and Change, while the last call went
  through; otherwise how it went, with Call it now and Change. Servers and Needs a look are already that short.
- **Servers card**, under Hub, Status: "Your hub stands on two outside services, each with a list." A list for each side, Home and
  posters (AIOMetadata) and Streams (AIOStreams), the same shape, and the place is the role: the top one is in use; the first server under
  it that is not failing is the backup, the only one kept ready ("Backup · Getting ready: 7 of 12", "Backup · Ready");
  everything further down is "Standing by", with nothing made there. A server whose checks failed twice in a row, or that failed as the
  hub tried to move there, is greyed wherever it sits ("Not answering since 19:42", "Not working since 14:05") and sinks below
  the first one that passes; nothing climbs back by itself. Each listed server is checked once an hour, once for the whole site. Rows
  are named as the manager named the server (Harbor, Home box: its details' Name, or the add form's), else as the uptime tracker names it
  (Lighthouse, Lantern, Northgate), with its address first on the row's second line so a name never stands alone, then its uptime over
  30 days; with no name, the address is the title, said once. Every line that names a server goes by the same name (learned:D-FO-4).
  For a day after the hub moved Home by itself, the top row says why ("In use since 19:42: Lighthouse stopped answering"). As Home's rows:
  the grip is the one way to reorder (pointer, touch or keyboard), and tapping a row opens it (address, place, uptime, people ready there,
  or for Streams which sources it offers: "Offers all 5 sources your hub uses", "4 of 5 sources (Torrentio isn't offered)"). The top is
  the one in use: a new top is, for Home, the move, asked first ("Move everyone to Lighthouse now?", "Ready for 8 of 12 people. Lantern stays live
  for the other 4 until theirs is ready, a few minutes. History follows within minutes, and Lantern stands by next."); for Streams only
  the order each title's versions are asked in, done at once. Remove asks first ("Remove Northgate? Everyone's setups there are removed, and
  it stops standing by."); the server then sits at the bottom, greyed, "Leaving · removing setups, 9 of 12 done" (or "saving history
  first"), until they are gone; one that is down is removed when it answers. Add a server lists the tracker's public servers, each as
  its name, then its address, uptime and whether it is on your list; those that can't be used with the hub are behind one line ("3 more
  can't be used with your hub"). A change to either list, or to the live server, reaches the apps through the running copy that saved it
  at once, and the others within the minute.
- **Refresh address**, under Hub, Status, below Notifications: "Tells a refresher tool to reload people's apps when Home changes", with how the last call
  went and when: "On · host · Last called 6:06 PM"; "Called at 10:54 AM. The refresher says something needs a look on its own page."
  (amber: it took the call, with trouble of its own); "Tried at 10:54 AM and it didn't go through."; or, when the refresher answered
  404, "The refresher didn't recognise this address. Use its ping address (it ends in /ping/…).", with Change as the one action. Then
  Call it now and Change (while the last call went through, only Change); Change opens it, with Turn off and the page people can open. The hub calls it at once after each Home change, and Call it now
  always calls and says how it went ("Called. The refresher will reload apps within a minute."): the refresher makes one run a minute
  however many calls come, so nothing needs spacing out.
- **Another server, safely.** The hub tries a new AIOMetadata server first and refuses one that can't take setups. Each setup is
  made there and checked before anyone is switched, so apps stay signed in, even when the old server is down.
- **Servers chosen at setup** (learned:D-FO-3). No preset servers: a new site names none, so the first-time setup asks for a Home and
  posters server and a Streams server, from the public lists (each named as the tracker names it, with its uptime) or typed. A site
  whose operator set AIOSTREAMS_ORIGIN or AIOMETADATA_ORIGIN has those filled in, still changeable; left as they are, nothing is kept
  for the hub, which follows them. **Pick for me** chooses, for each side, two healthy servers at random, the first in use and the
  second its backup, saved at once: healthy is at least 98% of the last 30 days up, not unusable (player apps off), not failing the
  site's own hourly check, and passing the check a server added by hand gets, now. One only: no backup yet, said. None: nothing
  changes, said. The tracker down: the newest figures any hub here kept, else it says so and the typed address stays the way. Only
  while the hub has nobody in it; an existing hub is never touched by it.
- **Public servers' uptime.** Where the manager picks a server (Add a server, under each list, and the first-time setup's two lists),
  the public ones are listed with how much of the last 30 days each was up, from the IbbyLabs Uptime Tracker (credited with a link),
  AIOMetadata's and AIOStreams' groups, asked when the Servers card or the list opens and kept a day; each listed server's row shows
  its own figure. `SERVER_UPTIME` set to `off` turns it off; off or not answering, no list and no figure. A server whose AIOMetadata
  has player apps switched off (Jellyfin off there, as it says itself) is greyed and can't be picked: "Player apps aren't switched on
  there". Asked of each AIOMetadata server with the list, so once a day at most. The preview's public servers, names, addresses and figures are made up
  (src/sample/uptime.json), and where a hub credits the tracker it says "These servers and their uptime are made up for the preview."
- **Old setups cleared.** Setups left on the old server are removed in the background, once a day for 30 days, then once a week
  until the server confirms they are gone: never given up on. A person's own stays until their history is on the new server, and
  their 30 days start then. Servers says what is still there (past 30 days: "couldn't be removed yet. The hub keeps trying weekly;
  your keys may still be there"),
  and how many people's history is brought over and how many are still being brought over; Background work has a line, Leaving old servers. A setup a server lost is made again.
- **Streams through the hub.** Each person's setup asks the hub for streams, at an address of their own that opens nothing else,
  and the hub asks AIOStreams, passing the app's own user agent on, and hands the answer back untouched; none is kept. What
  AIOStreams offers (its manifest) is kept at the hub and asked again daily, and answers while AIOStreams fails, so subtitles
  stay on. Its failures are counted by person and minute, as AIOMetadata's are.
- **A Streams list.** Other AIOStreams servers to fall back on, in order, each checked as it is added. The hub's stream setup is
  kept on each (its own sign-in there), the same as the one in use, hand edits in AIOStreams' Advanced page too, a few minutes
  after a change; Background work has a line, Keeping streams ready. A lookup the one in use fails (no answer, an error, too busy,
  or AIOStreams' own error) is asked of the next at once, and a slow one is joined by the next after six seconds, all inside the
  apps' fifteen. Nothing moves: the next lookup asks the first again. Use this one now switches at once. The card says "Also
  ready" and how many of the hub's sources a server doesn't offer, and a line under both lists names where the keys are.
- **A Home list.** Other AIOMetadata servers to fall back on, in order, up to three, each tried by doing as it is added (refused
  if it won't take setups or its player apps are off). Everyone's Home setup is made on each and kept the same as the one in use
  (hand edits too), a few people a run; Background work has a line, Keeping Homes ready. Use this one now switches everyone to
  theirs there at once, sends their settings first to anyone whose setup there missed a change, and then fills each one's history
  from the server they left and the hub's copy. The server left goes to the top of the list, setups kept. Setups on a listed
  server are never removed; taken off the list, they are removed as old ones are, once their history is read. The card says
  "Also ready", or "Getting ready" with how many people's are. A server that stopped being the backup says "Standing by · ready
  until 15 Dec" for the week its setups stay. The keys line names where keys are: the servers in use, the backups, any still in
  their week, and any with old setups still to be removed. Old setups are said under their list, by the server's name, never on its
  row; one its server answers 401 for (it no longer holds it) counts as removed.
- **A listed server that turns the setup down.** A Streams or Home server on a list that refuses the hub's setup (an answer, not
  silence) three runs in a row is named under its row: "<host> didn't accept the hub's setup, so it can't stand in yet." Until
  then, and while it is only silent, it is just getting ready. One it takes clears it.
- **Moving by itself.** With a Home list, the hub moves everyone to the next listed server that passes its own check when two or
  more people's apps fail on the one in use (the only person's on a hub of one; with nobody using it, its own check alone) and the
  hub's own check of it fails twice, a minute apart; reaching it directly, nothing moves. The same switch as Use this one now, synced
  at once: about three minutes from the first failures. Never back by itself. Checked every run, and every minute while apps fail;
  each listed server once an hour. The card says "Moved here by itself", or how many people are switched so far; Needs a look when
  no other server passed or a listed one stopped passing; under Streams, where lookups have come from while the first fails. Background
  work has a line, Watching servers.
- **Home per request.** With a Home list, until the hub moves, a read the server in use fails (no answer, an error, or nothing in ten
  seconds) is asked of the person's setup kept ready on the next listed server, with the same ids, and its answer shown as the hub's:
  a Home, a title, its versions, play. The hub's kept copies stand in first. Reports, ticks and other changes stay with the server in
  use. The hub signs in there the first time it is needed and keeps that sign-in. The server in use is still counted as failing.
- **Notifications.** A card of its own under Hub, Status, below the Servers lists, off until set up. On top, this device: **Turn on
  notifications** asks the browser, and from then on the hub's lines show up as the device's own notifications (Web Push,
  learned:D-NT-1), with nothing to install. Turned on, the device gets one at once, so they see what the hub's look like ("Notifications
  Are On", "Your hub can reach you on this device."; members the same), once for each time it is turned on, not when a new sign-in
  takes a device up again. Once on: a switch to turn them off here, a switch for each kind (learned:D-NT-6: The hub near or at its daily budget,
  Someone needs a hand, Someone reached their daily limit, A player left paused, Someone left the hub, Switched to a backup server, A stream
  source having trouble (learned:D-AD-2); all on
  to begin with; the address takes every line), and Send a test, to this device alone ("A Test", "This is how your
  hub’s notifications look."; titles short enough for one line on an iPhone, which adds "from" and the app's name below); "Also on 2
  other devices" when there are more, listed on the account page. On an iPhone or iPad in Safari the card says "To get notifications on
  this iPhone: tap Share, then Add to Home Screen, then open the hub from there.", as Apple allows them only there. Blocked by the
  browser, it says where to allow them again (on an iPhone: Settings, Notifications, the hub). A tap on one opens Hub, Status. A device
  signed out, or unused for 30 days (its sign-in ends then), stops getting them; signing in there again takes them up again by itself.
  Below, **Also send them to ntfy, Discord, Slack or another address**, folded away: an extra place the same lines go. With ntfy, step
  by step: install it, subscribe to a topic the
  page makes (long and random, with a link and one for the app), press Send me a code, and type back the six digits that arrive.
  Any other address (a Discord or Slack webhook, or anything that takes a line of text) the same way: paste, Send a code, type it
  back. Nothing is kept, and nothing but the code is sent, until then; wrong codes are limited like passwords. "Also sent to ntfy.sh",
  with Send a test, Change and Turn off, once it is on. Quiet when fine (learned:D-ST-1): once this device has notifications on (or the
  browser can't show them at all), and nothing is failing, the card is one line, this device first where it has them on ("On · this device, 1 other device and ntfy.sh · Sent 8 Dec at 12:04")
  with Change, which opens it. When a device's last one didn't go through it shows that line instead ("The last notification didn’t
  reach one of your devices. On that device, open the hub and turn notifications off and on again."), and when the address's didn't,
  the address's line with Send a test (the address's line is how the latest line sent there went, whatever it was: a server switch, a
  Needs a look line or a test; learned:D-NT-1, 29 Dec); Change beside, the rest behind it. While this device hasn't them on, the card is whole: this
  device's Turn on notifications first (or how, on an iPhone), then the address's line. An address with nothing sent yet is not
  trouble. Nothing set up, it shows how to set it up.
  **Members** turn them on under You (offered once after joining too: "Turn on notifications on this device?", with Not now), and get
  their own (learned:D-NT-2), each with a switch on each device: "You’ve used 80% of today’s limit, with 20% left." (from 80%), "You’ve reached today’s
  limit. Plays start again in about 6 hours." (how long, never a clock time), each once for each day and whole: given more today (Add 10%
  today), they are warned and told again for the new whole, at once when it still leaves them past 80% ("More was added to today’s
  limit. You’ve used 91% of it, with 9% left.", then "You’ve reached today’s limit, with what was added today. ..."; learned:D-NT-9), "Trakt needs you to sign in again.", and "Looks like you’re
  watching on Strand, but it isn’t sending your progress. Check it’s up to date."; a player of theirs left on one spot for over 30
  minutes, paused or saying it plays, and still reporting often, told once each time it is left, when at its pace there it would use up
  the rest of their daily limit before it starts again or once it has been left 2 hours whatever their limit ("Strand on your Mac has
  been paused for 4 hours. Leave the player to save your daily limit; you’ll pick up where you left off.", "has been stopped at the same
  spot for" when it says it plays, "Leave the player if you’re done" with no limit left to save; its switch An app left paused or busy; two
  left at once each told; never a sleeping Mac waking now and then); under the same switch, now An app left paused or busy, an app of
  theirs busy while nothing of theirs plays (30 minutes at 10 requests a minute or more; learned:D-CO-7), once a day for each limit,
  at the same two moments ("Nuvio on your Mac is busy while nothing plays. Leave that screen or close the app to save your daily
  limit."); Your last play today, as a play starts that likely uses up the rest of their limit ("The Long Night is likely your last
  play today. Your daily limit runs out while it plays, and it still plays to the end.", every app alike); their account and circles (learned:D-NT-4): a new app sign-in as them
  ("Odin on Living Room TV signed in as you at 9:40 PM. Not you? Rotate your app password under Connect.", in the hub's time zone),
  whoever runs the hub setting, changing or taking off their profile PIN, being taken out of a circle by someone else ("You’re no longer
  in Living Room. Ada removed you from the circle, so your profile isn’t offered on its devices any more."), and, for a circle's
  managers, someone joining it ("Ben joined Living Room. Ben accepted the invitation and can now pick their profile on the circle’s
  devices.", or "Ben was added to Living Room."), their PIN typed wrong 9 times running in a circle ("Someone Got Your PIN Wrong": "9 wrong tries
  on Attic TV, so it waits an hour between tries now. Was it you? Clear it in Connect."), being made a circle's manager, or handed one,
  and, off until turned on, their profile opened on a circle's TV ("Your Profile Was Opened": "On Lounge TV, in Living room. Wasn’t
  you? Change your PIN in Connect."), each with its own switch; the same lines that are theirs to put right (Trakt, an app, a player
  left, their PIN waiting) on their own Needs a look at the top of their page (learned:D-NT-8); and watching together's two (learned:D-WT-1): Asked to watch together, and Your watch
  sessions (who joined or left the one they started, a title not marked watched for someone, the starter ending it, a play refused while
  in one, whose play it is now, and that it is theirs once they take it), titled "Watch Together"; and Watched with's ask, Someone says
  you watched with them ("Watched With Ada", with Yes, I did and No, I didn't; learned:D-WT-2). The ones above at most once a day each (a paused player once for each device while it stays); watching together's as each happens (an invite, a join or
  leave, an end), and a refused play at most once in ten minutes. None of the ones above while they or their group are paused, nor after they leave; watching together's still come, as another member's doing. Their manager sees on their
  Settings only on how many devices they have them on ("On 2 devices", or "Off"). For the manager, one line when the hub acted by itself (titled Switched Servers: "Lighthouse is now in use for Home: Lantern
  stopped answering for 3 people.") or needs the manager (titled Needs a Look), the same one at most once in six hours:
  servers named and people counted. And one line for each new line under Needs a look, naming the person ("Nora: Reached today's
  limit."), or the hub's own ("The hub reached today's budget. Plays start again in about 2 hours."), sent once: not again while it stays, nor within a day of going.
  Before that, the hub past 80% of its budget as the manager sees it (with what was added for today) and not at it ("The hub
  has used 32,417 of today's 40,000, with 7,583 left. It resets in about 6 hours.", learned:D-CO-1), on top of Needs a look with Add 10% today, under
  the budget's switch; it goes once the reached line takes over, or the day starts again. Someone's reached line and the hub's near and
  reached lines are told once for each day and whole (the limit or budget with what was added today): after Add 10% today, reaching
  the new whole is told again ("Nora: Reached today's limit, with what was added today."), and the hub past 80% of its new whole hears
  so at once (learned:D-NT-9).
  Besides the lines above: a person's app that stopped reporting plays ("Jonah: Looks like they're watching on Strand on Mac, but it
  isn't sending their progress (none since 17 Nov). Ask them to check it's up to date.": plays it did not report on 3 days or more of the last week, and no report from it in that
  week; until it reports again), or that sends their progress and then plays on without it twice or more in a week ("... but it stops
  sending their progress partway through.", learned:D-DL-2; until a week passes with fewer); old setups on a server still there after 30 days ("Old setups on Northgate couldn't be removed yet. The
  hub keeps trying weekly; your keys may still be there."); "No backup downloaded in 7 days." (the database's own restore window); and the hub's database past 70%
  of the rows it may read today on the Free plan ("AIOHub has used 72% of today's database allowance. If it runs out, apps and
  this site stop until the day starts again, in about 2 hours."), on top of Needs a look and told once a day. The hub looks every quarter hour at most, and only while
  notifications are on (a device, or an address); its first look notes what is there already. Background work has a line, Telling you what needs a look. Never what anyone
  watches. An address kept before codes were asked for keeps working. Trakt refusing the hub's own app for half an hour is the hub's own line ("Trakt is
  refusing the hub’s Trakt app. Check its keys on trakt.tv."); Trakt refusing a person's own account is told to that person, never the
  manager ("Trakt isn’t taking your plays: your Trakt account is locked.", or "a list or your watchlist is full on Trakt"), with its
  own switch, at most once a day (learned:D-ST-2).
  Every notification sent, to a device or the address, is kept 30 days (learned:D-NT-5): to whom, its kind and the line it told, its
  title and words, when, and how many places it reached or failed. Each sees their own under **Recent** (learned:D-NT-7): a member
  below their notification switches under You, the manager below the Notifications card under Hub, Status, the hub's own lines. Newest
  first, ten at a time with Show more, from the last 30 days; each its title and words as sent, its kind (a member's as its switch
  names it, or Notifications turned on, A test; the manager's as their switches name them, Switched to a backup server for a server's
  line, About the hub for the hub's own lines with no switch), and when ("2 hours ago", the exact time in the site's tooltip on a
  pointer or a tap); "Didn’t reach any of your devices." (the manager's: "... or your address.") when it reached none of the places
  it went to. Empty: "Nothing sent to you in the last 30 days." Only ever the asker's own: whoever runs the hub never reads a member's,
  and a member never the hub's.
- **AIOStreams can't hold up Home.** A sync sends Home changes to AIOMetadata whether or not AIOStreams answers.
- **One server for the apps.** The server the apps see stays the same through a move, and an app that checks the server is
  there gets its last answer while AIOStreams doesn't answer.
- **History taken along.** For everyone, MDBList sync or not, a move takes what they watched, where they stopped, and what they
  saved, dropped and rated, from the old setup or from a locked copy the hub keeps (below), waiting up to half an hour for it.
- **A kept copy of each history.** For everyone, made at once, then half an hour after something of theirs changed and weekly
  regardless, a few people a run, locked with the site's own key, never replaced by a smaller answer. If a new setup didn't take it
  in, it is sent again by itself. Background work: Keeping history safe.
- **When TMDB is down**, daily rows, Recommended, Up Next and the Services folders go on its last answers, up to a month
  old. Each answer is kept as long as it is good, so TMDB is asked far less.
- **Changes always land.** A change saved on the site reaches the apps even if the page was closed or AIOMetadata was down: the
  hub sends it, trying again less often while it can't. After an update, setups are brought up to date by themselves.
- **What plays brought back.** Under the Streams list, the last two weeks: how many times apps asked for versions, how often
  AIOStreams gave none for a title played here before (its failing), and how often none for a title nobody here has played. A
  stream source's own trouble message alone (Pithos saying it can't reach Proteus) is that source's, counted on Sources, not
  AIOStreams'. Each attempt counts once: an app's own asks again within a few seconds (3 s from the last answer) are one, found if
  any of them found versions, with `retried` saying the app needed its second ask; the person trying again later is another attempt,
  so a failure they saw stays counted even when the next try finds versions (the owner, 29 Dec: "did the user see the failure? If
  so then why not count it. Someone saw that"; learned:D-AD-5, amended). Subtitle counts (no titles) are kept too, for whoever runs
  the copy, with each subtitle OpenSubtitles couldn't give that someone picked (learned:D-SS-2); no page shows them but that one: the
  manager's Sources says how many in the last 7 days under Subtitles, when there were any.
- **What people got when they opened a title.** Each time someone opens a title to play it (their attempts at it within 10 minutes
  are one open), the hub counts what they got: versions on the first attempt, only after trying again, or never (an error answer from
  their server counts as an ask that found none); whether their app reported it playing within those 10 minutes; and how long they
  waited, from the first ask until versions came back and until the play began. By hub, day and app, 35 days kept (open_counts;
  worker/servers.ts, OPENS); never a title or a person. Recorded, and given to the manager's page with the rest of the Servers
  counts (the last two weeks, `opens`), but no page shows it yet: the Status and Sources rows are being redesigned (learned:D-AD-5,
  amended 29 Dec).
- **Backups.** Download a backup, under Hub, General: the whole hub as one file, locked with a passphrase only the manager
  knows. The card says when they last downloaded one ("You last downloaded one 7 days ago.", or "You haven’t downloaded one yet."). A new copy of the site starts from it with Start from a backup, on its first page, with every sync off.
- **Delete this hub** offers a backup first, says which server didn't confirm removing its setups, and Delete anyway leaves
  them there.

## For the manager

- **The maintenance switch.** Whoever runs the hub can take it down for a few minutes, for work on the database
  (`node scripts/down.mjs <site> on|off`, which signs in as them and asks `GET/POST /api/hub/down`; manager only). Meanwhile player apps
  and AIOMetadata's calls get 503 with `Retry-After: 30` ("The hub is updating. Back in a minute."), the site shows "Back in a minute"
  and loads afresh after, the background work does not start and failover leaves the hub alone. It comes off by itself ten minutes after
  it was last turned on (`worker/down.ts`; [README.md](README.md), The maintenance switch).
- **Needs a look**, on top of People and of Hub, Status (with the servers' lines there), only when there is something to do: Trakt to
  sign in to again, MDBList refusing someone's key, a profile no app can sign in to, someone's apps failing to sign in for half an
  hour with none getting in since ("Their apps can’t sign in. Check their debrid account and their setup.", gone with the next good
  sign-in; the apps are told "Couldn’t sign in just now. Try again in a few minutes."), a paused player
  using requests, someone who reached today's limit (with Add 10% today), someone who left the hub (with Bring back and Remove), and
  first, the hub at its daily budget (with Add 10% today for the hub). One rule for the page and for the notifications that tell of each new line.
  Trakt or MDBList not answering, or Trakt asking the hub to wait, is never a line however long it lasts: it goes by itself, and
  Background work says what waits for Trakt (learned:D-ST-2). Nor is someone's history: copying it stopped for a day, or not yet back
  in their apps after their setup was made again. Both put themselves right; Background work says each, by name, on its Trakt and MDBList
  group ("Copying Nora’s watch history has stopped for now. It tries again by itself.", "Some of Nora’s history isn’t back in their apps
  yet. It keeps trying by itself.") (owner, 11 Dec).
- **Background work**, under Hub, Status: how it all stands in one line ("All 20 jobs on time · last ran at 12:04"), and behind Show
  jobs every job the hub runs by itself in three groups, each with when it last ran, when it runs next and how far it is ("4 of 11
  Homes"). It names a ready-made list gone or nearly empty. A job needs a look when its last call to the refresh address didn't go
  through, when Trakt's waits today come to more than three hours, or when a ready-made list is gone or nearly empty: the line counts
  them ("1 job needs a look") and shows those jobs under it, the rest still behind Show jobs. A shorter wait Trakt asks for, which comes several times on a usual day,
  is said on the Trakt group's line ("Trakt asked us to wait until 2:40 PM.") and leaves the jobs folded. The same line says, once,
  what waits for Trakt: "3 changes waiting for Trakt. They go by themselves.", "3 changes go to Trakt by themselves then." during a
  wait, or, with nothing waiting but someone's look Trakt did not answer, "Trakt isn’t answering just now. The hub tries again by itself."
  Changes Trakt refused for someone's own account or the hub's app are kept until Trakt takes them and are not in that count: they
  do not go by themselves, and the person's own page says why (learned:D-ST-2).
  Above the jobs, what yesterday meant, from how long work someone waits on waited for a run (learned:D-ST-3): each job is
  time-sensitive (a server move, a Home change, someone's picks within 10 minutes; the servers kept ready and the syncs within the
  hour; the day's picks and rows within 4 hours) or a filler using the runs nothing else needs (kept copies, history, ratings, the
  weekly looks, the folders), whose runs never count against it. "Background work kept up yesterday, with room to spare." (the longest
  wait under half of what that job may), "Background work only just kept up yesterday: Trakt sync: Trakt to apps waited up to 40 min
  to run.", or "Background work fell behind yesterday: Daily rows waited up to 5 h to run.", with how the runs went on hover ("Of its
  288 runs, 80 did work someone was waiting on, 190 did work with time to spare, and 18 had nothing to do."); under it, yesterday's runs
  by job ("Yesterday’s runs, for work someone was waiting on: Trakt sync: Trakt to apps 50 · Daily rows 30." "For work with time to
  spare: Homes ready to open 150 · Keeping history safe 40." "With nothing to do: 18."). In its place, when such work waited too long
  on each of the last 3 days: "The background work is falling behind: on each of the last 3 days, work someone was waiting for waited
  too long to run (yesterday Daily rows, up to 5 h). Running it every minute (RUN_EVERY_MINUTE) lets it keep up." (once it runs every
  minute and still waits, a second copy of the site for some people); days that ran every five minutes say nothing more once it is
  turned on, nor do days from before runs were counted by job. And, only when it matters (an hour or more),
  "Trakt made the hub wait 3 h today; plays reached Trakt late.", with a warning past three hours.
- **Activity**, for the whole hub or a group: who is watching what right now, and what was watched before. A name or picture
  opens that person's own Activity. Each device is said in short ("Strand · MacBook Pro", without
  its owner's name, at most 18 characters; the full name on hover). Where it was and which version played ("Lagos · 1080p ·
  12.4 GB · Torrentio") sit behind one quiet ⋯ at the end of the line, which stays one line: hovered, they show in a small card over the page,
  moving nothing; pressed (or tapped), they unfold on their own line under it, and pressed again they fold.
- **Today**, under Hub, Status: "What the hub has used today, and the most it may use." On top, "4,212 of 30,000 used today"
  (without a budget, "4,212 used today"), every request as counted (learned:D-CO-9), with its bar and "Starts again in about 2 hours."; once enough of the day is done, the bar has a
  faint stretch to where the day ends at today's pace, by the hub's own last week hour by hour, and when that is past the budget (with what
  was added today), one line more: "At today’s pace, it runs out in about 5 hours." (learned:D-CO-4); near its budget (80%) or at it,
  Add 10% today for the hub under that, as Needs a look offers it (said in place once pressed); then by person, each against their own limit (Add 10% today
  beside anyone near it or past it), then by app; at the foot, the daily budget and the daily limit each person starts with. Until
  "Show everyone, apps and the budget" is pressed, only those near their limit or past it are listed, and nothing else; near its budget or past it, all of it shows.
  Past 80% of the budget, Needs a look says so on top (above); the site's allowance has no line of its own (learned:D-CO-1, 29 Dec).
  On the Free plan Today also says how much the hub's database has read today, of the 5,000,000 rows it may (every hub on this copy
  together, counted by the Worker as it goes: a little under the plan's own count); past 70% that is a Needs a look line too.
- **Debrid accounts.** The hub holds several, and each group or person uses the one picked for them. Nobody else sees the keys.
  None is needed (owner, 31 Dec: learned:D-AD-6). The built-in sources (Your library, Torrentio, Comet, Meteor, StremThru Torz) play
  through one and count only where one is connected, a level's own or else the hub's default; a source added by its link counts
  always, as it is, with nothing asked of it about what it needs. With at least one source that can play for anyone (src/data.ts, playsAnywhere), the hub builds everyone's setups: with no
  key the AIOStreams setup holds no debrid service and every built-in is in it, off. With none, no setup is made, a sync answers
  `nothing-plays` ("Nothing can play yet. Connect a debrid account under Hub, Sources, or add a source there by its link."; anyone but
  the manager, with no word of debrid or sources: "Nothing can play yet. Your hub is still being set up."), and Needs a look says the
  first, first, to Hub, Sources; setups already made are still kept in step (a key just disconnected leaves them) before it is said.
  The first-time setup's **Which account do your streams come from?** takes a key, or **Skip for now** goes on without one (the
  hub is made, and Needs a look says nothing can play yet). Every account has Disconnect, the last one too (it asks first and says what stops and what stays on); with others left,
  one in use waits as before. A key connected while the hub's default names an account that isn't connected becomes the default;
  the default disconnected while another stays moves to the first that stays. With none connected, Sources names the sources added by
  link that are on, or says nothing can play yet, hides the Debrid account choice, and each built-in says "They play once one is connected."
- **Advanced**, under Hub, General, lists every person's own setup with its way in, joined or not, as whoever runs the hub keeps
  them working. Each person sees only their own.
- **A call when Home changes.** Under Hub, Status, the Refresh address (above): an address the hub sends one empty request each
  time a Home change reached the apps, at once, for apps that look for new rows only when told. Off unless set.
- **A safe account.** Passkeys and one-time recovery codes for the manager. The account page says how many codes are left, and
  asks before New codes replaces them. Signing in with a code also removes the account's passkeys and ends every other sign-in.
- **The preview.** `/?sample` is the whole site on made-up data, kept only in that browser.
