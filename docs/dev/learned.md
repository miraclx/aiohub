# What the hub has learned

For people working on AIOHub. Using it? See [the docs](../README.md).

One entry per thing learned about the apps and services the hub talks to, and per decision made on it. Each holds the one
statement of that fact, how it was found and how sure it is, what it led to and where that code is. Longer material stays
where it is (the tables in [players.md](players.md), the designs in [failover.md](failover.md)) and cites the entry.

Entries never name people or what they watched. The raw evidence (whose, which title, the log lines and database reads) is
kept privately under the same ids.

## How to use it

- **Before changing an area,** read its entries: search this file for the area's tag and for the files you will change (each
  entry lists its Code). A brief for someone else names those ids.
- **A rule cites what it rests on.** A comment or doc that relies on one of these facts cites it as `learned:<id>`
  (`learned:L-DL-04`) instead of restating the measurement. An observation a rule needs that has no entry gets one first,
  with its evidence and an honest confidence.
- **Same change, same commit.** A change that adds to, contradicts or overturns an entry updates it. One that overturns an
  entry marks it superseded, and checks everything its Led to and Code list.
- **A known behaviour in a brief is checked here,** not taken from memory. When the two disagree, say so before building.
- `node tests/learned.mjs` (also run by the api tests) fails when a cited id has no entry, or an entry's Code names a file that
  is not there.

Ids: `L-` something learned, `D-` a decision by the owner; then the area (DL downloads, RP reports, MK watched marks, TR Trakt,
MD MDBList, AM AIOMetadata, CF hosting, CO request and database cost, PL player state, PX pictures, AC Activity, FO failover, PK picks,
HM Home editing, RW Home rows, SH lists shared with the hub, RF the refresher, SS subtitle sources, PE people in a hub, LM content
limits, NT notifications, ST the manager's Status page, WT watching together, PB playback across someone's devices, AU audio, UI the words on the site and in
notifications, GR the source graph, AD stream addons, TS the test suite, VR the right file first, QL picture quality, YR a year in review, RC recommending rows, TV the sleeve, AIO Sleeve, in the AIOStreams apps) and a number. Confidence: measured
(seen in logs or the database, with how many cases), read from source, told by the owner, or inferred. Times are UTC, 2026.

## Downloads and file reads

### L-DL-00 "Many reads means a download" (superseded)
- Tags: downloads
- Seen: 30 Nov, a fetch of 82 file reads over 24 minutes with no play report, no version asked for and no intro times, taken
  then for a real download, and put down to Streamyfin.
- Evidence: logs and database, 30 Nov; re-read 7 Dec.
- Confidence: wrong. On 7 Dec the same fetch turned out to be a Strand play resumed after a long pause: the person had paused
  that episode 25 minutes in the night before, the reads covered about the 30 minutes left, and the episode was ticked as
  watched 76 minutes after the reads ended. Streamyfin's download is one request (L-DL-06).
- Led to: the rule's `reads >= 10` clause (eb06bf5, 30 Nov), "Download: the whole file, as reads" for Strand in players.md, and
  "a real download (Streamyfin), some 80 reads" in front.ts. All three rest on this misreading.
- Code: `worker/rows.ts` (interestRule), `worker/front.ts` (fetched)
- Superseded by: L-DL-04, L-DL-05, D-DL-1

### L-DL-01 A Strand download is one request from the app
- Tags: downloads, players
- Seen: one `GET /Videos/{id}/stream.mkv?static=true` with the app's own user-agent (the one its other requests use), not the
  player's `Strand/1.0`; after the version was asked for (PlaybackInfo), with no play report. The bytes come straight from the
  stream's own address (the hub answers with a redirect). Not the `/Download` address.
- And (8 Dec, three test downloads: an episode, a film, and one cancelled halfway): one request each with no Range at all, under the
  app's own user-agent ("Strand Mac Lab/122"; its player says `Strand/1.0`), so each was noted as read from the start (`whole`) and
  counted as a download. A cancelled one looks the same at the hub: nothing more is sent. A download paused for over ten minutes and
  resumed sends nothing more to the hub either (the app goes on from the address the hub redirected it to): one fetch, one download.
- Evidence: two downloads on the owner's Mac, 24 Nov 12:37 and 29 Nov 19:27 (logs, database); the owner's three test downloads, 8 Dec
  00:37 to 00:38, and a paused one resumed after 01:27 (logs, database).
- Confidence: measured, 5 cases, Strand for Mac.
- Led to: a download is `asked` or `whole` (D-DL-1), which Strand's are; a cancelled one is said as downloaded (nothing tells it
  apart); a resumed one is not counted twice. Strand was the one app whose `whole` read was a download (D-DL-3); since 31 Dec any
  app's plain read is (D-DL-4), and this is what a plain read looks like.
- Code: `worker/rows.ts` (DOWNLOADED, keepBare), `worker/front.ts` (plainly)
- Re-check: after a Strand update, and on another platform's Strand.

### L-DL-02 Strand opening a title
- Tags: downloads, players
- Seen: PlaybackInfo, then the title's intro and credits times (MediaSegments), then a 64 KB read of the file's start
  (`bytes=0-65535`). Opened and closed at once, it is back on Home within a second, having sent no report.
- Evidence: 29 Nov 15:05 and 30 Nov (logs).
- Confidence: measured, several opens, Strand for Mac.
- Led to: a fetch on a device that asked for intro times within a minute was a player opening, never a download (`opened`,
  migration 0038, 587c810); a small read from the start is a peek, not a download.
- Code: `worker/front.ts` (opened, plainly), `worker/rows.ts` (interestRule)

### L-DL-03 Strand getting the next episode ready
- Tags: downloads, players
- Seen: during an episode's credits, PlaybackInfo for the next one and a 64 KB read of its start, then minutes later one
  open-ended read near its end. Nobody pressed play.
- Evidence: 30 Nov 14:55 to 14:59 (logs).
- Confidence: measured, 1 case seen whole, Strand for Mac.
- Led to: peeks are not downloads (eb06bf5); two reads minutes apart are no play either (D-DL-2 needs 3 reads over 5 minutes).
- Code: `worker/front.ts` (plainly), `worker/rows.ts` (interestRule, SILENT_READS)

### L-DL-04 Strand plays read mid-file, in reconnects
- Tags: downloads, players
- Seen: through the hub, an open-ended read from an advancing mid-file offset every 3 to 8 minutes, each with a bounded 1 MB
  read at another offset (sometimes near the end), all with the player's user-agent `Strand/1.0`. Between them the player
  reads the stream's own address directly: on one play it went from the 64 KB peek to reading at 274 MB with nothing between
  through the hub. The open-ended offsets advance at or under the file's own rate (about 200 KB/s on a 351 KB/s file), as
  a play does; a download would read from the start, faster than real time.
- Evidence: 2 Dec (a play with reports, 8 reads over 27 minutes; another, 6 over 25), 5 Dec (19 over 2 h 15) and 7 Dec
  (11 over 37 minutes, per-read logs).
- Confidence: measured, 4 plays, Strand for Mac.
- Led to: the number of reads says nothing about a download (D-DL-1); a bounded read near the end is no sign the file was
  read to its end, so "downloaded" (finished) is said only of a download (D-DL-1 keeps such fetches out). The hub notes a
  fetch's reads one write each only up to 10, then a read at most every ten minutes unless it gets further into a file of
  known size (front.ts, NOTED_READS): a write limit, so a play's last read can be noted up to ten minutes late.
- Code: `worker/rows.ts` (interestRule), `worker/front.ts` (fetched, NOTED_READS, reachOf), `worker/api.ts` (Activity, endOf)
- Re-check: after a Strand update, or when a fetch with no play looks odd.
- Supersedes: L-DL-00

### L-DL-05 Strand can play without sending reports
- Tags: downloads, reports, players
- Seen: three ways. After a long pause, reports stop and the finish arrives as a tick (`PlayedItems`), L-RP-02. After a start
  the person's server failed, nothing for the rest of the play, L-RP-03. And one member's Strand has never sent a play report
  at all (17 Nov to 7 Dec): no plays, no sittings, only file reads, title after title, each read at watching pace over about
  the title's length (episodes back to back, films over 1 h 46 to 2 h 13).
- Evidence: database and logs, 26 Nov to 7 Dec; of the fetches the 10-read clause caught, every one was such a play.
- Confidence: measured, many plays, 2 members, Strand for Mac. Why one member's Strand never reports is not known.
- Led to: the hub answers a failed report 204 and sends it again (L-RP-03); reads never make a download (D-DL-1); a fetch
  with 3 or more reads over 5 minutes or more and no report is shown as a play the app did not report (D-DL-2).
- Code: `worker/rows.ts` (interestRule), `worker/front.ts` (fetched)
- Re-check: when that member's Strand starts reporting, or after a Strand update.
- Supersedes: L-DL-00

### L-DL-06 A Streamyfin download is one `/Download` request
- Tags: downloads, players
- Seen: one `/Items/{id}/Download`, read whole. No pause; cancelling throws the file away; starting again starts over.
- Evidence: 30 Nov 21:23, on the owner's phone (logs, database).
- Confidence: measured, 1 case.
- Led to: the download address always counts (`asked`); a download whose end the hub cannot see says "started a download"
  (Activity).
- Code: `worker/front.ts` (fetched), `worker/rows.ts` (interestRule), `worker/api.ts` (endOf)

### L-DL-07 How Odin, Nuvio and Nuvio Web read a file
- Tags: downloads, players
- Seen: Odin peeks 1 KB, then plays with no reads through the hub; its next episode makes none at all. Nuvio reads 256 or
  512 KB of the start, then one mid-file read each time it seeks. Nuvio Web carrying on from the middle makes one mid-file read.
- Evidence: 30 Nov 18:47 and 21:23 (logs).
- Confidence: measured, a few plays each.
- Led to: none of these is a download (each names a Range: D-DL-4). Nuvio Web opening a title reads more than a peek (L-DL-10);
  how each reads, measured over a week, L-DL-11.
- Code: `worker/front.ts` (plainly)

### L-DL-08 The first play report follows the file within seconds
- Tags: downloads, reports
- Seen: an app's first play report came a median 6 s after its first file read; 19 of 23 within a minute.
- Evidence: 29 Nov 20:11 (database).
- Confidence: measured, 23 plays.
- Led to: a fetch is judged only two minutes after it began (the hold, cut from 5 to 2 minutes).
- Code: `worker/rows.ts` (interestRule's `fresh`), `worker/api.ts` (Activity)

### L-DL-09 What the hub can see of a file read
- Tags: downloads
- Seen: the path (`/Videos/{id}/stream` or `/Items/{id}/Download`), the query (`static`, the version, the play session), the
  Range and user-agent headers, the time, the device and roughly where. Not the bytes, not the length (the answer is a bare
  redirect), and not the reads the app makes straight at the stream's address. So `reads` counts how often an app came back,
  not how much it read.
- Evidence: the code (front.ts, the file branch) and the 2 Dec play (L-DL-04).
- Confidence: read from source, borne out by the logs.
- Led to: what fetches keep (`reads`, `whole` until 31 Dec, `bare` since, `furthest`, `size`); the user-agent is seen but not kept or
  used (since 31 Dec its first word goes in the log line of a fetch's first reads, with the app and the read's shape: L-DL-11).
- And (31 Dec): Workers Logs keep each request's headers, Range, Icy-MetaData and user agent among them, for 7 days, but not the
  sign-in (its header is held back): which app made a read is told by the hub's own log line since then, before it by the fetch
  noted at that second.
- Code: `worker/front.ts` (fetched, plainly, reachOf)

### L-DL-10 Nuvio Web opens a file from its start, to the end
- Tags: downloads, players
- Seen: opening a title, Nuvio Web (a browser's player) reads the file with `bytes=0-`, as a browser's video asks, so the hub notes
  the read as from the start and no peek (`whole`). It asks for no intro or credits times (MediaSegments), so nothing says a player
  opened; closed before it reports a play, its stop comes with no sitting under way and opens none, so no play is heard either. Before
  D-DL-3 each such open was "started a download" on Activity, a title seen, and interest for half a year.
- Evidence: the shapes of Nuvio Web's opens, 25 Dec (logs); prod's fetches over the 14 days to 30 Dec, read 30 Dec: of 11 shown as
  downloads, 7 were Nuvio Web's (by its sign-in), opens of this shape (5 sure from their logs, 2 very likely): 1 to 3 reads, or 9
  within 37 seconds.
- Confidence: measured, 7 opens, Nuvio Web (it signs in as the app "Nuvio" on the device "Web": the fetch's device is "Nuvio · Web").
- Led to: D-DL-3, then D-DL-4 (it names a Range, `bytes=0-`, so it is a player's read whichever app).
- Code: `worker/front.ts` (plainly, fetched), `worker/rows.ts` (DOWNLOADED)
- Re-check: if Nuvio Web gains downloads, or starts asking for intro times.

### L-DL-11 How each app asks for a file: a Range, or plainly and a Range within seconds
- Tags: downloads, players
- Seen: every file read through prod's hub in the 7 days to 31 Dec (about 8,200, all Workers Logs keep), its Range, Icy-MetaData and
  user agent, matched to its app by the fetch the hub noted at that second:
  - Strand's player (`Strand/1.0`): a Range on every read (64 KB peeks from the start, mid-file open-ended and bounded reads), about
    7,570. Its downloads, the one plain read under the app's own user agent (L-DL-01): none made that week.
  - Nuvio on an Android TV (it signs in as Nuvio on "Web", as Nuvio Web does): the app (`okhttp`) peeks `bytes=0-524287` and
    `bytes=0-262143`; its player (ExoPlayer, under a Chrome user agent) opens every play with a HEAD and a GET with no Range, then
    reads with a Range: the file's end (its index), a 64 KB peek, a small offset. 30 opens on 24 and 25 Dec: every plain GET sent
    `Icy-MetaData: 1`; 29 were read with a Range 0.7 to 13.2 s later, and the 30th came in the same second as the app's own peek (a
    play closed at once). Every play reported.
  - Nuvio Web on a Hisense VIDAA TV's browser: peeks of `bytes=0-65535` and `bytes=0-131071` from the page's script, then the video's
    own `bytes=0-`, then `bytes=N-` on a seek. On a Mac and on Windows (Chrome): `bytes=0-` (on the Mac by script, after an OPTIONS),
    then mid-file. 3 opens on a Mac on 25 Dec read once or twice and said nothing more: before D-DL-3 each was "started a download".
  - Odin on an Apple TV (`OdinApp/1.0`): `bytes=0-1023`, `bytes=0-1310719` and `bytes=0-67108863` (64 MB from the start; on 29 Dec
    the last two over and over, 16 in a minute); on an iPhone (`Odin/…` CFNetwork): `bytes=0-1023`, `bytes=0-262143`.
  - Plezy on a Mac (`libmpv`): `bytes=0-`, once.
  - The command-line check of 29 Dec (`xh`): no Range (front.ts, BY_HAND).
  - Nothing at the download address, and no file read from Streamyfin, Infuse, Kodi, VLC or the AIOStreams apps, that week.
  So every plain read that week (but the check by hand) was a player's, sent Icy-MetaData, and had a read with a Range within 14 s; a
  `bytes=0-` read, or a first read of 8 MB or more from the start (the old `whole`), came only from players.
- And (read from source, not measured here): ExoPlayer, and Media3 after it, asks with no Range for a read from the first byte to the
  end, and with `Icy-MetaData: 1` as it opens a file; ffmpeg (so mpv and players built on it) asks `bytes=0-` with `Icy-MetaData: 1`; a
  browser's video asks `bytes=0-`. Icy-MetaData asks a stream for its titles as it plays: only a media player has use for it. A download
  (a browser's, Android's download manager, an Apple app's download task) asks with no Range at first, and with `bytes=N-` when it is
  picked up again after a pause or a dropped line (inferred, from how they are documented to resume).
- Evidence: Workers Logs, 24 to 31 Dec, read 31 Dec (by path, Range, user agent, device id; no sign-in, no title); prod's fetches over
  the same week (database).
- Confidence: measured, a week of every app the hub saw (Strand for Mac, Nuvio on Android TV, Nuvio Web on a TV, a Mac and Windows,
  Odin on Apple TV and iPhone, Plezy for Mac); read from source for ExoPlayer and ffmpeg. No download was made that week, so a plain
  read's own shape rests on L-DL-01's five, on one Mac.
- Led to: D-DL-4. The hub notes, for each fetch's first three reads, a log line of the app, the read's shape and the user agent's first
  word (front.ts, fetched: `fileRead`), so an app can be checked again from the logs alone.
- Code: `worker/front.ts` (plainly, SEEK_WITHIN, askOf, fetched), `worker/rows.ts` (DOWNLOADED)
- Re-check: when an app the hub has not seen reads a file (`fileRead` lines), after a Strand update, or when a download looks wrong on
  Activity.

### D-DL-A Which version was asked for decides nothing
- Decided: 30 Nov, by the owner.
- Reason: someone downloading picks a version too, so asking for one (PlaybackInfo) cannot tell getting ready from a download.
- Overrules: "PlaybackInfo shortly before a fetch means a player getting ready" (proposed that day).
- Code: `worker/rows.ts` (interestRule)

### D-DL-B A download is interest, however far it got
- Decided: 30 Nov, by the owner.
- Reason: how far a download got mostly reflects the Wi-Fi, not taste.
- Overrules: a proposed "under 25% is not interest" cut-off. How far it got only sets Activity's wording (downloaded, stopped
  at about N%, started a download).
- Code: `worker/rows.ts` (interestOf), `worker/api.ts` (endOf)

### D-DL-C Say no more than was seen
- Decided: 24 Nov, by the owner.
- Reason: a download cannot always be told from a start that failed, and Activity should not claim one it cannot tell.
- Led to: "started a download" where the end cannot be seen; a play the app did not report shows how long its file was read
  for, never a position or a finish (D-DL-2).
- Code: `worker/api.ts` (endOf), `src/activity.tsx`

### D-DL-1 Reads never make a download
- Decided: 7 Dec, by the owner (after L-DL-00 was found wrong).
- Reason: every fetch the 10-read clause caught was a play the app did not report (L-DL-05); no real download ever needed it.
- Rule: a fetch with no play around it is a download only when the app used the download address (`asked`) or read the file
  from its start, more than a peek (`whole`). Built 7 Dec. The 10 that was the clause is now only the write limit
  (front.ts, NOTED_READS).
- Overrules: `reads >= 10` (L-DL-00).
- Settled (8 Dec): a Strand download asks for the whole file with no Range, so it is `whole` and counts (L-DL-01).
- Narrowed (30 Dec): `whole` counts only from an app that downloads so, Strand today (D-DL-3).
- Made general (31 Dec): a plain read counts, from any app, and `whole` no more (D-DL-4).
- Code: `worker/rows.ts` (interestRule)

### D-DL-2 A play the app never reported is shown, as interest only
- Decided: 7 Dec, by the owner (option A of two).
- Reason: with reads no longer making a download, a member whose app never reports would have an empty Activity and nothing
  to seed For you; what was seen should still show, without claiming more than was seen (D-DL-C).
- Rule: a fetch with no play report around it, not a download, with 3 or more reads spread over 5 minutes or more, is shown
  in Activity as a play: "watched about N min" from the first read to the last, its device, and its version when known; no
  position, no bar, no finish. It counts as interest as a download does (For you, Recommended, New for you), never as
  watched: no tick, nothing sent to Trakt or MDBList, no Up Next change. Under 3 reads, or within 5 minutes, it is a player
  getting ready (L-DL-03) and shows nothing. A player opened around it (intro times asked) does not hide it, as it hides a
  download: a player that opened a title and read it that long played it. Built 7 Dec. "For you" says "Because you watched".
  The People page counts it as when they last watched.
- Code: `worker/rows.ts` (interestRule, PLAYED, interestOf), `worker/api.ts` (Activity, silentQuery), `worker/foryou.ts` (because),
  `src/activity.tsx` (unreported), `src/data.ts` (needsOf)
- And (8 Dec, owner): an app with such plays on 3 or more days of the last week and no play report in it is a Needs a look line, told
  once, until it reports again ("Ask them to check <app> is up to date"): one member's app had sent none since 17 Nov.
- Widened (11 Dec, owner): an app that reported a title and then went on reading its file 3 or more times over 5 minutes or more after
  that last report, with no report since (Strand on a Mac: a stop and a tick 7 s in, then 9 reads over 45 minutes to 97% of the file),
  is such a play too, though a report is around it: from the first read after the report to the last, "kept playing about 45 min without
  sending progress". Counted as reads arrive (front.ts, fetched: `after_at`, `after_reads`, migration 0094), so a report since starts it
  again. Interest only, as above. Where the app ticked the title on that device (in the sitting the reads came after, or a tick alone from
  when they began to half an hour after), the tick is its finish and the two are one line ("... · marked as watched"); a ticked sitting
  is never left out as too short (api.ts, sittingsOf). Two such plays from one app in a week (any days: it reports, so the three-day rule
  never finds it) are its own Needs a look line and notification: "... but it stops sending their progress partway through." One is not:
  a long pause can do it once (L-RP-02).
- Code (widened): `worker/rows.ts` (PLAYED_ON), `worker/front.ts` (fetched, lastReport), `worker/api.ts` (silentQuery, sittingsOf),
  `src/activity.tsx` (playedOn, unreported), `src/data.ts` (needsOf), `migrations/0094_fetches_after.sql`

### D-DL-3 A whole read is a download only from an app that downloads so (superseded)
- Decided: 30 Dec, the fix the owner asked for when Activity showed a download on an app that cannot make one (Odin, which has no
  downloads: told by the owner).
- Reason: of 11 fetches prod showed as downloads in the 14 days to 30 Dec, 8 were none: 7 Nuvio Web opens (L-DL-10) and 1 a check made by
  hand, a command-line read (xh, no Range) with a person's Odin sign-in, 29 Dec. Each was "started a download" on Activity, and the
  same rule made the title seen (dropped from suggestion rows) and interest for For you and Recommended for half a year. Two were real
  (the download address, `asked`) and one is not known. Strand alone is measured to download with a whole read (L-DL-01); Streamyfin
  downloads by the download address (L-DL-06); Odin and Nuvio Web make none.
- Rule: a `whole` read with no play heard is a download only from an app on rows.ts's WHOLE_DOWNLOADS (Strand today), by the app the
  fetch's device names. Any app's download address (`asked`) still counts. Read as each fetch is read, so every fetch made before goes
  by it too, with no change to what is kept. Another app goes on the list once its downloads are measured to read so. A `whole` read
  from another app is a player's: three reads or more over five minutes with no play heard is a play the app did not report (D-DL-2),
  as from any app; less is nothing. None of the 8 was (each under 3 reads, or within a minute).
- And (mine, 30 Dec): a command-line tool (curl, xh, HTTPie, Wget, by its user agent) is no app of the person's. Every request it makes
  counts toward their limit and the hub's budget as any does (D-CO-6), but its file reads and opens are not noted, so it is never a
  download, a play, interest or an Activity line. The one seen was a check; a person fetching a file by hand would not show either.
- And (mine, 30 Dec): an app asking a title's intro times (front.ts, opened) moves its fetch's `last` only while no file was read, or
  within half an hour of the fetch's last read (part of the same fetch, as a read then would be). A later open had stretched one fetch
  (22 Dec) from 01:35 to 16:05, so a later play could hide it, a few reads look like a long play, and the next read carry the old fetch
  on rather than start its own. The open kept is the latest, so the old fetch loses its own; that hid only a whole read, which now
  counts only from Strand, whose downloads ask for no intro times.
- Overrules: `whole` from any app (D-DL-1, settled 8 Dec).
- Superseded by: D-DL-4 (31 Dec): the list of apps goes; how the file was asked for decides, whichever app. Its two "And"s stand.
- Code: `worker/rows.ts` (DOWNLOADED, keepBare), `worker/front.ts` (BY_HAND, fetched, opened)

### D-DL-4 A download asks for the file plainly, whichever app
- Decided: 31 Dec, by the owner. Asked "should I make it general, so a download is the download address or a read with no range at
  all, with no app names?": "Yes, but consider everything. make it generally robust so it's great".
- Reason: D-DL-3 named the app (Strand) whose whole reads were downloads, so an app new to the hub, or Strand on a TV, had to be
  measured and listed first. How a file is asked for says it for any app: a download wants all of it from the start and asks plainly;
  a player has to seek, so it names its bytes, at once or within seconds (L-DL-11). `whole` lumped a plain read in with `bytes=0-` and
  large reads from the start, which only players made that week.
- Rule: a fetch with no play heard (no sitting of that title ten minutes either side) is a download when the app used the download
  address (`asked`, played or not), or when it asked for the file plainly (`bare`): a read with no Range and no Icy-MetaData, with no
  read with a Range within a minute before or after it (SEEK_WITHIN), and no player of that device opened (intro times asked) within a
  minute of it. From any app, by no name. How each case is taken:
  - A player's first plain read (ExoPlayer: Nuvio on Android TV): it sends Icy-MetaData, so it is none, even with no seek after (a
    file whose index is at its start); a player that sent none would still read with a Range within seconds, and be none.
  - Two reads of one open noted out of order (the Range first): none, as the minute counts either way.
  - `bytes=0-`, a first read of 8 MB or more, peeks, mid-file reads: none, each a Range (browsers, mpv, Odin, Strand's player).
  - A download picked up again after a pause or a dropped line, `bytes=N-` minutes later: still the download; it is one fetch while
    its reads are under half an hour apart (SAME_FETCH), and a new plain read after that is a new one.
  - A download that sends a Range from the start (one that reads in parts, or `bytes=0-`): none, unless at the download address. With
    3 reads or more over 5 minutes and no play heard it shows as a play the app did not report (D-DL-2): interest all the same, said
    as watching. None was seen (L-DL-11).
  - A cancelled download: one plain read, "started a download", as before (D-DL-C).
  - A version tried in the player, then downloaded minutes later on the same device: a download (D-DL-3 hid it: the open was within
    the fetch). The open counts only within a minute of the plain read.
  - Played later, offline: the download stays a download; a play the app reports later is a sitting of its own.
  - A command-line tool's reads: noted nowhere (D-DL-3's "And", BY_HAND).
  - A read partway into a file that the hub sends on to the address it keeps (D-PL-1, front.ts noteFetch): noted with the app's own
    Range and headers, as any read is, so a player's seek still clears a plain read within the minute.
- Kept: fetches from before 31 Dec (`bare` NULL) are given it once (rows.ts, keepBare, the `once:fetches-bare` marker, from the
  hourly look): Strand's `whole` read is its plain read and every other none, so each stays what D-DL-3 said. Until that runs (an hour
  at most) they are no downloads. `whole` is written no more. A fetch from before reads were counted (`reads` 0) is a download, as it
  was.
- Overrules: D-DL-3's list of apps (WHOLE_DOWNLOADS), and `whole` as a sign of a download (D-DL-1).
- Code: `worker/rows.ts` (DOWNLOADED, OPENED, keepBare, BARE_KEPT), `worker/front.ts` (plainly, SEEK_WITHIN, fetched),
  `worker/forget.ts` (forget), `migrations/0130_fetches_bare.sql`

## Play reports

### L-RP-01 How often apps report a play
- Tags: reports, players
- Seen: Strand every 10 s while playing, and while paused too; Odin every 5 to 6 s, playing and paused (7 Dec). Streamyfin, in
  one session (24 Nov): quiet on a pause, a skip arriving as a pause, position and play at once, no stop on closing. From their
  own source (7 Dec, not measured): jellyfin-web every 10 s, paused too; Jellyfin for Android stops while paused; Android TV
  3 s, 15 s paused; Swiftfin 5 s; Findroid 5 s; Finamp a 150 s heartbeat; the Jellyfin server stops a play it has not heard
  from for 5 minutes.
- Evidence: logs and test plays, 24 Nov and 7 Dec; the clients' source, 7 Dec.
- Confidence: measured for Strand and Odin; Streamyfin from one session, not measured since; read from source for the rest.
- Led to: a pause counts only from a minute, so a skip is no pause (front.ts, watched); a player counts as on for 3 minutes
  after its last report while playing and 45 while paused (PLAYING_HEARD, PAUSED_HEARD: a sleeping Mac reports every 16 to
  17 minutes, L-CO-01); Trakt is told a play stopped after 30 minutes silent (QUIET).
- Code: `worker/front.ts` (note, watched), `src/data.ts` (heardNow), `worker/trakt.ts` (QUIET)
- Home: [players.md](players.md).

### L-RP-02 Plays go quiet
- Tags: reports, players
- Seen: in the week to 2 Dec, 22 of 67 Strand plays never sent a stop, 16 of them left on a pause; the finish came as a tick.
- Evidence: database, week to 2 Dec.
- Confidence: measured, 67 plays.
- Led to: Activity shows what was heard (when it was paused, when it was last heard) and the tick as a line of its own; it
  never makes up the minutes between.
- Code: `worker/front.ts`, `worker/api.ts`, `src/activity.tsx`

### L-RP-03 A failed start silences Strand
- Tags: reports, players
- Seen: when the person's server answered the start of a play 502, Strand sent no progress and no stop for the whole 59
  minutes. A failed progress report does no harm: the next comes 10 s later. 17 of about 9,300 reports from Strand and Odin
  came back 502 in the four days to then.
- Evidence: 4 Dec (logs).
- Confidence: measured, 1 silenced play.
- Led to: a report the server fails (or does not answer within 5 s) is answered 204, as Jellyfin answers it, and sent on
  once more by the hub ([flows.md](flows.md), 4).
- Code: `worker/front.ts` (REPORT_WAIT)

### L-RP-05 A play the person's server took and the hub did not note
- Tags: reports, players, strand
- Seen: 17 Dec, a member on Strand for Mac played an episode from 20:48 to 20:53 UTC. Every report reached the hub (a start, then
  progress every 10 s, each answered 204) and went on to her server, which kept her place (3:57, last played 20:52:30, read as her
  on 18 Dec); the hub noted nothing: no play, no sitting, no line in Activity, while her Continue Watching had it. Her plays that
  afternoon on the same app and device, started the same way, were noted. Workers logs carry no request bodies, so which of the
  hub's two silent drops it was is not known: a report with no `ItemId` (the hub read only that; AIOMetadata takes `itemId` too,
  addon/lib/jellyfin/playstate.ts, bodyItemId), or the title's name not got from her server on every report of those five minutes
  (the first report of a title asks it, and the hub dropped the report when there was no answer; the same look-up answers now).
- Evidence: Workers logs for 20:44 to 21:00 UTC (requests only), the hub's database, and her server's Continue Watching read as her.
- Confidence: measured, 1 play; the cause between the two, inferred.
- Led to: a report is never lost for either: `itemId` is read as `ItemId` (versions.ts, reportedId); a title its server will not name
  is noted all the same, under the name its file was noted with or none, and named by the next report whose look-up answers
  (front.ts, note, namedBefore); and each report the hub cannot note is said in the logs, by its fields' names and the app, never
  their values (`unnoted`, `unnamed`), so the next one shows which.
- Code: `worker/versions.ts` (reportedId), `worker/front.ts` (note, stepOf, reportOf, namedBefore), `worker/kept.ts` (playing),
  `tests/api.test.mjs`
- Re-check: when an `unnoted` or `unnamed` line shows in the logs.

### D-PB-1 The last screen you used wins
- Decided: 14 Dec, by the owner ("go, just build it"), after the evaluation of 13 Dec of one person on two devices, one left paused
  ("The ideal" there, as written).
- Reason: where someone is in a title was the last report from any of their devices. A player left open and paused on one (Odin
  reports every 5 to 6 s while paused, Strand on a Mac every 11 s to 2.5 min) kept saying its old spot while another device played on,
  so the hub's row, Trakt and their own server went back and forth between the two. Their server keeps one resume point a person and
  title, the newest report's, with no guard by device or time (AIOMetadata 4.2.3, read 13 Dec), so it was sent back to the paused spot,
  with a fresh last-played time, and told MDBList a pause there; a finish on the other device was undone (Continue Watching showing it
  again from the old spot; a second watch or a paused spot on Trakt from the old device's stop). A watch session kept the paused
  device as its play and fed the others its old spot.
- Evidence: the code and AIOMetadata 4.2.3's source, read 13 Dec; prod 18 Nov to 13 Dec, read only: 7 pairs of one person's devices on
  one title at once, all peeks of 0 to 9 s on the second: the harmful case not seen yet, and exactly what the owner did on 13 Dec (Odin
  paused on a Mac, on to the phone). The evaluation is kept privately under this id.
- Rule: a report from a device is an action (a start; playing, its position moving; a pause or carrying on; a seek, paused or playing;
  a tick), a heartbeat (paused, within a second of where that device last said, and paused when it said it), or a stop. The title
  follows the device that last acted on it (`plays.screen`, the device's sign-in, never its name). From that device, everything goes
  on as before: with one device nothing changes. A heartbeat from another device only keeps that device's own sitting alive (Activity,
  its 45 minutes, A player left paused, the day's requests): it does not touch the title's row, is not told to Trakt, and is not passed
  to their server, the hub answering the app itself (204), as for a clip's reports (L-MK-03). Its stop (once it has a sitting of the title) ends only its own sitting, where
  it was (only a watch session that device's play holds is let go by it). Anything it does (carrying on, a seek, a play) is an
  action, and the title follows it again from that report. A peek keeps the brief rule (the title follows it, its earlier spot put
  back). Decided from the database (the title's row and that device's latest sitting), never one running copy's memory, as two
  devices can reach two copies: one read, for a paused report or a stop only; a report playing is an action wherever it comes from.
  Rows from before follow the device by its name until a device acts.
- Not covered: two devices of one person both playing the same title at once (rare: the last action wins, as before); what their
  server does beyond what passes through the hub (its own dashboard); apps that send nothing while paused (Nuvio, Streamyfin) send no
  heartbeats, so nothing changes for them. A watch session's play stays on the paused device until it stops or the session ends (moving
  it to the device in hand is the watch-session evaluation's, not built).
- Code: `worker/front.ts` (stepOf, note, front), `migrations/0097_screens.sql`, `tests/aiom.test.mjs`
- Home: [players.md](players.md), [flows.md](flows.md) (4).

### D-ON-1 One meaning of "on", and a stop always ends its own sitting
- Decided: 19 Dec, by the owner ("title accommodations needn't matter with absolute and well defined rules"; "Yes" to a sweep of the
  whole play-report path), after the owner's iPhone showed paused beside the Mac ("watching on 2 devices") after it was closed.
- Reason: whether a player was on was two numbers that disagreed. A paused one counted as on for 45 minutes after it was last heard;
  a report joined its device's sitting only within 30 minutes. Strand on an iPhone, put to sleep paused, says nothing until it is
  opened again: its stop 34 minutes on matched no sitting, wrote nothing (an error, as the batch was empty), and the sitting stayed
  on, paused, beside the Mac that had played the episode on since. The only rule for giving way was one device starting another
  title, so a player handed over to another screen stayed on for its full 45 minutes.
- Evidence: prod, 19 Dec, read only: the iPhone's start and pause at 16:01:50, the Mac's play from 16:09, the iPhone's stop at
  16:36:14 answered 204, then `note reports D1_ERROR: No SQL statements detected`, the only one in three days of logs; its sitting
  still paused, last heard 16:02. The sweep (Rule) showed two first attempts wrong: a paused player still open blinked off each time
  another screen was noted (its own note is once in ten minutes), and "silent since it paused" kept Strand on an iPhone on, as it
  reports while paused for as long as it is on screen.
- Rule: a player is on while heard in the last three minutes playing, or 45 paused, until its person was heard playing something
  else since it was last heard (`moved`): for one paused, anywhere and whatever the title, 90 seconds past its last note
  (MOVED_AFTER); for any, on its own device, as a screen plays one thing at a time. Heard playing is kept per sitting (`played`: the
  last report that found it playing, or ended a stretch it played up to). A paused report from a player another sitting of its
  person has played 30 seconds past (BEHIND_AFTER) is noted at once, so one still open stays on: the other's `played` moves at most a
  minute at a time while it plays, so it is noted again before it could be moved; only a start or carrying on elsewhere moves it,
  for the seconds until its next report. Worked out from all of a person's sittings before any is left off the page (a brief one over),
  so Activity, the People page's dot and A player left paused agree. A stop ends its device's paused sitting for as long as that
  counts as on (45 minutes), as its paused reports carry it on; a start or carrying on after half an hour is another sitting, as
  before. Nothing is written by an empty batch.
- Checked by: a generated sweep (`tests/aiom.test.mjs`, "players on and off by one rule"): runs of reports made up from a seed, from
  one to three of a person's screens (one reporting while paused, as Odin does; phones that may go quiet), every step held to the
  rules (one on per screen at most, none after a stop, on when it just reported, a quiet paused one off once another played and on
  while none has, nothing logged as an error). 300 runs pass; each bug above, put back, fails it. And the owner's evening replayed.
- Not covered: a sleeping Mac's paused Odin, which reports once every 16 or 17 minutes, gives way between its wakes while something
  else of theirs plays, and is on again at each.
- Code: `src/data.ts` (heardNow, movedOn), `worker/front.ts` (note, stepOf), `worker/sittings.ts` (readSittings), `migrations/0099_played.sql`, `tests/entry.ts`
- Home: [players.md](players.md).

## Watched marks, Trakt and MDBList

### L-MK-01 Who marks a title watched
- Tags: mdblist, trakt, aiom
- Seen: AIOMetadata marks a title watched on MDBList at the first progress report at 80% or more; later reports only move when
  it was last watched. The hub tells Trakt start, pause and stop, and Trakt marks it watched at the stop. Each once, none twice.
- Evidence: 30 Nov, test plays of two episodes on the owner's accounts.
- Confidence: measured, 2 plays.
- Led to: the hub sends MDBList nothing for a play (the setup passes it on), and Trakt only start, pause (held under 80%)
  and stop; a stop at 80% or more is kept as watched, and not ticked again within 12 hours; the hub's own finished line is the
  same 80% (D-MK-1).
- Code: `worker/front.ts` (scrobble), `src/data.ts` (PAUSED_MOST), `worker/trakt.ts`

### L-MK-02 A new show's later episodes can have no listed length for weeks
- Tags: aiom, activity, finished
- Seen: a show in its first season listed its first three episodes with a runtime and the five after them with none
  (RunTimeTicks absent from the episode's own page and from the season's list), though those had aired 3 to 7 weeks before. A member
  played all five whole in one evening (each sitting 44 to 49 minutes, the episodes' end): the hub had noted a length of 0 for each,
  so Activity said nothing at the end of the lines and none was ever finished (finished.ts needs a length), as the length was read
  only at a title's first report and never again.
- Seen too: the versions the person's server offers for those episodes (PlaybackInfo) do say a length: AIOMetadata gives each version
  the file's own length when the stream addon reported one, else the listing's, and judges a watch (its MDBList mark) at 80% of the
  player's reported length, else the file's, else the listing's (its playstate.ts, resolvePlaying; Nuvio reports no length but names
  the version). Versions of one episode differ by a minute or two, and the listing can be well off the files: 51 min listed against
  46 to 47 min files for the episode before them.
- Evidence: 11 Dec, prod (read only, the plays and sittings of those episodes); 12 Dec, the same episodes looked up as the test hub's
  Guest through the hub: still no runtime listed for the five, the first three listed; 9 to 16 of the 19 to 23 versions offered for
  each of the five had a length, and each prod sitting's last position was about 99% to 100% of the most common one there. Not checked: whether TMDB
  itself has a runtime (AIOMetadata takes its episode runtimes from its metadata source).
- Confidence: measured, one show, five episodes; AIOMetadata's order read from source (as kept 9 Dec).
- Led to: while a title's noted length is 0, its listing is read once more by the report that opens each sitting, and with none there
  the length of the version the report names is taken, as the app was given it (front.ts, note and sized); the length is kept once
  there is one, and never replaced. Until then Activity says where it stopped or paused as a time and never "finished"
  (src/activity.tsx, told). Rows already at 0 fill in at their next sitting, and Activity then draws and finishes the sittings
  before it by that length too; the plays row, Trakt and picks only count the sittings from then on. The hub still goes by the listing
  first where there is one, the server by the file: they can disagree on finished for a stop between the two lines (not built:
  owner's call).
- Code: `worker/front.ts` (note, sized), `src/activity.tsx` (told), `tests/api.test.mjs`

### L-MK-03 An app marks the file it played to its end watched, the gate's clip too
- Tags: mdblist, trakt, players, reports, aiom
- Seen (13 Dec, staged with the owner, a bug on prod): with their own account paused, the owner pressed play on a film in Strand on a
  Mac. The hub answered with the pause's version, which plays an 8 second clip (front.ts, gateFor). Strand played the clip to its end,
  then sent a tick of the film (PlayedItems), as it does at the end of any file it plays. The hub took it as the person's own tick: the
  film's play row at its full length, Trakt told 'watched', a sitting with parts 'marked' from that Mac; their server took the tick too,
  so MDBList had it watched at the same second. Any clip the gate serves in place of a title does this (the pause's, the daily
  limit's, watching together's), since each is a version of that title as far as the app knows.
- Seen too (prod, read only, 7 to 13 Dec): on 11 Dec a watch-together clip's reports (a start, progress and a stop, none naming the
  gate's version) were noted as the owner's play of the held episode, adding a stretch of 0 to 6 s to their sitting, and a UserData
  post from the same Mac 26 s after the clip reached their server. On 8 Dec, past the daily limit mid-play, Strand's reads of an
  episode were sent to the limit's clip for about 5 minutes; the reports then were dropped by the gate, but Strand kept the clip's run
  as the episode's resume point in its own state (L-PL-01), and the real play resumed 2 min 42 s in. No other false tick: every mark
  from 30 Nov to 13 Dec came after a real play of the same title on the same device (no clip existed before 30 Nov; pauses are not kept
  over time, so 30 Nov to 7 Dec rests on the database alone).
- Evidence: the owner's report and prod's database (plays, sittings, Trakt's record) for 13 Dec; Workers logs 7 to 13 Dec (the clips'
  addresses, marks and reports per person) with the database, kept privately under this id.
- Confidence: measured, one staged case of a tick; two of clip reports and a UserData post getting through. Which apps tick at a file's
  end besides Strand is not known.
- Led to (13 Dec, a bug seen on prod): a clip served in place of a title is not that title. When the gate hands a device its version for
  a title (the title's versions answered with it, or its file sent to the clip), that is kept by hub, person, device (its sign-in) and
  title in the database (`clips`), so whichever running copy the next request reaches knows it. While it is fresh, that device's reports
  of the title (start, progress, stop, the older PlayingItems ones) and its marks of it (PlayedItems either way, a UserData saying
  Played or a spot, Up to Here Watched) are the clip's, the gate lifted or not: answered 204 and dropped, never noted, told to Trakt, or
  sent on to their server (whose AIOMetadata marks MDBList at 80% of what the app plays, here the clip's seconds, L-MK-01). Fresh is 10
  minutes from the clip served or last heard (CLIP_HOLD): the clips run 6 seconds (3 and 8 until 14 Dec) and an app ticks within seconds of a file's end;
  the slowest app reports every 60 to 70 seconds (L-RP-01), so a slow start, a stall or a late tick is well inside it, and a clip left
  paused keeps it fresh by its own reports. It ends at once when that device is given the title's versions from their server or reads
  its file there (a real play: its reports count); else a tick 10 minutes after the clip was last heard is theirs. A report naming a
  version of the title's own (neither the gate's nor the title's id) is a real play and is not looked up; any other report, and any mark,
  costs one read by key. Not covered: an app that plays the gate's version from a title's details without asking for its versions or
  file (none seen), and an app's own resume point kept from a clip (the 8 Dec case: the app's state, never sent).
- The clips: made by `scripts/clips.mjs` from `worker/clips.json` (14 Dec), all three 6 s; the version’s words come from the same file.
- Code: `worker/front.ts` (clipServed, clipHeard, clipsGone, clipOwn, clipAsked, gateFor), `migrations/0096_clips.sql`, `worker/backup.ts`,
  `worker/api.ts`, `tests/aiom.test.mjs`
- Home: [players.md](players.md).

### D-MK-1 One finished line: 80% of the listed length, Trakt's and MDBList's
- Decided: 11 Dec, by the owner (option d of the evaluation that day, on a quiet-play sweep's stop of an episode at 88.9% that Trakt
  counted and the hub did not).
- Reason: the hub said finished from 90% of the listed length; Trakt counts a stop from 80%, and AIOMetadata marks MDBList (and with it
  the app's Next Up, with MDBList sync on) at the first report from 80% (L-MK-01). The hub cannot move either, so its own line was the
  odd one out: a stop between 80% and 90% was watched on Trakt and MDBList and "stopped at 89%" here, with no finish (no instant re-pick,
  no tick for the others in a watch session). One line where the hub decides is one meaning everywhere.
- Evidence (prod, 11 Dec, aggregates only; 126 episode sittings, 29 film sittings; a handful each, not rates): where stops landed. Of
  55 episodes the app ticked as it moved on, 52 had played to 91.6% to 104% of listed (7 to 349 s left, median about 70 s). The 80% to
  90% band, what came next:

  | Stop | Left | Ended by | After | Read as |
  |---|---|---|---|---|
  | 0.800 | 624 s | quiet (sweep) | same episode resumed at once | not finished |
  | 0.887 | 379 s | app stop | next episode within 30 min, never back | finished |
  | 0.888 | 343 s | app stop | next episode within 30 min, never back | finished |
  | 0.889 | 273 s | quiet (sweep) | next episode peeked during it | probably finished |
  | 0.890 | 344 s | quiet (sweep) | same episode resumed 3 h later, finished at 0.913 | not finished |
  | 0.839 (film) | 24 min | app stop | n/a | Trakt counted it |

  90% missed about 3 of 5 episode viewings in the band; 80% counts 2 episodes and the film wrongly, which Trakt and MDBList already
  count, so no new wrong history leaves the hub. No line separates them (343 s left finished, 344 s did not), by share or by time left.
- Rule: finished is FINISHED_AT, 80% of the listed length, stated once (src/data.ts; FINISHED_PCT the same in percent, as Trakt is told,
  and PAUSED_MOST just under it), and every place the hub decides it goes by it: the live `finished` (front.ts, done), Recently Watched,
  seen, Up Next and levels (finished.ts, rows.ts DONE), Activity's "finished" and its week (src/activity.tsx), a rewatch starting over
  (front.ts, watched), picks' partial seeding (D-PK-5), watch-session copies (front.ts, countPast), stand-in pages (kept.ts, resumed: it
  was 100%), carry (carry.ts: a title at 80% to 100% not ticked was dropped; it is now watched), Trakt's late stop (trakt.ts, late), a
  brief sitting's paused spot (briefEnd) and Trakt paused points read back (places.ts, fromPoint). A file longer than listed keeps its own
  rule, 95% (NEAR_END) of the furthest an earlier sitting reached: that point is where someone got to, not the file's end, so a share of it
  well under 1 would finish one that stops early; Trakt is held under 80% for such a title until then, so the two still agree.
  The brief rule (trakt.ts, brief) stands, and is now exact: a sitting resumed from 80% or more was counted at its earlier stop, by Trakt
  and the hub alike.
- And (the same day): the quiet-play sweep recorded every stop it sent as 'stopped', so one it sent from 80% (a watch on Trakt) was
  not known as told: the app's tick within 12 hours added a second Trakt play, Not me could not take it off Trakt, and the daily look
  did not count it as told live. It is recorded as an app's stop is: 'watched' from 80%, dated when Trakt got it.
- To confirm (TEMPORARY, to 8 Jan 2027, readable until 15 Jan): per hub, counts of stops between 70% and 95% and what came next (the next
  episode within 30 minutes, or the same title carried on within 7 days), worked out from the sittings kept anyway (worker/stops.ts,
  GET /api/__report-stops, the manager's). Later, not now: the credits start (MediaSegments' Outro) could only move "finished" earlier.
- To look (TEMPORARY, to 15 Jan 2027): what a member's own server says of one title (watched marks, percent, resume point, Continue
  Watching, Next Up), read as them with the hub's kept sign-in, GETs only, nothing kept; with left=1, the hub's setups left behind and the
  branch of leaving() that holds each (worker/look.ts, GET /api/__look, the manager's).
- Overrules: 90% (FINISHED_AT 0.9) and the stand-in pages' 100%.
- Code: `src/data.ts` (FINISHED_AT, FINISHED_PCT, PAUSED_MOST), `worker/finished.ts`, `worker/front.ts` (note, watched, scrobble, countPast), `worker/trakt.ts` (sweep, late, briefEnd, brief), `worker/kept.ts` (resumed), `worker/carry.ts` (plan), `worker/places.ts` (fromPoint), `src/activity.tsx`, `worker/stops.ts`, `tests/aiom.test.mjs`, `tests/api.test.mjs`

### D-MK-2 Finished keeps its place when a good part is left
- Decided: 30 Dec, by the owner. Asked "Keep the resume spot. A play stopped well before the real end (more than about 5 minutes or 5%
  left) still counts as watched, but keeps its place, so apps resume there.", they said "Yes". What follows is mine, not the owner's
  rule, where not quoted.
- Reason (29 Dec, prod, read only): a member's film, 9,720 s listed, stopped in Odin at about 8,529 s (87.7%). Past the one finished
  line (D-MK-1) it was watched, rightly, and her server (AIOMetadata 4.2.3, which takes a stop from 80% as watched and drops its spot:
  playstate.ts, writePlaystate) then held it Played with position 0, so Odin started the next version of it from the beginning with
  about 20 minutes left. Watched and where to pick up were one fact; they are two.
- Rule:
  - Counts as watched is unchanged: 80% (FINISHED_AT) for Trakt, MDBList, Activity, Up Next, Recently Watched and the rest.
  - Nothing left to resume is new (src/data.ts, spotLeft): a stop past the finished line keeps its spot while the time left before the
    end is more than 5 minutes (SPOT_LEFT) and more than 5% of the title (SPOT_SHARE). Mine: "5 minutes or 5%" read as both, the larger
    of the two, so an episode stopped in its credits keeps none. A 24-minute episode stopped at 90% (144 s left) keeps none, a 45-minute
    one at 85% (405 s) keeps its spot, a 162-minute film at 87.7% (1,191 s) keeps its spot. Of D-MK-1's 52 episodes ticked as the app
    moved on, the median left was about 70 s; the most was 349 s.
  - The end (mine): for a film whose credits the hub knows (film_skips, kept when an app asked for its skip markers: skips.ts), where
    the credits start, so a stop in a film's last scenes before long credits keeps none; else the listed length, or for a file that runs
    longer than listed, as far as it is known to run (plays.over). Read as kept, never asked of IntroDB for this; episodes' credits are
    their server's own and not known here. (finished.ts, spotAfter.)
  - The shape (mine): the spot is written back to their own server after it took the stop (front.ts, spotNow and keepSpot), as an app
    keeps one: a UserData with the position and when, and nothing about watched. AIOMetadata keeps a patch's watched as it was
    (database upsertPlaystate) and reads a position on a finished title as "a rewatch under way" (watched.ts): its Continue Watching lists
    the title there, its details say Played and the position, its Next Up still moves on (Played), and MDBList is not told (only a
    position of 0 clears a spot there). Their server is the one truth every app and list reads, so nothing of the hub's answers is
    rewritten. Chosen over rewriting the hub's answers (details, Resume, PlaybackInfo) because that would miss any list or app that
    reads their server another way, and two places would say where a title is.
  - Written SPOT_WAIT (2 s) after the stop, once the stop is noted, and not when the app ticked the title in that sitting, before the stop
    or in those seconds (mine): an app that ticks as it stops has moved on from it (Strand at Next, or at a file's end), and the tick
    leaves it watched with no spot, as the app meant.
  - The same for a watch session's copies (onTheirServer, countPast), Not me's put-back (putBack) and the stand-in pages (kept.ts,
    resumed): one meaning of where a title picks up.
- Not covered: a title their server takes as watched by its own length while the hub does not count it finished (a file longer than
  listed before the hub knows, or a member's own AIOMetadata line set above 80%); no spot is written for it. Whether Odin and Strand
  pick up at a position on a title also marked Played is read from Jellyfin's own clients (which do), not yet seen on them.
- Picking up from the spot is the same watch going on, one play (closed 30 Dec, asked of me by the session that runs this work: "a resume
  from a kept spot that then finishes must not give Trakt (or MDBList, or Activity) a second play"; the shape below is mine):
  - Such a start: the title was last left finished with its place kept (by this person, on any device, in the last week, with no tick
    since), and the app starts it at that place or past it, 2 minutes before it at most (apps step back a few seconds). Its sitting
    names the one it carries on (`follows`, the one it follows never cut, which tells it from a sitting across a watch session's cut).
  - Trakt hears nothing of it, start, pause, stop or the app's tick (front.ts, scrobble, continues): it counted the watch at that stop.
  - Their server hears neither its start nor its stop: the hub answers them itself (204). It has the title watched already, and
    AIOMetadata tells MDBList of a stop past its line as a viewing (playstate.ts, settle, read on GitHub 30 Dec). Its progress goes on as
    ever: AIOMetadata keeps it in its own table and tells no tracker. Once it stops, the hub writes where it is to their server, as any
    kept place (keepSpot): there, when enough is left, else 0, nothing left.
  - Activity: a line of its own (another time they sat down), said "picked up again, to the end" (or how far), never "finished" a second
    time (sittings.ts, readSittings `carried`; src/activity.tsx). The year counts its time and no second finish (year.ts, herePlayed).
  - Started more than 2 minutes before the place, it is a play of its own, as before; from the beginning, a rewatch.
  - Past the daily limit (D-CO-5, finishing): picking up a finish later is the title reopened, and meets the gate as any reopening
    does; one already under way when the limit comes goes on to its end through the gate, and is the same one watch (mine).
  - Not covered: one counted for a watch session (shared), and one that goes quiet (their server keeps the place its progress left).
- Code: `src/data.ts` (SPOT_LEFT, SPOT_SHARE, spotLeft), `worker/finished.ts` (spotAfter), `worker/front.ts` (note, spotNow, keepSpot,
  onTheirServer, countPast, putBack, carriedFrom, continues, CARRY_BACK), `worker/kept.ts` (resumed), `worker/sittings.ts` (readSittings),
  `src/activity.tsx`, `worker/year.ts` (herePlayed), `tests/aiom.test.mjs`, `tests/api.test.mjs`

### D-MK-3 A tick that ends a play too short to count is the app's
- Decided: 30 Dec, by the owner. Asked "Don't pass on a 'watched' mark that ends a play under 2 minutes, like Strand's when you press
  Next. Marking a title watched when it isn't playing still works as always. This matches how the hub already treats short plays for
  Trakt.", they said "Yes". What follows is mine, not the owner's rule, where not quoted.
- Reason (29 Dec, prod, read only): Strand on the owner's Mac ticked an episode 7 seconds into it as it moved on to the next (the hub's
  sitting "0-7 marked"); their server took the tick, so the episode was watched there (and on MDBList), and when the owner came back to
  it, played it partway (to 274 s) and later opened it again, Strand started it from the beginning. Strand otherwise picks up where their
  server says. The hub already kept such a tick from Trakt (front.ts, scrobble: a brief sitting ends with a pause), and passed it on to
  their server all the same.
- Rule:
  - Too short to count is the brief rule Trakt's side already goes by, unchanged (trakt.ts, brief and briefRun): under 2 minutes
    played, or under half of anything shorter than 4, counted across a watch session's cut.
  - A tick (PlayedItems either address, or a UserData saying Played) ends a play when this device's latest sitting of the title was
    heard in the last minute (DURING, 60 s, the window scrobble already read a tick "during" a sitting by). Then, and only when that
    sitting is too short to count, the hub answers it 204, as it answers a clip's tick (L-MK-03), and it goes nowhere: their server
    (and so MDBList), Trakt, Activity and the hub's record never hear it (front.ts, briefTick). One read, for a tick only.
  - The tick of an episode an app leaves (mine, from the sweep of all history on 30 Dec; the owner's yes was to the 2-minute rule,
    this carries it to the ticks it missed): Strand also ticks the episode it is leaving as it opens the next, whether or not it said it
    played it. With nothing of that episode heard for a while, the tick came with no sitting open: 31 of the 48 ticks with nothing playing
    in the hub's history, all Strand (29 one member's, 2 the owner's), some for episodes never heard played, some heard under 2 minutes.
    On 29 Dec (prod) one read an episode's file, said nothing of it for 7.5 minutes, then ticked it: the next episode's skip markers and
    file came within a second of the tick, its start 6 seconds after.
    - Only where an app could be leaving it: this device played an episode of that show, or read one's file, in the last 3 hours
      (LEAVE_LATELY; a tick alone is no play). Any other tick, such as one from a list on a device that hasn't been on the show lately,
      goes on at once, as always (the owner's own words: "Marking a title watched when it isn't playing still works as always").
      Why 3 hours (prod, 18 Nov to 30 Dec): of Strand's 24 ticks that came with a later episode's start, the time since that device was
      last on the show was under a minute for 16, then 3, 4, 7, 8, 9, 10, 26 and 76 minutes (a play the app went quiet on can run a
      whole episode), and 31 hours for one (an episode only ever heard to start). 3 hours lets that one go; a window long enough for it
      would hold nearly every tick. Seven more such ticks were one season marked in Nuvio, one row a tick in the same second: a tick
      alone is never taken for the next episode's start.
    - Such a tick, of an episode with no sitting of it heard on this device in the last minute, is answered at once, 200 with its
      UserData from their server, ticked (as their server answers a tick), and held up to LEAVE_AFTER (15 s): when this device starts a later
      episode of the same show, or begins reading its file, within that time either side of the tick, the tick left that episode.
    - A tick that left an episode goes on only when the hub heard more than too little of it, by the same brief rule (trakt.ts,
      tooLittle): every sitting of it together, and how long its file went on being read with nothing reported (read 3 times or more
      after its last report, or with no sitting around it: the play Activity calls "kept playing about N min without sending progress").
      Nothing heard, or too little: it goes nowhere, as above.
    - Why the file counts: the case of 11 Dec (prod; tests/api.test.mjs replays it). Strand on a Mac stopped and ticked an episode
      7 seconds in, went on reading its file for 43 minutes, then ticked it again as the next began. The first tick now goes nowhere
      (too little played, as above); the second goes on, so that watch still counts. The sweep's row for it ("never played more than
      7 s here") counted sittings alone.
    - Any other such tick is the person's own: it goes to their server, and is noted as any tick, once the wait is over.
    - What this costs: a tick from a list of a show that device has been on in the last 3 hours reaches their server up to 15 seconds
      late, and a server that answers but then refuses it is no longer seen by the app (it is logged). Films, ticks while the episode
      plays, ticks from a device not on the show lately, and ticks while their server does not answer are as before. What was kept of the person's pages waits for a fresh answer at once, as
      after any change from an app.
  - Anything else goes on as always: a film's tick with nothing playing (from a list or a title's page), one after a sitting that played
    more, Up to Here Watched, and a whole season's or show's.
  - The app moves on as after any answer it took (204 is what the hub has answered Strand's clip ticks with since 13 Dec), and the next
    episode plays and counts as any play. Their server's Next Up goes by what is watched there, so the episode left after 7 seconds is
    next again until it is watched, as Jellyfin's rule has it (nextup.ts).
  - Amends the owner's 11 Dec rule that a ticked sitting is never left out of Activity as too short: such a tick is no longer kept, so
    the sitting is brief and left out once over, as any peek is (mine).
- Code: `worker/front.ts` (briefTick, DURING, leftTick, onShowLately, LEAVE_AFTER, LEAVE_LATELY), `worker/trakt.ts` (brief, briefRun, tooLittle), `tests/aiom.test.mjs`

### L-TR-01 Trakt limits and gaps
- Tags: trakt
- Seen: 429s with a Retry-After of 85 to 590 s, about 70 in 30 hours on `/sync/last_activities` (28 Nov). Shows can come
  without their seasons (2 Dec).
- Evidence: logs, 28 Nov; a read, 2 Dec.
- Confidence: measured.
- Led to: after a 429, nothing is asked of Trakt, for anyone, until the time it named plus a second (a day at most; with no
  time named, 5 minutes, doubling to an hour); a list of shows without their seasons is not taken as what was watched, and
  their history is read instead.
- Code: `worker/trakt.ts` (traktPause, retryOf), `worker/level.ts`

### L-TR-02 Trakt's refusals are not the hub's pace
- Tags: trakt
- Seen: on 7 Dec Trakt refused the hub 112 times (86 separate moments, 3 to 12 an hour all day; together their Retry-After made
  4.2 hours of waiting, the hub said about 3 h). Each was Cloudflare's answer in front of Trakt (server cloudflare, no x-ratelimit),
  asking 16 s to 592 s (184 s typical). 108 of the 112 were the first call that running copy had made to Trakt in its five minutes
  (`calls=1`); none came during a wait, and most came 5 to 60 minutes after the last ended. By call: /sync/last_activities 31 (the
  cron's look, at the start of a run), the calendars of New for you 23, Trakt's recommendations 24, the watchlist 16, plays sent
  (start, pause, stop) 16, the rest 2. No backfill: one read of a whole history.
- Evidence: the copy's Workers logs for 7 Dec (`trakt 429` lines; private evidence under this id).
- Confidence: measured, 1 day. Whose calls they were is not logged (by design), so one person is neither shown nor ruled out; the
  reads that drew them are each a person's own, of several people.
- Led to: the pace is not what draws them: the limit is the address in front of Trakt, shared with others' Workers
  (L-TR-01), and a call is refused even as the first in minutes. Waiting what Trakt asks stays. What helps is fewer calls, each one
  a chance of a wait for everyone: Trakt's recommendations are read every six hours, not every 15 minutes, and New for you's calendars
  hourly (rows.ts, `reads`); what is done with them here (their plays, their limit) still counts at every page.
- Code: `worker/rows.ts` (SERVED, readAge, freshOf), `worker/trakt.ts` (refused, hold)
- Re-check: Background work's "Trakt made the hub wait" over the next days, and the `trakt 429` lines by call.

### L-TR-03 A late stop is dated when Trakt takes it
- Tags: trakt
- Seen: a stop carries no date (Trakt's API reference: scrobble), so Trakt dates the watch when the stop reaches it: one kept
  through hours of faults lands hours after the watch ended. One sent again soon after it got through is not counted twice (409,
  L-MK-01). A stop that met a fault (a 5xx, or no answer) may have got through all the same; one refused with a 429 never did.
  The cron's stop for a player gone quiet is first sent half an hour or more after it was last seen, the end it carries.
- Evidence: Trakt's API reference (scrobble, and history read by start_at and end_at); the outbox's code.
- Confidence: read from documentation and source; not measured on an account.
- Led to: a finished watch (a stop at 80% or more) that waited over two minutes goes to history dated when it ended. Every refusal
  a 429: sent so. After a fault that may have got through, their history is read first (one read, only then), from a minute
  before it ended to now, so a stop dated when it got through is found too: a play of it there, done and nothing sent; none, sent
  so; the read not answered, kept and tried again. Within two minutes of its end it goes again as a stop (owner, 11 Dec).
  Whether Trakt's history shows a stop the moment it takes it is not known, and a read that missed one just taken would add a
  second play. So the read waits until five minutes after the latest try that met a fault (the outbox's `doubt` keeps when that
  was); until then the call is left untried in its place (owner, 11 Dec).
- Code: `worker/trakt.ts` (late, LOOK_AFTER, landed)

### L-MD-01 An MDBList read can come back short
- Tags: mdblist
- Seen: a read of someone's watched titles gave 501 of 4,679.
- Evidence: 3 Dec.
- Confidence: measured, 1 case.
- Led to: MDBList's paged lists are read in one place, each read says whether it read everything (`more`), and a reader acts
  on what is missing only after a whole read.
- Code: `worker/mdblist.ts`

### D-MD-A Adds may be wrong; removals may not
- Decided: 30 Nov, by the owner.
- Reason: an add that is wrong does no harm; a removal that is wrong loses someone's history.
- Led to: sync only adds; a removal goes out only when an app asks for it (a tap), or when someone says Not me to a play counted for
  them while watching together (D-WT-1), never because a read lacked something (L-MD-01). Not me also undoes on their own server what
  the watch session wrote there (owner, 11 Dec), and only that: a watched mark it set, never one they had before.
- Code: `worker/sync.ts`, `worker/front.ts`

## AIOMetadata

### L-AM-01 AIOMetadata counts a list one page long
- Tags: aiom, players
- Seen: AIOMetadata 4.2.3 counts a list as one page more than it has given, until the page it ends on. It gives 50 a page to
  an app asking for more than 100, and reads `Limit=0` as 1.
- Evidence: 4 Dec, with the player test script on a test hub.
- Confidence: measured.
- Led to: once a list's last page has said where it ends, the hub answers pages past it and corrects the count; a count is
  never lowered on a page that goes on (Odin would stop at 50).
- Code: `worker/kept.ts`
- Home: [players.md](players.md).

### L-AM-02 What a failing AIOMetadata looks like
- Tags: aiom, failover
- Seen: during the 2 Dec outage, 404 on routes every server has. The same title ids hold across two 4.2 servers (7 Dec).
- Evidence: logs, 2 Dec; two servers read side by side, 7 Dec.
- Confidence: measured.
- Led to: a 404 on a route every server has is a failure (a list's 404 is put aside); the next server can answer unchanged. Only the
  ids hold: what a server said, or failed to say, about a title is kept as that server's. The facts that order a title's versions (the
  right file first) are asked of the server that gave them, the next one while the one in use fails, and kept by server, so a look-up
  failed in the minutes before a switch is never used after it (12 Dec, from reading the code; the aiom test of step 5 asserts the order).
- Code: `worker/servers.ts` (judge), `worker/front.ts` (factsAt, lookUp)
- Home: [failover.md](failover.md).

### L-AM-03 Extra subtitles come with the first version only
- Tags: aiom, versions
- Seen: OpenSubtitles extras appeared on the first of 30 versions only.
- Evidence: 29 Nov.
- Confidence: measured, 1 title.
- Led to: nothing yet. Ordering versions judges each by its own subtitle tracks, unaware that only the first carries the
  extras; moving another version first may lose them.
- Code: `worker/versions.ts` (followed)
- Re-check: before changing how versions are ordered.

### L-AM-04 AIOMetadata shares a public row's page across setups; one from another addon is kept per setup
- Tags: aiom, cost
- Seen: AIOMetadata 4.2.3 keeps a catalog's page under `catalog:<hash of the settings that change it>:<cacheTTL>:<catalog>`
  (getCache.ts, cacheWrapCatalog): language, providers, adult, age rating and the like, not the setup. So a TMDB row or a Trakt chart
  (Trending, Top Rated, Popular) is asked of TMDB or Trakt once per server, settings and cacheTTL (a day unless the catalog says;
  CATALOG_TTL), whoever's setup asks, not once per person. A catalog from another addon (`custom.`), a Letterboxd list or a
  recommendation row is kept per setup (`catalog:<setup>:...`). Top Rated is TMDB's search by vote average with 500 votes or more and no
  documentaries or news (getCatalog.ts, buildParameters); a setup's age rating is asked of TMDB as US ratings for films.
- Evidence: AIOMetadata's source, 4.2.3 (read 8 Dec, the copy kept privately).
- Confidence: read from source; not measured on a server.
- Led to: step 3's cost is said per hub and limit against per server and settings, not per person (docs/dev/graph.md); the hub's rows
  ask TMDB what Top Rated asked (everyone.ts, TOP_RATED); each setup asks the hub for these rows once per its cacheTTL.
- Code: `worker/everyone.ts`, `docs/dev/graph.md`
- Re-check: after an AIOMetadata update.

### L-AM-05 A setup the server no longer holds answers 401 to its removal
- Tags: aiom, failover
- Seen: seven old setups left on one AIOMetadata server by a 6 Dec move stayed "still to be removed": the server answered 401 to each
  removal, as it answers a read of a setup it does not hold (a read's 401 or 404 already meant lost: native.ts, `lost`). The cleanup counted
  only 200 and 404 as gone, so it would have tried them daily for 30 days and then given up, keys "staying there".
- Evidence: the manager's Servers card and the cleanup's records, 8 Dec (private evidence under this id).
- Confidence: measured, 7 setups on one server; AIOStreams' answer to the same not seen (it says 400 "invalid details" for one gone:
  native.ts, removeSetup).
- Led to: a 401 to a removal counts as gone, on both servers, as reads take it.
- Code: `worker/native.ts` (removed, removeSetup)

### L-AM-06 AIOMetadata shuffles a catalog a page at a time, if the catalog asks
- Tags: aiom, rows
- Seen: AIOMetadata 4.2.3 has one shuffle a catalog can ask for, `randomizePerPage` (types/index.ts, Catalog; its configure page says
  "Randomize items within each page on every load"). The catalog route applies it after the page is read from its cache and
  filtered (index.ts): Fisher-Yates with Math.random (utils/mergedCatalog.ts, shuffleMetas), so each request for a page has its
  titles in a new order and no title moves to another page. For a Jellyfin client the page is marked `randomize` and the Jellyfin
  side shuffles it (lib/jellyfin/items.ts). In a folder, a source catalog marked so has its titles shuffled among the places they
  took; a folder's own `randomizePerPage` shuffles its sources together (lib/jellyfin/collections.ts). Nothing shuffles a whole list,
  or keeps an order for a day. A catalog of another addon is kept by the hash of its address (getCatalog.ts,
  getExternalAddonCatalog: `custom-batch:<catalog>:<hash of sourceUrl>:...`), so a new address is read fresh.
- Evidence: AIOMetadata's public source at tag v4.2.3 (cedya77/aiometadata), read over HTTPS as text, 8 Dec.
- Confidence: read from source; not seen on a server.
- Led to: a row AIOMetadata makes itself, shown shuffled, carries `randomizePerPage`; the hub's own rows say it in their address
  instead, for one order a day over the whole row (learned:D-RW-2).
- Code: `worker/native.ts` (mixedBy), `worker/rows.ts` (SHUFFLED)
- Re-check: after an AIOMetadata update.

### L-AM-07 A title's id comes in two forms: version byte 01 with dashes, 00 without
- Tags: aiom, reports
- Seen: AIOMetadata packs a title's id with a version byte of 1 (byte 13: lib/jellyfin/idsCodec.ts, CODEC_VERSION) and, reading one
  back, never looks at that byte (tryUnpack), so an id with any version byte names the same title. In the plays kept on 9 Dec, every
  id sent with dashes carried 01 and every one sent without dashes carried 00, films and episodes alike; one person had 12 titles under
  both forms, each its own plays row. Which app sends the 00 form is not known from that read (a play row keeps no app).
- Evidence: AIOMetadata's source as deployed (read 9 Dec, the copy kept privately); the plays of one hub read 9 Dec (134 rows: 88
  without dashes, all 00; 46 with, all 01).
- Confidence: read from source, and measured on one hub's plays.
- Led to (9 Dec, the owner: one id form per title): everything the hub keeps by a title's id is kept under the form AIOMetadata writes,
  dashed with 01 (versions.ts, canonical), as it is written: a report, a tick or one taken back, a clear,
  the files fetched and each version's sizes; ids are compared in that form (sameId). What was kept under both forms before was folded
  once by the cron (done on both copies, `once:ids` in runs; the fold's code went 26 Dec): one play row per title (the furthest position, length and point
  reached; the rest from whichever was heard from last; unwatched only if marked after the latest play), its sittings, watching together
  lines, Trakt calls waiting and fetches moved to the one form. Activity then has one line per title. The hub's own ids (here.ts,
  `packed`) were already 01, and are only ever sent to the person's own server and matched against its answer (places.ts, lacking;
  level.ts; hearts.ts; search.ts); episodes are ticked by season and number from their show's listing (level.ts; places.ts,
  `episodes`). A stored id is read as a title by `unpacked` (here.ts) or its first 18 digits (seen.ts), which leave that byte out.
- Code: `worker/versions.ts` (canonical, sameId), `worker/here.ts` (packed, unpacked), `worker/front.ts` (note, marked,
  unmarked, idOf), `worker/places.ts` (lacking), `worker/seen.ts`
- Re-check: after an AIOMetadata update, or if a lookup starts comparing a built id with a stored one.

### L-AM-08 A catalog's cacheTTL of 0 means AIOMetadata keeps nothing of it, and the hub's own times hid what it knew
- Tags: aiom, cost, rows
- Seen: AIOMetadata 4.2.3 (addon/lib/getCache.ts, cacheWrapCatalog) takes a `custom.` catalog's own `cacheTTL` when it is 0 or more,
  and 0 turns caching off for it (`cachingDisabled`): the source is called at every ask, nothing written. The hub told it 300 s for
  Recently Watched and Up Next, 600 for the Watchlist, 900 for Recommended, New for you and Trakt lists, 3600 for a For you place
  (rows.ts, catalogFor, from each row's `ttl`, which is also the hub's own page age between it and Trakt). So while the hub's answers
  were direct (a watch recorded at once; Recently Watched and the rows made from what someone has seen read fresh at every ask), the
  apps saw them only after a lag the hub had set, and a kept copy remade three quiet minutes after a watch (kept.ts, QUIET) could
  read that old answer.
- Evidence: AIOMetadata's source, 4.2.3 (read 14 Dec, the copy kept privately). Rows read measured in tests/aiom.test.mjs (local
  D1's `meta.rows_read`, every statement of the request and of its work after the answer, the second of two asks; worker/reads.ts):

  | One answer | Rows read | With Trakt connected | With 3,000 titles more finished here |
  | --- | --- | --- | --- |
  | Recently Watched | 11 | 14 | 312 (its latest 300 plays: rows.ts, HERE) |
  | Up Next | 8 | 10 | 8 |
  | Watchlist | 20 | 33 | 20 |
  | A For you place | 25 | 42 (its seen read twice while Trakt's history is not yet whole) | 3,026 |
  | Recommended (kept 15 minutes, for comparison) | 20 | 23 | 3,021 |

- Confidence: read from source; not measured on a server. The rows read measured locally; prod's plays per person not read here
  (L-CO-03 met someone with 3,090).
- Rule (the owner, 14 Dec): a row gets cacheTTL 0 only when something the person does in an app changes it at once. A row whose
  inputs are themselves on a clock keeps its ttl.
  - cacheTTL 0: the Watchlist and its MDBList side (adding from an app is the signal), Recently Watched (a watch is the signal), Up
    Next (a finish is the signal; D-GR-1 already reads the page right after), the For you places, Right now included (a finish
    reworks them at once).
  - Their own time: Recommended (its reads every 6 hours, its seeds with the nightly and marked runs, so a finish changes it only by
    dropping one title; the busiest row, about 977 asks a day), New for you (calendars, read hourly), their own and liked Trakt lists
    (the hub's pages on a 15-minute age), and everything everybody's: Trending, Top Rated, Popular, the Services, Genres and Mixed
    Genre folders, shared lists.
- Led to (14 Dec): rows.ts `follows` on those rows and setupTtl (what the setup is told), apart from `ttl` (the hub's page age, as
  it was); SETUPS_VERSION 23, so the cron saves each hub's setups again once (foryou.ts, catchUp) and every setup takes it with nobody
  touching anything. The kept copies' remake at QUIET stays one, and now reads a true answer. Cost: at most one more ask of the rows
  address for each app row-page ask (about 7,100 a day in prod, against about 42,000 Worker requests of the Free plan's 100,000).
  Recently Watched, Up Next and the Watchlist read under 40 rows an ask; Recently Watched no more than about 310 however long the
  history. A For you place reads one row for every title the person finished here (seen.ts, seenAsk), so for someone with thousands
  it is thousands of rows an open, several places a Home: past the 200 looked for, and the one cost to watch against the 5 million a
  day. Not built (proposed): what they have seen kept as one row by hub and person, written as a play finishes or is marked (beside
  the `seen` row rows_cache keeps already), so a For you answer reads it and the plays since it, not every play.
- Code: `worker/rows.ts` (Served `follows`, setupTtl, catalogFor), `worker/native.ts` (SETUPS_VERSION), `src/graph.ts` (kept `cache`),
  `worker/turn.ts`, `tests/aiom.test.mjs`, `docs/dev/graph.md`, `docs/dev/flows.md`
- Re-check: after an AIOMetadata update (the override chain in cacheWrapCatalog), or when a row's inputs move off or onto a clock.

### L-AM-09 For half a minute after a change AIOMetadata may answer from the setup as it was, and a search it doesn't hold comes back as the most popular titles
- Tags: aiom, rows, site, kept
- Seen: first on 4 Dec, building the kept copies (kept.ts, `saved`, commit 1b858709): after a person's setup was saved, or a
  tracker's change made, AIOMetadata could answer by the setup as it was for about half a minute. Noted then in kept.ts alone, never
  here; the copies their apps are answered from keep nothing for SETTLE (60 seconds) after either. Seen again on prod, 29 Dec: a
  member added a country's films row (a TMDB search) to their Home; on the site it showed Spider-Man, Interstellar and Home Alone (its
  kept preview: 20 posters, the same titles as TMDB's popular films that week), while their apps had that country's films. The
  Worker's log: the save, its sync (the setup written, AIOMetadata answering 200), then the site's preview about one to three
  seconds later. The same steps for the country's shows row a few seconds on came back right. The preview had no such wait, and the
  row's fingerprint was already the new one, so the wrong answer was kept as the row's for its hour (D-HM-5). Their apps were not in
  that window (their Apple TV opened Home about eight minutes on); no other kept preview of the hub's 267 held that list.
- Evidence: AIOMetadata 4.3.2, the version the hub's server reports (its /health; source at tag v4.3.2, commit f321aa7, kept
  privately):
  - addon/lib/getCatalog.ts:1089-1112: a `tmdb.discover.*` catalog is looked up in the setup by id and type (1092); with none found its
    parameters are empty (1108-1112), so TMDB's discover answers with its defaults, the most popular titles, as a 200. The catalog route
    (addon/index.ts:5097-5140) has no 404 for a catalog the setup lacks, and catalog answers carry no ETag (index.ts:534-538), so
    nothing in an answer says which setup made it.
  - addon/lib/configCache.ts:21: each running copy keeps a setup it read in memory for 30 seconds (CONFIG_MEMORY_TTL_SEC), over a
    shared copy of 300 (line 19). A save (addon/lib/configApi.js:859-862) writes the shared copy and its own memory only; nothing tells
    the others. And a read already under way when the save lands can write the old setup back (getOrLoad: `set` leaves it in flight),
    into the shared copy too, for up to 300 seconds.
- Confidence: the wrong answer, its timing and the code are seen; which of the two paths gave it is not (how many copies that server
  runs is not known from outside: its answers say nothing of it). The server is a public one the hub does not run.
- Rule (mine, 30 Dec, not the owner's): one wait for everything that reads what a person's setup says, kept.ts's SETTLE. The site's
  preview asks for a row only once the hub's copy of the setup holds it (its fingerprint), and not within SETTLE of a save that made
  it new or changed it: its last look stays meanwhile, and the answer says when to look again (`again`), which the page does.
- Root, not the hub's to fix: in AIOMetadata, a catalog a setup does not hold should answer empty, and a save should reach every
  running copy. Drafted as an issue for cedya77/aiometadata (kept privately); not sent: it waits for the owner's OK. With the first,
  a stale read gives nothing, which the hub never keeps (kept.ts; previews keep only a real answer), so apps would be safe too: today an
  app's own ask in that window gets whatever AIOMetadata answers. An app learns its rows from the setup itself, so a new row mostly
  shows nothing yet rather than the wrong titles; the preview, asking for the row by its id, met the fallback head on.
- Led to (30 Dec): holding the preview to the setup's fingerprints showed one more way it asked for a row the setup lacks: a person's
  old `trakt` flag (from when AIOMetadata's own Trakt was read) made it ask AIOMetadata's Trakt rows (trakt.watchlist and the like)
  where their setup has the hub's. Their Trakt is now the hub's connection alone in the preview too, as in the sync.
- Code: `worker/kept.ts` (SETTLE, saved), `worker/native.ts` (previews), `worker/api.ts` (previews route), `src/App.tsx`,
  `src/pages.tsx` (PersonPage, GroupView), `tests/aiom.test.mjs`
- Re-check: after an AIOMetadata update (its config cache, or how a catalog it doesn't hold is answered), or if the hub's setups move
  to a server whose cache is set longer.

### D-AM-1 Everybody's rows are the hub's, with a stand-in each
- Decided: by the owner (step 3 of docs/dev/graph.md, approved); built 8 Dec.
- Reason: Trending, Top Rated, Popular and the Mixed Genre folders were each person's AIOMetadata setup's, on its own cache: nothing
  stood in when TMDB, Trakt or a list failed, and a hub on another server or a failover had nothing kept of them.
- Rule: the hub makes them once per hub and content limit (everyone.ts): Trending from Trakt's chart (TMDB's trending of the week
  standing in), and under a limit TMDB's rated search (Trakt's chart standing in); Popular from TMDB (Trakt's trending standing in);
  Top Rated from TMDB (Trakt's popular standing in); Learning Corner from its MDBList list (their setup's own read of it after the hub's,
  in the folder). Answered from what is kept, made again behind. A stand-in is read only once the row's own source has nothing within its
  keep. Under a limit a film TMDB's rated search found passes until its own rating is known (limit.ts, `fits`). The other Mixed Genre
  folders are Letterboxd lists the hub cannot read: left as they were (AIOMetadata reads them through a StremThru server; using it from
  the hub would be a new outside service, for the owner to decide).
- Code: `worker/everyone.ts`, `worker/rows.ts` (rowOf), `worker/native.ts` (plainOf, homeOf, everybodys), `worker/limit.ts` (ratedBy)

### D-AM-2 One show's Next Up: set right by Jellyfin's rule, for now, only where the server's answer differs
- Decided: 20 Dec, by the owner ("yes too, temporarily i think? until the server behaves correctly"), with an issue to AIOMetadata.
- Reason: Plezy puts one show's Next Up (`/Shows/NextUp?seriesId=`, Limit 1) on the show's Play button. The owner's server, AIOMetadata's
  (as it says, 12.1.0), answered with the first episode never marked played: a show watched to Season 2 Episode 7, with Episode 8 under
  way, said Season 1 Episode 3, never marked anywhere the server reads (its Trakt mark came another way). The whole Next Up row and
  Continue Watching were right.
- Evidence: prod, 19 Dec, read only, as the owner: the show's episodes with their marks (S1E3 not played, S1E4 to S2E7 played, S2E8 at
  9 min 39 s), and the server's answers: with seriesId, S1E3 (EnableRewatching too); with EnableResumable=false, none; the row without
  it, nothing of the show (it was in Continue Watching as S2E8). Hub logs 19 Dec 20:29 to 22:49: the per-show call came from Plezy alone
  (3 calls); Odin asked only the whole row (54); Strand and Nuvio asked for no Next Up in that time; Streamyfin was not seen.
- Rule: Jellyfin's, read from its source (NextUpService, TVSeriesManager.DetermineNextEpisode): the furthest episode played, by season
  then episode, specials left aside; the first one after it not played; with nothing played, the first episode unless
  DisableFirstEpisode; with EnableResumable off, a next episode already under way means none. The hub passes the request on as ever,
  reads the show's episodes as the person beside it (without versions, so the app waits no longer), and only when the server's answer
  differs from the rule's answers by the rule, the episode read whole when the app asked for its versions. Not judged, left as the
  server gives them: asked with EnableRewatching (Jellyfin then goes by the date last played), an answer that is not one of the show's
  numbered episodes, or one whose episodes could not be read. Each answer set right is counted by hub and day (stream_counts.nextup).
- Temporary, on purpose: once the server answers by the rule, a second place deciding what is next could only ever disagree with it.
  Remove (worker/nextup.ts, its use in front.ts, its test) once AIOMetadata answers by the rule and the count has stayed at nothing for
  two weeks; looked at by 31 Jan 2027 (NEXTUP_UNTIL). The column stays, at 0, as migrations only add.
- Code: `worker/nextup.ts`, `worker/front.ts`, `migrations/0100_nextup.sql`, `tests/aiom.test.mjs`

## Hosting and cost

### L-CF-01 Cloudflare limits and logs
- Tags: cloudflare, cost
- Seen: no warning before the free plan's daily limit, which the whole account shares (30 Nov). Workers logs keep 3 days and
  hold `api_key` in addresses; the wrangler sign-in cannot read them (24 and 28 Nov). Static assets ignore Range, so the gate
  clip is served by the Worker (30 Nov, an iPhone).
  The keys in those addresses are redacted by the log pipeline before the log is kept (7 Dec): in 6 hours of the copy's Workers
  logs (7,618 events), `api_key=` appeared 1,969 times and `apikey=` 580, every value REDACTED, none raw, and no `token=` at all.
  The 28 Nov reading saw the name `api_key`, not a key.
- Evidence: the dashboard and logs, 24 to 30 Nov; the 7 Dec log read (6 h, 7,618 events).
- Confidence: measured.
- Led to: [limits.md](limits.md); the clips served by the Worker; [PRIVACY.md](../../PRIVACY.md)'s line that keys found in addresses
  are blanked before the log is kept holds (no longer disputed).
- Code: `worker/front.ts` (gateClip), `worker/index.ts`

### L-CF-02 A Worker cannot call another on its own workers.dev subdomain
- Tags: cloudflare
- Seen: the hub's calls to a refresher on the same account's workers.dev subdomain (the hub's refresh address) never reached it: the
  hub recorded 4xx answers, while the refresher's own analytics showed none of those requests, only its 202s to calls from elsewhere.
  A Worker's fetch to another Worker on the same zone or subdomain is not sent out unless the caller has the compatibility flag
  `global_fetch_strictly_public`, which routes its fetches as from the public internet.
- Evidence: 8 Dec, the hub's record of its calls and the refresher's analytics, side by side; Cloudflare's documentation of the flag.
- Confidence: measured, 1 refresher; fixed on the deployed copies by setting the flag (8 Dec).
- Led to: the flag in `wrangler.jsonc`, so every copy, and every new one, has it. Nobody setting a refresh address needs to know.
- Code: `wrangler.jsonc`, `worker/notice.ts`

### L-CF-03 A request cut off at a limit leaves what it began dead for every other request
- Tags: cloudflare, cost
- Seen: 7 Dec, 17:30 to 22:30 (Workers logs: 10,257 events, 6,458 invocations, 46 of them failed, 3 members' apps and the manager's
  page). 26 invocations were stopped at the Free plan's 10 ms CPU limit (9 to 15 ms CPU each), in two short windows (18:52, and
  19:10 to 19:15), while 930 requests that evening went past 10 ms and passed, and the same person's identical requests had passed an
  hour before: the limit is enforced at Cloudflare's discretion. Right after the 19:10 kills, 16 requests of one person for a
  title's details answered 502, each logging "This promise was created by a request that has since ended, so it can never settle":
  the look-up that orders a title's versions (front.ts, lookUp) was kept in a module-level map as the promise of the request that
  began it, an hour, and that request had been cut off. A later request awaiting it got that rejection, uncaught, and the whole
  answer failed with it; it stopped by 19:13 (most likely that running copy was replaced). At 21:11 to 21:16, 4 invocations of an
  unpaged `/Shows/{id}/Episodes` from one app (one kept that minute was an ordinary show, about 200 KB), while another person paged a
  show of 1,200 or more episodes at the same moment, ran out of the 128 MB memory limit, which requests running together share (415 to 1,470
  ms CPU): the whole list was held and rewritten as whole texts several times in one request, and parsed and serialized again to keep
  a copy that its size then ruled out.
- Evidence: the Workers logs of that evening (sanitized), and the code at the deployed versions; kept privately under this id. None of
  the day's deploys touched the code involved. Not reproducible locally as a kill (the local runtime enforces no CPU limit): the
  rejection is reproduced by a test that leaves such a promise where a later request finds it.
- Confidence: measured (logs, all 46 failures); why the CPU limit was enforced in those windows alone: unknown.
- Led to: what the hub adds to an answer on its own account (the order of a title's versions) never fails the answer: a look-up that
  fails is one that found nothing, and the versions come in the server's order. What a running copy keeps from one request for the
  next is an answer once it came, never the promise of one (a look-up's facts, the TMDB key, the vocabulary, the vault's and the
  marks' keys, the sets of libraries); a promise another request may have begun, to share one call among requests that come
  together, is waited for a bounded time (util.ts, borrowed) and the request then does the work itself, its own becoming the shared
  one; and a "this is under way" note held for another request is let go after a while. ([development.md](README.md), What a
  running copy keeps.) A long answer's size is seen to before anything is done to keep a copy of it, and its addresses and ids are
  rewritten in one pass: on the work of one request with an unpaged list of 1,500 episodes (measured offline on the Worker's own
  functions, before and after), 3.7 MB plain from 21 ms and a 44 MB peak to 7 ms and 7 MB, 13 MB with versions from 99 ms and 145 MB
  to 23 ms and 25 MB, the answer byte for byte the same. And what the app is told when the hub itself fails a request no longer
  blames the server behind it ("The server behind this hub did not answer", which all 16 of these said): "Something went wrong here.
  Try again in a moment." The hub's error lines on a request say which kind of request it was, in a word of the hub's own (versions,
  items, api:people…), never anything of its path, since these said only "front".
- Code: `worker/front.ts` (rightFirst, lookUp, fetched), `worker/util.ts` (borrowed, vaultKey, routeOf, loggedOn), `worker/kept.ts` (ownViews,
  sharedViews, together, movedNow), `worker/search.ts` (wordsKept, warm, keyOf, searchFor), `worker/trakt.ts` (read, deliver),
  `worker/servers.ts` (mark), `worker/rows.ts` (openedBy), `worker/index.ts`

### L-CO-01 What an hour of watching costs in requests
- Tags: cost, players
- Seen: about 350 requests an hour of watching on Strand or Nuvio, about 620 on Odin. An Odin left open overnight sent about
  2,600. Odin asks for its libraries two or three times as it opens, and the newest films and shows twice. A sleeping Mac
  reports only as it wakes, every 16 to 17 minutes (4 Dec).
- Evidence: logs, 30 Nov (a first rough count) and 4 Dec.
- Confidence: measured.
- Led to: the busy-day rate of 400 an hour until a hub has its own (requests.ts); the same request asked again while the
  first is on its way is one call (kept.ts, together); Needs a look names a player past a thousand reports in a pause.
- Code: `worker/requests.ts`, `worker/kept.ts` (together), `worker/api.ts`, `src/data.ts` (needsOf)

### L-CO-02 What the database reads, and what makes SQLite read it all
- Tags: cost, cloudflare, database
- Seen: the hub's database read 2,910,000 rows on 7 Dec (58% of the Free plan's 5,000,000) at 12 people, 0.86 to 1.7 million on the
  days before. Eight statements read two thirds of it, each reading far more rows than it returned: whether a fetch is interest (a
  NOT EXISTS over all of a person's sittings, and an EXISTS over all of their fetches, for each fetch: about 1,000,000 with the cron's
  hub-wide look); trimming a person's kept copies with window sums over all of them on every write (about 400,000, nearly always to
  let none go); what someone has seen taking each history page apart with json_each, one row read for each title, on every For you row
  served (about 320,000); and Background work's status, the watching rate and a LIKE over kept previews on each page the manager opens.
  What D1 counts as a row read is every row SQLite steps over, in a table or an index, and every element json_each yields.
  How SQLite's planner (D1's, as the local workerd's, with no ANALYZE) gets there, each checked in the local database:
  - An index on an expression (`replace(lower(item), '-', '')`) is not used for a comparison with a column that has an affinity
    (fetches.item, TEXT): the expression has none. With the same CAST on both sides it is.
  - `hub = ? AND (A OR B)`, or the same with `hub = ?` written in each branch, is read by the key's `hub` alone: every row of the hub.
    With `+hub` (or an owner in each branch) each branch is looked up by its own index.
  - A condition that names no table of the scan (a guard on a count kept elsewhere) is still tried on every row of the scan. Read as a
    table joined first (`(SELECT 1) LEFT JOIN kept_people c … CROSS JOIN kept k`, the guard on `c`), it is tried once.
- Evidence: Cloudflare's d1QueriesAdaptiveGroups for 1 to 8 Dec (rows read and calls by statement); each fix measured on the local
  database (Miniflare's D1, the same engine) with a hub of prod's size, and by the tests through the Worker's own count
  (worker/reads.ts, /api/__test/reads). Private notes under the same id.
- Confidence: measured.
- Led to: migrations 0081 (interest by index), 0082 (each person's copies counted as written, by trigger), 0083 (history pages carry
  their titles' ids); secrets and kept previews read by key; the watching rate kept ten minutes a running copy; the Worker counting
  its own reads, with a Needs a look line past 70% of the Free plan's ([limits.md](limits.md)).
- Code: `worker/rows.ts` (interestRule, HISTORY_OF), `worker/kept.ts` (keep, prune), `worker/seen.ts` (seenAsk), `worker/recs.ts` (scan),
  `worker/native.ts` (setupsOf, previews), `worker/check.ts` (vaultQuery), `worker/api.ts` (state), `worker/reads.ts`,
  `worker/requests.ts` (rateAsk)

### L-CO-03 What the picks cost
- Tags: cost, picks, database
- Seen: with the local scale harness (one hub, a third synced, 100 plays each, 5-minute runs, day 1), a pick read about 21,800 rows at
  100 people and 11,600 at 50, 75% of the background work's reads at 100 people (5.9 million rows a day, past the Free plan's 5
  million). Nearly all of it plays: the two reads of a person's latest 300 plays (what they watched, rows.ts HERE, and where, foryou.ts)
  went by plays_recent (hub, updated): SQLite (no ANALYZE) took it for `hub = ? AND person = ? ORDER BY updated DESC LIMIT 300` over the
  primary key, so it stepped over the whole hub's plays newest first until 300 were theirs, all of them for anyone with fewer; and
  what they have seen (seen.ts) read every play they ever finished twice a pick (their seen turn read it before seeing it was not due),
  at about two rows a play (its GROUP BY sorted every play once more).
  Corrected 8 Dec: this entry first said about 1,030 rows a pick, "over half of it the person's own plays read twice, about four rows a
  play". The harness then wrote everyone's history under a hub id of `undefined` (the state answer carries no id), so people had about
  four plays on the hub and the hub-wide reads looked like a per-play cost. Fixed in the harness (the id read from the database).
  The harness also dated each run's history and setup by the clock as it ran, so two runs of one code differed by seconds, and at 100
  people in 8 of 200 picks; now from the day. After the change (e99bacc): about 1,110 rows a pick at 100 people (1.47 million rows a
  day), 1,170 at 50 (0.60 million), and about 6,900 for someone with 3,090 plays (17,950 before, on a hub of six such people); the
  picks the same (one at 100 people made 20 minutes later, the order of who goes next following the clock).
  The same trap, hub-wide (8 Dec): sending the setups asked who had played anything as `SELECT DISTINCT person FROM plays WHERE hub = ?
  UNION SELECT DISTINCT person FROM fetches WHERE hub = ? AND title IS NOT NULL`, every play and named fetch of the hub (10,363 rows a
  send at 100 people, 798,000 a day: 54% of the day's reads, 66% of the background work's, once the picks were fixed). Asked of each person with the
  people instead (`CASE WHEN EXISTS (their plays) THEN 1 WHEN EXISTS (their fetches with a title) THEN 0 END`), SQLite's plan is a
  SEARCH of plays_person_recent (hub=? AND person=?) and of a partial index of named fetches (hub=? AND person=?), each EXISTS
  stopping at its first row: 100 rows a send. Without the partial index it took fetches_person_at (hub, person, at), where titles
  opened and never fetched (no title, `at` 0) come first, so someone who only opened titles read them all. The day at 100 people:
  1.49 million rows read before, 0.69 million after; at 50, 0.60 and 0.35 million.
  And on two answers (8 Dec): when each person last played (Activity's `last`, for the People page, Hub's Health and Activity) was
  `SELECT person, max(updated) FROM plays WHERE hub = ? GROUP BY person`, every play of the hub (117 calls on prod on 7 Dec, 113 rows
  each: the hub's plays then; 13,003 rows a call on a local hub of 13,000 plays and 12 people). Asked of each person with the
  people (`(SELECT updated FROM plays WHERE hub = ? AND person = p.id ORDER BY updated DESC LIMIT 1)`), the plan is a SEARCH of
  plays_person_recent (hub=? AND person=?) for each: 23 rows (199 at 100 people), and not asked at all for the answers that do not carry
  it (a person's or a group's Activity of the manager's, an earlier week). Whether someone here has a title, for an empty answer to a
  title's versions (servers.ts, countStreams), was `hub = ? AND item = ?` over plays and fetches, which no index has: a title nobody had
  read every play and fetch of the hub (20,707 rows). Asked of each person by the tables' own keys (hub, person, item), it is 12 rows,
  one a person (100 at 100 people); a key looked up and not found reads none. No index on (hub, item): it would be written with every
  new play and every fetch row, a title opened in an app included, for an answer that only comes when a title has no versions.
- Evidence: the harness's runs of a3b4e5e and e99bacc at 6 (3,500 plays of history each), 50 and 100 people, 8 Dec, each run's
  `pick_days` and `foryou` compared row by row (a first run with the index oldest first changed one person's seed: plays of the same
  second came the other way round); each statement measured on a local hub of 13,000 plays (Miniflare's D1). Who played: the
  harness's runs of 05464cd and 55e997c at 50 and 100 people, the played and fetched sets compared in each run's database; the plans
  and rows of every statement asking for named fetches (Activity, Needs a look, Recommended's scan, a person's setup) with and
  without the partial index, on a local hub of 100 people, 8,000 plays and 7,700 fetches, 5,000 of them opened and never fetched
  (only the per-person EXISTS changed plan). Kept privately. Last played and who has a title: EXPLAIN QUERY PLAN and `rows_read` of
  each statement before and after on a local D1 (wrangler's, the same engine) with 13,000 plays and 7,700 fetches (5,000 opened and never
  fetched) at 12 and at 100 people, the answers compared; prod's calls from d1QueriesAdaptiveGroups for 7 Dec; the tests through the
  Worker's own count.
- Confidence: measured (local, Miniflare's D1).
- Led to: migration 0085 (plays_person_recent, newest first like plays_recent, so plays of the same second keep their order: read the
  other way, one person's pick took another seed); one read of the latest plays a pick (HERE carries `place`); the seen turn reads what
  is kept before reading what they have seen; each title taken once in the Worker, in the order the GROUP BY gave
  ([limits.md](limits.md), What the picks cost); who played asked of each person as the setups are sent, and migration 0087
  (fetches_titled) ([limits.md](limits.md), What sending the setups costs); when each person last played, and whether anyone here has a
  title, asked of each person, with no index more ([limits.md](limits.md), When someone last played, and who has a title).
- Code: `worker/foryou.ts` (gathered), `worker/rows.ts` (HERE, hereOf), `worker/seen.ts` (seenAsk, once, refreshSeen),
  `migrations/0085_plays_person_recent.sql`, `worker/native.ts` (WHO_PLAYED), `migrations/0087_fetches_titled.sql`, `worker/api.ts`
  (activity, `last`), `worker/servers.ts` (countStreams)

### L-CO-04 An episode's facts come from its season's list, not the whole show's
- Tags: cost, cloudflare, versions, aiometadata
- Seen: to order an episode's versions (versions.ts), the hub asked the person's server for the show's whole episode list
  (`GET /Shows/{id}/Episodes`) and parsed it in the request; kept an hour in each running copy for each person, so the first episode a
  person opened of a show in each copy each hour carried it. AIOMetadata 4.2.3 lists every episode whole (its overview, art, user
  data and two placeholder versions; it does not read `Fields=`), about 3 KB an episode: a show of 1,200 episodes or more (as in
  L-CF-03) is a list of 4 MB or more. That route takes `Season=` (a number) and `SeasonId=`, and ignores `SeasonNumber=`; its
  `/Shows/{id}/Seasons` names the seasons, with no dates.
  Measured offline on the Worker's own functions, with 1,500 episodes shaped as AIOMetadata builds them (4.7 MB), what the look-up
  does in a request (parse, keep the few fields it needs, work out the episode's facts): 11 ms (median on a laptop) and about 7 MB
  held before; with the Seasons list and three seasons of 60 episodes (the episode's own, the first and the last), 0.58 MB read, 1.1 ms
  and under 1 MB; an episode of another season after it, 0.19 MB and 0.7 ms. With seasons of 200 episodes, 1.25 MB and 2.2 ms.
  Other titles from other seasons decided one version in the versions study's 125 episode lists: a special (an unaired pilot) whose
  right file carries the title of season 1's first episode, which that title had moved down. A season's own years would have been
  wrong: 109 versions in 49 of those lists name the show's first year, which in a later season would read as another show's.
- Evidence: AIOMetadata 4.2.3's source (`addon/lib/jellyfin/index.ts`, its Episodes and Seasons routes; `items.ts`, buildEpisode),
  read 11 Dec; the offline measure (above); `tests/versions-study.json.gz` read with episodeFacts' rules; the aiom test of a long show.
- Confidence: read from source; measured offline (the local runtime counts no CPU per request).
- Led to: an episode's facts come from its season's list (`Season=`), and its other titles are that season's; the show's years are
  still the whole show's, from the first and the last season (1 and up) whose episodes say when they aired, as the whole list gave
  them while seasons aired in their order. Each list is kept by hub, person, show and season. The whole list is asked for only for an
  episode whose id names no season, that its season's list does not hold, or whose show's seasons or years these do not give.
- Code: `worker/front.ts` (factsFor, packedKind), `worker/versions.ts` (episodeFacts, airedYears)

### L-CO-05 A look that finds nothing reads everything it could have found
- Tags: cost, database
- Seen: prod read about 2.4 million rows on 27 Dec at 18 people, about 130,000 a person, where 8 Dec's fixes had left about 37,000
  (L-CO-02, L-CO-03). The Status statement was no longer it (749 rows a look, from 3,292 on 10 Dec). Three reads that grow with the
  hub, each read far more than it returned:
  - **When an app that stopped reporting last sent a report** (api.ts, silentQuery): `max(s.updated)` over sittings by hub, person and
    device was read by sittings_recent (hub, updated), the hub's sittings newest first until one was that app's. For an app that never
    sent one, that is every sitting of the hub, and twice a look (the column and the HAVING each ask it). On 27 Dec one person's Mac
    played on three days without a report: 1,840 rows a look on prod, on each Status page, each member's page and each Needs a look,
    425 a day, about 507,000 rows, a quarter of the day. It allowed itself the walk (tests/plans.mjs, HUB_WIDE) on the reasoning that it
    stops at that app's last report, which holds only for an app that sent one lately. On 26 Dec, before the Mac, it was 419 rows a look.
  - **Each person's share of kept copies** (kept.ts, keep): how many people kept anything lately was counted in the SQL of four
    statements of every copy written, every person's kept_people row each time: 19 rows a statement at 18 people, about 90,000 a day,
    growing as people times their writes.
  - **Whether someone is watching together** (together.ts, sessionOf), on every play report: every session they were ever in, by
    together_people (hub, person), then each session: 26 rows for someone in 13, about 60,000 a day, growing with every session (kept
    180 days).
  The rest is spread: what someone has seen, worked out again for every For you and Recommended row an app asks for (about 250 rows
  a row, 2,000 rows asked a day: about 470,000 rows, the largest left); a circle TV's sign-in read on every request it makes (7 rows,
  12,000 a day); trimming the kept copies of the three people at their 8 MB (70 rows a write).
- Evidence: Cloudflare's d1QueriesAdaptiveGroups for 10, 22, 26 and 27 Dec (rows read and calls by statement); each statement run on prod
  read-only (`wrangler d1 execute --remote`, SELECT and EXPLAIN QUERY PLAN alone), with the changed form beside it; a local bench of prod's
  shape on 27 Dec (18 people, 450 plays, 729 sittings, 681 fetches, 13 sessions, an app that never reported), on the test Worker's own
  count of each statement (worker/reads.ts), before (48a89497) and after: the manager's page 2,363 rows to 904, a member's 957 to 788,
  Needs a look 2,021 to 563, the session look 28 to 1, a kept write's small delete 19 to 0 and its trim 22 to 4. With four times the
  history: 6,635 to 852, 1,059 to 830, 6,304 to 522, 106 to 1. The same app found stopping, each time. Kept privately.
- Confidence: measured (prod's counts and plans; the local bench, Miniflare's D1).
- Led to: migration 0123 (sittings_device: hub, person, device), so the app's own sittings are read, `max(+s.updated)` keeping the
  database off the time index; a member's own page reads their fetches by their own key; its HUB_WIDE reason gone (tests/plans.mjs).
  Each running copy counts the people keeping copies once in ten minutes and binds their share as a number. The session look starts from
  the hub's sessions begun in the last 32 hours (together_hub), then whether they are in each by its key. About 550,000 rows a day less
  at 27 Dec's use, leaving about 100,000 a person. Left, for the owner to weigh: what someone has seen kept between the rows of one Home's
  opening (a row could then lag an unwatch or a download by up to a minute), a circle TV's sign-in kept as other apps' are, and trimming
  kept copies a little below the most so the next writes need not.
- Code: `worker/api.ts` (silentQuery), `migrations/0123_sittings_device.sql`, `worker/kept.ts` (keepersOf, shareOf, keep),
  `worker/together.ts` (sessionOf), `tests/plans.mjs` (HUB_WIDE), `tests/api.test.mjs`

### D-CO-1 The hub's daily budget is a cap
- Decided: 7 Dec, by the owner.
- Reason: the budget only sized each person's share, and shares may add up past 100% on purpose, so nothing held the hub's own
  total; the manager could not say "this much a day and no more".
- Rule: the budget (requests.ts, budgetOf: the hub's own or the site's allowance, whichever is smaller) is the most the hub uses in
  a day. Once the hub's count for the UTC day (the per-app rows the Today card shows) reaches it plus what the manager added for
  today (Add 10% today for the hub, a tenth of the budget each press, on the hub's own `#hub` row in requests_people), new plays meet
  the daily limit's gate for everyone on the hub until 00:00 UTC; browsing still answers. Shares work inside it. No budget, no cap.
  How close it holds: exact under 2,000 (every signed-in request counted while not reached); above, the one in twenty, about
  sqrt(19 x budget) either way (3% at 20,000), each running copy seeing the others within 20 s. Counting exactly only near the cap
  was weighed and left out: the sampling error already in the count stays. The site's allowance (DAILY_REQUESTS) keeps its busy-day
  warning. Built 7 Dec.
- Amended 29 Dec, by the owner: on a day one app made about 26,000 requests, the hub reached its 40,000 budget and the manager heard
  only at it, with nothing before ("didn't even get notified of [the hub] nearly hitting it"). The only earlier line was the busy day,
  past 60% of the site's allowance of 100,000, which a 40,000 budget never reaches: "the 100k is irrelevant". Now the hub says so
  before its own budget: past 80% of it as the manager sees it (budgetOf, the smaller of the site's allowance and the hub's own, with
  what was added for today) and not at it, "The hub has used about 32,000 of today’s 40,000. It resets in about 6 hours." (hubNear,
  hubNearSaid), on top of Needs a look where the reached line goes, with Add 10% today, and told once a day, keyed by the day (`near
  <day>`), under the budget's switch (D-NT-6). It goes once the reached line takes over, or the day starts again; told already that
  day, it is not told again after Add 10% today brings it back (changed the same day, D-NT-9: each whole, the budget with what was
  added, gets its own near and reached). Mine, beyond the owner's words: 80% (Today's own "near" point), the
  words, the count said as about to two figures as Today says it, and removing the busy day whole (its line, People's bar, Background
  work's line, its notification, the state's `busy`), as it measured the wrong number. Since then the manager's page reads only this
  hub's counts, not every hub's on the copy, and nothing says several hubs' total against the site's allowance (each hub's budget is
  at most that allowance). A member's own near and reached lines are unchanged (D-NT-2).
- Amended 29 Dec, by the owner: Today offers Add 10% today for the hub too, as it does for a person near their limit (asked whether
  it should, they asked why it needed their call at all). Under the hub's own count on Today, by the rule Needs a look goes by
  (hubNear, or reached), the same action and words, said in place once pressed (AddHubToday, shared by both).
- Amended 30 Dec, by the owner ("do whatever is ideal": D-CO-9): how close it holds is now to the request, at any budget: every request
  counted, the exact-under-2,000 switch and the one in twenty gone; the near line says the count as it is ("The hub has used 32,417 of
  today’s 40,000, with 7,583 left.").
- Code: `worker/requests.ts` (hubPast, hubUsed, HUB, countsQuery), `worker/front.ts` (hubSpent), `worker/api.ts` (hubExtra, needsNow),
  `worker/needs.ts`, `src/data.ts` (hubReached, hubNear, hubNearSaid), `src/pages.tsx` (HubBudget, AddHubToday, NeedsLook, Today)

### D-CO-2 When the day starts again is said as a length of time, everywhere
- Decided: 9 Dec, by the owner (on Today's "Starts again at 1:00 AM.").
- Reason: a clock time needs the reader's time zone, which the hub knows for the site but not surely for an app or a notification,
  so the same reset was said three ways ("1:00 AM", "Back after midnight", "midnight UTC"). How long until it reads the same
  wherever it is read.
- Rule: the reset (00:00 UTC: the budget, every daily limit, the site's allowance, the database's reads) is said as how long until
  it, in one helper (src/data.ts, inAbout and untilReset): "in under an hour" below 60 minutes, then to the nearest hour ("in about
  an hour", "in about 6 hours"). Today: "Starts again in about 2 hours."; Needs a look and its notification: "The hub reached today's
  budget. Plays start again in about 2 hours."; the busy day (gone 29 Dec, D-CO-1) and the database lines: "If it runs out, apps stop until the day starts
  again, in about 2 hours."; the daily limit's hint and Today's foot: "nothing new plays until the day starts again, in about 2
  hours"; the site once the allowance is used up: "Apps work again in about 2 hours."; the apps' gate: "Back in about 2 hours."; and
  when today's pace runs out the budget (26 Dec, learned:D-CO-4), the same way: "At today’s pace, it runs out in about 5 hours.". A
  member's own notification already said it so (D-NT-2). The site's lines are worked out as the page draws, and Status draws again
  every 30 seconds, so they stay current; a notification says it as of when it was sent.
- Amended 29 Dec (D-CO-1, mine): the hub near its budget says it the same way: "It resets in about 6 hours."
- Code: `src/data.ts` (inAbout, untilReset, hubReached, hubNearSaid, readsSaid, paceSaid), `src/live.ts` (resetIn, usedUp),
  `src/pages.tsx` (Today, HubBudget), `src/settings.tsx` (DailyLimit), `worker/front.ts` (spent), `worker/api.ts` (needsNow),
  `worker/members.ts`

### D-CO-3 Every query the tests run reads by an index, or the suite fails
- Decided: 25 Dec, by the owner.
- Reason: the 22 Dec outage. Queries added that afternoon with the circles work read every cached row of a hub, once for each of
  several subqueries (rows read a query went from about 13 to 40 to 53), and the database reached the Free plan's 5,000,000 rows read
  for the day by the evening and stopped answering for about two hours. Migration 0106 fixed it that night; nothing could have caught
  it before the deploy.
- Rule: at the end of each test part (api, the four aiom pieces, the browser walk-through), every distinct statement the part's
  Worker sent the database (worker/reads.ts, `ran`; the cron's steps counted too) is asked of the database for its plan (EXPLAIN QUERY
  PLAN, on the part's own database with every migration applied, bound with the values it first ran with), and the part fails on any
  that reads a whole table: `SCAN <table>`, a whole index walked (`SCAN <table> USING INDEX`), or an index built for the one statement
  (`AUTOMATIC INDEX`). A sort of rows already found (`TEMP B-TREE`), a virtual table (json_each) and a subquery's own rows are fine.
  Two lists say what may: tables that stay at about a row a hub or a person (SMALL: the cron's one-person-a-run steps read everyone's
  row to choose whom to serve), and single statements that read a growing table on purpose (ALLOWED: a prune once a day, a queue that
  holds only what waits, a fold done once ever), each with its reason. A new query is checked by the first test that runs it; a scan
  found gets an index, and goes on a list only when reading it all is right. Put in on 25 Dec, it found four statements doing it on
  every run of them (the minute counts' and trouble spans' trims, failover's look at the last minutes' failure marks, the years held
  on Home), each given an index (migration 0116).
- Amended 26 Dec, by the owner: every row of one hub, the 22 Dec case itself, fails the part too. That shows as a search, not a scan
  (`SEARCH <table> USING INDEX <index> (hub=?)`: an index used by its hub alone), so it had passed; now it fails on a table that
  grows with use unless the table keeps few rows a hub (HUB_SMALL: a row or a few a person or a circle, or kept days, each with prod's
  count) or the statement has its reason (HUB_WIDE: removing a hub or a person, a backup by hand, a min() that reads an index's first
  entry, a prune once a day, a year in review). Of the 118 such statements the suite ran on 26 Dec, 104
  were fine and 14 needed narrowing: two indexes (watchlist taps by person, sessions by who started them: migration 0117), and nine
  queries given the key they already had, mostly by a `+` before a time column, as `max(+updated)` and `ORDER BY +updated`: with an index by hub and time, the
  database chose to walk the hub's rows newest first, for the order or the max(), until one was the person's or the title's, and for a
  title not played lately that was every row of the hub. Where the narrower key is there, the query is narrowed, never listed.
- Code: `tests/plans.mjs` (SMALL, ALLOWED, wholeOf; HUB_SMALL, HUB_WIDE, hubWideOf), `tests/entry.ts` (/api/__test/plans, the step
  route), `worker/reads.ts` (ran), `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`, `migrations/0116_scan_indexes.sql`,
  `migrations/0117_hubwide_indexes.sql`

### D-CO-4 Today shows where the day ends at today's pace, by the hub's own day
- Decided: 26 Dec, by the owner.
- Reason: Today said how much was used and when it starts again, not whether the budget would last. A manager seeing "About 17,000 of
  40,000 used today" in the afternoon could not tell a calm day from one that runs out at night. Use is evening-heavy, and whose evening
  00:00 UTC falls in depends on where the hub's people are, so a straight line from 00:00 UTC says a quiet morning runs short and a busy
  evening runs long. Projecting needs to know when in the day a hub's requests come, which the hub did not keep.
- Rule: each counted request adds to its UTC hour (h0 to h23 on its `requests` row, migration 0117), in the same statement that adds
  to the day's count, so the hour costs no write of its own (a separate hourly row would have doubled the rows written per counted
  request). The day's shape is the hub's last seven UTC days before today: each day's share of its use in each hour, averaged. A day
  counts with at least 200 in its hours and its hours holding 90% of its count (a day partly from before the hours were kept would look
  as if nothing came before then). With fewer than three such days, each missing one counts as an even day, so a new hub starts from a
  straight line and moves to its own shape as days come in. The share of a usual day done by now (the hours before whole, the one under
  way by how far in) gives where today ends: so far divided by it. Nothing is said until a usual day is a fifth done by this time.
  Today's bar then gets a faint stretch to where the day ends (to its end, when that is past the budget), said with the bar to a
  screen reader ("30% of today’s budget used, about 80% by the end of the day at today’s pace"), and, only when the day ends past the
  budget and what was added today (Add 10% today, counted as the cap counts it: learned:D-CO-1) and the hub has not reached it yet, one
  line: "At today’s pace, it runs out in about 5 hours." It says a length of time, as the reset does (learned:D-CO-2): "around 9 PM"
  was weighed and left out, as the hub cannot know the reader's time zone surely, and a time beside "Starts again in about 7 hours"
  in another form would make the reader work out which comes first. It is worked out by the Worker when the manager's page loads (the
  moment as unix seconds, so it counts down as Status draws again). Reads: one statement in that page's batch, by hub and day (index
  requests_hub_day), each running copy keeping the shape for the rest of the UTC day; nothing for a member's page. A day the hub
  reached its budget still counts in the shape (browsing goes on past it): that day's evening reads a little quieter than it was.
- Code: `worker/requests.ts` (count, shapeQuery, shapeOf, doneBy, paceOf, shapeAsk, shapedAs), `worker/api.ts` (state),
  `src/data.ts` (paceSaid), `src/pages.tsx` (Today), `migrations/0118_request_hours.sql`, `tests/api.test.mjs`, `tests/browser.mjs`

### D-CO-5 A play under way when a limit is reached plays to the end of its title
- Decided: 30 Dec, by the owner. Asked "Finish what's playing. For Strand and Nuvio, let a play that's already going finish when
  someone reaches their limit; new plays would still be blocked. It costs at most the rest of one title, still counted.", they said
  "Yes". Counting stays whole (owner, the same day, to leaving the clip's reads out of the count: "whatever they do, they did").
- Reason: the gate cut a play mid-scene. Apps that read the file through the hub meet the gate at their next read of it: Strand
  reconnects mid-file every 3 to 8 minutes (L-DL-04), Nuvio reads mid-file at each seek (L-DL-07). Odin, after its first 1 KB, and the
  AIOStreams apps read the file straight from the stream's address, so they played on anyway, with their reports dropped.
- Seen: on 29 Dec the owner's Strand, mid-episode at the limit, had its file read sent to the limit's clip; it read the clip about
  1,700 times and later started the episode again from 0 (prod, the Workers logs and the database, read by the session that brought it
  to the owner; kept privately under this id). On 8 Dec, the same: about 5 minutes of reads sent to the clip, and the play resumed
  2 min 42 s in (L-MK-03).
- Rule: past today's limit, a play under way on that device goes on to the end of its title: the title's file and the rest under
  /Videos/<id>/ (subtitles too), its play reports, its versions, its intro and credits times and its page are asked of their server as
  before, and noted as any play's. Each of those requests counts toward the limit as every request does. Everything else meets the
  gate as before: another title (the next episode too), another device of theirs, a download, another version of the same title.
  Under way: that device's (its sign-in's) latest sitting of the title is on, by D-ON-1's one meaning (heard playing in the last 3
  minutes, or paused and heard in the last 45), or stopped within the last minute, and was heard playing in the last half hour.
- Mine, beyond the owner's words:
  - The hub at its daily budget (D-CO-1) lets a play under way finish the same way, as its gate is the same one; the page already
    said "nothing new plays" of it. Pause playing was left gating as it did (amended the same day: it lets one finish too, D-CO-8).
  - A pause longer than half an hour (APART, where a start after it is another sitting), then carried on, is a new play and meets the
    gate. So is the title opened again after its stop, more than a minute on (CARRY_ON: a far seek in Strand is a stop and a start
    again within 43 s, as watching together found), and the same title on another device, whose sitting is its own.
  - A read or report naming a version is under way only as the version the sitting plays, so a switch meets the gate; one naming
    none, or a sitting that does not know its version, goes on.
  - Watching together: each person's own device is judged by its own sittings, and the session's rules (apart) still apply on top. A
    play counted for someone in a session (shared) makes no requests of theirs, so there is nothing to gate.
  - A raised limit (Add 10% today) lifts the gate for everything; reached again, the play then under way finishes the same way.
- Cost: at most the rest of each title under way, in its requests: about 350 an hour of watching on Strand or Nuvio, about 620 on Odin (L-CO-01). One read by the sittings'
  own index (sittings_title) for each request of a person the gate holds that names a title, and one more for a read naming a version.
- Code: `worker/front.ts` (finishing, front), `tests/api.test.mjs`, `tests/aiom.test.mjs`
### D-CO-6 Every request an app makes counts on whoever it was for: the gate's clip and posters too
- Decided: the rule by the owner, 29 Dec: limits count every request apps make, retries included, "whatever they do, they did"; never
  exempt anything. Two gaps in it found on prod and closed 30 Dec.
- Found (measured, 23 to 29 Dec, the database's counts against the Workers logs): the one-in-twenty estimate is unbiased. Every request
  over 24 to 29 Dec: 220,820 counted against 220,012 answered (+0.37%, 0.4 standard deviations of √(19n)), each day within 1.4. A person's
  count against their own log lines ran a little high (27 to 29 Dec, 24 person-days: +2.2%, 1.6 standard deviations), as posters
  answered from a remembered sign-in count on them but log no line. Its spread is the sampling's: at a limit of 30,400, about ±760 (2.5%)
  for one standard deviation, and the gate closes on the limit on average, as the count steps by twenty. Two kinds of request went on
  nobody's count:
  - Reads of the gate's clips (/api/limit.mp4, gate.mp4, together.mp4): its link carried nothing of who it was sent to, so each read
    went on the copy's total alone, not the person's or the hub's. 29 Dec: about 2,250 reads of the limit's clip, one person's app
    reading it over and over (learned:L-PL-12).
  - A poster or profile picture asked with a sign-in the running copy did not remember (answered before the sign-in is looked up):
    on the hub's total, not the person's. 29 Dec: about 1,700 posters carried a sign-in, some of them on copies that did not know it.
- Rule: each clip link the gate hands out (its version's Path, its file's redirect, the gate's version played again) carries `?for=`,
  who it was for, sealed with the vault key (util.ts, seal: AES-GCM tied to `clip-for`): the hub, the person, their app, and whether
  their limit and the hub's budget were counted exactly then. Each read of it counts as the gate's other answers do, on that person
  (in their hours too, learned:D-CO-7), that hub and that app, after the answer. A link changed, made up, or from before this, plays the same and counts as nobody's. A
  request answered before its sign-in is looked up, with a sign-in the copy does not remember, is looked up after the answer, the way
  the rest of the path looks it up (seatOf), and counts on its person.
- Mine (labelled): carrying who it was for on the link rather than charging more at the redirect, because a redirect cannot know how
  many reads follow (one, a few parts, or 1,700 in a loop) and a count of reads is what the app did. Sealed rather than signed, so the
  link names neither the hub nor the person to whoever sees it, and nobody can make one that counts on someone else; with no expiry, as a
  stale link read later is still that person's app. The lookup for posters: once at a time per sign-in however many posters ask together,
  then kept by the copy (`seats` as before, and for counting alone `whose`, ten minutes, circle sign-ins too), so a page of posters costs
  one read and the next page none; the read is the one the app's next other request would have made, and like it can make their sign-in
  at their server when none is kept. A circle device that switched profile counts its posters on the profile before until its next other
  request here, at most ten minutes. An exact count, written in batches by each copy, was weighed and is the owner's to decide.
- Amended 30 Dec (D-CO-9): the owner decided it; every request is counted one by one. A clip link carries the hub, the person and their
  app alone; the two flags of before (counted exactly or not) are read past on a link made before.
- Code: `worker/requests.ts` (later, clipLink, clipCharge, count), `worker/front.ts` (front, whoseIs, forgetSeats, gateSource,
  gateFor), `worker/index.ts`, `tests/api.test.mjs`, `tests/aiom.test.mjs`

### D-CO-7 A person's lead: where their count is headed, said before their limit runs out
- Decided: 30 Dec, by the owner: of the person's-lead design (.private/evals/person-lead-20261230.md, with members seeing their own bar
  and the busy-app notification, both proposed by the agent), "if fable thinks yes then sure". Fable's verdict, YES WITH CHANGES, is
  what was built; its changes are the owner's rule through that answer. Then, 30 Dec, the owner said yes to "let a play already under
  way finish past the limit" (D-CO-5), which unblocked the warning at a play's start (Fable's changes 5 and 6).
- Reason: on 29 Dec a person's limit ran out twice with little watched. From 00:00 Nuvio on a Mac, sitting on one show's page, asked
  the hub up to 63 times a minute and used 16,000 by 09:00; they heard "86% used" at 08:15. In the afternoon Strand on the same Mac was
  left paused and reported every ten seconds, and the limit came again at about 19:35 by the hub's count; nobody heard, and a play
  pressed at 21:00 stopped at 21:03 when Strand reached the end of what it had loaded. Both were apps busy with nothing playing,
  which nothing on the page showed. The Nuvio loop is a Nuvio bug, traced separately (30 Dec): its page for a title opened from the
  server's own lists reloads itself about once a second. It was no answer of the hub's; the busy-app rule here is the net for it and
  for whatever app does the same next.
- Rule:
  - Counts: each person's row for the day keeps its UTC hours, h0 to h23 (migrations/0129), added by the same upsert that adds to the
    day, as `requests` got them (D-CO-4); read beside the count by the statements that read it already (countsQuery, the member's own),
    as this hour, the one before and the one before that. Each sitting keeps `sent`, every report its app sent in it, playing or paused,
    added by the write a note makes anyway. Nothing exempt: every request counts (owner's ruling).
  - The stretch (src/data.ts, leadOf), in this order: playing (a sitting on, playing or paused under 10 minutes), to where the title
    ends at the play's own rate; left (paused 10 minutes or more, or saying it plays from one spot that long), to the reset at its own
    rate; busy (busyOf), to the reset at that pace. Capped at the reset; none with no limit or once past it. A play's rate is its
    reports over its time once it has 5 minutes, 6 a minute before then (Fable change 3: no per-app table).
  - Busy (Fable change 2): 30 minutes at 10 a minute or more by the hour counts, each hour taken as even within itself, with no report
    of a play of theirs in that time; steady (this hour at that pace once it is 10 minutes in, else the whole last hour); nothing before
    the day is half an hour old. Quiet after an Odin play, in the day's first half hour and early in an hour (Fable's three).
  - The line, when the stretch passes their limit: playing, "At this pace, their limit runs out before Severance ends." with Add 10%
    today beside it (Fable change 4: beside the playing line only; Add 10% past 80% stays as it was); an app left or busy leads with
    the app and what stops it (Fable change 8): "Nuvio on their Mac is busy while nothing plays. Leaving that screen or closing the app
    saves their limit, which runs out in about 8 hours at this pace." Someone with a line is listed with Today folded.
  - Members: their own bar under You, Daily limit, shares of their own limit only (no counts, never the hub's budget: D-UI-1), with
    the same stretch and the line in their words.
  - Notifications to the person: `paused` widened to apps busy while nothing plays, at the same two moments (it would use up what is
    left before the reset; or 2 hours busy with nothing left to save), "Leave that screen or close the app" (Fable change 8); and
    `last`, as a play starts (the report that opens a sitting) that likely uses up the rest: "Severance is likely your last play today.
    Your daily limit runs out while it plays, and it still plays to the end." Need is 6 a minute for the rest of the title (to the reset
    at most), with sqrt(19 x need) added above a small limit (one counted in twenty; gone 30 Dec with the sampling, D-CO-9: need
    against what is left, as counted). Every app alike; the resume-after-30-minutes rule
    is gone (Fable change 5). For the manager, a Needs a look line with Add 10% today, on the page alone: no push and no renamed switch
    until it has come up for real a few times (Fable change 6).
  - Mine (agent's own choices): the left case starts at 10 minutes paused for the stretch (the push keeps its 30); the busy push is once
    a day for each limit that day (when a busy spell began can't be told from hour counts); the long busy rule reads three hour
    columns; the manager's last-play line is the playing lead's own, with no margin; the person's `paused` switch, widened, is renamed
    "An app left paused or busy" (Fable's no renamed switch is for the manager's limits switch, untouched).
  - Not built here: the untold second reach the trace below found is D-NT-9's (29 Dec, on main first): near and reached keyed by the
    day and the whole, so a raised limit reached is told.
- Evidence (Fable change 1, traced 30 Dec, prod D1 SELECT only and Workers logs, counts and timings only): the paused Strand's sitting
  was last noted at 19:31:44 while its reports went on every ten seconds to 21:05. From 19:35:12 the gate answered them (1 to 3 ms,
  against 90 to 220 ms when passed on; the person was not paused, in no watch session, and the hub at about 48,000 of its 68,000): the
  person's count, as the hub estimates it, had reached their 30,400 then, about 1,060 (3.6%) above the logs' own count. A report the gate
  answers is dropped before anything is noted (front.ts, gateFor), so the sitting stood still. The playersOf rule was never the cause:
  its 10 is reports in a fading quarter hour, where a paused Strand holds about 77 to 90. The limit line had been sent at 09:00 with a key
  holding only the day, so the second time went untold (fixed since by D-NT-9). The design's premise that the limit came at 21:04 was wrong: that was the
  first file read the gate turned away. Replayed (tests/api.test.mjs, from the logs' hour counts and the sittings): the busy app said
  from 00:30, 8.5 hours ahead; the paused Strand's line from 17:15 on, gone only while it played from 19:07 to 19:11 (that play alone
  would not have run it out); by the hub's own count, the line until 19:30 and the limit told at 19:45.
- Code: `worker/requests.ts` (count, hoursAsked, countsQuery, todayOf), `worker/front.ts` (note: `sents`, lastPlayed),
  `worker/api.ts` (needsNow: busy; state: ownToday; sittingsOf: `sent`, `still`), `worker/members.ts` (linesOf, pick, lastPlay,
  lastPlayNote), `src/data.ts` (leadOf, busyOf, leadRate, leadSaid, leadTo, appOn, MEMBER_KINDS), `src/pages.tsx` (leadsOf, lastNeeds,
  Today, OwnToday), `migrations/0129_person_hours.sql`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [limits.md](../limits.md), Seeing it coming.

### D-CO-8 A play under way when someone is paused plays to the end of its title
- Decided: 30 Dec, by the owner. Asked "should a play that's already going finish when you pause someone, like the limit now does?",
  they said "let it finish". What follows is mine, not the owner's rule, where not quoted.
- Reason: Pause playing's hint and the docs said something already playing runs to its end, but in code a pause sent Strand's and
  Nuvio's next read of the file to the pause's clip (they read through the hub as they go: L-DL-04, L-DL-07), so a play was cut
  mid-scene, as the limit's was before D-CO-5. Odin, after its first 1 KB, and the AIOStreams apps read the file straight from the
  stream's address, so they played on anyway, with their reports dropped. Nothing had been decided either way before.
- Rule: paused (their own Pause playing or their group's), a play under way on that device goes on to the end of its title, by
  D-CO-5's rule and its one meaning of under way (front.ts, finishing: the same function, no second copy). Everything else meets the
  pause's gate, in its own words and clip: another title (the next episode too), another device of theirs, the same title reopened
  later, a switch to another version, a pause in the app of over half an hour carried on, and a download. Every request of the play
  that finishes counts toward their limit and the hub's budget, as every request does (owner's rule: limits count everything).
- Mine, beyond the owner's words:
  - A group's pause is the same as a person's: the setting is one rule (util.ts, pausedSql). Someone who left the hub is signed out
    at once (their app password replaced), so no app of theirs reaches the gate.
  - "When you pause someone" is when the pause reaches that device: within about twenty seconds, as each running copy reads it again.
  - Paused and past their limit at once, the pause's words still come first (as before); the play under way finishes either way.
- Cost: at most the rest of one title per device under way, in its requests; and one read by the sittings' own index for each
  request of a paused person that names a title (D-CO-5's cost, now for paused people too).
- Code: `worker/front.ts` (finishing, front), `src/pages.tsx`, `tests/api.test.mjs`, `tests/aiom.test.mjs`
- Home: [limits.md](../limits.md), Pause playing.

### D-CO-9 Every request is counted, one by one, and written a row's worth at a time
- Decided: 30 Dec, by the owner. Asked "Exact counting: should I build it, so limits cut off at the real number (within a few tens)
  instead of a 1-in-20 estimate that can be about ±760 off near a limit of 30,400?", and told it meant about one day in six cut off
  760 or more requests early and one in six that many late (about ±310 at 5,000), the owner said "do whatever is ideal".
- Reason: the one in twenty was unbiased (D-CO-6) but its spread, sqrt(19 x limit), is a limit's own: at 30,400 one standard deviation
  is 760 requests, about two hours of a play. A limit is the owner's number; the gate should close on it, not near it.
- Rule: every request that reaches the Worker counts as one, on its hub and app and, when it is someone's, on them, and in its UTC
  hour's column (D-CO-4, D-CO-7). Every charge point stays: the gate's clip reads and posters (D-CO-6). The sampling is gone, and with it
  the exact-under-2,000 switch, the clip link's two flags, the test run's coin, and the last-play margin (D-CO-7's sqrt(19 x need)).
  Today, the hub-near line and Add 10% today say the counts as they are, no longer "about" to two figures.
- Mine (labelled; the owner's words are only "do whatever is ideal"):
  - Held, then written: each running copy holds what it counted by table, UTC hour, hub and app or person, and writes a row's worth in
    one upsert once it holds 20, once its hour is over, and once the copy has heard no request for 25 seconds (the last request waits
    that long after its answer, then writes the rest: requests.ts, hold). Writing each request would be two rows a request, about
    112,000 on 29 Dec, past the Free plan's 100,000 rows written a day.
  - Quiet rather than age: the brief proposed writing a row 30 seconds after it began, checked on each request. Replayed over 29 Dec's
    55,888 requests (Workers logs; each app on a device and where it was as one copy, every request as a person's too): quiet writes
    about 6,900 rows, 10,400 if each device's requests spread over two copies at random, 14,500 over three; age writes about 9,700 and
    12,700, and leaves a burst's last requests unwritten until the copy's next one. The one in twenty wrote about 5,600. The day's
    whole was 41,363, so this adds 1,300 to 8,900.
  - The gate reads the rows (every 20 seconds at most, as before) and adds what its own copy holds, so it closes at the limit to the
    request on one copy; across copies it trails by what the others hold, under 20 a row each: the "within a few tens" the question offered.
  - A copy stopped while it holds some loses them: the count only ever comes out low, by under 20 a row a copy. A write that fails is
    held again for the next, as the database's own count is (reads.ts). In the test run each count is written as made, unless a test
    holds them as a real copy does (/api/__test/counts).
  - Weighed and left: a Durable Object per hub would see every copy's count at once, but costs a call for every request (about 56,000
    a day of the Free plan's 100,000 Durable Object requests) and its wall time while busy, for the few tens across copies this leaves.
- Code: `worker/requests.ts` (count, hold, save, due, heldFor, used, hubUsed, clipLink, SAVE_AT, QUIET), `worker/index.ts`, `worker/front.ts`,
  `worker/members.ts` (lastPlay), `src/pages.tsx` (Today, AddToday, AddHubToday), `src/data.ts` (hubNearSaid), `tests/entry.ts`,
  `tests/api.test.mjs`
- Home: [limits.md](limits.md), How the count is written.

## Failover

### D-FO-1 Tiered readiness: the place on the list is the role
- Decided: 7 Dec, by the owner (the Servers block and tiered readiness, step 6 of [failover.md](failover.md)).
- Reason: keeping everyone's setup on every listed server cost calls on servers that would never be used, and put everyone's keys on
  all of them.
- Rule: on each side's list the top is live and the first server under it that is not failing is the next in line, the only one kept
  ready; everything further down stands by with nothing made there. A server fails after two failed checks in a row (or failing as the
  hub moves there) and is greyed with since when wherever it sits; a failing server sinks below the first one under it that passes, and
  nothing climbs back by itself: one that passes again stays where it sank. The manager's drag is the override (to the top: move
  everyone, asked first). Setups on a server that stops being next in line are kept a week, then removed.
- Code: `worker/tiers.ts` (nextOf, sunk), `worker/failover.ts` (standing, servers), `worker/native.ts` (readyNext, homesReady), `src/pages.tsx`
- Home: [failover.md](failover.md), Tiered readiness.

### D-FO-2 Old setups are never given up on
- Decided: 8 Dec, by the owner.
- Reason: a setup left on a server holds keys (the debrid key in the hub's AIOStreams setup, TMDB and MDBList keys in a Home setup).
  Given up at 30 days with its password dropped, a server that came back later kept them, and nothing could remove them any more.
- Rule: the cleanup tries an old setup daily for 30 days, then weekly, keeping its password, until its server confirms it gone (200,
  401 or 404: learned:L-AM-05). From 30 days the Servers card says "couldn't be removed yet. The hub keeps trying weekly; your keys may
  still be there", and Needs a look says it once ("Old setups on <server> couldn't be removed yet..."), sent as its lines are. One given
  up on before this (no password) can't be tried and goes as before.
- Amended 12 Dec (failover leftovers, #4): an old setup on a server that is now next in line on the hub's list is removed like any other.
  It was kept for a reuse never built, so it was neither used nor removed and left two setups per person on someone else's server; the
  one kept ready there is made afresh, and a person's own still waits for its history to be read first (`hold`).
- Overrules: the 30-day give-up (native.ts, leaving, until 8 Dec).
- Code: `worker/native.ts` (leaving, LATE_EVERY, leftShown), `src/pages.tsx` (leavingLine)
- Home: [failover.md](failover.md), Decided.

### D-FO-3 No preset servers: the manager picks at setup, or Pick for me picks two healthy ones at random
- Decided: 16 Dec, by the owner.
- Reason: every new site started on one volunteer's public servers (wrangler.jsonc's AIOSTREAMS_ORIGIN and AIOMETADATA_ORIGIN), so a
  public launch would have put every new hub on servers he never agreed to carry. No single volunteer should carry every new site.
  Failover (D-FO-1) makes a pick cheap to get wrong: each side's list has a backup, and the hub moves everyone within about three
  minutes if the one in use fails. So a random healthy pick is good enough, and it spreads new hubs across volunteers.
- Rule: the repo's wrangler.jsonc sets no servers. At hub setup the manager picks a Home and posters server and a Streams server from
  the public lists (named as the uptime tracker names them, with their 30-day uptime) or types an address. Pick for me chooses, per
  side, two healthy servers at random: the first in use, the second its backup. Stable builds go before nightly ones (named "… Nightly"
  by the tracker); a nightly is taken only when too few stable ones pass. Healthy: at least 98% up over 30 days (PICK_FLOOR,
  about 14 hours down a month; most public servers clear it, so the spread stays wide), not unusable (player apps off), not failing
  the site's own hourly check, and passing the add-a-server check now. One only: used with no backup. None: nothing changes. The
  tracker down: the newest figures any hub here kept, else it says so and the typed address stays the way. An operator's
  AIOSTREAMS_ORIGIN / AIOMETADATA_ORIGIN are pre-chosen, still changeable. Only for a hub nobody has been added to; no migration
  touches an existing hub's servers.
- Code: `worker/api.ts` (pickServers, setHost), `worker/uptime.ts` (pickableOf, PICK_FLOOR, knownUptimes), `src/pages.tsx` (SetupPage), `wrangler.jsonc`
- Home: [setup.md](../setup.md), Choose your servers.

### D-FO-4 Every server can have a name, and its address always shows under it
- Decided: 29 Dec, by the owner (asked why a backup server of the manager's own gets no name; "ah fairs" to the rule below, then
  "sure go for it"). In the preview, the hub's own servers carry a typed name, so every row in its pictures shows a name over an address.
- Reason: a server named only by the tracker ("Lighthouse", in real hubs a volunteer's handle) does not say which server it is, and a
  manager's own server, not on the tracker, could only show its address.
- Rule (the owner's): any server on the lists can have a name. A server the tracker lists has the tracker's name by itself; the manager
  can type their own ("Harbor", "Home box") when adding a server or in its details, and a typed name wins. Cleared, the tracker's name
  comes back, else the address. The address always shows under the name on its row ("Lighthouse" over "aiometadata.lighthouse.example.net
  · In use · Working"); with no name the address is the title, said once. Everything that names a server uses the same name: the
  card's lines, the keys line, Needs a look and the notifications to the manager.
- Mine: the name is kept in the hub's data by host (`hostNames`), so it stays with a server wherever it moves on its
  list and needs no migration; a hub kept before has none and reads as before. A server leaving its list keeps its name while its row
  shows; names of servers on neither list go when any name is next saved. 40 characters at most. The field in a server's details saves
  as it is left, as a circle's name does; the add form's name is a second field, optional, applied to a public server picked too.
- Code: `worker/api.ts` (setHostName, HubData.hostNames, saveHub, failoverShown, needsNow), `worker/failover.ts` (namer), `src/pages.tsx`
  (nameOf, trackerName, ServerLine, addressBefore, ServerSheet, ServerList), `src/ui.tsx` (NameField, `optional`), `scripts/record-sample.mjs` (servers)
- Home: [keep-it-running.md](../keep-it-running.md), Servers and the backup.

## Notifications

### L-NT-01 An iPhone holds a 'normal' notification until a 'high' one wakes it
- Tags: notifications, limits
- Seen: on 31 Dec the hub sent the owner's own lines on time, and his iPhone showed them an hour or more late, or never. A Strand
  player on his Mac sat paused from 23:42 on 30 Dec to 11:28, reporting every ten seconds (about 360 requests an hour, over 4,000 in all).
  Its line ("has been paused for 2 hours") went at 01:45, two hours in as D-NT-2 says, and the push service took it; it never showed.
  He crossed 80% of his 16,000 about 16:19 by the hour counts; the near line went at the next look, 16:30 (83%), the busy line at
  17:15 (the first look half an hour after the last play report, 16:42), his reached line and the manager's line about him at 17:30.
  The phone showed near, busy and both reached lines together at 17:30. Every one of his own lines went at urgency 'normal'; the
  manager's line went at 'high', and it is the one that came on time. The paused line was kept an hour at the push service, so it ran
  out before anything woke the phone.
- Evidence: notes_sent and the sign-ins' devices (both Home Screen apps on an iPhone, Apple's push service), 31 Dec; the owner's
  phone.
- Confidence: measured, one evening and one night, one phone; that Apple holds 'normal' while the phone sleeps is inferred from it.
- Not the cause: the counts (written within 20 requests or 25 seconds: requests.ts, SAVE_AT, QUIET), nor the paused-player rule, nor
  the busy rule (quiet overnight on purpose: a player was reporting, and that is the paused line's).
- Led to: a member's limit lines, a left player's line, apps busy while nothing plays, and the last-play warning go at urgency
  'high', as the manager's Needs a look lines do. The look itself still comes every 15 minutes (needs.ts, EVERY), so a line goes
  within 15 minutes of becoming true.
- Code: `worker/members.ts` (deliveryOf), `worker/needs.ts`, `worker/front.ts` (lastPlayed), `tests/api.test.mjs`

### D-NT-1 Notifications go to the device itself (Web Push), built in; an ntfy address is an extra place they also go
- Decided: 9 Dec, by the owner.
- Reason: ntfy asked the manager to install an app and subscribe to a topic before the hub could tell them anything, and a member had
  no way to be told at all. Every browser can show a site's own notifications (on an iPhone or iPad, the site added to the Home Screen
  and opened from there), with nothing else to install or run.
- Rule: every manager notification (Switched Servers, Needs a Look, and each new line under Needs a look) goes to each device the manager
  turned notifications on at, and to the ntfy (or Discord, Slack, any) address too if one is set, renamed on the card as where they
  "also" go. The site makes its own key pair on first need and keeps the private half sealed in the vault, so a copy of the site needs
  no setting. A device is kept per site sign-in, its push address sealed (a capability), and only a push service browsers use (Google's,
  Mozilla's, Apple's, Microsoft's) is taken. Each message is encrypted for that device alone (RFC 8291) and signed for its push service
  (RFC 8292); it says a title, the same line the address gets, and the page to open, nothing else. 404 or 410 drops the device; 429 and
  5xx are logged by class and not tried again (nothing else is retried either). A sign-in that ends (signed out, or 30 days unused: learned:D-PE-2)
  takes its device along; the same device signing in again takes notifications up again by itself, since the browser already allowed them.
  The service worker shows a notification and opens its page; it caches nothing and handles no request. Members get notifications of
  their own (learned:D-NT-2), by the same means; one list (src/data.ts, MEMBER_KINDS) is the gate for everything a member is offered.
- Amended 29 Dec (mine, from what the card showed that day): the address's line on the Notifications card read "Refused (4xx)" from a
  test on 14 Dec, with a red dot, while every line sent there since had gone through. Its result was written only for a server switch
  and a test, never for a Needs a look line. Now every line sent to the address writes how it went beside what is kept as sent
  (failover.ts, sentKept, in send's own batch), by hub, so the line is the latest send's, whatever it said; the page reads nothing more.
- Amended 9 Dec, by the owner (after trying it on his iPhone): turning notifications on sends that device one at once, so the person sees
  what they look like: "Notifications are on", "Your hub can reach you on this device.", the manager's and a member's alike. Once for
  each turning on: the page says it was a tap (`on`), and the hub sends only when that sign-in did not hold that device already; a new
  sign-in taking a device up again sends nothing. Send a test says "A test", "This is how your hub’s notifications look.". Titles stay
  short enough for one line on an iPhone (about 30 characters): an iPhone adds "from" and the app's name on a line of its own below the
  title of a Home Screen app's notification, which the hub cannot change, so a longer title read as one wrapping onto two lines.
- Measured: one send, encrypting and signing, about 0.75 ms of CPU (Node 23 on an M-series Mac: 0.67 ms encrypting, 0.08 ms signing;
  the signed token is kept an hour for each push service). Sent from where notifications already go (the cron, and a page's own call).
- Code: `worker/push.ts`, `worker/failover.ts` (send, PUSHED), `worker/needs.ts`, `worker/api.ts` (push routes, manifest), `src/push.tsx`, `src/data.ts` (MEMBER_KINDS), `public/sw.js`, `migrations/0088_signins_push.sql`
- Home: [features.md](features.md), Notifications; [PRIVACY.md](../../PRIVACY.md), Notifications.
- Amended 18 Dec, by the owner ("on ios when the site is on homescreen for the hub manager, i don't see the push notification
  component. just ntfy"; notifications there were on and working): folded once this device has them on, the card's one line read
  "On · 2 devices and ntfy.sh", which says nothing of this device and reads as ntfy alone. It names this device first now: "On · this
  device, 1 other device and ntfy.sh" (pages.tsx, Notifications).

### D-NT-2 What a member is told: their daily limit, Trakt, an app gone quiet, a player left paused; nothing else
- Decided: 9 Dec, by the owner.
- Rule: four kinds (a fifth since 11 Dec: Trakt refusing their own account, learned:D-ST-2), each with a switch of its own on each device (all on when the device is turned on): nearing their daily limit (at
  80%, "You’ve used 80% of today’s limit.", the share used, rounded down; owner, 9 Dec: the words carry the number); reached it ("You’ve reached today’s limit. Plays start again in about
  6 hours.": a length of time, rounded to the hour, "in under an hour" below one, never a clock time, as the hub cannot be sure of the
  device's time zone; limits start again at 00:00 UTC); Trakt needs them to sign in again (opens their Accounts); an app of theirs stopped
  reporting plays ("Looks like you’re watching on Strand, but it isn’t sending your progress. Check it’s up to date.", its switch "An
  app isn’t sending your progress": D-UI-1). The last two are their own Needs a look lines, read in
  the same look as the manager's (no reads more). Each kind at most once a day for each person; the two limits once a UTC day; the other
  two once while they stay. Never while they are paused or after they left. Not to be added: anything about being paused by the manager
  (pausing stays neutral), about being brought back after leaving, or about what is out or new to watch (tracker apps do that).
  They are offered under You (Turn on notifications) and once after joining ("Turn on notifications on this device?", Not now puts it
  away on that device); their manager sees on their page only on how many devices notifications are on, never which (learned:D-PE-2).
- Amended 12 Dec, by the owner: a paused player's person is told too; "leave the player", not "close the app": only the player screen
  reports. Their notice is about their own limit, never a count that tells them nothing: a player of theirs left paused and still
  reporting often (the manager's quarter-hour rule, worker/api.ts, sittingsOf, but from the first report, not from the manager's 1,000),
  paused 15 minutes or more, that at the pace this pause has kept would use up what is left of their daily limit before it starts again
  at 00:00 UTC (limit 3,000 with 1,000 used, a report every ten seconds: told with 10 hours to go, not with 2). Its pace is the pause's
  reports over its length, steadier than the quarter hour's fading count, which moves with where the last note fell. Only with a daily
  limit and not past it (the limit's own line says that): with none, nothing of theirs is used up (D-UI-1: never the hub's budget in a
  member's words). They get "Strand on your Mac has been paused for 4 hours. Leave the player to save your daily limit; you’ll pick up
  where you left off." (title "Your Apps", opens their Connect, its switch "A player left paused"), keyed by device as an app gone quiet
  is, so once while it stays, one of the kind a day. How long in whole hours, minutes under one. A sleeping Mac, waking to report now
  and then, is never said. The manager's line keeps its own rule. Kept an hour at the push service: told later, the player may be
  closed. This is their player paused, never them paused by the manager, which stays unsaid.
- Amended 17 Dec, by the owner (learned:D-YR-1): one more kind, once a year: "Your 2026 Is Ready" on 26 Dec in the evening, about
  their own year, its switch "Your year in review". It is about what they did, not what is out or new to watch.
- Amended 18 Dec: "paused" here is the hub's one rule for playing nothing now, the one an app's seat and the year's notification go by
  (worker/util.ts, pausedSql; pausedOf beside it, the same rule for what is read already, copied in src/data.ts for the page): their own
  Pause playing, their group's, or having left. Until then these kinds checked only their own pause, so a member of a paused group
  could still be told their limit was near or that Trakt wanted them, which someone paused on their own never is. Every kind here is
  about playing, so a paused group's members are told none of them, exactly as for a person paused alone; nothing is noted as told
  meanwhile, so a line still true once the pause ends is told then. Still sent while paused, theirs or their group's alike: what they
  ask for themselves (Notifications are on, Send a test), and Watch Together's notes (learned:D-WT-1), which are another member's doing
  (an invite, a join, a leave, an end) and say nothing of a pause. The rest of the hub was brought to the same rule that day: their
  manager’s Needs a look line “Reached today’s limit”, on the page and as told, is left out while their group is paused, as it was
  while they were (src/data.ts, needsOf, by its copy of pausedOf, which the page and the Worker share); a watch session counts nothing for them
  then (worker/front.ts, seatFor), so its plays reach neither their history, their server nor their Trakt; and their kept copies’
  upkeep reads pausedSql itself (worker/kept.ts, DUE), with no change in what it does.
- Amended 20 Dec, by the owner (learned:D-NT-3): "what is out or new to watch" stays a tracker's, but for one thing: a film they put on
  their own watchlist becoming one they can play is something they asked for, told once ("<title> Is Now Available").
- Amended 25 Dec, by the owner, after a player went untold (evidence below): a player is left once its reports have kept one spot for
  over 30 minutes (LEFT), paused or saying it plays (a stuck "playing" report counts too: front.ts keeps since when a playing sitting's
  noted position has stayed put, `still`, migrations/0111, and counts its reports there as a paused one's are), and still reports often.
  It is told once for each player and each time it is left (the key holds when it came to rest), at the first of two moments: the limit's
  rule as before (only with a daily limit and not past it), or once it has been left 2 hours (LONG) whatever their limit, so someone with
  none hears too. Two left at once are each told: `paused` no longer keeps to one of the kind a day. Stuck: "Strand on your Mac has been
  stopped at the same spot for 3 hours."; no limit left to save (none, or past it): "Leave the player if you’re done; you’ll pick up where
  you left off." The manager's line keeps its own rule.
- Amended 29 Dec, by the owner (D-NT-9): the two limits are once for each day and whole (their limit with what was added today), so
  after Add 10% today they are warned and told again; free of the kind's day-long hold.
- Evidence (23 to 24 Dec, prod, read 25 Dec): a member's Strand on a Mac paused at 22:17 UTC and reported about every 11.5 s until 15:55
  the next day (5,527 reports), against a daily limit of 12,000; their own device had notifications on and took every other send ('ok').
  At that pace a player uses at most about 7,500 a day, so `usesUp` (members.ts) never held from 22:32 (1 h 43 min to the reset) through
  the morning, the full 12,000 coming back at 00:00 UTC. By 14:45 it did (their 80% line went then), but at 13:45 the same person's
  paused Odin, on another Mac since 13:27, had been told, and `pick` sends one line of a kind a person a day, so Strand's was never
  sent. Measured: the hub's kept `told` and `last` keys, the sittings and requests_people rows (counts only).
- Code: `worker/members.ts`, `worker/needs.ts`, `worker/util.ts` (pausedSql, pausedOf), `src/data.ts` (pausedOf, needsOf), `worker/front.ts` (seatFor, note: `still`), `worker/kept.ts` (DUE), `worker/api.ts` (needsNow, Usage `players`, `paused`, sittingsOf `often`), `worker/push.ts` (pushTo, turnedOff), `src/data.ts` (MEMBER_KINDS, spanSaid), `src/push.tsx` (ThisDevice, PushOffer), `migrations/0111_sittings_still.sql`
- Amended 30 Dec (owner, through Fable: learned:D-CO-7): `paused` widens to their apps busy while nothing of theirs plays, under the same
  switch (renamed "An app left paused or busy": mine, same entry); and a new kind, `last`, "Your last play today".
- Home: [features.md](features.md), Notifications; [PRIVACY.md](../../PRIVACY.md), Notifications.

### D-NT-3 A film saved before it was out: told once, when it can be played
- Decided: 20 Dec, by the owner (19 Dec: "I want to hear more about the mechanics and cost", then "eval if it's worth doing
  considering everything and what we are"; the wording "<title> is now available"; 20 Dec: "ok" to the evaluation's scope).
- Reason: the rule for notifications is that someone must act, something they asked for happened, or their account's safety. Saving a
  film that is not out yet is asking to watch it once it is; the hub is the one place that can say when it can be played in their own
  apps, as their own setup finds it. A show's new episodes stay their tracker's to tell (D-NT-2).
- Measured (20 Dec): four people have watchlists, 108 films. All 100 that answered had versions or a "not out yet" notice; none was
  simply empty, so "no versions to some versions" is no signal: films not out came back with fakes and clips before the release filter
  (D-VR-1), and with no playable version after it. 14 of the family's films are not out at home; Jagun Jagun 2's case (a streaming
  exclusive, on no watchlist) is outside what this can tell.
- Rule: films only. The ready day is AIOStreams' own (D-VR-1): the first home release (TMDB types 4 to 6) anywhere, or a year after
  the film first came out where TMDB lists none; no dates at all, any day. A film is waited for only when its ready day had not come
  when the hub first saw it on their watchlist; one out already is never told, findable or not. From its day, one look-up a day through
  the person's own streams address, as their apps make it (worker/streams.ts): a version with a link, and they are told, once ("<title>
  Is Now Available", "It was on your watchlist. Play it in any of your apps.", opening their page); none yet, again the next day, for 60
  days at most. A film that leaves their watchlist goes, only on a read of both lists that came back whole. Only for people with
  notifications on at a device, never while they or their group are paused or after they left (pausedSql), sent only where "A film you
  saved is out" is on (MEMBER_KINDS). One person a run, once a day each; its own Background work row.
- Cost: TMDB for each film not known yet or waited for (kept per hub a day with every other TMDB answer); one stream look-up a day per
  film whose day has come and is not found yet: none before a film's day, so on most days none at all, and a handful around a release.
- Code: `worker/available.ts`, `worker/rows.ts` (watchlistFilms), `worker/ahead.ts` (homeOf: `a`, `n`), `worker/steps.ts`,
  `worker/api.ts` (availableQuery), `src/data.ts` (MEMBER_KINDS), `src/pages.tsx` (Background work), `tests/api.test.mjs`
- Home: [features.md](features.md), Notifications; [PRIVACY.md](../../PRIVACY.md), Notifications.

### D-NT-4 A member is told of their account and their circles
- Decided: 25 Dec, by the owner.
- Reason: someone signing in as them, or their PIN or circles changed by someone else, is about their account's safety or their say in
  who opens their profile: they must be able to act on it, and only they can tell whether it was them.
- Amended: 25 Dec, by the owner: two more, someone getting their PIN wrong (learned:D-PE-9) and being made a circle's manager, or handed
  one; and, later that day, a third, their profile opened on a circle's TV, off on every device until they turn it on there, though a
  circle's profile switch was no news before (below).
- Rule: seven kinds, each with its own switch (src/data.ts, MEMBER_KINDS), told whether or not they are paused (none is about playing):
  - A new sign-in on your account (`signin`): a player app signing in as them (front.ts, letIn) from a device not signed in as them
    already, with a password or Quick Connect: "Odin on Living Room TV signed in as you at 9:40 PM. Not you? Rotate your app password under
    Connect." The app and the device's name as Connect lists them (no article: a device's name may be "Ada’s iPhone"); the time in the hub's
    time zone (the one its manager's page last said, as the year in review goes by), with "UTC" after it when none is known. Not a circle's
    profile switch on a shared TV (every evening, and nobody's password), and not the first app a profile connects within a day of its
    making (FIRST_QUIET: that is them setting up; the owner's "moments after they created their profile", taken as a day).
  - Your PIN changed by whoever runs the hub (`pin`): set or changed, "Your profile PIN was changed. Whoever runs the hub set a new PIN on
    your profile; ask them for it, or set your own under Connect."; taken off (only when there was one), "Your profile PIN was removed.
    Whoever runs the hub took the PIN off your profile, so anyone at a shared device can now open it. Set a new one under Connect." Never their
    own change. "Under Connect", where the PIN is (Profile circles), not the owner's draft "under Profile", which no page is called.
  - Removed from a circle (`circle-out`): taken out by someone else, never leaving it themselves: "You’re no longer in Living Room. Ada
    removed you from the circle, so your profile isn’t offered on its devices any more.", or "Whoever runs the hub removed you ...". Not
    "your devices went back to its profile picker": the owner found it unclear.
  - Someone joined your circle (`circle-in`), to each of its managers but the one who came in: by an invitation, "Ben joined Living Room.
    Ben accepted the invitation and can now pick their profile on the circle’s devices." (no pronoun the hub doesn't know: the name again,
    and "their" for the profile; "the invitation", as another manager may have sent it); added directly by whoever runs the hub, "Ben was
    added to Living Room." A join by a circle's link or code is not an invitation accepted and says nothing.
  - Someone got your PIN wrong (`pin-tries`): their profile PIN typed wrong 9 times running in one circle, once, as the hour's wait
    begins (learned:D-PE-9): title "Someone Got Your PIN Wrong", "9 wrong tries on Attic TV, so it waits an hour between tries now. Was it
    you? Clear it in Connect." The TV's name as Connect lists it; it opens Connect, where Clear it is. No blame: it may have been them at
    the remote.
  - Your profile opened on a circle device (`opened`; "circle TV" until 27 Dec), off on every device until turned on there (kept on the device as `+opened` among its
    kinds; the switch says "Off until you turn it on"): their profile picked on a circle's TV, from its picker or switched to there
    (front.ts, circleToken), "Your Profile Was Opened": "On Lounge TV, in Living room. Wasn’t you? Change your PIN in Connect.", or "Set a
    PIN in Connect." with none set. Once a pick (its key: the TV and the pick's moment); never for their own devices, nor when the TV was
    on them already. Who picked it cannot be told, so it goes whoever it was. Every other kind stays on by default.
  - Made a circle manager (`circle-manager`): made one by someone, "Ada made you a manager of Den. Open it under Connect to invite people
    or sign its devices out." ("Whoever runs the hub made you ..." when it was them), once, never when they managed it already; or handed
    one whose last manager was removed from the hub, as the member in it longest (learned:D-PE-12): "You manage Loft now. Its last
    manager is no longer in the hub, and you’ve been in the circle longest, so it passed to you. Open it under Connect ...". A circle the
    hub made is never handed down, so nobody is told.
- Code: `worker/members.ts` (signedInNote, PIN_NOTES, circleOutNote, circleInNote, pinTriesNote, openedNote, managerNote), `worker/push.ts`
  (pushTo, a `+` kind), `src/push.tsx` (ThisDevice), `worker/front.ts` (letIn,
  signedInTold, FIRST_QUIET, circleToken), `worker/api.ts` (the person's `pin`, a circle's `join`, `members` and `managers`, circleIn,
  forgetCircles, removePerson), `src/data.ts` (MEMBER_KINDS), `tests/api.test.mjs`
- Home: [features.md](features.md), Notifications; [PRIVACY.md](../../PRIVACY.md), Notifications.

### D-NT-8 A member's own Needs a look: what is theirs to put right, in the words their notifications use
- Decided: 25 Dec, by the owner (from a mockup they signed off).
- Reason: a member heard of their PIN waiting, Trakt needing them, or an app not sending their progress only as a notification, if they
  had notifications on, and their own page said nothing; the manager's Needs a look had it all, but only for the manager.
- Rule: at the top of a member's own page, the manager's Needs a look card with only their own lines, under what each is about: Your
  profile (their PIN waiting in a circle: "Your PIN is waiting 15 minutes on Living room TV, after 8 wrong tries.", the TV the last wrong
  one was typed on, with Clear it after it as Add 10% today is: learned:D-PE-9), Trakt (needing them to sign in again, or refusing their
  account) and Your apps (one not sending their progress, a player left on one spot). The Trakt and apps lines are the very words and
  rules of their notifications (members.ts, linesOf: one source), from the same facts needsNow reads, read for them alone; the limits are
  not there (nothing of theirs to do). Each line goes once it is put right; with none, no card. Only the member sees theirs, on their
  own page: the manager's view never carries them (the manager has their own Needs a look). Each a link to where it is put right.
- Code: `worker/api.ts` (state, ownNeeds, playersOf, OWN_KINDS), `worker/members.ts` (linesOf), `src/data.ts` (OwnNeed, pinWaitSaid,
  waitSaid), `src/pages.tsx` (OwnNeeds, JoinPage), `worker/front.ts` (pinOpens), `migrations/0115_circle_tvs.sql`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Notifications.

### D-NT-5 Every notification sent is kept 30 days
- Decided: 25 Dec, by the owner ("keep a record of sent notifications").
- Rule: each notification the hub sends (to a member's or the manager's devices, and the manager's address) is a row of notes_sent
  (migrations/0112): the hub, the person (the manager's '#hub'), its kind, the line it told (`key`, '' for none), its title and words,
  when, and how many places it went through and how many failed. Written beside the devices' own results (push.ts, pushTo; for the
  manager's lines failover.ts, send, with the address's answer; never the code that proves an address). Kept 30 days, pruned by the
  daily clearing (forget.ts, its Background work row "Clearing old activity" says so); not in a backup; gone with the person or the hub.
  Internal: no page shows it yet. Never an address, a device's keys or a sign-in.
- Amended 25 Dec, by the owner (learned:D-NT-7): each person reads their own under Recent, and whoever runs the hub the hub's own lines.
- Code: `worker/push.ts` (noteSent, pushTo), `worker/failover.ts` (send, sendAddress), `worker/forget.ts` (NOTES_KEEP), `worker/backup.ts` (PLACES),
  `worker/api.ts` (removePerson, hub deletion), `src/pages.tsx` (Background), `migrations/0112_notes_sent.sql`
- Home: [PRIVACY.md](../../PRIVACY.md), Notifications.

### D-NT-6 Whoever runs the hub has a switch for each kind of their notifications, on each device
- Decided: 25 Dec, by the owner.
- Rule: the manager's lines on their devices fall into kinds (src/data.ts, HUB_KINDS), each with a switch on each device under Hub, Status,
  Notifications, as a member's kinds are (D-NT-2): the hub at its daily budget (its budget reached, and a busy day past 60% of the site's
  allowance), someone needs a hand (Trakt to sign in to again, MDBList refusing their key, a profile that can't sign in to an app, an app
  not sending progress, apps failing to sign in), someone reached their daily limit, a player left paused, someone left the hub, and
  switched to a backup server (failover.ts: Home moved, streams from another server, no listed server passing). Which a line is: its
  key (hubKindOf). Every device starts with all on. A line off on every device is not noted as told, so it goes once a switch is on
  again while it stands. The hub's other lines (its database's reads, old setups, no backup, Trakt refusing the hub's app) have no switch
  and always go. The address (ntfy, Discord, Slack) has no switches and takes every line. Their own person kinds under You stay as they are.
- Not built in this change: "A streams addon keeps failing" (the seventh kind the owner named), which needs per-addon counts the hub does
  not have yet.
- Amended 25 Dec, by the owner (learned:D-AD-2): the seventh kind is built, "A stream source having trouble" (`addons`), keyed as the hub's
  own line "#hub addon <id> <since>" (hubKindOf, sentKindOf).
- Amended 29 Dec (D-CO-1, on the owner's "the 100k is irrelevant"): the budget's kind is the hub near its budget (`#hub near <day>`) and
  at it; the busy day is gone. Its title, "The hub near or at its daily budget", is mine.
- Amended 29 Dec (D-NT-9): the budget's lines are keyed `#hub near <day> <whole>` and `#hub budget <day> <whole>`, someone's limit
  `<person> limit <day> <whole>`; hubKindOf reads these and the keys kept before.
- Code: `src/data.ts` (HUB_KINDS, hubKindOf), `src/push.tsx` (ThisDevice), `worker/api.ts` (push `off`, the state's `push.off`), `worker/needs.ts`, `worker/failover.ts` (send: `gate`), `worker/addons.ts`, `tests/api.test.mjs`
- Home: [features.md](features.md), Notifications.

### D-NT-7 Each person sees the notifications the hub sent them, and only theirs
- Decided: 25 Dec, by the owner: a Recent list under each person's own notifications; whoever runs the hub never sees a member's list,
  and a member never the hub's.
- Reason: a notification read on a lock screen and swiped away is gone, and one that never arrived leaves no trace; the record kept 30 days
  (D-NT-5) lets the person it was for read it again and see that one didn't reach them. What the hub told a member is theirs, as their
  sign-ins are (D-PE-2): their manager sees on how many devices they have notifications on, and nothing of what was said.
- Rule: GET /api/push/sent answers only the asker's own (a member's person, the manager's '#hub'); nothing in the request names
  anyone (a member's sign-in held beside the manager's is that member's: their password or passkey made it, D-PE-3; the manager taking a
  member's view without one is not signed in). Newest first, by when and then the order written, ten a page (SENT_PAGE) with `more`,
  where the next page starts, from the last 30 days (NOTES_KEEP; the daily clearing may not have run yet). Each: when, its title and
  words, its kind (src/data.ts, sentKindOf), and `missed` when none of the places it went to took it (delivered 0); never its key, the
  counts, an address or a device. A member's kind is the one it was sent under. The manager's is kept as how it was sent ('acted',
  'needs', with the line it told), so it is read back: a server's line ('acted', and 'needs' keyed "nowhere home|streams <url>" or
  "cover home|streams <url>", failover.ts) is Switched to a backup server; a Needs a look line ("<person> <key>", the hub's own under
  '#hub', needs.ts) is the kind its switch goes by (hubKindOf), or About the hub for the hub's own with no switch. Notifications are on
  and Send a test keep their own ('on', 'test'). One the hub had nowhere to send is not in the record, so not in the list.
- Shown: under You below their notification switches (Recent), and under Hub, Status, Notifications below the card, whatever the card
  shows; each a line with its title, its words, its kind and when ("2 hours ago", the exact time in the site's tooltip on hover or a
  tap), and "Didn’t reach any of your devices." ("... or your address." for the manager, whose record counts the address with the
  devices) when it reached none. Empty: "Nothing sent to you in the last 30 days." Read again from the top when the state's last-sent
  moves.
- Code: `worker/push.ts` (sentOf, SENT_PAGE, NOTES_KEEP: it imports nothing of the site's, as the tests load it alone), `worker/api.ts` (push `sent`, with sentKindOf), `src/data.ts` (SentNote, sentKindOf, sentKindTitle),
  `src/push.tsx` (RecentNotes, agoSaid), `src/pages.tsx` (Notifications, the person's You), `src/sample/fake.ts` (sentSample), `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Notifications; [PRIVACY.md](../../PRIVACY.md), Notifications.

### D-NT-9 Someone who runs out is told each time, and warned before: a daily limit or budget raised today is a new whole
- Decided: 29 Dec, by the owner: "did the user see the failure? If so then why not count it. Someone saw that". Someone who runs out
  has to be told every time they run out, and warned before.
- Reason (29 Dec, prod): a member was told "You’ve used 86% of today’s limit." at 08:15 UTC and "You’ve reached today’s limit." at
  09:00. The manager then pressed Add 10% today for them (extra 14,400 on their row), they played on, and that evening reached the
  raised limit; nobody was told. Their near and reached lines were keyed by the day alone (`near <day>`, `limit <day>`), and a kind was
  held a whole day after its last send (`last`), so the second reach was already "told". The manager's line about them ("Reached today’s
  limit.", key `<person> limit`) was held for a day after it was told too, and the hub's own near and reached lines (`near <day>`,
  `budget`) had the same shape: the hub's Add 10% today (28,000 added that day) could be used up just as silently. The day-long hold on
  a key without a day also kept a reach the next day (under 24 hours after the last) untold.
- Rule: a person's near and reached lines (to their own devices, members.ts), the manager's line about them (needs.ts, from api.ts's
  needsNow) and the hub's own near and reached lines are each keyed by the UTC day and the whole they are measured against: the daily
  limit or budget with what was added to it today (`near <day> <whole>`, `limit <day> <whole>`, `budget <day> <whole>`, kept under the
  person and in the hub's rows_cache '#hub' NEEDS `told` as before). Each whole gets its own near (80%) and its own reached, once each;
  never again for one whole, however long it stays, and never just because time passed. A person's two limit lines are free of their
  kind's day-long hold (`last`), as a left player is: their key says when they may come again. Someone's line on the manager's page
  keeps its key `limit`; only what is told carries the day and the whole (hubKindOf reads both, and the old `budget` and `limit` kept
  before this change). The day in the manager's and the hub's keys is the one today's counts were read for (requests.ts, today),
  so a key names the counts and whole it came from (a look at the turn of the day, or a test's look whose clock runs hours ahead of its
  counts, keeps the same key while the counts stand).
- Mine, beyond the owner's words: a raise that leaves them past 80% of the new whole (Add 10% today at 100% leaves them at about 91%) is
  told the near line for the new whole at once, rather than nothing until they reach it, saying what is left: "More was added to today’s
  limit. You’ve used 91% of it, with 9% left." The near line always says what is left now ("You’ve used 82% of today’s limit, with 18%
  left."; the hub's "The hub has used about 32,000 of today’s 40,000, with about 7,600 left. It resets in about 6 hours.", each figure
  rounded on its own as Today rounds). With something added today, the reached lines say so: "You’ve reached today’s limit, with what
  was added today. Plays start again in about 3 hours.", the manager's "Ada: Reached today’s limit, with what was added today.", the
  hub's "The hub reached today’s budget, with what was added today. ..." (on the page too). A raise that still leaves them past the new
  whole is that whole's reached line: still out, told so. The page's line about someone stays "Reached today’s limit." (it has Add 10%
  today beside it and says in place what was added). A whole changed another way the same day (their share or the budget changed) is a
  new whole too. At the first look after this ships, anyone past or near a whole today is told once more under the new keys.
- Supersedes: in part, D-CO-1's 29 Dec amendment, "told already that day, it is not told again after Add 10% today brings it back",
  and D-NT-2's "the two limits once a UTC day".
- Code: `worker/members.ts` (linesOf, pick, KEYED), `worker/needs.ts`, `worker/api.ts` (needsNow, Usage `extra`, wholeOf), `src/data.ts` (hubKindOf, needsOf `added`, hubReached, hubNearSaid), `src/pages.tsx` (NeedsLook), `tests/api.test.mjs`, `tests/aiom.test.mjs`
- Home: [features.md](features.md), Notifications; [limits.md](limits.md).

## People in a hub

### L-PE-01 A page's own call can reach the hub before the page's save of what it is about
- Tags: site, people
- Seen: 26 Dec, on a real hub: the manager added someone on People and went straight to their Settings to give them a display name.
  Adding them is a save the page sends a moment later (PUT of the person, then the apps brought in step); the name is a call of its
  own (PUT of the person's alias). Both reached the Worker in the same second and the name ran first: refused, 404 "This person is
  gone" (worker/api.ts, person). The add then saved; the apps' part of it failed (an addon's manifest timed out: "Your changes are
  saved here and will be sent on the next try."). The name, tried again 40 seconds later, saved.
- Evidence: the Workers logs of that minute, and the code at that version: `live.call` went at once, beside the page's queue of saves
  (src/App.tsx), which waits 400 ms for more changes before it sends. Reproduced in the browser test with the add held back.
- Confidence: measured (one case, its logs); any call about something a save of the page's is still writing could do the same (a
  picture, a PIN, a person's sign-in details on the page that opens with them).
- Led to: every call the page makes itself waits for every save the page has made or is making (App.tsx, after), so the hub hears
  them in the order they were made. If one of those saves fails, the call is not sent and says so, after the save's own reason: "Could
  not reach the hub. Check your connection. So this wasn’t sent either." The apps catching up after a save are not waited for: what they are sent is saved
  already, so their failing holds nothing up.
- Code: `src/App.tsx` (Hubbed: after, drain), `src/live.ts` (Live), `src/pages.tsx` (ProfileName, useCreds), `tests/browser.mjs`

### D-PE-2 Sign-ins to the site are recorded, listed, and each can be signed out
- Decided: 9 Dec, by the owner (folding "last signed in" and "sign out everywhere", parked before).
- Reason: nobody could see where their page, or the manager's account, was signed in, or end one sign-in without changing the password.
- Rule: each sign-in keeps when it began, when it was last used (written at most once an hour, to keep writes low), a short label of its
  browser and device ("Safari on iPhone", from the user agent; the user agent itself is not kept) and whether the page said it is an
  installed app. Never an IP address. Listed under You for a member, theirs alone (owner, 9 Dec; docs/vision.md, 7: their sign-ins
  never reach anyone else: their manager is told only on how many devices notifications are on, a count, and can neither list nor end
  their sign-ins; Reset still ends them all), and on the manager's account for their own: label, last used, whether notifications are on there, and Sign out for each but this device, which ends it and its notifications; and Sign out everywhere else. Sign-ins whose
  30 days are over are deleted daily. A sign-in lasts 30 days from its last use (owner, 9 Dec): the once-an-hour write of its last use
  renews it, and its cookie with it, so a device in use, and its notifications, never lapse; one unused for 30 days ends. Its age for
  ASKED_SINCE is read from when it began (`started`), which a renewal never moves.
- Code: `worker/api.ts` (whoIs, newSession, signinsOf, signOut), `worker/forget.ts`, `src/push.tsx` (SignedInOn), `migrations/0088_signins_push.sql`
- Home: [features.md](features.md), People and limits; [PRIVACY.md](../../PRIVACY.md), What a hub keeps.

### D-PE-3 A person's link opens only with their password or passkey, given here or already
- Decided: 28 Nov, by the owner: a person's link always asks for their password or passkey, the manager's browser included (until then a
  manager's browser was let into a joined person's page from their link with none). Amended 10 Dec, by the owner: where this browser
  already holds a sign-in as them that their password or passkey made, the link opens without asking.
- Reason: on 28 Nov, a manager could open anyone's page, their own accounts and syncs included, with the manager's sign-in alone. On 10
  Dec, the manager who had given a person's password in a tab was asked it again in each new tab: the person's view is kept per tab
  (src/live.ts, beAs), while the sign-in it uses is held by the browser for 30 days.
- Rule: the first call a link makes (POST /api/join with no password) answers "open" when a tab or the browser's own sign-in is that
  person, or when the browser holds a sign-in as them beside the manager's (the `hub_p_<id>` cookie) whose session is still on, is theirs
  in that hub, and began after ASKED_SINCE (28 Nov, 22:00 UTC: every one since was made with their password or passkey). The page then
  makes that tab theirs and opens their page. Anything else asks, as before: no held sign-in, one ended, expired or deleted, another
  person's, or one from before ASKED_SINCE. The manager's sign-in alone never opens a joined person's page. Sign out in their tab ends the
  held sign-in, and the manager's Sign out ends every one this browser holds. On a link nobody has used yet, whoever opens it chooses the
  password, the manager too.
- Code: `worker/api.ts` (join, heldFor, whoIs, ASKED_SINCE, signedIn), `src/pages.tsx` (JoinGate), `src/live.ts` (beAs), `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), People and limits.

### D-PE-1 A member can leave a hub; nothing of theirs goes until the manager decides
- Decided: 8 Dec, by the owner.
- Reason: someone who wanted out of a hub could only ask its manager, and Remove deletes their history and Activity at once, with no
  way back.
- Rule: only the member leaves, from their own page (You, Leave this hub, asked first), never the manager for them, nor a page held
  beside the manager's. At once their apps are signed out (a new app password, as Sign out everywhere) and nothing plays (the gate Pause
  playing goes by, and no app sign-in); their Trakt and MDBList syncs stop with their connections kept; the background work passes them
  by (src/graph.ts, `left`). Nothing of theirs is deleted, and nothing goes by itself: no timer. Their page says only that they left and
  that whoever runs the hub can bring them back. The manager is told ("<Name> left the hub." on Needs a look and in notifications), sees
  them as Left on People, and brings them back (playing, syncing and the background work on again; their setups made again; their apps
  sign in again with the new app password) or removes them as anyone is removed.
- Code: `worker/api.ts` (leave, back, leftState), `worker/util.ts` (stayed), `src/graph.ts`, `migrations/0086_leaving.sql`, `src/data.ts` (needsOf, leftSaid), `src/pages.tsx` (LeftActions, JoinPage)
- Home: [features.md](features.md), People and limits; [PRIVACY.md](../../PRIVACY.md), Leaving a hub.

### D-PE-4 A device id shared by more than one person gets a line per sign-in
- Decided: 15 Dec, by the owner ("When a device id is shared by more than one person, each sign-in gets its own line").
- Reason: an app signing in replaced every earlier line of that person with the same device id, as Jellyfin does. Nuvio sends one fixed
  device id from every install, so a member's second Nuvio screen signing in signed the first out, and the first's name was lost (the
  new line takes the app's own, "Web").
- Evidence: prod, read only, 15 Dec: 7 people on the owner's hub share one Nuvio device id, and a member's Nuvio at another home sent
  the same one. Nuvio signs in rarely: lines made 24 to 27 Nov were still in use on 14 Dec with no sign-in since. Every other app on
  the hub sends an id of its own per install; Odin signed in again 4 times in 7 days, each time replacing its own line. Playback
  already tells screens apart by the sign-in line (`devices.ref`, a seat's `screen`: learned:D-PB-1), never the device id.
- Rule: at a sign-in (by name and app password, or Quick Connect), when another person in the same hub has a line with that device id,
  the new sign-in is a line of its own and the person's earlier lines stay, each with its token and its name. Otherwise the earlier
  line with that id is replaced, as before. Decided at each sign-in from the lines there are then: once nobody else has a line with the
  id, the person's next sign-in with it replaces all of theirs with it. 30 lines a person at most, the least recently seen going first,
  as before. Each line is renamed and removed on its own (by its `ref`).
- Cost: a screen that signs in again with a shared id (Nuvio signed out and in on the same screen) leaves its old line until it is
  removed under Connect, or falls past the 30. Thirty such sign-ins with none of their other apps used between would push those apps'
  lines past the 30 too (the test run did, signing two people in from one id over and over, until each was given an id of its own as
  real apps are). Nuvio signs in rarely, so this is rare.
- Not covered: what goes by a device's name (app and name, a seat's `on`) still takes two of one person's lines with the same name
  for one: a title's file reads (`fetches`, kept by person, title and device name), an app gone quiet and a player left paused (Needs a
  look and a member's notifications), and Activity folding a reopened stretch into the sitting before it. Renaming either line under
  Connect tells them apart there too, from then on.
- Code: `worker/front.ts` (letIn), `tests/api.test.mjs`
- Home: [features.md](features.md), People and limits; [apps.md](../apps.md), Nuvio.

### D-PE-5 A setting is permitted by what it is about, never by the record it is kept in
- Decided: 16 Dec, by the owner ("Judge a change by what it is about, not where it is stored").
- Reason: a member's kinds of pick (their switches and their order) are kept in their settings record, beside quality and languages,
  only because that record already layers hub, group and person (22 Nov). The save refused any change to that record from a member
  without Change playback, so a member who could arrange their Home but not change playback saw Kinds of pick, and a daily row's
  Less and Don't pick, on their Home, and every change failed. Nobody had decided that: where the kinds were stored had leaked into who
  may change them.
- Rule: a member's change is judged by what it is about. The kinds of pick (forYouKinds, forYouOff, forYouOn, forYouOrder,
  forYouPlaces, forYouBecause) are part of Home, so they go with Arrange their Home, and a member without it is refused with
  "Arranging Home is turned off for you". The rest of the settings go with Change playback, as before, with the content limit, daily
  limit and custom label checks unchanged. A save that changes both needs both, and is refused whole otherwise. On their own page,
  without Arrange their Home, Kinds of pick is shown as it is (no drag, switch or reset) with "Changing Home is turned off for you.
  Your manager can turn it on.", and a daily row's sheet has no Less or Don't pick. The manager's pages are unaffected. A setting added
  later is placed by what it means for the person, whichever record holds it.
- Code: `worker/api.ts` (savePerson, HOME_SETTINGS, aboutHome), `src/settings.tsx` (ForYouEditor, KindLine), `src/pages.tsx` (PersonSections), `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Home and rows (Kinds of pick); [daily-rows.md](../daily-rows.md), Theirs to change; [running-your-hub.md](../running-your-hub.md), Adding people.

### D-PE-6 One order for people, on every page, sorted once by the hub
- Decided: 17 Dec, by the owner (every list of people in one order).
- Reason: each list kept its own order. People and the Show picker listed people in the order they were added, Watch with the same,
  Advanced's setups in whatever order the database gave, and Start from and a TV's picker one flat list across groups. The same hub
  read differently from page to page, and someone added late sat at the end of every list.
- Rule: groups in the manager's order (Reorder groups: the hub's `order`; a group not in it after the rest, oldest first), and people A
  to Z by name within each group: one collation for every device, ignoring case and accents, ties by id. The hub sorts once, in the
  state it sends; the page keeps that order as it changes things on screen (someone added, renamed or moved, the groups reordered), so
  every list reads hub.people as it is and none sorts on its own. Where a list spans groups and the reader may see them, it is grouped
  under the groups' names once there is more than one (People, Activity's Show, Start from, Sign this TV in as…); a member's Watch with
  is the same order with no group named. Lists that are not lists of people keep their own order: Today's by-person use is ranked by
  use, a watch session's people go by when they joined, invites newest first, a watched-together line's people starter first, and the
  lists shared in the hub by when they were shared (that order also places their rows on a Home, worker/shared.ts). The picking queue
  still goes by when people were added (its position is its ready-by time).
- Code: `src/data.ts` (groupsInOrder, peopleInOrder, orderPeople, inGroups), `worker/api.ts` (state, needsNow, ownDoors), `worker/together.ts` (shownTo), `src/App.tsx` (update), `src/live.ts` (settle), `src/activity.tsx` (ShowPick), `src/pages.tsx` (PeoplePage, TvGate), `src/sample/fake.ts`, `tests/api.test.mjs`
- Home: [running-your-hub.md](../running-your-hub.md), Adding people; [features.md](features.md), People and limits.

### D-PE-7 A daily row's own sheet goes with arranging their Home, on the hub as on the screen
- Decided: 20 Dec, while answering the owner's question on why a daily row's sheet was hidden but its actions were not refused.
- Reason: a daily row's sheet (another of today's options in its place, keeping it, "Not from … again", and Allow again) arrived on
  25 Nov (e3ecf4b6) as its own route beside the Home save. The screen offered the sheet only to someone who may arrange their Home,
  but the route never asked, so the rule lived on the screen alone; and Allow again was offered to everyone. Nothing had decided it:
  the check simply stayed with the Home save it was written for.
- Rule: everything a daily row's sheet does is arranging their Home (as the kinds of pick are, D-PE-5). A person without Arrange their
  Home is refused with "Arranging Home is turned off for you", and Allow again is not shown to them. The manager may always.
- Code: `worker/api.ts` (personAction, foryou), `src/pages.tsx` (PersonSections), `tests/api.test.mjs`
- Home: [features.md](features.md), Home and rows.

### D-PE-8 Only the hub manager puts someone in a circle directly; a circle manager invites
- Decided: 24 Dec, by the owner (approved with this batch of circle fixes).
- Reason: any member can make a circle and so manage it, and anyone in a circle can be picked from its profile picker on the
  circle's TV (with no PIN, nothing is asked). Adding someone directly asks them nothing, so a circle manager could add anyone in
  the hub and then open their profile.
- Rule: `POST /api/circles/<id>/members` (add now) is the hub manager's alone. A circle manager who is not the hub manager is
  refused (403) and told to send an invitation; the person joins once they accept it on their page. The site offers Add now only to
  the hub manager, and Send invite to every circle manager.
- Code: `worker/api.ts` (circleAction), `src/pages.tsx` (CircleSheet), `tests/api.test.mjs`
- Amended 27 Dec, by the owner (asking whether adding someone to a circle had to start from the circle): the same direct add is also
  on a person's own Connect, as whoever runs the hub sees it, as Add to a circle beside New circle with them: a pick of the hub's
  circles they're not in, the same call and name check (learned:D-PE-17), shown only while there is such a circle.
- Home: [features.md](features.md), Profile circles.

### D-PE-9 Wrong profile PINs wait longer each time, never a lock, and the person can clear the wait
- Decided: 25 Dec, by the owner (five free, then 1, 5, 15 and 60 minutes; never a permanent lock; the recourse added the same day).
- Reason: a circle's PIN was guarded like a password: 8 wrong per profile, then a wait, in a fixed ten-minute window that started again
  by itself, about 1,150 guesses a day at a 4-digit PIN anyone at the TV could try. A lock that stays would be worse: someone else in
  the circle (a sibling) could shut a person out of their own profile for good. And a wait someone else's tries caused is the real
  person's problem, so they need a way out of it that is not the PIN itself.
- Rule: counted by profile and circle, across every TV of the circle (another TV of it carries the count along). Five wrong PINs go by
  with only "Invalid password" (PINs typed with a TV remote are easy to get wrong). After the 6th the next try waits a minute, after
  the 7th 5 minutes, after the 8th 15, and after the 9th and every one after an hour: at most 24 guesses a day once the waits are long.
  While a wait stands nothing is checked, the right PIN included (or the wait means nothing): the TV answers "Too many wrong PINs. Try
  again in 5 minutes." (whole minutes, rounded up, or "an hour"), and the wrong one that starts a wait answers "That PIN isn’t right. Try
  again in a minute.". The count clears on the right PIN, after a day with no wrong one, when the PIN is changed or taken off, or with
  Clear it: while a wait stands, their own Connect says so beside that circle ("After wrong PINs on your profile here, its devices wait 15
  minutes before the next try.") and at the top of their own page (learned:D-NT-8) with Clear it, which ends the wait at once (signed in to the site as themselves with their own
  password or passkey, that is proof enough); whoever runs the hub sees the same on that person's Connect and can clear it, and no other
  member can. At the 9th wrong one running they are told once (learned:D-NT-4). The address's own fence (40 wrong guesses of any kind in
  ten minutes) still holds, as a second limit. No wait is ever longer than an hour, so nothing locks for good.
- Code: `worker/front.ts` (pinOpens, PIN_FREE, PIN_WAITS, PIN_FORGET, pinWait, waitSaid, circleToken), `worker/util.ts` (fence),
  `worker/api.ts` (the person's `pin` and `pin-tries`, pinTriesCleared, state), `src/pages.tsx` (Connect, CircleRow, waitLeft),
  `worker/members.ts` (pinTriesNote), `tests/api.test.mjs`
- Home: [features.md](features.md), Profile circles.

### D-PE-10 Each member's Connect lists their circles' TVs, apart from their own sign-ins
- Decided: 25 Dec, by the owner (a circle login shows as a sign-in on each member's Connect, told apart from their own, and says when
  it is or was on them).
- Reason: Connect listed only the devices someone was on at that moment, so a member could not see where their profile could be
  opened: a shared TV on someone else, or at its picker, was nowhere on their page.
- Rule: under Signed in, after their own apps, a group for each circle they are in that has TVs ("Den", tagged Circle login), listing
  every device signed in with its login, on someone or at its picker: "On you now", "Last on you 2 days ago" or "Not on you yet". On
  their own page a line last on them (not one on them now, nor one never on them) has a quiet link to their PIN, "Wasn’t you? Set a
  PIN" with none, "Wasn’t you? Change your PIN" with one, that opens the PIN to type (owner, 25 Dec): no pop-up, no reminder. A
  member is given only their own: whether it is on them and when it last was, never who else uses it or when. Whoever manages the
  circle is given too when each was last used and which wait at the picker, for its card's Signed in list; whoever runs the hub, who is
  on each and when each person last was, as their Connect pages say it. A TV is one TV from its first sign-in to the circle on: its
  handle (`devices.ref`) is kept while it waits at the picker (`circle_gates.ref`) and given back when a profile is picked there,
  never found again by the device id it sends (learned:D-PE-13). When a
  TV stops being on someone (another profile picked, or back to the picker) that moment is kept (`circle_seen`), and goes with the TV,
  with the person (out of the circle or the hub), and after half a year. Nothing of this is new data about watching: only when a
  profile was on a shared TV.
- Code: `worker/api.ts` (tvsOf, state), `worker/front.ts` (wasOn, circleGate, gateOf, circleToken, letIn), `worker/forget.ts`,
  `migrations/0115_circle_tvs.sql`, `src/data.ts` (CircleTv, Device), `src/pages.tsx` (Connect, CircleSheet), `tests/api.test.mjs`,
  `tests/browser.mjs`
- Amended 26 Dec, by the owner: whoever manages a circle, and whoever runs the hub, see on its card who each TV is on now, by the name
  that person chose ("On Ada now · Used 2 hours ago", "On you now" when it is on them), or "At the profile picker": they look after its
  TVs, and to switch the profile on one (learned:D-PE-11) they need to know whose it is. A member who does not manage it is still given
  only their own: whether one is on them, never who else.
- Amended 27 Dec, by the owner (Connect rearranged): the TVs are on the circle's own card under "Your profile circles", under its
  people, in place of the circle's name tagged Circle login under Signed in: one circle, one place. The sign-ins section, now last
  ("Your sign-ins"), lists only their own login's apps, those used in the last 7 days shown and the rest folded under one row ("6 more,
  not used this week"), so a long list of sign-ins no longer pushes their circles far down the page. The line on them now offers
  Switch profile (learned:D-UI-3).
- Home: [features.md](features.md), Profile circles; [PRIVACY.md](../../PRIVACY.md), What a hub keeps.

### D-PE-11 A member's own sign-outs reach only them; signing a circle TV out is whoever manages it
- Decided: 25 Dec, by the owner (a member's actions reach only their own sessions: on a shared circle TV that is back to the picker,
  "only if it's on them now").
- Reason: a member on a circle TV signed the whole TV out of the circle three ways: Sign out on it under Connect, Sign out everywhere,
  and a new app password. Each deleted its line, so everyone else who used that TV had to sign the circle in again, though nothing was
  wrong with the circle's login.
- Rule: Sign out on a device under Connect, Sign out everywhere, a new app password and leaving the hub sign out each app signed in as
  them, and send each circle TV on them now back to its circle's profile picker: it stays signed in to the circle (the same token, now a
  picker gate for 30 days, and the same handle), so anyone in it picks their own profile without signing in again. A TV on anyone else,
  or at the picker, is not theirs and is left as it is; whoever runs the hub doing the same from that person's page is the same. Removal
  from the hub sends their circle TVs back to the picker too (a circle that goes with them takes its TVs). Signing a TV out of the circle
  altogether is for whoever manages the circle and whoever runs the hub: Sign out beside it under Signed in on the circle's card
  (`DELETE /api/circles/<id>/tvs/<ref>`); its app signs in again with the circle's login. Rotate still signs out every TV of the circle.
- Code: `worker/api.ts` (keepCirclePicker, signedOut, circleAction, personAction, forgetCircles), `src/pages.tsx` (Connect, CircleSheet),
  `tests/api.test.mjs`, `tests/browser.mjs`
- Amended 26 Dec, by the owner: whoever manages a circle, and whoever runs the hub, can switch the profile on one of its TVs on
  someone without signing it out of the circle: Switch profile beside it under Signed in on the circle's card
  (`POST /api/circles/<id>/picker/<ref>`), after "Switch profile on Den TV? Ada is on it now. It goes to choosing who’s watching.",
  then "Den TV is choosing who’s watching". The words are the TV's own, and never name the circle: "Back to picker" said the mechanism,
  and "Take Ada off Den TV" read like taking Ada out of the circle (owner, 26 Dec). It is exactly what that person's own Sign out on the TV does (keepCirclePicker): the TV keeps the circle login and its handle,
  anyone in the circle picks their profile there without the circle's password, when it was last on them is kept, and their own apps stay
  signed in. A member who does not manage the circle is refused (403), even for a TV on them (their own Sign out is theirs); one at the
  picker already is 409. The person whose profile it was is not told: it is what anyone at the TV does with Switch profile, which tells nobody, it
  takes nothing of theirs away (their other devices, their PIN and their place in the circle stay), and a notice that someone moved them
  off a shared TV would read as a warning about something ordinary. Someone who should not be on the TV at all is a PIN's job
  (learned:D-PE-9), and is said by "Your Profile Was Opened" when they turn it on (learned:D-NT-4).
- Amended 27 Dec, by the owner: a member's own button for a circle TV on them, on Connect, is called Switch profile, as on the circle's
  card (learned:D-UI-3). It is still their own sign-out of that TV (`DELETE /api/people/<id>/devices/<ref>`), so it is theirs whether
  or not they manage the circle; nothing it does changed.
- Home: [features.md](features.md), Profile circles.

### D-PE-12 Circles the hub made stay the hub's
- Decided: 25 Dec, by the owner.
- Reason: when the last manager of a circle was removed from the hub, the next member became its manager and its owner, even for a
  circle whoever runs the hub made: a hub's circle became one member's, and whoever runs the hub had not said so.
- Rule: for a circle whose owner is the hub (`#hub`), nothing is handed down: only that manager's role goes, as whoever runs the hub
  manages it anyway. Such a circle needs no manager of its own (its last one may leave or be made not a manager) and stays with nobody
  in it, for whoever runs the hub to fill again or delete. A circle a member made still passes, when its last manager is removed from
  the hub, to the member who has been in it longest (the earliest to join; the picker's order only between two who joined together),
  who becomes its manager and owner and is told (learned:D-NT-4); with nobody else in it, it goes, as when its last member leaves.
- Code: `worker/api.ts` (forgetCircles, circleAction), `src/pages.tsx` (CircleSheet), `tests/api.test.mjs`
- Home: [features.md](features.md), Profile circles; [running-your-hub.md](../running-your-hub.md), Adding people.

### D-PE-13 A circle TV is known by its own sign-in, never by the device id it sends
- Decided: 26 Dec, by the owner (approved as a fix to make before any app with a shared device id reaches a circle's picker).
- Reason: a pick from a circle's picker took over the latest line in that circle with the same device id, and a person's sign-in
  replaced every line of theirs with that id, circle TVs included. Some apps send one device id from every install (prod, read only,
  26 Dec: Nuvio 13 sign-ins on 3 ids, Plezy for Android TV 4 on 1), so a profile picked on one TV could have signed another TV of the
  circle out, or a member's own app could have signed a circle TV out. It could not happen yet: only AIOStreams apps reach the picker,
  and they make an id of their own per install (a random one per browser on the web, a saved UUID on Android).
- Rule: a TV picking a profile is the one holding the gate: its line is the one with the gate's handle (`circle_gates.ref`, which a
  TV keeps while it waits at the picker: learned:D-PE-10), and a switch is the line its own token belongs to. The device id is never
  used to find a circle TV's line, and a sign-in (by name and app password, or Quick Connect, into a circle or not) replaces only the
  person's own app lines with that id (learned:D-PE-4), never a circle's; a sign-in into a circle replaces nothing by its id. Sign out
  to the picker, a manager's Sign out and the TVs under Connect already went by the handle. Whether a sign-in is news to the person
  (learned:D-NT-4) is judged against lines of the same kind: their own apps for their own sign-in, that circle's TVs for one into it.
- Cost: a TV that signs in to its circle again while its earlier line still works (its app lost its token without signing out) is
  a second line, at its picker or on whoever is picked, and the first stays under the circle's Signed in until whoever manages the
  circle signs it out there, or it falls past a person's 30 lines. A sign-out from the app removes its line, so signing in again after
  one is a single line as before.
- Code: `worker/front.ts` (circleToken, letIn), `tests/api.test.mjs`
- Home: [features.md](features.md), Profile circles.

### D-PE-14 Ids are short codes and make the addresses; circle usernames follow names
- Decided: 26 Dec, by the owner.
- Reason: a person renamed from the name they were added under kept their page at that first name (#/person/<an old name>), and a
  circle renamed kept the TV username of its first name: the site went on saying a name nobody uses any more. The cause was the ids:
  each was a slug of the first name, so it described someone instead of identifying them, and every address made from it showed the
  name. Names change, collide and are personal; an id should identify, not describe, and an address should show no name.
- Rule:
  - A new person's or circle's id is a short code, as a hub's is: 6 characters drawn evenly from lowercase letters and digits with no
    look-alikes (no 0, o, 1, i or l), unique in the hub, drawn again on a clash (`newKey`, the one maker of codes, in `worker/keys.ts`
    and given to the Worker by `worker/util.ts`: the browser makes a person's, the Worker a circle's and a hub's). It says nothing of
    them, and a rename never changes it.
  - A person's page and a group's are at their id (#/person/<id>, #/group/<id>), never at a name, so an address stays the same through
    a rename, with no names in it and no ties to break. People and circles from before keep their ids, name-shaped, in their addresses
    until a migration of its own gives them codes (their ids are keys in every table and seal secrets; learned:D-PE-15). An address
    that is no one's says so plainly. Where a name is wanted in place of someone no longer here, the page says "Someone removed", never
    their id.
  - A circle's app username, which a person types on a TV, follows its name, as a person's app login does: renamed, it becomes
    `circle-` and the new name's login (made as learned:D-PE-18 says), unique among the hub's circles and people (a short code after it where that is taken). The one it had
    stops working at once, as a person's old login does: whoever has it asks the hub for the new one (the owner, 26 Dec, overruling a
    30-day grace for the old username first built: "let them consult the hub for the real/new thing, we're pre-prod"). TVs already
    signed in stay signed in: their tokens are by the circle's id, never its username. Whoever sees the circle's login sees the new
    username.
  - A circle from before whose username still carried an earlier name was brought in line once, as a rename, on the first read of
    the hub's circles after this shipped; that catch-up (a write inside a read) was taken out once it had run on the hub.
- Code: `worker/keys.ts` (newKey), `worker/util.ts` (newCode), `src/data.ts` (newPerson), `src/pages.tsx` (CircleSheet, PersonPage,
  GroupPage), `worker/api.ts` (circleLogin, renamedLogin), `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), People and limits and Profile circles; [first-day.md](../first-day.md), A TV the family shares;
  [running-your-hub.md](../running-your-hub.md), Adding people.

### D-PE-15 Ids identify, never describe; the ones made from names moved once, and retired
- Decided: 26 Dec, by the owner. Groups included, old ids retired outright and none kept after the run, the same day.
- Reason: a person's, circle's or group's id was a slug of the name it was added under, and it sat everywhere: in every table that
  holds it, in the binding each sealed value is locked under, and in the variant ids the hub gives AIOStreams. A person renamed long
  ago was still keyed by their first name; a circle named for one person's TV and now the household's still said so. An id should
  identify someone and say nothing about them.
- Rule: a person's, circle's or group's id is a six-character code from the hub code's letters (`newKey`), unique in the hub, and
  the address of their page. The ids from before that describe (any id not of that shape, or one that is the name's slug) are moved
  once, by whoever runs the hub, in a short maintenance window (26 Dec, on prod; done and checked: none left to move, every id six
  characters, `id_moves` empty):
  - The hub goes down (`hubs.down`, which lapses by itself ten minutes after the last step): player apps get 503 with Retry-After 30,
    the site shows "Back in a minute" and loads afresh after, the background work does not start, and failover leaves the hub alone.
    Work already under way gets 75 seconds to finish, and the move holds the background work's lease until it is done.
  - Each id moves in one batch: every column that holds it, every value it sits inside, and every sealed value, opened with the old
    binding, sealed with the new one and opened again before anything is sent. The batch ends with a check that undoes it whole if
    anything of the old id is left, so each one is moved whole or untouched, and a run cut short carries on where it was. A sealed
    value that never opened stops that id, until whoever runs it says to carry it as it is.
  - A column named as an id would be that the move does not know stops it before it starts.
  - After the last id: anything written under an old id meanwhile is swept up, the setups are saved again (AIOStreams' variants are
    named by id; until then a moved person's streams go through the hub's own setup), and the hub comes back up.
  - Then an old id is retired and forgotten: no redirect, no alias, nothing that looks anyone up by it, and the hub keeps none. A
    link from before finds no one, and says so as any address that is no one's does. `id_moves` held the run's plan only while it
    ran and was emptied at its finish; the runner's report (private) and the backup taken before the run are the record.
  - A passkey made before still signs its person in: it is found by its own id. Its handle on the phone was made from the old id, and
    a new one is made from the current id, so one removed and added again on the same phone sits beside the old entry (accepted).
  - Usernames stay as they are: they follow names on purpose.
  - The move's code (worker/idmove.ts, scripts/move-ids.mjs, `/api/hub/ids`, its dry run's page and its tests) was removed on 27 Dec,
    once the run was checked on prod, with the old form of ids (src/data.ts, slug) it alone used. The maintenance switch it ran in
    stays, as a module of its own (worker/down.ts), turned on and off with scripts/down.mjs ([README.md](README.md), The maintenance
    switch). `id_moves` stays in the database, empty and unused, as migrations only add.
- Code: `worker/down.ts`, `worker/keys.ts`, `worker/api.ts` (downAction, whoIs), `worker/front.ts` (front), `worker/index.ts`,
  `worker/failover.ts`, `worker/streams.ts`, `worker/rows.ts`, `worker/backup.ts`, `src/App.tsx`, `src/live.ts`, `src/data.ts`
  (newGroupId), `src/pages.tsx`, `migrations/0119_id_moves.sql`, `scripts/down.mjs`, `tests/api.test.mjs`
- Home: [features.md](features.md), People and limits (Ids and addresses); [README.md](README.md), The maintenance switch.

### D-PE-16 Who can be picked: anyone in a circle with you, and anyone who lets the whole hub find them
- Decided: 26 Dec, by the owner (replacing each person's own "Let people invite me to watch together" of 10 Dec, D-WT-1).
- Reason: the people someone watches with are mostly in their circles already, so asking each of them to turn on a switch first was a
  step nobody needed; and Watched with (D-WT-2) needs the same answer to "whom can I name?". One rule for both.
- Rule: someone can pick, to watch together now or for Watched with, everyone sharing a circle with them, always, and anyone else in
  the hub who turned on "Let anyone in the hub find me" under You (each person's own, off to start with; their manager sees it as a
  line on their Settings, "Anyone in the hub can find them", and cannot change it). Never themselves. Starting or joining a session
  needs no switch of one's own. A member's name reaches another member's page only for someone they can pick, with the circles they
  share; a custom picture only for circle-mates. Whoever had the old switch on has the new one on (`people.findable`, carried over
  once, add-only; `together_open` is kept, unread, for a rollback). Turned off, invites still waiting from people outside their circles
  are answered Not now; Watched with asks wait as they were.
- Code: `worker/together.ts` (pickable, setFindable, pickedFrom, shownTo), `worker/api.ts` (together), `src/together.tsx` (FindMe,
  TogetherCard), `src/pages.tsx`, `migrations/0120_hub_findable.sql`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking (Watch together); [watching-together.md](../watching-together.md).

### D-PE-17 No two people in a circle share a name
- Decided: 26 Dec, by the owner.
- Reason: a pick of people, a "with Ben" and an ask name people by what they are called; two of one name in a circle could not be told
  apart there. Profiles nobody uses as their own (two TVs' Guests) can share a name, and the picker tells them apart by the circles
  under it, never by a TV's name.
- Rule: a new name (a person's own, or the one whoever runs the hub gives someone with no name of their own) already used by someone
  in a circle they share, letter case aside, is refused: "Someone in Den is called Bram already. Pick another name, so the two can be
  told apart." So is coming into a circle where someone goes by their name: joining by its code, its link or an invitation, put in it
  by whoever runs the hub, or a circle made with two of one name, with the same words. Anyone outside their circles may have it.
- Cost: names two people already shared in a circle before this stay as they are until one of them is renamed.
- Code: `worker/api.ts` (nameFree, namesFreeIn), `tests/api.test.mjs`
- Home: [features.md](features.md), People and limits.

### D-PE-18 What they copy is what works: a login is made clean when it is made, and sign-in forgives only capitals
- Decided: 27 Dec, by the owner ("what they copy is what works"; "no space or punct accommodations, if there are to be, do it before
  they copy not after").
- Seen: Connect's login card showed a person's name under Username ("Family TV", "Ada’s TV") while the login kept was their name with
  every run of what is no letter or digit made a dash ("family-tv", "ada-s-tv"). Typing the name worked only because sign-in made a
  login of whatever was typed, so what the card showed and what the hub kept were two things. A circle's sheet showed its login already.
  On prod 7 logins (3 people and all 4 circles) had a form the new rule makes differently.
- Confidence: told by the owner; counted on prod by the coordinator.
- Rule:
  - One function makes every login from a name (`loginOf`, src/data.ts): lower case; apostrophes, straight or curly, dropped ("Ada’s
    TV" is adas-tv); accents read as their plain letters (NFKD, combining marks dropped: José is jose); any other run of what is no
    letter or digit one dash, none at either end; 30 characters at most; "person" when nothing is left. A circle's is `circle-` and its
    name's (circleBase, then a short code where that is taken: learned:D-PE-14). A login it made comes back as it is.
  - Connect's card, and a circle's, shows the login as the hub keeps it, with Copy (`GET /api/people/:id/signin` answers `username`
    as the login). The note under it says "Capitals don’t matter."
  - An app's sign-in compares what is typed, trimmed and in lower case, with the login kept, and nothing else: "Family TV" no longer
    signs in where the login is family-tv; "FAMILY-TV" does. Nothing typed is made into a login.
  - A login is made when its name is given: a person added or renamed, a circle made or renamed. The one before stops working at once
    (no grace, as D-PE-14); apps signed in hold tokens and stay. A save that keeps the name keeps the login it has.
  - Every login made before was made again once, by the hourly look of the cron (`once:logins` in `runs`), in one batch. Two that
    would come out the same in a hub, or one that would take a login another keeps, are both left as they are and logged by id and
    count; so is a person's that would begin with `circle-`. It ran on prod on 27 Dec at 13:00 UTC, and every login there has the new
    form; its code (worker/forget.ts, cleanLogins) was removed the same day. Its marker row in `runs` stays.
  - "Someone else" on a device's Quick Connect page asks for a name and the person's password for this site; the name is made into a
    login by the same function, so their name or the login on Connect both find them.
- What the hub hands apps: the user an app is given (the sign-in's User.Name and SessionInfo.UserName, Quick Connect's, `/Users/Me`,
  a circle's picker) is named by the person's display name (their own chosen name, else their name), never their login; `/Users/Public`
  is empty. An app that keeps that name and sends it back as a username would be refused where the name has spaces or punctuation (it
  was already, where someone chose a display name of their own). Read from source, Jellyfin's Android TV app signs a saved user in
  again by its token alone, with no username sent; Swiftfin keeps the server's name for a saved user. Whether either fills its sign-in
  form with that name when a token stops working was not confirmed. Kept as the display name: the apps show it.
- Code: `src/data.ts` (loginOf, circleBase), `worker/front.ts` (signIn), `worker/api.ts` (circleLogin, savePerson, personAction,
  tvAs), `src/pages.tsx` (Connect, useCreds, ProfileName), `src/sample/fake.ts`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Signing in; [apps.md](../apps.md), Signing in; [first-day.md](../first-day.md), Signing in your apps.

### D-PE-19 An app's own Quick Connect approves through Jellyfin's own endpoint, the way the site does
- Decided: 31 Dec, by the owner ("the ethos for the hub is not to reinvent something a component or dependency already does well").
- Seen: AIOStreams' Settings → Account shows Enter a code when `/QuickConnect/Enabled` is true, and sends the code to Jellyfin's
  standard `POST /QuickConnect/Authorize?code=…` with the app's sign-in (read from source, packages/web/src/app/settings/account.tsx).
  The hub answered 403 there, so the app said "No device is waiting with that code" to every code.
- Confidence: read from source; the refusal from the hub's own code.
- Rule: the hub answers that endpoint itself, with the same approval as the site (`approveCode`: the same row, the same wrong-guess
  count per person and address, no profile PIN, as the site asks none). The device becomes whoever the app is signed in as, and the
  answer is Jellyfin's, `true`. Refused (403) from a circle's TV, before or after a profile is picked, from a profile nobody opened as
  their own (a Guest), and with a `userId` naming anyone else. The rest of `/QuickConnect/*` that the hub does not answer stays 403.
  Server info's `aiostreams.configureUrl` names the hub's own site, which opens on the person's page: the AIOStreams server's own was
  dropped as it names that server, so the app showed no Configuration button and no word of approving on a page.
- Code: `worker/front.ts` (approveCode, authorized, front), `worker/api.ts` (approveTv), `tests/api.test.mjs`
- Home: [first-day.md](../first-day.md), A TV of your own, with a code.


### D-PE-20 A TV's Quick Connect link opens the approve page with the code in, and the address keeps none of it
- Decided: 31 Dec, by the owner (a QR on the TV opens the page with the code filled in, leaving one tap: Approve; never approved by
  itself).
- The address: `{server}/web/#/quickconnect?code={code}`, where `{server}` is the hub's server address an app signs in with
  (`https://<site>/h/<hub code>`, on Connect) and `{code}` the six digits the TV shows. It is the path of Jellyfin's own web page,
  which player apps already link to; front.ts sends `/web` to the site as `/?tv=<hub code>`, and the browser keeps what is after the
  `#`. This is the shape to name in the server-info field AIOStreams is being asked for, `{code}` as the placeholder.
- Rule: the code rides after the `#`, so it never reaches the Worker or its logs. The site reads it once on opening (App.tsx,
  `linked`), takes it out of the address with history.replaceState (leaving `#/quickconnect`), and holds it for the page: through a
  sign-in on that page, until the page moves elsewhere. Only exactly six digits count; anything else is let go without a word and
  the page asks for the code. The page (TvGate) asks who the device is for as before; for someone signed in as themselves, Approve
  has the focus. Nothing is approved without that tap.
- Code: `src/App.tsx`, `src/pages.tsx` (TvGate), `worker/front.ts`, `tests/browser.mjs`
- Home: [first-day.md](../first-day.md), A TV of your own, with a code.

## Player state and pictures

### L-PL-01 Strand keeps state of its own
- Tags: players
- Seen: its Favorite sent nothing to the hub (2 Dec). With its own tracking on, its watched list can differ from the
  server's (30 Nov).
- Evidence: test taps, 2 Dec; one show, 30 Nov.
- Confidence: measured, 1 case each.
- Led to: the watchlist goes by the taps that do arrive; [players.md](players.md) says both.
- Amended 18 Dec, by the owner and the hub's records: Strand's Favorite does reach the hub. Watchlist taps from Strand on a Mac
  arrived from 2 to 11 Dec (films, series and episodes, and one taken off). The 2 Dec reading was wrong. Its own Watchlist is
  another thing: it goes to the tracker set in Strand, never through the hub.
- Code: `worker/front.ts`

### L-PL-02 Which apps follow the server's subtitle choice
- Tags: players, aiom
- Seen: AIOMetadata 4.2.3 tells every app SubtitleMode "Default" with no SubtitleLanguagePreference (its jellyfin/dto.ts,
  userConfiguration; and GET /Users/<id> on the test hub), keeps a Configuration an app POSTs and merges it into the user, and
  gives every version DefaultSubtitleStreamIndex null (streams.ts): nothing server-side picks a subtitle. A Jellyfin server picks
  one per version by the user's mode (its MediaStreamSelector). Which player apps read either, and which keep a setting of their
  own, is not known: none was tried.
- Evidence: AIOMetadata's source, 4.2.3 (read 7 Dec); the test hub's user object (7 Dec).
- Confidence: read from source for AIOMetadata; unverified for every app.
- Led to: the owner's Subtitles setting (7 Dec, default Smart, no per-show memory) is said both ways: in the user the apps read
  (signing in, /Users/Me, /Users/{id}, /Users) and as each version's starting subtitle, so an app following either follows it.
- Code: `worker/front.ts` (subtitled, subtitleIndex, configured), `src/settings.tsx` (SubtitleMode)
- Amended 11 Dec: Strand 1.0.4 reads neither (its program text has no DefaultSubtitleStreamIndex, and its reports say no track);
  it keeps its own Auto-Select Subtitles (L-PL-08).
- Amended 15 Dec: Odin goes by the hub's subtitle pick, seen by the owner in the app on 14 Dec: Attack on Titan S1E6 played English
  Full [MTBB] with Japanese audio, both the hub's picks. Nuvio and the other apps: still not tried.
- Re-check: in Strand, Odin, Nuvio, Streamyfin, Swiftfin and jellyfin-web, a film in another language with the setting on Smart,
  then Never; and after an AIOMetadata update (it may start picking itself).

### L-PL-04 Releases mislabel which subtitle track is forced
- Tags: players, subtitles
- Seen: an anime episode's English tracks were "English - Full (Forced)", flagged forced, and "English - Signs-Songs", not flagged. With
  Subtitles on Always the hub picked the signs and songs: it took the flag at its word, and the one unflagged English track was those.
- Evidence: 8 Dec, the owner's play with Always set (private evidence under this id).
- Confidence: told by the owner, 1 release; the naming (Full or Dialogue, Signs & Songs, Forced, Foreign parts, SDH) is the general
  convention of release groups, not measured across releases.
- Led to: a track's name decides what it holds, then its flag: full, dialogue or SDH in its name is every line; signs, songs, forced or
  foreign parts only the forced ones; neither, the flag. Always picks the full lines; the default mode on a dub picks the signs and songs.
  What was chosen for a play is kept on its sitting (with why: "English · Full (Always)"), for finding a fault. It was shown in
  Activity's details from 8 Dec; on 9 Dec the owner had it taken out ("debug data"): kept and served, not shown.
- Code: `worker/front.ts` (forcedOnly, subtitlePick, trackSaid, sized)
- Amended 11 Dec: the same release in Strand started the signs and songs by Strand's own rule, the hub's choice (the full lines) unread
  (L-PL-08). A file's own track labelled "English ass Forced" with Title "Full" is now named "English · Full", without Forced.
- Amended 29 Dec: forced lines from any language were picked. The default mode and Only forced lines took the best forced track of
  any language, so an English film with French, Italian or Czech forced tracks started with those on: 47 sittings across 7 people on
  the author's hub (the investigation of the owner's question of 29 Dec, D-AU-3). Forced lines now come only in the person's subtitle
  languages, else from a track that names no language; otherwise off. And audio that names no language was always taken as theirs, so
  an untagged Japanese track got no subtitles: now, where the title's original language is known and isn't theirs, it is taken as the
  original's and gets their full lines (mine, D-AU-3).
- Re-check: when a pick is reported wrong; the players' own "remember for this series" covers a person's choice meanwhile.

### D-AU-1 The audio a version starts on is the person's choice, the original language by default
- Decided: 9 and 10 Dec, by the owner.
- Reason: AIOMetadata 4.2.3 gives every version audio track 1 (its streams.ts, mediaSourceFor), so a dual-audio anime release started on
  whichever language the release put first, often an English dub, and the subtitle picked for it (L-PL-02) went by that dub.
- Rule: a setting under Playback, Audio, inherited hub, group, person like Subtitles: Original language (the default, where nothing is
  set: no saved value is changed), My language when there is one, or The file's default. In each version the hub answers with (a title's
  versions or details), DefaultAudioStreamIndex is the first track in the title's original language, else left as their server gave it;
  for My language, the first track in one of their audio languages (theirs in their order), else Original's choice; The file's default
  leaves it. The original language is the item's OriginalLanguage (AIOMetadata's, from TMDB: items.ts, originalLanguage), else TMDB's
  original_language from the search kept for the title (kinOf), waited for as the facts are. Codes are matched by meaning: "ja", "jpn"
  and "ja-JP" are one. Versions are never moved for it (their order is versions.ts's). The audio is picked first, then the subtitle,
  which goes by that track (subtitlePick reads DefaultAudioStreamIndex).
- Code: `worker/front.ts` (startingAudio, audioPick, originalFor, languageKey), `worker/versions.ts` (Facts.original, Kin.language),
  `src/settings.tsx` (AudioMode), `src/data.ts` (AUDIO_MODES), `tests/api.test.mjs`
- Amended 13 Dec, by the owner: seen in the apps on Blade Runner 2099 (an Italian dub marked default in the file, the original
  English second). Strand started on English: it reads DefaultAudioStreamIndex. Odin started on Italian with its own Preferred audio on
  No Preference: it starts on the track the file marks default (IsDefault); on Original it started on English. So the file's default
  mark moves with the choice: the chosen track alone is marked IsDefault in each version the hub picks a track for, and an app that
  goes by the mark starts where the person's Audio setting says. A version left as it came (one track, none in the language, the
  file's own choice) keeps its marks. An app's own audio setting, set to anything but No Preference, still wins in that app.
- Corrected 14 Dec, by what the apps did: Strand does not go by the hub's pick. It plays the file itself and reads its tracks and their
  marks from it (its audio menu shows the file's own [Default] on both tracks where the hub marked one), so DefaultAudioStreamIndex and
  IsDefault from the hub change nothing there. Its own Audio Language decides: a named language is matched by the tracks' languages;
  "Original" is the file's own default track (Italian on Blade Runner 2099 S1E8, German on Attack on Titan S1E6, both dubs marked
  default); its Anime Audio set to Sub plays Japanese (it looks anime up itself, on TMDB and Trakt). English on Blade Runner on 13 Dec was
  its own English setting. Odin goes by the hub's pick: on No Preference it played English on Blade Runner 2099 S1E8 and Japanese on
  Attack on Titan S1E6, as picked, which closes the Odin re-check. For Strand: Audio Language English, Anime Audio Sub (the owner's).
- Amended 29 Dec (D-AU-3): "Versions are never moved for it" no longer holds for Original language. A version can only start on a
  track it has, and a one-track English dub came first on anime, so for a person on Original language who doesn't speak the title's
  language, a version with a track in it now goes first (versions.ts, originalFirst), and their Streams setup ranks such files higher.
- Re-check: Nuvio, not yet tried; after an AIOMetadata update (it may pick itself; their server reported 4.3.1 on 14 Dec).
- Home: [features.md](features.md), Playback (Which audio plays).

### D-AU-2 Each app's plays of the hub's audio and subtitle picks were counted for a day, then removed
- Decided: 29 Dec, by the owner: asked whether the apps have been well behaved, playing the audio and subtitle the hub picks, they gave
  the go for a per-app count of it. How it was counted, kept and said was mine.
- Amended 29 Dec, by the owner: asked "The audio and subtitle card under Playback: it repeats a measurement you had removed earlier
  (only Odin reports tracks). Remove it?", they said "Yes". The card, its route and the counting are gone the same day.
- Reason for the removal: it measured again what L-PL-10 had settled. Only Odin says which audio and subtitle it plays; Strand and
  Nuvio never do, so for them the card could only ever say "Doesn't say".
- What it was (shipped 29 Dec, 3f9b1192): each sitting counted once by hub, app and day against the picks kept with the version
  (`ai`, `si` in the version record), shown under Hub, Playback as "Audio and subtitles in each app" (GET /api/tracks).
- Kept now: nothing. The picks are no longer kept with the version; no report reads or writes a sitting's marks; the counts and
  every sitting's marks are deleted once on every copy (worker/forget.ts, forgetTrackCounts, marker once:track-counts). The table
  (track_counts) and the column (sittings.tracks) stay, empty: migrations only add. The hub still picks each version's starting
  audio and subtitle as before (D-AU-1, L-PL-02).
- Code: `worker/forget.ts` (forgetTrackCounts), `migrations/0124_track_counts.sql`, `tests/api.test.mjs`
- Home: [PRIVACY.md](../../PRIVACY.md), Audio and subtitle counts.

### D-AU-3 Anime opens in its own language, and forced lines only in yours
- Decided: 29 Dec. The owner asked: "sometimes watching aot the auto picked stream would be english only.. no japanese, what do we
  tell the players to pick? that, and sometimes a player won't have any subs picked even when it has them. is there a setting not
  working well?" The answer was two faults in the hub, not a setting; the coordinating session briefed both fixes under vision rule 2
  (the hub makes the most of what it sees). How each is done is mine, labelled below.
- Seen: (1) Attack on Titan opened on a one-track English dub for a member on Original language: the hub starts each version on the
  original's track (D-AU-1), but a file with only English has none to start on. AIOStreams ranked it first: the Streams setup sorted
  library, cached, resolution, then language with [their languages, Dual Audio, Multi], and a file ranks by the first of its languages
  in that list (AIOStreams v2.38.1, sorter.ts). A dub says "English" in its name; a Japanese release often says nothing ("Unknown",
  last). languageFirst only moved a first version the person couldn't follow, and a dub they can. (2) The default subtitle mode picked
  forced lines in any language (L-PL-04, amended): 47 sittings across 7 people on the author's hub started French, Italian or Czech
  forced lines on English films; and audio that names no language was taken as theirs, so untagged Japanese audio got no subtitles,
  which is one way "won't have any subs picked" happens.
- Evidence: the hub's source (front.ts subtitlePick, versions.ts languageFirst, native.ts playback); AIOStreams v2.38.1 source
  (streams/sorter.ts, the language key; streams/filterer.ts, which adds "Original" to a file whose name says the title's original
  language from TMDB; utils/language-list.ts, where "Original" is a valid name); prod sittings and version records, 29 Dec (counts
  only, read-only). On the 54-title subtitles study (tests/versions-study.json.gz), the 16 titles made in Japanese, Korean or German:
  the new rule moves two first versions, Exit 8 (a Spanish dub to Russian and Japanese) and Naruto (Russian and English to Japanese,
  English and French); the other 14 already opened on one with the original, or had none (Doraemon, Monogatari).
- Rule (mine):
  - Forced lines, in the default mode and Only forced lines: from a track in the person's subtitle languages (theirs first), else
    from one that names no language; otherwise none. A forced track in another language is for that language's viewers.
  - Audio that names no language, in the default mode: the person's, as before, unless the title's original language is known and
    isn't theirs; then the original's, so their full lines come on and Activity says "(the audio names no language, the title’s
    isn’t yours)". Why: subtitles on a dub cost a tap; none on audio they can't follow costs the episode. The original language is
    looked up for this only when some version's audio names none.
  - The original language first (versions.ts, originalFirst), after languageFirst, only for a person on Original language whose
    audio languages don't include the title's: when the first version names its audio and none of it is the original's, the first
    version after it that has a track in that language, isn't suspect, can be followed (languageFirst's test) and plays at once too
    goes first. Library and cached may change places for this alone, as both play at once; one to be fetched never comes ahead of
    one that plays now. Not below 720p when the first is 720p or better (an SD file is a worse evening than a dub; my line). A
    version that names no audio is never moved, nor moved ahead of. My language and The file's default: no change.
  - The Streams setup's language order, for a person on Original language: Original, Dual Audio, Multi, then their languages; for
    My language and The file's default, their languages, Dual Audio, Multi, as before. Why Dual Audio and Multi ahead of English: a
    dual-audio release that says only "Dual Audio" ranked below a dub that says "English", and AIOStreams keeps five a resolution
    (resultLimits), so dubs could crowd it out before the hub saw it. An English film's English file says English, so it is
    Original too and nothing moves there. Every such setup is written once (SETUPS_VERSION 28).
  - Each version's audio languages are kept in its record (`l`, in the file's order, 'und' for a track that names none), so a dub
    that opened can be seen later. In the record's JSON: no migration.
- Not done: a Japanese release whose name and tracks say no language can't be told from a dub by the hub; it stays where AIOStreams
  put it. Apps that keep their own audio choice still win (Strand's Anime Audio, including the App Store Strand on a Mac; Nuvio Web,
  which may play a file's first track: apps.md).
- Code: `worker/front.ts` (subtitlePick, unnamedAudio, originalCodes, rightFirst, offered, Known), `worker/versions.ts` (originalFirst,
  Reader), `worker/native.ts` (playback, SETUPS_VERSION), `tests/api.test.mjs`, `tests/aiom.test.mjs`
- Re-check: in a week, from the version records (`l`) and the sittings that played them: how often a version whose only audio is in
  the person's language opened a title made in another language for someone on Original language, and how often the version played
  has the original's track.
- Home: [features.md](features.md), The original language first; [playing.md](../playing.md), The right file first, Audio and
  subtitles; [apps.md](../apps.md), Strand, Nuvio.

### D-AU-4 For Original language, a dub ranks after every other file at its resolution, never left out
- Decided: 30 Dec. Seen on prod: a Yoruba film from the Pithos source has its original version and a French dub; for a member on
  Original language, AIOStreams ranked the French 1080p above the original 1080p. The coordinating session briefed the hub's side
  of the fix; Pithos is changed separately to say "Dubbed" in every dub's file name. How it is done is mine, labelled below.
- Cause (read from source, AIOStreams v2.39.4): AIOStreams adds "Original" to a file's languages only when they include the title's
  original language (from TMDB) and that language is in its `LANGUAGES` list (streams/filterer.ts, `file.languages.push('Original')`
  under `LANGUAGES.includes(originalLanguage)`). That list has 53 entries (utils/language-list.ts, `LANGUAGES`): 48 languages plus
  Dual Audio, Dubbed, Multi, Original and Unknown. Yoruba is not one, nor Hausa, Igbo, Swahili, Tagalog, Urdu, Zulu, Afrikaans or
  Kurdish, and its name parser has no pattern for them (parser/regex.ts, `languages`), so the original parses as no language
  ("Unknown") and the dub as French. The language key ranks a file by the earliest of its languages in preferredLanguages, and a file
  with none listed after all of them (streams/sorter.ts, `case 'language'`). The setup's order was Original, Dual Audio, Multi,
  English: neither file had a listed language, they tied, and the larger file won on size.
- Evidence: AIOStreams v2.39.4 source, read as text (the files above, and streams/precomputer.ts,
  `precomputeRankedStreamExpressions`; parser/streamExpression.ts, `language`, `negate`; main/resources.ts, which filters, then
  scores, then sorts); its expression parser at the version it pins (expr-eval-fork 3.0.3) evaluated the expression below on sample
  files, comment included. Confidence: read from source; the prod ranking seen once, one title.
- Rule (mine):
  - The mechanism. Listing "Dubbed" last in preferredLanguages would not rank a dub last: a language in the order can only lift a
    file, so a French dub tagged Dubbed would rank above an original that says nothing (the Yoruba case, made worse). So every setup
    holds one ranked expression of the hub's, `negate(language(streams, 'Original', 'Dual Audio', 'Multi'), language(streams,
    'Dubbed'))`, scored -1,000,000 (the lowest AIOStreams allows), and the order of a person on Original language has
    streamExpressionScore just before language: library, (cached,) resolution, the dub score, language, and the rest as before.
  - Resolution still comes first: a 1080p dub ranks above a 720p original, as any language did before. "Below every other
    language choice" is within a resolution.
  - A file that says Dubbed and also Original, Dual Audio or Multi is not moved: it holds the original's track too, and D-AU-3 put
    those first.
  - Never left out: nothing excludes or requires a language, so a dub still plays when it is all there is, and it stays in the list.
  - Their own language's dub goes last too: on Original language, an English dub of an anime ranks after a Japanese release that
    says nothing, where before it ranked above it (D-AU-3, Not done, is helped where the dub says Dubbed).
  - My language and The file's default: the expression is in their setup (one setup for the hub, each person's differences as
    variant lines, and the expression is the same for all), but their order has no score key, so it ranks nothing for them.
  - The hub's expression is told apart by its first comment, `/*# hub-dubbed */` (a "#" comment names nothing in AIOStreams'
    matched names); the hub replaces its own on every save and leaves an expression a person added in AIOStreams as it is. A
    person's own scores now count in their order at this place too, on Original language.
  - Every setup is written once (SETUPS_VERSION 32).
- Not done: an original that says nothing still ties with a file in another language that says no "Dubbed" (a dub from another
  source that doesn't name itself so); putting "Unknown" before languages nobody listed would order those, and was not asked.
- Code: `worker/native.ts` (DUBBED, playback, SETUPS_VERSION), `tests/api.test.mjs`
- Home: [features.md](features.md), The original language first; [playing.md](../playing.md), The right file first.

### L-PL-03 Nuvio's "+" is its own library
- Tags: players, trakt, mdblist
- Seen: Nuvio's "+" on a title sent nothing to the hub (no FavoriteItems, no UserData in 25 minutes of logs around it) and
  reached neither the person's Trakt nor their MDBList watchlist: it adds to Nuvio's own library. Odin's heart is FavoriteItems,
  which reaches the hub; Strand's Favorite sent nothing (L-PL-01).
- Evidence: logs and both watchlists, 7 Dec.
- Confidence: measured, 1 case, Nuvio.
- Led to: [players.md](players.md) says which apps' saves reach the hub; nothing in the hub can see Nuvio's.
- Code: `worker/front.ts` (FAVOURITE)
- Re-check: after a Nuvio update.

### D-PX-1 Every folder picture is the hub's own, in its row's house style, filed by its source and credited
- Decided: 8 Dec, by the owner (the covers audit; then: art in order, filed by where it came from, each source credited).
- Reason: 45 of 67 folder pictures loaded from GitHub's raw files as PNGs of 380 to 400 KB (Discovery+ 2.5 MB at 1875x1080), kept
  five minutes, about 1.2 s each: the Genres row was about 15 MB, fetched again and again; the apps got every picture from there too.
  And Stop Motion had another row's placeholder (a documentary icon), not a still with its name like every Genres folder. Then the
  copies lay in one heap (public/covers: 37 numbered, 111 named, 17 for the site's Kids' Channels tiles) with nothing saying whose
  any was, and the sample site showed real film posters under made-up titles.
- Rule: a folder's picture is a JPEG here, in public/art/<source> by where the art came from (fusion-starter-kit, kometa, aiohub for
  what is made here), listed in that folder's CREDITS.md (the source and its link at a pinned commit, what its terms say, every file
  and what it is for). Site copies at the row's house size (Services 420x242, the rest 420x235, 20 to 60 KB), twice that for the apps,
  sent from the hub's own address, named by content and kept for good by browsers and apps (public/_headers): a name is never given
  other art. A row's pictures are one style: Genres a cinematic still with its name in white bottom left; Stop Motion's is a still
  from Coraline (TMDB) composed so, in headless Chrome. Learning Corner keeps the illustrated picture the owner chose (open: a
  house-style one). The Kids' Channels and Animation Studios folders are Kometa's logos (and ours for CBBC) made 400x600, 6 to 16 KB,
  from 2000x3000 JPEGs of about 1 MB, the apps' posters and the site's tiles both. A picture that moves keeps its old address
  answering for good (public/_redirects, 301) and its folder keeps the old picture in `was`; a setup carries the new address
  (SETUPS_VERSION 19). README thanks every source. Tests hold every picture to it, and every old address.
- The sample site, amended 15 Dec, by the owner (real posters settled; drawn ones "sell the wrong idea"): its titles are real and so are
  their posters, loaded from Better Posters by IMDb id as a hub's default (worker/native.ts, BETTER), or TMDB's own (w342) with Plain,
  and credited in the preview's bar. The titles were recorded once (src/sample/titles.json): each row's from a test hub's real Homes
  (its catalogs, a test account's recommendations and Christmas row), and from TMDB the watched titles' details, their Because and
  director rows, a kids limit's rows and the other kinds of pick; never a real person's history. A row gets its titles by row and
  by its pick, a kids limit its own. Until then each poster was drawn in the page (2:3, a made-up title, a Better Posters-like strip).
  The docs' pictures keep each poster fetched once on the machine that makes them (scripts/shots.mjs).
- Code: `scripts/covers.py`, `public/art/*/CREDITS.md`, `public/_redirects`, `src/collections.json`, `worker/collections.json`,
  `src/data.ts` (POSTERS), `src/sample/fake.ts` (posters, picture), `src/sample/titles.json`, `worker/native.ts` (homeOf),
  `public/_headers`, `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`

### D-PX-2 Avatar packs come from a list of sources, merged in order on the page, each read to 4 MB
- Decided: 24 Dec, by the owner (approved: a list of pack sources in place of one manifest address).
- Reason: one `avatarPacks` address meant a hub could use the default gallery or one other, never both, and a manifest that was not
  JSON broke the Picture sheet. The default gallery's manifest is about 610 KB (100 packs, 3,643 pictures, Dec 2026) and grows, and
  the Worker read whatever came back with no limit.
- Rule: a hub keeps `avatarSources`, an ordered list of up to 10 public https manifest addresses, which may be empty. Nothing is
  migrated: a hub with no list kept (a new one) has the default gallery alone. (Until 26 Dec the old `avatarPacks` was still read for
  a hub with no list and written for a page older than the list; every hub has its list or the default gallery now, so it is
  neither.) The Worker passes
  each manifest through as it came (no shared cache, `no-store`, as before), never parsing it: 610 KB of JSON would take much of a
  request's 10 ms of CPU on the Free plan, past which it is cut off (learned:L-CF-03). It reads to 4 MB, more than six times
  today's gallery while bounding what one read holds in memory and what a phone parses, refusing a longer one by its
  Content-Length or by counting as it reads, within 10 s, with no redirects. Only the manager may have an address not on the list read, to check it before adding. The page reads every
  source at once, drops what it cannot use (bad JSON, the wrong shape, a pack without an id, a name or an https picture) without
  throwing, and merges in list order, the first source's pack winning an id seen twice. Each pack says where it came from (the
  manifest's `name`, else its host) once more than one source was read, and a source that could not be read is named in one line
  while the rest show. Links a person reads as the gallery open its page, never its `packs.json`.
- Code: `src/avatars.ts` (readManifest, mergePacks, AVATAR_MANIFEST_MAX), `worker/api.ts` (avatarSourcesOf, sourcesSaved, capped, the
  avatars route), `src/pages.tsx` (PackBrowser, AvatarPacks), `tests/api.test.mjs`, `tests/browser.mjs`
- Then: how the list under Hub, General names, orders and resets its sources, and how the Picture sheet chooses, are D-PX-3's.
- Home: [features.md](features.md), Profile pictures.

### D-PX-3 Avatar sources named, ordered and reset as everything else is; one preview to choose a picture by
- Decided: 25 Dec, by the owner (on the list as D-PX-2 first built it, and on the Picture sheet).
- Reason: the list moved a source with up and down buttons where every other list on the site moves by its grip. It called the default
  gallery "Default gallery" and every other source by its host, while the Picture sheet named a pack's source by its manifest's
  name. Going back to the default was a control of its own ("Use the default") where every hub setting has its changed pill and
  reset. On the Picture sheet a tapped picture was saved at once, while Choose for me showed one first and asked: two ways of choosing
  that behaved differently.
- Rule: a source is named by its manifest's top-level `name`, else its host, on the list and the sheet alike (src/avatars.ts,
  sourceLabel), the default gallery too (its manifest is to gain `"name": "AIO Avatars"`; until then it shows its host). The list reads
  each source through the avatars route once a page load to name it; the preview reads nothing and names each by its host. A source
  is moved by the shared grip with @dnd-kit (a pointer, a finger, or the keyboard), never by buttons; Remove stays; each change saves at
  once with Undo. The default list (the gallery alone) is the hub's default for this setting: `Changed · reset` (ui.tsx, FromPill)
  beside the heading, there only while the list differs from it. On the Picture sheet one preview, at the top, shows the picture to
  be used: a picture tapped in a grid fills it, and Choose for me fills it at random from what is in view, again on each press (never
  the picture they have, nor the one shown). The packs stay under it to browse on, the picture in it marked in the grid; Cancel empties
  it; nothing is saved until Use this picture. "Another" is gone: Choose for me does it.
- Cost: the General page reads each source's manifest once a page load to name it (the default gallery about 610 KB, passed through by
  the Worker unparsed, learned:D-PX-2), for the manager alone.
- Code: `src/pages.tsx` (PackBrowser, AvatarPacks, SourceLine, readSource, sourceNames), `src/avatars.ts` (readManifest, sourceLabel),
  `src/ui.tsx` (FromPill), `src/styles.css`, `tests/browser.mjs`
- Home: [features.md](features.md), Profile pictures.

### L-PL-05 Odin asks for a title by an Id its server does not know, on each Home refresh
- Tags: players
- Seen: one `GET /Items/<id>?userId=` that the person's server answered 404, once per Home refresh beside Resume and Next Up (7 in 7
  minutes); the episode then played. The Id is redacted in the logs, so what it was is not known.
- Evidence: logs, 8 Dec, Odin, during an auto-advance (private evidence under this id).
- Confidence: measured, 7 cases, 1 device; the cause inferred, not seen: a version's Id (the hub's exchange, rightFirst, gives a version
  the title's Id and the title's version another's), used as an item's; or a stale item in Resume or Next Up.
- Led to: such a 404 is said in the log as what the Id was (a version's as the app was shown them, a title of theirs, or unknown) with a
  short hash, never the Id; one that is a version's is asked again as its title, and that answer given.
- Code: `worker/front.ts` (asTitle, ONE_ITEM, sized)
- Re-check: the next Odin session with the log line: `item404` says which.

### L-PL-06 A subtitle track with no language is named by its format
- Tags: players, subtitles, aiom
- Seen: Strand listed some subtitle tracks as "subrip", with no language. AIOMetadata 4.2.3 names a file's own track (one AIOStreams
  read from the file) by its raw language and its format, joined (jellyfin/streams.ts: DisplayTitle), so one with no language is
  "subrip" and one with a code is "eng subrip"; it names a track from a subtitle source by its language's name ("English (external)",
  or "English - <release>": jellyfin/subtitles.ts, subtitleTitles), except one whose language it cannot read, which has none. Both
  come through the hub (front.ts), in the versions an app is given. The only subtitle source the hub puts in a setup is OpenSubtitles
  ("plus": native.ts, SUBTITLES).
- Evidence: the owner's report, 8 Dec; AIOMetadata's source, 4.2.3 (read 8 Dec, the copy kept privately).
- Confidence: told by the owner (which tracks, not seen: nothing was read of a live play); the naming read from source. The likely
  ones are a file's own tracks with no language, which Strand lists beside the others.
- Led to: a subtitle track whose name says no language is named: its language's name (else "Unknown language"), its own title where
  that says more than the format, where it came from for one from a subtitle source, and Forced or SDH by its flags ("English ·
  OpenSubtitles", "French · Forced"). DisplayTitle always, Title where it had none. A name with its language stays as it is. Since
  SubSource (D-SS-1) a subtitle source's track is OpenSubtitles' unless the hub marked it SubSource's; SubSource's are named in
  AIOMetadata's way with the source where it says "(external)": "English (SubSource)", "English - <release> (SubSource)". Its Title is "SubSource", "SubSource 2" or "SubSource · <release>": Strand shows "<language> - <Title>" with the language taken off the Title's front, and sorts by Title (seen 8 Dec: a Title of "English 2 (SubSource)" read "English - 2 (SubSource)" and sorted above the file's own tracks). The add-on server puts a cue of its own at the start of each file (its name, version and a supporter's note, seen 8 Dec); the hub takes it out (D-SS-1, Cue).
- Amended 11 Dec: Strand showed a title's tracks as "English subrip" and "Italian subrip Forced" (the owner's screenshot, 9 Dec,
  Cyberpunk). That is AIOMetadata 4.2.3's label for a file's own track word for word (jellyfin/streams.ts: its language as AIOStreams
  read it, the format, and Forced, joined by spaces); its label for a subtitle source's track is "English (external)" or "English -
  <release>", never with the format. Strand 1.0.4 (Mac) holds no "subrip" and no "Forced" of its own beside its player's "[Forced]"
  and its "Forced Only" setting (its program's text, read 11 Dec), so the words were the server's: Strand shows a file's own track's
  DisplayTitle as it is (and for a subtitle source's builds "<language> - <Title> (<format>)", above). The hub had left the label
  because it held the language's name. Now a file's own track whose label says its language, its format and Forced and nothing more is
  named as one with no language: "English", "Italian · Forced" (DisplayTitle, and Title where it had none); a label that says more (a
  release's) stays. So the tracks in the screenshot were most likely the file's own, not OpenSubtitles'. Confidence: inferred (the
  label matched, the app's text read); not yet seen in Strand after the change.
- Amended 11 Dec (owner): a track from OpenSubtitles with no release's name came as AIOMetadata gives it, Title its language ("English",
  "English 2" for a repeat) and label "English (external)", so by Strand's rule ("<language> - <Title> (<format>)", the language taken
  off the Title's front, above) it showed without its source. It is now titled "OpenSubtitles" ("OpenSubtitles 2"), as SubSource's
  are, so Strand should show "English - OpenSubtitles (srt)", and labelled "English · OpenSubtitles" with AIOMetadata's flags ("English
  · OpenSubtitles 2 · Forced · SDH") for the apps that read the label. One with a release's name, and a file's own, stay as above.
  Confidence: the rule from the 8 Dec sighting; not yet seen in Strand.
- Code: `worker/front.ts` (trackNamed, trackSource, subsourceNamed, namedTracks)
- Re-check: in Strand on a title with such a track (Cyberpunk's "English subrip" now "English"); and on the first play with a SubSource
  key, that its tracks read so.

### L-PL-07 Odin 1.2026.308 signs its socket in by a header alone
- Tags: players, sockets, odin, aiom
- Seen: every `/socket` upgrade from Odin 1.2026.308 that got an answer was refused 401 (8 on the live hub, 32 on the test hub, 6 Dec);
  its sockets carried the sign-in only in a header (X-Emby-Authorization or Authorization, `Token="..."`), and the hub passed a socket
  on with nothing but `upgrade: websocket`, so their server saw no sign-in. Odin 1.2026.329 and .343 put the sign-in in the socket's
  address (`api_key`), which the hub already swapped, and theirs opened. On a 401 the hub drops the remembered sign-in and may sign in
  at their server again (`reach`), so each refused socket may have cost one: the live 401s took about 24 s (median) against 0.3 s on
  the test hub. Not verified. AIOMetadata 4.2.3 takes a socket's sign-in from Authorization or X-Emby-Authorization, X-Emby-Token,
  X-MediaBrowser-Token, or `api_key`/`ApiKey` in the address (jellyfin/socket.ts), as any request's.
- Evidence: request logs, 5 to 9 Dec (private evidence under this id); AIOMetadata's source, 4.2.3 (read 11 Dec, the copy kept privately).
- Confidence: measured (the 401s, which Odin builds, where the sign-in was); the cause read from the hub's code; the cost inferred.
- Led to: a socket's sign-in headers are carried as any request's are, the hub's token swapped for the person's own at their server
  (front.ts, send), and nothing else of the app's (no cookie, origin or language). The hub's token never reaches their server.
  A socket with a sign-in the hub does not know is still refused 401 by the hub, their server not asked.
- Code: `worker/front.ts` (send)
- Re-check: the next Odin 1.2026.308 session in the logs: its sockets open (no 401), and no sign-in at their server follows one.

### L-PL-08 Strand prints an ASS drawing as text, and picks its own subtitle
- Tags: players, subtitles, strand, aiom
- Seen: in Strand 1.0.4 (Mac), Attack on Titan S01E03 with the file's own "English [Full] [Default] [Forced]" chosen showed a wall of
  "m -217.5 -319.5 l ..." above the sign "Currently Disclosable Information": a vector drawing (an ASS event in drawing mode, {\p1})
  printed as words by a player that turns ASS into plain lines. Strand had first started "English [Signs-Songs]" by itself. Its menu
  listed under "Downloaded" three subtitle source tracks with a release's name, "English ass" and "English ass Forced"; under "In this
  file", the file's two English tracks.
- Where each comes from: "In this file" is Strand's own reading of the file (its player demuxes the stream straight from the debrid
  address; the hub never carries those bytes). "English ass" and "English ass Forced" are the same two tracks as the server lists them:
  AIOMetadata 4.2.3 labels a file's own track (one AIOStreams read from the file: its probe's language, codec, title and flags) by
  language, format and Forced (jellyfin/streams.ts), here with Titles "Full" (flagged forced, the mislabel of L-PL-04) and
  "Signs-Songs". They are not copies: AIOMetadata serves only the external tracks, from their index on (jellyfin/index.ts,
  subtitleHandler), so Strand's fetch of one comes back 404 (seen: Strand's only Stream.ass request in the three days of logs, 11 Dec
  10:00 UTC, 404; Strand asks every subtitle source's file as SRT or WebVTT, so an ASS fetch is a file's own track). The three with a
  release's name are OpenSubtitles' (AIOStreams' subtitles, through AIOMetadata's attachExternalSubtitles): Strand fetches their files
  from the hub, which passes them on from AIOMetadata (front.ts, SUBTITLE_FILE), converted from ASS to SRT or WebVTT by AIOMetadata
  with the {...} blocks taken out and a drawing's commands left in (subtitles.ts, parseAssCues).
- Why the label stayed: the 11 Dec rule (L-PL-06) named a file's own track whose label and Title together said nothing beyond its
  language, format and Forced; here the Title said "Full", so the whole was left as it came.
- The first pick was Strand's own: Strand's program text has no DefaultSubtitleStreamIndex or DefaultAudioStreamIndex (its Jellyfin
  model reads a stream's index, language, label, codec, external flag and address), and its reports never say which tracks play
  (the hub's count of them, 9 to 11 Dec: every Strand start, progress and stop without either index). Its own rule ("Auto-Select
  Subtitles", its settings text) takes a subtitle in the file before an online one; the full track was flagged forced, so it took the
  other. The hub's choice for those plays was the full track: "English · Full (Always)" on the sittings of 8 and 9 Dec (the owner's
  Subtitles is Always; Smart with Japanese audio picks the same).
- Strand's ASS handling (its program text): with "Keep original ASS styling" on, styled ASS is drawn by libass, drawings included;
  off, it reads ASS as plain lines; its text holds patterns for a drawing between {\p1} and {\p0} or to a line's end beside its
  subtitle file reader, so it likely strips those from files it fetches, not from the file's own tracks. The wall of coordinates came
  from the file's own track, which the hub cannot reach.
- Evidence: the owner's report and screenshot, 11 Dec; Strand 1.0.4's program text (read 11 Dec); Workers logs, 8 to 11 Dec
  (subtitle file requests by index, format and status only); the sittings' kept choice and the report counts (live database, counts
  only); AIOMetadata 4.2.3 and AIOStreams source (the copies kept privately).
- Confidence: measured for the 404, the reports and the hub's choice; read from source for AIOMetadata; inferred from its program text
  for Strand's rules (none was run); the drawing told by the owner, its file not seen.
- Led to: every subtitle file the hub passes on converted to plain text has its drawings taken out (cue.ts, undrawn): an SRT or
  WebVTT cue line that is only drawing commands (a cue left empty goes whole), a JSON event the same; all else byte for byte. An ASS
  file passes as it came (amended 12 Dec, owner's "why": at first ASS Dialogues that were only a drawing went too, but an app that
  asks for ASS draws them with libass, so taking them out removed a release's styling and fixed nothing). A file's own track labelled by language and format alone reads by its Title ("English · Full", "English ·
  Signs-Songs"), Forced said only where the title says neither forced nor full lines, for every subtitle format FFmpeg names. Strand is
  no longer shown the file's own subtitle tracks in the server's list (it lists them from the file, and could not fetch them). The
  hub's DefaultSubtitleStreamIndex stays as chosen: no clean copy of a file's own track exists to point it at (the hub cannot read
  a track out of a remote file), and Strand does not read it. For the file's own drawings in Strand: its "Keep original ASS styling".
- Code: `worker/cue.ts` (undrawn, drawingOnly), `worker/front.ts` (trackNamed, FORMATS, ownSubtitlesOut, STRAND),
  `tests/aiom.test.mjs`
- Re-check: in Strand, the same episode with "Keep original ASS styling" on (the sign drawn, no coordinates); its menu without
  "English ass"; a subtitle source's ASS file with a drawing reads clean; after a Strand update, whether it reads the server's
  default tracks.

### L-PL-09 A play finished in Strand reaches Trakt once and MDBList once
- Tags: players, strand, trakt, mdblist
- Seen: every play finished in Strand from 27 Nov to 12 Dec left one entry in the person's Trakt history, within a minute of
  the hub's stop (a scrobble, or a history add dated at the end when the stop went late, learned:L-TR-03, or the daily copy),
  and one mark in their MDBList history, 1 to 20 minutes before the end (AIOMetadata's first report at 80% or more,
  learned:L-MK-01). None had a second entry at or near the finish. A replay or a skim to the end of one already watched added
  nothing to either. Trakt turns away a second stop of the same title within its window (409), so a stop Strand might also send
  would not show. But in the 11 finishes the hub sent late as a history add, a stop from Strand would have stood beside it as a
  scrobble, and there was none. Trakt watchlist adds with no app tap through the hub appeared from 5 Dec (5 adds), which fits Strand
  writing the Trakt watchlist itself. Watch history is untouched by it.
- Evidence: 13 Dec, read-only: the hub's sittings (37 Strand sittings at 80% or more, 34 first finishes) against the person's
  Trakt history since 27 Nov (48 entries) and MDBList per-title history. Raw evidence kept privately under this id.
- Confidence: measured, 34 finishes on one account. Final unless Strand's own Trakt scrobbling or MDBList tracking is turned on
  (recheck then: a second entry would show at the finish beside the hub's).
- Led to: nothing to change. The hub stays the only sender of plays to Trakt, MDBList marks stay with the server, and the hub
  does not dedupe.
- Code: `worker/trakt.ts` (late, deliver), `worker/carry.ts`, `worker/front.ts`

### L-PL-10 Only Odin says which audio and subtitle track it plays
- Tags: players, odin, strand, nuvio, audio, subtitles
- Seen: counted from 9 to 17 Dec 2026 on the owner's hub (a temporary count, front.ts heardTracks, asked for by the owner on 9 Dec:
  "we should know"; removed 18 Dec): every start, stop and progress report, its AudioStreamIndex and SubtitleStreamIndex against the
  tracks the hub gave that version. Strand and Nuvio sent neither in any report (about 2,000 and 3,700 reports). Odin sent both on start
  and progress, never on stop: its audio was always the track the hub gave; its subtitle was too, but for one sitting on 13 Dec (about
  180 progress reports with another subtitle, a change made in the app) and one start on 14 Dec.
- So: what track someone hears or reads can be known from Odin alone, and only while it plays; for Strand and Nuvio the hub knows
  only what it gave. Nothing is built on it.
- Code: none now (the count, its route /api/__report-tracks and its test are gone). Its rows of counts, rows_cache person
  'report-tracks', are deleted once on every copy (owner, 28 Dec: worker/forget.ts, forgetTracks, marker once:report-tracks).

### L-PL-11 Only Odin sends a version's RequiredHttpHeaders
- Tags: players, odin, strand, nuvio, plezy, web, aiom, playback
- Seen: measured by 24 Dec 2026 on the owner's hub, with AIOMetadata asked (EnableRequiredHttpHeaders) to pass on versions that
  carry RequiredHttpHeaders: Odin sent the headers with the stream and played such a version; Strand, Nuvio, Plezy and the web
  player listed it, sent none of them, and the play failed. Counts were not kept here.
- So: asking for those versions helps Odin alone; for any other app it lists a version that cannot play, where without the flag
  AIOMetadata leaves it out and the app picks one that plays.
- Led to: the hub adds EnableRequiredHttpHeaders to PlaybackInfo (POST body and GET query) for Odin only, by the app name it signs in
  with (`/^odin\b/i`).
- Code: `worker/front.ts` (ODIN, PlaybackInfo's EnableRequiredHttpHeaders), `tests/api.test.mjs`

### D-SS-1 SubSource subtitles, with the hub's key, beside OpenSubtitles
- Decided: 8 Dec, by the owner (approved the shape and has a key; he pastes it himself after deploy).
- Reason: OpenSubtitles alone misses some titles and languages; AIOStreams ships a SubSource preset, so nothing new is hosted.
- Rule: off until the manager gives a SubSource API key under Hub, Sources, Subtitles (vault 'key:subsource', never sent back; replaced
  or removed there). With one, every person's AIOStreams setup holds AIOStreams' own `subsource` preset (never the custom-addon path,
  which asks only for streams), in their subtitle languages as OpenSubtitles is (by the preset's names, five at most, each language's
  first name first: data.ts, LANGUAGES), every type of subtitle, hearing impaired included (the hub has no setting for it), 8 s to
  answer, and its server named (subsource.strem.top) so the key goes only there. Its option names and manifest come from AIOStreams
  v2.38.1's presets/subsource.ts (the latest release on 8 Dec; the hub reads a server's status but keeps no version), read as text. A
  Streams server whose status lists no `subsource` preset has it noted in its `missing` (asked when the key is saved, and whenever a
  server is set or listed), and the hub leaves SubSource out there; Sources and the Servers card say so. Removing the key takes the
  preset, and the key, out at the next sync. AIOStreams reads every add-on's manifest before it keeps a setup (v2.38.1, validateConfig),
  so SubSource's server failing would turn down every change: a refusal that names SubSource is sent once more without it (and without
  variants' lines about it), and the next sync puts it back.
- Crowding: AIOStreams answers with every subtitle source's tracks in one list, in the order the sources answered, and AIOMetadata 4.2.3
  keeps the first 10 of a language the apps prefer, 3 of each other, 40 in all, before the hub's language filter. SubSource answering
  first would push OpenSubtitles' best match (often the one matched to the file) out of a language. So the hub's streams address puts
  SubSource's tracks after the others and keeps two of a language at most, marking each "SubSource" first in its label, the one field
  that reaches the apps; front.ts reads that back for the name. Tested with AIOMetadata's picking as a fake.
- Cue (8 Dec, the owner's decision): the add-on server (subsource.strem.top, "SubSource Subtitles v1.4.2") starts each file with a
  cue of its own, its name and version and its latest supporter's note ("• SubSource Subtitles v1.4.2 •", "David Sols ($250) – 17
  days ago", their message). That is the add-on operator's, not the translator's work, and the hub presents subtitles, it does not
  redistribute them; so the hub takes that cue out and leaves every line of the translator's as it was. Path (AIOMetadata 4.2.3,
  read as text): PlaybackInfo gives each track of a subtitle source a relative DeliveryUrl,
  /Videos/<id>/<version>/Subtitles/<index>/0/Stream.<format> (jellyfin/index.ts, attachExternalSubtitles, about line 2061), so an app
  fetches the file from the hub, which passes it to AIOMetadata; AIOMetadata fetches the add-on's file, converts it to SRT, WebVTT,
  ASS or Jellyfin's JSON (subtitleHandler, about line 2338; subtitles.ts, subtitleBody and convertSubtitle) and answers. The hub
  cleans that answer in passing (front.ts, SUBTITLE_FILE; cue.ts, uncued): no request, call or database row more. Any cue anywhere in
  the file that says the add-on's name with "Subtitles v<version>", and with one present also a cue timed exactly as a named one (the same
  block, split) and a cue right beside a named one carrying a supporter's note (an amount in brackets, a dash, a time "ago"). Anything else, a
  file not in UTF-8 and one that would be left with no cue are passed on byte for byte; the rest of a cleaned file is cut by bytes (a
  byte-order mark kept), its numbering as it was. The hub cannot tell a SubSource file from OpenSubtitles' by its address there (it is AIOMetadata's
  index), so it goes by the name in the cue; no other source says it. The exact layout of the add-on's file was not seen (the add-on
  needs a key to answer, its code is not public): if the name is worded otherwise the file passes as it came. Credit: Sources links to the add-on's configure page, where it asks for support (sociabuzz, seen 8 Dec), and
  the README's Thanks credits SubSource and the add-on for good, with that page.
- No switch (18 Dec, the owner: "drop the switch", the credit to the docs "great too"): taking the cue out is how every hub works,
  with no setting to keep it. A switch would ask each manager to judge a supporter's note they never see, to keep in every subtitle
  file a line no translator wrote, and it would add a setting and its tests for one source's habit. The support it asks for is kept
  where it belongs, in plain sight: the Support the add-on link on Sources once the key is given, and the README's Thanks.
- Amended 20 Dec 2026: v1.4.2 no longer puts its cue only at the start. The owner saw a supporter cue at the credits and a
  "Help us keep this add-on running / donate.strem.top" cue mid-film, each carrying the "SubSource Subtitles v1.4.2" line, both getting
  through because cue.ts read only the first three cues in the first 64 KB. It now reads the whole file (AIOMetadata sends 5 MB at most)
  and takes out every cue that carries the name, wherever it sits, with the same same-timing and beside-a-named-one note rules. The name
  line is specific enough that a translator's line will not match; a file with no such cue is still passed on byte for byte.
  and any log of either; that server is closed source and run by one person (with analytics on its configure page), and sees each title
  asked for and the file's name, size and fingerprint; one free key is 7,200 lookups a day for the whole hub (60 a minute), and a slow or
  spent SubSource shows as a failed source (dropped, counted); SubSource's terms forbid altering subtitles, and AIOMetadata converts
  their format (as it does every source's; the add-on's cue the hub takes out is the operator's, not a subtitle's); SubSource's tracks are told apart by their files' address on subsource.strem.top, which was
  not seen with a key (inferred from SubSense and the preset): if its files come from elsewhere they are taken as OpenSubtitles', so
  neither ordered nor named. Every hub's setups are saved again once (SETUPS_VERSION 21); a hub without a key writes nothing.
- Code: `worker/native.ts` (SUBSOURCE, subsourceNames, patch, differences, forServer, withoutSubsource), `worker/streams.ts` (SUBSOURCE_AT, arranged),
  `worker/front.ts` (trackSource, subsourceNamed, SUBTITLE_FILE), `worker/cue.ts` (uncued), `worker/api.ts` (subsourceKey, OFFERED_TYPES), `src/settings.tsx` (SubSourceKey),
  `src/pages.tsx` (ServerSheet), `src/data.ts` (LANGUAGES), `PRIVACY.md`, `tests/aiom.test.mjs`, `tests/api.test.mjs`, `tests/browser.mjs`
- Re-check: the first play with the key: SubSource's tracks reach the app named so and after OpenSubtitles' (a track's file address);
  the hourly subtitle counts for failures; after an AIOStreams update, that its preset's options are unchanged; on that first play,
  that the add-on's cue is gone from a SubSource track and the translator's first line is there (if the cue stays, its layout differs
  from the one matched: cue.ts); after an add-on update, the same.

### D-SS-2 A subtitle its source can't give is answered as a failure, as Jellyfin does, and counted
- Decided: 2 Jan 2027, by the owner. Shown that the OpenSubtitles add-on's error reached the screen as a subtitle, and asked whether
  the hub should swap in the next subtitle in the same language, they asked "should failures be subs though? or just actual
  failures? how does jf handle that?"; then, to "the disguised error becomes a real failure, counted, with no swapping": "Yes".
- Seen: a film in an app showed ">>OpenSubtitles v3+ v0.0.4<<" over "error getting sub, Sub ID:8521473" as its subtitle (the owner's
  photo, 2 Jan). Probed the same day: that subtitle's public download address at OpenSubtitles answers status 469 with an HTML error
  page, and the OpenSubtitles v3+ add-on (AIOStreams' `opensubtitles-v3-plus` preset, opensubtitles.stremio.homes, manifest id
  community.opensubtitles.v3.plus, v0.0.4) answers its own file address with 200 and a WebVTT file of one cue, named "header", from
  00:00:01.000 to 02:00:00.000: its stamp, "&gt;&gt;OpenSubtitles v3+ v0.0.4&lt;&lt;", and "error getting sub, Sub ID:8521473"
  (119 bytes; `Cache-Control: no-store`, where a real file gets a week's `public`). A second failing subtitle of another title came
  back the same. Every file the add-on sends, a real one too, starts with that stamp cue (from 00:00:01 to 00:00:06, the stamp and
  "=>" and the file's name), then the subtitle. AIOMetadata 4.3.2 converts the answer to the format asked as it would any file, and
  answers a fetch that fails outright with 502 (read from source: jellyfin/index.ts subtitleHandler, subtitles.ts subtitleBody), so
  every app shows the error as dialogue. Measured the same day on 16 of the add-on's files for two titles: the longest cue of any real
  one was 31 s (700 to 1,800 cues each, one of ten); the error cue is 2 hours. The add-on's source is not public; its author's
  contact is an email in its manifest.
- How Jellyfin does it: a subtitle a server can't get is an error answer (its file missing reads as 404), never a file; the app then
  shows no subtitle, and the person picks another.
- Rule (the owner's: a real failure, counted, no swapping; the rest mine):
  - Which files, by their shape (the owner, of the first build, which matched the error's words: "it's a text match? eurghh man...
    ughh"): a file that holds no line of a subtitle. It has a cue, 20 at most, and every one is on screen 10 minutes or more (no line
    of a film is shown that long; the error's is 2 hours) or is the add-on's own stamp, its name between ">>" and "<<" starting the
    cue, which it puts first in every file. The add-on rewording its error changes nothing. Read in each format AIOMetadata answers
    with: SRT, WebVTT, ASS and Jellyfin's JSON. A real file (the stamp and then lines), the error among real lines, and a forced file of
    one short line pass on byte for byte.
  - Ruled out (mine): the error's words alone (the first build; it breaks when the add-on rewords it); one cue only, or one text only
    (a forced file can be one line); the file's size (a small forced file is a few hundred bytes); the add-on's `no-store` and the
    add-on's own status (AIOMetadata answers with its own headers and 200, so neither reaches the hub); which add-on a track came from
    (the app asks by AIOMetadata's index, and the hub would have to redo AIOMetadata's picking to map it back, learned:D-SS-1).
  - The add-on itself answering an error status would fix it at the root, and AIOMetadata would then answer 502. Its source is not
    public, so that is an email to its author, drafted for the owner and not sent.
  - The answer: 404, plain text, `no-store`, as a Jellyfin server answers a subtitle it can't get. Chosen over a 5xx: a 404 is final
    to an app and to its player, where a 5xx invites the retries that would each be a request on the person's limit (learned:D-CO-6)
    and find the same error. Nothing is swapped, retried or asked again of anyone.
  - What the person sees, in the AIOStreams apps (read from source, AIOStreams at 0ef729f: packages/web lib/playback, lib/hosts/shell; packages/android mpv and exoplayer): the page's
    player reads a subtitle by fetch and keeps only an answer that is ok, and its `<track>` loads nothing; on a TV or phone, the app's
    mpv or ExoPlayer fails to add it and logs it. So the track picked shows no lines, no error is drawn over the film, and the person
    can pick another subtitle. Other apps are inferred to do the same with an error answer for a subtitle, as their players load it as a file.
  - Counted: a failure the person saw, against OpenSubtitles, in their subtitle counts (the subtitles table, by hub, person and hour,
    `opensubtitles_failed`, migrations/0132). An app's own asks for the same file within ATTEMPT_GAP (3 s) of the one before are one
    attempt, as in learned:D-AD-5; picking it again later counts again. Counts only.
  - Shown (the owner was told it would show on the hub; where and the words are mine): under Hub, Sources, Subtitles,
    one line in amber when there were any in the last 7 days, "OpenSubtitles couldn’t give 3 subtitles people picked in the last 7
    days. Their apps showed none, and they could pick another." Nothing at none. The whole hub's number, for the manager alone (GET
    /api/sources, worker/found.ts), never who: the page shows nobody's subtitle use.
- Cost: no request, call or read more. A subtitle file is already read whole (D-SS-1); its cues are read up to the 21st, where a file
  stops being one with no line. A file refused writes one upsert by the subtitles table's key. The manager's Sources reads one statement more in the
  batch it reads anyway, the hub's last 7 days of subtitle counts by subtitles_hub_hour (a row a person an hour).
- Code: `worker/cue.ts` (refused, MOST_CUES, LONG, STAMP), `worker/front.ts` (SUBTITLE_FILE, unfetched), `migrations/0132_subtitles_refused.sql`,
  `worker/found.ts` (sourcesFound, SUBTITLES_FAILED_DAYS), `src/data.ts` (subtitlesFailedSaid), `src/settings.tsx` (SubSourceKey),
  `src/styles.css`, `tests/aiom.test.mjs`, `tests/api.test.mjs`, `tests/browser.mjs`, `PRIVACY.md`
- Re-check: after an update of the OpenSubtitles v3+ add-on, that a subtitle it can't get still comes as a file with no line (a cue
  hours long, or its stamp alone); if it puts its error in a short cue with no stamp, the file passes as it came.

### L-PL-12 A player paused partway into a file carries on from the middle, into the gate's clip
- Tags: players, gate, cost
- Seen (29 Dec, a bug on prod, read only): the owner, past today's daily limit, pressed play in Strand on an episode it had paused
  partway in. Strand carried on where it was: it asked the episode's file for a part about 69 MB in. The gate sent that read to the
  limit's clip (front.ts, gateFor), whose server (gateClip) cannot give 69 MB of a 46 KB file and answered 416. Strand asked again
  about 1,700 times in 18 minutes (21:03 to 21:21 UTC), until he stopped it, and showed nothing of use. Each of those reads passed the
  gate's address under /h/, so each was counted on his limit (the one in twenty).
  The same shape on 8 Dec (L-MK-03): past the limit mid-play, Strand's reads of an episode went to the limit's clip for about 5 minutes.
- Evidence: Workers logs and prod's request counts for 29 Dec, read only, kept privately under this id.
- Confidence: measured, one case of the loop; what Strand does with the new answer is not yet seen.
- Read from source (29 Dec), how players take the answers: ExoPlayer (Android TV; media3 DefaultHttpDataSource) fails a 416 unless the
  part asked for starts at the file's end, and retries the failure a few times; a 200 to a part asked from the middle makes it skip
  that far into what came, and fail when it runs out; a 206 it takes as given, without checking where it starts. FFmpeg's http
  (mpv and the players built on it) fails a 416 of a file whose length is known, fails a 200 or a 206 that does not start where it
  asked ("Unexpected offset"), takes a 206 that does, and reads to the end the answer states; it asks again on an error only when its
  player turns that on. Apple's AVPlayer is closed: not read.
- Led to (29 Dec, mine; the bug's fix, within the gate's rules above, L-MK-03 and D-CO-1):
  - The clip answers every Range, never 416. A part starting past its end is answered 206 at the place asked for, with the clip's own
    bytes from its start (as much as was asked, up to the whole clip), and that place plus them as the whole length:
    `bytes a-(a+n-1)/(a+n)`. Of the answers weighed, it is the one every player above accepts as given and reads to an end: no error
    for an app to ask again on, so its play of the title stops; pressed again, a play asks for the title's versions, and the gate's
    version plays the clip from its start, with the message. A 200 with the whole clip (which HTTP allows) or a 206 of the clip's own
    bytes 0 to its end would each be an error in ExoPlayer or FFmpeg, and an error is what Strand looped on. An app that takes the end
    for the end of the title may tick it watched: that tick is the clip's, dropped (L-MK-03, the clip kept as its file was sent there).
    A part that makes no sense (bytes=500-100, several parts, bytes=-0) is ignored, as HTTP allows: the whole clip, 200.
- Rule (29 Dec, by the owner): the gate's answers keep counting on the person's limit, as every request of their apps does: "whatever
  they do, they did." The fix is that the app stops asking, never that its asking is excused.
- Re-check: the next time someone past their limit, or paused, carries on a play in Strand, Odin or an Android TV app: Workers logs
  show a few reads of the clip, not hundreds, and the app stops or shows the clip; a press of play then shows the message.
- Code: `worker/front.ts` (gateClip), `tests/api.test.mjs`, `tests/aiom.test.mjs`

### L-PL-13 A player left paused overnight asks for the file again, and AIOMetadata no longer knows where it is
- Tags: players, strand, aiom, aiostreams, cost
- Seen (30 Dec, a bug on prod, read only): a member left an episode paused in Strand on a Mac overnight. In the morning Strand carried on
  where it was and asked the hub for a part of the file (`/Videos/{id}/stream.mkv`, a Range mid-file). Their AIOMetadata answered 404,
  the hub had nothing to stand in, and Strand asked again about once a second for an hour and a half: 9,374 requests, every one a 404,
  every one counted on their limit (D-CO-9). At that pace a daily limit is gone in under three hours. Strand sent no progress and no
  stop while it failed.
- Read from source, from the app's version list to the file's bytes:
  - AIOMetadata (v4.3.2, `jellyfin/index.ts`, `jellyfin/streams.ts`; a newer copy read the same): each version it lists has a Path, the
    address the stream addon gave (AIOStreams' own, or another addon's). It remembers which address each version's id had for 12 hours
    (`JELLYFIN_ISSUED_SOURCE_TTL`), in memory, and in Redis where it has one; a restart without Redis loses them all. A file read
    naming a version it remembers is answered 302 to that address. One it no longer remembers makes a whole new search: a version no
    longer in the list is 404 "Media source not found", and a read that names the title's own id (the first version carries it) is
    sent to the first of the new list, which can be another file. Its own comment: "Resolving is for choosing a source, not for
    playing one". On a read it also checks the profile's viewing hours and age limit, and notes the file's length.
  - AIOStreams (v2.38.1, `routes/api/debrid.ts`, `debrid/utils.ts` generatePlaybackUrl): its playback address carries the debrid
    sign-in (encrypted) and the file's details: in the address itself when short, else a key into its own store, kept
    `playbackLinkValidity`, a day by default. Every read of the address asks the debrid service for the file anew and answers 307 to
    a fresh link there. So the address goes on working after AIOMetadata forgets it: at least a day, and for good when the details
    are in it. When debrid fails it answers 307 to a short error video; a file detail it no longer holds is a 400.
  - So of everything between the app and the bytes, AIOMetadata's 12-hour memory was the shortest-lived, and the only part that could
    answer with another file. The hub's own kept copy of the address was shorter still: 6 hours.
- Inferred, not seen: which of the two forgot first that night (both had: the pause was over 12 hours); whether the address was
  AIOStreams' or the addon's own (Comet's; its lifetime was not read); what the 404's body said.
- Confidence: measured for the loop (Workers logs, one case); read from source for the rest.
- Evidence: Workers logs and prod's request counts for 30 Dec, read only, kept privately under this id.
- Led to: D-PL-1. Each version's kept address is kept a day, not 6 hours. A progress report or a Ping their server answers 404 (it
  no longer holds the play) is answered 204 and not sent again (front.ts, REPORT_WAIT; L-RP-03: an app told a report failed may stop
  reporting). The hub's one line for each app request, which said who asked, now also says the answer's status and how long the hub took, and is
  written as the answer goes (index.ts: no line more; one cut off before its answer leaves none), since exact counting holds each
  request open after its answer (D-CO-9), which made Cloudflare's own time useless for it.
- Re-check: the next play carried on after a night's pause in Strand: Workers logs show `{"stream":"play"}` for its reads and no run
  of 404s; if `{"stream":"ended"}` shows, what the app did next (stopped, or kept asking: then one line every read, nothing asked of
  their server).
- Code: `worker/front.ts` (keepStreams, keepPlay, fileRows, REPORT_WAIT), `worker/index.ts`, `tests/aiom.test.mjs`

### D-PL-1 A play carries on with the same file, or ends
- Decided: 31 Dec. The owner's part, asked after L-PL-13 ("show me the whole flow ... im surprised aiom was in this chain to begin
  with. i mean from link to bytes"), and the rules passed on with the work: a read partway into a file gets the same file, never
  another version; a play whose reads keep failing ends cleanly after a few, never thousands of retries, and is no watch; every request
  still counts (D-CO-6). The shape below is mine.
- Reason: the file's address is the one thing a play needs, AIOStreams' address stays good by itself (L-PL-13), and asking AIOMetadata
  again at every read only added a way to fail, a way to get another file, and a round trip to each seek.
- Rule:
  - Where a device is sent for a file's start (a read with no Range, or from byte 0) is kept for that device and title, and every
    other part of the file it asks for is sent there at once, their server not asked. The next start read replaces it: a fresh open
    may be a fresh pick. Kept a week from the open.
  - A read that names another version than the one kept goes to that version's kept address (kept a day). With nothing kept, their
    server is asked for the version by its own id, so it answers that file or none.
  - The same part asked three times running within 30 seconds says the address stopped playing: their server is asked for that same
    version anew, and what it answers is kept. Only when the hub is sure which version it is (the address matched a version's, or the
    app named one); a guess is never asked for.
  - Five failures in a row going back to the app (each within 30 seconds of the last), or one part sent somewhere twenty times
    running, end the play: the read gets the answer the gate's clip gives a part (L-PL-12), the clip is kept as handed over, so the
    stop and the tick that follow are dropped (L-MK-03), and for two minutes, and for as long after as the app keeps asking, every
    read of that title from that device gets the same, with nobody asked. Asking for the title's versions again lifts it.
- Weighed and left:
  - Their server first, the hub's copy second, kept 24 hours (the first design): AIOMetadata would still be asked at every read, a
    read naming the title's id could still get another file once its memory went, and a pause past a day would end where the address
    still plays.
  - Which version a read is of, from the version record or the play's sitting: both move when the title's versions are asked for again
    (the title's id passes to another version), which is just when a paused player carries on. Where the start went cannot move.
  - A start read answered from what is kept: it would hold a person to a file that may be gone when they press play again.
- Lost by it: AIOMetadata's viewing-hours and age checks between a title's open and its end (the hub uses neither; its own pause and
  limits let a play under way finish: D-CO-5, D-CO-8), and its note of the file's length at each read (set at the open).
- Not changed: a torrent or usenet version has no address of this kind, and a live channel is a start read: both are asked of their
  server as before. Apps that play the address themselves (Odin, the AIOStreams apps: L-DL-07) never read through the hub.
- Cost: no request more. One database read a file read, as before (one trip now reads the three rows). One write when a start read's
  address changed, one when a play is ended, one statement more in the trip a versions request already makes. A read partway in
  no longer asks AIOMetadata at all. A stuck app costs 5 to 20 reads before it is ended.
- Re-check: L-PL-13's. And what Strand, Nuvio and Odin each do with the ending answer here (L-PL-12 has not seen it either).
- Code: `worker/front.ts` (PLAY_KIND, keepPlay, fileRows, readOf, front), `worker/forget.ts`, `tests/aiom.test.mjs`
- Home: [flows.md](flows.md), section 4.

### D-PL-2 Every AIOStreams app starts with Hero following the card, Play going to the first version, and trailers quiet
- Decided: 31 Dec, by the owner ("send it", after seeing both settings captured on a TV): the hub turns on, for everyone, Settings,
  Browsing, Home, Hero "Follows the selected card" (`heroMode` "follow", the app's own default "rotate") and "Auto-play the first
  version" (`autoPlayFirst` "1"); each person's own choice in the app wins. Holding OK on the remote, or a card menu's "Choose a
  version", still opens the list. How the hub says them, below, is mine.
- Added: 31 Dec, by the owner ("Yes"): trailer sound off and card previews off for everyone, two of the app's device settings
  (kept on each device, not with the person): `d:aiostreams-web-interface-trailer-sound` "false" (the app's own default is on on
  a TV: trailers play silent until opened whole with Up) and `d:aiostreams-web-interface-card-previews` "false" (the app's own
  default is on: resting on a poster grows it into a wide preview playing its trailer). Anyone turns either back on in the app,
  on their own device. Read in lib/settings/index.ts and store.ts (device): both are `device`, not `local`; a device setting's
  everyone default is JSON under `d:<key>`, and a value the device has stored wins over it.
- Reason: read from the app's source (AIOStreams web 2.39.4): the signed-in user says `aiostreams.everyone`, an id
  (lib/jellyfin/session.tsx, SessionProvider), and the app then reads, beside the person's own
  `GET /DisplayPreferences/aiostreams-web?client=aiostreams-web&userId=<theirs>`, the same for that id (lib/settings/store.ts,
  syncPreferences), and lays the person's own CustomPrefs over its CustomPrefs (a synced flag "1"/"0", a choice its option, a device
  setting's default `d:<key>`). A value a person never set is not in their document, so everyone's shows through; one they set wins.
  AIOStreams' own server already says such an id (users.ts, userDto: everyoneUserId) and keeps that document, which only its owner
  may write. AIOMetadata says none, and keeps preferences by setup whatever userId names: asked for another id, it answers (and on
  a write, replaces) the person's own.
- Rule: every user an app reads (signing in, /Users/Me, /Users/{id}, /Users, the picker and a circle's switch) says the hub's own
  everyone id, one a hub (32 hex, hashed from the hub's id, so neither it nor any server's id is shown). Its document
  (`/DisplayPreferences/{id}` with that userId, any case or dashes) is answered by the hub, never asked of the person's setup:
  CustomPrefs the hub's four, and for someone on AIOStreams' own server, the server's own everyone document read as them (within 2.5 s)
  and laid over them, so a value its manager set there wins. Read only: a write naming it is refused, 403, as AIOStreams refuses
  anyone but its owner (nobody is, here); the app's save lets a failure go. A person's own document is passed on as before.
- Cost: one more request from an AIOStreams app each time it loads a person's settings (as it opens, or a profile is picked): its read
  of everyone's document, counted on them as every request is (D-CO-6), answered without asking their setup. For someone on
  AIOStreams' own server, one read of it with each (it was asked the same before, under its own id). No background work.
- Amended 2 Jan 2027, by the owner (D-TV-7): the hub's own are down to two, `autoPlayFirst` and trailer sound off, the ones that are
  still right with the sleeve off (“alr fair”). Hero following the card and card previews off are the sleeve's (“imo, they're
  sleeves”): they moved to AIO Sleeve's `sleeve.json`, and go out in the same document while a hub wears it. So CustomPrefs is the
  chosen sleeve's settings, then the hub's two (laid after, so no sleeve can take their place), then a server's own everyone
  document, built as it is asked for. A hub with the
  sleeve off has the app's own rotating banner and card previews again. The rule and the cost above are otherwise unchanged.
- Code: `worker/appdefaults.ts`, `worker/front.ts` (keptEveryone, everyoneAsked, subtitled, nativeUser, letIn, upEveryone),
  `tests/api.test.mjs`

### L-PX-01 Asking AIOStreams for a poster is slow
- Tags: cost
- Seen: 0.2 to 1.8 s a poster.
- Evidence: 18 Nov.
- Confidence: measured.
- Led to: each running copy remembers where a picture is for an hour, and tells browsers to keep it a day.
- Code: `worker/front.ts` (pictures, PICTURE_KEEP)

## The right file first

### L-VR-01 A film in cinemas is offered its series' first film, and fakes made to look like a home release
- Tags: versions, tmdb, aiostreams
- Seen: 17 Dec, by the owner. A film in cinemas for four weeks, a later film of a series whose name holds the series' first film's
  name, opened on a version AIOStreams labelled "1080p · BluRay · AVC" with the first film's name as the name it read (its 🎬 line).
  It was that first film, from 2012: 142.6 minutes measured for the new film's 159, 16 minutes (10%) short, inside the 15% the
  length rule allows. A second version (1.4 GB) was the same first film. None of the film's home releases existed yet. Kin did not
  catch it: it looks for a longer name that holds the title's, not a shorter one inside it.
  TMDB's search of a film's own name does not list its series' shorter-named films: on the 54 films of the 4 Dec versions study, no
  search listed a shorter name the film's own holds (its whole first page, 3 votes or more). A film's series is TMDB's collection
  (`belongs_to_collection` in its details, then `collection/{id}`, its parts).
  On those recorded lists (`tests/versions-study.json.gz`): of 738 measured versions of films that were not moved, half are within
  0.4 minutes of the film's stated length and 90% within 6.1; a PAL speed-up (4%) puts 5 to 8 minutes on a long film. AIOStreams read
  a name the film's own holds from 10 versions there, every one a cut of the film's own name (no other film), each within 2 minutes
  of the film's length and with no other year.
  TMDB's release types: 1 premiere, 2 limited, 3 theatrical, 4 digital, 5 physical, 6 TV.
- Evidence: the owner's report of the two versions (their labels and measured lengths), kept privately under this id; the study's
  recorded lists read with the new rules (offline, `tests/aiom.test.mjs`).
- Confidence: told by the owner (the case); measured on the recorded lists (54 films, 179 lists in all).
- Led to: two rules (versions.ts). Shorter: a film's version read under another work's whole name that the film's own holds (TMDB's
  search, or the film's series), when its file name does not carry the film's whole name and its measured length is more than 5% and
  6 minutes off, or a year it carries (file, folder or label) is that work's or more than a year from the film's. Not out: while
  TMDB lists no digital, disc or TV release of the film on or before today (any country), a version that says it was made from one
  (BluRay, WEB-DL, WEBRip...) and not filmed in a cinema (CAM, TS, telesync...) or a screener. TV counts as out (a film first shown on
  television has real WEB files). A film out in the last half year has its details with its release dates asked of TMDB (one call),
  and its series when it has one (one more), kept by hub with the search of its name; kept a day while no home release is listed.
  On the recorded lists both move nothing, and shorter moves nothing more were TMDB to list each of the 10 cut names as another
  film; not out cannot be checked there (none of those films was in cinemas alone).
- Code: `worker/versions.ts` (reasons), `worker/front.ts` (kinOf, recentFilm)

### D-VR-1 A film not out at home is offered nothing
- Decided: 20 Dec, by the owner ("turn on AIOStreams' release filter": yes; a hard default of every setup, no setting).
- Reason: for films in cinemas, and films not out at all, the sources sent fakes labelled as home releases and short clips, which the
  apps listed as ready to play; the hub's own rule (L-VR-01, not out) only moved the ones that claim a home release below the rest.
  AIOStreams' digital release filter was off in every setup. Its notice for such a film is a stream with no link, which Jellyfin
  apps drop, so a person sees an empty list there either way.
- Rule: every AIOStreams setup the hub writes has the digital release filter on for films (requestTypes movie; episodes, anime and
  anything else untouched), tolerance 0, no result-age check, no add-on left out of it, no notice. AIOStreams' rule (filterer.ts,
  evaluateDigitalRelease): a film whose TMDB release date is over a year ago, or with no TMDB release dates, is left alone; one with
  a digital, disc or TV release (TMDB types 4 to 6) on or before today in any country is left alone; otherwise every result is left
  out. On only with the TMDB key in the setup, as year matching is (without it AIOStreams has no dates to go by). SETUPS_VERSION 24
  writes every setup once.
- Measured before: 160 films (the family's film plays and file reads since the hub began, and every watchlist's films), read on
  TMDB on 20 Dec under that rule: 146 left alone (110 over a year old, 35 with a home release, 1 with no date), 14 left out, every
  one of them only in cinemas or not out at all (no digital, disc or TV date anywhere). Four of the 14 had been played or opened
  here: each play stopped within minutes or never started (the longest was a series' 2012 first film offered in a new film's place,
  L-VR-01); none was a real home release. The three Nigerian films among the 160 were left alone (a Netflix release counts as
  digital; the others are over a year old).
- Risk, and how it is held: a film shown only in cinemas whose real rip appears before TMDB lists any home date (a local release
  that goes to a streaming service late, or never) is left out until TMDB lists one or a year passes. TMDB's dates are added by its
  users, so a popular film's are usually there on the day. Watch for a person asking for a recent film the hub offers nothing for
  (stream_counts none, the Status page) before changing the rule; tolerance would not help (it counts days to a known date).
- Code: `worker/native.ts` (the setup's digitalReleaseFilter, SETUPS_VERSION), `tests/api.test.mjs`

### L-VR-02 AIOStreams apps name a version by aiostreams.id, not its top-level Id
- Tags: playback, versions, apps
- Seen: 23 Dec, AIOStreams Desktop on an episode where the hub moved a version first and exchanged the two top-level Ids. The app
  asked for the moved version by its stable `aiostreams.id` (the moved version's own hash); the exchange had put that hash on
  the demoted version, so the hub swapped it to the title's id. The server answered its default version, and the app could not
  find the source id it named, so the player returned to the version list.
- Evidence: live hub request/database side effects, 23 Dec; source read: AIOStreams `withOwnId` (`packages/web/src/lib/jellyfin/
  playback-info.ts`) and AIOMetadata `withDefaultSourceId` (`addon/lib/jellyfin/index.ts`).
- Confidence: measured and read from source.
- Led to: AIOStreams apps get the arranged order without the Id exchange (`arranged` with `exchange = false`); they also ignore
  an exchange kept for another app and leave it alone. Other apps keep the exchange. Their play reports name the version the same
  way, and AIOMetadata gives the first version the title's id as its top-level Id. Seen 25 Dec: of 34 AIOStreams plays of titles with
  several versions in two weeks, 4 showed one; Nuvio, 27 of 27. That day what was known of each version was kept under its
  `aiostreams.id` too (`sized`, 41e874cf); later that day D-VR-2 replaced it: every id an app names a version by is turned to the
  version's own once, as the request comes in, and the hub keeps one record a version by that id.
- Code: `worker/front.ts` (AIOSTREAMS, rightFirst, versionNamed), `worker/versions.ts` (arranged), `tests/aiom.test.mjs`, `tests/api.test.mjs`
- Re-check: after an AIOStreams app or AIOMetadata update changes how `aiostreams.id` is read or returned.

### D-VR-2 One record a version, by its own id, and Activity says where a play came from
- Decided: 25 Dec, by the owner ("do what's right and rigorously sound"): one version record keyed by the version's stable id; every
  id an app sends turned to it once, where the request comes in, with nothing after it aliasing; the record filled from AIOStreams'
  answer and the answer the apps get, joined by address, keeping only a hash of it; never a label read; the source that found it
  in one word on Activity beside the version (the finder, not the service: changed the same day); enough kept for per-source counts later, with no page for them yet (the page came 26 Dec: D-AD-4).
- Reason: the hub had no one idea of "this version" of a title. Three ids named it: the top-level Id an app was shown (AIOMetadata
  gives the first version the title's id), the Id the hub's exchange gave it for an app that plays the title's id (rightFirst), and
  its `aiostreams.id`, the one that stays the same. AIOStreams apps report by the last, the others by the Id they were shown (L-VR-02),
  and each part of the hub coped alone: the sizes and subtitles kept for Activity under both ids, the address kept for a play through
  a restart under the server's Id (an AIOStreams app playing the first version found none there), a download under the Id as the app
  sent it. And nothing said where a version came from, though AIOStreams says it of each version in its answer.
- Rule:
  - One record a person and title (`versions`, migrations/0114), by hub, each version in it under its own id: its `aiostreams.id`,
    else the server's Id. What a version is said as (its resolution and size), its length, the subtitle it starts with for them, where
    it comes from, and when it was first offered.
  - Every id an app names a version by (a report's MediaSourceId, a file's) is turned to that id once, as the request comes in
    (versionNamed): an AIOStreams app's as it is (it is never shown an exchange); another app's turned back by the exchange kept for
    that person and title, then the server's Id to the version's own (the title's id is the first version's: `ids`). A report naming
    none plays the title's only version when it has one; a file asked for with none, the server's first. Everything after goes by
    that id: the sitting (`version_id`, `version`, `subtitles`, `source`), the download, Activity, and the address kept for a play
    through a restart. Nothing after the edge looks a version up by any other id.
  - Filled from two answers the hub already sees, never asked for. Their AIOMetadata's answer to the app (PlaybackInfo, MediaSources,
    a title's details): the resolution from the video track's width and height, the size, the length, the subtitle the app is given
    to start with. AIOStreams' answer passing through the hub on its way to their AIOMetadata (`/api/streams/<token>`; it carries
    streamData, as AIOMetadata's user agent starts "AIO"): the service, the addon, the type, and the resolution AIOStreams read from
    the file's name, the fallback when the track says none. Joined by the version's address, which AIOMetadata gives the app as its
    Path (the stream's url, else `magnet:?xt=urn:btih:<hash>` for a torrent with none, else the nzb); only a hash of the hub and the
    address is kept, 16 hex characters, for a quarter of an hour, one row a person, written before the answer goes on (a second at
    most, within the 15 s AIOMetadata gives a lookup), so it is there when the app's answer passes through a moment later. Never the
    address (a debrid one carries the key), a file's name, or anything of a label: people write their own label formats, so a label's
    "720p" is no longer read at all.
  - Activity says where a play or a download came from, in one word after the version: the source that found it, by the addon's name
    as AIOStreams gives it (streamData.addon, its `stream.addon.name`: "Torrentio", "Comet", "Pithos", the library's), else, only when
    no addon is known, the service's name as AIOStreams names it ("TorBox"): "1080p · 706 MB · Torrentio". The finder, not the server
    (the owner, 25 Dec): on this hub nearly everything is served by TorBox, so that word would be the same on almost every line, while
    which source found it is what says whether a source pulls its weight, and what the counts per source are about. Both are kept
    (`a`, `by`, with `k`). A name only, never a link (D-AD-3). The hub's own sources are said as Sources names them, not by AIOStreams'
    name for the copy the hub sets up (owner, 26 Dec, on seeing "StremThru Store" on a play): the debrid account's own files read
    "Library" (Sources: Your library; Activity may be read by someone whose library it isn't), StremThru Torz, Torrentio, Comet and
    Meteor as listed (native.ts, SOURCE_SAID); a source added by its link keeps its own name.
  - The credit is the copy AIOStreams kept: it removes duplicates of the same file found by several sources and keeps one, so a file
    two sources found is credited to the one whose copy survived, and the other is counted as finding nothing there. Counts per source
    read with that in mind: they say whose copy was offered, not everyone who found it.
  - Kept: the record 30 days from its last write (forget.ts, once a day), gone with the person and the hub, never in a backup (it is
    learnt again as apps are offered versions; each sitting keeps what Activity says of its own for its 180 days). Each version keeps
    its service, addon and type and when it was first offered, and each sitting the version's id and source, so how many versions
    each source offered, and how many were played, can be counted from them: Hub, Sources does so since 26 Dec (D-AD-4).
  - Cost: one write a title opened, and one more for the index by when it was written (`versions_at`, so the daily clearing reads only
    what goes: tests/plans.mjs); one more a stream lookup (the hashes); the record read with the title's own read by a noted report
    (no trip of its own between that read and the writes), and one read a file asked for, as the reads of the sizes before.
- Measured: parsing a stream answer with streamData, made up in AIOStreams 2.38.1's shape: 100 versions (190 KB) 0.4 ms, 400 (750 KB)
  1.6 ms, Node on an M-series Mac; only answers of 512 KB or less are read (learned:L-CF-03).
- Read from source: AIOMetadata 4.3.2, the version the live hub's user agent names (its public tag v4.3.2, 25 Dec; the local copy
  is 4.2.3): `mediaSourceIdFor` (an md5 of the service with the torrent and file, the nzb or the release key, else of the file's name
  and size, and since 4.3 the host for a direct http file), `mediaSourceFor` (`Path` and `aiostreams.id`), `toPlayable` (the address),
  `withDefaultSourceId`, `streamUserAgent` ("AIOStreams/aiometadata-<version>"); AIOStreams 2.38.1, streamData
  (`transformers/stremio.ts`) and its services' names (`utils/constants.ts`).
- Code: `worker/front.ts` (offered, versionNamed, versionOf, sourceWord, note, fetched, keepStreams, asTitle), `worker/streams.ts`
  (heardOf, heardAt), `worker/available.ts`, `worker/forget.ts`, `worker/sittings.ts` (readSittings), `worker/api.ts` (the activity route), `worker/backup.ts`,
  `src/activity.tsx` (versionLine), `migrations/0114_versions.sql`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking.

### D-VR-3 A play keeps every version it started, and a switch counts against the one left behind
- Decided: 29 Dec, by the owner. Asked "each play would keep every version it started, in order, so a switch counts against the
  version left behind. Should I add it to the hub's records?", they said "yes". It rests on their rule for counting (D-AD-5, amended 29
  Dec; vision rule 12): "did the user see the failure? If so then why not count it. Someone saw that", and "Every failure is a metric
  that helps us improve". What follows is mine, not the owner's rule, where not quoted.
- Reason: a sitting kept one version. A report naming another version overwrote it (`version_id`, `version`, `source`), so Activity
  showed only the version a play ended on, and a switch away from the hub's first pick left no trace. Seen 29 Dec on the owner's hub:
  the owner switched versions at least three times on one show that day (an English dub first, then a Japanese release: D-AU-3), and
  none of it was recorded. A version someone started and left is a failure they saw, whether it never played or played the wrong audio.
- Rule:
  - Each sitting keeps every version it started, in order (`tried`, migrations/0128; front.ts, note): one entry a version, `id` its own
    id, `d` in brief (versionOf), `w` the source in one word (sourceWord), `t` the seconds into the sitting it started, `p` the position
    it started at; the one left gets `e`, the position last heard on it. A report naming another version than the sitting's starts the
    next entry; the first is written as the version becomes known (on the report that opens the sitting, when it names one). The
    sitting's `version_id`, `version` and `source` stay the latest, as before.
  - A switch is a version started after another in the same sitting (the same app and device within half an hour, as a sitting always
    is: an app stops one version and starts the next). Going back to the first is a third entry and a second switch.
  - A stop never starts a version where one is known: it ends the sitting, and one naming another version is the late stop of the one
    left, which would otherwise read as a switch back. (Before this, a stop overwrote the version like any report.)
  - Counted on Hub, Sources (found.ts, sourcesFound), against the source of each version left, in the same 30-day window and from the
    same sittings as plays, a sitting taken back left out: in the amber line under the source's sentence (data.ts, failedSaid), after
    what failed on its lookups, "Switched away from 3 times, 2 before it played" ("Switched away from once" alone; "each before it
    played" when all were). Before it played: the position last heard on it no further than where it began.
  - An app's own move to another version and the person's own pick both count, and the reports can't tell them apart: no app the hub
    is known to move to another version by itself (nothing in L-RP-01 to L-RP-05 or players.md says one does; inferred, not measured),
    and either would look the same, a stop and a start naming another version. Before it played is what the data can say: a version that never moved is one that failed to
    start or was left at once (for its audio, say); one that moved played and was then left. The position is the one last noted:
    a stop's at once, a playing report's once a minute (front.ts, EVERY; apps report every 5 to 10 s, L-RP-01), so an app that starts
    the next version with no stop for the last may have a version that played under a minute read as before it played.
  - On Activity, a play that switched says its versions in the order it started them, in its details after the place (activity.tsx,
    switchedLine): "1080p · 647 MB · Comet, then 1080p · 12.4 GB · Library", the last the one it ended on; nothing changes for a play
    of one version. Mine: "then" in the order played, the brief's "after" read backwards, and a switch back reads plainly as a third.
    (Changed 1 Jan 2027, D-AC-8: the details say the version it is on, and each switch on a line of its own under it, with where in
    the title it was and what differed.)
  - On the sitting, not a table of its own (mine): it is the sitting's, written in the statement that writes the sitting anyway, read
    with it by Activity and Sources, scoped by hub, person, title and start as the sitting is, kept its 180 days and gone with it, the
    person and the hub; in a backup as the sitting is. No new count table: Sources reads the window's sittings already.
  - A sitting from before this has no `tried`: should it switch, its first entry is taken from its own columns, with no position, and
    counts as a switch, never as before it played.
- Cost: no new read or write on the report path: `tried` is set in the sitting's own insert or update (a JSON insert in SQLite), and
  the sitting's `version_id` comes with the read of it that every noted report makes. Sources: one more statement in its batch, the
  window's sittings again by sittings_hub_started, opening only those that switched. Activity: one more column of the rows it reads.
- Code: `worker/front.ts` (note), `worker/found.ts` (sourcesFound), `worker/sittings.ts` (readSittings, momentsOf), `src/data.ts`
  (SourceCount, failedSaid), `src/activity.tsx` (switched), `src/settings.tsx` (SourcesEditor), `migrations/0128_sittings_tried.sql`,
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking; [sources.md](../sources.md).
## Picture quality

### D-QL-1 Balanced lets 4K in after 1080p, and Dolby Vision with no HDR is left out of Data saver and Balanced
- Decided: 30 Dec, by the owner. Asked (29 Dec) whether Balanced really left out 4K "outright? even if it's a smaller size than one
  unfortunate 1080p one?", and after the evaluation (kept privately: media-operator `.private/evals/balanced-4k-20261229.md`), to
  "Should Balanced allow 4K within its limits, ranked after 1080p, with Dolby Vision-only files left out of both Balanced and Data
  saver?": "Yes".
- Reason: Balanced had left out every 2160p file since the first commit (17 Nov), with no reason written anywhere; Data saver's own
  exclusion was dropped on purpose on 18 Nov ("a 4K film at 800 MB wins over a 1080p one"), and Balanced's was left. A 4K file and a
  1080p one at the same bitrate use the same data and need the same line; Balanced already caps both bitrate and size. Measured on 24
  popular titles (18 films, 6 first episodes; Torrentio's public lists, 29 Dec): every one had 4K files inside Balanced's bands, and on
  23 of 24 at least one was no bigger than the 1080p Balanced would pick. What does break 4K is the picture and the decoding, both a
  matter of the screen: about three in four of those 4K files were HDR, and a file in Dolby Vision with no HDR under it (profile 5)
  has no picture to fall back on, so it shows purple and green on a screen or player without Dolby Vision. On the hub the eval read,
  every 4K film started on two Android TVs (5 of 5, Data saver, 2.5 to 2.9 GB files) stopped within 6.5 minutes; the cause is not
  known (the hub keeps no picture tags), and 4K played as well as the rest on Macs, iPhones, Apple TV and the web apps.
- Rule (native.ts QUALITY, playback; AIOStreams v2.38.1, read as text, and v2.39.4 the same):
  - Balanced lists no resolution out. Its order is 1080p, 1440p, 2160p, 720p, then the rest (`preferredResolutions`, which AIOStreams
    ranks by after the library and instant files): a 1080p that fits is always above a 4K one found with it. AIOStreams keeps the 5
    best of each resolution (`resultLimits`), so 4K adds up to 5 lines and pushes no 1080p out.
  - Balanced's 2160p band, mine: films 1 to 12 Mbps, episodes 0.8 to 10 Mbps, the eval's suggestion. The ceiling is Balanced's whole
    band's (its `global`), so no 4K file passes that a file of no known resolution would not; the floors are its 1080p's. (Its 1440p
    band reaches 14 and 12 Mbps; 4K is held to the overall ceiling as the owner's "within its limits".) The size caps are as before:
    15 GB a film, 6 GB an episode, or the person's Largest file when lower.
  - Data saver and Balanced set `excludedVisualTags: ['DV Only']`. AIOStreams gives that tag itself to a file whose name says DV and
    no HDR (filterer.ts: a tag starting `DV`, none starting `HDR`); a file named both is `HDR+DV` and stays. Best sets none and keeps
    every file. The hub owns the field as it owns `excludedResolutions`: a level whose quality differs says it in its list of changes.
  - How long to look, Balanced, mine: it stops early at five instant files among the resolutions the quality lists first, counted
    after AIOStreams' filters (fetcher.ts). For Balanced that is 1080p and 1440p alone; for Data saver and Best, as before, those and
    4K. While 4K was left out its 2160p counted nothing, so for a person on Balanced the search waits exactly as it did; counting 4K
    now could stop a search on five 4K files while the 1080p it lists first is still coming from a slower source. Fast counts any
    instant file, as before.
  - SETUPS_VERSION 30 writes every setup once.
- Left for later (the eval's, not decided): letting a 4K file win over a no-smaller 1080p on screens shown to play 4K well, learnt per
  device from how plays go; and finding why the Android TVs' 4K starts stopped. Until then 4K ranks first only on Data saver and Best,
  as before. A file kept in the debrid account's library still comes before an instant one at any resolution, as it did.
- Risks: `DV Only` reads names, so a profile 5 file named "DV HDR" passes, and one named only "DV" that does carry HDR is left out.
  HDR on a screen that can't show it is unchanged in kind; on Balanced it reaches only a title with no 1080p in its bands, or a 4K
  picked by hand.
- Code: `worker/native.ts` (QUALITY, SEARCH, playback, differences, SETUPS_VERSION), `src/settings.tsx` (the Quality hint), `tests/api.test.mjs`
- Home: [features.md](features.md), Playback settings; [playing.md](../playing.md), Quality.

## Activity

### D-AC-1 Activity shows a week at a time; everything kept is reachable
- Decided: 7 Dec, by the owner.
- Reason: the page only ever read the last 7 days while everything is kept half a year, so "Earlier this week" read as the
  oldest there was and history looked lost. The week is a page's size, not how long anything is kept.
- Rule: the page opens on the last week; as the reader reaches its end the week before loads by itself ("Loading earlier…"),
  with a Show earlier button doing the same for a keyboard, a screen reader, or where the page cannot tell it was reached;
  weeks with nothing in them are skipped. Once nothing older is kept it says "That's everything since" the earliest date
  kept. No date picker. The manager's reaches everyone's, a person's their own; downloads and unreported plays by the same
  rules in every week.
- Code: `worker/api.ts` (activity, sittingsOf), `src/activity.tsx` (loadEarlier)

### D-AC-2 Activity is read for whose it shows: everyone, or any groups and people picked together
- Decided: 7 Dec, by the owner; the pick made one of groups and people on 9 Dec, by the owner.
- Reason: with weeks loading as the reader scrolls, a person's or a group's Activity read the whole hub's weeks, so a quiet
  person's page paged through empty weeks and "That's everything since" gave the hub's date, not theirs. Picking someone was
  only possible by clicking a name already on screen, and the group choice was lost on Back.
- Rule: the Worker scopes every week, its `older` and its `oldest` to the person or group asked for (the manager's choice; an
  invited person always gets their own). A group means the people in it now, with everything kept of each, lines from before
  they joined included. The hub's Activity has one Show control, a pick of groups and people (9 Dec): nothing picked is Everyone;
  otherwise the lines of everyone in any group picked and everyone picked, each once. A picked group is whoever is in it when
  asked, so someone added later shows without picking again; while it is picked its people show ticked, greyed and "in" it, and
  cannot be ticked alone (to see only some of a group, unpick it and pick them); someone picked and then their group folds into
  it. No "All of" entries: a picked group is that. With one group only people are listed (the group would be Everyone). Closed it
  is Everyone, or a chip per pick with + Add and Clear; on a phone "2 picked" with the chips under it. Open: a search, the groups
  (how many in each), then the people. The pick is the address (`#/activity?show=group:<id>,person:<id>`), replaced as it
  changes rather than one history entry per tick, so a reload and Back from elsewhere keep it; `#/activity/person/<id>` and
  `#/activity/group/<id>` still open, rewritten the new way. An address that picks nothing (the Activity link) opens on the last pick on
  that browser (D-AC-5). The control itself (Picker) is also watching together's pick, with people
  alone (D-WT-1). The Worker takes any number in one request (`show`; `person` and
  `group` still work alone): one parameter, read by `json_each`, one query per kind of line as for one person, and one read to
  check they are all of the hub. One person picked alone reads as their own Activity (their week first). No title search
  yet: "Who watched it" and the browser's own find cover it until someone often looks for a title older than the weeks
  loaded, or a hub has about 30 people watching.
- Code: `worker/api.ts` (activity, Whose, within, whoseOf, sittingsOf), `src/activity.tsx` (ShowPick, pickedOf, tidy, asked)

### D-AC-3 A feed says each device in short, with one ⋯ for the rest
- Decided: 7 Dec, by the owner (option B of the details control; short names, then "just trim", then a tooltip). Changed 9 Dec, by
  the owner: hovering no longer unfolds the line in place; it shows a card that moves nothing, and pressing unfolds the details on
  their own line.
- Reason: the device line showed two unexplained dots ("Nuvio · Web • •"), and device names like "Ada's MacBook Pro" repeat
  whose they are on a line already under that person's name and push the line long. On 9 Dec, a long details line (place, network,
  version and size, and a subtitle note) unfolded in place on hover ran onto a second line, the ⋯ alone at its end, and the row grew
  and jumped under the pointer ("broke the page").
- Rule: every feed (plays, unreported plays, downloads, Watching now; everyone's, a group's, a person's and a title's) says
  "<app> · <device>", the device without its owner's possessive (the person's name or first name, with 's, ', s or nothing,
  any case), then at most 18 characters with an ellipsis. Shortened, the full name is a tooltip on a pointer's hover or from
  the keyboard, and what a screen reader says; nothing more on a phone. Then one quiet ⋯ (a button, "Show details",
  aria-expanded) only when the place or the version is known, place first ("Lagos · 1080p · 2.1 GB"). The device
  line is always one line (cut with an ellipsis where the column is narrow), the ⋯ at its end. Hovered (its words or the ⋯, where
  there is a pointer) or the ⋯ reached from the keyboard, the details show in a small card under the line, over what follows,
  within the text column (wrapping inside it, 360 px at most): nothing moves. Pressed (or tapped, where there is no hover), they
  unfold on their own line(s) under the device line, wrapping within the text column (never under the time, never moving the bar
  sideways), so the row grows downward; no card then. Pressed again, they fold. The Connect list keeps full names.
  The details are the place and the version alone (owner, 10 Dec): whom a play watched together was with is said on the line, never in
  the ⋯ (on everyone's, the "Ada +1" button and its menu; on someone's own, "with Ada" after the device, a link to Ada's Activity where
  the reader can open it, the manager's view). Not me, on a play counted for whoever is looking, stays last in the details unfolded.
  Whom a line names is exactly who was there for that stretch (owner, 11 Dec; D-WT-1): someone leaving or the watch session ending
  splits a play into two lines, the second with whoever was left, or nobody.
- Code: `src/activity.tsx` (shortDevice, DeviceName, DeviceLine, WhoMenu), `src/styles.css`

### D-AC-4 A page with something playing reads its feed again every minute
- Decided: 14 Dec, by the owner.
- Reason: Activity read its feed once, as it opened, so Watching now went stale: opened in a watch session's first seconds, a
  member's page kept what it read then (no "with" yet) for as long as it stayed open.
- Rule: while a line shown is playing (heard at the last read and not paused) and the page can be seen, Activity reads its feed again
  every minute (LIVE_EVERY), quietly: this week's lines alone are replaced, so earlier weeks loaded, an open sheet and where the reader
  is stay; no toast, and a failed read waits for the next. Hidden, it waits; seen again, it reads at once. Nothing playing, or only a
  paused player (Odin reports every few seconds while paused, so a page open on a screen would read all day for a line that does not
  move), it reads nothing more until the next open.
- Amended 30 Dec (mine): "Up to date" answers a press of Refresh alone. The read after Not me or Watched with says nothing, so their
  own toast ("Removed from your history", "Asked Wren") stays its 2.6 s: before, the read's "Up to date" took its place about 15 ms
  later, so nobody saw what was done (found by a browser check that timed out waiting for "Asked Wren", 27 to 30 Dec).
- Cost: one read of everyone's week was about 600 rows (14 Dec: the sittings 313, downloads 72, devices 37, the rest), a member's own
  under that; eight hours of playing with the page open on a screen is under half a million, a tenth of the day's limit, at worst.
- Code: `src/activity.tsx` (LIVE_EVERY, moving), `tests/browser.mjs`

### D-AC-5 Activity opens on the last pick, and counts no one's screens
- Decided: 19 Dec, by the owner (the pick remembered, as watching together remembers its own); the wording 20 Dec, after the owner
  said two devices there is really two places ("apps?" was floated; screens covers two apps on one device and one app on two).
- Reason: Show was kept only in the address, so the Activity link opened on Everyone each time and a manager who watches one group
  picked it again every visit. "Watching on 2 devices" was wrong in words: what it counts is distinct places a person plays (each the
  app and the device the report names), and two apps on one laptop are two of them. That is what a screen is everywhere else (D-ON-1:
  a screen plays one thing at a time; D-WT-1).
- Rule: the hub's Activity keeps its pick on the browser, for each hub (`activity-show:<hub>`; only the manager has the hub's Activity,
  so the hub is the scope), written as it changes once the hub's people are known; an address with a pick wins, one without opens on
  the kept pick, tidied as any pick is (someone removed since drops out; none left is Everyone); Clear keeps Everyone. Not on the
  server, unlike watching together's `last`: that one is asked of the people it reaches, this is only where the reader was looking,
  per browser. Watching now's lines say each device and no count of the person's screens, and a week's summary says "Mostly on
  <screen>" alone (amended 1 Jan, below); devices stays the word where a device is meant (sign-ins, notifications, the Connect tab).
- Amended 1 Jan 2027, by the owner: both counts are gone ("yeah remove it, if anything it should mean this title is being seen by
  this person on 2 screens, but yeah drop"). Watching now's lines no longer end "· watching on 2 screens", and a week's summary no
  longer ends "· 3 screens". The count was added with no question behind it. It was counted per person but sat on each title's
  line, so it read as being about that title. It counted paused players too, so two titles left paused for 3 h read "watching on 2
  screens". And the page already shows the same name on two lines, each with its device, so the count told a manager nothing they
  could act on. Before a count comes back to either line, name what the reader would do with it.
- Code: `src/live.ts` (lastShow), `src/activity.tsx` (opened, DeviceLine, WeekOf), `tests/browser.mjs`

### D-AC-6 An AIOStreams app's Activity is the hub's own history of whoever is signed in
- Decided: 31 Dec, by the owner (the hub answers the app's history itself, from its own: "i dont see why not"). What Played here
  means, the page and cursor, and what a download is said as, are mine (below).
- Reason: the AIOStreams app shows its Activity page (Everything, Played here, Export, Now playing) only where the server says
  `aiostreams.features.history`. The hub passed that flag on from the AIOStreams server under it, but refused the routes (403, since
  18 Nov: a precaution so no one could read a whole household's history through a shared server), so the page said "Could not load
  the history" and asked again every 15 seconds, each ask counted on the person's limit. Read from the app's own code (0.33.0) and
  AIOStreams' Jellyfin extensions: `GET /AIOStreams/Activity` (every 15 s while open), `GET /AIOStreams/History?userId=&source=&cursor=`,
  `GET /AIOStreams/History/Export`, `POST /AIOStreams/History/Clear`.
- Rule: the hub answers the three reads itself, from the history Activity shows, by the same rules (`worker/sittings.ts`: one read
  of a week's sittings, which are shown, which finished a title; `worker/rows.ts`, interestRule: unreported plays and downloads), for
  the person signed in alone, whichever server serves them. Activity lists them alone (with their counts: titles finished here, by
  rows.ts DONE, kept ten minutes per running copy) and their sittings on now (src/data.ts, heardNow), never anyone else or their
  plays. History is a week a page, as Activity's (D-AC-1), its cursor the newest moment of theirs before it; each title once, at its
  latest watch (the app's model: one entry a title, newest first), watched when a sitting finished it since it was last marked
  unwatched, with how many did; a title marked unwatched since its latest watch is left out, and so is anything Activity leaves out
  (a play too short to count; one taken off by Not me, which is gone from the hub). Played here (`source=local`) is what was played
  through the hub, heard or read (an unreported play: its place is how long its file was read, all Activity says of it); Everything
  adds what is known only as downloaded, said as such (`origin` "import", `tracker` "Downloaded": AIOStreams' word for a play read
  from elsewhere, with where). Trakt's and MDBList's history are not in either: Activity does not show them. Another person's id is
  answered 404, "User not found", as AIOStreams answers a user the asker cannot see. Export is every page, one file. A circle's TV
  with nobody picked is answered nobody's: empty Activity, History and Export, in the app's shapes. Clear: D-AC-7. Every request counts on the person, as every request does (D-CO-6). Their picker
  (`/AIOStreams/Users`) lists them alone, on their own setup too (it was refused there, so the app's picture and picker did not
  load); switching (`/AIOStreams/Token`) stays refused outside a circle: there is nobody to switch to.
- Cost: Activity's ask is one batch: their sittings of the last 45 minutes, whether they have a PIN, and every ten minutes their
  counts (their plays by key). A History page is Activity's three reads of one person's week and two by the titles it found (their
  sittings, their later file reads), each by its key; up to four weeks for one page when a week's titles were all watched again
  later.
- Code: `worker/appactivity.ts`, `worker/sittings.ts` (readSittings, shown, finishedIn), `worker/front.ts` (AIOM_PRIVATE, nobodys,
  the picker), `worker/api.ts` (sittingsOf), `tests/api.test.mjs`, `tests/aiom.test.mjs`

### D-AC-7 Remove from history in an AIOStreams app is Not me for every play of the title; a whole history is refused
- Decided: 31 Dec, by the owner ("sure", to: removing one title works like Not me, resetting a whole history is refused with a plain
  message). Taking every play of the title, newest first, and the cap of 100 titles a time, are mine.
- Reason: the app's Activity has "Remove from history" on each entry and on a selection of rows in its table, and "Reset" for a whole
  person: both `POST /AIOStreams/History/Clear` (`{userId, itemKeys?}`, answered `{cleared}`). AIOStreams' own meaning: for that
  person, watched marks, play counts, resume points and last-played go; favourites stay; trackers are never told. The hub's history
  has one way to take a play off already, Not me (D-MD-A: their asking allows it), which also puts their own server back and takes
  the play off their Trakt; two meanings of "off my history" would disagree.
- Rule: with titles named, each (its id in any form an app sends: canonical) goes from the person's history as Not me takes a play,
  for every play of it they have, theirs or counted for them in a watch session (`forgetTitle`, front.ts: takeOff for each, newest
  first): gone from Activity, the app's Activity, Recently Watched and their picks; their own server's watched mark goes, unless a
  watch session found it watched there before; its resume point goes (or back to where a session found it); Trakt is told to take back the play it was told of last (an earlier rewatch told to Trakt stays
  there: the hub keeps no record of which). Then the rest the hub keeps of it (its play; its file reads: unreported plays, downloads).
  Only theirs: another person's id is "User not found" (404); someone else's play of the same title stays. Answer: how many named
  titles had anything to take. Without titles (Reset): refused, 403, "Clearing a whole history isn’t available here. Remove titles one
  at a time." The app shows no error of Clear (no onError there, nor a default) and offers Reset only for a person picked from its
  chips, shown when Activity lists more than one person, which the hub never does: the words are for any other app. Up to 100 titles a
  request (each is a few requests to their server and maybe one to Trakt); more is a 400 in words.
- Code: `worker/front.ts` (forgetTitle, takeOff, notMe, AIOM_PRIVATE), `worker/appactivity.ts` (forgetCounts), `tests/aiom.test.mjs`

### D-AC-8 A play's details say how it is now, then each moment something changed, by where in the title it was
- Decided: 1 Jan 2027, by the owner. A play's details read as one run-on line ("Lagos, NG · MTN Nigeria · 720p · Pithos, then 720p ·
  166 MB · Pithos"), and they asked "what if the first row was just latest, and each change of anything earns its own separate row?",
  then of the first sketch "is this the best way? think", and, after a drawn mock with dots under the bar ("huh interesting.. hm.. mock
  it out lets see, and i guess worst case, samme moment with a lot changing, say if paused"), "give it to fable", with two questions
  left open: "should the moments show the film time or the clock time? should it show paused moment? no?". The shape (the latest
  first, a row a change) is the owner's. The answers to the two questions and everything marked Mine below are not the owner's rule.
- Reason: the line mixed what is true now with what was true before, so the reader had to work out which part was which, and a play
  kept only its latest place and network: each report overwrote them, so a laptop that left the home network mid-episode showed the
  new one with no trace of the move, the one fact that often explains a drop in quality right after it.
- The two questions (mine, with reasons):
  - Film time. A moment is led by where in the title it was ("12:40"), as the bar's parts already say their times, so the details read
    down as the bar reads across and a dot under the bar and its line name the same spot. "Why did it drop to 720p there?" is a
    question about a place in the episode, and what the person saw (it broke twelve minutes in) is tied to that place. The clock is
    already on the line once (when it ran, since when it is paused, when it was opened again); a second clock time on every moment
    would put two kinds of time in one list. Its cost: after a jump back, moments in the order they happened can read 12:40 then
    3:05. They stay in the order they happened, as that is the order of cause and effect. Both times are kept (`t`, `p`), so showing
    the clock later needs no new data.
  - No paused moments. A pause changes nothing about what is played or from where. Whether it is paused now is on the line already,
    and how often or how long it was paused before has never been said there (the line says only whether it is paused now). The hub
    keeps pauses as a count, so a row for each would need new data for a fact nobody acts on. What changed while it sat paused (a
    player opened again three hours on, on another network and another version) is one line at the place it was paused, which is
    the owner's worst case: many changes, one moment, one line.
- Rule:
  - The first line is how it is now: the place, the network in brief, then the version and its source, as before for a play nothing
    changed in, which is most.
  - Under it, only when something changed: a line a moment, in the order they happened, led by where in the title it was. A line says
    only what differed, from and to: "Spectranet → MTN Nigeria", "Ikeja, NG → Lagos, NG", "1080p → 720p", "Torrentio → Comet".
  - Mine: a moment is a place in the title. Changes within 30 seconds of it, one after another, share a line, in the order they
    happened, so what led to what sits together. A network or place that changed twice there is said once, first to last, and not at
    all when it came back to where it was.
  - Mine: a version says its resolution and its source where they differ; its size only when neither does; both whole when the hub
    can name no one difference (the owner's own play: "720p · Pithos → 720p · 166 MB · Pithos").
  - A reason only from what the hub has (D-VR-3: an app's own move and a person's pick look the same, so never "stalled" or "picked
    by hand"). Mine, the words: "before the 1080p played" when the one left never moved, as Sources says it ("before it played");
    "the same 1080p · 646 MB" for the same file from another source; else how long the play had been on it, by the clock ("after 9
    min on the 1080p"), which stays true through a jump or a pause where minutes of film would not.
  - No change, no line: the same version started again (its own id: a player opened again on the file it had), the same place and
    network heard again, a network under another form of its name ("MTN Nigeria Communication limited" is MTN Nigeria), and a place
    or network the hub could not name.
  - Mine: more than four moments show the first, "and N more", and the last two.
  - Another device is no moment: a play on another device is a line of its own (D-ON-1). Resolution comes with the version.
  - Mine, the dots: a small grey dot under the bar where each moment was, a count in it when it holds several changes, and dots
    closer than 3% of the bar are one. Below the bar, so the white mark stays the one place that says where it is now. Under
    Watching now they show at once (that is where someone looks while something is going wrong); on a finished play only while its
    details are unfolded, so the feed stays plain. The hover card covers the bar, so it shows the lines alone.
  - Kept (mine): each sitting keeps where it was heard from, each time that changed (`wheres`, migrations/0131: `l` the place, `n`
    the network, `t` the seconds into the sitting, `p` the position then), the first where it began; twelve at most, the last
    replaced past that, so it always ends where it was last heard. On the sitting, as `tried` is. `place` and `net` stay the latest;
    a report placed nowhere no longer blanks them. A sitting from before this starts from its own place and network.
  - Mine: a stretch in which a player was only opened again is folded into the viewing before it, as before, and now what it changed
    is that viewing's too: it is last heard from where the later stretch was, on the version that one played, with the changes said
    at the place it was left. Before, such a line kept saying the first stretch's network and version.
- The size missing from the owner's play: the first version read "720p · Pithos" because their server never gave a size for it (the
  version record still has none, read 1 Jan, prod, read only: 3 of that title's 9 versions have no size, all from one HTTP source;
  the 720p came from the file's name as AIOStreams read it). Nothing to fill it from, so it stays as it is, and no one-time work was
  needed. A gap beside it was real and is closed: an entry of `tried` kept the version in brief as it was on the report that started
  it, while the sitting's own `version` was brought up to date by every report; a first report can come before the record is written,
  and a size learned later was lost once the version was left. A report naming the sitting's version now brings its entry up to date.
- Cost: no new request, read or write. `wheres` is set in the statement that writes the sitting anyway, and compared with the row
  that statement already has; Activity reads two more columns of rows it reads already. At most about 1 KB a sitting.
- Checked by: `tests/api.test.mjs` (a place kept as it changes, the same one again and a report placed nowhere adding nothing, twelve
  at most, one from before, the moments Activity is sent, the same version again skipped, a version's entry brought up to date);
  `tests/browser.mjs` (the now-line, moments in order, two changes one line, a network's other name skipped, "and 3 more", the dots
  and when they show).
- Code: `worker/front.ts` (note, WHERES), `worker/sittings.ts` (trailOf, carriedOn, momentsOf), `worker/api.ts` (sittingsOf),
  `src/activity.tsx` (changesOf, switched, DeviceLine, Bar), `src/styles.css`, `migrations/0131_sittings_wheres.sql`,
  `scripts/record-sample.mjs`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking; [people.md](../people.md).

## Watching together

### D-WT-1 Watching together is a session of people, counted from the first play
- Decided: 9 Dec, by the owner (after an eval of three shapes: per title, per show, per session; then "KISS, no title picker").
- Reason: what is watched together is often a binge, so a session per title would mean asking again each episode, and a show "for good"
  bleeds into watching ahead alone. A screen can't be told apart: the hub knows a screen only by the device id the app sends, and one Nuvio
  id was shared by seven people on one hub (Odin and Strand give each install its own), so a session tied to a screen would catch everyone's
  plays. Nothing after the fact: tagging plays later invites mistakes, and both sides must say yes as it happens. (Amended 26 Dec,
  below: Watched with says it afterwards, and each person named still says yes, D-WT-2.)
- Rule: a session is its starter, the people who joined (asked from the starter's page; each joins on their own page) and a start and an
  end. Any title counts, titles changing as they go. One play counts for the group at a time: the first one asked for or playing once it
  is free; it keeps that place while it is heard from, and its own screen goes on to anything. It is free (one rule, amended 11 Dec,
  below) when its screen said it stopped 1 minute ago, or it has not been heard from in 5 minutes, or whoever played it left. One play
  at a time (owner, later on 9 Dec, replacing "another play is theirs alone"): until it is free (paused too, however long: amended 11
  Dec, below), someone in the session, the starter included, who asks to play a different title on any device gets the gate's version
  alone (as a pause or a spent limit does): "Another screen is playing for your watch session. Leave it to play something else." (its
  name, and its video and audio tracks' names), playing a 3 second clip of its own saying the same (public/together.mp4); the same title,
  a show's other episodes, and the screen playing it go on. The
  version list on another title's page says the same (owner's design, 9 Dec; built 10 Dec, when opening such a page still listed its
  real versions): its details come from their server with the gate's version alone, and the hub does none of its own work on versions
  for it (no look-up, no ordering), as for a pause; a title opened by its id among the titles (`/Items?Ids=<id>`, as Odin and the web
  app open one) the same. A show's page, seasons, rows and a list of several titles are browsing and stay as they are. Their server
  itself asks for streams for a title's details only when the app names MediaSources in the fields it asks for (Infuse does), or its
  "Wait for streams when a title opens" is on (off unless the server's owner turned it on for everyone; the hub never sets it), or it
  has them already (AIOMetadata 4.2.3's source, read 10 Dec). So behind either gate the hub leaves MediaSources out of the fields it
  passes on, and no stream is looked up for a title held. Nothing
  is held once it is free, the session is over (ended, or 45 minutes with nothing in it moving), or they left. A play of their own is
  theirs alone, and one rule, whatever its title (owner, 11 Dec): while it goes (heard in the last 5 minutes, not stopped) the session's
  play is not counted for them, as they are watching that (a stream the hub could not stop would otherwise put both titles in their
  history). Once theirs stops or goes quiet, the session's play counts for them again from its next report; of the same title, that
  carries on their own sitting of it (one sitting, not two), joined to the session from then. Such an entry has no Not me (owner, 11 Dec): they played it themselves, so they were there,
  and removing it would take their own watching with it; asked anyway, the Worker refuses ("You played this yourself, so it stays in
  your history."). A
  session's copy begun a moment before their own play of the same title goes, when it was too little to count, as before. Counted from the session's start for everyone who
  joined, however late. What counting writes for each: their history here (each report noted again as theirs, same times, the device it
  played on), the same report sent on to their own server with a finish ticked there (so their Continue Watching and Next Up move), their
  Trakt with their sync on as their own play goes; a late join copies what was counted so far (a finish ticked and sent to Trakt dated when
  it ended, else the spot it was left at). Someone whose content limit (D-LM-1) does not let a title through is not counted for it, and the
  starter is told once per title per session. It ends when the starter ends it, after 45 minutes with nothing in it moving, or after 8 hours
  (autoplay running overnight); Leave ends it for one person; an invite never answered goes with it. One session per person at a time.
  Someone leaving is told to the starter alone ("Ben left."); the starter ending it, to everyone else still in it ("Ada ended the watch
  session."); an end by itself (45 minutes, 8 hours) to nobody. Their notification switch for these is "Your watch sessions".
  Not me, on someone's own Activity, takes a play counted for them off their history here and their Trakt: their asking (D-MD-A); their
  own server is left alone. Activity shows a shared play once on everyone's and a group's feed (the starter first, then how many more,
  one button opening a menu of everyone in it, each a link to their Activity), and on someone's own their line says with whom.
  (Superseded 26 Dec by D-PE-16: who can be picked is the circles pattern, and the switch is "Let anyone in the hub find me".)
  Each person's to turn on (owner, 10 Dec): "Let people invite me to watch together" under You, off for everyone to start with, those
  already here too. Their manager sees it on their Settings, a line saying On or Off, and has no way to change it (the Worker refuses). Only those with it on are listed to pick (never yourself), can be asked, start one or join one, and a member's name
  reaches other members' pages only once they turned it on (the Worker's list holds only them; nobody on: "Nobody here has turned on watch
  together yet."). Whoever is in a session or asked someone is named to those in it while it runs. Turned off in a session, they stay in
  it; an invite they had not answered is answered Not now, and none come after. The pick is Activity's Show control with people alone
  (chips, a search, initials; "2 picked" on a phone), the last people asked picked to start with (those still on); Start a primary button,
  disabled until someone is picked.
- Amended 11 Dec, by the owner (agreed 10 and 11 Dec), four changes:
  - A pause keeps the hold. It held only while the play had moved in the last 5 minutes, and a paused report moves nothing, so pausing
    for 5 minutes, playing another title and going back made two plays where the session means one. Now it holds until the play stops,
    they or whoever played it leave, the starter ends it, or the session idles out (45 minutes with nothing moving: kept, and then the one
    end for an app gone without a stop; since the hand-over amendment below, 5 minutes with no report frees it, a pause still reporting).
  - A play refused tells them. When the gate refuses an actual play (a title's versions or its file asked for; never its page opened,
    nor a title opened by its id), that person's devices with "Your watch sessions" on get "You're watching together with Ben", "Leave
    the watch session to play something else.", opening their page, whose bar has Leave. Where a device shows a notification's buttons
    (Android, a computer) it has Leave, which the site's service worker does from there (the leave route with no id: the session they
    are in now, if it began before the notification was shown, so an old one never leaves a later session; same-origin, so it meets the
    rule every change meets) and says "You Left the Watch Session" (its title); failing that (signed out there, or it ended), it opens their page.
    An iPhone shows no buttons: a tap opens the page. At most one every 10 minutes for each person (by hub and person, kept as when the
    last was sent). The notification holds no id: only a button's name ("leave").
  - Leaving and ending are told, as in the Rule above.
  - The noun is "watch session" wherever "session" alone was said to people (the gate's version and its clip, Leave and End's
    confirmations); the feature keeps its name, Watch together.
- Amended 11 Dec, by the owner (later that day): the invite answered from its notification. Where a device shows a notification's
  buttons (Android, a computer) "Ada wants to watch together. Join?" has Join and Not now, which the site's service worker does from
  there, as Leave: Join says "You Joined Ada’s Watch Session", "What they play now is marked watched for you too."; Not now closes quietly;
  failing either (signed out there, a person's page open beside the manager's, whose sign-in the worker has; the watch session over;
  answered already), it opens their page. An iPhone shows no buttons: a tap opens the page. Each answers that invite alone, with no id
  in the notification (the rule above): it holds the starter's name, as its line already says it, and the answer is the invite not
  answered yet, in a watch session still running, whose starter has that name and that began before the notification was shown (a
  minute's leeway for the device's clock, as it is shown a moment after the session begins). Names are each one's in a hub and a
  starter runs one watch session at a time, so that is the one it asked about: never another person's invite waiting beside it, and a
  later one of the same starter only if begun within that minute (theirs, asking the same). The device's time alone ("the latest
  invite begun before it was shown", as Leave goes by) would not do: a phone off for a while shows several invites at once, and the
  latest would be answered for each. Two found (never, while names are each one's) answer none, and the page opens.
- Amended 11 Dec (a bug seen on prod, fixed the same night): one moment for the hand-over. The gate lifted the moment the play said it
  stopped, but the claim let another member's play take its place only 5 minutes after that stop (or after 15 quiet). Strand sends a
  stop for a seek far, and apps stop then start between episodes, then ask again 30 to 40 seconds later; twice that night (01:42 and
  01:52) the lead screen stopped, another member's different title was let through 9 seconds later without taking the place, and the
  lead screen started again: two titles in one session, the second counted for nobody. Now both decide by one rule (together.ts, free):
  after a stop, the lead's screen keeps the session for 1 minute (HANDOFF, in place of the 5; owner's choice), others held and that
  screen alone going on; then, or after 5 minutes with no report at all (LEAD_QUIET, was 15; owner's choice: the slowest app seen,
  Strand on a Mac, reports every 60 to 70 seconds, playing or paused, so that is about four missed reports and a blip), the block lifts
  and the next play takes the place at once. A paused app's reports are noted only every 10 minutes, so one not noted still refreshes
  the place, once a minute at most, when its screen has it (front.ts, stillThere): a pause keeps it. The session's own idle end (45
  minutes with nothing moving) is unchanged. The place is now taken at the ask, not only at the first
  report: the gate claims it for a play's versions or file asked once it is free (held as "not yet playing", so it lapses 1 minute on
  if the play never starts; a title's page takes nothing), and from then everyone else, the screen that had it too, is held for other
  titles. The claim writes only if the session is as it was read, so of two asking at once one takes it and the other is refused at
  once. What is left: a play that does not ask the hub (a link the app kept) plays on, counted for them alone, until its next ask.
  Owner's wording the same day: the gate says "Another screen is playing for your watch session. Leave it to play something else." in
  the version and its clip (now 3 seconds). The notification for a play refused is titled "Watch Together", as the other watch-session
  notes are (an iPhone shows a title on one line: "You’re watching together with Family TV" was cut to "...with F…"), and names whose
  play holds the session: "Family TV is playing for your watch session. Leave it to play something else." (the gate's words when that
  is not known, or is their own other screen). The same day (owner, Apple's guidelines: a notification's title in title case, no
  full stop; its body a sentence) every watch-session notification's title is so: "Watch Together", and the service worker's "You Left
  the Watch Session" and "You Joined Ada’s Watch Session"; the bodies are unchanged.
- Amended 11 Dec, by the owner (a bug seen on prod): an entry names exactly who was there for that stretch. The owner's Blade Runner
  entry ran 01:36 to 03:02 "with Family TV", though the watch session ended at 02:12 (End): a play went on as the same sitting, so its
  entry kept the session's people; and a later watch session of his had Family TV join and leave within 7 seconds and ran on with only
  him. Now every change of who is there splits: when someone leaves, or the watch session ends (End, 45 minutes with nothing moving,
  8 hours, or left alone), every sitting tied to it is closed at that moment for everyone in it (`sittings.cut`, together.ts cut), and a
  closed one is never carried on: a play that goes on becomes a new entry, from where the last one was heard (its parts begin there,
  as reached as it was), with whoever is still in it from then (counted as any play is: shared), or nobody once it is over. The
  leaver's own copied entry ends when they left, and a closed entry is never shown as playing. Joining late does not split (a late
  joiner counts from the session's start, as before, since they were there): their name is simply on the entry. One entry, one stretch,
  one set of people; Activity shows the stretches in order. A finish lands on the entry where it finished; Not me on a split entry
  takes that entry alone (as it always took one sitting); Trakt and their server hear the play as before, and a short stretch after a
  split is no brief play there (`sittings.follows`, trakt.ts briefRun: what it carries on from counts with it). A watch session left
  with only its starter ends by itself at that moment (why 'alone'), telling nobody: the starter was just told "Ben left.", and their
  play goes on as their own entry. What is left: a person rejoining after leaving is copied from the start again, as any late joiner;
  someone removed from the hub mid-session takes their links with them, splitting nothing.
- Amended 11 Dec, by the owner (later that day), two changes:
  - Who is playing is told. When the play that counts becomes another's (another person or screen: the session's first play, or one
    taking over once it was free) or another title (another film or show; never the next episode of the same show), everyone else still
    in it whom the title is counted for gets "Now playing: Blade Runner, on Ben’s screen." ("Now playing: Late Show S1 E3, on Ben’s screen." for an episode; the owner's words),
    titled "Watch Together", of their "Your watch sessions" kind, no buttons, a tap opening their page. Never for a pause, a seek, the
    next episode or its own screen starting it again (`together.said` keeps what was last told: person, screen, title, film or show);
    at most once in 5 minutes for each person. Told at the play's report once it leads, so its title is known.
  - Not me is a real undo. It took the play off their history here and their Trakt but left their own server as the session left it,
    so their apps still showed it watched, resumed at the copied spot, and Next Up had moved. Their asking allows undoing what the
    session itself did there (D-MD-A): just before a session first writes a title for someone, the hub notes their server's word on it
    (`together_plays.was_played`, `was_at`). Not me then, only when nothing of the title was played after that entry: its watched mark
    goes if that entry finished it, the server did not have it watched before, and no other play of it left here finished it (a
    rewatch, or a link from before this was noted, keeps it); its resume point goes back to where an earlier stretch of the same
    session left it, else to where the server had it, else to where the latest play left here stopped, else none. Its one Trakt play
    goes as before (by when it was told, so earlier plays stay). Their MDBList follows their server. On a split play, Not me on an
    earlier stretch touches only that entry here and nothing on their server.
- Amended 14 Dec, by the owner ("go, just build it"), four changes. The gate, Leave, the hand-over 1 minute after a stop, and whoever
  plays next taking over once it is free, are as they were.
  - A pause counts on every app. A play left paused freed the session 5 minutes after it was last heard (LEAD_QUIET), so a pause held
    only on an app that keeps reporting while paused. Nuvio sends its pause and then nothing (prod, read only: 27 of 27 Nuvio sittings
    left paused were never heard from again), so a Nuvio pause let another title through 5 minutes on. Now a play whose last word was
    "paused" holds until its screen says it stopped, or the session ends (45 minutes with nothing moving, or 8 hours); LEAD_QUIET is
    only for a play last heard playing (an app gone mid-play). Kept in the database (`together.lead_paused`), as two requests can reach
    two running copies.
  - Joining hands nothing over. Any report could claim a free session, so a play of someone's own already going when they joined (or
    when the starter began it) took the session by its next progress report. Now only a play started takes it: its start report, or
    its versions or file asked for (the gate's claim); a progress report only keeps it for the screen that has it, as a stop or a tick
    only ends it there.
  - Whoever takes it is told too. "Now playing" went to the others only; now the person whose play it became (another person or
    screen: the session's first play, or one taking over) gets "You’re playing for your watch session with Ada and Ben." (those it is
    counted for), titled "Watch Together", of their "Your watch sessions" kind, by the same rule: once per change (`said`), never for
    their own screen moving to another title or episode, at most once in 5 minutes (kept apart from the "Now playing" one).
  - A screen is the device's sign-in, not its name. The play's screen was its app and device name, and two of one person's devices
    can share a name (on prod, 14 Dec: three such pairs, of two people), so either was taken for the other:
    let through to another title while the first held the session. Now the lead is the device's sign-in as the site shows and removes
    it by (`devices.ref`), in every check; the name stays for what people read. A person's sittings are told apart the same way
    (`sittings.screen`), so two devices of one name are two entries (learned:D-PB-1 needs that too).
- Fixed 14 Dec (seen on prod by the owner): a play counted for someone said whom it was with only once their server had answered. A member
  read their own Activity about 3 seconds into the owner's play and their line had no "with" the owner: the copy's sitting was written,
  then the hub asked their server for its word on the title (wasOf) and only then linked his copy and the play to the session, and Activity
  names those with a play from its links (two at least). Both links are now written with the copy's sitting, before their server is
  asked anything; what their server said is added to their link after (`was_played`, `was_at`), as it was.
- Amended 14 Dec, by the owner (a bug seen on prod, 23:01): a title's versions asked hold it loosely, and the held version names
  who leads it. The owner and Family TV, each in Odin on the same Mac, had Attack on Titan and The Gentlemen open at about the same
  moment, neither playing. Odin asks for a title's versions (PlaybackInfo) as its page loads and again while it stays open; the gate
  claimed the session for that ask, and each ask renewed the claim, so a page left open held it: Family TV pressing play was served the
  clip four times in 20 seconds, and it freed about two minutes on. This rule's "a page opened takes nothing" had not reached a page
  whose app asks for versions. Now an ask holds loosely (`together.lead_stopped` 2, together.ts ASKED; a new value, no new column):
  free to everyone, so another screen's ask or file, or any start report, takes it at once, and nothing is held against anyone (their
  pages and plays alike). It holds firmly once something plays: a start report, a progress report playing or paused, or the title's
  file read through the hub. A stop or a tick from its screen while it holds loosely is no play of the session's: counted for
  nobody, sent to no one's server, and it stays loose. After a real play stops, its screen keeps the session for 1 minute as before (a
  seek in Strand, the next episode), and its own asks within that minute change nothing, so a page open there does not stretch it. The
  held version names who leads it, on a held title's page and a refused play alike, as the refused play's notification says it (the
  gate's words only when the name is not known). Those in a session see each other's names on their pages already, so a page's version
  may name them too. A held answer is never kept by the app as their server's (no-store, its server's etag dropped); none is kept by
  the hub.
- Amended 14 Dec, by the owner (the same evening), the words and every switch told:
  - "Leading", not "playing for". The held version (its name, and its video and audio tracks') and the refused play's notification:
    "Ben is leading your watch session." ("Your other screen is leading ..." for their own other device; "Another screen is leading
    ..." when the name is not known), then "Leave the session to play something else.". Whoever takes it: "You’re leading your watch
    session with Ada and Ben.". The others: "Ben is playing Blade Runner." ("Ben is playing Late Show S1 E3."; "... on another screen."
    when only the screen changed). The starter, of a content limit: "Late Show won’t count for Ben: it’s over their content limit."
    ("... for Ben and Cyn: it’s over their content limits."). Join from the notification: "What Ada plays now counts for you too.". The
    clip (public/together.mp4) is one fixed video and keeps the words of 11 Dec ("Another screen is playing for your watch session.
    Leave it to play something else."); not made again.
  - The clips made again the same night (owner, 14 Dec): gate.mp4, limit.mp4 and together.mp4 are made by `scripts/clips.mjs` from
    `worker/clips.json`, which holds each clip’s two lines; the Worker reads the version’s words from the same file, so they can’t
    drift (a test fails if a clip isn’t the one made from them). together.mp4 now says "Another screen is leading your watch
    session. Leave the session to play something else." All three are 6 s, in the hub’s dark theme with its icon above the words.
  - Every real switch is told: another person, another screen or another title (`said` still keeps the next episode, a seek and the
    same screen starting again silent). The 5 minutes between two such notes went; 20 seconds is left for each person, for each of the
    two notes, only against a burst (titles tried one after another). The refused play's 10 minutes are as they were.
- Amended 14 Dec, by the owner ("only a play leads", after an eval of the hand-over against prod's logs of 11 to 14 Dec), four changes.
  A pause holding until it stops, LEAD_QUIET (5 minutes, for a play last heard playing), the 45 minutes, the 8 hours, and the held
  version's answers and words are as they were.
  - Asking never leads. A title's versions asked (PlaybackInfo) never claim, renew or change the watch session; the loose hold of the
    same day (`together.lead_stopped` 2, ASKED) went, and with it "a loose hold's stop or tick counts for nobody". Only a play started
    leads: its start report. A progress report, playing or paused, keeps it only for the screen that has it, so joining still hands
    nothing over; for the same reason the title's file read through the hub no longer claims it (it did, firmly: Nuvio reads a file
    mid-play for each seek, so a play already going took the session the moment the lead stopped). An ask and a file read are still
    checked against whoever leads: another title is held only while someone actually leads, and neither claims nor renews anything. A
    row left with `lead_stopped` 2 reads as a stop, so free.
  - A stop lets go at once. The minute after a stop (HANDOFF) went: anyone's play takes it as soon as the lead says it stopped. In the
    one session in the logs, all three deliberate switches were first tried 3.5 to 5 s after the other's stop, were given the clip,
    and got through only 101, 187 and 354 s on; 20 s would still have clipped each first try.
  - Carrying on is the same play. The screen that led the session with a title, asking for it or another episode of its show within
    1 minute (CARRY_ON) of its last report of it, is never held (its versions, its file, its page) and says nothing. It keeps the
    session if nobody else's play took it meanwhile; else it plays on counted for that person alone, never taking it back, and they
    had "Ben is playing ..." from the takeover itself. In the logs a screen's own restart after a stop (a seek far in Strand) came
    within 43 s (16 of 53 stops), the next episode within 30 s (every one in D1 but 4 of Strand's, chosen by hand 7 to 9 minutes on),
    and a deliberate reopening 2 to 6 minutes on, which is a new play. Led: one of that screen's sittings of the title or show is the
    lead of a link of this session (together_plays, lead_started). Fixed on the way: a film moved to another screen within the minute
    counted for nobody, as its start was refused and its progress never took the lead; now its start takes it at once.
  - Notes. The same person moving the same title or show to another of their screens tells nobody (it said "... on another screen.");
    "You’re leading ..." goes only to whoever took it from another person (not for their own other screen: they led already). Every
    change is told, the 20 seconds gone: only a real start leads now, so nothing comes in bursts. A refused play's 10 minutes stay.
- Amended 15 Dec, by the owner: a copy the watch session stops counting is closed at once where it was sent. Seen 14 Dec: a member
  ended a session 52 s in and the owner carried on alone; the hub cut the member's copy at once (Activity showed it not playing), but their
  server and Trakt kept The Gentlemen as playing until the quiet-play check, half an hour after its last report. Now, as a session's
  sittings are cut, each copy still open is closed: on that person's own server a stop where the copy was last (onTheirServer, as a
  lead's stop is passed on, with no tick), and on their Trakt, while it was told the copy plays, exactly what the quiet-play check
  would send (trakt.ts, stopQuiet, the one closer both use: a stop where it was, a pause for one with too little played). Leave closes
  the leaver's copies and the copies of the leaver's own play (nobody is counted from it any more); End, IDLE, LONGEST and alone close
  every copy. IDLE and LONGEST still settle when the session is next read (no timer), and close there. A copy is a sitting counted for
  someone (together_plays, lead not them) whose title row they still have from it: last written by that copy, from the lead's screen,
  still playing; never the lead's own play, never a play of their own on their own screen. Closing writes their row as stopped in the
  same statement that finds it (one batched read, scoped by hub and session), so a copy is closed once and the quiet-play check finds
  nothing left of it to send. Nothing is marked watched by the close beyond what the quiet-play check itself would do (Trakt counts its
  stop from 80%, as for any play gone quiet). A server or Trakt not answering never fails the End or Leave: the close goes on after the
  answer (waitUntil), each copy on its own, and Trakt's calls wait in its outbox as any.
- Amended 26 Dec, by the owner: plays can be said afterwards to have been watched together, one entry at a time, and nobody's history
  changes until they say yes (D-WT-2); whom someone can pick, to start a session or for Watched with, is everyone sharing a circle with
  them and anyone who lets the whole hub find them, and starting or joining needs no switch of one's own (D-PE-16).
- Code: `worker/together.ts` (free, leads, claim, pickable, setFindable, shownTo, start, invitedBy, refusedPlay, leave, leaveNow, end, cut, closing, settle, nowPlaying), `worker/front.ts` (note, shared, apart, carriesOn, stillThere, copied, closeCopies, notMe, putBack, wasOf),
  `worker/trakt.ts` (briefRun, stopQuiet), `migrations/0091_sittings_cut.sql`, `migrations/0092_together_said.sql`, `migrations/0093_together_was.sql`, `migrations/0097_screens.sql`, `worker/api.ts` (together, sittingsOf), `worker/push.ts` (Note, act), `public/sw.js` (clicked), `src/together.tsx`,
  `src/activity.tsx` (sharedOnce, DeviceLine, WhoMenu, PeoplePick), `migrations/0089_together.sql`,
  `migrations/0090_together_open.sql`, `tests/aiom.test.mjs`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking (Watch together).

### D-WT-2 Watched with: said afterwards, one entry at a time, and each person named says yes
- Decided: 26 Dec, by the owner (amending D-WT-1's "nothing after the fact", after an eval and a mockup of the ask).
- Reason: people often watch together without starting a session first (the TV was already on, nobody thought of it), and then only
  the screen's owner has it in their history. Saying it afterwards fixes that, and the mistakes D-WT-1 feared are kept out by asking
  each person named: nothing lands in anyone's history on someone else's word.
- Rule:
  - Where: "Watched with…" in the ⋯ of a person's own Activity entry that they finished (from 80%, as any finish) or that an app marked
    watched, once there is someone to pick or the entry names someone already. Never on someone else's line, and never on an entry
    that is part of a live watch session (it says whom with already).
  - Who: picked from the same people a watch session picks from (D-PE-16), each with their picture and, under their name, the circles
    shared or that anyone in the hub can find them. Watch together need not be on.
  - The ask, event first: a notification of its own kind, "Someone says you watched with them" (on for every device to start with),
    titled "Watched With Ada", saying "Ada says you watched Dune: Part Two with them yesterday." (the day as the site says times:
    today, yesterday, a weekday within the week, a date before; in the hub's time zone), with "Yes, I did" and "No, I didn't". The same
    shows on their page, at the top of Needs a look under Your history, with the same two buttons. A notification's button answers by
    the name and title it says and when it was shown, never an id (as an invite does: D-WT-1).
  - Nothing is written for them until they say yes. Then watch together's own copy runs for that one entry, as for a late joiner: their
    history with the asker's times and device, their own server's watched mark dated when it ended, their Trakt if their sync is on,
    and their picks.
  - The asker's line says "waiting on Ben" while an ask waits, and afterwards names only those who said yes. A No, an ask that ran out
    after 7 days, and someone over their content limit (never asked, nothing kept) all read the same: they are simply not named. No
    "didn't count" wording anywhere.
  - A profile nobody uses as their own (a TV's guest: never joined) has nobody to ask, so it is added at once. The asker can untick it
    (its copy goes, as Not me), and whoever runs the hub has Not me on it.
  - Limits: one ask a person an entry; No is final; at most 5 unanswered asks from one person to another (the sixth says "Cass hasn't
    answered your last 5 yet. Once they answer one, you can ask again."). The asker can untick an ask still waiting (taken back; ticked
    again within the 7 days, it waits again with no second notification). A copy someone said yes to is theirs, and only their own
    Not me takes it off.
  - An entry is what one line of Activity is, except episodes ticked in one go (owner, later on 26 Dec): a whole season ticked in an
    app, or ticks of one show's episodes each within 10 minutes of the last, with nothing played in them, are one entry. One ask, one
    notification and one answer for all of them, said as their show and season ("Ada says you watched Severance, Season 1 with them";
    "Seasons 1 and 2" across two); every line of it says "waiting on Ben" and then whom with, and a yes copies every episode. Asked from
    any line of it, it is the same ask. An episode ticked later, or one played through, is an entry of its own. Each episode stays its
    own line, so a Not me takes one episode back.
  - Stored as a watch-together record of its own kind (`together.why = 'with'`, ended when the entry ended, so it is never a running
    session; every sitting of the entry linked to it): "with Ada", "Ada +3", Not me and undo work as for any session.
- Cost: a No goes off the asker's line at once, while an ask running out takes 7 days, so the timing can hint at which it was. A run of
  ticks a viewer splits by more than 10 minutes is two asks. Activity still lists each ticked episode on a line of its own.
- Code: `worker/together.ts` (shareEntry, entryOf, burstOf, groupSaid, answerAsk, askedBy, asksOf, waitingOn, askNote, daySaid), `worker/front.ts` (copiedWith,
  countPast), `worker/api.ts` (together, sittingsOf), `worker/push.ts` (Note), `public/sw.js` (clicked), `src/activity.tsx`
  (WatchedWith, DeviceLine, PeoplePick), `src/together.tsx` (WithAsks), `src/pages.tsx` (OwnNeeds), `src/data.ts` (MEMBER_KINDS),
  `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), History and tracking (Watched with); [watching-together.md](../watching-together.md).

## Picks

### L-PK-01 The old fill rule put a remembrance above a watchlisted release
- Tags: picks
- Seen: 8 Dec, prod, 12 people: replaying the day's kept candidates with the code of the time (231dd95, `choose` and `fillPlaces`)
  put "Remembering someone" in the first place for 10 of 12, on the last day of its week, and left a release on the owner's
  watchlist, from a series he had seen two films of, out of all five of his places. Events were re-sorted across kinds by `tier`
  (someone remembered 2, a series seen 1), and each place took the next kind in its side's order, whatever the person's own reasons.
- Evidence: the prod database, read only, 8 Dec; the replay kept privately.
- Confidence: measured (one day, 12 people).
- Led to: D-PK-1.
- Code: `worker/foryou.ts` (choose), `src/data.ts` (arrange)

### L-PK-02 A day's pool was not kept
- Tags: picks
- Seen: `foryou` holds the latest pick and its options only (three of a kind at most, and the keys of the last 12 picks), so no past
  day can be replayed, and no change to the scoring can be checked against more than one day.
- Evidence: the schema (migrations 0020 on), 8 Dec.
- Confidence: read from source.
- Led to: the pick log (`pick_days`: each day's picks and every candidate with its parts, by hub, person and day, 60 days), which
  also gives fresh first its last three days.
- Code: `worker/foryou.ts` (logged, shownOf), `worker/forget.ts`

### L-PK-03 How many picks clear a bar
- Tags: picks
- Seen: 8 Dec, prod, 12 people, the replay's scoring (a bar of 40 with a reason of its own, two of a kind at most): rows over the bar
  per person 1 to 7 (median 4.5), a week with two big releases and the Christmas season. The same candidates with no release, death or
  season: 0 to 4, and 0 for five people. With five places, four people had one or two (the weakest, 40 to 43) over the bar with no
  place left; with three, seven people.
- Evidence: the replay, kept privately.
- Confidence: measured (one day); the log (L-PK-02) is how it gets checked over more.
- Led to: five pick places on a new hub's Home, a place with nothing over the bar left off Home in the apps, and one row on a quiet
  day. On the site such a place says so as any row with nothing for them now does (learned:D-RW-4): "No pick today, picks again ...".
- Code: `src/data.ts` (defaultRows, withForYou, arrange)

### L-PK-04 The cast was trimmed away
- Tags: picks, tmdb
- Seen: `film()` asks TMDB for a film with its credits and kept only its directors, so nothing kept said who starred in what; a show's
  answer (`tv/N`) has no credits at all.
- Evidence: worker/foryou.ts at 231dd95.
- Confidence: read from source.
- Led to: the film answer keeps its first four billed (recipe 3 for that shape alone, so only those answers are asked again), and
  More with an actor. Since 8 Dec shows count too: a show's first four billed over all its seasons come from one more answer,
  `tv/N/aggregate_credits` (TMDB's billing order across seasons), kept two weeks, for their four newest shows. The row still lists
  the actor's films: a row is of one kind, and their shows would be another row.
- Code: `worker/foryou.ts` (film, castOf, candidates)

### L-PK-05 A big release's day where they watch, and TMDB's own
- Tags: picks, tmdb
- Seen: a Before row went by the person's country's first day in cinemas (TMDB's release dates, types 2 and 3) and, with none listed
  there or no country known, by TMDB's own date for the film (its release date with no country), while the docs said "its first day
  anywhere"; the two differ whenever a country opens before TMDB's date (Nigeria three days before the US, as Dune: Part Three). The
  reason then said "out 18 Dec" as if it were theirs. A release was on for the hub until three weeks after TMDB's date, and the daily
  look listed only films within that, so a country where it opens more than two weeks after TMDB's date lost part or all of its week
  after it (Japan often opens weeks later).
- Evidence: worker/foryou.ts (goingFrom) and worker/moments.ts (ahead) at d861411; the aiom test of 8 Dec through the Worker, with TMDB's
  release dates for two films in four countries: the nearer first by their country's day (Nigeria, then the US the other way round),
  the week after it there, and no day for Ghana.
- Confidence: read from source; tested through the Worker.
- Led to: the fallback said where it is from (Why `where`: "out 18 Dec in the US"); a release on until three weeks after the last day it
  opens somewhere, four weeks after TMDB's date at most, kept with no call once TMDB's dates no longer bring it up; over for each
  person three weeks after their own day.
- Code: `worker/foryou.ts` (goingFrom), `worker/moments.ts` (ahead, onUntil, JUST), `src/data.ts` (reasonOf, regionName)

### L-PK-06 The picks score, vetted on its log
- Tags: picks
- Seen: 9 Dec, prod, 12 people: each person's 9 Dec pool (pick_days) replayed forward to 9 Jan with the code of the time (228b0c9),
  which on 9 Dec picks exactly the logged rows for 12 of 12. The parts are on comparable scales and none counts twice inside a score,
  but: F lowered only rows that were not timely and the bar was checked after it, so a person's own row left Home after a few days
  shown (its place empty) while timely rows rose above it; a release with nothing of theirs (A 0) scored 55 in its week, above a film
  they watched a week before (about 53); a Before row with a tie (an earlier film seen, the new one on the watchlist) cleared the bar
  with T at 0 until day 21; the two-of-a-kind cap cut a third strong row of their own while a weaker row with nothing of theirs took the
  place, and in a week with no events left places empty. For the six people with watching of their own: in the fortnight to 25 Dec
  their own row was first on 58 of 102 days, and a row with nothing of theirs held a place while one of their own over the bar was
  left out on 85 place-days; in a normal week they filled 127 of 203 place-days. Also: a film series with nothing left to show (only
  the film they saw is out) used one of the day's two series slots, so another series of theirs had no row; a Before row did not
  check whether they had seen the new film.
- Evidence: the prod database, read only, 9 Dec; the replay and its tools kept privately.
- Confidence: measured (two days of log, about 12 situations; the replay holds each day's candidates as they were).
- Led to: D-PK-4.
- Code: `src/data.ts` (clears, TIMELY, arrange), `worker/foryou.ts` (choose, goingFrom, candidates)

### D-PK-1 One pick pool
- Decided: 8 Dec, by the owner (the design of that day, its replay, and the owner's five answers: D-PK-2).
- Reason: L-PK-01. A pick should be personal, timely and able to say why it is there (docs/vision.md, Remarkable picks); a fixed
  order of kinds with a cross-kind re-sort was none of these.
- Rule: every pick place is alike (`right-now`, `for-you-N` kept as ids). Every candidate of every kind goes in one pool and is scored:
  K, the kind's place in the one order of kinds as a weight (two a place, 24 to 0, 26 to 0 since 17 Dec: D-PK-8; since 13 Dec each kind's place set at the hub, a
  group or a person, following the order above where it was not: learned:D-HM-1); A, how much it is about them (their watchlist, a
  series or people they watch, what they watched or downloaded lately, by how recent); T, how timely (days to a release in their
  country, since a death, the season's heart, this week's chart); Q, how good the row is; F, five less for each of the last three
  days a pick was shown. Used only at 40 and over before F with A or T at 15 at least; three of a kind at most; one per film series;
  each place the best left (since 9 Dec: D-PK-4); a place left over holds nothing and is not sent to the apps; with nothing over the
  bar, the best Top 10 or New to stream takes the first place. No stand-ins. Every pick keeps its parts and why, which the site words
  as its reason. Each day's pool is logged 60 days (L-PK-02).
- Code: `src/data.ts` (scoreOf, arrange, ABOUT_THEM, TIMELY, orderOf, reasonOf), `worker/foryou.ts` (candidates, goingFrom, choose),
  `worker/moments.ts`, `worker/ahead.ts` (homeOf), `worker/native.ts` (forYouOf), `worker/forget.ts`

### D-PK-3 A new way of scoring re-picks everyone once
- Decided: 8 Dec, by the owner.
- Reason: the picks redesign (D-PK-1) shipped and 10 of 12 people kept the day's old picks until the next daily pick: only Homes whose
  places, kinds of pick or limit changed were re-picked, as only those were in what a pick depends on (its sig).
- Rule: how picks are scored is a number (PICKS_VERSION) in every person's sig, so bumping it makes every Home a change, picked through
  the changes queue one person a run, as any change is. Bump it with any change to scoring, choosing or candidates. Set to 2 on 8 Dec,
  so the next deploy re-picks everyone once, those still on picks from before the redesign among them; 3 on 9 Dec (D-PK-4); 4 on
  11 Dec (D-PK-7); 5 on 17 Dec (D-PK-8); 9 on 25 Dec (D-PK-13, D-PK-14, D-PK-15); 10 on 25 Dec (D-PK-13 and D-PK-15 amended).
- Code: `src/data.ts` (PICKS_VERSION), `worker/foryou.ts` (placesOf)

### D-PK-2 The owner's answers to the picks design
- Decided: 8 Dec, by the owner; (4) replaced on 9 Dec, by the owner (D-PK-4).
- Amended 18 Dec (D-PK-10): (4) each place goes down the order of kinds, three of a kind at most still; (5) the order says which
  kind comes first, never a weight, and starts with what has its moment; (3) a quiet day's rows come from the Top 10 and New to
  stream, now good enough by being timely, with no floor rule.
- Rule: (1) five pick places, two right after Watchlist, then one each after Trending Shows, the Genres folders and Top Rated Shows;
  the hub's Home gets the fifth (migration 0080), people's own Homes keep their places where they are; a place shows only a pick that
  clears the bar. (2) Big releases are shown to everyone; with nothing of theirs in them they score lower (since 9 Dec, timely 20 at
  most: D-PK-4). (3) At least one row on a quiet day: the best Top 10 where they watch or New to stream; the popular stand-ins go.
  (4) Each place takes the best row left, at most three of a kind (as the day's options keep): no rule on which kind sits next to
  which, and no two-of-a-kind cap. Decided 9 Dec, replacing "never two of a kind side by side" and two of a kind at most: whatever a
  sound formula produces stands, so the formula is what gets fixed (D-PK-4). (5) One
  list of kinds whose order is a weight: movie series, big release, Because, Pick back up, Remembering, More with an actor (new),
  director, season, New to stream, Top 10, their genres, something different (someone in the news last, off until asked for). Also:
  a Before row stays about a week after the release (since 9 Dec, over on day 17, when it is no longer timely, or once they have
  seen the new film: D-PK-4); a director's row is "Denis Villeneuve, director of Dune", the name shortened to
  the surname before "director of" is dropped, at 40 characters; every pick shows its reason.
- Code: `src/data.ts` (PICK_ORDER, defaultRows, directorRow), `worker/foryou.ts`

### D-PK-4 The picks formula, vetted
- Decided: 9 Dec, by the owner (L-PK-06; placement kept simple: each place the best, whatever a sound formula produces).
- Rule: (1) the bar (40, with A or T at 15) is checked on the score before F: F only orders, it never takes a row off Home; (2) F for
  every row, timely or not; (3) no two-of-a-kind cap and no rule on which kind sits next to which: each place takes the best left,
  three of a kind at most (what the day's options keep); (4) a release with nothing of theirs (A 0) is timely 20 at most: still over
  the bar for everyone in its weeks (K 22 + 20 + Q), never above a row of their own the way a film watched this week is; (5) a Before
  row is over for them once its T reaches 0, day 17 after its day where they watch (not 21); (6) and once they have seen the new film
  itself, anywhere the hub counts it as seen; (7) the score picks, no cap upstream pre-empts it: the series of each of their four
  newest films is a candidate (no more "two a day, the newest first"), and a candidate that would make an empty row (a series with
  nothing left to show) is none at all, as an empty row is never shown. The four are the calls already made for their newest films;
  a run short of calls asks the newest first, which are also the likeliest to score most (A by how recent). PICKS_VERSION 3 re-picks
  everyone once (D-PK-3).
- Measured: the same replay, steady watching, the six with watching of their own. Fortnight to 25 Dec: own row first 58 to 91 of 102
  days; place-days lost to a row with nothing of theirs 85 to 20; places filled 485 to 493 of 493. A normal week (no releases, no
  season): filled 127 to 168 of 203. The other six unchanged. (6) and (7) are outside what the replay models.
- Not now: a Top 10 or New to stream with a title on their watchlist counting for more. Partial plays: D-PK-5.
- Code: `src/data.ts` (clears, TIMELY, NOT_THEIRS, PER_KIND, arrange, PICKS_VERSION), `worker/foryou.ts` (choose, goingFrom, candidates),
  `src/settings.tsx` (ForYouEditor)

### D-PK-5 Partial plays seed picks
- Decided: 9 Dec, by the owner (L-PK-06: someone halfway through a film or a series of films had nothing of theirs picked, as a play
  under 90% was neither watched nor a download).
- Rule: a film or an episode played here to 25% of its length or more and not finished seeds picks as watched (Because you watched,
  More from a series, More with an actor, a director, their genres), its A counting for less the less they saw: r times half at 25%,
  rising to all of it at 80% (where it is finished, since 11 Dec: D-MK-1; 90% before). Under 25% it is a peek and counts for nothing. A title they watched or downloaded
  stays that; a show watched too little to seed, with an episode played part of since, seeds by how far that went. It is watched
  nowhere else: not in Recently Watched, what they have seen, Up Next, Pick back up, Recommended or a tracker. The reason says "watched
  part of". Plays here alone: Trakt's and MDBList's paused progress is not read.
- Code: `worker/rows.ts` (partlyOf, interestOf, HERE), `src/data.ts` (PARTLY, partOf, reasonOf), `worker/foryou.ts` (gathered,
  seeding, candidates), `src/home.tsx` (whyOf)

### D-PK-6 A finished watch re-runs the daily rule
- Decided: 11 Dec, by the owner ("why bottom? why special rules for separate rows? isn't it just a simple formula?").
- Reason: until then a finish re-picked only the lowest place not kept, with what it held counted as shown once more (5 off), and
  every other place stayed. A second rule beside the daily one: a new row that outscored the second place still went to the bottom,
  and a candidate under every row on Home could still take the bottom place.
- Rule: a finish fills every place not kept again by the daily pick's own rule (D-PK-1, D-PK-4: each place the best left, three of
  a kind at most, kept places as they are), over the day's pool as kept (the places' picks, then the options) and the finish's own
  candidates. Only the kinds a watched title seeds are worked out again (Because you watched, a film's series, a director, an
  actor), as of when the day's pool was worked out (Pool `time`), so a row the finish did not touch scores as it did that morning
  and keeps its order; a candidate found again stands for its own key's in the pool (what the finish changed of it counts). The
  rest (Top 10, New to stream, the season, what is going on, their genres, Something different, Pick back up) is the day's pool
  as it was until the next daily pick. Without a day's pool for the day their places were last filled for, the whole pool is worked
  out again, as the daily pick does. What leaves their Home counts as lately picked. Unchanged: 3 a day at most, each of the last 30
  titles once, nothing with every place kept.
- Cost against the rule before: the run no longer reads a Top 10 chart, New to stream, the season, what is going on, the genres'
  searches or Up Next and the show lookups of Pick back up; one more read (the day's pool). More of Home can move: a new row placed
  third moves the third to fifth down one place (three places change, not one), and a row swapped in from the options without
  Keep goes back where the rule puts it, as at the daily pick. One that scores under every row on Home changes nothing (before, it
  could take the bottom place). A place with nothing good enough is filled when the finish brings something that is (before, a
  finish passed over a place with nothing, so a Home with nothing picked stayed empty until the next daily pick).
- Code: `worker/foryou.ts` (again, choose, gathered, stayOf, FINISHED), `src/graph.ts` (picks, finished: remakes all),
  `src/home.tsx` (againOf)

### D-PK-7 Picked once a day, time parts roll; a finish picked for at once; a fresh watch is timely
- Decided: 11 Dec, by the owner ("right after you finish something you're back on Home deciding what next: that's the headspace";
  "bottom of the home screen is ehhh"; "be true to the order"); the rolling rule and two rows a title the same day.
- Reason: after D-PK-6 a finish was worked out by the next run of the cron (every 5 minutes) and its setups saved in the run after,
  so the new rows reached the apps 5 to 10 minutes later, when the person had usually chosen already. A row from what they had just
  finished scored as any row of theirs from that week (Because about 60): under the day's leaders (Before rows of films on their
  watchlist, 77 to 88), so it went third or lower. And a day's order was true only at the moment it was picked: T (a release coming
  nearer, a death receding, the season's heart) moved through the day and nothing laid it out again before the next day's pick.
- Rule: (1) Picked once a day, time parts roll. The day's candidates and their parts K, A, Q and F are found once a day (and at a
  finish, for what it seeds). T is worked out from what each pick says of itself (data.ts, timelyAt) for the time the day is laid
  out: a release by its day where they watch, someone remembered by the days since, someone in the news by the days since first in
  it, the season by its heart, a fresh watch by the hours since; a Top 10 and New to stream as they are. Each layout also works out
  the first hour on, before the next day's pick, at which the same pool with T rolled on fills the places otherwise, and keeps it
  with the pool (`roll`); the cron lays the day out again then, from the day's pool alone (nothing asked of anyone), at most once an
  hour, saving the setups only when the places change. Only those whose kept `roll` is due are looked at, read with their row: a day
  with nothing to move costs nothing. An option put in a place by hand stays until the next pick (no roll over it).
  (2) At once: the report that says a title was finished works the re-pick out in its own background work, the same narrow re-pick a
  run made (D-PK-6), and when what the apps see changed, saves the hub's setups there too, as the cron's resend would. The finish is
  the report's for 60 seconds (`held`); whatever it cannot do stays the cron's, as before: someone due for the day's pick or a change,
  no day's pool for today (the whole pool to work out, every kind's reads), a finish before the pick hour (their places are still the
  day before's), someone passed over lately, a hub resting after a failed save, a pick that took over 15 seconds (the save is left),
  and a request cut off at its limits (the finish stays due). Unchanged: 3 a day, a title once, nothing with every place kept.
  Watching together, a finish counted for the others in the session is theirs by the cron, as before.
  (3) A fresh watch is timely: T for a row a title they finished seeds (Because you watched, a film series, a director, an actor),
  from a title watched (not downloaded, saved or watched part of): 15 (1 + cos(pi h / 24)) h hours after the finish, 0 from a day
  on. 30 right after, as timely as a release on its day; 29.5 at 2 h, 25.6 at 6, 15 at 12, 4.4 at 18. These kinds have no other T,
  so nothing counts twice: A, worked out from the same time, is how much the title is about them and fades over a month (a day
  costs about a point of 35); T is whether now is its moment and is gone in a day. The bar (before F, A or T 15) holds as it was.
  (4) Two rows a title: at most PER_TITLE (2) of the rows from one title they watched (its Because, its film series, its director,
  an actor in it: an actor's by the newest title of theirs the actor is in) are on their Home at once, a kept one counting; the
  third place goes to the next best row that clears the bar. One rule in the placing (data.ts, arrange), so the daily pick, a
  finish and a roll alike, and the site's own layout. Three of a kind holds as it was. PICKS_VERSION 4 re-picks everyone once (D-PK-3).
- Measured, on the local stand-ins (tests/aiom.test.mjs, the two finish tests): the report's own background work had her picks
  written 0.40 s after the stop report and her setup saved with the new row 0.42 s after it, with no run of the cron. The cron's way
  took 0.18 s for the run that re-picks and 0.19 s for the run that saves, but each waits for its run: the next one (every 5
  minutes, so 0 to 5 minutes) and then the one after (5 more): 5 to 10 minutes from the finish to the apps' setups, about 7.5 on
  average. Not measured: the request's CPU time (the local runtime counts none); the work is the cron's own narrow re-pick and save,
  and anything cut off falls back to the cron.
- Measured, the roll, on the logged days of 8 and 9 Dec (pick_days, the 12 people with places, the default order, offline): 2 and 1
  people a day would have had their day laid out again, 5 and 3 layouts that moved places in all (Before rows coming nearer, and
  rows from titles finished that day fading); 10 and 11 people nothing, and nothing looked at for them. The cap of two a title is not
  in that count (the log keeps no seeds).
- The score, the owner's day of 8 Dec (two Befores of films on the watchlist lead at 87.7 and 87, then Because 53.5, Pick back up
  47.8, Christmas 43.1, a director 40.2), with Because you watched a film finished t hours earlier (A 35 by how recent, Q 5.1): 0 h
  90.1, place 1; 2 h 89.5, place 1; 6 h 85.4, place 3; 12 h 74.5, place 3; 24 h 59.0, place 3 (where it sits with no T). Its More
  from row, when the film is of a series, 91.7 right after (place 1, the Because second); its director's row (80.6) would be third
  of the title, so that place goes to the day's next best (Because 53.5).
- What is still the apps' own: when an app reads Home again. The hub's part ends when the setup is saved and the refresher, if the
  manager set one, is called (Nuvio: the refresher makes one run a minute, L-RF-02). Odin asks for its libraries as it opens and
  refreshes Home now and then while open (L-CO-01, L-PL-05); nothing is known of when Strand reads Home again.
- Code: `worker/foryou.ts` (finished, pickNow, again, roll, choose, nextPick, sendNow, sendOne, goingFrom: why.since, candidates:
  from), `src/data.ts` (TIMELY.finished, timelyAt, overAt, SEASONS, SEEDED, PER_TITLE, titleOf, arrange, PICKS_VERSION),
  `worker/graph.ts` (Where: when, later), `worker/front.ts` (note: pickNow), `src/graph.ts` (picks: waits)
- Amended 18 Dec (D-PK-10): with the places going down the order, the rows from a title finished in the last half day (T 15 or
  more) go first by rule, rather than by outscoring the day's leaders.

### D-PK-8 Best of the year: a kind of its own in the year's last weeks
- Decided: 17 Dec, by the owner (a "Best of 2026" kind of pick, to be live for the year's end).
- Rule: from 15 to 31 Dec each year (YEAR_END), kind `year` offers two rows the hub fills, "Best films of 2026" and "Best shows of
  2026": that year's best rated on TMDB (films first out that year and out to stream or buy at home by today, 300 votes or more; shows
  first aired that year by today, 100 or more, no news, reality or talk), less what they have seen, under a limit only what is rated
  for it. TMDB is asked for what is rated 7 or more, most voted first, three pages, and the hub ranks it by weighted rating, the IMDb
  Top 250 formula: wr = v/(v+m)·R + m/(v+m)·C, C 6.8, m 2000 for films and 600 for shows (YEAR_MEAN, YEAR_WEIGHT). Why: by average
  alone the first version's search put titles few people rated on top. Checked read only against TMDB on 17 Dec with a test hub's key:
  fan-voted anime, cartoons and K-dramas of 100 to 400 votes led the shows, and a direct-to-video film the films. Weighted, the films
  lead with the year's widely seen and well-liked releases, and so do the shows. T 24 on the 15th, rising evenly to 30 on the 31st, 0 outside, so it rolls off Home as the year ends. A 15
  by the share of its first ten in the three genres they watch most (the genres row's signal), and 10 with a title on their watchlist.
  On for everyone, right after Seasonal: K 10, and every kind above it 2 more (26 to 0). With nothing of theirs in it (A 0) it clears
  the bar from about the 18th (10 + T + Q about 5), from the first day with half of it in their genres, and stays under a row from a
  film they watched that week. Outside its weeks the day's pool says `later` and Kinds of pick "Back from 15 December". A whole order
  kept before 13 Dec (forYouOrder), or sent by a page loaded before then, is read without kinds added since (wholeAsPlaces), so the
  new kind follows the order above and is never "changed" at a level that did not place it. PICKS_VERSION 5 re-picks everyone once
  (D-PK-3).
- Not measured: how often it fills a place; the log (pick_days) keeps its candidates from its first day.
- Code: `src/data.ts` (FOR_YOU_KINDS, YEAR_END, yearOf, YEAR_LEAST, YEAR_MEAN, YEAR_WEIGHT, yearRating, YEAR_BACK, TIMELY.year, ABOUT_THEM.year, timelyAt, reasonOf, wholeAsPlaces,
  PICKS_VERSION), `worker/foryou.ts` (yearSearch, yearRanked, YEAR_PAGES, candidates, goingHere), `worker/api.ts` (placesOf), `src/settings.tsx` (ABOUT,
  noneOf), `src/home.tsx` (whyOf, noneOf), `tests/api.test.mjs`, `tests/aiom.test.mjs`
### D-PK-9 Today: the day's candidates in the order rows were filled, each passed over saying why
- Decided: 17 Dec, by the owner, after an evaluation: on a person's page, a Today list above Kinds of pick; no scores, no history of
  past days, no "one place higher" hints.
- Reason: Kinds of pick said what each kind would give, one line a kind, and never what the day held as a whole, nor why a good
  candidate was not on Home. The answer was in the picker's rules (the bar, three of a kind, two a title, one a series), which the
  site already ran to lay the day out by an order being edited.
- Rule: one list, from the same arrange the picker uses (data.ts, todayOf), on what the page has (ForYouDetail: places and options
  with their parts). The rows first in Home order (a kept one at its place, and their year in review where it holds one: held as
  stayOf holds it, never scored), then a line where the rows end, then every other
  candidate best first. arrange says why it passed each over (`passed`: under the bar, a fourth of a kind, a third of a title, a
  series taken, with the picks that took it) and which row was a quiet day's (`floor`); it places exactly as before. A Before row's
  and a More from row's series is read from their keys where a pick has no `serve` (the site's), which every such pick has on the
  Worker, so nothing about the picking changed (PICKS_VERSION stays). Each kind on Kinds of pick says only where its best landed.
  Nothing new is asked of the Worker or kept.
- Code: `src/data.ts` (arrange: passed, floor; todayOf; seriesOf), `src/settings.tsx` (Today, ForYouEditor), `tests/api.test.mjs`,
  `tests/browser.mjs`
- Retired 18 Dec (D-PK-10): the day is said once, kind by kind, in Kinds of pick; `passed` stays, for why a kind has no row.

### D-PK-10 The hub judges, the order decides: daily rows go down Kinds of pick
- Decided: 18 Dec, by the owner ("i'm not a terribly big fan of the today/picks ... make it more intuitive"; dragged Your genres to
  the top and "i have no idea what is happening"; "is there a coherent story to all this?"; then "yes" to the evaluation, and the
  rest left to the evaluation: "if you determine x to be the right approach, do it").
- Reason: the order was a weight of 0 to 26 points in a score where a pick's own reasons were worth up to 70, so dragging a kind
  changed little that could be seen; the day was said twice, in two orders (Today, then Kinds of pick), and neither said what a kind
  had found. A replay of the 108 days logged from 9 to 17 Dec (pick_days, every person on the owner's hub) under each rule: the old
  one filled 429 rows from 2.6 kinds a day; one each a round filled 492 from 4.3, but sent a person's second and third Because to
  New to stream and a Top 10 below them in their own order; down the order filled 492 from about 3, both watchlist releases of a
  busy week where Before a big release leads, and her own ideas before the charts. With the order out of the bar, a sum bar could not
  be kept: Your genres and Something different (A 15 and Q 6 at most) cleared once in 108 days and never, wherever they were put;
  and Q is no measure across kinds (a series row has 2 to 5 films, Q about 2.4; a genre row 20, Q about 5.5).
- Rule: two questions, each with one answer. Worth a row: a reason of its own, about them or timely (A or T 15 or more), and for a
  kind from what is going on, its moment not over (T over 0): data.ts, clears; never K, Q or F. Which comes first: the order. The
  places, in Home order, go first to the rows from a title finished in the last half day (D-PK-7: the headspace after a finish),
  then down the order of kinds, each kind's best first, three of a kind and two of a title at most as before (D-PK-2), and one shown
  on each of the last three days after every other (STALE), so no row holds its place for weeks (arrange). A Top 10 and New to
  stream are timely by being this week's, so a quiet day's rows come from them where they are on (the floor of D-PK-2 (3) needs no
  rule of its own). The order a hub starts with puts what has its moment first, so it is there while it lasts: Before a big release,
  Remembering someone, Because you watched, More from a movie series, Pick back up, Seasonal, Best of the year, More with an actor,
  More from a director, New to stream, Top 10, Your genres, Something different, Someone in the news (D-PK-2 (5) had the series
  first, when the order only weighed). Saved orders keep their meaning (on the owner's hub, one person's Your genres first). On a
  person's page, Kinds of pick is the day itself: each kind's line says what it found ("Your genres · Drama", "Before a big release ·
  Dune: Part Three"), the rows it holds (each named where it holds two or more), or why it has none ("No row left today", "Like a
  row above", "Not strong enough today", or why it has nothing); the lead says the rule in a line; a line above says when their year
  in review holds Row 1. Today (D-PK-9) is retired: the day is said once. PICKS_VERSION 6 re-picks everyone once.
- Measured after: the same replay, the default order recomputed: Row 1 a release on 90 of 108 days of that week, Because about Row
  2. Your genres and Something different now give rows wherever they are put high.
- Code: `src/data.ts` (clears, arrange, STALE, FOR_YOU_KINDS, PICKS_VERSION; todayOf gone), `src/settings.tsx` (ForYouEditor,
  KindLine, giveOf; Today gone), `src/styles.css`, `worker/foryou.ts`, `tests/api.test.mjs`, `tests/browser.mjs`, `docs/daily-rows.md`,
  `docs/dev/rows.md`, `docs/dev/flows.md` (the replays were run outside the repo, on the logged days).
- Amended 20 Dec (D-PK-12): one narrow exception to the order: a Before row with nothing of theirs never takes the first place
  while a row of their own is on their Home; it goes just after the first.

## A year in review


### D-PK-11 One big release that isn't theirs at a time
- Decided: 20 Dec, by the owner (the 18 Dec proposal; "do the hard work" on picks, understanding why each rule is as it is first).
- Reason: since D-PK-10 the order decides and Before a big release starts it, and a release with nothing of theirs is timely by
  being big alone (NOT_THEIRS, T 20: D-PK-2 (2), D-PK-4 (4)), so every big release in its weeks was worth a row on every Home and three
  of them filled the first three rows. Prod's logged day of 19 Dec (13 Homes): 30 Before rows in places, 26 of them with nothing of
  theirs (A 0); one release on all 13 Homes, another on 9, a third on 8; 6 Homes led with three such rows and several held no row of
  their own at all. Only one Home's Before rows were theirs (on their watchlist).
- Rule: a Before row with nothing of theirs (A 0: notMine) is one row at a time on a Home (NOT_MINE, 1), the best of them as the
  kind orders its own (its score, so one shown three days running gives way); the others are passed over ('release'), said on the
  Kinds of pick line as "One at a time when none is about you" where the kind holds no row. A Before row of theirs (their watchlist,
  a series they watch: A over 0) is any pick of its kind: three of a kind, two of a title, as before. Big releases are still shown
  to everyone (D-PK-2 (2)): one. In arrange, the one placing rule, so the daily pick, a finish, a roll and the site's layout agree;
  a kept one counts. PICKS_VERSION 7 re-picks everyone once (D-PK-3).
- Measured, a replay of every logged day (pick_days, 8 to 19 Dec, 145 Homes, offline with the repo's arrange; the rule before
  reproduces 22 of the 25 logged layouts since 18 Dec, the rest moved later that day): Before rows with nothing of theirs in places
  173 to 101 (19 Dec: 25 to 12; 18 Dec: 20 to 8); Before rows of theirs 22 to 22; Homes with a row of their own in the first three
  71 to 78 (18 Dec: 4 to 8 of 12; 19 Dec: 6 to 8 of 13); places filled 672 to 672. Homes led by a release with nothing of theirs: 50
  to 50, as the order puts Before first (D-PK-10); whether one that isn't theirs should lead is the order's question, not this rule's.
- Code: `src/data.ts` (NOT_MINE, notMine, arrange, Passed 'release', PICKS_VERSION), `src/settings.tsx` (ForYouEditor, the line's
  reason), `tests/api.test.mjs`, `docs/daily-rows.md`, `docs/dev/rows.md` (the replay was run outside the repo, on the logged days).
- Amended 20 Dec (D-PK-12): whether the one that isn't theirs should lead is answered: not while a row of their own is on Home.

### D-PK-12 A big release that isn't theirs never leads a Home with a row of their own
- Decided: 20 Dec, by the owner (the question D-PK-11 left to the order: whether a release with nothing of theirs should lead).
- Reason: the order a hub starts with puts Before a big release first, so a release is there while its moment lasts (D-PK-10), and
  since D-PK-11 one with nothing of theirs is one row at a time. That one still led: timely by being big alone (NOT_THEIRS, T 20),
  it took Row 1 above a row from their own watching, the first row anyone sees and the one Home is judged by. The order is right for
  what it was made for (a release of theirs, on their watchlist or of a series they watch, leads while it is days away); a release
  everyone is shown is not about them, so it is the wrong thing to open with when there is something that is. A replay, read only,
  of the 145 Homes logged from 8 to 19 Dec (pick_days, offline, with D-PK-11's rule): 50 were led by a release with nothing of
  theirs (Avengers: Doomsday on 22, Jumanji on 15, Dune: Part Three on 13).
- Rule: D-PK-10 holds (the order decides which comes first), with one narrow exception, last in arrange (step 5): where the first
  place would hold a Before row with nothing of theirs (notMine, A 0) and a row of their own is on their Home (theirOwn: a kind from
  what they watch, one FOR_YOU_KINDS does not mark `now`; a Before row of theirs, A over 0; their year in review; a kept one
  counts), the release goes just after the first such row, and the rows between move up one. It moves down, never off Home. A row
  from what is going on (Remembering someone, Seasonal, Best of the year, New to stream, a Top 10, Someone in the news) is not
  their own, whatever its A, nor is a Popular titles row kept from before 8 Dec. Unchanged: a kept pick in the first place stays,
  whatever it is; with no row of their own on Home (none, or none with a place left) the release leads as the order says; a Before
  row of theirs is any pick of its kind and leads by the order; everything below is as the order lays it out. In arrange, the one
  placing rule, so the daily pick, a finish, a roll and the site's layout agree. Kinds of pick's lead says it in a line ("A big
  release that isn’t about you comes after the first row that is."). PICKS_VERSION 8 re-picks everyone once (D-PK-3), as every
  change to where picks are placed has (4 to 7); the next daily pick would have reached everyone within a day, the bump makes it
  the next run's.
- Measured, the same replay with the rule: of the 50 Homes led by such a release, 27 change: a row of their own takes Row 1 (a
  Because you watched row, A median 30) and the release lands in Row 2 on 26 of them; 23 are unchanged, with no row of
  their own on Home. In the order a hub starts with only Remembering someone sits between the two, so a remembrance placed that day
  is the one row that moves up above their own.
- Edges, by the rule as written: a row of their own shown three days running (STALE, after every other) now opens Home ahead of the
  release where it is their only one; a kept row of their own further down counts, and the picks above it move up one past it, so
  the release is just after it; with every place after that kept row kept too, the release takes the last place not kept above it,
  and stays first where that is the first place.
- Code: `src/data.ts` (theirOwn, arrange, PICKS_VERSION), `src/settings.tsx` (ForYouEditor, the lead), `tests/api.test.mjs`,
  `tests/browser.mjs`, `docs/daily-rows.md`, `docs/dev/rows.md`, `docs/dev/features.md` (the replay was run outside the repo, on the
  logged days).
### D-PK-13 A show they drop stops seeding at once; one they had finished still seeds
- Decided: 25 Dec, by the owner, the rule and its edge both (after a review of outside row-quality reports, the defect verified in
  the code first). The edge was proposed by Claude as a show dropped within a day after its last episode was finished, then amended
  by the owner to a show they had finished, with no time window.
- Reason: a show dropped on Trakt was already left out of what seeds the day’s candidates (candidates, `unhidden`) and Recommended,
  but the day’s pool is used again all day (a finish, a roll: dayOf, stayOf), and that path left out only titles left out for good
  (`never`). Seen on prod in the week before 25 Dec, one person: a show they finished, dropped at 19:44, the dropped list read again
  at 19:55, and the layout at 20:39 still placed its Because row first. Nothing laid the day out again for a drop either, so a row from a
  dropped show could hold until the next day’s pick. A drop on Trakt means “stop showing me this show”: it takes the show out of Up
  Next, their progress and their calendar, a statement about its future rather than a rating of it. Watching a show to the end is
  the strongest sign of taste there is. The same prod case shows it: that person pressed Drop in an app (Strand on a Mac, which sends
  it to Trakt as a drop) 5 seconds after a play ended, having watched all 10 episodes over two days, which reads as done with the
  show rather than disliking it.
- Rule: a show they dropped or hid from their progress on Trakt (rows.ts, hiddenOf) seeds nothing from then on, wherever a title left
  out for good seeds nothing: the day’s candidates (all their kinds, not only Because and Pick back up), Recommended’s seeds, and every
  layout of the day’s pool (stoppedOf: the places, a kept pick, the options). The one exception: a show they had finished, as the
  layout runs (the furthest episode of it they finished is TMDB’s last aired, `last`), still seeds, however long ago they finished it.
  Dropped partway, or with the finish not known, it stops. A Because row from a show keeps the furthest episode of it they had
  finished (`finished`), so a layout can tell with no read of their watching; the show is looked up (TMDB, kept a day or more) only
  when it is dropped and they had finished an episode of it, so a drop costs a call only then (a roll, DROP_CALLS 2 at most). A show
  newly in the list (a re-read that finds one not there before) has their day laid out again on the next run of the cron (relayout:
  the day’s `roll` set to now), as a finish does, over an option put in a place by hand too. Pick back up and a Because from their
  watchlist still leave out every hidden show, finished or not. Who hears of a drop is unchanged: an app’s drop marks the list to be
  read again (front.ts), and so does Trakt’s activity (sync.ts).
- Not measured: how often a dropped show is one they had finished; the replay of pick_days cannot model this (the log keeps no
  hidden lists). PICKS_VERSION 9 re-picked everyone once (D-PK-3), and 10 again with the edge amended.
- Code: `worker/foryou.ts` (stopsSeeding, isDone, undropped, stoppedOf, stillSeeds, stayOf, dayOf, roll, relayout, candidates,
  gather), `worker/rows.ts` (hiddenOf, hiddenShows, hiddenIn), `worker/recs.ts`, `src/data.ts` (PICKS_VERSION),
  `tests/aiom.test.mjs`, `docs/daily-rows.md`, `docs/dev/rows.md`, `docs/dev/features.md`

### D-PK-14 A director's row is their films as director, under a content limit too
- Decided: 25 Dec, by the owner (the same review).
- Reason: under a content limit More from a director was a TMDB search AIOMetadata ran (`with_crew`), and TMDB's search matches anyone
  who worked on a film, whatever the job: a producer's or a writer's films came in under the director's name. Without a limit the hub
  already served their credits as director alone (directed).
- Rule: the director's row is always the hub's to fill (`foryou_crew_<person>`): their credits with job Director, out and voted on 50
  times or more, the most popular first, less what they have seen; under a limit, only titles rated for it count towards the row
  being worth showing (`fit`, as More with an actor and a series), and the row as served is filtered by the limit as every row the hub
  serves is (rows.ts, the one way out). A title not rated yet is noted for the ratings step, so the row can come a day later. No
  search is asked for it.
- Code: `worker/foryou.ts` (SEARCHES, suggest, asks), `docs/dev/rows.md`, `tests/aiom.test.mjs`

### D-PK-15 New to stream is what came out to watch at home: digital or disc
- Decided: 25 Dec, by the owner, amending the same day’s rule of digital releases alone ("if it’s on Blu-ray it’s out to watch
  here").
- Reason: a film out on disc is out to watch through the hub, as its stream sources find disc releases, so a disc release is as new
  to watch as a digital one. Asking for digital alone left out films people here can already watch.
- Rule: New to stream asks TMDB for release types 4 and 5, digital or disc (HOME_RELEASE), in their country, in the last month. Best
  of the year asks for the same.
- Code: `worker/foryou.ts` (SEARCHES, HOME_RELEASE), `src/data.ts` (PICKS_VERSION 10), `docs/dev/rows.md`, `docs/daily-rows.md`,
  `docs/dev/features.md`, `tests/aiom.test.mjs`

### D-PK-16 Someone who watches only shows still gets films in Recommended Movies, chosen from the shows they watch
- Decided: 25 Dec, by the owner ("Yes" to films for people who only watch shows).
- Reason: Recommended Movies is TMDB's recommendations for each title someone watched, and TMDB recommends only shows for a show. On
  the live hub three people had only shows to go on (a Korean drama for one, cartoons for two children on Kids), and each kept row had
  a full list of shows and no film at all; nothing else fills it without Trakt. Hand-checked on the live hub's data first (25 Dec,
  the step run read-only for each of them): Korean action films for the first (Snowpiercer, Kill Boksoon, The Admiral), Pixar and
  DreamWorks for the children (Toy Story, Up, Shrek, Megamind), each passing Kids where rated.
- Rule: when the films from the films they watched come to fewer than a first page (FEW, 20: rows.ts PAGE), the shows among the same
  seeds (the same `seeding` and dropped rules) fill the row after them, to the row's 60. For each show, one TMDB film search
  (discover/movie): its first origin country, its language, every one of its genres that films have too (TMDB's comma: all of them),
  the most voted first, voted on 200 times or more (KIN_VOTES). A show genre of two words counts as the first it names (Action &
  Adventure: Action; Sci-Fi & Fantasy: Science Fiction; War & Politics: War), Kids as Family, News, Reality, Soap and Talk as
  nothing. Less what they have seen or have on a watchlist, blended across the shows as the rest is (mix.ts, blended), under their
  content limit as every Recommended title is. Measured on the live hub's shows: any one of a cartoon's genres (TMDB's pipe) brought
  Deadpool and Pulp Fiction to its first page, all of them Toy Story and Shrek; TMDB takes one or the other in an ask (a mixed
  "28|12,18" answers as "28,18"); under 200 votes, a cartoon's page took films of 103 and 131 votes. The search is the same for
  everyone who watches the show (its genres in order of their ids), so its answer is kept per hub a week (the `kin` shape); a show's
  own answer keeps its country and language for it (`o`, `l`; one kept before has none for the day it is kept, and asks nothing
  then). It costs one call a show, and only on a run whose films fall short; one left for want of calls is asked on the run ten
  minutes on. Recommended is not a pick, so PICKS_VERSION stays.
- Code: `worker/kin.ts`, `worker/recs.ts` (FEW, recommend), `worker/foryou.ts` (Show, show, the `kin` shape, akin), `tests/aiom.test.mjs`,
  `docs/watching.md`, `docs/dev/rows.md`, `docs/dev/features.md`

### D-YR-1 Your year lives where people are: their page, their first daily row, one notification; honest about history before the hub
- Decided: 17 Dec, by the owner (a year in review for each person, live before 26 Dec). Amended the same day, by the owner: no row the
  hub places by itself, as a row appearing uninvited at a spot on Home breaks how Home is arranged (the manager and the person arrange
  rows; nothing materialises); the year fills the first daily row place instead, held there, and the other places are picked as usual.
- Reason: a year view is worth most in the apps people already open, beside what they watch, not only on a page they have to find. The
  daily row places are already the hub's to fill, a new title each day, so the year takes one for a fortnight without moving anything
  anyone arranged. The hub's own record (sittings, watching together, downloads) only begins on 17 Nov 2026 (migrations/0023), so
  without Trakt a whole year cannot be told, and calling six weeks "your year" would be untrue.
- Rule: worked out in the background from 19 Dec to 31 Jan, one person a run, once a day each, and once more after the year ends, then
  kept as it was until the end of January (worker/forget.ts). With Trakt connected to the hub: their Trakt history from 1 January,
  two pages of 100 a run with each play's length, between moments fixed when the read began, kept short and topped up afterwards,
  never read on page load; a Trakt play the hub saw finished too (the same title, season and episode, within 12 hours) counts once, as
  the hub's, which knows how long it really ran and who it was with. Without Trakt: since they joined ("Since you joined in November"),
  or since 17 Nov 2026 where they joined before the record began, and only the lines there is something behind. Every key is the hub's
  and the person's (`years`, migrations/0098); disconnecting Trakt lets go of what was read of it and the year is worked out again
  from the hub's own record.
  Shown on Activity from 26 Dec to 31 Jan ("Your 2026"; "Their 2026" to the manager); never to another member. Its ten titles (hours
  watched, a film seen to the end and again, a binge, coming back) fill the first daily row place that holds no kept pick, from the
  daily pick of 26 Dec to that of 10 Jan, held as a kept pick (never scored), for a real year only: 10 hours or more, or 10 different
  titles or more. No daily row place, no row. Its sheet takes it off Home (as a title left out for good: it can come back). One
  notification, "Your 2026 Is Ready", the first fact of their year as its line, on 26 Dec from 7 PM to midnight in the hub's time
  (its manager's browser's time zone, as the page reports it: never the request's place, wrong behind a VPN; UTC while none is known), once, for a real year, to devices with Your year in review on.
  Its words: plain, one fact a line, they/them, no blame.
- Code: `worker/year.ts`, `worker/foryou.ts`, `worker/native.ts`, `worker/rows.ts`, `worker/api.ts`, `worker/steps.ts`, `worker/forget.ts`,
  `worker/trakt.ts`, `src/data.ts`, `src/year.tsx`, `src/home.tsx`, `src/pages.tsx`, `migrations/0098_years.sql`, `tests/api.test.mjs`
- Home: [features.md](features.md), Your year; [watching.md](../watching.md), Your year; [PRIVACY.md](../../PRIVACY.md), What a hub keeps.

## Recommending rows

### D-RC-1 Every hub notes what each Home showed and which row led to each new title started
- Decided: 26 Dec, by the owner (after the room's review of how rows are recommended and a replay of 86 starts on prod: yes to the
  measuring, on prod, always on; the new recommender itself stays a trial off prod). It changes nothing anyone sees, so it has no
  switch.
- Reason: nothing measured which rows lead to watching, so no ranker could learn from real starts, nor tell a title found on purpose
  from one a row offered. In the replay of 12 to 25 Dec,
  48 of 86 new titles started were in no row at all, and several were titles passing from one person to the next: one show was
  started by four people in a fortnight. That spread is the signal most worth measuring, and today's rows have no way to see it.
- Rule: the front door notes, behind the answer, each row an app lists through someone's own setup (the row's library id, its first
  20 titles once a day, when first and last, how many loads, how far down), each title page it opens, and every other way to a
  title it hears (worker/shown.ts, wayOf): a search (the app's `/Items?searchTerm=` or `/Search/Hints`, whether the hub's own search
  or their server answers it), Continue Watching and Next Up, a title's More like this, a person's page, a genre's or a studio's. One
  screen and row is written at most every 30 minutes (a search's each answer is its own), the loads between counted in memory; a running copy writes at most 6,000 a day
  (the room's budget was 12,000 for the whole of it). Each night, one hub every ten minutes beside the run's own work, the day before is worked out (worker/credits.ts):
  each start of a title the person had never sat down to gets how they got to it, by what listed it last that day or the one
  before (`row`, `search`, `continue`, `similar`, `person`, `browse`, or `unknown` when the hub heard nothing list it; a search in
  the half hour before comes first), whether its page was opened in the half hour before, and whether a recommender could have
  offered it (`scored`: not a search, found on purpose, nor a continuation, carried on with; told by the owner, 26 Dec, after the
  replay found back-catalogue re-watches nobody could guess); with the row's kind (a daily pick's, one of the rows the hub serves, one
  named in data.ts, or other), its place in the row, every row that listed it, and how many other people in the hub had sat down to
  it in the 14 days before. Each row's day for each person gets its loads, opens and starts. Kept: what was listed and opened 30
  days, credits 180, each row's daily totals 400 (worker/forget.ts); all of it by hub and person, gone with them and the hub, not in
  a backup. Hub, General, Background work shows the night's counts. Only what the hub hears: a search an app answers from its own
  memory, a title opened from another app or a link, and anything on a setup that is not their own AIOMetadata (streams only) is
  not seen, and such a start is `unknown`. From the apps' requests seen through the hub (players.md, Search): Strand searches by
  `/Users/{u}/Items`, Odin by `/Search/Hints` then `/Items`, Nuvio by `/Items`, so each is told as a search; Nuvio Web and Streamyfin
  were not seen searching, so theirs is untold until they are. Not yet measured on prod.
- Evidence: the replay (scripts/replay.mjs, on the trial's branch, recs2) from kept answers only: today's daily rows held 19% of the 86
  starts (10 of 16 of those one member's in-order run of a film series), Recommended 6%, the week's trending 6%, Trakt's
  recommendations none. Small numbers; measured, not proven.
- Code: `worker/shown.ts`, `worker/credits.ts`, `worker/front.ts`, `worker/native.ts` (rowCatalogs), `worker/steps.ts`,
  `worker/forget.ts`, `worker/backup.ts`, `worker/api.ts`, `src/pages.tsx`, `src/data.ts`, `migrations/0121_shown.sql`,
  `tests/api.test.mjs`, `tests/aiom.test.mjs`
- Home: [PRIVACY.md](../../PRIVACY.md), What a hub keeps.

### D-RC-2 Trending fills by where each person watches; each day's Home order and Home's share of starts are noted
- Decided: 29 Dec, by the owner, on the eval of making every row dynamic (29 Dec): "Should I
  start that first step on the test hub" → "Yes". Their notes on the eval: "the defaults have to be right without anyone's help":
  "Guiding light"; on 8 of 16 starts coming from search, "Imo only because we're not good enough yet"; the argument from one app's
  refresh was to be discarded ("If nuvio is the core of this argument, discard it"); and the measure that matters is the share of
  starts from Home against search. To the test hub first; no switch, as the test hub is its own deployment.
- Reason: a row that is the same for everyone in the world is the least right default for anyone in particular, and the hub
  already knew where each person plays and already read each country's streaming Top 10s for the daily picks. Search finding half
  of what gets watched says Home is not yet good enough; nothing counted that share day by day, nor kept which rows a Home was
  given, so no later change to the order could be judged.
- Rule (the owner's): Trending fills by each person's country, else the world's, named honestly; their country is where most of
  their plays came from over the last 30 days, else their devices', else none, and it changes only when that majority changes;
  nothing is reordered on Home; each country's row is made once a hub, from what is already fetched, with no new outside call, and
  keeps every stand-in. Each day's row order for each Home is noted, counts and places only. The headline is the share of new
  titles started from Home against search, by day and hub.
- Mine (the builder's choices, not the owner's rule):
  - Which rows: Trending Movies and Trending Shows, with no content limit, alone. Top Rated has no per-country ratings and best rated
    does not change by place; Popular is off by default, and the same charts would make it a copy of Trending. Under a limit, the
    charts carry no ratings, so the row would come up thin; there it stays TMDB's rated search.
  - The name: "Most watched movies in Nigeria", "Most watched shows in the world", without "this week": each file is each service's
    latest daily Top 10. A row someone renamed keeps their name (src/data.ts, placedTitle). Watched titles stay, as on a chart.
  - The blend: each title by Σ 1 ÷ (20 + its place) over the charts it is on, a title on several first; never a kids' chart.
  - One catalog a country (`trending_in_ng`, `trending_in_world`), so the name and what is listed always go together and serving
    needs no lookup; stand-ins in order: that country's Top 10s, the world's, Trakt's trending chart, TMDB's trending of the week.
  - The country is worked out each night beside the measuring (worker/where.ts), kept by hub and person, a tie keeping the one
    held. Downloads count as plays (someone who only downloads has a country too), and a month with nothing to go on keeps the one
    held. Until the night first works theirs out, Trending goes by the country their picks already use, their last play's or
    download's (of their latest 10 of each), so the two agree from the first minute (a first night of "the world" for everyone,
    while their picks named their country, was seen on the test hub, 30 Dec). The picks and ratings that went by the last play's
    country go by the same now (limit.ts, countryOf), so a place has one meaning.
  - The order note: written by the setups sync where it differs from the day's (native.ts, homeOrder), a daily row as its place and
    its pick's kind, a row with no pick or one that waits left out, a list of their own as `list`; the night carries the last to a
    day with none. Kept 400 days, beside each row's daily totals (the eval said 60; longer, so a year can be compared).
  - The headline counts: a hub's day of starts by how each was found (start_days); Background work shows the last 7 days' share
    from a Home row and from search. Continue Watching and Next Up are counted apart from Home.
- Known limits: a person's catalog id changes when their country does, so their apps see a new row then (once, after a change that
  takes a majority of 30 days). If a country's file is gone for over 4 days, its row is filled by the world's while keeping the
  country's name. The order note keeps the day's last order, not each one. It holds the rows sent to their setup (a My lists or
  Lists I liked row with no list is not sent, so not noted: seen on the test hub, 30 Dec); a row sent but empty for now (an empty
  Watchlist) is noted, though apps leave it out while empty: what apps listed is in `shown` (D-RC-1).
- Code: `worker/where.ts`, `worker/everyone.ts`, `worker/limit.ts`, `worker/foryou.ts`, `worker/native.ts`, `worker/credits.ts`,
  `worker/forget.ts`, `worker/backup.ts`, `worker/api.ts`, `src/data.ts`, `src/pages.tsx`, `migrations/0127_home_days.sql`,
  `tests/aiom.test.mjs`
- Home: [your-home.md](../your-home.md), Rows; [PRIVACY.md](../../PRIVACY.md), What a hub keeps.

### D-RC-3 Each person has a Where you watch setting, automatic until someone picks a country
- Decided: 30 Dec, by the owner. Asked "Should each person have a 'Where you watch' setting, defaulting to the country worked out
  from their plays, which you can set for anyone, and which only you can change for someone with age limits?", they answered
  "Yes". The reasoning they accepted: the worked-out country (D-RC-2) is right for most people with no setup ("the defaults have to
  be right without anyone's help"), and wrong for someone abroad who wants home's charts, someone on a VPN, or someone travelling.
- Rule (the owner's): one setting a person, "Where you watch", defaulting to the country worked out from their plays; the manager
  can set it for anyone; for someone with a content limit only the manager can change it.
- Mine (the builder's choices, not the owner's rule):
  - One country, one meaning: the setting, when set, is first in the one chain every reader goes through (worker/limit.ts,
    whereSql: chosen, then the country kept each night, then the last placed of their latest plays, then of their downloads, else
    the world), read by countryOf (the ratings chain of D-LM-1, the Top 10, New to stream and Before a big release picks, the
    Recommended rows' ratings, a Home's preview) and countriesOf (the Trending rows of D-RC-2 as the setups are sent and the site
    names them). Unset, the rest of the chain, as before. Automatic on their page is that rest of the chain.
  - Kept with the rest of the person (people.data `country`, a two-letter code), so it goes with them and the hub and comes back
    with a backup; no migration. A page save never changes it: it has its own route (worker/api.ts, setCountry), and the manager's
    save keeps it.
  - "A content limit" is the limit that applies to them, their own, their group's or the hub's (Kids or Teens). The member sees it
    read-only with the line "Set by the manager while you have a content limit: its age ratings go by where you watch, as do your
    daily Top 10 and New to stream rows." The hub refuses the member's own change as well.
  - A change is a change of their settings (graph.ts, `rows`): the setups are flagged and the page brings the apps in step at once,
    and the chosen country is part of what their picks depend on (foryou.ts, placesOf), so a pick, a change or Automatic again picks
    their daily rows anew at once. The night's worked-out country still changes nothing until the day's pick, as before.
  - The night still works out and keeps everyone's country (where.ts), as what Automatic offers; for someone with one chosen, its
    change is neither counted on Background work nor brings the setups in step.
  - Where: under You on their own page, beside the daily limit; under Settings, Watching, on the manager's view. One list, every
    country TMDB names; the first entry "Automatic: Nigeria" is both the default and the way back. A country the streaming charts
    have no file for is offered too (ratings go by it); the hint then says Trending shows the world's.
- Code: `worker/api.ts`, `worker/limit.ts`, `worker/where.ts`, `worker/foryou.ts`, `src/settings.tsx`, `src/pages.tsx`,
  `src/data.ts`, `src/sample/fake.ts`, `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`
- Home: [your-home.md](../your-home.md), Where you watch; [people.md](../people.md), Where each person watches;
  [limits.md](../limits.md), Content limits.

## The refresher

### L-RF-01 What the refresher answers a call
- Tags: refresher, notice
- Seen: the refresher (nuvio-library-refresh) answers its ping address `POST /ping/<ping secret>` 202 `{"wanted":true}` when all is
  well, 500 `{"wanted":true,"trouble":true}` when it took the call but something of its own needs a look, and 404 to any other path or
  secret (its docs/api.md, "Ask for a refresh"). A hub whose saved address was not the ping address got 404 on every call, and the
  card said only "Last call didn't go through" (8 Dec, the owner's hub; no refresher deploy since 28 Nov).
- Evidence: the refresher's docs/api.md; the owner's report, 8 Dec.
- Confidence: read from source; told by the owner.
- Led to: the hub keeps 404 apart from other 4xx and a 500 that says `"wanted":true` as 'trouble', which counts as through (no second
  try); the Refresh address card says each in its own line, and after a 404 offers only Change.
- Code: `worker/notice.ts` (call, tookIt, through), `src/pages.tsx` (RefreshAddress, lastCall)

### L-RF-02 The refresher makes one run a minute, however many calls come
- Tags: refresher, notice
- Seen: a call to the ping address only notes that a refresh is wanted (nuvio-library-refresh, src/core.ts want(): it stores "wanted"
  with the time) and the refresher's own every-minute run makes one refresh of everything wanted, so ten calls in a minute are one run
  (its docs/api.md, "Ask for a refresh").
- Evidence: the refresher's source and docs/api.md, read 8 Dec.
- Confidence: read from source.
- Led to: the hub no longer keeps calls five minutes apart (that protected nothing): a change that reached the apps is called at once,
  and Call it now always calls. A failed call is still tried once more on the next run.
- Code: `worker/notice.ts` (changed, due, callNow, call), `src/pages.tsx` (RefreshAddress)

## Home editing

### D-HM-1 Changed or following: a Home is kept as its changes, part by part
- Decided: 13 Dec, by the owner ("if an object does the changie changie, then it's 'changed'; if a parent does, it just points at the
  parent. Order, rename, shuffle, enable/disable: make a consistent story"; the changed-or-following design of that day, its three
  answers yes). It replaces the rule of 8 Dec, below.
- History: from 3 Dec (f51c1f6) a group's or person's Home was a whole copy once anything on it changed (until then a person's switches
  were kept on top of the Home above as `picks`), and the hub's a copy of the starting Home. 8 Dec (the light version of the
  differences view): the copy said how it differed from the Home above in its list, a filled dot beside a row added or switched on
  there, an outlined one beside a row moved, renamed or with its folders arranged ("Moved here", "Folders arranged here", "Renamed
  from", "Switched off here"), and rows added above since stood dimmed "New on <Home>" with Add here. A copy heard nothing from above:
  a Home copied 3 to 7 Dec kept two places the hub changed on 7 Dec, and both dots said they were changed on that Home, which nobody
  did there.
- Reason: Settings already told this story (src/ui.tsx, FromPill): each setting follows the level above, named on its pill, until it is
  set at this level ("Changed · reset"). A Home had a second story, whole, that neither reached nor said what reached it.
- Rule: every Home is the one above it with this level's changes: the hub's on the starting Home (defaultRows), a group's on the hub's,
  a person's on their group's. Each part is changed here or follows on its own: a row's switch, name, place and Shuffle, and each
  folder's place, name and switch (a collection's by its picture, a list's or part's by its id). A change above reaches every Home
  below that has not changed that part, and never one that has; their setups follow as any change above does. A place is kept as
  "right after <the row before it>" (first: at the top), so dragging one row changes that row alone and every other keeps the order
  above; one placed right after a row dragged away goes after the row that was before it, so nothing else moves; of two placed after
  the same row the later is nearer. A row added at a level is that level's own, whole. Every pill as a setting's: following, the
  name of whose it follows ("Everyone" for the hub's or the starting Home's, the group's name for a group's); changed here, "Changed
  · reset", and reset makes that part follow again; at the hub, "Changed · reset" back to the starting Home while it differs, nothing
  while it does not (a value set back to the starting one is not kept). On each row's line for all of it, and in its sheet on Name,
  Shuffle and each folder; a row added here says "Added · remove" (learned:D-HM-3). "Reset to <Home>" in the header puts all of it
  back at once, asked first. No dots, no dimmed rows: a row added above simply arrives in its place, as a setting changed above does.
  The kinds of pick are one order the same way: each kind's place (and switch) changed at a level or following the order above, one
  pill for both on its line (src/settings.tsx, ForYouEditor).
- Kept before: each copy (`rows`, `picks`, a whole `forYouOrder`) is turned into its changes once, against the Home above as it is
  then: what is the same follows from then on, what differs is kept as changed, so nothing anyone's apps get differs on the day (a row
  on above that a copy never held is kept off there). Until it is kept, every read works it out the same way from the copy, as rowsOf
  read it before: the rows for children a group has for its own Kids limit reach only those in it under that limit, as before (unless
  the group's copy held them, or it switched or named them since); pick places a copy never held go where withForYou put them then,
  for each person after the rows that can be filled for them. It is kept when the hub's page is first read after that, and before any
  save in the hub, every Home in the hub at once (worker/homes.ts, settle): no migration can put two Homes side by side. Each row is read
  afresh and written only while it is as read, so nothing written meanwhile by a save or the cron is undone. The copy stays beside the
  changes, as it was. A page or app that still sends a Home whole is taken as that Home's changes against the Home above; one that
  sends changes worked out from a copy not kept so yet is refused, and reads the hub again. A row added at two levels is the lower one's,
  as it added it. Some differences nobody chose show as changed (a copy kept a place or a name from before a change
  above); scripts/homes.mjs lists every Home's changed parts for the manager to read through once and reset what nobody chose.
- Kept as it was (flagged 13 Dec): a list's tiles a copy never placed, where the Home above placed one, keep that place (where the copy
  left them among the rest cannot be said without the lists); Up Next a person had on stays on for them as their own choice.
- Code: `src/data.ts` (HomeChange, homeAt, ordered, movesFrom, changesOf, changesFrom, hubHome, groupHome, rowsOf, whence, put,
  placedAfter, changedParts, placesFrom, orderAt, tilesOf), `src/home.tsx` (HomeEditor, RowCard, FolderItem, ShuffleRow),
  `src/settings.tsx` (ForYouEditor), `src/ui.tsx` (FromPill), `src/pages.tsx`, `worker/homes.ts`, `worker/api.ts` (cleanHome, homeOf,
  placesOf), `scripts/homes.mjs`, `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`

### D-HM-2 A row's picture is what it holds in the apps
- Decided: 11 Dec, by the owner, from a single shared list on a Home's arranging page drawn with the list's wide picture.
- Rule: one rule for every row the site draws: its picture shows what the row contains in the apps, stacked the same way. A row of
  titles (any one catalog; a single list added as a row of its own, shared or one's own, among them) shows its titles' posters. A
  collection (My lists, Lists I liked, Shared by a name, a row of folders) shows its tiles as the apps show them, stacked as posters
  are: up to three, overlapping, one tile a stack of one (styles.css, .row-art). A shared list as a row on the hub's or a group's Home,
  whose own setups never hold one, has its posters asked of the setup of someone who follows that Home under its content limit, one who
  shares no list first (worker/native.ts, previews); nothing says whose.
- Amended 14 Dec, by the owner ("when there are no items, why not have those greyed out placeholder-y posters", pointing at a
  switched-off row's blank cards): every row keeps the place for its pictures. One with nothing to show there (a row each person fills
  for themselves on the hub's and a group's Home, a daily row whose pick has no posters yet, a row of folders all hidden, the first row
  of what the player adds itself) shows the same blank cards a switched-off row does, so every name lines up and blank cards have one
  meaning: nothing to show here. Real pictures take their place once there are any. (Before, such a row had no picture at all and its
  name sat further left.)
- Code: `src/home.tsx` (RowArt, listsOf), `src/styles.css`, `worker/native.ts` (previews), `tests/aiom.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Home editing.

### D-HM-3 A switched-off row stays in the list, greyed, in its place
- Decided: 11 Dec, by the owner: "it should be on the page.. in the home.. just turned off, so greyed out. this way nothing is
  hidden".
- History: until 3 Dec a Home's switched-off rows sat in a "Not on Home" section below the list. 2 Dec the owner found that section
  beside Add row confusing ("what even is not on home atp? why is it special and diff from add row"), so on 3 Dec (f51c1f6) they
  moved into Add row, under "Switched off", listed on the page only for someone who may not add rows. 11 Dec the owner found that not
  intuitive either: a row's switch and its Remove looked like the same thing, and a row switched off vanished from where it was.
  A two-state design drawn up that day (take a row off, and Add row lists it first, "Was on Home") was set aside for this one.
- Reason: a row switched off is still part of this Home's layout. Seen in its place, nothing is hidden, its spot is kept and
  visible, and the order can be planned before it is on. Add row then has one meaning: rows this Home doesn't have yet.
- Rule: the Home list holds every row of the Home, on or off, in order; each line a drag handle, picture, name and switch (a pick
  place too, after its pill). Off: greyed, switch off, still dragged and opened; it keeps its folders, their order and names, and
  Shuffle, as `on: false`, the same as before (nothing migrated). The row's sheet has no Show on Home: the line's switch is the one.
  Folders inside a row keep their own switches. Add row lists only rows the Home lacks; one it has, on or off, is dimmed there and
  says "On Home" or "On the list, switched off". Remove is for a row added at this level only (a list, a ready-made or shared row, a
  pick place added from Add row, never the five every Home starts with), in its sheet under "Just want it hidden? Use its switch
  instead.": it leaves the list with its settings, Add row offers it again as new, nothing is asked, and the toast's Undo (six
  seconds) puts it back where it was, as it was. Built-in rows, and rows from the Home above, have only their switch. "A daily row"
  in Add row always adds a new place at the top (a switched-off one is switched on in the list). Someone who may arrange but not add
  switches rows on and off the same way, in the same view. Amended 13 Dec, by the owner (learned:D-HM-1): a row added at this level is
  the one with "Added · remove" on its pill, Remove in its sheet as before; a switch is a change of that row alone, the rest of the Home
  following the one above. Amended 30 Dec (learned:D-HM-6): a row added since Add row was opened is ticked there instead of dimmed,
  and pressed again it comes off.
- Code: `src/home.tsx` (RowCard, removable, drop, partPill, withOne), `src/App.tsx` (useToast: Undo), `src/ui.tsx` (Toast),
  `src/pages.tsx`, `tests/browser.mjs`
- Home: [features.md](features.md), Home and rows.

### D-HM-4 Continue Watching, Next Up and Upcoming are shown on a person's Home, read from their server when opened
- Decided: 14 Dec, by the owner: "actually show the rows, can't be turned off of course, just greyed out, can still click fosho.. and
  see the actual posters in them? ... so i get some vis and not have to ask". Asked after a watch session, whether a title was in a
  member's Continue Watching could only be answered by the manager's temporary look (worker/look.ts, __look).
- Reason: the player makes these two rows itself, first on every Home, from what the person's own server holds, so the hub can't
  arrange them; a line with no pictures said they exist and nothing of what is in them. Read when opened, they answer that question
  on the page, for the manager and for each person, at two reads of their server per opening and nothing kept.
- Rule: on a person's Home (the manager's view of them, and their own page) the line "Continue watching and Upcoming" is two rows,
  "Continue Watching" and "Next Up" (the apps' names: the hub's own Up Next is another row, D-RW-1), first, locked and greyed (no grip,
  switch, name or Shuffle), each opening a sheet. Opening one reads both, as that person, with the sign-in the hub keeps for them as
  their apps' seat uses it (never a new one; the sign-ins' brake untouched): /Users/{id}/Items/Resume and /Shows/NextUp, 20 of each,
  as the apps ask. Each title by name (an episode by its show, its season, number and own name), how far in for Continue Watching, and
  its picture as Activity draws it (a show's for an episode); the row's line then shows those posters. No sign-in kept, a refused
  one, a row that could not be read, or an empty one: each said in a line. Nothing is kept, written or logged; the answer holds no
  token, address or setup. The manager may read anyone's in the hub; a person only their own (api.ts, 'firstrows'). On the hub's and
  a group's Home, one locked line, "Continue Watching and Next Up", "Always first, and each person’s own".
- Amended 14 Dec, by the owner ("it wasn't continue watching and next up now was it? it was upcoming"; then: one entry, three
  sections): their server keeps three such lists, as Jellyfin does (AIOMetadata 4.3.1, addon/lib/jellyfin/index.ts:
  /Users/{id}/Items/Resume, /Shows/NextUp, /Shows/Upcoming, "a new season of a show the user follows, and a watchlist film not out
  yet"), and the apps draw their first rows from them, each its own way: the apps can show Next Up inside Continue Watching (a
  setting in Odin: mergeNextUp; Strand may do so itself), and Upcoming is always a row of its own (Odin's home.rows.upcoming). So on a person's Home they are one locked, greyed entry, "Continue Watching, Next Up and
  Upcoming", first, so the rows that can be arranged are not pushed down; pressed, one sheet with the three as sections in that
  order, each with a one-line lead and its own empty or unread line; opening reads all three (three GETs, LISTED each, as the apps
  ask; nothing kept), an upcoming title with the day it comes out; the entry's line then shows the posters of what it holds, Continue
  Watching's first. The hub's and a group's Home: the same line, no posters ("each person's own"). The hub's own Up Next (D-RW-1) is
  unchanged.
- Amended 18 Dec, by the owner ("these don't seem to show any posters until i click, this is by design?"): the entry was blank until
  pressed, so it said nothing at a glance, which is what it is there for. The three are read as a person's Home opens on the site,
  and again when the entry is pressed: the same three GETs as them, nothing kept, so its line shows their posters at once.
- Amended 14 Dec, by the owner (make it look like the player's own Home): the sheet's three sections are shelves, each a row of
  poster cards (the poster, the name on one line, "S1 · E8" and how far in), named with its count ("Continue Watching · 5"), under
  one short lead; a thin bar under a Continue Watching poster where how far in and the length are known; Upcoming's day a chip on
  the poster ("8 Jan"). A shelf scrolls sideways on a phone and wraps into a grid in a wider sheet; an empty, unread or unknown one
  keeps its place with blank cards, and says why. Each card's whole text (the episode's name too) is its title and label. What is
  read and the entry's line are unchanged.
- Amended 20 Dec, by the owner ("Continue Watching on the hub SITE only: show the kept copy with its age when the live read fails":
  yes, 19 Dec): the apps already got the hub's kept copies of these lists (worker/kept.ts, pages past Home) when a person's server
  was down, while the site said "Couldn't read this just now", so the two disagreed exactly when it mattered. A list not read just
  then (no answer, refused, or not JSON) is now the copy their apps' own asks left: the same copy an app would get, read, never a
  new one made or written for the site (kept.ts, keptLists); of each list whole (never one show's Next Up, one season's or one
  library's, nor a later page), the newest, and of those made in its last hour the one with the most titles (an app may ask for
  only a few); only one that could stand in for an app now (this version, the setup and content limit they have now, within AGE, not
  let go). Where they got to is the hub's own record since (resumed), and a title finished since leaves Continue Watching. Each such
  shelf says "As it was 2 h ago. Your server couldn't be read just now." (their, on someone else's), and the lead becomes "As your
  server has them, or last had them." Refused with no copy: blank, as before (the line above says why). Upcoming has no `resumed`.
- Amended 20 Dec (found building the above): the copies to stand in were thin. On prod, whole lists were kept for Continue Watching
  for 9 people, Next Up for 2 and Upcoming for 1, while three days of asks (17 to 20 Dec) had Next Up asked whole by Odin (6
  clients), Strand (9) and Plezy (1), and Upcoming by Odin (5) and Strand (7). Two causes. (1) Continue Watching and Next Up are
  pages past Home, which a person keeps 60 of and a third of their share of bytes, the ones used longest ago going; every title and
  episode list an app opens is one too, and a Next Up whose answer did not change is not marked used again for REFRESH (one write,
  not one an open), so it went first. The owner's copies that day were all from the last three hours, 8 MB in all, his share: his
  Odin's lists were gone though his server answered them (Next Up 60 titles, Upcoming 15). (2) Plezy names NextUpDateCutoff, a
  moment a year back that changes to the microsecond at every ask, which no copy was made for (a name not known is only passed on),
  so its whole Next Up was never kept. Now: Continue Watching, Next Up and Upcoming as whole lists (wholeList: no show, season or
  library, the first page) are kept above everything else of a person's, in both orders that let copies go: small, one per app and
  list, and the ones that matter when their server is down. NextUpDateCutoff on Next Up is left out of the copy's name, as an aside
  is: AIOMetadata does not read it (4.2.3 to 4.3.2); a value that is no date is only passed on, as before. (An empty list is still
  never kept: most people's whole Next Up or Upcoming may simply be empty, and then there is nothing to stand in.)
- Code: `worker/approws.ts` (seatOf, appRows; look.ts reads its seat from it), `worker/kept.ts` (keptLists, resumed, wholeList, keep, ticketOf), `worker/api.ts` ('firstrows'), `src/home.tsx` (FirstRow,
  AppRow, AppSheet, SeenCard), `src/ui.tsx` (Sheet, wide), `src/styles.css` (.shelf), `src/pages.tsx`, `src/sample/fake.ts`,
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Home and rows.

### D-HM-6 Add a row stays open for several picks: each ticked, Done to finish
- Decided: 30 Dec, by the owner. Asked of the country picker (adding “Movies from Nigeria” closed the sheet, so “Shows from Nigeria”
  meant opening it again), "i wonder if the selector shouldn't disappear immediatelyu after one selection, so they can
  multiselect?"; then, to "Pick several rows at once: should the Add a row sheet stay open after each pick, with a tick on each row
  you've added and a Done button to close it?", "Yes".
- Seen: every pick in Add a row, in a country's or language's sheet, under Shared in this hub, a daily row or a list by link, saved the
  row and closed every sheet, focus back on + Add a row. A second row from the same country took + Add a row, Country, the search and
  the country again.
- Confidence: told by the owner; read from source.
- Rule (the owner's): a pick adds the row and the sheet stays open; the row is ticked where it is offered; Done closes the sheet.
- How (each call here is mine; the owner's rule is the line above):
  - Ticked means added since + Add a row was pressed. A row the Home had before is dimmed and says "On Home" or "On the list, switched
    off" as before (learned:D-HM-3): Add a row's meaning stays rows this Home doesn't have yet, plus what is being added now.
  - A ticked row says "Added · remove", the words its line's pill already uses, and pressed again it comes off (drop, the same as that
    pill, toast and Undo included). A mis-tap in a list of picks is then one more tap, and a tick reads as something to untick. Rows
    added before this go come off by their pill or their sheet's Remove, as before, so a list of picks takes off only what was just
    added.
  - Done is the sheet's × renamed, in the same place, once a row was added in this go (Sheet's `done`). learned:D-UI-6 has a sheet
    close by its × and took Cancel away for only repeating it; a Done beside the × would repeat it the same way. So there is still
    one way out, named for what it does: before any pick it closes (×), after one it finishes (Done). It stays Done when a row is taken
    off again. Escape does what it does. In the header it stays in reach on a phone and on a desktop however far the list is scrolled,
    clear of the toast at the foot.
  - In a country's or language's sheet, × goes back to Add a row, as before; Done, once a row was added, closes both and so does
    Escape.
  - One toast per add, the one it always had ("Added “Shows from Nigeria”"): each add is saved at once, and the toast is one slot, so
    a new one takes the last one's place and they never pile up. The ticks already show the whole go, so Done says nothing more.
  - A daily row is never ticked: each tap adds one more, its count ("· 2 on Home") saying so.
  - A list by link stays one-shot: added, its field closes back to + Add a list by link, as every add's form does (learned:D-UI-6),
    the sheet staying open; focus is on that button, so a second link is one press away. A link is copied from somewhere else one at a
    time, so a field kept open would only hold the last one.
  - Focus stays on the row pressed (ticked, it can still be pressed); Done, × or Escape puts it back on + Add a row.
- Code: `src/home.tsx` (HomeEditor: addedNow, finish, offered, choice), `src/ui.tsx` (Sheet, done), `src/styles.css` (.picks
  button.added), `tests/browser.mjs`
- Home: [shape-home.md](../shape-home.md), [your-home.md](../your-home.md).

## Home rows and shared lists


### D-HM-5 A row's preview on the site is kept an hour, by hub, viewer and row, and asked again when the row changes
- Decided: by a builder on 20 Nov (commit 3f9479ae, "saving says Saved at once"), not by the owner; written here 30 Dec.
- Reason: every Home page opened asked AIOMetadata for each row's first posters, up to 16 at a time, and a save asked for all of them
  again. Keeping each row's posters with the fingerprint of what that row was last sent as asks only for a row that changed; the hour
  (PREVIEW_KEEP) bounds how far a row that changes by itself (Trending, a search by popularity) can drift from what the apps show.
- Rule: kept in rows_cache by hub, person (the hub's own page as the hub, a group's as the group) and row; only a real answer is kept
  (an empty or failed one is asked again next time); let go a day after the row is last shown; a row that changed is asked again at
  once, except within SETTLE of the save that changed it (learned:L-AM-09). What is kept is AIOMetadata's answer as it came: the hub
  cannot check it against the row (nothing in a catalog answer says which setup made it).
- Code: `worker/native.ts` (previews, PREVIEW_KEEP), `src/ui.tsx` (addReal, showReal)
- Re-check: if a page's asks of AIOMetadata become a cost to watch, or the hour is seen to show rows staler than the apps.

### D-RW-1 Up Next is offered only where the app's own Next Up can't cover it
- Decided: 8 Dec, by the owner.
- Reason: the player's own Next Up knows what was played in that app. With Trakt sync on, what they watch anywhere is marked there
  too; without Trakt, the hub's Up Next is made from what they play here, as the app's is. Only with Trakt connected and its sync off
  does the hub's Up Next (Trakt's progress) show something the app's can't.
- Rule: Up Next stays off by default everywhere. On a person's Home it is listed in Add row only with Trakt connected and Trakt sync
  off; anyone who has it on keeps it, to switch off, and once their sync is on it says "Your app's Next Up covers this now." On the
  hub's or a group's Home it says "Shown only to people whose Trakt sync is off", and with it on there it reaches only them; a Home
  made someone's own from one keeps it off for anyone else. Switched on the old way, as a choice on top of the Home above, it stays.
  Amended 13 Dec, by the owner (learned:D-HM-1): Up Next follows the Home above like any part, reaching only those it is offered to,
  unless switched on at their own level; a Home kept whole before that had it on keeps it on for them.
- Code: `src/data.ts` (nextFor, rowsOf, personRows, quietOf, changesFrom), `src/pages.tsx` (PersonSections), `src/home.tsx` (LATER),
  `worker/native.ts` (setups, previews), `worker/ahead.ts`

### D-RW-2 Shuffle is how a Home shows a row: any row, one switch
- Decided: 8 Dec, by the owner (first as Order, two choices on list rows only; the same day, KISS: one Shuffle switch on any row).
- Reason: whether a row comes in its own order or shuffled is a choice about how a Home shows it, not something of the row's; a
  sharer should not decide it for everyone who adds their list. Two choices on a few rows was more than it needed.
- Rule: every row's sheet (a pick place's too) has Shuffle, a switch like Show on Home with one line under it, kept on the row as
  `shuffle: true` and inherited as every row setting is (since 13 Dec, by the owner, a part changed or following on its own, off below a
  Home that has it on kept as switched off there: learned:D-HM-1); the sharer's choice never reaches anyone else. What the setup holds decides:
  - A row the hub serves (Watchlist, Recently Watched, Recommended, Up Next, New for you, a pick it fills, their lists and shared
    ones, My lists' and Lists I liked's Trakt lists, Trending, Top Rated, Popular, and the folders the hub makes in Services, Genres
    and Mixed Genre) is asked for at its shuffled address (rows.ts, SHUFFLED), so nothing is read to know. It comes whole, in one
    order for the day (UTC) by hub, person and row, the same on every page all day, another the next day, and does not turn. Its
    line: "A new order each day."
  - A row AIOMetadata makes itself (a list by its link, a ready-made row, a pick it searches for or charts, the four Letterboxd
    folders of Mixed Genre, the parts of Services and Genres it reads) carries AIOMetadata's own randomizePerPage (learned:L-AM-06):
    each page in a new order every time it is asked for, its titles staying on that page. Its line, for a list by its link or a
    ready-made row: "A new order each time it opens." A row of folders says the hub's line; a folder itself never shuffles as one.
  - The same catalog as a row of its own and as a folder is one catalog: the row's choice holds.
  - Old saved values keep working: a list row saved shuffled was told apart as each page was served (a read of the person's Home);
    SETUPS_VERSION 22 sends it at the shuffled address once.
- Cost: no rows read more (a long row's kept pages are read by key whether a page is shuffled or not; the read of the Home per page
  is gone), none written more; more of a long list asked of Trakt or MDBList while it is opened ([limits.md](limits.md), What
  shuffling costs).
- Code: `src/data.ts` (shuffleSaid), `src/home.tsx` (ShuffleRow), `worker/api.ts` (cleanRows), `worker/native.ts` (mixedBy, plainOf,
  forYouOf, homeOf), `worker/rows.ts` (SHUFFLED, rows, rowOf), `worker/turn.ts` (shuffled), `tests/aiom.test.mjs`, `tests/browser.mjs`

### D-RW-3 A see-now list leads the Watchlist row, and a title leaves it once started
- Decided: 9 Dec, by the owner.
- Reason: something remembered (watchlisted, half-seen, or seen and wanted again) should come to the front without being remembered
  again, and once started, Continue Watching and Next Up should carry it. Trakt's own order for the watchlist does not do it: a new
  add goes to the bottom of the user's order, not the top (checked live on a test account, 9 Dec), so the row would show oldest first
  for anyone who never rearranges, and a heart would put a title last. Nor does the watchlist hold a show already started (Trakt
  drops a title from it at first watch), so a half-seen show or a rewatch could not be put first that way.
- Rule: on their own Accounts page, under Trakt, a person picks one of their own Trakt lists (never one they liked) as their see-now
  list, shown by name with how many titles it holds, or makes one in one tap ("See now", private). Off by default; only with Trakt
  connected; theirs alone (their manager neither sees nor sets it). Trakt's 420 (a free account at its list limit) says so plainly
  and to pick one they have. Their Watchlist row is the list's titles in its own order, then the watchlist as before (newest added
  first), each title once; Shuffle (D-RW-2) shuffles the whole row. Their My lists row leaves the list out, as it already leads the
  Watchlist row (their shared row on their own Home counts it as shown too). A sitting of one of its titles that comes to two
  minutes played (the hub's "started", by sitting, so a half-seen title resumed or a rewatch counts; any episode of a show), or a
  tick, takes it off the list on Trakt through the outbox, only with Trakt sync on (deliver asks), so a wait Trakt asked for is kept;
  it leaves the kept pages at once, so it stops leading the row. Only a title on the list as far as the hub read it. The choice goes
  with their Trakt, and when Trakt says the list is not there: a read that gets a 404 shows the row without it at once and only notes
  it, and the cron, reading their lists next, lets the choice go (26 Dec: no write hidden in a read; `worker/shelf.ts`, followed).
- Rejected: following Trakt's own watchlist order (adds land last, above); a hub-side pin ("Up first" kept by the hub), which needs
  the site to show and search titles and is a second list with one meaning.
- Cost: what that list as a row of its own costs ([limits.md](limits.md), What the see-now list costs).
- Code: `worker/seenow.ts`, `worker/rows.ts` (SEE_NOW, GONE, fill, listedOf, fetchPage), `worker/shelf.ts` (followed), `worker/front.ts` (note), `worker/trakt.ts` (playedOf,
  Call, sendFor), `worker/native.ts` (setups), `worker/api.ts` ('seenow', state), `src/pages.tsx` (SeeNow), `tests/aiom.test.mjs`,
  `tests/browser.mjs`

### D-RW-4 A row with nothing for someone right now is on none of their apps and waits in its place on their Home; unknown is never empty
- Decided: 25 Dec, by the owner (asked "are all rows really exempt if no items?", then yes). Amended 25 Dec, by the owner ("why do we
  have 3 diff behaviors? 2 for empty and special behaviour. unify the story"): one rule and one story for every such row.
- Reason: only some of the rows the hub fills left the apps when they had nothing: a daily row with nothing good enough (no catalog
  sent: L-PK-03), and since 7 Dec a person's own rows (the Watchlist, Recently Watched, Up Next, New for you, their Trakt lists), by
  the empty-row notes. Recommended Movies and Shows were never noted. On prod a member who has only watched shows had Recommended
  Movies worked out with no film in it (rows_cache `recs`, `movie: []`), and the owner saw it empty on their Home in the app. Then
  three ways remained for one thing: a row known empty stayed on the site with "Nothing in it now"; a row that could not be filled
  yet (data.ts, reaches: Recently Watched before anything watched, the Watchlist without Trakt or MDBList, Recommended and New for
  you before anything watched or downloaded) was taken off their Home on the site altogether and left out of their setup, so a
  member who had only downloaded had no Recently Watched to see, place or switch; and a daily row with no pick, or My lists with no
  list, went their own ways. On 25 Dec 12 of the 17 people on the author's hub had a row taken off that way (all 12 the Watchlist,
  5 Recently Watched, 3 each Recommended Movies, Recommended Shows and New for you).
- Rule: one rule for every row on someone's Home that has nothing for them right now: it is on none of their apps; on their Home on
  the site it stays in its place, dimmed, with one line saying why and what fills it, and the same as a sentence in its sheet
  ("<why>, so it's on none of your apps. It comes on by itself once <what fills it>."); it comes onto their apps by itself once it has
  something; the manager moves it or switches it off like any other row. The lines (said to the member as "you", to the manager as
  "they"): "Nothing in it now" (known empty); "Needs Trakt or MDBList" (the Watchlist, My lists, Lists I liked with neither, with
  Connect in the sheet); "Fills once you finish something in your apps" (Recently Watched); "Fills once you watch a show in your
  apps" (Up Next); "Fills once you watch or download something in your apps" (Recommended); "Fills once you watch or download a show
  in your apps" (New for you); "Fills once you make a list on Trakt" or "... like a list on Trakt" (their lists worked out with none
  of that kind); "No pick today, picks again tomorrow at 6:00 AM" (a daily row). Known means a whole read gave nothing (nothing it is
  made from read short just now, the list read to its end, or every title rated and none within their limit), and for Recommended
  also that the day's step worked it out whole (`known`: what they watched read whole, the hub's TMDB key there, every title it goes
  on looked up, TMDB answering for each seed) and Trakt's part was read; or that nothing can fill it yet (reaches). Unknown is never
  empty: a row not worked out yet, worked out short or before this rule, or a read that failed keeps its place, so a failure can only
  leave rows where they are. Out of scope: Up Next where it is not offered (D-RW-1), everybody's rows, a list someone else shared.
- Mechanism: one for every row of their own the hub serves, known empty or not fillable yet: the row is in their setup like any
  other, an empty-row note (rows.ts, EMPTY) leaves it out of the list of their libraries (kept.ts, shown), and filling lets the note
  go, so no setup is saved either way. A row that can't be filled yet is noted at each sync of the setups (rows.ts, waitingNoted: one
  write, once a row; one noted keeps its time), before their setup is saved with it, so no app lists it empty first. Connecting
  Trakt or an MDBList key lets all their notes go (rows.ts, forgetEmpty), as any row may fill from it now. Two keep a way
  of their own, for want of anything to keep in a setup: a daily row with no pick sends no catalog (native.ts, forYouOf), as what
  fills a place is named by its pick and every pick saves their setup anyway; My lists and Lists I liked with no list of that kind
  are not sent (native.ts, homeOf), as a collection's folders are the lists, and a new list's folder saves the setup anyway. Their
  site story is the same.
- Churn: a row emptying or filling saves no setup; only its note changes, written when it does (or to say it is still so once five
  minutes old), and read with the list of libraries at no query more. A row left out is answered again behind while their apps list
  their libraries (two an answer at most, each once a minute), so one that fills is back at the next list or the one after. Putting
  the waiting rows into setups (SETUPS_VERSION 25) writes each setup that holds one once: 12 of 17 on the author's hub; a first play
  or download saves nothing after (front.ts no longer resends the setups on a first play). What a waiting row costs after: a recheck
  while their apps list libraries, at most once every five minutes a row, a few database reads and one row written, no call outside
  (no account to read); about 12 people with two such rows on a busy day is some hundreds of rows written, under 1% of the Free
  plan's 100,000 (limits.md). The site's previews ask nothing for a row that can't be filled.
- Rejected: taking an empty row out of their setup as a daily row is taken out (homeOf): a setup saved, and a Home change through the
  changes path, at every flip, for what the list of libraries already does with none; a second way out beside the notes; leaving a
  row that can't be filled yet off the site (as before the amendment), which hid it from whoever arranges the Home.
- Code: `src/data.ts` (reaches, needOf, waitingRows, emptyWait, waitIn, rowsOf, fromOf, pillOf, defaultRows), `src/home.tsx`
  (waitOf, placeWait, noPick, RowCard), `src/pages.tsx` (PersonSections), `src/styles.css`, `worker/rows.ts` (fills, ownCatalog,
  EMPTY, waitingNoted, forgetEmpty, emptyRows, rowOf), `worker/recs.ts` (Built, recommendedOf, recommend), `worker/kept.ts` (shown),
  `worker/native.ts` (setups, previews, forYouOf, homeOf, SETUPS_VERSION), `worker/front.ts`, `worker/api.ts` (state, mdblist,
  scrobble),
  `tests/api.test.mjs`, `tests/aiom.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Home rows.

### D-RW-5 No country has rows of its own; a row added by link keeps its link, to open and copy
- Decided: 30 Dec, by the owner. Proposed: "Remove Nigeria's four built-in lists from the product. Turn the copies already on Homes
  into ordinary link rows, so nothing breaks for [the two people who have them]. Let link rows show and copy their link. You'd then add the two
  Letterboxd lists to your hub's Home yourself, and choose whether to keep 'Nollywood & African Movies'." The owner: "Yes". His
  reasons: no special behaviour for one country; the region rows the product offers are the same for every country (the generated
  Movies from and Shows from, and the language rows); a hub's own picks belong to the hub, added by link. He also asked: "when you add
  custom link row, you can't get the links back can ya? or share with other users?"
- Seen: from 23 Dec Nigeria alone had four curated lists offered beside its two generated rows (two MDBList, two Letterboxd: a table
  keyed by country, data.ts). On prod two people had copies on their Homes (one all four, one the two MDBList lists). Each was stored
  exactly as a row added by its link is (the same id, title, kind and source), and the Worker already filled those ids by their
  shape before it looked for a ready-made row (native.ts, plainOf), so their apps were already getting ordinary link rows. A row
  added by link kept only its id: Trakt, TMDB and Letterboxd lists could be found again from it, an MDBList list could not (its page
  is by user and name; the id alone opens nothing on MDBList's site).
- Rule:
  - Countries and languages: the same two rows for every one, made from its code. No table of lists by country. A hub's picks for a
    place are lists added by their link, on the hub's Home, a group's or a person's.
  - The four copies on Homes: nothing to move. Taking the four out of the ready-made rows leaves them as the rows by link they were
    stored as, each in its place with its name; their apps get the same. (Mine: a data move was the brief's other option; with the
    stored shape already a link row's, a move would only rewrite rows to what they are.)
  - A row added by link keeps its list's page (`link`), shown in its sheet under Link with Open and Copy link, to anyone who sees the
    row: on the hub's and a group's Home that is every member, and these are public lists. Only a page on the service the row's id
    names is kept (data.ts, listLink); a save that doesn't carry it keeps the one stored.
  - Rows added by link before this were given their link once (worker/linkrows.ts, the `once:` marker in `runs`, from the hourly
    look in forget.ts), in place, nothing else changed: Trakt and TMDB by id, Letterboxd by its boxd.it short link followed to the
    list's page (or the short link itself where Letterboxd doesn't say), MDBList asked for the list's user and name with the hub's
    key (or, on a person's Home, their own), as when it was added. No key, or a list gone: no link, the row as it was. (Mine: storing
    the page over working it out on the site each time, so one rule shows every service's link the same way, and an MDBList link
    needs no call when a sheet opens.)
  - Add a list by link also takes a Letterboxd short link (boxd.it, what Letterboxd's own Share gives), so every link the hub shows
    can be pasted back in. (Mine.)
- Sharing between people, as it is: someone shares their own Trakt lists, or lists they liked on Trakt, from the Trakt card on
  Accounts (D-SH-1); others add them as a row named for them ("Shared by ...") or a list as a row of its own. MDBList and Letterboxd
  lists aren't shared that way; a public one is passed on by its link. A manager gives everyone a row by adding it on the hub's
  Home, a group by adding it on that group's Home.
- Code: `src/data.ts` (regionSuggestions, suggestionOf, SUGGESTED, Row, byLink, listLink), `src/home.tsx` (the row's sheet, Link),
  `src/pages.tsx`, `src/styles.css`, `src/sample/fake.ts` (found), `worker/api.ts` (findList, cleanRows), `worker/linkrows.ts`,
  `worker/forget.ts`, `worker/native.ts` (partOf), `worker/suggest.ts`, `tests/api.test.mjs`, `tests/aiom.test.mjs`,
  `tests/browser.mjs`
- Home: [features.md](features.md), Rows by link; [shape-home.md](../shape-home.md), Giving people a row.

### D-SH-1 A shared list can be on the hub's and groups' Homes; the sharer sees each list once
- Decided: 8 Dec, by the owner (the hub's and groups' Homes); the sharer's own Home as built.
- Reason: a list shared with the hub could only be added to a person's Home, one at a time. The manager wanted to put it before
  everyone at once, as any other row.
- Rule: the manager can add a sharer's "Shared by" row, or one of the lists as a row of its own, to the hub's Home or a group's, from
  Add row; everyone following that Home gets it, as any row there. A list no longer shared (stopped, deleted or made private on
  Trakt, the sharer gone or Trakt disconnected) leaves every Home that had it, and the setups follow within minutes (foryou.ts, flag).
  Deleted or made private on Trakt is found by the cron as it reads the sharer's lists, which also takes renames (`worker/shelf.ts`,
  followed; a day at most, sooner after a 404, which the read that got it only notes): never by a page or an app reading (26 Dec).
  Each person's content limit applies to what they are handed; everything goes by hub and id, never across hubs. The sharer is never
  offered their own, but one can reach them from the Home above: there it holds only the lists their own My lists or Lists I liked
  row on that Home does not show (so no list is there twice, and turning those rows off brings the lists back to it); with none left
  it is not sent, and their page says "On this Home already, in My lists or Lists I liked." Nothing new is told to anyone: the
  manager's view of the sharer's Home shows the row whole, as only the sharer and the Worker know which list each is.
- Code: `worker/shared.ts`, `worker/shelf.ts` (followed), `src/data.ts` (sharesFor, onceOn, sharesOn, rowsOf, quietOf), `worker/native.ts` (homeOf, setups),
  `src/pages.tsx`, `src/home.tsx` (HomeEditor)

### D-CW-1 Continue Watching and Next Up under a row are empty
- Decided: 19 Dec, by the owner (Plezy's library pages each showed the same Continue Watching: "weird").
- Reason: Plezy builds a page for each library it shows, with "Continue Watching in <library>" and "Next Up in <library>" (its
  Jellyfin client asks `/UserItems/Resume` and `/Shows/NextUp` with that library as `ParentId`). The hub's rows are lists to pick
  from, not where what someone is in the middle of lives, and their server answers the whole list whatever the row (AIOMetadata
  4.3.1), so every library page repeated it.
- Rule: Continue Watching (`/UserItems/Resume`, `/Users/{id}/Items/Resume`) or Next Up asked for under one of the hub's rows (a
  library, or a row or folder in one: AIOMetadata's ids for those start with 0xb2, or one of their libraries as their server lists
  them) is answered here with an empty list; apps leave an empty section out. Asked without a row, or under a show, a season or a
  film, it goes on as asked, so a Home's own Continue Watching is unchanged. Nothing is kept or noted for it.
- Code: `worker/front.ts` (rowScoped), `tests/aiom.test.mjs`
- Home: [players.md](players.md).

## Content limits

### L-LM-01 AIOMetadata judges a limit by the US rating alone
- Tags: limits, aiometadata
- Seen: AIOMetadata 4.2.3 filters a row under an age rating by a title's `certification` (catalogFilters.ts, applyAgeRatingFilter;
  ageRating.ts, passesAgeRating), which is its US rating wherever it comes from TMDB or TVDB (contentRating.ts,
  replaceCertifications: `map.US`; getSearch.ts), and for an anime from its MAL or Kitsu catalogs MAL's or Kitsu's own rating on the
  US scale (parseProps.js). A rating not on the US scales passes; none (empty, NR, UR) passes unless allowUnratedContent is false
  (its default is true). `contentRatingCountry` only picks the rating a title shows (certificationLocal), never the one it is judged by.
- Evidence: AIOMetadata's public source at v4.2.3, read as text over HTTPS on 8 Dec (addon/utils/ageRating.ts, contentRating.ts,
  catalogFilters.ts, parseProps.js; addon/lib/getSearch.ts); not run.
- Confidence: read from source.
- Led to: D-LM-1 (the difference that stays, in docs/dev/features.md, Content limits).
- Code: `worker/native.ts` (RATING, allowUnratedContent)

### D-LM-1 A title is judged by the first rating along a chain; rated nowhere, Teens lets it in
- Decided: 8 Dec, by the owner.
- Reason: the hub judged a title by its US rating alone, so a title with none (most anime, many foreign films and documentaries)
  was left out of the hub's rows under Teens as well as Kids, while AIOMetadata's own rows let it into Teens (L-LM-01).
- Rule: the first of these that rates a title decides: the person's own country (where they last played something here, else
  where they last downloaded something, as their picks go by it; a hub's or a group's Home has none), the US, the country the
  title is from (TMDB's origin_country, else its production countries; two at most). Every rating that country gives it must pass.
  Rated nowhere along it: Teens lets it in, Kids leaves it out (UNRATED). What a rating means is the table beside CERTS in
  src/data.ts: by the age it names, Kids at most 10 (the US's G/PG line) and Teens 14 and under, as US TV-14 (the owner's call: the
  US line already lets TV-14 through, so a 14 passing everywhere is the same meaning; so CA 14A, BR 14, NL 14 and IT 14+ are Teens),
  the US exactly as CERTS; a rating the table does not have is none from that country. Anything TMDB marks adult is out. No more calls:
  TMDB's one answer for a title has every country and where it is from (a film's details with its release dates, shared with
  Before a big release; a show's with its content ratings); per person only the countries the chain needs are kept, with the
  country they were made for. A rating kept from before is judged as before until a row lists it again and the ratings step looks
  it up. AIOMetadata's own rows keep its rule (L-LM-01): unrated in for Teens, out for Kids, as here; it cannot follow the chain.
- Code: `src/data.ts` (RATINGS_BY, ratedFor, UNRATED), `worker/limit.ts` (passes, recordOf, ratingsIn, countryOf, rate),
  `worker/recs.ts`, `worker/ahead.ts` (homeOf), `worker/foryou.ts` (SHAPES), `tests/api.test.mjs`, `tests/aiom.test.mjs`

## The Status page

### D-ST-1 Status: quiet when fine, folded with what needs a look
- Decided: 9 Dec, by the owner.
- Reason: Status had grown into a long page of full cards, the same length on a calm day as on a bad one, so what needed the manager
  did not stand out; and the daily budget sat apart from what it limits, under General, while what was used of it was on Status.
- Rule: one section, Today, on Status holds what the hub used today and the most it may use: the headline ("About 4,200 of 30,000
  used today") with its bar and when it starts again, then by person against their own limit, then by app, then the daily budget and
  the daily limit each person starts with. Status runs top to bottom: Needs a look, Today, Servers, Background work, Notifications,
  Refresh address; General keeps Name, Backup and Advanced. Each part of Status is one summary while all is well, the rest one tap
  away on a button that says whether it is open (aria-expanded). When something isn't, it stays folded and shows only what needs a
  look, with that thing's own actions, as Today lists anyone near or past their own limit even when folded: Background work, a job
  that needs a look (a refresh call that didn't go through, Trakt's waits today past three hours, a ready-made list gone) as its row
  under the line counting them, and the warning when it is falling behind; Show jobs shows every job. Notifications, a device's last
  one not through (its line), or the address's not through (its line, with Send a test), and Change; folded only once this device
  has them on (amended 11 Dec, below). The Refresh
  address, how its last call went with Call it now and Change (Turn off and the page people can open behind Change). Nothing set up,
  Notifications shows how to set it up. Only Today opens by itself, when the hub is near its budget (80%) or past it. No open or
  folded state is remembered: each load starts from how things stand, and one tap changes it.
- Amended 9 Dec, by the owner: nothing but Today opens by itself. Background work opened whole on his phone, a long list for one job;
  now it stays folded and shows that job, as Today shows only those near their limit. Notifications and the Refresh address the same.
- Amended 9 Dec, by the owner: a Trakt wait counts only past three hours. Background work opened on his phone during a short wait:
  Trakt asking the hub to wait counted as needing a look however short, and such waits come several times on a usual day. Now only
  Trakt's waits today past three hours (TRAKT_LONG, the same point at which the card warns) mark the sending job; a shorter wait is
  said on the Trakt group's line and leaves Background work folded. A wait Trakt asks for counts in full as it begins
  (worker/trakt.ts, hold), so one long wait counts at once.
- Amended 11 Dec, by the owner (a screenshot from his iPhone, the hub on its Home Screen): Notifications showed only "Also sent to
  ntfy.sh · Nothing sent yet" with Send a test and Change, and the way to turn them on for that phone was behind Change, which
  nothing said. Folded hid the one thing to do there. Now Notifications folds only once this device has them on (or the browser
  can't show them at all, with them on at another device or the address); quiet is that and nothing failing. Until then the card is
  whole: this device's Turn on notifications first (on an iPhone in Safari, how to add the hub to the Home Screen), then the address's
  line. An address with nothing sent yet is not failing (its dot fine): nothing went wrong, and its line has Send a test. Under You a
  member's card is this device's part alone, never folded.
- Amended 25 Dec, by the owner: Background work's warning that it is falling behind, and its line for yesterday, now come from how long
  work someone waits on waited for a run, never from how many runs had work: fillers use spare runs by design (learned:D-ST-3). Show
  jobs lists yesterday's runs by job.
- Code: `src/pages.tsx` (Status, Today, Background, Notifications, RefreshAddress), `src/styles.css`, `tests/browser.mjs`
- Home: [features.md](features.md), Servers and safety (Status and General; Quiet when fine, open when not).

### D-ST-2 Needs a look, and what it tells, holds only what someone can do
- Decided: 11 Dec, by the owner (and 9 Dec: a wait Trakt asks for is not a thing that needs him, learned:D-ST-1).
- Reason: a person's sync failing for an hour was a Needs a look line, and so a notification ("Their Trakt sync isn’t going through."),
  whatever the cause. On 10 and 11 Dec prod showed it for one person whose sync failed only because Trakt didn't answer (87 minutes).
  Trakt not answering, a fault on its side, a timeout, or Trakt asking the hub to wait (429): nobody can do anything about it, and it
  goes by itself. The same held for MDBList: its key line came for any answer but a good one, a fault or no answer included.
- Rule: a person's sync is a line, and told, only for what someone has to do: Trakt wants them to sign in again; MDBList refuses their
  key (401 or 403). Each at once. Anything else is not a line however long it lasts. Their own page says each as before: a refusal
  with a grey dot, in Trakt's or MDBList's terms; not answering as a wait.
- Amended 11 Dec, by the owner, who hears of Trakt refusing: its own account (423 locked, 420 a list or the watchlist full) is the
  person's to put right, so the person is told, as a notification of their own (a kind with its switch on each device, `refused`, at
  most once a day: "Trakt isn’t taking your plays: your Trakt account is locked." / "...: a list or your watchlist is full on Trakt."),
  never the manager. Each call of theirs Trakt answers so is noted by person (rows_cache `trakt-refused`, the status and when), and
  told while one came in the last day. The hub's look at their account answered so is also kept as their sync's reason, so their page
  says it (TRAKT_REFUSED; 426, VIP only, the same, told to nobody). Trakt refusing the hub's own app (403, its keys: the same for every
  call, not one account) is the manager's: the hub's own line under Needs a look, told as Needs a Look ("Trakt is refusing the hub’s
  Trakt app. Check its keys on trakt.tv."), once every call has been refused for half an hour, the last within the hour; a good answer
  from Trakt ends it. Not a 403 made in front of Trakt that says so (cf-mitigated). Background work says what waits for Trakt,
  once, on its Trakt group's line: "3 changes waiting for Trakt. They go by themselves." ("3 changes go to Trakt by themselves then."
  while Trakt has asked the hub to wait), or, with nothing waiting but someone's look Trakt did not answer, "Trakt isn’t answering just
  now. The hub tries again by itself." (The Trakt sync row no longer adds "· 3 waiting to send", which said the same.) The cause is
  the sync's reason as kept (`why`): the words for each refusal are in one place (src/data.ts, TRAKT_REFUSED, MDBLIST_REFUSED), so the
  rule and the page read the same; no migration. A reason someone has to act on is said over the daily look's own older failing.
- Who can act on each Trakt status: 401 (sign-in lapsed or taken back): the person, by signing in again (already a line). 403: the
  hub's own Trakt app or key (whoever runs the site), or Trakt's edge turning an address away; never one person. 420: the person (fewer
  items, or Trakt VIP). 423: the person, through Trakt's support. 426: the person (Trakt VIP), or the hub, if it calls something only
  VIP accounts may. 429 and 5xx: nobody; they go by themselves.
- Amended 11 Dec, by the owner: someone's history copy stopped for a day (whatever the cause, Trakt not answering included) and their
  history not yet back in their apps after their setup was made again both put themselves right, so they left Needs a look and its
  notification (before, "Bringing in their history has stopped for now. ..." and "Their history from before their setup was made again
  hasn’t reached it yet. ..."). Background work says each, by name, on its Trakt and MDBList group, as it says Trakt not answering:
  "Copying Ada’s watch history has stopped for now. It tries again by itself." and "Some of Ada’s history isn’t back in their apps yet.
  It keeps trying by itself." (src/data.ts, backgroundNotes). Their own page says the second as "Some of your history isn’t back in your
  apps yet. It keeps trying by itself."
- Amended 11 Dec, by the owner: someone's apps that keep failing to sign in are the manager's to look at. Each time the hub's sign-in
  for them is refused by their server, or its brake holds it (worker/front.ts, mint), it is noted by hub and person (rows_cache
  `signin-failing`: the first failure since the last good sign-in, and the latest; a write at most every five minutes from each running
  copy); a good sign-in lets it go. It is a line, and told, once failures span half an hour with none good since, the latest within a
  day (SIGNIN_FOR, SIGNIN_LAST): "Their apps can’t sign in. Check their account on the streaming server." A single failure, or one brake
  hit, is not. The app itself is told "Couldn’t sign in just now. Try again in a few minutes." (it was "The server behind this hub did
  not accept the sign-in"). A sign-in to a setup kept ready on another listed server is neither noted nor lets it go.
- Amended 12 Dec, by the owner ("isn't the ultimate goal to be consistent?"): a call Trakt refuses for something someone can put right
  is held, never dropped, so what was played or changed here reaches Trakt, late if need be (worker/trakt.ts, HOLDS: 403 the hub's
  own app, 423 their account locked, 420 a list or their watchlist full). Before, these counted as taken and left the outbox, and Trakt
  kept differing from the hub and their server for good. Now each is kept with its status (`held`, migration 0095); it is never let go
  after a week, as a call Trakt did not answer is; tried as any other on its first day, then once a day, and at once when Trakt takes
  the hub's calls again (403) or a removal from that list lands (420). A call that waited behind one held, never tried, is not let
  go for its age either: it is tried once its turn comes, and let go only if Trakt then does not take it for a week's age. A stop goes to history at the time it ended, as any late stop.
  A call held for a full list stands aside, so the plays behind it go on; a removal from that list takes the same titles out of the
  held add, so it never puts back what was taken off after it. One held for the hub's app or a locked account holds the person's line
  in its order, as everything of theirs is refused alike. A look at their history (sync.ts, drift.ts, level.ts) does not wait for a
  list change held for a full list; the look at their watchlist (hearts.ts) waits for it, as it does for any call. Their page says why,
  with how many wait ("2 changes waiting for Trakt. Trakt has locked this account. Trakt’s support can unlock it."; for the hub's app,
  "... They go once Trakt takes the hub’s calls again."); the manager's Background work count leaves held calls out, as they do not go
  by themselves. 426 (VIP only) is still let go: nothing the hub sends needs VIP. Trakt asking them to sign in again is not held here:
  the outbox lets those calls go, and once they sign in again the plays are offered (level.ts, the offer), as before.
  Each refusal is still logged ("trakt refused", the method, the path with no ids, the status).
- Confidence: Trakt's statuses read from its API documentation, none yet seen in prod's logs; MDBList's as worker/mdblist.ts, checkKey,
  reads them.
- Code: `src/data.ts` (needsOf, hubNeedsOf, backgroundNotes, SIGNIN_SAID, TRAKT_REFUSED, MDBLIST_REFUSED, actsOn, MEMBER_KINDS), `worker/front.ts` (mint, signInFailed), `worker/sync.ts` (match), `worker/trakt.ts` (heard, APP_REFUSED, ACCOUNT_REFUSED, attempt, REFUSING), `worker/members.ts`, `worker/needs.ts`, `tests/api.test.mjs`, `worker/carry.ts` (mdblistFailed), `worker/mdblist.ts`, `worker/drift.ts`, `worker/api.ts` (syncsOf), `src/pages.tsx` (Background, Trakt), `tests/aiom.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), For the manager (Needs a look, Background work).

### D-ST-3 Falling behind means work someone waits on waited for a run
- Decided: 25 Dec, by the owner.
- Reason: Background work said "The background work is falling behind: it had work in 8 of every 10 runs for 3 days. Running it every
  minute (RUN_EVERY_MINUTE) lets it keep up." on prod, where 210 to 264 of the 288 runs had work every day from 18 to 25 Dec (measured,
  the `used:` rows). A run counted as used when any step had work, and the list of steps ends with fillers that run only in a run
  nothing else needed (the kept copies, history copies, ratings, the weekly looks), so a busy share may be fillers soaking up spare
  runs, which is their job. Nobody could tell real lag from that, and running every minute costs five times the runs: more of the Free
  plan's 5,000,000 database reads a day, and more Trakt calls, which already come back 429 (Trakt held this copy 2.1 to 3.8 hours a day
  that week: the `trakt-waited:` rows).
- Rule: each step of the background run is time-sensitive or a filler, said next to the list (worker/steps.ts, `late`: how long its
  work may wait for a run). Time-sensitive: someone waits on it. 10 minutes for a server move, a Home change reaching the apps, a
  change to someone's picks; an hour for the servers kept ready and the syncs (Trakt to apps, watchlists); 4 hours for the day's picks
  and rows, the day's look at Trakt and MDBList, MDBList's gaps, what is going on in film, and a saved film now out. Fillers: the kept
  copies, history copies, ratings, the weekly looks, the hub's folders, bringing places level (long, with its own bar) and the year in
  review (nobody waits on it until its evening). A step that shares the run never takes one. Each run, the step that took it is counted
  for the UTC day (`took:<day>:<step>` in `runs`: the runs, how many it threw in, and for a time-sensitive step the longest its work
  waited), in the run's one closing batch, kept a week as `used:` is. How long work waited for a run: since the step last had nothing
  waiting (tried and found none, resting after a fault, or doing only spare work: one row for the copy, rows_cache `#site` `#hub`
  `steps-idle`), or since the work came due when the step knows it (Recommended, Up Next and New for you a day after they were last
  worked out, from their hour; a saved film's look a day after the last), whichever is later, less the one run anything waits for. A
  time-sensitive step's own spare work (the day's picks looking titles up ahead, with nobody to pick for) is counted apart as spare.
  Yesterday is said from the step whose work waited longest for what it may: up to half, "Background work kept up yesterday, with room
  to spare."; up to all of it, "Background work only just kept up yesterday: Trakt sync: Trakt to apps waited up to 40 min to run.";
  past it, "Background work fell behind yesterday: Daily rows waited up to 5 h to run.", with how the runs went on hover. The warning,
  and its advice (running every minute; once every minute already, a second copy of the site), only when such work waited too long on
  each of the last three days: "The background work is falling behind: on each of the last 3 days, work someone was waiting for waited
  too long to run (yesterday Daily rows, up to 5 h). Running it every minute (RUN_EVERY_MINUTE) lets it keep up." Show jobs lists
  yesterday's runs by job: the work someone was waiting on, the work with time to spare, and the runs with nothing to do. A day from
  before this (no step counted, yet runs had work) says nothing.
- What prod said before the change (read 25 Dec, 20:15 UTC; read-only): no step was counted by run before, so how long work waited is
  known only where its own rows keep a time. The day's picks (pick_days, each person's last layout of the day): on 18 to 23 Dec the
  morning's picks, from 05:00 UTC, reached their last person 2.6 to 3.9 hours later at five-minute runs (inferred: the block of
  layouts from 05:00 on; one at 5.6 hours on 22 Dec may be a later layout); after a deploy that changed how picks are made (15:23 UTC on
  25 Dec) all 17 were picked again over 4.4 hours.
  At that moment the syncs were all within their turn (five people synced, the longest 35 minutes since their last look, each due every
  20 or 60), no Home change and no call to Trakt was waiting. So: under this rule most of that week reads "only just kept up" from the
  day's picks, 25 Dec "fell behind" from that deploy, and none of it is the fillers. Inferred, not measured, for the steps after the picks
  (Recommended, Up Next): their times are overwritten as they are worked out again.
- Confidence: the rule, told by the owner; the limits (10 minutes, an hour, 4 hours), chosen here from what each job tells people (Home
  changes within 10 minutes; a sync about every 20 minutes) and from the week's picks, not measured against anyone noticing.
  Not known: how long a step later in the list waited, for work that came due while the steps before it took every run, when the
  step cannot say when it came due (the time since it last had nothing waiting is the most it can be). A change to someone's picks
  takes one run in two by design, and the other counts as nothing waiting.
- Code: `worker/steps.ts` (Step.late, NOW, SOON, TODAY), `worker/index.ts` (scheduled), `worker/util.ts` (TOOK, IDLE_AT, SPARE,
  dueSince), `worker/foryou.ts` (forYou), `worker/recs.ts` (recommend), `worker/ahead.ts` (ahead, nightly), `worker/available.ts`,
  `worker/api.ts` (tookOf, jobsOf), `src/data.ts` (STEP_JOBS), `src/pages.tsx` (runsOf, Background), `tests/aiom.test.mjs`,
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), For the manager (Background work).

## Words on the site

### D-UI-1 The house words: plain, and one word for one thing
- Decided: 11 Dec, by the owner (a sweep of the words the hub's own build had let into what people read).
- Reason: words that made sense inside the hub ("played here", "picked rows", "reporting plays", "next in line", "passes its check",
  "count again", "interest", "the hub's budget", "the streaming server") reached people who never see the inside. A member read "here" as
  this website, not their apps; "It acted" said nothing of what happened.
- Rule: user-facing words (the site, the apps' messages, notifications) use these, everywhere, in the same change that adds a line:
  - "here", meaning where someone watches: **your apps** ("Watched in your apps", "Trakt and your apps"). "Here" stays for this site.
  - picked rows, For you places: **daily rows** ("A daily row", "Your daily rows also learn from what you watch on Trakt"; the pill
    before one on Home is "Daily · Row 2", and a place whose first pick is on its way reads "Ready soon", 11 Dec).
  - counted, counts for, count again: **marked watched** (history), **allow** / **Allow again** (what someone left out of their daily
    rows), **ranks higher** / **wins more often** (the order of kinds).
  - reporting plays: **sending your progress** ("Looks like you’re watching on Strand, but it isn’t sending your progress.").
  - interest (a download): **shapes suggestions** ("Downloads shape your daily rows, but are never marked watched ...").
  - live, next in line, kept ready, passes its check: **in use**, **backup**, **ready**, **working** ("Backup · Ready", "Yeb is now in
    use for Home: Midnight stopped answering.", "Yeb isn’t working: Home has one backup fewer.").
  - the manager's notification titles: **Switched Servers** (it acted by itself) and **Needs a Look** (it needs them).
  - Notification titles are in title case (Apple's Human Interface Guidelines; owner, 11 Dec): principal words capitalized; a, an,
    the, and, but, or, for, nor, to, of, in, on, at, by and with lowercase unless first or last; no ending punctuation ("Daily Limit",
    "Your Apps", "Notifications Are On", "A Test", "AIOHub: Needs a Look"). Their bodies stay sentence case, and so do the site's
    headings and buttons. (Watch-session titles are D-WT-1's.)
  - Bringing in history: **Copying watch history**.
  - The database's reads: "AIOHub has used 72% of today’s database allowance."
  - Never in a member's words: servers, the streaming server, debrid, the hub's daily budget (a member sees their own daily limit as
    hours of watching a day), a setup made again. These stay in the manager's words where they are the manager's to act on.
  - Kept, by the owner: "the hub" where people use it ("Shared with the hub", "Couldn’t reach the hub", "Leave this hub", Hub code).
  - Amended 27 Dec, by the owner: **the manager** is the handle for whoever runs the hub ("Set by the manager", "Only the manager can
    see that"; a handle, not a concept to explain), and **the hub’s manager** where a circle is in the sentence, since a circle has
    managers of its own ("The hub’s manager made you a manager of Den."). **Stream** is the word for each playable file an app lists
    for a title, never "version" (code keeps its names). **Circle** alone, never "profile circle". The two servers are the **Home
    server** and the **Stream server**, card titles and prose alike. **Your apps**, never "the player" for the app (the player is still
    the video screen: "Leave the player", "In the player"). Recommendations, in public copy, for what the house calls picks; a control
    that names a row keeps its name (Kinds of pick, Today’s pick). The cast in docs and the preview: Sam (the manager), Nora, Theo,
    Jonah and Priya ([A week in one hub](story.md)).
- Style: plain, short, they/them for a person, never an em dash, never the hosting company's name, never "Smart".
- Code: `src/data.ts` (PLACE_SHOWN, MEMBER_KINDS, needsOf, feedOf, aboutRow, pillOf), `src/home.tsx`, `src/settings.tsx`, `src/pages.tsx`, `src/push.tsx`, `src/graph.ts`, `worker/members.ts`, `worker/failover.ts`, `worker/front.ts`, `worker/push.ts`, `tests/browser.mjs`
- Home: [features.md](features.md).

### D-UI-2 A value people type by hand is shown whole, and every Copy copies at once
- Decided: 25 Dec, by the owner (reported: the Username's Copy in a person's sign-in details did nothing, and the server address was
  cut off on a phone, in sheets too).
- Seen: Connect's copy helper was curried (`copy(text)` gave back the handler): its Server button passed `copy(address)`, right, but
  its Username button `() => copy(name)`, which made the handler and dropped it, so nothing was copied and nothing said. Advanced (Hub,
  General) had the same curried helper, used right; the circle sheet a plain one; the rest wrote to the clipboard inline. `.creds code`
  was set to one line ending in an ellipsis wherever the window was over 560 px: a phone on its side, a tablet, and every sheet on a
  wide screen (the sheet is narrow, the window is not). An address longer than its box ended in "…", and a cut address can't be
  typed into a TV.
- Evidence: the source as of dbc69794; the ellipsis seen in the preview 700 px wide.
- Confidence: read from source, and seen.
- Rule: every Copy goes through one helper that copies when it is called (src/ui.tsx, copyText), so a button's handler calls it
  (`onClick={() => copyText(value, toast)}`); a Secret's own Copy writes as before. A value someone may type by hand into another
  device (a server address, a username, a password once shown, an ID, an invite link, a recovery code) is shown whole at every width:
  it wraps, anywhere if it must, and never ends in an ellipsis. Its buttons stay where 1fabc156 put them: beside it, and under it at
  the right on a phone, the password's too (it had stayed in a narrow column beside its three buttons there, by a rule that outranked
  the phone's).
- Code: `src/ui.tsx` (copyText), `src/pages.tsx` (Connect, CircleSheet, Advanced, AppGuide, Invite, BackupSheet, AccountPage,
  SetupPage), `src/styles.css` (.creds, .secret, .share-text, .codes), `tests/browser.mjs` (copiedOn, credsShown)
- Home: [features.md](features.md).

### D-UI-3 Switch profile is the one name for taking someone off a shared TV, everywhere
- Decided: 27 Dec, by the owner (with Connect rearranged into three sections).
- Seen: the same act had two names. On a circle's card, whoever manages it pressed Switch profile beside a TV (the owner's chosen name,
  26 Dec: learned:D-PE-11); on a member's own Connect, the button beside a circle TV on them said Sign out, with "Sign yourself out of
  Den TV?". Both send the TV to its circle's profile picker, still signed in to the circle. Sign out beside it read like signing the TV
  out of the circle, which only whoever manages it can do, and which Sign out on the circle's card does.
- Confidence: told by the owner; read from source.
- Rule: wherever a TV signed in with a circle's login is taken off the person on it and sent to choosing who's watching, the button is
  **Switch profile**, its question "Switch profile on Den TV?" with "It goes to choosing who’s watching." (after "Ada is on it now." when
  it is someone else's page, or the circle's card), and its toast "Den TV is choosing who’s watching". The words are the TV's own and
  never name the circle. **Sign out** stays for what ends a sign-in: an app signed in with someone's own login, and a TV signed out of
  the circle altogether from its card. Only the name is shared: the member's button is still their own sign-out of the TV (a member who
  doesn't manage the circle may use it on a TV on them), and the card's is whoever manages it.
- Code: `src/pages.tsx` (Connect, CircleSheet), `src/sample/fake.ts` (toPicker), `tests/browser.mjs`
- Home: [features.md](features.md), Connect and Profile circles.

### D-UI-4 A login card is a label over each value and its copy; what changes the login is a link under it
- Decided: 27 Dec, by the owner (asking why the server, username and password each took three rows on a phone).
- Seen: on a phone the card stacked each item as its label, its value, then its buttons, each on a row of its own, and the password's
  Rotate sat among Show and Copy. The server address broke wherever it ran out of room, the last character of the hub's code alone on
  a line.
- Confidence: told by the owner; seen in the preview at 390 px.
- Rule: on every screen, each item of a login card (Connect's app login, a circle's login, Advanced's keys) is two short rows: its label
  small on top, then its value with its Copy (the password: dots, Show, Copy) on one row. Rotate is a link in the note under the card
  ("Rotate the password to sign every app out.", or for a circle "…every device on this login out."), with the same confirm. The server
  address wraps only where it reads naturally: before "/h/" and its code, else after "https://" or before a dot of the host, never
  inside a word or the code (Address); a prod-length address fits on one line on a computer and in two on a phone.
- Code: `src/pages.tsx` (Address, Connect, CircleSheet), `src/styles.css` (.creds), `tests/browser.mjs` (credsShown)
- Home: [features.md](features.md), Connect.

### D-UI-5 A circle's login is used by devices, not only TVs; each device shows an icon for its kind
- Decided: 27 Dec, by the owner (asking "are they only TVs?").
- Seen: on prod, the five devices signed in with a circle's login were two Android TVs, an Android phone, a desktop app and a browser
  (AIOStreams' own apps), while every line about them said TV.
- Confidence: told by the owner; counted on prod by the coordinator.
- Rule: every line about what is signed in with a circle's login says device ("Devices signed in with its login", "It’s asked only on a
  circle’s devices", "sign every device on this login out", the PIN wait, the Worker's refusals, the notification "Your profile opened on
  a circle device"). TV stays where it is literally one: a device's own name (Lounge TV), Quick Connect's "(TV, phone or computer)", an
  app's name. Each device on Connect, on a circle's card and among their own sign-ins alike, has a quiet icon for its kind (deviceKind,
  read from its app's and device's names: TV, tablet, phone, browser, laptop, else a plain screen).
- Code: `src/data.ts` (deviceKind), `src/pages.tsx` (DeviceIcon, Connect, CircleSheet), `tests/browser.mjs` (deviceKind on real names)
- Home: [features.md](features.md), Connect.

### D-UI-6 Every list that grows ends in the same add: one dashed "+ …" button
- Decided: 27 Dec, by the owner ("the add should be the + greyed dash thing we established elsewhere", asking where else it differed).
- Seen: the dashed wide button was only a CSS class (`.ghost.wide`) on two buttons, People's + New group and + New circle, each opening
  a sheet. Lists made after drew their own: Avatar packs an always-open "Add a source" card, Servers a small "Add a server" button
  opening a sheet, Stream sources an always-open field ("Add another by its manifest link"), and Add a row's sheet an always-open "From
  a link" field. A failure was said four ways: a line under the field, a red toast with the sheet left open, a toast, or nothing (a list
  already on Home).
- Confidence: told by the owner; read from source.
- Rule: a list people add to ends in the same button, for consistency: one wide dashed button, "+ " and what it adds ("+ New group",
  "+ New circle", "+ Add a pack source", "+ Add a server", "+ Add a source by link", "+ Add a list by link", "+ Connect a debrid
  account", "+ Add or invite from the hub", "+ Add someone to Family", "+ Add a row", "+ Add a passkey"). That button is the rule. Where
  its form opens follows what the form needs, case by case, and is not part of it. Most open AddRow's form (src/ui.tsx): the form's
  name, what the add needs (the hint the page had), its fields and its submit, with no Cancel. Where it opens (mine, see Amended below):
  one thing to type opens where the button is (+ Add a server, + Add a list by link, + Add a source by link, + Add a pack source); a
  form with choices to make opens in a sheet named as the button is (`sheet`), the button staying where it was (+ New group: a name and
  what it starts from; + Connect a debrid account: a service, its key and where to get one; + New circle: people to tick). A circle's own
  "+ Add or invite from the hub", in its sheet, opens in place there (a sheet over a sheet would be one too many), straight onto its
  list of people, its finish (Add now, Send invite) showing only once someone is picked, inside the pick; with nobody picked, the list
  closed (Escape, a tap away) or the last chip taken off, it is the button again. A sheet closes by its × or Escape. A form in place
  closes by Escape, or when focus leaves it while it is empty (a tap or a Tab elsewhere); with something typed in it, it stays open, so
  nothing is lost. Closed, focus goes back to the button, unless it went on to something else (Escape closes the innermost thing open: a
  people pick's list inside the form alone, a form in place in a sheet without the sheet). Added, it closes;
  refused, it stays open with the refusal in its own words under the fields, never in a toast. A form with two ways to finish has the
  second beside its submit (`also`: a circle's Send invite beside Add now, which is the hub manager's alone, learned:D-PE-8). Where an
  add can't be made, the button is not drawn: at the most avatar sources a hub can have, the line that says so stands in its place; a
  server list with none in use has none (the first comes from the site's setup, and a backup needs one to stand behind); with every
  debrid service connected, or everyone in the hub in a circle already, there is nothing left to add. No list starts with its form open:
  the only lists that can be empty are those, a group's people (a new group), passkeys (none until one is added), the manager's circles
  (optional; People says how they are made), avatar sources (emptied on purpose; the reset beside the heading brings the gallery back)
  and debrid accounts (reached by no path in the site: setup connects the first and Disconnect is never offered on the last; should a
  hub get there, the list says nothing plays until one is connected, above the closed button, as every list has it), so an open form
  would only be in the way. Three adds open no AddRow form and are its button alone (AddButton), drawn the same at the end of their
  lists: "+ Add someone to Family" at the end of each group's people, opening the Add someone sheet it always had; Home's "+ Add a row"
  above the rows (moved there the same day: the owner, "add row is at the bottom but adds to the top"), opening the Add a row sheet (a list to pick from, each pick an add; for someone who may not add rows, the
  quiet line saying who can turn it on stands in its place); and "+ Add a passkey" under the passkeys, which asks the browser at once
  (its prompt is the form; what a passkey does is a muted line under it, and a failure a toast, as before). A sheet closed puts focus
  back on the button it came from. Other shapes stay as they are: Activity's "+ Add" chip (a pick's), a person's circles' split bar on
  Connect (+ New circle, Join with a code, Add to a circle: the owner sees nothing wrong with it), a circle member's "+ Manager" (a
  role), a debrid account's Replace key (a change to a row), the one-slot fields (an API key's Connect, the notifications address),
  Trakt's "Add them" offers, the passkey offer after a password sign-in, and what makes a new one in place of the old (New link, New
  code, New password). The browser test names every list with its button and where its form opens, and checks it is AddRow's or
  AddButton's; no other page draws `ghost wide`.
- Amended 27 Dec, after the owner found the in-place New circle tall with its people to tick: it went back to a sheet, and the two adds
  still drawn their own way, the debrid accounts' always-open Connect row and a circle's always-open "Add or invite from the hub" card,
  moved onto AddRow.
- Corrected 27 Dec, by the owner ("it wasn't my rule to open in place, but to have the button, being consistent"), on finding "Add a
  passkey" drawn its own way and asking what else was: the rule is the button, and no form moves for its sake. People's "+ Add someone
  to …" avatar tile, Home's "+ Add row" (a primary button in its heading) and the Add a passkey row with its own Add are now the dashed
  button ("+ Add someone to Family", "+ Add a row", "+ Add a passkey"), each opening what it opened before.
- Amended 27 Dec, on two questions of the owner's, the calls left to me. Of a circle's add: "there's a cancel there, what value is
  there to returning to the old view? if tapped, why cancel and return to the add?"; and of where adds open: "some of these add type
  things that open in line, is in line better or the old modal-y? like new person, new group". What follows is mine, not the owner's
  rule (theirs is the consistent dashed button alone). Cancel is gone from every add form: all it did was go back to the button, which
  Escape, a sheet's × and leaving an empty form do already. Where a form opens follows its shape: one thing to type, in place; choices to
  make, a sheet. So + New group and + Connect a debrid account moved to sheets, as + New circle is; Add someone keeps its own sheet. A
  circle's + Add or invite from the hub opens straight onto its people, the extra step of pressing the pick gone; Add now and Send invite
  (Send invite alone for a circle manager who doesn't run the hub) show once someone is picked, held inside the pick (Picker's
  `actions`), so pressing one doesn't fold the list and move the button under the finger. Unticking the last person while the list is
  still open keeps the list (a pick still being made); it is the button again once the list closes with nobody picked (Picker's
  `onIdle`).
- Amended 28 Dec, on a fact check that found four forms still with a Cancel; each call is mine. How a form in place closes is now one
  hook, `useInPlace` (src/ui.tsx), that AddRow and the one-field forms below share: Escape, or focus leaving while empty, with focus
  going to another tab or window (a link the form opened, a switch of apps) not counted as leaving, so a field is still there on the
  way back. Each form, and why:
  - MDBList's Connect (a person's accounts): one field, the key. Cancel only went back to Connect, so it is gone; the field takes the
    focus as it opens and closes by Escape or when left empty, focus back on Connect.
  - A source's Configure (Stream sources): one field, the new link its page gives. Same: Cancel gone, closed by Escape or left empty.
    Going to the configure page it opened does not close it, which is the point of it.
  - Watched with… (Activity): a sheet of people to pick. Cancel did what its × does, so it is gone; Ask or Save is its one finish.
  - The custom stream label (Sources, How a stream is listed): two boxes, not an add, so the button stays where it throws something
    away. It is Discard in both cases now, greyed until the boxes are changed, and it puts back what they started with (the custom label
    saved, or the label in use to start from); it no longer closes anything. Cancel, shown while writing a first custom label, only went
    back to the label in use, and the label choices above already do that: the one in use, pressed again, closes the boxes and saves
    nothing. A line under them says so ("Full stays in use until you save. Pick it above to leave this.").
  - Replace key (a debrid account, SubSource, TMDB, MDBList's hub key): found on the way, with no Cancel but no way to close either; its
    field now closes as the ones above do, focus back on Replace key.
  Cancel stays where it is a real answer: Confirm's (a question such as "Disconnect Trakt?", whose safe answer sits beside the other),
  the picture preview's (Use this picture or Cancel, named in D-PX-3, which is the owner's), and a circle's invitation's (it cancels
  the invitation).
- Amended 30 Dec (learned:D-HM-6): Add a row's sheet, and a country's or language's after it, stay open for several picks, and their ×
  reads Done once a row is added. Still one way out of a sheet, in the same place; the label says the picks are finished.
- Code: `src/ui.tsx` (useInPlace, AddRow, AddButton), `src/activity.tsx` (Picker, PeoplePick, WatchedWith), `src/pages.tsx` (Passkeys, CirclesAdmin,
  useNewCircle, CircleSheet, PeoplePage, AvatarPacks, ServerList, MdbList), `src/settings.tsx` (SourcesEditor, StreamLabel,
  SubSourceKey, Catalogs), `src/home.tsx` (HomeEditor),
  `src/styles.css` (.add-form), `tests/browser.mjs`
- Home: [features.md](features.md).

## The source graph
- Placed: where what it adds lands (mine, from the owner's note on Add a row, 27 Dec). A list that adds at its end has its add at
  the end; Home adds a row at the top, so its add is above the rows.
- A circle's **+ Add or invite from the hub** (27 Dec, the owner: "why there?") sits right under Members, with the invitations it
  sends beside it; **Share a link or code**, for people to join on their own, comes after. It had been filed under the link card as
  a third way to invite.

### D-GR-1 An input reaches a node directly or by a tick, and the graph says which
- Decided: 13 Dec, by the owner, on a read of the graph against "ticker(changed input)": an input reaches a part DIRECT (the change
  is the signal) or TICKED (a clock, a daily cap, a quiet wait, an age, a refresh behind an ask: the tick is the signal, and the
  change waits for it). Keep the graph's shape (docs/dev/graph.md, step 4: not a generic engine).
- Seen (13 Dec, a read-only look at the hub's own records; the raw evidence is kept privately): finishes sent to Trakt minutes
  before, with the person's kept Up Next page hours old. The page is read again only behind an ask once past its 300 s, so the first
  open after a finish answered the old page, and AIOMetadata then kept that answer for the row's cacheTTL (300 s). Marking the page
  stale alone would not have done: an ask answers what is kept whatever its age. A remake of the kept copies never asks their own
  lists, so it did not help either.
- Rule:
  - Up Next after a finish, Trakt connected: Trakt's 2xx for an episode's stop at 80% or more (at once, or late from the outbox)
    has Up Next's one page read: once a person, at the end of the try that sent it (after every call of that try), and only after
    what Trakt was told is noted, so an app's tick straight after the stop finds the title told as watched and adds no second
    play. Never sharing a read begun before it. One Trakt call a finish, counted with the try's calls (none once the try made its
    own: BATCH), only where a page is kept already (someone whose Up Next was never asked for has nothing read), under Trakt's
    wait and refusals as any read; a read that fails leaves the page and its time as they were.
  - Not known: whether Trakt's Up Next has the finish the moment Trakt answers the stop (it is worked out on Trakt's side; nothing
    here or in Trakt's reference says how soon). So the page read is kept as if a minute short of its age: the next ask after a
    minute reads it again behind, and a Trakt that lagged is put right within a minute rather than the page's five (and AIOMetadata's
    own five after it).
  - A change declared direct is taken at any hour: before the day's hour (04:00, RECS_HOUR) the Recommended and Up Next step takes
    whoever a change marked (a finish Trakt does not hear of; a save that moved their content limit or Watched titles), found by one
    look by kind (of people still in the hub), and nobody else; a mark the step cannot take (their hub's or group's Home not found)
    is let go, so no run before the hour reads everyone for it again.
  - Their activity is stamped (`played`) for a call Trakt took late only when it changed a list a row is made from (history,
    watchlist, dropped shows, a list of theirs). A start, pause or stop, or a spot cleared, changes what Trakt shows them watching
    and its paused spots, which no row reads, and the app's own report stamped their activity as it came.
  - The declaration says how each input arrives: an edge's `tick` (`ask`, `window`), an age's `by` (`ask`, `run`), the kept copies'
    outside `cache` (AIOMetadata's cacheTTL). Every statement that marks a node stale is written from worker/graph.ts (MARKS), and
    a test holds it there.
- Cost: one Trakt read a finished episode for someone with Trakt connected and Up Next kept (a few a day each); one look by kind
  a run before the day's hour (two kinds, one row a person); a save reads its hub's people and Recommended rows once more (one
  batch) and writes a mark only for those whose limit or Watched titles moved. Fewer writes and AIOMetadata calls: no stamp for a
  scrobble taken late, so no remake of the kept copies or history copy for one.
- Left as they are (declared, not changed): the kept copies wait for a run nothing else takes after something moved, and a row the
  hub makes anew reaches a kept copy only at the next open past its age, behind AIOMetadata's cacheTTL.
- Code: `src/graph.ts` (Edge `tick`, Node `by` and `cache`; pages on `played`, recs on `rows`, shelf on `mylists`, setups on
  `picks`, `shelf`, `services`), `worker/graph.ts` (MARKS, Where), `worker/rows.ts` (nextAgain, pageDue), `worker/trakt.ts`
  (LISTED, told, Took, nextReads, read `fresh`), `worker/front.ts` (scrobble), `worker/recs.ts` (marked, unmarked, limitsMoved, recsDue), `worker/ahead.ts` (nightly), `worker/shelf.ts` (shelfDue,
  shelfAgain), `tests/api.test.mjs`, `tests/aiom.test.mjs`

## The test suite

### L-TS-01 A test never rests on the wall clock or on the order things arrive in
- Tags: tests, clocks, races
- Seen: on 9 to 11 Dec the suite failed now and then with no change to the code, each time by a test that read the wall clock or
  took the first answer to come for the last one:
  - a timing bound in milliseconds (api, search's words and a long history) failed under load: the same work took three times as
    long on the machine's slow cores (`taskpolicy -c background`) as on its fast ones;
  - a wait Trakt asked for (Retry-After 1: about two seconds) ran out between two looks the test expected inside it on a run four times
    slower than usual (aiom2, 11 Dec 14:00), and most tests after it failed on what it left behind;
  - a film finished in a sync test was due a re-pick of her daily rows, which reads her Trakt; whether the cron made it there rested
    on how many of her three a day the tests before had used, and on a slow run it did (aiom2, 11 Dec 14:28: Trakt read where the
    test said nothing is, then her rows found already picked by the For you tests, 38 failures);
  - a page saves 0.4 s after the last change: on a slow run the hub's Home was saved before the test kept it, on a quick one after, and
    a later step put a row on either side of a pick place (browser, Home rows order);
  - a line fetched by a read of its own was checked as soon as the page's first read had drawn (browser, Needs a look);
  - the device to rename was the first in a list ordered by when each was last seen, to the second: two sign-ins in the same second
    or in two came in either order (api, an episode kept where it was last reported from);
  - two play reports 300 ms apart had their work after the answer overlap, so the copy counted for the other person began at the
    second report (aiom4, watching together: 301 s off);
  - "in about N hours" was worked out before a reload and compared with what the page drew after it, and the day's counts were written
    for the day the part began (browser, busy day, near half hours and midnight); a shuffled row read "today" by the wall clock
    (aiom, shuffle on any row).
  - Not every failure listed then was one: "Home moves by itself" failed only after an earlier test had found the Worker not answering
    for a minute, on runs where the machine was loaded.
- Evidence: the kept logs of the failed runs (`kept/` beside the suite tool, 9 to 11 Dec) and suite-times.tsv; each fix run three times
  in a row green, and the clock-dependent ones again with the run's clock shifted (AIOHUB_TEST_SHIFT, as a fraction of a day: before
  the pick hour, and across midnight).
- Confidence: measured (the logs; the timing on fast and slow cores); the overlapping reports and the re-pick's cap inferred from
  the logs and the code.
- Led to: the rule for every test: a time a test asserts on comes from the test's clock (a cron run's `time`, a report's x-test-ago,
  a row read's x-test-ago, the shifted clock), never from a reading of the wall clock taken at another moment; a wait is for the thing
  itself (a line, a saved row, the Worker's work after its answers: `idle`), never a pause of a guessed length or the first answer;
  a list is picked from by what identifies the item, never by its place in an order that can tie; a cost is measured against a
  yardstick measured beside it, never in milliseconds; a wait the code is told about (Trakt's) is made long enough for the test and
  ended by the test, and a change the tests make behind the Worker's back is read again by it (tests/entry.ts); a finish's re-pick of
  someone's daily rows, which reads their Trakt, is let go in a test about something else rather than left to the cap of three a day
  that earlier tests may or may not have used; and no test straddles midnight (offMidnight: the api and aiom parts wait out the last two
  minutes of a day before a test, the browser part the last five before each part that writes the day's counts). The clock-shift hook
  works again (it threw on every request since the reads tracker read a property it did not have), takes fractions of a day in whole
  seconds (a fractional unixepoch() made a page kept an hour ago a fraction short of due), and moves the browser's pages' clock too (a
  service worker keeps the device's: its notifications are dated by the run's clock in the test).
- Code: `tests/entry.ts` (shifted, the sql route), `tests/local.mjs` (offMidnight), `worker/trakt.ts` (forgetPause), `tests/browser.mjs`
  (newContext, resetShown), `tests/api.test.mjs`, `tests/aiom.test.mjs`

### L-TS-02 Runs side by side claim their ports, and a browser check reads the page's clock and waits for what the page does after drawing
- Tags: tests, parallel runs, clocks, races
- Seen (27 to 30 Dec, failures on unchanged main): two checkouts' browser parts, each moved off ports another run held, moved to the
  same ports (9121, 9120) at the same moment: one Worker could not start and that part's tests ran against the other's hub (failing at
  "setup code"), and each part's stop took the other's Worker down. The manager's pages run 186 s ahead of the test process from the
  Background work check on (a clock installed and moved on in one page is its whole context's), so lines saying when the day starts
  again failed within three minutes before a half hour. Focus put back after a close, and dnd-kit's sorting, both land a frame or more
  after what the test waited for, so a look or a release at once came between on loaded runs.
- Led to: tests/run.sh claims a part's ports (a link a port in /tmp/aiohub-ports naming the run's pid, taken over when that run has
  gone) before it takes them, moving past a claimed port as past a held one, and stops only its own processes; browser checks read the
  page's clock for its lines (pageNow), wait for the focus (focusOn), and let go of a drag only after the page has drawn the last move
  (dragTo). Evidence: the kept logs, the builders' /tmp/aiohub-test-* notes, a probe of a context's clock, and repeated runs two at once
  at a load of about 190 on 10 cores.
- Code: `tests/run.sh` (claim, release, stop), `tests/browser.mjs` (pageNow, focusOn, dragTo)

## Stream addons

### D-AD-1 A configurable source offers Configure, and its new link replaces the old through the same checks
- Decided: 25 Dec, by the owner.
- Reason: an addon whose setup lives in its install link (most Stremio addons) gives a new link each time it is configured; without a
  way in, the manager removed and added it again, losing who had it on.
- Rule: a custom stream source whose manifest says `behaviorHints.configurable: true` (only true; read by api.ts, addon-name) shows
  Configure under the hub's Sources: its install link with `/configure` in place of `/manifest.json` (and what follows it), in a new tab,
  and right there a field for the new link it gives, checked as an added link is (an https manifest.json, the manifest read for its name
  and description, the hub's save validating it again), the source keeping its id, so its place and who has it on stay; a toast says it.
  The link is never shown (the field names its host) nor logged: the page sends it in a request's body (`POST /api/addon-name`), since an
  address asked for is logged with the request, and only that way (26 Dec: the `GET ?url=` kept for older pages went). Built-in sources have no link and offer none.
  Avatar sources are galleries, not addons, and offer none.
- Code: `src/settings.tsx` (SourcesEditor, addonMeta, configureOf), `worker/api.ts` (addon-name), `worker/util.ts` (ADDONS_VIA), `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Custom sources by manifest URL; [running-your-hub.md](../running-your-hub.md).

### D-AD-2 Each stream source added by link is checked every 15 minutes, and its trouble told once to whoever runs the hub
- Decided: 25 Dec, by the owner (approved the 15-minute check).
- Reason: Pithos, a MovieBox stream source on the hub's list, broke silently twice in two days: on 24 Dec MovieBox changed its API, and
  on 25 Dec it answered play with a 23-second stand-in clip, so Pithos returned an empty stream list (with an error stream saying why).
  Nobody knew for about 15 hours. Built-in sources are AIOStreams' to ask, and its server is watched already (D-FO-1); a source added
  by link was watched by nothing.
- Rule: every custom source with a link that is on for someone (the hub's sources, a group's, or a person's still in the hub) is asked,
  every 15 minutes, its manifest and then its streams for The Shawshank Redemption (tt0111161: first on IMDb's Top 250 for decades, in
  every general catalogue, with releases of every kind); a source whose manifest takes only shows is asked for Breaking Bad 1x1
  (tt0903747:1:1); one taking neither (other kinds, or no IMDb ids) has its manifest checked alone. Each call waits 8 seconds, as the
  hub's other checks do (the streams call 15 since 29 Dec: amended below). A check is ok (streams, or the manifest alone where nothing else is asked), "no streams for this title" (none,
  and it never had any for it: no problem), failed (no answer, a status not 2xx, a redirect, not JSON, no `streams`), or found nothing
  (no playable stream, `url`, `infoHash` or `ytId`, where its last good answer had some). An error stream's own words (its description,
  else title, else name) are kept as the reason: one line, links and markup taken out, 160 characters at most. Two problem checks in a
  row is trouble, since the first: one notice ("Pithos isn’t finding streams. It says: “…”", "Pithos isn’t answering, so it adds
  nothing to anyone’s streams for now.") to whoever runs the hub, under its own switch, A stream source having trouble (D-NT-6), kept
  in notes_sent as the hub's own Needs a look line (D-NT-5); not again while it stands, a failure after a run of empty answers
  included. Working again: no notice (the owner's default), the line just goes (since 29 Dec, at the second good check in a row: below); trouble anew is told anew. A new link (Configure,
  D-AD-1) starts its run again; that it once had streams stays. Shown only on the manager's page: a line on the source's row under
  Sources ("Not finding streams since 2:10 AM. It says: “…”", "Not answering since 2:10 AM"), nothing while it works, and the same
  under Status, Needs a look, by its name (Status lists only sources with trouble). Members are sent nothing of it. The link is never
  stored with it (only a 16-character hash, to see a new one), logged, shown in the line or sent in the notice. Its own Background
  work row, Checking stream sources.
- Cost: no new Worker requests: it shares each cron run the Worker is woken for anyway. Each check is two outside calls; a run makes 6 at
  most (three sources, side by side), the longest unchecked first across every hub, so nine sources each quarter hour at the five-minute
  pace and 45 at every minute; a hub with more is checked less often. At most two notices a run (one call to the address and one to
  each device); one held back goes at that source's next check. One read a run for what is due, one write a run that checked; sources
  gone from the list, or off for everyone, are forgotten once a quarter hour.
- Amended 29 Dec, by the owner ("the hub waits 15 seconds per stream source and only treats trouble as over after two good checks in a
  row": "Yes"). Seen 26-29 Dec on the live hub: Pithos, which reaches a computer at home through a tunnel and looks a title up as it is
  asked (up to 12 seconds, then a 2-second probe of the file), was cut off at 8 seconds twice while it worked and said as not answering;
  and that computer, asleep, woke for a moment now and then, so one good check ended the trouble and the next problems started it
  anew: one six-hour sleep sent four notices. AIOStreams and the apps give a source about 15 seconds. The rule now: the streams call
  waits 15 seconds; trouble ends only at the second good check in a row (ok, or "no streams for this title"); one good check while it
  stands keeps it as it was (the line on the row and under Needs a look, its "since", the kind of trouble and the source's words) and
  sends nothing; a problem check between starts the count again, the same trouble, with no new notice. What follows is mine, not the
  owner's rule. The manifest call keeps its 8 seconds: a manifest is a fixed file served at once, and 8 is what the hub's other checks
  and the manifest read for a new source give. The count is kept beside the check (`good`, migrations/0125, only adds), by hub and
  source as the row is. A notice held back (two a run at most, or no device on) goes at a problem check alone, never at a good one
  while the trouble stands. The time it costs: a run's three sources are asked side by side, so the step waits 23 seconds at most for
  them (8 + 15, was 16), and at most two notices after (10 seconds each: devices, then the address), 43 seconds at most in all, inside
  the run's lease (240 seconds).
- Code: `worker/addons.ts`, `worker/steps.ts`, `worker/api.ts` (the state's addonTrouble, `addonsAt`, hub deletion), `worker/backup.ts` (PLACES), `src/data.ts` (HUB_KINDS, hubKindOf, AddonTrouble, addonTroubleSaid, addonToldSaid), `src/settings.tsx` (SourcesEditor), `src/pages.tsx` (NeedsLook, Background), `migrations/0113_addon_checks.sql`, `migrations/0125_addon_checks_good.sql`, `tests/api.test.mjs`, `tests/entry.ts`
- Home: [features.md](features.md), Custom sources by manifest URL; [running-your-hub.md](../running-your-hub.md), Playback and debrid; [PRIVACY.md](../../PRIVACY.md), Stream source checks.

### D-AD-3 A member's page never carries a stream source's link
- Decided: 25 Dec, by the owner (members never see addon links: they can carry credentials).
- Seen: every person's own state (GET /api/state as a member, or the manager's view of a person's page) carried the hub's sources as
  kept, `url` included (worker/api.ts, state: `addons: data.addons`, whoever asked), so each member's browser held every link the
  manager added, with whatever setup or key it carried (D-AD-1). Found while building D-AD-2; read from source, and seen in the test.
- Rule: a person's own state sends each source by its id, name, note and flags, never `url` (api.ts, addonsShown). Their page never
  needs it: Configure, the manifest reads behind it and the health line are the hub's, for the manager (D-AD-1, D-AD-2). One cost: a
  source saved before manifests described themselves shows its old "Added by link." to members until the manager's Sources page has
  read its description once. A page save that sends one of the hub's sources back without a link keeps the link it had (linksKept), so
  a list read without links can never wipe them. The other server addresses were already the manager's alone in a person's state
  (hostUrl, metaUrl, streamsAlso, homesAlso, avatarSources); `traktLink`, sent to everyone, is the Home server's origin with a fixed
  path, no setup or key in it; a person who left gets no sources at all (leftState).
- Code: `worker/api.ts` (addonsShown, linksKept, state), `src/settings.tsx` (SourcesEditor), `tests/api.test.mjs`
- Home: [features.md](features.md), Custom sources by manifest URL.

### D-AD-4 Each stream source that is on shows what it did for the hub, in one line of counts
- Decided: 26 Dec, by the owner, on a mockup they signed off: under each source that is on in Hub, Sources, one line, "Last 30 days:
  offered on 214 titles · found 38 plays · 9 no other source had". It takes the place of the hub's own notes on its built-in sources
  ("The widest reach…", "Just as wide, and the quickest to answer", written once from a staging measurement and true of no hub in
  particular); each keeps a plain line of what it is. Changed 27 Dec (D-AD-5): the card is the bar, the line is "Had streams on N of M
  lookups · played P · K only it had", and Offered on is gone; Found and No other source had stand below as they were counted, now said
  "played" and "only it had". Changed again 28 Dec (D-AD-5, amended): one bar of the hub's plays over the list, and a sentence on each
  source ("Played 49 times, 75% of plays. 2 of them nothing else had.").
- Reason: whether a source earns its place is a question about this hub's watching, and the version record (D-VR-2) already holds the
  answer: which sources offered each title opened, and which one found each play. A source that offers a lot and finds nothing shows it
  in plain sight, and turning it off makes every lookup a little faster.
- Rule:
  - Offered on: titles someone in the hub opened where the source had at least one version (the record's `a` on a version). A title
    three people opened is one title.
  - Found: plays and downloads whose version came from it. A play is a sitting heard playing (`played`), not taken back, and not one
    carrying on a cut one (`follows`, the same play); a download, or a play the app did not report, is a fetch Activity lists
    (rows.ts, interestRule). Both by the word kept with them (`source`), mapped back to the source by native.ts, sourceNames: a built-in
    by AIOStreams' name for the hub's copy ("StremThru Store") and Activity's word ("Library"), a source added by link by its own name.
  - No other source had: of those, the ones whose person and title's record holds no version from any other source. A version the
    record knows no source for counts as another's, and a play with no record claims nothing, so the number never says more than is
    known. The credit is the copy AIOStreams kept (D-VR-2): a file two sources found counts for one.
  - "found 0 plays" is said as plainly as any number; "no other source had" only when it is more than none. A source that is off shows no
    line. Built-ins: Your library, "What is already saved in the debrid account."; Torrentio, Comet, Meteor and StremThru Torz,
    "Torrent sources, played through TorBox.", by the service of the debrid account in use on that page. A source added by link keeps
    its own description. Under the list, a short "How these are counted" says the three in the same words.
  - The window: the last 30 days. Until counting has run that long, the line starts "Since 25 Dec:", the day the version record
    shipped, or the day the hub was made when later.
  - Counted for the whole hub together, never a person's own; only the manager's Sources page asks (GET /api/sources), and anyone
    else is refused.
- Cost (to 27 Dec; D-AD-5 dropped the read for Offered on): one batch as the manager's Sources opens (three statements): every version record row of the hub by its key (30 days of
  titles opened; each version in it read by json_each), the window's sittings by sittings_hub_started and its fetches by
  fetches_titled_at, each with its own record row by key. No new index, no table, nothing written. Nothing is kept: a busy hub with a
  thousand titles opened in a month reads a few tens of thousands of rows a visit, which a rollup would only need if Sources were opened
  far more often than a manager does.
- Code: `worker/found.ts` (sourcesFound), `worker/native.ts` (sourceNames), `worker/api.ts` (GET /api/sources), `src/settings.tsx`
  (SourcesEditor), `src/data.ts` (defaultAddons, shippedNote), `src/sample/fake.ts`, `scripts/record-sample.mjs`,
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), What each stream source did.

### D-AD-5 The hub's plays by source in one bar over the stream sources, and a sentence on each saying what it did
- Decided: 27 Dec, by the owner, from six variants of the same numbers side by side (variant E, two-tone fill): weight shown as the
  card's own background rather than a separate bar, one number read at a glance, the rest a line of text; a warning only when there
  were failures.
- Amended 28 Dec, on two questions of the owner's, the calls left to me. Looking at the cards: "42 is constant right? wasn't pithos
  added after torz? why is it on top of it? the bars are confusing" and "is the total space the requested, and filled how often it had
  streams? then darker how often it was the one picked to fulfil it?"; then of the darker part: "the darker part for plays only it had:
  is this useful to the user?", and, asked whether their reading should be the design, "what is the most ideal presentation. not mine
  obvi, that was just thrown out randomly". What follows is mine, not the owner's rule. The page answers two questions a manager has:
  which sources earn their place, and which are failing. Plays are what matters; lookups are weak evidence, as AIOStreams stops
  waiting once it has enough. So the per-card fill is gone (a share of the hub's plays drawn on a card whose width meant nothing else
  read as a measure of the card), and with it the two-tone "only it had" part and "N% of plays" on the right. Over the list, one bar
  of the hub's plays split by source, each part its share in its source's own colour, the most first, a legend of names and shares
  under it; on each source one sentence that says what to do about it; the long "How these are counted" paragraph is one line of the
  window under the list ("no need to mention unnecessary detail", the owner, of it). The count of plays nothing else had stays, in
  the sentence only: it answers whether a source is safe to switch off. The order stays most plays first, which answers "why is it on
  top": the list is by what carries the hub, not when a source was added. "42 is constant": every source on for everyone is asked on
  every lookup, so sources on together show the same lookups; one switched on later counts only the lookups after (checked: nothing
  is written for a source that is off, streams.ts countingOf).
- Amended 29 Dec, by the owner ("Yes" to: "count a source's own trouble message as that source failing, count repeated plays of
  the same title by the same person within about 10 minutes as one, and stop logging cancelled backup requests as failures"). Found
  that day, read-only: AIOStreams answered every lookup (62 of 62), yet the Servers card said it gave none 23 times. AIOMetadata 4.3.2
  makes a placeholder of any stream with no address to play (read from source, tag v4.3.2: jellyfin/streams.ts toNotice, its name the
  stream's name and title on two lines; jellyfin/index.ts resolveSourcesFor), and Pithos answers a title it can't get with one such
  stream carrying its trouble message (it can't reach Proteus); on titles only Pithos had, that placeholder was the whole answer, and
  servers.ts counted it as AIOStreams failing, while Sources showed Pithos with no failures (heardOf passed over AIOStreams' type
  'external'). And an app retrying one title every few seconds counted each retry. The rule now:
  - A source's own trouble message counts as that source failing (source_counts `failed`): a stream with no address that AIOStreams
    gives as type 'external' with the source's name as streamData.addon (AIOStreams 2.38.1, parser/streams.ts getStreamType: a page to
    open and no url; transformers/stremio.ts: streamData.addon is the source's name), matched to the hub's list as a version's source
    is. Alone or beside real versions; a source with a version of its own in the same answer counts as having had streams and never
    as failed. Mine, kept on the coordinator's review: any address-less 'external' stream counts, so a source that only ever offers
    "open this page" links, never a file, would read as failing on every lookup.
  - A placeholder an app's PlaybackInfo holds alone counts for the source that sent it, never as the Stream server giving none: the
    server answered, so it counts as asked and nothing more. As AIOStreams' answer passes through the hub, each such stream naming a
    listed source (its own message, or an error stream "[❌] Torrentio TB") is noted under a hash of the placeholder's name as
    AIOMetadata will make it (streams.ts noticeKey, kept with HEARD a quarter of an hour), and servers.ts countStreams looks the
    placeholders up there (noticesNamed). A placeholder nobody can be named for counts as before. Mine, not the owner's rule: joining
    by that hash, not by reading a source's name in the placeholder's text: the placeholder's first line is the stream label the hub
    gives AIOStreams (its formatter: "💩 Unknown" for a stream with no file), not the source's name, and the first placeholder's Id
    is replaced by the title's (index.ts withDefaultSourceId), so only its name is the same at both ends.
  - (Replaced the same day by attempts: the next amendment.) The same person asking again for the same title within 10 minutes counts once, for stream_counts (asked, failed, none) and for
    source_counts, by the best that came of it: a later ask in the window that finds versions moves the one count from failed or none
    to found (stream_counts), and a source that has streams now after failing or having none is moved to had (source_counts), once
    each; the person got a stream. Mine: held in each running copy's memory (servers.ts askOf, a Window keyed by hub, person and
    title, with what its count said; at most 5,000 keys); another copy of the Worker may count a repeat once more. A window from the
    first ask, not from the last, so a title retried for an hour counts six times, not once. A retry within moments of the first,
    before the first's count is written, can't move it. The per-minute marks for failing over (servers.ts tally) are left as they
    were.
  - A lookup the hub called off itself, because the other Stream server answered first (streams.ts race, OUTRUN), is no longer logged
    as "no answer"; a server that answered badly, or not at all in time, still is (streams.ts failure).
  Cost: no new read or write on the stream path; a placeholder-only PlaybackInfo reads the HEARD row once (in place of the look for
  whether the title was played, when a source is named); a repeat within 10 minutes reads and writes nothing, but the one that first
  does better than the window's count: one write (one statement for stream_counts; for source_counts up to three in one batch).
- Amended again 29 Dec, by the owner, on what the counts are for: "What are we trying to learn from collecting data anyway … Isn't
  what matters the human experience" (with vision rule 2, docs/vision.md: the hub sees everything and makes the most of it), and,
  of a failure whose retry found versions: "did the user see the failure? If so then why not count it. Someone saw that". The rule
  the owner set: record what each person actually experienced when they opened a title, so the hub can act on it and the owner can see
  it; and a failure someone saw is counted, even when a later try found versions. This replaces the bullet above that counted the
  same person's asks for a title within 10 minutes once, by their best: that hid failures people saw. What follows is mine, not the
  owner's rule, but where marked:
  - An attempt: one go at a title, the asks an app makes on its own as a title opens, each within 3 s (servers.ts, ATTEMPT_GAP) of the
    answer to the one before. Each attempt counts once, in stream_counts and source_counts, by its own best: an ask in it that finds
    versions after one that found none moves its count to found (for a source, to had), as the person saw versions; and adds one to
    `retried` in the same statement (migrations/0126), so a failure the app got past on its own, which nobody saw, stays visible. A
    person trying again later is another attempt, counted on its own: a failed attempt and a found one are one failed and one found
    (the owner's rule). The same for source_counts (streams.ts: AIOMetadata's lookups through the hub, each answer's time less how long
    it took).
  - Why 3 s, from Workers logs (26-29 Dec, read-only, aggregates only; the logs redact the title's id, so these are the gaps between
    one person's consecutive PlaybackInfo asks, any title): 13 people, 355 asks, 342 gaps. 68 under 1 s and 39 more from 1 to 3 s (35
    a second), then 5 to 10 a second from 3 to 10 s (a small rise at 6-7 s), 2 to 4 a second from 10 to 20 s, and a long tail from 90
    s on (a person going back and opening again, or the next title). Grouped at 2 s, most runs are pairs (66 pairs, 8 of three): an
    app's own back-to-back asks. The gap is from the previous answer, not its start: a slow failing ask (AIOMetadata waits up to 15 s)
    and the app's ask right after it are one attempt. Not settled by the logs: whether the 3-10 s asks are the app again (as a title's
    page opens and then plays) or a person; 3 s counts them as the person's, so a failure there counts as seen. The per-title gaps,
    once the hub has its own counts of them, would settle it.
  - An open is one person asking for one title's versions (an app's PlaybackInfo through their own AIOMetadata setup), with their
    attempts at it within 10 minutes of the first the same open (servers.ts, askOf). Its outcome from the person's side: found in the
    first attempt (on the app's own ask again too); found only in a later attempt (`retried`: they saw none, or a failure, and tried
    again); or never. Found means a version to play came back: a source's own trouble message alone, or none, or AIOMetadata saying
    AIOStreams did not answer, is not found. An error answer from their server (5xx) is an ask that found none, for the open alone
    (servers.ts, openFailed); stream_counts stays a count of answers that came, as before.
  - Played: the app reported the title playing within the open (front.ts, note: a start report, or the report that opens a sitting;
    not a play counted for someone else in a watch session, nor a tick), once an open (servers.ts, playOpened). A play needs no found
    ask in the same copy, so played can, rarely, exceed found and retried.
  - How long they waited, in ms, summed so a page can average them: from the open's first ask (when the app asked: the answer's time
    less how long it took) until the first answer with versions (`found_ms`, over found and retried), and until the play began
    (`play_ms`, over played).
  - Kept a day at a time by hub and app (open_counts, migrations/0126; the app as devices.app names it, `other` for none), 35 days as
    source_counts, gone with the hub, never in a backup. Not by person (the owner allowed it only under the existing
    per-person rules; nothing yet needs it) and not by Stream server: the app's PlaybackInfo goes to AIOMetadata, and which Stream server
    answered AIOMetadata's lookup is a separate request (streams.ts) keyed by the lookup's address, not the app's title id; joining the
    two is not cheap. A day is the open's first ask's (UTC); a retry or a play past midnight moves that day's row.
  - Held in each running copy's memory, as before: an ask or a play report another copy answers is not joined to it (the open counted
    there once more, or the play not counted), so played and retried are at least as many as said. An ask in an attempt before the
    attempt's first count is written can't move it.
  - Given to the manager's page with the Servers counts (GET /api/state, `opens`: the last two weeks, as `streams`; `retried` on
    `streams`, and on each source's count from GET /api/sources); no page shows them yet, as the Status and Sources rows are being
    redesigned.
  Cost: each attempt writes its count, as each lookup did before the window (one batch: stream_counts' upsert, with the open's two
  statements on its first; for source_counts, the one upsert in HEARD's batch); the empty answer's look for whether the title was
  played, once an attempt. The ask in an attempt that first finds versions after none: one batch (stream_counts' move, the open's
  move). An error answer that opens an open: one batch of two. The play: one statement in the batch that writes the sitting anyway. A
  repeat in an attempt that changes nothing reads and writes nothing. /api/state reads one more statement, the hub's rows of the last
  two weeks by key (a row an app a day).
- Reason: D-AD-4's line said what a source found, but nothing of whether it answered at all, or failed. Whether a source pulls its
  weight is first a ranking (who carries the hub), then a funnel (asked, had something, was played, was the only one). The data for
  failures already passed through the hub in every lookup and was thrown away: AIOStreams adds an error stream for each source that
  failed (read from source, AIOStreams 2.38.1 and 2.39.3, `streams/fetcher.ts`, `transformers/stremio.ts`, createErrorStream: title
  `[❌] <name>`, the name with the debrid service's short name for a built-in, "Torrentio TB"; on unless hideErrors, which the hub's
  setup never sets), and the hub parses each answer anyway (heardOf, D-VR-2).
- Rule:
  - Over the list, under Search these, "Where the hub’s plays came from": one bar, a part for each listed source with plays in the
    window (on or off: the plays were the hub's), as wide as its share of every play a source found (`plays`, one no longer listed
    included), the most first; what is left, plays from a source no longer listed or past the eighth colour, one grey part, "Other".
    Each source's colour is by its place in the hub's list, never its rank, so it keeps it as shares move: eight hues with a step for
    each theme (styles.css, --source-1 to 8), adjacent pairs ΔE 10 or more for most colour vision; four light steps are under 3:1 on
    white, so the legend under the bar always names each part with its share ("Torrentio 45%"), wrapping on a phone, and each source's
    name in the list carries its colour. The bar's accessible name lists every share. No plays at all, no bar.
  - On each source, one sentence (data.ts, sourceSaid): "Played 49 times, 75% of plays. 2 of them nothing else had." (the second
    only when some; "once" for one; "Nothing else had it" or "… any of them" when all); "Never played. It had streams on 27 of 42
    lookups, but every play came from another source." (the clause after the comma only when the hub had plays); "No streams on any
    of 42 lookups."; "No lookups counted yet."; switched off, "Off, so nothing is counted for it.", or "Off now. Played 4 times while
    it was on, 6% of plays." when it played in the window. In amber under it, only when it happened and only while it is on: "Failed
    on 12 of 42 lookups", with "· no answer in time on at least 2" when some ("No answer in time on at least 2 of 42 lookups" alone).
    None for a source the server doesn't offer, whose line says so.
  - Most plays first, those off last; fixed when the counts arrive, so a source switched while the page is open stays where it is.
  - Under the list, one line: "Counted for everyone in the hub since 25 Dec." (or "in the last 30 days."), "Counted for everyone in
    the hub: plays since 25 Dec, lookups since 28 Dec." while the two windows differ.
  - Counted per lookup of a title's versions through the hub (streams.ts, SOURCE_COUNTS), from AIOStreams' answer: asked, when it was
    on for whoever looked (each person's stream record notes their sources as AIOStreams takes their setup, `on`, native.ts
    sourcesOn; with no variant of their own, the hub's; less what the answering server does not offer; a source the answer names is
    asked all the same); had, when a version in the answer is its (streamData.addon, by native.ts sourceNames); failed, when an error
    stream names it (its title, the `[❌]` taken off, matched to the longest name it is or starts with and a space); late, when that
    error's words say it timed out. Only the kind is kept: an error's words are never stored or logged, as a source added by link can
    put its link, and the key in it, there. A source with both a version and an error counts as having had streams. A lookup where
    every source failed counts, as does one with nothing at all.
  - "No answer in time" counts only errors that say so. Absence is never counted: on Balanced and Fast, AIOStreams stops waiting once
    it has enough (5 cached at 1080p and up, or 3 on Fast) and drops any source not back by then without an error or a statistic, so a
    source absent from an answer was often just not needed (the research of 27 Dec, read from AIOStreams' fetcher: `cut_off`). With
    each source's timeout at 30 s and the hub giving up at 14 s, an error saying a source timed out can only come from a server that
    caps timeouts lower: T will rarely be more than none, and the line leaves it out then. A sound count of slowness needs AIOStreams'
    per-source statistics on (proposal B), not done.
  - Not counted: the hub's own lookups (available.ts); an answer no server gave well (stream_counts counts it, servers.ts); an answer
    over HEARD_MOST (512 KB, as for HEARD); a person with a variant and no `on` yet (written by their setup's next save:
    SETUPS_VERSION 26 saves every hub once, writing only that record). AIOStreams' own cache of a whole answer, when its server keeps
    one, can count a repeat lookup's failure again; AIOMetadata keeps a title's streams three minutes, so the hub sees a quick reopen
    rarely.
  - The window: the last 30 days. Plays since 25 Dec (D-AD-4); lookups since the first day counted for the hub, or today with none.
    Said once under the list (above).
  - Counted for the whole hub, never a person's; only the manager's Sources asks (GET /api/sources).
- Kept: source_counts (migrations/0122), one row a hub, UTC day and source (the id Sources lists it by): asked, had, failed, late;
  and since 29 Dec retried (migrations/0126), with stream_counts' retried and open_counts (above).
  Counts only, never who looked, what was asked or an error's words. Each lookup's write lets the hub's days past 35 go; it goes with
  the hub; never in a backup (PRIVACY.md, Stream lookups).
- Cost: no new read on the stream path: the hub's sources (ids, names, defaults, what is missing) come with the hub's row the lookup
  reads anyway, and `on` with the person's stream record it unseals anyway. One upsert a lookup (a row a source on) and one delete,
  in the batch that writes HEARD. GET /api/sources: the counts kept by (hub, day), a row a source a day, 35 days at most, in its one
  batch; the versions read for Offered on is gone. No cron: nothing new under Background work.
- Code: `worker/streams.ts` (heardOf, countingOf, sourceIn, noticeKey, noticesNamed, failure, SOURCE_COUNTS_KEEP), `worker/servers.ts`
  (answerOf, askOf, ATTEMPT_GAP, countStreams, OPENS, openFailed, playOpened, opensQuery), `worker/front.ts` (note; the PlaybackInfo counts),
  `migrations/0126_open_counts.sql`, `worker/native.ts` (sourcesOn, SETUPS_VERSION),
  `worker/found.ts` (sourcesFound), `worker/api.ts` (hub deletion), `worker/backup.ts` (PLACES), `migrations/0122_source_counts.sql`,
  `src/settings.tsx` (SourcesEditor, PlaysBar), `src/data.ts` (SourcesFound, foundWhen, shareOf, SOURCE_HUES, playsBar, sourceSaid, failedSaid), `src/styles.css`,
  `scripts/record-sample.mjs`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), What each stream source did; [running-your-hub.md](../running-your-hub.md); [PRIVACY.md](../../PRIVACY.md), Stream lookups.

### D-AD-6 A hub needs one source that can play, debrid key or not
- Decided: 31 Dec, by the owner, asked "should I fix the hub so one with only keyless sources like Pithos works without debrid?
  Today the hub refuses to build any setup without a debrid key, even when nothing needs one": "ah yeah this makes sense". The rule
  as written below, and everything past "a hub with only keyless sources builds and plays", is mine, built on that yes.
- Amended the same day, by the owner. Of the first-time step that took a key, a source's link or both: "why not make it a 'skip
  debrid' for now type situation?", so the step is debrid-first with **Skip for now**, and sources by link are added under Hub,
  Sources. Of the rule that a source added by its link always counts: "how do we even 'know' that pithos doesn't need it?", and of
  sorting each source by asking it for well-known titles (plays without debrid, needs debrid, not known yet): "abs not. just KISS
  man". So nothing is asked of a source about what it needs: one added by its link is simply on, and counts.
- Seen (read from source, 31 Dec): every sync stopped at the hub's default debrid account with no key ("Connect TorBox under Hub,
  Sources, so there is something to play from."), before any setup on either server, so a hub whose only source was one added by its
  link (Pithos) could not set anyone up, Home included. Nothing else needed the key: AIOStreams takes a setup with no debrid service.
- Rule (mine):
  - What can play: a source added by its link that is on, always, with no guess at what it needs (KISS, above); a built-in (Your library, Torrentio, Comet, Meteor, StremThru Torz), only
    where a debrid account is connected for that level, its own or else the hub's default (src/data.ts, keyedFor, playingOf). The
    hub needs one that can play for someone: the hub, a group or a person (playsAnywhere).
  - With one, everyone's setups are built. With no key the AIOStreams setup holds no debrid service, and every built-in is in it,
    off; a variant turns them on only for a level with a key of its own (native.ts, patch, differences). Each person's record of the
    sources on for them leaves the built-ins out without a key (sourcesOn), so Sources counts no lookups for them.
  - With none, nothing is made on a server and a sync answers `nothing-plays`: "Nothing can play yet. Connect a debrid account under
    Hub, Sources, or add a source there by its link.", to anyone else "Nothing can play yet. Your hub is still being set up." (the
    owner, the same day, of a first draft that named debrid and sources to members: "why tell members about debrid? tmi"). Setups
    made already are still kept in step first (a key just disconnected leaves them, and a source just switched off goes off), then
    it is said. Needs a look says the first line on top, to Hub, Sources, and it is sent once as the
    hub's other lines are.
  - The first-time setup's step is **Which account do your streams come from?**: Continue with a debrid key, or **Skip for now**
    with none. Skipped, the hub is made with no source that can play, so Needs a look and every sync say nothing can play yet until
    an account is connected or a source is added by its link under Hub, Sources.
  - Every account can be disconnected, the last one too: its confirmation says Your library and the torrent sources stop, and names
    the sources added by link still on, or says nothing can play. A key connected while the hub's default names an account that isn't connected becomes
    the default, so the built-ins come on with it; the default disconnected while another stays moves to the first that stays.
  - No SETUPS_VERSION bump: a hub with a key writes exactly what it did, and a hub with none had no setup to change.
- Not changed: the Balanced and Fast searches stop early on what Your library has (native.ts, SEARCH); with no key that preset is
  off, so they wait for the sources that are on, up to their caps (8 and 10 seconds), as for a library that is slow.
- Code: `src/data.ts` (viaDebrid, keyedFor, playingOf, playsAnywhere, NOTHING_PLAYS, shippedNote, hubNeedsOf), `worker/native.ts`
  (patch, differences, sourcesOn, setups, NOTHING), `worker/api.ts` (service, needsNow, sync), `worker/streams.ts` (countingOf),
  `worker/foryou.ts` (catchUp), `src/settings.tsx` (SourcesEditor, heldBy, sourceFromLink), `src/pages.tsx` (SetupPage, NeedsLook,
  Accounts), `src/App.tsx`, `src/sample/fake.ts`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Debrid accounts; [sources.md](../sources.md#debrid-accounts).

### L-AD-01 A title's versions come back quickly for about two and a half minutes after they were asked, and the next episode is asked for seconds after the end
- Tags: stream addons, players, cost
- Seen (Workers logs, 24 to 31 Dec, 634 lookups of an episode's versions at the hub's streams addresses; the time is the Worker's,
  the answer and the few writes the hub waits for): by how long since anyone last asked the same path,
  - 150 seconds or less: median 0.16 s, 19% over 3 s (68; the slow ones a server failing both times, 25 s each);
  - 150 seconds to 10 minutes: median 3.7 s, 57% over 3 s (228);
  - longer, or never: median 4.8 s, 90% under 10.2 s, 63% over 3 s (338).
  Quick (under 1.5 s) asked again 15 to 60 s later: 13 of 14; 60 to 150 s: 8 of 10; 150 to 180 s: 1 of 3; 180 to 240 s: 21 of 73, the
  share of cold lookups that are quick anyway. So about two and a half minutes, not more. The logs blank most tokens in addresses,
  so lookups are counted by path, whoever asked.
- Whoever asks: of the slow lookups asked again within 150 s by another app (Nuvio then the hub's own "AIOHub", Nuvio then Strand,
  and so on: 29), every one that did not fail was quick (23 of 23; the other 6 a failing server, 25 s both times). The app's user agent
  and name, which the hub passes on, do not decide it.
- Read from source (AIOStreams v2.39.4, as text): AIOStreams keeps no answer of a source by default (config/schema/resources.ts,
  STREAM_CACHE_TTL `{'*': -1}`; main/wrapper.ts getStreams caches only with a TTL), and its own 30-minute availability cache is for its
  built-in sources (config/schema/builtins.ts), which the hub does not use (Torrentio, Comet, Meteor, StremThru's, and sources added
  by link). So what keeps them is the sources' own caches or the server's settings, which cannot be read from here: the life is
  measured, its owner inferred. AIOMetadata keeps a title's streams 3 minutes too (4.3.2, JELLYFIN_STREAM_CACHE_TTL), by person,
  profile and app, so another app's ask is not answered from it. AIOStreams' own "precache next episode" (main/resources.ts,
  precacheNextEpisode) runs when an episode's versions are asked, at its start, so what it found is gone by the end; it is for having
  a debrid service download a file it does not hold.
- When the next one is asked (the database, 26 Nov to 30 Dec: 300 times someone played an episode and then the next within half an
  hour, 12 people; median episode 25.5 minutes): the episode was played to its end (where it was last heard, in seconds before the end:
  quartiles 10 after, 0, 4 before), and the next started 4, 9 and 15 seconds (quartiles) after it was last heard, its versions asked
  just before. From passing 90% to the next start: 151, 190 and 309 seconds (quartiles); so a lookup made at 90% would be over two and
  a half minutes old by the next one's more often than not, and on an hour's episode always.
- How often an end leads on (the last 30 days, 319 episodes played into their last two minutes): the next started within 3 minutes 239
  times (75%), later 48, not yet 32 (season finales among them).
- Nuvio on a TV gives up on the versions after 3 seconds and shows the list (a member's VIDAA, 26 Dec, from the diagnosis of 30 Dec;
  not read again here): 63% of cold lookups take longer.
- Confidence: measured (logs, 634 lookups over 7 days; database, 300 pairs); the cache's owner inferred.
- Led to: D-AD-7.
- Code: `worker/warm.ts`, `worker/streams.ts` (WARM)

### D-AD-7 The next episode's versions are asked for in the last two minutes of an episode, as the person
- Decided: 31 Dec, by the owner. Asked whether the hub should have the next episode's versions ready when someone passes about 90% of
  an episode, and what it costs, then "should I build getting the next episode's versions ready at about 90%, on the numbers above?":
  "Yes".
- Reason: when an episode ends the app asks for the next one's versions, and AIOStreams' first lookup of a title takes 4 to 10
  seconds, past the 3 Nuvio on a TV waits; the same lookup again soon after is quick (L-AD-01).
- Rule:
  - On a report of an episode playing (not paused) that the hub notes (once a minute; at once for a pause or carrying on), with
    WARM_LEAD (120) seconds or less of it left, the hub works out the next episode from the person's own server's lists (the next in
    the season by number, else the first of the next season; none after specials, none not out yet) and asks the person's streams
    address for its versions, as AIOMetadata asks it (their token and variant, `/stream/series/<id>:<season>:<episode>.json`), in the
    report's own work. Once a person and episode in WARM_AGAIN (15 minutes), taken by the write that records it.
  - Only for someone whose apps sign in through their own AIOMetadata setup (their lookups come through the hub). Never while they or
    their group are paused, past their daily limit, or the hub past its budget (a play finishing through a pause included), never for a
    report a watch session's gate holds, and never for a film.
  - One log line for each (`warm: 'asked'`, with the seconds left, how long it took and its status) and one when the app's own lookup
    of it comes (`warm: 'used'`, how long after and how long it took), by a fingerprint, nothing of the title or the person.
- Mine (labelled; the owner's words are the "Yes" to about 90%):
  - The last two minutes, not 90%: what is kept lasts about two and a half minutes and the next lookup comes seconds after the end
    (L-AD-01), so at 90% (three minutes before the end of a half-hour episode, five of an hour's) it would mostly be gone. Noted reports
    come a minute apart, so it is asked 60 to 120 seconds before the end, about 70 to 130 seconds before the app asks.
  - Straight to the person's streams address in the hub's own work, not through their AIOMetadata as an app: the lookup the app's
    server makes is that one, and asking AIOMetadata would cost a Worker request and fill a cache kept by app, which the app's own ask
    would not find (L-AD-01).
  - The hub's own lookups (this one and the watchlist's, available.ts) no longer ask the next Streams server while the one in use is
    only slow, and their failures count for the server, never as a person's failure in that minute.
  - A source that is still slow after its first lookup (a 25 s failure) is slow for the app too; nothing is retried.
- Cost (the owner's question): per episode played into its last two minutes with a next one out, one lookup at the person's
  Streams server and one row written (the record: an update, two rows the first time for a person). No Worker request: it runs in the
  report's own work, on nobody's count, the person's or the hub's. Reads: the person's stream record, the hub's setups, the record
  (about 10 rows); the season's list from their own server when the running copy does not hold it (it usually does: it was read when
  the episode was opened), the next season's at a season's end. On the 30 days to 30 Dec, 319 such ends, 11 a day, 32 on the busiest:
  about 11 to 32 lookups and as many rows written a day, against the owner's ceiling of about 70 of each. Each app lookup of a title's
  versions reads one row more, in a trip it makes anyway. 75% of them are used within 3 minutes; the rest are the cost of the others.
- Code: `worker/warm.ts` (warmDue, streamIdOf, versionsPath, warmNext, WARM_LEAD, WARM_AGAIN), `worker/front.ts` (nextEpisode, seasonOf,
  seasonsOf, Outcome `left`, the report's hook), `worker/streams.ts` (WARM, WARM_KEEP, warmKey, askOwn, the `used` line, the hub's own
  lookups), `worker/available.ts` (lookUpWith), `worker/forget.ts`, `tests/aiom.test.mjs`, `tests/api.test.mjs`
- Home: [limits.md](limits.md), Asking ahead for the next episode; [flows.md](flows.md); [PRIVACY.md](../../PRIVACY.md), Stream lookups.

## Bring your history

### D-HI-1 What someone watched in another app comes into their own setup through the hub, theirs alone
- Decided: 29 Dec, by the owner, on the clickable mock-up (28 screens, failure screens included). Asked "History import: build it
  as in the mock-up (in the hub, no undo at first, imports never sent to Trakt, you importing for someone only before they join)?",
  the owner answered "Yes".
- Reason: a new member's Home starts empty of them: their apps can't carry on where they left off, and suggestions offer what
  they've already seen. Their history already lives in another app, and AIOMetadata 4.3 can take it in (its own page's import).
  The hub gives them that import on their own page, in its words, with the one choice that matters made plain: which profiles are
  them.
- Rule (the owner's):
  - In the hub: a card on Accounts, and a first-day step on Home.
  - No undo in the first version.
  - Never sent to Trakt or MDBList.
  - Their manager brings it in for them only before they join; after that only they can.
- Rule (mine, building it; each open to change):
  - Sources: Stremio by sign-in in the browser (as AIOMetadata's own page does, stremioAccount.ts at v4.3.2: the password goes to
    Stremio alone, every session opened is signed out once the library is read); files from AIOStreams (its Jellyfin history
    export), AIOMetadata, Trakt's data export (offered with Connect it instead), Letterboxd, or a list as CSV or JSON.
  - One import into one person: each profile in a file is Me or Leave out, into their setup's main profile; the map is made by the
    hub from the page's `me`, and a page's own `map` is refused, so nothing a page sends names another profile. A name matching the
    person's, else the main profile, starts on; a second turned on asks once.
  - Pass-through: the file goes on as it came (application/octet-stream) and is never read or kept here. A look first (no `apply`),
    then Bring it over (`apply=1`). Only `name`, `picks`, `skip`, `map` and `apply` go on, each checked.
  - Read back: once the job there ends, their history is exported once; the films and shows watched in their main profile that the
    hub knows no other way (or kept before and still watched) are kept by hub and person as words (rows_cache `brought`), read by
    seen.ts beside Trakt's watched; the export is kept as their history copy (history.ts, storing) and Home is marked changed
    (graph.ts, played). The job's line there is cleared. A page waiting reads it back; one closed is read back by the cron step
    `brought` (late: NOW, one person a run, about four calls), with a Background work row, History brought in, counts only.
  - Imported titles stay off Activity and the year: plays here are what was played here.
  - The card shows only when their Home server says it is 4.3 or later (GET /api/config, addonVersion); one that says it is older is
    asked again each time, one that is new enough is taken to be for an hour.
  - Differences from the design, found in AIOMetadata 4.3.2's source: the own-page import takes 32 MB (ownPageImportMb), not 64;
    watched and where they stopped are one kind there (playstate), so they are one switch and one count; the "Check it's the one from
    step N" line names each source's own step.
  - A session there is reused by this copy of the Worker for ten minutes, as a file still matching (Letterboxd, a list without ids) is
    sent again every 10 seconds and each import counts toward the 30 heavy calls an hour their setup allows one person.
- Not done: an undo; imported plays on Activity or the year; Stremio accounts signed in with Google, Apple or Facebook (the page
  asks for a password set on stremio.com); the brought words in a backup (rows_cache is kept by server only).
- Code: `worker/brought.ts`, `worker/seen.ts`, `worker/history.ts`, `worker/api.ts`, `worker/steps.ts`, `src/bring.tsx`,
  `src/pages.tsx`, `src/live.ts`, `src/data.ts`, `src/styles.css`, `src/sample/fake.ts`, `public/_headers`, `tests/aiom.test.mjs`,
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [features.md](features.md), Bring your history; [trakt-and-mdblist.md](../trakt-and-mdblist.md#bring-your-history);
  [PRIVACY.md](../../PRIVACY.md), History brought from other apps.

## The sleeve

### L-TV-01 The AIOStreams app wears the stylesheet its server info names, under the person's own
- Tags: players, AIOStreams app, TV
- Seen, in the app (the desktop app's web build, "d38ecf2c (2026-12-25)", read as data) and in AIOStreams' server (its Jellyfin
  `system.ts`, source of 9 Dec):
  - The server puts its manager's app CSS in `aiostreams.css` of `/System/Info/Public` (null when unset; not Branding's CustomCss,
    which stock Jellyfin apps apply too), and `/System/Info` is the same answer with more. AIOMetadata's Jellyfin answers carry an
    `aiostreams` object too.
  - The app reads `/System/Info/Public` alone for it, with the sign-in once signed in and with a circle's gate token while it asks
    who's watching, and keeps the answer 5 minutes (staleTime 300000). It puts the CSS in a `<style data-ui="server-css">` in the
    page's head while "Use this server's CSS" (Settings → Theme; kept per profile and device) is on, which it is unless turned off.
    The person's own Custom CSS goes in after it, so theirs wins. Its help says: "This server styles the app for everyone. Your own CSS
    applies on top of it."
  - An answer with no `aiostreams` object marks the server as stock Jellyfin, and the app then plays a version's file through
    `/Videos/{id}/stream` instead of its own address.
  - TV layout is Settings → Interface → TV layout: Automatic, On or Off ("Automatic uses it on TVs and games consoles. The app
    reloads to change it."). A TV that opens the app in its browser, a VIDAA TV for one, is not found by Automatic.
  - Before this change, a circle's gate token was answered `{"Items": []}` for server info, as for any read (front.ts), so an app
    asking who's watching had no server name, features or CSS from the hub.
- Confidence: read from the app's bundle and the server's source; the look itself was checked in the app's web build against a
  stand-in server (before and after, 15 screens), not yet on a real TV through a hub.
- Led to: D-TV-1.
- Code: `worker/sleeve.ts`, `worker/front.ts`
- Re-check: after an AIOStreams app update (the field's name, the toggle, the TV root the sheet's rules start with).

### D-TV-1 Every AIOStreams app on a hub gets the sleeve, from the hub, with nobody doing anything
- Decided: 31 Dec, by the owner, after going through the before-and-after page of 15 screens: "it's impressive nice". Handed out by
  the hub to every app on every hub, per the coordinator's brief the same day. The owner also wants the design perfected before it
  goes live, so the sheet's content is to be revised after a design review; how it goes out is this entry.
- Rule:
  - One stylesheet, `worker/sleeve.css`, the whole of the look: swapped without touching code. It goes out minified (comments and
    the spaces it does not need taken out), led by a tag made from its content (`/*aiohub-tv <8 hex>*/`, FNV-1a; the answer's
    `x-hub-sleeve` header says it too, `x-hub-tv-look` before D-TV-6), so the tag changes whenever the sheet does. Since D-TV-3
    the lead also names the version (`/*aio-sleeve v1.0.0 <8 hex>*/`, `/*aio-tv …*/` before D-TV-6), and the sheet is a pinned
    copy from aio-sleeve.
  - Every server info answer carries it as `aiostreams.css`: `/System/Info/Public` before sign-in and signed in, the copy that
    stands in for a silent server, and `/System/Info`. A circle's gate token is answered server info as an app with no sign-in is,
    by the hub's one server id, its token sent nowhere.
  - Mine, building it: it is added last, after the step that drops strings naming their server (so that step never sees it) and
    after the public answer is kept, so the kept copy holds none and a deploy's sheet goes out at once, kept answers too (a version
    key on the kept copy is not needed). Their server's own CSS stays, and ours follows it, so where both style the same thing on a
    TV ours wins and the rest of theirs is as before; with the look off it is theirs alone, as before. An answer with no
    `aiostreams` object is left as it is, as making one up would tell the app the server is AIOStreams' (L-TV-01). No feature
    flag is added.
  - `TV_LOOK` set to `off` hands out none; the apps drop it at their next look, within about 5 minutes. As a secret it needs no
    deploy. (Gone since 31 Dec: each hub chooses its own TV look under Hub, General, D-TV-3, amended.)
- Code: `worker/sleeve.ts`, `worker/sleeve.css`, `worker/front.ts` (unsigned, the gate branch, the kept stand-in, the last step),
  `worker/util.ts` (Env, TV_LOOK), `wrangler.jsonc` (rules), `tests/api.test.mjs`, `tests/entry.ts`
- Home: [apps.md](../apps.md#on-a-tv), [configuration.md](../configuration.md), [features.md](features.md), Playing.
### D-TV-2 A daily check says when an AIOStreams release breaks part of the sleeve
- Decided: 31 Dec, by the owner, asked whether the repo should check every day for an AIOStreams update that removes a part the TV
  look relies on, and open an issue when one does: “send it”.
- Rule:
  - Once a day, and by hand, GitHub fetches the newest AIOStreams release’s source and reads it as text, never building or
    running it. Every hook `worker/sleeve.css` aims at is looked for in it: each `data-ui`, `data-name` and `data-page` value,
    its other `data-*` attributes, each class (the `UI-*` ones and the utility classes it names), and each of the app’s variables
    the sheet sets or reads.
  - Something missing opens one issue, “AIOStreams <tag>: AIO Sleeve lost <n> part(s)” (“the TV look lost” before D-TV-6), naming
    each hook, the rules that use it with their lines, and what TV viewers lose, from the comment above the rule. An open issue
    with that title is not opened again. Everything found: nothing happens.
  - It runs with the repo’s own token, allowed to read the code and write issues, nothing more.
  - Mine, building it: the `UI-*` classes are made in the app’s kit of parts (`packages/ui`), not in `packages/web/src`, so both are
    read (on v2.39.4 the web app alone left 13 of the sheet’s hooks unfound, every one there). Hooks from a library the app bundles
    (the message stack’s `data-sonner-*` and `--offset-*`, Radix’s `data-state`) count as there while a package.json lists the
    library. Variables starting `--tv-` are the sheet’s own and are not looked for. A value counts as there when the source holds it
    as a quoted string or a selector’s value, since the app often sets `data-name` from a variable. The issue stays under GitHub’s
    size limit: past it, hooks are named only.
- Seen: v2.39.4 (28 Dec) holds all 146 hooks the sheet of 31 Dec uses, in 158 rules; a copy of the sheet with a made-up part, and one
  with three real hooks renamed, had each reported with its line.
- Moved: 31 Dec, with the look, to aio-tv, now aio-sleeve (D-TV-3): the check is its `scripts/check.mjs`, run daily by its
  `.github/workflows/check.yml`, and opens its issues there. The rule above is unchanged.
- Amended 2 Jan 2027 (D-TV-7): the check also looks for each setting in `sleeve.json`, by the app's own name for it as a quoted
  string in the release. One the release no longer names is in the same issue, counted in its title. It holds `settings.json`,
  the map of what a sleeve may set, to the release too: each word in the app's English catalogue, each option, and the app's
  own value. On v2.39.5: all 241 names in 264 rules, and all 5 settings whole.
- Code: in aio-sleeve (github.com/miraclx/aio-sleeve); here, the pinned `worker/sleeve.css`, `worker/sleeve.json` and
  `worker/sleeve-settings.json` it checks.
- Home: [aio-sleeve's README](https://github.com/miraclx/aio-sleeve#how-its-kept-working).

### D-TV-3 The sleeve lives in its own repository, aio-sleeve, and the hub builds in a pinned copy
- Decided: 31 Dec, by the owner, asked whether the TV look should move to its own repository (its stylesheet, the daily check and
  the design write-up), with AIOHub building in a pinned copy, or stay inside AIOHub: “do it”.
- Reason: it is a look for the AIOStreams app, not for the hub; anyone on AIOStreams can use it (by its address in the app, or as
  a server's App custom CSS); and its check, notes and why belong with it.
- Rule:
  - aio-sleeve (github.com/miraclx/aio-sleeve, aio-tv before D-TV-6) holds `tv.css`, its design write-up, its changelog and the
    daily check (D-TV-2). A change to the look is made and released there.
  - The hub's `worker/sleeve.css` is that sheet as one release tag has it, under a first line naming the version, written only by
    `npm run sleeve:pull <tag>`. Nothing is fetched while the hub runs and no package is added: a new version reaches hubs with a
    deploy, as before.
  - What goes out is led by `/*aio-sleeve <version> <8 hex>*/` (`aio-tv` before D-TV-6): the version that first line names, and
    the content tag as before. Their server's own CSS is cut at that lead, as it was at the old one.
  - Mine, building it: the pull refuses a tag that is not `v<major>.<minor>.<patch>`, and a file with no rule for the app's TV root
    (a 404 page, say). A sheet whose first line names no version goes out as `local`.
- Amended 31 Dec, by the owner ("go for it"): AIO TV is to be "the hub default, overridable of course like the avatars". So the
  TV look is a setting of each hub's, under Hub, General, as Avatar packs is.
  - Reason: one meaning: a hub's look is its manager's to choose, as its avatar sources are, so one site-wide switch (`TV_LOOK`)
    no longer fits. The default has to be right without anyone's help, since most managers never open the setting: a hub that
    never chose has AIO TV. And like avatar packs, it can be overridden: turned off, or replaced by a stylesheet of the manager's.
    Each person can still turn it off on their own device, in the app's Theme settings, as before.
  - Rule: the sleeve has three states. AIO Sleeve, the default and what a hub with nothing kept has (the page names its version).
    Off: the hub hands out no sheet, and their server's own CSS goes out as it came. From an address: an https address of a CSS
    file, fetched when it is saved, its text kept for that hub and handed out led by `/*hub-css <8 hex>*/`; to 100 KB, text/css or
    text/plain, else refused with a plain line and nothing changed. Fetch again fetches it anew; one that fails keeps the last
    good copy going out, and the page says when and why. Handing out never fetches: an app asks every 5 minutes, and every request
    counts toward limits. Only the manager changes it, as Avatar packs. `TV_LOOK` is removed, with nothing in its place (best
    shape, no compat): a site's operator turns the look off hub by hub, as its manager.
  - Mine, building it: the choice is kept in the hub's data (`sleeve`, `tvLook` before D-TV-6, as `avatarSources` is; nothing kept
    is AIO Sleeve), and the fetched text in `rows_cache` under the hub (person `#hub`, kind `sleeve-css`, `tv-css` before D-TV-6),
    so the hub data every page and job reads stays small; no migration. The sheet is read with the hub (front.ts, readHub, the
    same one statement) and kept with it per running copy, so a change reaches its copy at once and the others within the minute.
    Saved on its own route (`PUT /api/hub/sleeve`), never with a page save, which leaves it as it was. No redirects are followed,
    and a sheet from an address goes out as it came, not minified (a general minifier could change what a selector means). Going
    back to AIO Sleeve or Off drops the address and its copy; its toast offers Undo, which fetches it again.
- Amended 2 Jan 2027 (D-TV-7): from 1.1.0 the sheet in aio-sleeve is `sleeve.css`, with `sleeve.json` and `settings.json` beside
  it, and the pull brings the three from one tag, as `worker/sleeve.css`, `worker/sleeve.json` and `worker/sleeve-settings.json`. Versions up to 1.0.5 keep their `tv.css` addresses and
  are no longer pinned (best shape, no compat). An address may be a `sleeve.json`'s or a stylesheet's.
- Code: `scripts/sleeve-pull.mjs`, `worker/sleeve.css`, `worker/sleeve.ts` (sheetOf, dressed), `worker/front.ts` (readHub),
  `worker/api.ts` (setSleeve, sleeveRead), `src/pages.tsx` (Sleeve), `src/data.ts`, `src/sample/fake.ts`, `tests/api.test.mjs`,
  `tests/run.sh` (STYLES_VIA)
- Home: [dev/README.md](README.md#the-sleeve), [apps.md](../apps.md#on-a-tv).

### D-TV-4 A sleeve loads nothing from outside itself
- Decided: 31 Dec, by the coordinator's brief, as security hardening of the TV look From an address (D-TV-3, amended), already live.
- Reason: the hub hands the sheet to every AIOStreams app as its server's CSS, unchanged, and it styles the app's sign-in screen too.
  A sheet that loads from elsewhere could tell another server what people type there (an attribute selector per keystroke, each
  with its own `url()`), who opens the app and when, or bring in CSS the manager never saw. A look needs none of it: everything it
  uses can sit inside it.
- Rule:
  - A sheet fetched from an address is refused when it loads anything from outside it: any `@import`; a `url()` to anything but a
    `data:` address, quoted or not (a relative one, or `#id`, too); a string in `image-set()` or `-webkit-image-set()` that isn't
    `data:`; an `@font-face` `src` that isn't `data:`.
  - The manager is told plainly, naming the first line that does it: "This stylesheet loads something from another address (line
    12), so it can’t be used: a look may only use what’s inside it." A new address is refused with nothing changed; Fetch again
    keeps the last good copy going out, and the page says why, as any failed fetch again.
  - The built-in AIO Sleeve sheet (`worker/sleeve.css`) is held to the same rule by a test, so a release that loads anything
    can't come in through `npm run sleeve:pull`.
  - Mine, building it: the sheet is read as a browser reads it (comments skipped, quoted text whole, escapes decoded in names and
    addresses, so `u\72l(` is `url(` and `@\69mport` is `@import`), and read again with every comment taken out, so text a comment
    splits counts as joined and a comment can't hide what follows; either reading finding one refuses it. `image()` and `src()`,
    which load a string as an address too, are held to it as `image-set()` is. A false alarm only refuses a sheet; a miss would
    leak, so where the two readings differ the stricter wins.
- Code: `worker/sheetcheck.ts`, `worker/api.ts` (sheetRead), `tests/api.test.mjs`
- Home: [apps.md](../apps.md#on-a-tv), [features.md](features.md).

### D-TV-5 A new AIO Sleeve version is tried on the hub first, then released
- Decided: 31 Dec, by the owner, on how a version reaches the TVs: “just do to cf before gh … so i can test then affirm then you
  make the proper cut”. 1 Jan, by the owner, on a stylesheet-only pin taking the hub’s whole 25-minute run: “That makes no sense.”
- Reason: the only place the look reaches the apps’ sign-in screens and real TVs is a hub’s server info (L-TV-01), so a version
  is judged there, on the owner’s own TVs and Mac, before it is tagged. A pin changes no hub code, so it needs the checks that
  touch the look, not the whole run.
- Rule:
  - A candidate goes on the hub as `v<major>.<minor>.<patch>-rc.<n>`: aio-sleeve’s working `tv.css`, pinned with `pinned()` from
    `scripts/sleeve-pull.mjs`, untagged. Each fix the owner asks for is a new rc.
  - Once the owner affirms it, the release is cut: aio-sleeve’s changelog, version, pictures and tag, then
    `npm run sleeve:pull <tag>` and a changelog line here.
  - A change that touches only `worker/sleeve.css` and `CHANGELOG.md` ships after the checks on the look: every part of the app the
    sheet aims at is still in the current AIOStreams release (D-TV-2’s check), and the api tests, which hold every TV-look test,
    pass (about 2 minutes). Anything else in the change takes the whole run.
  - Mine: the hub does not follow aio-sleeve releases by itself. The pin is what was tried.
- Amended 2 Jan 2027 (D-TV-7): a candidate pins the sleeve's three files, its sheet, its `sleeve.json` and the map
  (`settings.json`), from aio-sleeve's working copy: `npm run sleeve:pull v<major>.<minor>.<patch>-rc.<n> -- --from <the working copy>` (mine: the flag, in place of
  calling `pinned()` by hand). The file's version is the release's, so an rc and its release hold the same one. The light path
  covers the other two too: a change that touches only `worker/sleeve.css`, `worker/sleeve.json`, `worker/sleeve-settings.json` and `CHANGELOG.md` ships
  after the checks on the look, which now look for each setting in the file as well (D-TV-2's check).
- Code: `scripts/sleeve-pull.mjs` (pinned), `worker/sleeve.css`, `tests/api.test.mjs`
- Home: [D-TV-3](#d-tv-3-the-sleeve-lives-in-its-own-repository-aio-sleeve-and-the-hub-builds-in-a-pinned-copy).

### D-TV-6 AIO TV is now AIO Sleeve, and the hub’s setting is the sleeve
- Decided: 1 Jan 2027, by the owner, asked whether AIO TV should become AIO Sleeve, the name having stopped fitting once the look
  is to dress phones too: “go for it”, then “go” for the rename across aio-tv, its site and the hub. The same day, its lead line:
  “The AIOStreams app, tailored to your screen.”
- Reason, as put to the owner: a sleeve dresses what’s inside without changing it, like a record sleeve or a phone case. The app
  underneath stays the app, and the sleeve makes it feel like your own, on any screen.
- Rule:
  - The project is AIO Sleeve (github.com/miraclx/aio-sleeve, its site aio-sleeve.miraclx.workers.dev). On a hub, the setting the
    manager knew as TV look is the sleeve: under Hub, General, the heading Sleeve, its switch AIO Sleeve.
  - Who does what (owner, the same day): AIOStreams owns what the app does (its screens, buttons, menus, settings, the player); AIO
    Sleeve owns how it looks, and can move and hide things but never change what anything does or touch a setting; the hub owns
    the service, and the settings each person’s app starts with, which each person can still change. How it looks: the sleeve. A
    setting a person could change in the app: the hub’s starting value. What the app does: AIOStreams.
  - Mine, building it: every name follows, in the code too (best shape, no compat): `worker/sleeve.ts`, `worker/sleeve.css`,
    `npm run sleeve:pull`, `PUT /api/hub/sleeve` with `look` `aio-sleeve`, the answer’s `x-hub-sleeve`, and the lead
    `/*aio-sleeve <version> <8 hex>*/`, at which alone their server’s own CSS is cut, as it was cut at the old one. The choice is
    kept in the hub’s data as `sleeve` and a fetched copy in rows_cache as `sleeve-css`: each hub’s `tvLook` and `tv-css` were
    moved there once (keepSleeve, `once:sleeve` in `runs`, from the hourly look), so no hub lost its choice, and nothing reads
    the old names. Until that ran, up to an hour after the deploy, a hub that chose Off or an address handed out AIO Sleeve. A
    backup made before the move carries `tvLook`, which a restore leaves unread: that hub starts on AIO Sleeve. The sheet’s file
    in aio-sleeve stays `tv.css`, as every released address names it. The site’s old address sends every path to the same path at
    the new one (aio-sleeve’s `moved/`), so an address pasted before still works. The ids here stay D-TV-*.
- Amended 2 Jan 2027, by the owner (D-TV-7): the line that a sleeve never touches a setting, and that a setting a person could
  change is the hub's starting value, is replaced. A sleeve owns how the app looks: its sheet, plus the few app settings that
  finish the look where a sheet can't reach. The hub owns what the apps do from the start, and carries the sleeve. And from 1.1.0
  the sheet's file in aio-sleeve is `sleeve.css`; versions up to 1.0.5 keep their `tv.css` addresses.
- Code: `worker/sleeve.ts` (keepSleeve), `worker/forget.ts`, `worker/api.ts` (setSleeve), `src/pages.tsx` (Sleeve),
  `scripts/sleeve-pull.mjs`, `tests/api.test.mjs`, `tests/entry.ts`
- Home: [apps.md](../apps.md#who-does-what), [keep-it-running.md](../keep-it-running.md#the-sleeve).

### D-TV-7 A sleeve is its sheet plus the few app settings that finish it, in its own sleeve.json
- Decided: 2 Jan 2027, by the owner, going through who should set the box behind subtitles (a hub default was built and held,
  branch subs70, closed unmerged). On Hero following the card and card previews off, which the hub had set since D-PL-2: “imo,
  they're sleeves”. On Play starting the first version and silent trailers staying with the hub: “alr fair”. On the copy under Hub,
  General: “KISS, man. KISS”, and “let the sleeve talk about itself”. On the whole design: “go for it”.
- Reason: the box behind subtitles is part of a look, and it is drawn by the app's subtitle engine, where no stylesheet reaches.
  As a hub default it stayed on with the sleeve off, and the sleeve's own page could only say “ask your hub”. With the sleeve
  setting it, a look is one thing: a sheet and its settings, one version, one changelog.
- Rule:
  - AIOStreams owns what the app does. A sleeve owns how it looks: its sheet, plus the few app settings that finish the look
    where a sheet can't reach. The hub owns the service, what the apps do from the start (`autoPlayFirst`, silent trailers), and
    carrying the sleeve to every app.
  - The test for a setting: is it still right with the sleeve off? Yes: the hub's. No: the sleeve's.
  - One noun, sleeve: the section is Sleeve, the field “A sleeve of your own”, and the file `sleeve.json`, ours and anyone's, as
    `packs.json` is for avatar packs.
  - The file: `name`, `version`, `sheet` (a path from the file, on the same host) and `settings`, by the app's own names with no
    `d:`, with plain values. AIO Sleeve's sets five: `heroMode` “follow”, `aiostreams-web-interface-card-previews` false,
    `subtitleBackgroundOpacity` 70, `subtitleOutline` “none”, `subtitleShadow` true.
  - What a sleeve may set is the map (owner, 2 Jan 2027, below): aio-sleeve's `settings.json`, pinned here. The hub reads a
    `sleeve.json` one way against it, at pin time and when a manager saves an address: only settings on the map are taken, each
    checked against what the app takes and kept as the app keeps it by one fixed rule (a switch “1” or “0”, a choice its option,
    a percentage its digits, a device's under `d:` as JSON).
  - Everyone's document (D-PL-2) is the chosen sleeve's settings, then the hub's two, then an AIOStreams server's own everyone
    document, built as it is asked for. Off has no sleeve settings, and neither has a bare stylesheet.
  - The pin takes the three files from one tag, and refuses a tag with no `sleeve.json` or `settings.json`, a version that is
    another's than the tag's, and anything the reading refuses. The sheet's first line still names the version.
  - The field takes a `sleeve.json`'s address or a stylesheet's, read as it is saved and on Fetch again only: the file to 10 KB,
    then its sheet with the checks of D-TV-3 and D-TV-4. A setting off the map is left out and named in the toast (“Left out:
    preloadVersions.”); a value the app would not take refuses the save. A bare address saved before stays as it is.
  - Under Hub, General the section says how the apps look and names no setting: AIO Sleeve's row reads “<version> · Tailored to
    your screen. See it ↗”, and the sleeve's own page says what it sets and how to make one.
- Added 2 Jan 2027, by the owner, after a PIN's fourth dot slid left of its ring and a fifth digit didn't show in the apps' own
  renderer: “consistency across platforms and renderers is what we're striving for, it's a sleeve afterall, not a shapeshifting
  mask”.
  - A sleeve change is done only when Chrome and Android's WebView, WebKit (the Mac app) and AIOStreams' own renderer (TVs, Apple
    devices) give the same result.
  - It is tested as people use it: real key presses, at the TV's scale, across the whole range (a PIN from 1 digit to 12).
  - A fallback for an engine's gap reproduces the same look, never a lesser one. Where no fallback can, the look takes the shape
    every engine can draw: a PIN's four rings stay centred and a longer PIN continues to their right, in all three (the owner
    picked this over a row twelve wide, which would sit a four-digit PIN left of centre).
  - This is what a candidate is held to before it goes on the hub (D-TV-5). The daily check (D-TV-2) reads names only, and
    draws nothing.
- Amended 2 Jan 2027, by the owner, the same day: the list of what a sleeve may set lives with the sleeve, as a map in the
  app's own words, and the hub keeps none. The first build kept the list in the hub (`SLEEVE_SETTINGS`). On that list: “won't
  this grow unboundedly then we're maintaining a list in the hub that may drift in aios”. On where it should live: “or the
  sleeve repo carries a desc map? did fable eval that? otherwise i guess sleeve authors could lie”. Two independent evaluations
  of the whole space (a hub list, words written by each sleeve, a map fetched live, a map generated from the app's source, no
  words at all, asking AIOStreams) both came back to that idea. On building it: “yes”.
  - aio-sleeve holds `settings.json`: each setting a sleeve may set, by the app's own name, with where it sits in the app's
    Settings (`in`), its name there, its values' names (`switch`, `options`, or `percent` with its step), whether it is kept on
    each device, and the app's own value where that is the same on every device (`default`). Every word is the app's own
    on-screen English.
  - aio-sleeve's daily check (D-TV-2) holds it to each release: the setting is still defined (a `d:` taken off first), each word
    is still a message on a settings page in the app's catalogue (`locales/en-GB.po`), each option still exists, and the app's
    own value is still what the map says. A failure opens the same issue a lost hook does.
  - `sleeve.json` stays names and plain values, with no words. A sleeve's author writes none, so there is nothing to mislabel.
  - The hub pins the map with the sheet and `sleeve.json`, from the one tag (`worker/sleeve-settings.json`), and reads every
    `sleeve.json` against it. A setting off the map is left out and named, as before.
  - The hub's own two are laid after the sleeve's in everyone's document, as a safeguard.
  - Words for a person come from the map, as the app's path: “Subtitles › Background › Opacity: yours 60% → AIO Sleeve’s 70%”.
    A setting kept on each device is named as kept there. Where a person chose the app's own value over the sleeve's (`~` in
    their document), the map's `default` gives the real value to show.
  - Why a list exists at all: 95 of the app's 120 settings can be set through everyone's document (AIOStreams web 2.39.5,
    `lib/settings/index.ts`), among them peer upload speed, the external player and version filters. Without one, a sleeve
    could set what the app does.
- Evidence, for the subtitle box (from the held branch): measured on libass 0.17.3, the engine of the desktop app, Android, Apple
  TV and the TV apps, over a bright, a busy and a dark frame. White text on the box over a white sky: 60% gives 5.7:1, 70% gives
  8.5:1. 70% is the lightest step of the app's slider (it moves in 5s) that clears 7:1, WCAG's enhanced contrast; YouTube's
  default is about 75%. libass pads the box by the outline width plus the shadow size and draws no shadow in box mode, so Outline
  None with Shadow on is a padded box with no black rim round the letters. The write-up is in aio-sleeve's DESIGN.md.
- Reach: every AIOStreams app signed in through a hub, at its next load of a person's settings (as it opens, or a profile is
  picked), for each setting the person has not set; a device's own stored value wins for a device setting. A person who had
  picked exactly the app's own value before has no key stored, so they take the sleeve's too. Native Jellyfin apps read none of
  it. A hub that turns the sleeve off goes back to the app's own banner, card previews and subtitles.
- Cost: none added. The same document, one request as before; nothing is fetched as an app asks, the map included (it is built
  in). A pin is three files where it was one, on a developer's machine, and an address two fetches where it was one, at save and Fetch again.
- Mine:
  - The version is 1.1.0, a minor: the file and the settings are new, and the sheet's address changes name. It is still the
    first release as AIO Sleeve. On the hub it is tried as `v1.1.0-rc.1`.
  - The map's shape (`in`, `name`, `switch`/`options`/`percent`, `device`, `default`) and its file names, `settings.json` there
    and `worker/sleeve-settings.json` here.
  - The map holds exactly AIO Sleeve's five today, and grows a line when a sleeve needs a setting.
  - A short never-list stays in the hub (`sleevefile.ts`, NEVER): its own two, the person's CSS, the TV layout's switch and
    `preloadVersions`. A pin whose map holds one is refused. It guards the pin; it is no list of what a sleeve may set.
  - A saved sleeve's setting that a later map drops is no longer sent (`settingsOf`), and the section's count follows.
  - `placeOf`, `wordOf` and `onDevice` (`sleevefile.ts`) turn a kept setting and value into the map's words. On, Off, the
    percent sign and “the app’s own” are the hub's only words there. Nothing on the hub's pages uses them yet; they are for the
    per-person way back to the sleeve.
  - The check can't prove a word belongs to its setting, only that a settings page still says it. Whoever adds a line checks
    that once.
  - The kept choice grows by `name`, `version` and `settings` inside `sleeve` in the hub's data, read with the hub in the one
    statement (front.ts, readHub). No migration, and nothing moved once: a hub's kept choice reads as before.
  - A `sleeve.json` is told from a stylesheet by its type (application/json), or as plain text that starts as an object does, since
    a host of raw files sends every file as text/plain.
  - A Fetch again that fails keeps the settings it had with the copy it had.
  - A setting takes effect at an app's next settings load, later than the sheet (five minutes). Going back to the sleeve's value
    for one person (a “Back to the sleeve” in the app) is not built here; nothing in this shape stands in its way.
- Amended 2 Jan 2027, by the owner (D-TV-8): going back to the sleeve's settings is built, on a person's own page on the hub.
- Code: `worker/sleevefile.ts` (sleeveMap, sleeveFile, placeOf, wordOf), `worker/sleeve.ts` (SLEEVE_MAP, settingsOf),
  `worker/sleeve.json`, `worker/sleeve-settings.json`, `worker/appdefaults.ts` (everyoneDoc),
  `worker/front.ts` (readHub), `worker/api.ts` (setSleeve, sleeveRead), `scripts/sleeve-pull.mjs`, `src/pages.tsx` (Sleeve),
  `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [apps.md](../apps.md#who-does-what), [keep-it-running.md](../keep-it-running.md#the-sleeve),
  [dev/README.md](README.md#the-sleeve), [aio-sleeve](https://github.com/miraclx/aio-sleeve#what-it-sets).

### D-TV-8 “Use the sleeve’s…”: each person sees where their apps’ settings differ from the sleeve’s, and clears those with Apply
- Decided: 2 Jan 2027, by the owner. On a person's own choice in the app always winning over the sleeve's, asked how someone would
  get the sleeve's back: “how do they know the sleeves value, it's too involved”, and “can't be go and check, then do it
  yourself”. On putting the button in: “Yes”. Then, shaping it: “could it be like you see the sleeve, it tells you what would
  change then you apply? atp do we need undo?”. So: a preview, then Apply, and no Undo. On naming settings after AIO Sleeve's
  own (a heading “Subtitles” and the like): “the fancy term 'Subtitles' we're overfitting”, so nothing in the hub is worded for
  one sleeve.
- Reason: the AIOStreams app keeps a person's settings in their own document and lays it over everyone's, which carries the
  sleeve's (D-PL-2, D-TV-7). A key in their own document wins, and a key taken out of it follows everyone's again (AIOStreams web
  2.39.5, lib/settings/store.ts: synced, read and write). The app stores only what the person chose away from everyone's, and `~`
  where they chose the app's own value over everyone's. The hub reads and writes that document as the person, with their apps'
  own sign-in, as it writes their watched marks; AIOStreams and AIOMetadata both store it as sent. The app reads settings only
  as it starts or a profile is picked, and saves its whole set of the person's own keys whenever one changes (store.ts,
  syncPreferences, push).
- Rule:
  - The row: on a person's own page, under You, Watching, only while the hub's sleeve sets app settings (none with the sleeve Off
    or a bare stylesheet). Its title is the sleeve's own name and “’s settings” (“AIO Sleeve’s settings”), its hint “AIO Sleeve
    starts your apps with a few settings of its own. Where you’ve chosen your own, yours is used.”, its button “Use the
    sleeve’s…”. A manager's view of someone's page has none of it, and the hub refuses anyone but the person.
  - The preview: pressing it reads their document once, then, and keeps nothing. It lists each setting the sleeve sets, in the
    sleeve's order, where their own value is another, in the app's own words from the map the hub pins with the sleeve (D-TV-7,
    `settings.json`): “Subtitles › Background › Opacity: yours 60% → AIO Sleeve’s 70%”. A value of `~` says the app's own value
    where the map gives it, else “the app’s own”. Nothing differing: “Your apps already use AIO Sleeve’s settings.” and Close.
    A setting the sleeve keeps on each device is never listed; a quiet line names it as kept on each device, staying as each
    device has it.
  - Apply reads the document again and writes it back with those keys taken out, each only where it still holds the value the
    preview showed. The toast: “2 settings now follow AIO Sleeve. Each app takes them up the next time it starts.” No Undo:
    any of them can be chosen again in the app.
  - The stale-save guard: Apply keeps, in the person's data (`sleeveBack`, by hub and person), the values it cleared and their
    AIOStreams apps at that moment. A device leaves the list as it next reads their settings. Until then a save from it has
    those keys taken out where they still hold the old value, so a new choice always goes through. The record ends when the
    list is empty, or a month after the press.
- Cost: opening the preview is one request to the person's own setup (or AIOStreams' server), as them; Apply is two, a read and
  a write. Nothing in the background, and no request an app makes reads anything more: the record is read with the seat, in
  the statement that reads it anyway (front.ts, seatOf). A device's first settings read after a press is one small write.
- Mine:
  - Apply re-reads before it writes rather than writing back what the preview read: the preview can sit open for minutes, and
    writing that copy back would undo everything the person changed in an app meanwhile. So Apply is a read and a write where
    the brief counted one write. A key changed in an app since the preview is left as it now is, and not counted.
  - The comparison is of values as the app keeps them, so it holds for any sleeve's settings. The words come from one place
    (sleeveback.ts, labelOf and valueOf), which asks the pinned map (sleevefile.ts, placeOf and wordOf). The owner asked where
    the names come from (“how will it know what each item is? anybody can define their sleeve jsons right?”; “won't this grow
    unboundedly then we're maintaining a list in the hub that may drift in aios”), and chose the map in the sleeve repo (D-TV-7).
  - Only AIOStreams apps go on the list (devices.app, as the app names itself), since only they keep these settings.
  - Both endings, whichever comes first: the list alone could wait for ever on a device put away, and the time alone could end
    the guard while an app still runs. A month, because a TV app can sit open for weeks without starting again, and the guard is
    for that app; one not opened in a month starts fresh when it comes back. A record past its month is ignored, and left in the
    data until the next press writes over it.
  - A second press keeps the values the first cleared that are still held, and takes the person's apps as they are then.
  - Each running copy remembers an app's seat for twenty seconds (front.ts, REMEMBER): the copy that answers Apply forgets the
    person's at once, another may let a save through with the old values for up to that long after the press.
  - Someone still on AIOStreams' own server, whose server keeps an everyone document of its own, follows that one where its
    manager set a key (D-PL-2), which the preview does not read (it would be a second request): it says the sleeve's value.
- Code: `worker/sleeveback.ts` (labelOf, valueOf), `worker/sleevefile.ts` (placeOf, wordOf, onDevice), `worker/front.ts` (prefsAs, seatOf, the read and the save of a person's own settings),
  `worker/api.ts` (personAction, state), `worker/sleeve.ts` (sleeveNameOf), `src/pages.tsx` (SleeveBack, SleevePreview),
  `src/sample/fake.ts`, `tests/api.test.mjs`, `tests/browser.mjs`
- Home: [apps.md](../apps.md#aiostreams-apps).
