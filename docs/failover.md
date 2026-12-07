# When a server fails (built, but for play in the gap)

AIOHub stands between the player apps and two outside servers: **AIOMetadata**, which gives each person their Home, titles,
search and history, and **AIOStreams**, which finds what plays. Both are run by other people, often volunteers, and both fail.
The aim, in the owner's words: **minimize downtime, maximally**, with a sound reason for every move and nothing wasted.
Checked against [What AIOHub is for](vision.md): "Nothing has only one way to exist. Servers can be changed," and "Say what is
happening." Marked **(built)** where it is; the rest (play in the gap) is designed.

## What 6 December taught

- **The server everyone was on failed in the evenings for a week** (18:00 to 21:00 UTC, 29 November to 5 December), then badly:
  77% up over a day, after a good month (98.2%). A good month says little about tonight.
- **Moving was quick; history was not.** Eleven setups were made elsewhere in about a minute, but history was read from the server
  that was failing, and the hub had its own copy for one person in nine.
- **The hub's own cleanup removed six setups on the failing server before their history was read.** The server took the removal and
  answered with an error. Those six lost what only that server held.
- **Nobody was told.** The owner found out from an uptime alert and a member.

## What it must be

1. **As little downtime as there can be.** Minutes for Home, none for streams.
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
| Down, apps get | last good Home, Continue Watching, Next Up, titles opened lately (kept copies, built); nothing else, no play | Home as usual; play gets nothing |
| The hub sees it fail | the apps' calls pass through it (servers.ts, built) | every stream lookup passes through it (streams.ts, built) |

So: AIOStreams, which holds nothing of anyone's, is ready everywhere and chosen **per request**. AIOMetadata, which holds each
person's world, is ready everywhere and **switched**, then filled.

## Lists

The Servers card keeps an ordered list for **Streams** (built) and for **Home** (built): the one in use first, then where the hub may go, up
to three more. Each is checked when added (api.ts, setHost, setStreams and setHomes; native.ts, tryServer: a Home server that will not take
setups, or whose player apps are off, is refused). Listing a server means: move there if the one in use fails, and keep
everyone's setup ready there meanwhile, which puts their keys there; the card says so. A list of one: nothing moves by itself.

Any listed server has **Use this one now** (built: the switch below, by hand): to go back after an automatic move, before a server's announced
maintenance, or away from one that is slow without failing. A server chosen by hand is simply the one in use: the same rule applies
to it, and if it fails the hub moves on.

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
  failing on the first lately (any person's marks), its own check (the manifest with the hub's setup there, as Check now asks it) is made
  each run, and failing twice a minute apart says lookups have come from the first listed server that passes: "Streams are coming from
  backup.example: streams.example stopped answering." once, and on the card under Streams until the first passes again ("Streams have
  come from backup.example since 19:20: streams.example stopped answering."). None passing: It needs you.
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
   app seen for twenty minutes, the hub's own check alone (check.ts, appsFail: the rule Check now says).
2. **The hub's own check fails twice,** at least fifty seconds apart with no pass between: their setup opened directly (check.ts). An answer
   means the trouble is between, not the server: nothing moves, and the failed checks are forgotten. A server with no setup of the hub's to
   open is not checked.
3. **The next server on the list passes** its own check (the listed ones checked side by side, three calls at most); else the one after.
   None: nothing moves, the manager is told, and the card says so until the server in use answers.

**Where each part runs, and why.** The cron alone. An app's call through the hub does what it did before: its failure is a keyed mark,
written as its minute ends. Every run (every five minutes) looks at each hub with a list: the Home server in use's own check, one call,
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

**Play in the gap.** Pressing play on a title not opened lately, in those minutes, still fails. With streams through the hub, the hub
can answer play itself (it can ask AIOStreams for that title). The last step: it closes the only downtime left.

## What the manager sees

```
Servers
What your hub depends on outside this site. If one stops working, the hub moves to the next by itself.

Streams   streams.example                                        Working
          Also ready: backup.example (2 sources not offered there)
Home      other.example                                           Working
          Moved here by itself at 19:42 on 6 Dec: midnight.example stopped answering for 3 people.
          History brought over for everyone. Also ready: yeb.example, midnight.example
Notifications  ntfy.sh/…                                          Send a test
Your keys are kept on each server on these lists.                 Check now
```

- **Check now** (built, 7 December: check.ts) runs the checks without acting and says what the hub would do and why, a line for Home
  and one for Streams: each listed server's own check (the hub opening its setup there directly, one call each, side by side), and
  how many people's apps failed on the one in use in the last five minutes (the most in any one minute, from the keyed marks). "Would
  stay: every check passes."; "Would move to other.example: 3 people failing, and midnight.example didn't pass its check."; "Would
  stay: 3 people failing, but the hub reached midnight.example directly, so the trouble is between them and it."; "Nowhere to move: no
  other Home server passed." Its own check is made once (the trigger, step 4, makes it twice a minute apart), so it says so, not
  "two checks failed". For Streams, where lookups would come from.
- **Moved by itself (built, 7 December):** under Home, while the hub is on the server it moved to, "Moved here by itself at 19:42 on 6 Dec:
  midnight.example stopped answering for 3 people." (the time and date in the manager's own), until a server is picked by hand. History
  brought over is the line already at the foot of the card ("History brought over to the new server for 11 people."), not repeated.
- **While moving (built):** "Moving to other.example: 7 of 11 people so far." (people switched there since the move, of everyone with a
  setup).
- **Needs a look (built)**, above the rows, only when the manager can act: "No other Home server answered, so everyone is still on
  midnight.example. Add another one to the list."; "No other Streams server answered, and streams.example isn't answering either. Add
  another one to the list."; "backup.example no longer passes its check: Streams have nowhere else to go." (or "one server fewer to go to"
  when another listed one still passes); history not arrived after a day (built).
- **Each listed server's own check (built):** once an hour (the run forty minutes in; one hub an hour in turn when there are several),
  every listed server besides the ones in use, Home and Streams, six calls at most. One failing two in a row (not one still getting ready)
  is less cover than the card shows: Needs a look, and It needs you once.
- **Background work** has a row while a list is kept, Watching servers.

**Notifications (built, 7 December):** one address the manager pastes under Servers, Notifications (https only, a public name; kept in the
vault by hub, as an ntfy topic is a capability, and never logged), off until they do, with Send a test. ntfy (ntfy.sh, or a host starting
`ntfy.`) gets the line as plain text with its kind as a Title; a Discord webhook (discord.com/api/webhooks/...) `{content}`; a Slack webhook
(hooks.slack.com/...) `{text}`; anything else the plain line. Two kinds only, each one line, and the same line is not sent again within six
hours, so a server failing on and off cannot send a burst (a move each way is two lines at most in six hours):
- **It acted:** "Moved to other.example: midnight.example stopped answering for 3 people." (with nobody using it, "...stopped
  answering.") / "Streams are coming from backup.example: streams.example stopped answering."
- **It needs you:** the Needs a look lines above.

A line carries no clock time: the hub does not know the manager's time zone, and a notification shows when it came. Nor does it wait for
the history ("History brought over for everyone"), which takes minutes after the switch; the card says it. Names servers and counts
people; never who, never what they watch. Nothing to configure: the rule is the configuration.

## What a member sees

- **Nothing, almost always.** Home is there, places are kept, plays keep coming.
- **In the minutes before a Home switch:** their last good Home and titles opened lately.
- **If every Streams server fails:** a placeholder naming the hub: "Your hub can't reach a stream source right now. Try again in a
  few minutes."
- **On their own page,** only what touches them: "Your history from before your setup was made again hasn't reached it yet. The hub
  keeps trying by itself." (built).

## Beside AIOManager

AIOManager (a self-hosted Stremio account manager) fails over by switching addons in a Stremio account's addon list when a
manifest stops loading, and switches back by itself. It cannot do this job: the apps here are Jellyfin-style, pointed at one hub
address, so there is no addon list to switch; history lives in each AIOMetadata setup, not in an account; a manifest loading says
little about rows and streams. Taken from it: **Check now**, and recognising a notification address's format. Not taken: moving back
by itself.

## In what order

1. **Built (6 December):** everyone's history copied; moves safe for history; who failed counted.
2. **Built (7 December):** streams per request, the Streams list, AIOStreams saves on their own, hand edits carried.
3. **Built (7 December):** Home setups ready on every listed server, the Home list, Use this one now, Check now.
4. **Built (7 December):** the trigger and the switch, Streams reported, notifications.
5. **Play in the gap.**

## What it costs

- **All well:** one call a run per hub with a Home list (the Home server in use's own check), two queries, nothing written; one query in
  each run between the fifth minutes. Once an hour, a call per listed server (six at most) for one hub.
- **Trouble:** a row per person and failing minute (built); a call a minute for the server in use's check (and one for Streams'), a query
  and a write; the next servers' checks, three calls at most, side by side. All the checks of a run within twelve calls.
- **A move by itself:** the switch (two statements, and the five queries that note changes to pick for), then the sync at once with
  sixteen calls, as the cron's resend has: everyone in step switched with no call (takeUp), their history filled a few people a pass.
- **A notification:** one call, five seconds at most, and one query for the address.
- **Streams:** one request to the hub, one outside call and two queries per stream lookup (two calls when the first fails or is slow);
  a manifest under a day old, no call. One save per listed server per change, by the cron, two a run; a server added, two calls
  more once.
- **Ready setups:** one setup per person per listed Home server, made once (two calls); a read and a write per person and listed server
  when their settings change, by the runs, twelve calls a run at most; one query a run when nobody is behind. A sync adds one query
  (who is behind) and one write per person whose standing changed.
- **Use this one now:** the switch is about eight statements and no call; then per person five calls for their history, two more when
  their setup there was behind.
- **Check now:** one call per listed server, three queries.
- **Keys:** on every listed server, as the card says.

## Decided

- **Act from the first day,** on the three conditions; every move reported. (6 Dec: a week watching first was dropped, as downtime
  by choice.)
- **A hub of one person may move** on that person's evidence, with the hub's own check agreeing.
- **An old setup waits at most 30 days** (built).
- **History is copied half an hour after watching settles,** and weekly (built).
- **Notifications:** an address the manager gives; ntfy recommended; two kinds only.
- **(7 Dec, building step 4)** The checks and the switch run in the cron, and in each run between the fifth minutes only after one read
  finds apps failing lately; nothing new in an app's call. The uptime tracker is not asked (the next server's own check is fresher and
  more direct). The same line at most once in six hours. Lines carry no clock time.
