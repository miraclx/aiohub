# When a server fails (built)

For people working on AIOHub. The plain version: [Servers and the backup](../keep-it-running.md#servers-and-the-backup).

AIOHub stands between the player apps and two outside servers: **AIOMetadata**, which gives each person their Home, titles,
search and history, and **AIOStreams**, which finds what plays. Both are run by other people, often volunteers, and both fail.
The aim, in the owner's words: **minimize downtime, maximally**, with a sound reason for every move and nothing wasted.
Checked against [What AIOHub is for](../vision.md): "Nothing has only one way to exist. Servers can be changed," and "Say what is
happening." Marked **(built)** where it is: all of it, from 7 December (step 5), with tiered readiness (step 6) the same day.

## What 6 December taught

- **The server everyone was on failed in the evenings for a week** (18:00 to 21:00 UTC, 29 November to 5 December), then badly:
  77% up over a day, after a good month (98.2%). A good month says little about tonight.
- **Moving was quick; history was not.** Eleven setups were made elsewhere in about a minute, but history was read from the server
  that was failing, and the hub had its own copy for one person in nine.
- **The hub's own cleanup removed six setups on the failing server before their history was read.** The server took the removal and
  answered with an error. Those six lost what only that server held.
- **Nobody was told.** The owner found out from an uptime alert and a member.

## What it must be

1. **As little downtime as there can be.** None for streams; none for reading Home either while another listed server answers (step 5);
   minutes for what is written there (a tick, a heart), until the switch.
2. **Never without a reason.** A move needs evidence that cannot come from one person's app, one blip, or the hub's own path.
3. **Cheap when nothing is wrong.** One call a run.
4. **Said once, to the right person.** The manager hears when the hub acted on its own or needs them; a member hears nothing unless
   something touches them.

A wrong move costs a minute and loses nothing (history copied, setups held); a missed one costs an evening. So the hub leans
towards moving, and never undoes its own move by itself.

## The two servers are not alike

| | AIOMetadata | AIOStreams |
| --- | --- | --- |
| What the hub keeps there | a setup for each person (Home, sign-in, history) and the hub's own | one setup for the hub, a variant per person who differs |
| State only there | each person's history (copied here, built) | none: rebuilt from the hub's settings on each save |
| Down, apps get | last good Home, Continue Watching, Next Up, titles opened lately (kept copies, built); with a Home list, everything else read, play too, from the next listed server (step 5, built); without one, nothing else, no play | Home as usual; play gets nothing. Someone with no Home setup of their own yet (a new person, or anyone on a hub with no TMDB key) reaches AIOStreams directly: with it down, their apps get nothing until it answers |
| The hub sees it fail | the apps' calls pass through it (servers.ts, built) | every stream lookup passes through it (streams.ts, built) |

So: AIOStreams, which holds nothing of anyone's, is ready everywhere and chosen **per request**. AIOMetadata, which holds each
person's world, is ready everywhere and **switched**, then filled.

## Tiered readiness (built, 7 December, step 6)

Owner's design. Keeping everyone's setup on every listed server cost calls on servers that would never be used, and put everyone's keys
on all of them. Now, on each side's list, **the place is the role** (worker/tiers.ts):

- **The top is live,** always.
- **The next in line** is the first server under the top that is not failing: the only standby kept ready (everyone's setups made there and
  kept current: native.ts, homesReady and ready, which now look at it alone; the sync marks people behind on it alone).
- **Everything further down stands by:** listed, nothing made there.
- **Failing** is a server's own fact, kept once for the whole site (rows_cache, `#site`, `servers`, by side and address: checks failed in a
  row, since when, why): its check failed twice in a row (about an hour apart), or it failed when asked at a switch. A blip changes
  nothing. One pass lets it go. A failing server is greyed with its reason wherever it sits ("Not answering since 19:42", "Not passing its
  checks since 14:05").
- **Moves happen on events only.** The live one failing: the next in line takes the top at once (the switch below), and the one it left
  drops right below it (homesAfter) with its setups, greyed. A server becoming failing sinks below the first one under it that passes
  (tiers.ts, sunk), for every hub that lists it. Nothing climbs back by itself: a server that passes again stays where it sank. The
  manager's drag overrides (to the top: move everyone, asked first).
- **When the next in line changes,** the new one is made ready at the existing pace (native.ts, readyNext: everyone whose setup there is
  missing or not in step is behind on it; about fifteen minutes for a dozen people). Setups on a server that stopped being next in line
  are kept a week (failover.ts, `standing`), then left behind for the cleanup (leaving), never one whose history is unread. A server that
  becomes next in line again is made ready again. Hubs that kept everyone ready on every listed server: everything below the next in line
  stops being caught up the first run after the update, and ages out after the week.
- **Checks.** The live ones as before (the apps' traffic, and its own check every full run). Every listed server once an hour, once for
  the site however many hubs list it (failover.ts, servers: the longest unchecked first, six a run at most, within the run's calls): the
  next in line its setup's own check, opening a hub's setup there; one standing by, with nothing of the hub's there, a lighter one (check.ts,
  light: Home, `GET /api/config` answering as AIOMetadata with its app side not off; Streams, `GET /stremio/manifest.json` answering with
  an id). At a switch the candidates are checked again, side by side, each the way its tier allows.
- **Step 5** (front.ts, readyFor) asks only servers holding the person's setup: the next in line, and any whose setups are still kept.
- **A person's hand edit on the live server** reaches the next in line too: the sync only reads a person's setup when the hub changes
  something of theirs, so a copy given a day ago or more counts as behind; the run reads theirs in use (one call) and saves it over the copy
  only when what it holds differs from what the copy last got (`held`, a hash). So a hand edit arrives within a day, at one read per person
  a day when nothing else changed.

## Lists

The Servers card keeps an ordered list for **Streams** (built) and for **Home** (built): the one in use first, then where the hub may go, up
to three more. Each is checked when added (api.ts, setHost, setStreams and setHomes; native.ts, tryServer: a Home server that will not take
setups, or whose player apps are off, is refused). Listing a server means: move there if the ones above it fail. Only the
next in line holds everyone's setup, and so their keys (tiered readiness, above); the card says so. A list of one: nothing moves by itself.

Any listed server has **Use this one now** (built: the switch below, by hand): to go back after an automatic move, before a server's announced
maintenance, or away from one that is slow without failing. A server chosen by hand is simply the one in use: the same rule applies
to it, and if it fails the hub moves on. A move by hand is not one "by itself": it clears the record of the last automatic move, so the
card no longer says the hub moved there by itself, and no "Moving everyone" line follows it. It notes no time of its own, so for about
three minutes after it, app failures marked on the server left still count as failures of the new one (step 4 cannot tell them apart:
the marks name the kind of server, not which). That only brings extra checks of the new server, one call each; the hub still moves only
if the new server fails its own check twice, so it is never a wrong move.

## Streams: chosen per request (no downtime) (built, 7 December)

- The hub's one AIOStreams setup is kept on every listed Streams server, each with its own id and password (the vault:
  `players` on the one in use, `players@<host>` on each other): the one in use gets a change at once; the others are marked behind
  (rows_cache, `streams-behind`) and caught up by background runs, one hub and two servers a run (native.ts, ready), each given the
  setup as the one in use holds it, hand edits in its Advanced page included, less the sources that server does not offer. A
  server added is asked what it is first, as setHost asks (api.ts, setStreams), and its setup is made by the next runs. Taken off
  the list, its setup is left behind and removed as any old one. Three at most besides the one in use.
- Each person's AIOMetadata setup asks **the hub** for streams (`/api/streams/<token>`, as their rows are `/api/rows/<token>`; the
  token is theirs alone, apart from the rows token). The hub asks the first server; on no answer, a 5xx, a 429, or an answer that is
  AIOStreams' own error (a 200 whose streams' ids all start `aiostreamserror.`, looked for only in an answer under 32 KB), it asks
  the next at once; if the first has said nothing in 6 seconds, it asks the next too and takes the first good answer; all within 14
  seconds (AIOMetadata gives up at 15 and never asks again). The path, the user agent and the app's names go on as they came; the
  answer goes back untouched, never kept or logged (it carries links to files). With every server failing, the first one's answer
  goes back as it came.
- The manifest (what the setup offers, which AIOMetadata reads for subtitles) is kept at the hub per server and answered from there
  for a day, and whenever the servers fail: one failed manifest read turns subtitles off in AIOMetadata for an hour.
- So a failing Streams server costs nothing: the next play is answered by the next. When the first answers again, requests go back
  to it; nothing was moved, so nothing is undone. **Use this one now** makes a listed one the one in use with the setup already
  there; the one it was on goes to the top of the list.
- The hub sees every stream request, by person and minute, as it sees AIOMetadata's: whether the first server failed it is counted
  (servers.ts, tally, under AIOStreams, with a keyed mark per person and minute), evidence for step 4.
- **Said (built, 7 December, step 4: failover.ts).** Nothing is moved for Streams, so nothing is decided: only reported. With lookups
  failing on the first lately (any person's marks), its own check (the manifest with the hub's setup there, as check.ts asks it) is made
  each run, and failing twice a minute apart says lookups have come from the first listed server that passes: "backup.example is now in
  use for streams: streams.example stopped answering." once, and on the card under Streams until the first passes again ("Streams have
  used backup.example since 19:20: streams.example stopped answering."). None passing: Needs a look.
- Fixed alongside: an AIOStreams save never holds up anything of AIOMetadata's (the two steps of a sync run side by side, and a
  person's setup names the hub, not the server or their variant); hand edits in AIOStreams' own Advanced page are carried to each
  server, and to a new one on a move, as AIOMetadata moves carry them.
- Not covered by any of this: the debrid account behind every Streams server. A second debrid service in the AIOStreams setup is
  the only cover for that, and a cost for the owner to weigh.

## Home: ready on every listed server, switched in minutes

**Ready (built, 7 December).** Each person's setup exists on every listed Home server (the vault: `aiom` on the one in use,
`aiom@<host>` on each other, its own password), made after the server is added by background runs (native.ts, homesReady: one hub
a run, four people at most, twelve calls at most), each a copy of the person's setup in use as its server holds it (one read; hand edits
come along), saved over the one there (a read and a write) or made there (one call, its password in the vault first). Settings: the one
in use gets a change at once, as before; each kept one notes what was last sent to the one in use (`sent`), and the sync marks a person
behind on any listed server whose copy differs (rows_cache, `home-behind`, by hub and person: the servers), for the runs to catch up. History
is not kept in step: it is filled at the switch. Taken off the list, a server's setups are left behind (unlistedHome), to be removed as old
ones are. Someone removed takes theirs with them (dropHome).

**When it moves (built, 7 December, step 4: failover.ts).** All three:
1. **The apps fail:** two or more people's apps fail on routes that are always there, the most in any one minute of the last three (their
   marks land a minute late: servers.ts writes a minute when its next one begins; people counted by a keyed mark, never named, and never
   from before the last move, as the marks name the kind of server, not which); or the only person on a one-person hub; or, with nobody's
   app seen for twenty minutes, the hub's own check alone (check.ts, appsFail).
2. **The hub's own check fails twice,** at least fifty seconds apart with no pass between: their setup opened directly (check.ts). An answer
   means the trouble is between, not the server: nothing moves, and the failed checks are forgotten. A server with no setup of the hub's to
   open is not checked.
3. **The next server on the list passes** its own check (the listed ones checked side by side, three calls at most); else the one after.
   None: nothing moves, the manager is told, and the card says so until the server in use answers.

**Where each part runs, and why.** The cron alone. An app's call through the hub does what it did before (but for step 5, below: a
read the server fails is asked of the next): its failure is a keyed mark, written as its minute ends. Every run (every five minutes) looks at each hub with a list: the Home server in use's own check, one call,
nothing written; six hubs a run in turn when there are more. Between the fifth minutes, where runs used to end at once, a run reads one
thing, whether any app failed lately (one query), and only then looks at those hubs, so a run every minute is what a failure gets, at
either pace. The first check comes the minute after the first marks land, the second a minute later, and that run checks the next servers,
switches and syncs: about three minutes from the first failures to everyone switched (the 3 to 5 minutes asked), and with nobody using
the hub, two runs five minutes apart. Kicking a check from an app's call would save at most a minute, at the cost of outside calls in the
apps' path; and the switch, with the sync after it, belongs where the rest of the sync runs. The uptime tracker is not asked: the next
server's own check, made now, is the better word on whether it answers, and the tracker never starts a move.

**The switch (built, 7 December: Use this one now, by hand or by itself).** By itself, it is the same: the hub's data with the listed
server in use and the one it was on at the top of the list (failover.ts, homesAfter, which setHost uses too), its setups flagged and the
changes to pick for noted, then the sync, at once, in that run, which switches everyone kept there in step (takeUp) before anything else.
It is not asked what it is again (it was when listed, and just passed its own check), and is written only over the data it read: a save
by the manager meanwhile wins, and the next run looks again. Everyone whose setup is kept on the next server in step is switched to it at
once, as the sync begins (native.ts, takeUp, switching): the hub's own records in one batch, about eight statements however many people,
no call; their sign-in (the hub's own record of it) with it, so nothing changes for the apps until then, and nothing after but the server
they reach. Someone whose setup there is behind gets their settings there first (a read and a write), then is switched the same way
(syncHome). Someone with none there yet moves as before (moveHome: made, history, checked, switched). Then each new setup is filled
(native.ts, filled): what the setup they left holds read into the copy in one short read, while its server answers, and the copy sent
there, as a move sends it; five calls a person, a few people a pass. Their history stays owed until it is seen there (history.ts,
verify). The hub's own and each group's Home setups are kept on a server only once a switch has left one there, and are taken up the
same way; otherwise made there at the switch. Meanwhile Continue Watching and where each person stopped come from the hub's own records
(kept copies with places from plays, built: their copies are told the new setup is theirs). The setups on the server left are kept ready
there, as it goes to the top of the list; one whose history was not read at the switch (its server silent) is marked so, read by the
history step when it answers (history.ts, verify), and held until then if it is taken off the list. Old setups are never removed before
their history is read (built), and not at all while their server is on the list (native.ts, leaving: a person's own on a listed server is
neither tried nor given up on).

**Never back by itself (built, 7 December).** The evening of 6 December was a server answering and failing for hours. The hub moves again only when the
one it is on fails, to the next on the list, which may be the one it left, its setups still there.

**Home per request (built, 7 December, step 5).** As Streams are: a request the server in use fails is asked of the next listed server,
from the person's setup kept ready there, and the first good answer is the app's (front.ts, readyFor; the race is streams.ts's). So the
minutes before the switch have no gap for anything the apps read: a Home, a title not opened lately, its versions, play. It replaces "play
in the gap" (the hub answering play itself), which covered play alone. Seen on the test hub (7 Dec): the same person's setups on two
AIOMetadata 4.2 servers give the apps the same ids, the user's, a film's, a show's and an episode's; so a request goes there unchanged but
for the address and the sign-in.
- **What goes there:** an app's read (GET, HEAD) and a title's versions (PlaybackInfo, a POST), for someone on their own setup, on a hub
  with a Home list: the routes the tally looks at. Not a playback report: the hub already answers it 204 when their server fails and sends
  it there once more, and history comes along at the switch. Nor any other write: a tick or a heart there would live only on that copy,
  lost if the server in use comes back. Not pictures: posters go to the hub's own Home setup by a redirect made with no call, so there is
  no failure to see, and sending them to a person's copy would hand the app that copy's address. Not video: a version's stream has its
  kept address (the stream stand-in), and a version the copy gives keeps its address the same way, so play goes on. Nor a live connection.
  So in those minutes a poster the app has not shown before can be blank (left on purpose, below).
- **What counts as failing:** no answer, a 5xx, or a 404 on a route every such server has (the libraries, Continue Watching, Next Up, the
  newest, server and user info: how the 2 December outage answered). That is the tally's own failure (servers.ts, judge), one meaning. A
  404 elsewhere (a title that is gone), a 401 (signed in again first, as ever; a sign-in refused is not the server's trouble, and the
  trigger does not count it either), and any other 4xx are answers, and go back as they came.
- **Slow:** when theirs has said nothing in 10 seconds (SLOW, where the tally counts the call failed anyway), the next is asked too, theirs
  still welcome, and the first good answer taken; the one after that 10 seconds later. Not sooner: a Home row can take seconds on a cold
  cache, the copy there has no history yet (their own answer is the better one), and the apps' own limits are unknown and vary, so a
  sooner hedge would put a second call on a volunteer's server for every slow answer and win little. A page past Home with no copy to
  stand in waits 10 seconds for theirs, not 20 (PATIENCE), when there is somewhere else to ask.
- **Kept copies first.** Where the hub has a copy that stands in (a Home, Continue Watching, Next Up, titles opened lately), it does, as
  before: it holds their history and where they stopped, which the setup on the next server gets only at the switch. The next server
  answers what has no copy.
- **Shown as theirs:** the answer is rewritten as the one in use's is (its address to the hub's, its user id to theirs, its sign-in to the
  app's, its server id to the hub's), so the app sees the same ids and the same server; `x-hub-from: ready` says where it came from.
  Never kept as a copy of theirs (those are the server in use's); a version's address is kept as any is, so a play of it works.
- **A title's versions in the right order:** the right file first (versions.ts) needs a few facts about the title, asked of a server. When
  the next server gave the versions, they are asked there too, since theirs is failing them as well; each server's are kept by that server
  (front.ts, factsAt), so what theirs failed to find in those minutes never stands in for the server they are on after the switch.
  learned:L-AM-02.
- **Sign-in there:** made the first time it is needed, with their Jellyfin user name and app password (the copy holds both), kept as their
  own is (the vault, `upstream-aiom@<host>`, by hub and person) and remembered by each running copy 20 seconds; within their sign-in brake
  (six in ten minutes, shared); one turned away there is made again once; a refusal there never reaches the app. It goes with the server
  taken off the list, the copy there set aside, a switch to that server, the person and the hub. Never logged.
- **Behind** (a change not yet carried there): asked all the same. The ids are the same, and an older Home beats none.
- **Counted all the same:** the server in use is counted as failing the request (servers.ts, tally): as it answers, or, when the next
  answered first while it said nothing, at that moment, so one that never answers is still counted. The next one's answers are never
  counted as its. The people marks are as before, naming nobody, so the trigger (step 4) moves the hub as it did.
- **Nothing more when all is well:** no call and no query while the server in use answers within 10 seconds; nothing at all for a hub
  with no Home list.
- **Not said on the card:** the gap lasts minutes, the switch is said (step 4), and there is nothing for the manager to do meanwhile.

## What the manager sees

```
Health › Servers
Your hub stands on two outside services, each with a list. The top one is live. The next in line is kept ready,
and if the top one fails, the hub moves everyone there by itself and tells you.

Home server       AIOMetadata                                  Drag to reorder. The top one is live.
  ⋮⋮ Lighthouse                                                                                  ›
     aiometadata.lighthouse.example.net · In use since 19:42: Lantern stopped answering · 99.88% up over 30 days
  ⋮⋮ Northgate                                                                                   ›
     aiometadata.northgate.example.org · Backup · Getting ready: 7 of 12 · 98.2% up over 30 days
  ⋮⋮ Cobalt                                                                                      ›
     aiometadata.cobalt.example.org · Standing by · still set up for 12 people until 15 Dec, then cleared
  ⋮⋮ Lantern   (greyed)                                                                          ›
     aiometadata.lantern.example.net · Not answering since 19:40
     Foxglove   (greyed, no grip)
     aiometadata.foxglove.example · Leaving · removing setups, 9 of 12 done
  History brought over to Lighthouse for 12 people.
  7 old setups on Lantern still to be removed.
  [+ Add a server]
Stream server  AIOStreams                                      Drag to reorder. The top one is live.
  ⋮⋮ Harbor                                                                                      ›
     streams.example · In use · Working
  ⋮⋮ backup.example                                                                              ›
     Backup · Ready (2 sources not offered there)
  ⋮⋮ spare.example                                                                               ›
     Standing by
Your keys are kept on Lighthouse, Harbor, Northgate and backup.example; on Cobalt until 15 Dec; and on Lantern until the old setups
there are removed.
```

(Built 7 December, the Servers block redesigned; rows by tier the same day: tiered readiness, above. Servers are named as the uptime
tracker names them, the address only in a server's detail. 29 December (learned:D-FO-4): every server can have a name of the manager's
own (api.ts, setHostName; kept in the hub's data by host, `hostNames`), which wins over the tracker's; cleared, the tracker's again, else
the address. A named row says its address first on its second line ("Harbor" over "aiometadata.example.com · Backup · Ready"), so a name
never stands alone; with no name the address is the title, said once. Every line that names a server, on the card and in Needs a look
and the notifications, goes by the same name (failover.ts, namer). 8 December: one that stopped being the next in line says until when its setups
stay (api.ts, keptUntil: only while the hub still holds some there); the keys line names where keys are, each server once (pages.tsx,
keysLine), where it read "on the live server and the next in line" through that week; old setups are a line under their list by the
server's name, not a note on its row (on the live row they read as its fault); "History brought over" is the last move's, shown while some
are still coming and for a day after the last arrived (it read on for 30 days); and a 401 to a removal counts as gone, as a read takes it
(native.ts, removed: seven left on a server that no longer held them were "still to be removed" for good). "In use since 19:42: Lantern stopped answering" is the top row's status for a
day after a move by itself, then plain In use. Remove asks first ("Remove Northgate? Everyone's setups there are removed, and it stops standing
by."); a removed server drops to the bottom, greyed, "Leaving · removing setups, 9 of 12 done" (or "saving history first" while one waits
for its history to be read), until none is left there, when its note goes from the hub's failover record too (native.ts, leavingTidied, by
the cron as the last setup goes); one that is down is removed when it answers, tried weekly after 30 days and never given up on. The move asked
first says "Ready for 8 of 12 people. Lantern stays live for the other 4 until theirs is ready, a few minutes. History follows within
minutes, and Lantern stands by next.", or "Ready for everyone. ..." Add a server shows each public server in two lines, its name, then its
address, uptime and whether it is on your list; those that can't be used with the hub are behind one line ("3 more can't be used with your
hub").) One list a side, the same shape: the one in use first (the site's own server,
AIOSTREAMS_ORIGIN or AIOMETADATA_ORIGIN, while the hub names none; a new site sets none, and the manager picks at setup or presses
Pick for me, which fills both places of each list: learned:D-FO-3), lit a little and said "In use", then the servers that stand by, each with how ready it is and its uptime
over 30 days when the tracker knows it (uptime.ts, AIOMetadata's and AIOStreams' groups). As Home's rows are (the same grip and
the same pattern): the grip is the one way to reorder, dragged or picked up from the keyboard, and tapping a row opens it, with its
address, how it stands, its uptime, how many people are ready there (Home) or which sources it doesn't offer (Streams), what the hub's own
checks last found, and Remove at its foot; the one in use says it can't be removed until another is moved to the top. The place is the
meaning: the top is the one in use. A new top is, for Home, the switch, asked first ("Move everyone to X now?", saying what waits there
when not everyone's setup is ready: they are made there first, their apps on the one in use meanwhile; called off, it goes back); for
Streams only the order each title's versions are asked in, done at once ("X is in use now"): nothing moves.
Add a server lists the tracker's public servers for that side, greyed when they can't be used (player apps off, or listed already),
and takes an address; each is checked as setHomes and setStreams check it and goes to the end. What the hub's own checks found is on
each row (below). Notifications is a card of its own (set up by a code sent to the address, below), and the refresh address another. A change to
a list or to the server in use is read again at once by the running copy that saved it (front.ts, forgetHub), so the apps' next
requests there use it; other running copies within the minute, as before.

- **The hub's own checks, on each row (built, 7 December; Check now, built the same day, was taken out the same day: it said what the hub
  already does by itself).** The server in use not passing the hub's own check, which the trigger makes every run while it fails (step 4):
  "In use · Didn't answer the hub's check at 14:05", the time of its last try. A listed server failing its hourly check: "Ready for all 12 ·
  Didn't pass its hourly check". Both from what the trigger keeps (failover.ts, `home`, `streams`, `cover`), read with the card: no call and
  no write for them.
- **Moved by itself (built, 7 December):** under Home, while the hub is on the server it moved to, "Moved here by itself at 19:42 on 6 Dec:
  midnight.example stopped answering for 3 people." (the time and date in the manager's own), until a server is picked by hand. History
  brought over is the line under the Home list ("History brought over to the new server for 11 people."), not repeated.
- **While moving (built):** "Moving to other.example: 7 of 11 people so far." (people switched there since the move, of everyone with a
  setup).
- **Needs a look (built)**, above the lists, only when the manager can act: "No other Home server answered, so everyone is still on
  midnight.example. Add another one to the list."; "No other Stream server answered, and streams.example isn't answering either. Add
  another one to the list."; "backup.example isn’t working: Streams have no backup left." (or "one backup fewer"
  when another listed one still passes). (History not arrived after a day is said in Background work instead, since 11 Dec.)
- **Each listed server's own check (built; tiered 7 December):** once an hour per distinct server for the whole site (tiered readiness,
  above). One failing two in a row is failing: greyed on its row, sunk below the first that passes, Needs a look, and its notification once.
- **Background work** has a row while a list is kept, Watching servers.

**Notifications (built, 7 December; on devices, 9 December):** each line goes to every device where the manager turned notifications on
(Web Push, learned:D-NT-1: worker/push.ts, from failover.ts's send, in the same run), and to one address if they give one, under
Notifications beneath the Servers card (https only, a public name; kept in the
vault by hub, as an ntfy topic is a capability, and never logged), off until it is set, with Send a test. Proved before it is kept (built
7 December, with the redesign): with ntfy, the page makes a long random topic (`aiohub-` and 24 hex digits) and links to subscribe to it,
on the web and in the app (`ntfy://`); Send me a code sends six digits there (api.ts, notifyCode: that line and nothing else) and answers a
stamp of the code, the address and fifteen minutes; typing the code back with the stamp keeps the address (setNotify). Nothing is kept
meanwhile. Any other address the same way. Wrong codes are wrong guesses (eight in ten minutes by hub); codes sent, five. An address kept
before this keeps working. ntfy (ntfy.sh, or a host starting
`ntfy.`) gets the line as plain text with its kind as a Title; a Discord webhook (discord.com/api/webhooks/...) `{content}`; a Slack webhook
(hooks.slack.com/...) `{text}`; anything else the plain line. Two kinds only, each one line, and the same line is not sent again within six
hours, so a server failing on and off cannot send a burst (a move each way is two lines at most in six hours):
- **Switched Servers:** "other.example is now in use for Home: midnight.example stopped answering for 3 people." (with nobody using it,
  "...stopped answering.") / "backup.example is now in use for streams: streams.example stopped answering."
- **Needs a Look:** the Needs a look lines above.

A line carries no clock time: the hub does not know the manager's time zone, and a notification shows when it came. Nor does it wait for
the history ("History brought over for everyone"), which takes minutes after the switch; the card says it. Names servers and counts
people; never who, never what they watch. Nothing to configure: the rule is the configuration.

## What a member sees

- **Nothing, almost always.** Home is there, places are kept, plays keep coming.
- **In the minutes before a Home switch:** with a Home list, everything as usual, from the next server's copy of their setup where the hub
  has no copy of its own; what they watched shows only where the hub has a copy (their history reaches that server at the switch), and a
  tick or a heart fails until then. Without one, their last good Home and titles opened lately. With or without one, posters and
  backdrops the app has not already shown can be blank until the switch; ones it has shown still show. Left on purpose: it lasts minutes,
  a few times in a bad week, and covering it would mean a second set of the hub's own Home setups kept ready and a check on every
  picture, the busiest thing the hub answers. Not checked: whether an app keeps the hub's redirect for a picture (it says it may for a
  day) after it has let the picture itself go, and so asks the server that failed after the switch. Looked at again if a real outage
  shows blank Homes.
- **If every Streams server fails:** a title has no versions to play until one answers. The hub has no words of its own there (it
  answers the server with an error, worker/streams.ts), so the app shows what it shows for a title with none.
- **On their own page,** only what touches them: "Some of your history isn’t back in your apps yet. It keeps trying by itself."
  (src/pages.tsx; their manager sees it on their page and under Background work).

## Beside AIOManager

AIOManager (a self-hosted Stremio account manager) fails over by switching addons in a Stremio account's addon list when a
manifest stops loading, and switches back by itself. It cannot do this job: the apps here are Jellyfin-style, pointed at one hub
address, so there is no addon list to switch; history lives in each AIOMetadata setup, not in an account; a manifest loading says
little about rows and streams. Taken from it: **Check now** (since taken out again: the hub checks by itself, and each row says what it found), and recognising a notification address's format. Not taken: moving back
by itself.

## In what order

1. **Built (6 December):** everyone's history copied; moves safe for history; who failed counted.
2. **Built (7 December):** streams per request, the Streams list, AIOStreams saves on their own, hand edits carried.
3. **Built (7 December):** Home setups ready on every listed server, the Home list, Use this one now, Check now (taken out 7 December).
4. **Built (7 December):** the trigger and the switch, Streams reported, notifications.
5. **Built (7 December):** Home per request, from the next listed server's copy of each person's setup.
6. **Built (7 December):** tiered readiness: only the next in line kept ready, failing servers sink, per-server hourly checks shared by
   every hub, a server removed shown leaving until its setups are gone.

## What it costs

- **All well:** one call a run per hub with a Home list (the Home server in use's own check), two queries, nothing written; one query in
  each run between the fifth minutes. Once an hour, a call per distinct listed server for the whole site however many hubs list it
  (six a run at most; see Hourly checks).
- **Trouble:** a row per person and failing minute (built); a call a minute for the server in use's check (and one for Streams'), a query
  and a write; the next servers' checks, three calls at most, side by side. All the checks of a run within twelve calls.
- **A move by itself:** the switch (two statements, and the five queries that note changes to pick for), then the sync at once with
  sixteen calls, as the cron's resend has: everyone in step switched with no call (takeUp), their history filled a few people a pass.
- **A notification:** one call, five seconds at most, and one query for the address.
- **Streams:** one request to the hub, one outside call and two queries per stream lookup (two calls when the first fails or is slow);
  a manifest under a day old, no call. One save per listed server per change, by the cron, two a run; a server added, two calls
  more once.
- **Ready setups:** one setup per person on the next in line, made once (two calls); one read per person a day when nothing else changed; a read and a write per person and listed server
  when their settings change, by the runs, twelve calls a run at most; one query a run when nobody is behind. A sync adds one query
  (who is behind) and one write per person whose standing changed.
- **Use this one now:** the switch is about eight statements and no call; then per person five calls for their history, two more when
  their setup there was behind.
- **Home per request:** nothing while the server in use answers within 10 seconds. Per request it fails, one call to the next listed
  server (the one after only if that fails too), and one query when the running copy does not remember the sign-in there; the first
  time per person and server, a sign-in there too (a call and a write). A few calls a request at most, well inside the fifty; nothing
  parsed but what the server in use's answer already was.
- **Keys:** on the server in use and the next in line, as the card says (and for a week on one that stopped being next in line).
- **Hourly checks:** one call per distinct listed server an hour for the whole site, not per hub.

## Decided

- **Act from the first day,** on the three conditions; every move reported. (6 Dec: a week watching first was dropped, as downtime
  by choice.)
- **A hub of one person may move** on that person's evidence, with the hub's own check agreeing.
- **An old setup is never given up on** (8 Dec, owner; learned:D-FO-2): tried daily for 30 days, then weekly, its password kept, until its
  server confirms it gone (200, 401 or 404); the manager told once at 30 days. Until then it was given up at 30 days and its password
  dropped, so a server back later kept the keys for good.
- **History is copied half an hour after watching settles,** and weekly (built).
- **Notifications:** an address the manager gives; ntfy recommended; two kinds only. (9 Dec, owner: the manager's own devices first, by Web
  Push, built in; the address an extra place they also go: learned:D-NT-1.)
- **(7 Dec, building step 4)** The checks and the switch run in the cron, and in each run between the fifth minutes only after one read
  finds apps failing lately; nothing new in an app's call. The uptime tracker is not asked (the next server's own check is fresher and
  more direct). The same line at most once in six hours. Lines carry no clock time.
- **(7 Dec, step 5)** Play in the gap dropped: Home fails over per request instead, which covers play and everything else read. Reads
  and a title's versions only; reports and writes stay with the server in use. Failing is the tally's failure; slow is SLOW, 10
  seconds. Kept copies first. A copy behind is used anyway. Nothing on the card.
