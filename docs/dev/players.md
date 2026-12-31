# How the player apps behave

For people working on AIOHub. Using it? See [the docs](../README.md).

What each app was seen doing through the hub, from its request logs and from watching along on test and live hubs between
2026-11-24 and 2026-12-07. The hub's handling (worker/front.ts) is written against these. Re-check after a big app update.
Each fact's evidence, confidence and what it led to is its entry in [learned.md](learned.md), cited here as `learned:<id>`.

| | Strand | Odin | Nuvio | Nuvio Web | Streamyfin |
|---|---|---|---|---|---|
| Progress reports (learned:L-RP-01) | every 10 s while playing, and every 10 s while paused too | every 5 to 6 s, while playing and while paused | every 10 s while playing | not measured | not measured |
| Opening a title (learned:L-DL-02, learned:L-DL-07, learned:L-DL-10) | PlaybackInfo, intro times, then a 64 KB read of the file's start | PlaybackInfo, a 1 KB peek; plays with no file reads through the hub | a 256 or 512 KB read of the start; one mid-file read each seek | one read from the start to the end (`bytes=0-`), no intro times; closed at once, its stop comes with no play heard | |
| Playing (learned:L-DL-04) | an open-ended read from further into the file every 3 to 8 min, each with a 1 MB read elsewhere; reads straight from the stream between | none through the hub | | | |
| Resume (learned:L-DL-07) | | | | one read from the middle | |
| Download | one file request from the app's own side, not the player's, no Range; paused and resumed, or cancelled, sends nothing more (learned:L-DL-01) | none (learned:D-DL-3) | | none (learned:D-DL-3) | one `/Download` request; no pause; cancel throws the file away (learned:L-DL-06) |
| One version only | | picks it by itself (right-click to choose) | | | |
| Drop / un-drop | `POST /Users/{u}/Items/{id}/Rating?Likes=false`, `Likes=true` or `DELETE` | | | | |
| Clear from Continue Watching | `POST /Users/{u}/Items/{id}/UserData` | `POST /UserItems/{id}/UserData` | | | |
| Save to the watchlist | its Favorite is `FavoriteItems`, as Odin's heart (learned:L-PL-01, amended 18 Dec); its Watchlist goes to the tracker set in Strand | its heart is `FavoriteItems` | its "+" is its own library: nothing reaches the hub, Trakt or MDBList (learned:L-PL-03) | | |
| At the end of a file | ticks it watched (`PlayedItems`), the gate's clip too (learned:L-MK-03); a run of a clip in place of a title can stay its resume point in its own state | | | | |
| After a long pause | reports can stop, with no stop sent; the finish arrives as a tick (`PlayedItems`); playing on reads the file with no reports (learned:L-DL-05) | keeps reporting | | | |
| Skip credits on a film | its own button; asked the hub for no markers on the one film tried | asks `MediaSegments` as the film opens | | | |
| Next episode | a 30 s countdown that starts the next one, with its own preload: a 64 KB read of its start, one near its end minutes later (learned:L-DL-03) | | | | |
| Search | `/Users/{u}/Items` for films, shows, videos and music videos, 20, at each key from the second letter, dropping the one before | `/Search/Hints` (8) at each key, then `/Items` (30) | `/Items` for films and for shows apart (30), each sent twice, at each key from the second letter | | |
| Socket (`/socket`, learned:L-PL-07) | none seen | 1.2026.308 signs it in by a header alone, later builds in its address; the hub carries either to their server as the person | | | none seen |
| Watched state | can keep its own, apart from the server, when its own tracking is on (learned:L-PL-01) | | | | |
| Subtitles (learned:L-PL-08) | its own pick (Auto-Select Subtitles), not the server's; lists the file's own tracks from the file, the server's under "Downloaded"; ASS as plain lines unless "Keep original ASS styling" is on | | | | |

Other clients, as their own code says they report (read from their source on 7 Dec 2026, not measured through the hub; learned:L-RP-01):

| Client | Progress reports while playing | While paused |
|---|---|---|
| jellyfin-web | every 10 s | every 10 s too |
| Jellyfin for Android | | stops |
| Jellyfin for Android TV | every 3 s | every 15 s |
| Swiftfin | every 5 s | every 5 s too |
| Findroid | every 5 s | |
| Finamp (music) | a heartbeat every 150 s | |
| The Jellyfin server itself | stops a play it has not heard from for 5 minutes | |

So a paused player costs requests on most apps: Strand, Odin, jellyfin-web, Swiftfin and Android TV keep reporting while paused,
between one every 5 s and one every 15 s (Needs a look names one past a thousand reports in a pause).

What this means for the hub:

- **A play can go quiet** (learned:L-RP-02). In the week to 2026-12-02, 22 of 67 Strand plays never sent a stop, 16 of them left on a pause. The hub
  shows what it heard (when it was paused) and the tick as a line of its own; it never makes up the minutes between.
- **A failed start silences Strand** (learned:L-RP-03). When the start of a play came back 502 from the person's server (2026-12-04), Strand
  sent no progress and no stop for the whole 59 minutes; a failed progress report is harmless, the next comes 10 s later.
  In the four days to then, 17 of about 9,300 reports from Strand and Odin came back 502. So the hub answers a report the
  server fails 204, as Jellyfin does, and sends it on once more by itself (flows.md, 4).
- **Requests** (learned:L-CO-01): about 350 an hour of watching on Strand or Nuvio, about 620 on Odin. A player left open and paused keeps
  sending reports: an Odin left overnight sent about 2,600. The hub answers them, so they count towards the day's requests.
  One on a sleeping Mac reports only as the Mac wakes, every 16 to 17 minutes (seen 2026-12-04): nothing to speak of.
- **Downloads:** a fetch with no play around it counts as one when the app asks for it (`/Download`, `/File`), or when any app
  asks for the file plainly: no Range and no Icy-MetaData, and no read with a Range within a minute of it (learned:D-DL-4), as a
  Strand download does (learned:L-DL-01); how many reads it took says nothing (learned:D-DL-1). Players name their bytes: `bytes=0-`
  (browsers, Nuvio Web, mpv), peeks and mid-file reads (Strand's player, Odin, Nuvio), or a plain open read with a Range seconds
  later (Nuvio on Android TV); none of those is a download (learned:L-DL-11), nor is a read by hand (curl, xh, HTTPie, Wget).
- **Continue Watching under a row** (learned:D-CW-1): Plezy (read from its source, 19 Dec 2026) asks Continue Watching and Next Up
  for each library it shows (`ParentId`, "Continue Watching in <library>"); their server answers the whole list under every row. The
  hub answers those empty, and Plezy leaves the section out; asked without a row, as on its Home, it goes on as before.
- **Plays the app never reported:** three or more reads over five minutes or more with no report and no download is a play
  (learned:D-DL-2): Activity shows it with about how long it played, and it counts as interest, never as watched.
- **Subtitles on or off** (learned:L-PL-02, unverified): the hub tells every app, in the user it reads (signing in,
  `/Users/Me`, `/Users/{id}`), the person's Subtitles setting as Jellyfin's `SubtitleMode` (Smart by default: on when the audio
  isn't in their language) and their first subtitle language as `SubtitleLanguagePreference`; and it gives each version the
  subtitle that mode starts with (`DefaultSubtitleStreamIndex`), which their AIOMetadata leaves unset. Strand 1.0.4 reads neither
  (learned:L-PL-08); which other apps follow either is not known, and an app with a subtitle setting of its own may keep it. Re-check in each app with a film in
  another language, on Smart and then on Never.
- **Which audio plays** (learned:D-AU-1; Strand and Odin seen 13 Dec): each version is given the track the person's Audio setting calls for
  (`DefaultAudioStreamIndex`, and the file's own default mark, `IsDefault`, moved to it: the title's original language by default, from its `OriginalLanguage` or TMDB's), over the track 1
  AIOMetadata gives every version, and its starting subtitle is then picked against that track. An app that plays the server's
  default track follows it; one with an audio choice of its own may keep that. Re-check in each app with a dual-audio anime film.
- **Subtitle names** (learned:L-PL-06): a track whose name says no language (AIOMetadata names a file's own track by its format:
  "subrip") is named for the apps: its language ("English", else "Unknown language"), its own title, "OpenSubtitles" for one from a
  subtitle source, and Forced or SDH ("English · OpenSubtitles"). So is a file's own track labelled by its language and format alone
  ("English subrip", "Italian subrip Forced", which Strand shows as it is): "English", "Italian · Forced". One from OpenSubtitles with
  no release's name is titled "OpenSubtitles", as SubSource's are, since Strand names a track by its language and Title ("English -
  OpenSubtitles (srt)"); its label is "English · OpenSubtitles". Names that say more beside their language are left as they are.
  A file's own track labelled by language and format alone in any format ("English ass Forced", "English hdmv_pgs_subtitle") reads by
  its Title where it has one ("English · Full"; Forced said only where the title says neither forced nor full lines) (learned:L-PL-08).
- **Strand and a file's own subtitles** (learned:L-PL-08): Strand reads them from the file and lists them under "In this file"; it
  listed the server's entries for the same tracks under "Downloaded" too, and fetching one failed (their server has no file for a
  file's own track). Strand is no longer shown those entries; every other app is. Strand picks its starting subtitle itself (a track
  in the file first), not by the server's choice, so a release that flags its full track forced starts on the signs and songs there.
- **Drawings in subtitles** (learned:L-PL-08): an ASS sign is often a drawn box, a line of commands and points ({\p1}). The hub takes
  those out of every subtitle file it passes on (a subtitle source's, in ASS, SRT, WebVTT or Jellyfin's JSON), so an app that reads
  ASS as plain lines never prints the coordinates. A file's own track is read by the player from the file: in Strand, turn on "Keep
  original ASS styling" to have those drawn.
- **A player left paused on another device** (learned:D-PB-1): Odin and Strand go on reporting while paused, so one left open on a Mac
  while the phone plays on would keep sending the title back to its spot (their server keeps one resume point a title, the newest
  report's). The title follows the device that last acted on it; a paused report from another device, where that device last was,
  is answered by the hub and goes no further, and so does its stop. Nuvio and Streamyfin send nothing while paused, so nothing changes
  for them; in a watch session their pause holds its play all the same until it stops (learned:D-WT-1).
- **A player put to sleep paused** (learned:D-ON-1): Strand on an iPhone reports while paused only while it is on screen; locked,
  it says nothing until it is opened again, then often only that it stopped, half an hour or more on. Its stop ends its sitting for
  as long as a paused one counts as on (45 minutes). Until then it is off as soon as anything else of theirs plays: a player that
  goes on reporting while paused (Odin, Strand on screen) is noted again when something else plays, and stays on.
- **The gate:** a paused person, one past today's limit, or one watching together who opens another title while the session's play
  is live, is offered one version named with the message (on the title's page too). No app shows a
  refusal well (one shows no versions, one says no streams, one crashes), so playing it plays a clip of the message (8 s; watching
  together's 3 s). A clip is not the title (learned:L-MK-03): for 10 minutes after it was handed to a device, or until that device is
  given the title's own versions or file, that device's reports of the title and its ticks of it (Strand ticks the clip at its end) are
  answered and dropped. An app paused partway into a file that carries on once the gate is up asks the clip for a part far past its
  end; the clip answers every part with something it can read to an end, never 416, which Strand asked again for about 1,700 times
  in 18 minutes (learned:L-PL-12).
- **The first version plays by itself** in most apps, so the hub orders versions (worker/versions.ts): probably another
  title below the rest, then one the person can follow first (their audio, or a subtitle in their languages), among
  those ready to play the same way, as AIOStreams, Comet and Umbrella put cached files first (one still to be fetched
  takes minutes). An app that plays the version under the title's own id (jellyfin-web) is given the new first under it.
  AIOStreams apps name a version by its `aiostreams.id` (learned:L-VR-02), so they get the order without the Id exchange.
- **Search** (worker/search.ts): the hub reads what was typed with TMDB (a title, a theme, a person, a misspelling) and has
  the person's own server answer for the titles it found, under the ids that server's own search uses. Who answers is decided
  by the words, not by which answer comes first: the hub when TMDB's reading has titles within the person's settings, else
  their server's own search, asked only then. Only a search the hub takes over 2 s on (HEDGE, their own search's p90) has
  their server asked as well, whichever answer comes first sent. Every page of the same words is the same side's, on any
  device (one past the end is an empty page with the hub's count), and so are suggestions and the search that follows.
  Fewer than five letters go to their server at once. What TMDB said is kept ten minutes in memory, for that person, so
  Nuvio's four requests a key and Odin's suggestions then search cost one reading; when the hub answers, their server is
  asked for the titles once a kind, in parts of four at once (it makes a request's titles four at a time, so a page of 30 it had
  not made lately took eight turns, past 2 s), identical requests at once sharing each part, and never for its search; when the
  hub does not answer, each request asks its search as before. A newer search from the same device lets the
  older one go: it asks TMDB nothing more, nor their server for its titles (that request gets their search's answer). Wikipedia is asked only when TMDB found nothing at all and
  the device has not searched again for 800 ms. Odin's suggestions: AIOMetadata has none, so on a server seen to give none
  where its search found titles, only its search is asked (one call, not two).
  Before (race at 9aeca41, which waited up to 1.5 s): Nuvio's search p50 425 to 647 ms, p90 829 to 1623 ms; the hub's list
  reached the app on 6 of 16 first asks (TEST, 4 Dec).
- **Lists as their server counts them** (learned:L-AM-01; worker/kept.ts, ended; measured with players.mjs on TEST, 4 Dec 2026): AIOMetadata
  (4.2.3, listTotal) counts a list as one page more than it has given, until the page it ends on, which says exactly where it
  ends. It gives 50 a page to an app that asks for more than 100 (Odin asks for 500, and asks once more from where the answer
  ended, never a third time: so 100 of a library), and reads `Limit=0`, Odin's count under a folder's tile, as 1, so counts
  anything longer as 2 unless it knows the length. The hub corrects only what their server said: once a list's last page has
  said where it ends, a page asked for past it (Strand pages until one comes back empty) is answered at once, and a count that
  only said more follow says where it ends, for ten minutes, until something of theirs moves. A count is never lowered on a
  page their server says goes on: Odin would then stop at 50. A tile's count stays as their server says until the hub has
  seen that list's end, which Odin's three covers show only for a folder of three or fewer.
- **Asked twice at once:** Odin asks for its libraries two or three times as it opens, and for the newest films and shows
  twice. While the first is on its way, the same request of the same person is one call to their server (kept.ts,
  together), each app given the answer with its own sign-in and address; never across something they did meanwhile.
- **Unwatched across every library** (Odin's random unwatched row of 240): AIOMetadata reads "unwatched" only within a
  library, so 8 of 240 came ticked, 6 of them twice. The hub leaves out what is ticked and what came twice (front.ts,
  unwatchedOnly).
- **Watched marks** (learned:L-MK-01): AIOMetadata marks MDBList watched at the first progress report at 80% or more. The hub sends Trakt
  start, pause and stop, and Trakt marks it watched at stop.
