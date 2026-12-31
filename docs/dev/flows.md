# What happens, step by step

For people working on AIOHub. Using it? See [the docs](../README.md).

[How it fits together](../what-it-is.md#how-it-fits-together) is the overview; [Rows](rows.md) is what each row is made of. Kept with each change.

[1 Home](#1-an-app-opens-home) · [2 Posters](#2-a-poster) · [3 Sign-in](#3-an-app-signs-in) · [4 Playing](#4-a-title-is-opened-and-played) ·
[5 Finished, saved](#5-finished-ticked-saved-dropped-downloaded) · [6 Sync](#6-trakt-and-mdblist-side-by-side) ·
[7 Changes](#7-someone-changes-a-setting-or-a-row) · [8 The day](#8-the-day) · [9 Picks](#9-a-pick) ·
[10 Down](#10-something-is-down) · [11 Budget](#11-the-daily-budget) · [12 Limits](#12-content-limits) · [13 Backup](#13-a-backup) · [14 History](#14-a-persons-history-kept-and-taken-along)

**Words.** *Here*: the hub's own database. *Setup*: a person's own AIOMetadata. *Trakt sync*, *MDBList sync*, *Sync my watchlist
too*: a person's three switches, off until turned on. *Nearest level*: their own setting, else their group's, else the hub's. *A copy*: one running copy of the Worker; what it
remembers is its own and goes when it stops.

## 1. An app opens Home

```mermaid
sequenceDiagram
  App->>Hub: views, rows (its token)
  Hub->>Database: which hub, whose device, the kept copy
  Hub-->>App: the kept copy, at once
  Note over Hub,Setup: behind, when the copy is over 5 minutes old<br/>first, when there is none or something moved
  Hub->>Setup: the same request, as that person
  Setup->>Hub: GET /api/rows/(token)/catalog (the rows the hub makes)
  Hub->>Accounts: Trakt or MDBList, only a page out of date
  Hub-->>Setup: 20 titles that pass the content limit
  Setup-->>Hub: the answer, kept for next time
```

The hub swaps the app's token and user id for the setup's, and back. The setup fills
[most rows](rows.md#1-where-titles-come-from) itself; the rows address is each person's own.

**Kept copies** (`worker/kept.ts`), for someone on a setup of their own: the libraries, a library's or folder's titles (any page), all
films and shows, the newest of a library, what's coming up. Never a search, anything filtered by watched or favourite or a stream, nor
anything while paused or past the day's limit. The answer says `x-hub-kept: fresh`, `kept <seconds>` or `down <seconds>`.

**Pages past Home:** Continue Watching, Next Up, a title (at its address, or alone by `Ids`), a show's seasons and its episodes are
kept too, but only to stand in: their server is asked every time, at once, and its answer is what the app gets; the copy is read beside
it and waited for only once their server fails, and is written after the answer. The copy stands in when it
gives nothing in 20 seconds, anything but a 200 of JSON, or a 200 that says nothing: an error, or a show with no seasons or episodes, or
none of the titles asked for, as AIOMetadata 4.2.3 answers when it cannot read a title. A 404 stands in too, as AIOMetadata 4.2.3 never
says one for Continue Watching, Next Up, seasons or episodes; of a title it can mean the title is really gone, so a title's copy stands
in for a 404 only within a day of being made. Continue Watching or Next Up that comes back empty is passed on as so; its copy goes once
something of theirs moved since it was made (with nothing moved, empty is also how AIOMetadata 4.2.3 answers when it cannot read their
setup). A stood-in
page says where they got to in each title as the hub last heard it, if it heard of a play after the copy was made: a spot, or watched
for one left at its end. PlaybackInfo and streams are never answered from these copies.

| What changes a Home | What a copy from before it is good for |
|---|---|
| 5 minutes pass | used at once, asked for again behind |
| They watch (a stop, and once a minute while the spot moves on a device), a call to Trakt goes through later, tick, un-tick, save, drop, clear, or change anything else from an app; the hub ticks, hearts or drops on their setup or adds to their MDBList | a row that follows what they do (Recommended, daily rows, all films and shows, what's coming up, any row not known to be everybody's; every row while their Watched titles leaves watched titles out everywhere): the app waits for the answer; only a stand-in. So is one asked for within a minute after. Everybody's rows (Trending, Top Rated, Popular, the Services, Genres and Mixed Genre folders) and the libraries: used at once, and asked for again behind so the marks on their titles catch up by the next open |
| Their setup is saved: a setting, a row, a pick of the day, an update, a server change | nothing; and for a minute after, nothing is kept, as AIOMetadata may still answer by the old one |
| Their content limit changes (their own, their group's, the hub's, another group) | nothing, from the save itself |
| A list is shared no more, Trakt or MDBList is disconnected | nothing: every copy it could be in is deleted |
| The content of the Services, picked, Recommended and Trakt list rows, or anything done on Trakt's or MDBList's own site, until the hub brings it in | as 5 minutes pass |
| The Watchlist, Recently Watched, Up Next, New for you | always asked for; a copy is only a stand-in |
| The server does not answer (nothing in 20 seconds, an error of any kind, a 404 too, or no list) | stands in, up to 3 days old |
| Only this row is a 404: its library left their libraries since, or again 3 hours later while the libraries answer | nothing |
| The database takes no writes | only a stand-in, for 10 minutes after each try |

Once watching, or a saved setup, has settled for 3 minutes, a person's copies used in the last 2 days are made again [in a run](#8-the-day):
after a saved setup all of them, after watching only those that follow what they do (above). Someone none of whose copies answered is
passed over for 30 minutes. Each copy notes as it is kept whether it follows what they do; one kept before the note is taken to.

A pick place picked anew (the day's pick, or a change picked for) is another library to their apps, which no app has
asked for yet, so making copies again would never make it. The pick notes, by hub and person, which libraries its places were and are
now; once its setup is saved and has settled, that person's copies are made first, the new rows among them: each asked as the same app
asked for the library it replaced, with the new one in its place (two shapes of an app's at most, six requests a person), each kept as last used when the one it replaced was, so a person whose
apps went unused for two days has nothing made ahead either. So the
row's first open is from a copy, after the app's first request since the save (which reads its sign-in anew). Nothing of the pick waits
for it; a note never used goes after 3 days.

**Empty rows** (learned:D-RW-4): one of their own rows the hub serves (the Watchlist and its MDBList side, Recently Watched, Up Next,
New for you, Recommended Movies and Shows, their own or liked Trakt lists) whose first page the rows address last answered empty from
a whole read (nothing it is made from read short just now, Recommended worked out whole by the day's step and Trakt's part read, and
the list read to its end, or every title of it rated and none within their limit) is noted, by hub and person
(`rows_cache`, `empty`), and a list of their libraries, from a copy or not, leaves it out, its count with it; a first page with titles
lets the note go. One that can't be filled for them yet (the Watchlist with no Trakt or MDBList, Recently Watched, Up Next,
Recommended or New for you before anything watched or downloaded: src/data.ts, reaches) is in their setup all the same and noted at
each sync of the setups, before their setup is saved with it, so no app lists it empty first (rows.ts, waitingNoted). As no app asks for a library it cannot see, a note over 5 minutes old of one left out is answered again behind by
the hub itself (two an answer at most, each once a minute at most in a running copy), which notes it anew or lets it go, and the next
list of libraries has it. Their setup keeps the row, so no setup is saved as it empties or fills. Never a row of everybody's, a pick
place (one with nothing picked is not sent at all), a list someone else shared, nor anything but the list of libraries; nothing is
left out when the notes are not read in time. The site reads the same notes, so their Home there says "Nothing in it now" on such a row, and says what fills a row that can't
be filled yet ("Needs Trakt or MDBList", "Fills once they finish something in their apps": src/data.ts, waitingRows), each in its place.

**Rules:** hub lookup remembered 1 minute, then used up to 10 while read again beside the request. Sign-in remembered 20 seconds.
Row age (how long a page read from Trakt or MDBList is used before it is read again): Up Next, Recently Watched 5 minutes; Watchlist
10; Recommended, New for you, Trakt lists 15. The setup is told the same times only for the rows whose inputs are on a clock
(Recommended, New for you, Trakt lists: 15 minutes); a row something the person does in an app changes at once (the Watchlist,
Recently Watched, Up Next, the For you and Right now places) is told 0, so AIOMetadata asks the hub at every open (learned:L-AM-08). A row asked for is answered from the pages kept of Trakt's and MDBList's lists, however old; one past its age is
read again behind (once at a time for a person and list in a running copy), and the next ask has it. A page never read is read
while asked; New for you, until every calendar it asked for has answered once. Long lists: 100 titles a read, 10 pages, 4 reads an ask. MDBList's watched list: 4 reads an ask, kept longer the more
it took. A source that fails is asked again after 60 seconds.
[Some rows turn](rows.md#2-words-used-below).

**Kept:** row pages by hub, person and row, until read again (Trakt's, or Trakt is disconnected). Copies by hub, person, request and app,
3 days after an app last used them, 150 a person and 8 MB (less when many people use a hub: the site's 300 MB, `KEPT_MB`, shared among those
who did something in 3 days), of which pages past Home at most 60 and a third, going first when it is full; 1.8 MB each at most, without
a version's address or tracks (an answer longer than that as it came, or with versions longer than twice that, is not kept, and nothing
is done to it to keep it); a page past Home written only when it changed, or 6 hours on; only for requests whose every name and
value is known, with marks where the hub's address and the person's id go. An empty answer, or fewer libraries, replaces one
only when it comes again a minute later. Times above for the rest, in memory.

## 2. A poster

1. The app asks the hub for a picture. No sign-in is needed.
2. An AIOMetadata id, written with dashes: 302 to the hub's own Home setup on AIOMetadata, never a person's.
3. Any other picture: asked of the person's server (AIOStreams without a token). Its 302 to somewhere else is passed on.
4. With Better Posters on, setups are given its address pattern and told to use AIOMetadata's poster proxy.

**Rules:** apps may keep either 302 for a day. A copy remembers the second kind 1 hour, 5,000 at most.

**Kept:** in memory for that hour, by hub and picture address.

## 3. An app signs in

1. **By name.** Capitals, spaces and punctuation do not matter. The hub checks the password.
2. **Or Quick Connect.** The app gets a 6-digit code and a secret. Someone types the code on the site, signed in or with their name
   and password, which sets whose it is. The app trades the secret in, once.
3. The hub signs in to the setup if it has no kept sign-in (AIOStreams until a setup is made), and gives the app its own token.
4. A kept sign-in the server later refuses is made again once.
5. **The server id** apps see is the hub's own: the first AIOStreams server id it was seen with, the same through a move of either
   server. Asked with no sign-in (System/Info/Public, System/Ping), the last good answer stands in when AIOStreams is silent 3 seconds.

**Rules:** in 10 minutes: 8 wrong passwords a name, 40 an address; 8 wrong codes a person; 20 Quick Connect starts an address;
2 new sign-ins a person to AIOStreams, 6 to AIOMetadata. Codes last 10 minutes. 30 devices a person. A pause, a removed device or a
new limit reaches apps in about 20 seconds. Someone who left the hub signs in nowhere, by name or by Quick Connect, until they are
brought back.

**Circles:** a circle is a shared app sign-in gate for its own people. Signing in with its username and password mints a 30-minute
`cg` gate token as a placeholder user (`circle-…`), not a playable person; its roster (`/AIOStreams/Users`) lists only the circle's
active members in their saved order, and `/Users/Public` stays empty. Picking or switching to a member asks their profile PIN when set and
mints a normal hub person token carrying the circle, replacing the previous token and moving the same device line. The hub answers
these picker/token routes itself, never proxying upstream `/AIOStreams/Token` or leaking upstream ids. Circle passwords are stored
hashed and sealed in the vault; rotation replaces only the password, revokes the circle's gates and circle-scoped person tokens, and
keeps the username. Invites are a single live link and reusable 6-character join code until its 10-minute expiry (GET returns the code and `expires`, only New code or New link retires the old pair), entered on Connect at `POST /api/circles/code`, or a named invitation accepted on the person's page. A member who leaves or is removed has their circle device rows converted to 30-day picker gates (deleting the person's membership and manager row), so their device stays in the circle picker and can pick another remaining member without a circle-wide sign-out; other members' devices and gates survive.
Members may leave; ownership passes to the next member in order, and the last member leaving deletes the circle. The manager can make
circles they run (owner `#hub`, no person owner) and can administer every circle: logins, password rotation, links and invites,
adding, removing and reordering people (`POST /api/circles/:id/order`), circle order (`PUT /api/circle-order`), rename and delete.
Each member's chosen display name is shown only on their own view; the manager sees it beside the name they gave them.

**Kept:** by hub and person: devices (token hash, app, name, rough place, last seen) until signed out or removed; the setup sign-in, encrypted.
By hub: its server id, and the last public answer, until the hub goes.

## 4. A title is opened and played

1. **Versions.** The app's question goes to the server. Beside it the hub looks up length, years and episode
   names. Versions that look like another title go below the rest; none is removed. Two version ids may be exchanged so apps
   play the new first one. **The gate:** paused, past the day's limit (section 11), or in a watch session whose play holds it
   (paused too, until its screen stops, on every app; until a minute after it stopped; or a play last heard playing, 5 minutes unheard)
   and asking for another title (learned:D-WT-1), the person is offered one version, saying why. Once it is free, the first play started
   by anyone in the watch session (its versions or its file asked for, or its start report; never a play already going, by its
   progress) takes it, and the rest are held from then; the gate and that claim decide by the same rule. Its screen is the device's
   sign-in, never its name. The hub answers
   the versions and the file itself; a title's details (also when opened by its id, as Odin and the web app do) still come from the
   server, with the gate's version in place of its own, and the server is not asked for versions (MediaSources is left out of the
   fields an app asks for). Nothing is looked up or ordered for it. A show, a season or a row is browsing and is not touched by watch
   together. Watch together's gate refusing an actual play (the versions or the file, not the details) also sends that person a
   notification saying how to play something else, with a Leave button where the device shows one, at most every ten minutes.
2. **Subtitles.** Outside tracks that failed, or in other languages than the person's, are left out.
3. **Skips.** For a film the server has none for, the hub asks IntroDB for its end credits, by IMDb id.
4. **Stream.** A setup's streams come from the hub's one AIOStreams setup, through the person's variant when theirs differs. The
   server's redirect is passed on, so video goes straight to the device. Each version's address from the versions answer is
   kept; when the server answers a read from the file's start with a 404 or 5xx, or not in 5 seconds (it forgot its versions on a
   restart), the app is sent to the kept address instead. A 401 or 403 goes back as it came.
   **Carrying on** (learned:D-PL-1): where a device was sent for the file's start is kept for that device and title, and a read of any
   other part goes there at once, the server not asked. So a play left paused overnight carries on with the same file after
   AIOMetadata has forgotten it (12 hours: learned:L-PL-13). A read naming another version goes to that version's kept address; with
   nothing kept the server is asked for the version by its own id. The same part asked 3 times running has the server asked anew for
   that version. **Never spinning:** 5 failures running, or one part 20 times, end the play: the read gets the clip's answer for
   that part, which ends there, the clip is kept as handed over (no watch), and that device's reads of the title are answered so for
   2 minutes and while it keeps asking, until it asks for the versions again. Every such request counts.
5. **Reports** go to the server, and are noted Here beside it. The title follows the device that last acted on it (learned:D-PB-1):
   a paused report from another of the person's devices, within a second of where that device last said and still paused (a player
   only left open), or that device's stop, is answered 204 by the hub and kept on that device's own sitting alone: not the title's
   state, not Trakt, not the server. One database read for each paused report or stop; anything that device does (carrying on, a
   seek, a play) is sent on as any report, and the title follows it again.
6. **The next episode, ahead.** A noted report of an episode playing with 2 minutes or less left, from someone on their own
   AIOMetadata setup who is not paused, past a limit or held by a watch session, has the hub name the next episode from their
   server's lists (the next in the season, else the first of the next season; none after specials or not out yet) and ask their
   streams address for its versions, as their setup will (learned:D-AD-7). AIOStreams' sources then answer the app's own lookup in
   under a second for about two and a half minutes, not 4 to 10 (learned:L-AD-01). Once a person and episode in 15 minutes.

**Rules:** title facts: waited for 1.5 seconds beyond the server, kept 1 hour a copy (none found: 5 minutes), a look-up under way shared by requests for up to 10 seconds; a look-up that fails or is late leaves the versions in the server's order, and never fails the answer. IntroDB: 2 seconds. Progress is noted once a minute, every 10 minutes while paused, at once for a pause or carrying on (and, with
Trakt sync on, a jump of over a minute). A report within 30 minutes of the last, on the same device, is the same sitting; within 45 while it stays paused. A paused title
is under Watching now while heard within 45 minutes (a sleeping Mac reports every 16 to 17), then under its day, "last heard"; a playing one, 3 minutes. Each note while paused adds the reports since the last one: Needs a look says a paused player from 1,000, while it still reports. Finished is
**80%** of the listed length, Trakt's and MDBList's line (learned:D-MK-1); for a file longer than listed, 95% of the furthest an earlier sitting got to. A report (or Ping) the server fails (5xx,
no answer, none in 5 seconds) is answered 204, as Jellyfin does, and sent once more 2 seconds later, then let go; a progress report
or a Ping it answers 404 (it no longer holds the play) is answered 204 and not sent again; any other 4xx goes back as it came. One log line each, its kind and the server's status, nothing else.

**Kept**, by hub and person: the title's last state until the person goes; each sitting 180 days; id exchange used 1 day, cleared
after 7; version sizes 7 days; each version's stream address, sealed by hub, person and title, a day (then deleted, by their
next play or the daily clear-out), and where each device's play of a title was sent, sealed the same way, a week; neither ever logged; subtitle counts by hour, 90 days. IntroDB answers are by film alone, for everyone: 30 days found, 7
none, 3 failed. The next episodes asked for ahead: a fingerprint of each with when, an hour.

## 5. Finished, ticked, saved, dropped, downloaded

The app's request goes to the person's server. A tick, un-watch, save, drop or clear is noted only once taken; play reports
either way. With MDBList sync on, the setup is told to pass plays and saves to MDBList; the hub makes no MDBList call for them.

| What | Here | Trakt, only with Trakt sync on |
|---|---|---|
| Start, pause, carry on, jump | state, sitting | start or pause |
| Stop | the same | stop, from 1% in; Trakt counts 80% as watched |
| Under 2 minutes played (half of anything under 4) | sitting | a pause at its earlier spot, else 1%; never a watch |
| Finish (80%) | [a pick](#9-a-pick) may pick again; without Trakt sync, Up Next is due | the stop only |
| Tick; season, show, "up to here" | watched, on Activity | one history add; none if told in the last 12 hours |
| Un-watch | not counted | every play removed, 60 episodes a call; one play if the last thing was a tick the hub sent |
| Save, un-save (film or show) | Activity | watchlist add or remove |
| Drop, un-drop (show) | Activity | dropped shows; un-drop only if the hub sent the drop |
| Clear from Continue Watching | Activity | that paused spot removed |
| Download, or a play the app never reported | interest, never watched | nothing |
| Anything a device sends of a title within 10 minutes of being handed the gate's clip for it, until it is given the title's versions or file (learned:L-MK-03) | nothing: answered 204, not sent to the server | nothing |

**The outbox** holds a call Trakt did not take:

1. Trakt sync is checked when a call is made and when it is sent. Turning it off drops them all.
2. Tries: about 3 and 6 seconds later, then in the [runs](#8-the-day) for **7 days**, then let go.
3. A person's calls go in order, each 1.1 seconds after the one before was answered (so at least a second apart at Trakt, however slow one was to arrive); like ones together (10 calls, 60 titles). A start over a minute old goes as the
   title is now, or not at all.
4. A wait Trakt asks for (a 429) holds **every call to Trakt from the whole site**, every hub and person, reads and writes, until it
   ends: Trakt limits each calling address, and a Worker's addresses are shared with everyone else's (trakt/trakt-api#1107).
   It lasts as long as Retry-After says, and a second; without one, 5 minutes, doubled for each one within the hour after the
   last wait ended, up to an hour. Kept in the database, so every running copy sees it. Nothing is tried before it ends: calls
   made meanwhile wait here, each with its own time, and go in order after. A wait ending within 20 seconds is sat out in the
   request (10 on later tries); one within 4 minutes, by the run under way. Background work and the person's page say until when.
5. A finished watch (a stop at the finished line) kept over **2 minutes** goes to their history dated when it ended, not as a stop
   (Trakt dates a stop when it takes it). Every refusal a 429: sent so. After a fault that may have got through (`doubt`), their
   Trakt history for that title is **read first**, from a minute before the end to now, once, **5 minutes** after that try: a play
   there, done and nothing sent; none, sent; not answered, kept and tried again. Only whether it was there is used; nothing is kept.
   Within 2 minutes of its end it goes again as the stop it is (learned:L-TR-03; worker/trakt.ts, late, landed).

**Rules:** a tick covers 3,000 episodes at most. A player silent **30 minutes** is stopped for Trakt where it was; a file longer than
listed that its sitting did not finish (95% of the furthest an earlier one got to) is stopped under 80%, so Trakt keeps a spot and counts no watch,
whether the app said stop or went quiet.

**Kept**, by hub and person: the outbox; what was sent (the ledger, flow 6) until the person goes; Activity's app lines and file
fetches 180 days; notes of saves and drops until Trakt is disconnected.

## 6. Trakt and MDBList, side by side

**Home for progress** is MDBList with MDBList sync on, else their setup.

1. **Trakt to home**, with Trakt sync on, about every 20 minutes while they are about (in the last 30 minutes: watched here, used an
   app, changed something, or Trakt had a watch, paused spot or drop of theirs), else about every hour. One read of what changed;
   only then plays and paused spots since the last look (14 days, the first time), less the hub's own sends.
2. **Level**, once, when Trakt or MDBList sync is turned on, older plays are agreed to, the setup moves server, or MDBList sync goes
   off with Trakt sync on. Everything watched anywhere is worked out, and each place gets what it lacks. Plays from before Trakt
   sync go to Trakt only if they say yes.
3. **Drift**, daily, with both on: 14 days, less the last hour, play by play. Plays within 12 hours are one viewing. What one lacks is copied, after asking that side again.
4. **MDBList catch-up**, daily, with MDBList sync on: what was played here and it lacks. The first look takes everything.
5. **Trakt catch-up**, daily, with Trakt sync on and progress in their setup: plays that never reached Trakt.
6. **Sync my watchlist too**, as often as 1: Trakt's watchlist saved on their setup. A save is taken back only if the hub saw the title on
   Trakt's list before and has now read the whole list without it.
7. **Saves and drops made on Trakt's or MDBList's own site**: only counted, unless the copy sets `LIST_MOVES` to `send`.

**Why a deleted play stays deleted.** Passes only add. What was sent to a place is in the ledger, and never sent there again. So is
a play drift saw on both sides; one Trakt was told of live counts too. Marking unwatched holds back every play dated before,
and what they left out on their page stays out. Watching again is a new play.

**Rules:** past four people, step 1 comes every 5 minutes times the people ([why](#8-the-day)). Step 3 passes over someone with a call in the
outbox. Step 5 counts for the day only once a whole pass was made; failing, it waits for a good step 1. Drift is let go for the day after 12
failed runs, and copies again after 30 minutes. While level is under way steps 3 and 4 wait, unless it has failed for a day. After no answer: level
30 minutes, step 1 an hour or Trakt's own wait.

**Kept**, by hub and person: the ledger and level's row until the person goes; stamps, drift and watchlist notes until Trakt is
disconnected. Trakt's paused spots are reused 10 minutes, hidden shows a day.

## 7. Someone changes a setting or a row

```mermaid
flowchart LR
  A[Page saves] --> B[Version matches: stored]
  B --> C[Page asks the hub to sync]
  C --> D[One sync a hub at a time]
  D --> E[AIOStreams setup] --> F[Each person's setup that changed]
  D --> G[Hub and group Home setups]
  F --> H[Apps see it when they next ask]
```

1. A save made over a newer one is refused, and the page reads again. A save flags the hub; the page's sync lets the flag go, and what it
   did not send (closed, or a server down) goes in the [next runs](#8-the-day).
2. Each setting is the nearest level's. A setup whose fingerprint changed is read, the hub's part replaced, and written back against
   the version read.
3. Opening the site syncs too. An account change is also flagged: 4 seconds later the hub syncs itself if the page did not.
   A shared list or changed pick is flagged for the [next runs](#8-the-day).
4. The manager's refresh address, if set, is called at once after a sync that wrote something and finished, every time: the refresher
   makes one run a minute however many calls come (learned:L-RF-02). One that fails is tried once more on the next run.
5. **Another server.** Each setup is made there and checked (a person's by signing in as them), then one write switches to it with its
   sign-in, so no app is turned away. The old one is left behind and removed by the [runs](#8-the-day), once a day for 30 days, even while
   its server is down. The old AIOStreams setup stays until every Home finds its streams through the new one. A setup its server lost
   (401 or 404 twice, 10 minutes apart) is made again the same way. Deleting the hub names a server that did not confirm; Delete anyway
   leaves its setups there.

**Rules:** 30 AIOMetadata calls a sync from a page, 16 from the hub itself (a move: 3 a setup); 2 setups at once; a page goes round 9 times at most. A page waits
about 4 seconds for a sync under way, then goes ahead. After an update the cron resends one hub every other run. Refresh call:
at once after each resend that wrote a setup (one made while an app waits, by the next cron run), 5 seconds, one retry at the next turn.

**Kept:** settings, and each setup's id, password (encrypted) and fingerprint, by hub, group or person, until removed; row previews 1 hour by hub, viewer and row (a row is asked only once its setup holds it, and a row just saved a minute on: learned:L-AM-09, D-HM-5).
A setup left behind: its server, id and password (encrypted), 30 days; then only its server and since when, 30 days more.

## 8. The day

A run comes every 5 minutes, or every minute with `RUN_EVERY_MINUTE` on (the schedule wakes the Worker every minute; with the setting
off, the wakings between the fifth minutes end before they read anything). One run at a time: each holds the `cron` row of `runs` as
its lease for 4 minutes at most and lets it go as it ends, and a run that finds it held does nothing and is not counted. What goes
by the hour or the half hour (copies past their age, Activity's half year, the ratings ahead of the picks, Level sitting out) goes by
the clock, so it comes as often an hour at either pace. Steps go in this order, one after another. **A step that does real work, or fails, ends the run** for
those below, except the ones marked *always*. One that keeps failing is passed over for a while, from 10 minutes to 6 hours, so those
below have the runs between.

| # | Step | When | Budget, beyond the first small reads |
|---|---|---|---|
| 1 | Outbox, silent players *(always)* | every run | 8 sends, 4 stops, 30 seconds of waiting |
| 2 | Flagged hubs, else an update's resend | first try of each | one hub, 16 AIOMetadata calls |
| 3 | Refresh call *(always)* | if one is due | 1 call |
| 4 | A change to someone's daily rows | the oldest change waiting, at any hour; first their Trakt read when due, or the look at what is going on when due today | 22 calls |
| 5 | Trakt to home, Trakt catch-up | each 20 minutes while they are about, else each hour; none while Trakt asked the hub to wait; catch-up from 04:00 | about 8 calls to their setup, or 5 MDBList titles |
| 6 | Sync my watchlist too | as step 5 | 4 changes, 12 titles |
| 7 | Drift | from 04:00, each person once | 6 calls, 10 Trakt pages in all; copying: 12 reads, 5 MDBList titles |
| 8 | What is going on in film | daily from 04:00, each hub, in two runs | 34 TMDB calls at most |
| 9 | Picks | from 05:00, each person once; a change, when step 4 rests after a fault | 22 calls |
| 10 | MDBList catch-up | from 04:00, each person once | 8 titles |
| 11 | Recommended, else Up Next and New for you | from 04:00, each person once | 16 TMDB calls; 10 for Up Next with Trakt |
| 12 | Level | all but three runs an hour (one in four, every five minutes) | 30 calls; 250 plays to Trakt, 1,000 to MDBList |
| 13 | Services and Genres folders | daily from 01:00, each hub, about three runs for services, three more for genres (eight on the weekly TMDB day); only folders a Home without a limit shows | 36 calls, a folder whole at a time, 12 genres at most |
| 14 | Ready-made rows' titles | weekly, each hub | 20 TMDB calls, plus lists |
| 15 | Kept copies made again | in a run nothing above needed, when someone's watching or a saved setup has settled; someone with a row just picked first, its row first | 36 calls, 24 a person |
| 16 | Ratings | when titles wait | 20 calls |
| 17 | A short Trakt wait *(always, last)* | start, pause or stop due within 4 minutes | one person, 8 sends |

A change goes ahead of everything but the setups owed (step 2; Trakt's own calls owed go at step 1), so the time the site gives
holds: the next run, then two for each change ahead of it (oldest first, as noted by the save that made it): step 4 never takes two
runs in a row, and a change has four runs at most, whatever came of them. The day's turns keep their place at step 9. [The time and its rules](rows.md#5-daily-rows-one-pool-for-each-person-each-day).

**Fair order.** Every step that works one person a run takes, of those due, whoever it served longest ago, whatever their hub
(steps 5, 6, 7, 9, 10, 11, 12, 15, 16, the lists rows and the history copies; ties go by hub and who was added first). On a day
with more to do than runs everyone slips a little; nobody, and no last hub, is left out every day.

**Someone who left the hub** is passed by in every step until they are brought back: nothing of theirs is sent to Trakt (step 1 keeps
it), looked at, picked, worked out or set up, and their own setup is left on its server as it was; everyone else's goes on. Nothing of
theirs is deleted, and Background work counts none of it as waiting (learned:D-PE-1).

The picks step first tries hubs whose first resend failed, then a person's lists rows (daily, 38 calls). Hours are UTC;
`FORYOU_HOUR` and `RECS_HOUR` move the picks and Recommended's.

**Why one person a run.** Cloudflare Workers Free allows 50 outside requests and 50 database queries a run (a batch counts as one), and
documents 10 ms of processor time. A pick has been measured at 45 to 111 ms, already over. So
work is cut small, and the rest waits for the next run.

**Kept:** a run count for the site, for good, and the run's lease beside it; for each UTC day, a week, the runs made and those some
step had work in, which step took each (how many it threw in, and for work someone waits on the longest it waited for a run), and the
seconds Trakt's waits held the site (only what each wait added past the one before); when each time-sensitive step last had nothing
waiting; unfinished work by hub or person, until done. Background work says what yesterday meant from how long work someone waits on
waited for a run against how long it may ("kept up yesterday, with room to spare" under half of it, "only just kept up" up to all of
it, "fell behind" past it, naming the job and how long; how the runs went on hover), lists yesterday's runs by job, warns when such
work waited too long three days running (fillers, which use the spare runs, never count: learned:D-ST-3), and says Trakt's wait today,
warning past three hours. Each run still does one person's step, whatever the plan:
running every minute gives five times the runs; past that, more runs come only from a second copy. The warning says which, by the
pace yesterday's three days ran at.

## 9. A pick

1. **What is going on** is looked up for the hub: films (with each one's day in cinemas by country), then people on the next run.
   The hub's and a group's Home on the site show what of it is good enough in their pick places, and the kinds, from what is kept. [What it takes](rows.md#5-daily-rows-one-pool-for-each-person-each-day).
2. **Interest is read**: Trakt, MDBList, Here, downloads. An account that never answered: no pick, again in an hour. A long
   MDBList list is read over several runs first.
3. **Candidates** are worked out with TMDB and their watchlist, each scored, and **places filled** down the order of kinds, [by one rule](rows.md#5-daily-rows-one-pool-for-each-person-each-day). Kept places stay. Every other
   option (three of a kind at most) is kept with its parts, for the Edit sheet and for the page to lay out again by another order;
   the day's every candidate is logged (pick_days, 60 days).
4. **If a pick changed, the hub is flagged** and its setups saved within the next runs. One flagged under 7 minutes ago waits for
   anyone still to be picked for.
5. **The app asks.** A pick is a search or chart the setup runs, or a row the hub serves by its id. No pick (nothing good enough
   today), or one the [limit](#12-content-limits) bars: no catalog is sent for the place, so no app lists it.
6. **After a finish**, the places not kept are filled again by the same rule, over the day's pool and the finish's own candidates
   (worked out as of the day's pick; without a day's pool, the whole pool is worked out again). Kept places stay. This is done at
   once, in the background of the report that said it was finished, and the hub's setups are saved there too, so the new rows
   are sent within seconds. When the report cannot (the whole pool to work out, a finish before the pick hour, a hub resting
   after a failed save, the request cut off at its limits), the next runs do it, as before: within one run, the setups the run
   after. A row from a title just finished is timely (T 30, none a day on), so it can take the first place.
7. **Picked once a day, time parts roll.** T (a fresh watch, a release coming nearer, someone remembered or in the news, the
   season's heart) is worked out for the time the day is laid out. Each layout notes the first hour on at which T would fill the
   places otherwise; the cron lays the day out again then, from the day's pool, nothing asked of anyone, and saves the setups only
   if the places changed. Two rows of one title they watched at most. [Why](learned.md) (D-PK-7).

**Rules:** 3 re-picks in 24 hours, each of the last 30 titles once; a finish is the report's for 60 seconds, then the cron's; the setups
are saved at once only within 15 seconds of the finish; a day is laid out again as T rolls at most once an hour, only when its last layout said the places would change. 2 people tried a run. 20 titles can be left out for good. A flag
is tried 12 times; one that fails rests the hub 10 min, then 30 min, 1 h, 3 h, 6 h, whatever flags it meanwhile. What is going on is tried again in an hour if TMDB or Wikidata fails; a Services and Genres round, for the folders something was missing for, three times a day at most, on what the round shares as it was read (what did not answer is asked again).

**Kept:** picks, options and left-out titles by hub and person until replaced; each day's picks and candidates by hub, person and day, 60 days; TMDB answers by hub and key (no date in it: a search's dates are how far they are from today), each used as long as it is good (an id 90 days; a rating, a film's series, genres and directors 30; a film series 14; someone's films and recommendations 3; a show until its next episode's day, 1 to 3; searches, Top 10, what is coming and who is popular 20 hours; the week's trending 12), or until the hub is updated to keep more of them; read by key, never all at once; the last good one stands in while TMDB does not answer, for 30 days (an id or a rating 90; a Top 10 4, who is popular 2, a service's parts 7, a genre's 14), then deleted; what is on, by hub, until it ends;
each service's and genre's titles, by hub (and country), used 7 days, until made again; a genre's TMDB answers by hub and what was asked, asked again after 7 days, used 14.

## 10. Something is down

| Down | What people see | What the hub does |
|---|---|---|
| **Trakt** | rows as last given | sends wait in the [outbox](#5-finished-ticked-saved-dropped-downloaded). After a 429, no call to Trakt at all, for anyone, until the wait it asked for ends (5 minutes to an hour when it says none). Sign-in refused: asks for it again |
| **MDBList** | its rows as last given; a Services or Genres folder the hub makes, from its last reading of the list (a genre's, 7 days; then TMDB's part alone) | drift next run, level in 30 minutes, catch-up tomorrow |
| **TMDB** | kept answers, else stand-ins; titles not rated yet left out under a limit | kept answers are used however old until deleted |
| **AIOMetadata** | Home from its [kept copies](#1-an-app-opens-home), and Continue Watching, Next Up and titles opened in the last 3 days; nothing new plays, and everything else fails, posters with it | no answer with no copy becomes a 502. A sync says so, and is tried again in the next runs |
| **AIOStreams** | no streams; no sign-in without a setup | a sync stops before people's setups; the hub's Home goes on. Its failures behind people's own setups are counted from what PlaybackInfo brings back (none for a title someone here has played, or AIOMetadata saying it did not answer), apart from little-known titles with none |

**Rules:** a bad minute has 10 calls or more, a third failed (no answer, 5xx, over 10 seconds). Trouble shows
from the second, until 10 minutes pass without one.

**Kept:** bad minutes 1 hour, stretches of trouble 3 days, by hub and server. A failing sync and why, by hub and person. What PlaybackInfo brought
back, counts by hub and day, 14 days.

## 11. The daily budget

1. Each request to the hub or its API is counted after it is answered, one by one. A running copy writes its counts a row at a time: at 20, at the hour's end, and 25 seconds after its last request.
2. The **budget** is `DAILY_REQUESTS` or the hub's own number, whichever is smaller.
3. A **limit** is a share of it, from the nearest level; 0 is none. It is measured against that person's count.
4. Past it, browsing works; each title offers one 8-second clip, named with when the limit ends. Downloads are refused. A paused person gets the same clip.

**Rules:** 5% to 100%, in steps of 5. Counted to the request, whatever the size. A copy re-reads a person's count every 20 seconds,
and adds what it holds unwritten. The manager is warned once a day past 80% of the budget with what was added for today (src/data.ts, hubNear). Days are UTC.

A poster asked for without a sign-in counts to the app its user agent names, among the apps signed in to the hub; else to Other.

**Kept:** counts by day, hub and app, and by day, hub and person, 7 days. See [limits](limits.md).

## 12. Content limits

1. The nearest level's limit is read for each row request.
2. Rows the hub serves pass one filter on the way out: [the first rating along the chain](rows.md#2-words-used-below) (their country, the US, where the title is from) must be allowed; rated nowhere along it, Teens lets it in and Kids does not. Nothing kept is filtered.
3. A title with no known rating is left out and noted; a [run](#8-the-day) looks some up for whoever waited longest.
4. The setup is sent an age rating (PG or PG-13; Kids also no unrated titles), and its searches ask for rated titles. AIOMetadata judges by the US rating alone ([features](features.md), Content limits).
5. Saves made from Trakt pass the same filter.

**Rules:** 300 titles waiting a person. TMDB silent on one: not asked for a day. No TMDB key: 6 hours. A rating kept from before the chain, or for another country, is judged as it is and looked up again as a row lists it.

**Kept:** ratings by hub and person, the newest 3,000, until the person goes (and 800 with Recommended, until their Trakt is disconnected).

## 13. A backup

1. **Made** by the manager, with their password again, under Hub, General (and offered before Delete this hub). The page reads the hub
   a table at a time, 1,000 rows a page, and locks the file in the browser with a passphrase the site never sees (PBKDF2, 600,000 rounds;
   AES-GCM). The passphrase field is no login to a password manager (it comes after the password, with the hub code beside it out of
   sight as the login's name), so none fills or saves it; the words offered are a suggestion, with Copy. What only a person may see (their sign-in to the site, MDBList key and own setup, what was synced, saved or dropped for them,
   titles never to pick) is in it locked with this copy's own key. Trakt sign-ins are never in it.
2. **Restored** only into a copy with no hub, from first-time setup, behind its setup code: opened in the browser, then put back a page at a
   time, the hub itself last, under a new password. The code stays. What is locked opens only with the same key; elsewhere it is left out
   and those people join again. Setups are made anew, nobody's Trakt or MDBList sync is on and Trakt is connected again, so a restored hub
   sends nothing anywhere until someone turns a sync on. Invites are new; apps and passkeys sign in again.

**Rules:** a page's stamp lasts 10 minutes, a restore's an hour. A restore broken off is begun again from the start with the same file.

**Kept:** when the last backup was made, by hub. Nothing of the file. None downloaded in 7 days is a Needs a look line (the
database's own restore window).

## 14. A person's history, kept and taken along

For everyone with a setup of their own, MDBList sync or not: their own AIOMetadata setup is the only place their saves, drops,
ratings and paused spots all are (MDBList sync brings back watched marks only), worker/history.ts.

1. **Kept:** a first copy for anyone without one, at once; then half an hour after something of theirs changed
   (`kept_people.changed`: watched, ticked, saved, dropped or rated, from an app or by the hub; not a save of their setup), and a week
   after the last one regardless: a session on their own page there by the setup's password, and the whole history as their server
   exports it (2 calls, AIOMetadata 4.2.3). Compressed and locked with the copy's key for this hub and person, one row a person,
   replaced, with how many of each kind it holds beside it (`counts`: titles' states, viewings, ratings, what is on the watchlist,
   drops). The same history again (the file but for the moment it was made) is not written: only its date moves on. A file with fewer
   of some kind than the copy is never written over it: the two are put together (each title's newer state, every viewing). Over 1.8
   MB locked: it is not kept, the copy from before stays, and Background work says so. No answer: tried again six hours later. Six
   people a run at most (24 calls, 2 MB), in a run nothing else needed, and every half hour ahead of the day's picks while anyone's
   is due.
2. **Taken along** when their setup is made again (a move to another server, or one its server lost): after the new setup is made and
   before anyone is switched to it, the old setup's history is read (2 calls) and put together with the kept copy (never in place of
   it), and that is sent; with the old server silent or the setup lost there, the kept copy is. It goes to the new setup as a job there
   (2 calls) and the switch waits until it is done (asked at once, then 1 call a pass). Too busy or no answer: tried again on the next
   passes, three tries in all. Refused, failed, three tries, or not done in half an hour: the switch goes ahead without it.
3. **Seen there (owed until then):** from every switch, their history is owed to the new setup until it holds at least as many of each
   kind as the copy (titles' states, viewings, what is on the watchlist, ratings, drops). Each person's outcome is kept
   (`server_history`: `switched`, `carried` old, copy or none, `verified`), and the Servers card says how many people's history is
   brought over and how many are still being brought over. Until it is seen there, the setup they left is kept (`hold` on the `left:`
   row: never removed); its thirty days of daily tries count from the moment it is, weekly ones after (learned:D-FO-2). A try, in the history step
   (7 calls at most): the new setup read (2 calls) and put together with the copy, every try, so someone with no copy before has one;
   a setup they left, not read since, read too while it answers and put together with the copy (2 calls, once; one the switch read
   already is not read again); enough of each kind and every setup they left read: seen there, and those setups let go. A setup they
   left is never let go unread, since it may hold what the copy lacks: its server silent, it waits, tried as below, for up to thirty
   days from the switch. Short: what the new setup holds is put
   together with the copy, and the copy is sent there again (3 calls); taken in, it is checked the next run. Not taken: an hour on.
   Every send is a try: after three, a day's rest, then two, four, up to a week, so a setup that takes it in and stays short (a title
   its server cannot take) is not sent it every run. Neither a copy nor a setup left behind: nothing to bring over. Owed over a day: said on their page and under Background work (never a Needs a look line, nor told: it puts itself right; learned:D-ST-2). Either way,
   bringing their places level (level.ts) adds what the hub knows was watched since.

**Rules:** the import only adds (the newer state of a title wins, a viewing is never added twice) and sends nothing to Trakt or MDBList.
The copy is never shown, never in a backup, never sent anywhere but their own new setup.

**Kept:** `server_history`, a row a person; it goes with the person and with the hub.
