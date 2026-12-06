# When a server fails (a design; parts built)

AIOHub stands between the player apps and two outside servers: **AIOMetadata**, which gives each person their Home, titles,
search and history, and **AIOStreams**, which finds what plays. Both are run by other people, often volunteers, and both fail.
This page is how the hub keeps everyone watching through that, and what it says while it does. It is checked against
[What AIOHub is for](vision.md): "Nothing has only one way to exist. Servers can be changed," and "Say what is happening."

Marked **(built)** where it is; everything else is designed, not built.

## What 6 December taught

- **The server everyone was on failed in the evenings for a week** (18:00 to 21:00 UTC, 29 November to 5 December: fast "not found"
  and errors, 14 to 222 failed app calls a day), then badly: 77% up over a day. It was a public server with a good month (98.2%).
  A good month says little about tonight.
- **Moving was quick; history was not.** Eleven setups were made on another server and switched to in about a minute. But history
  was read from the server that was failing, and the hub kept its own copy for one person in nine.
- **The hub's own cleanup removed six setups on the failing server before their history was read.** The server took the removal
  and answered with an error, so the hub thought it had not. Those six people lost what only that server held: where they had
  stopped, and any ratings, saves or drops. Their watched marks came back from the hub's own records and MDBList.
- **Nobody was told.** The owner found out from an uptime alert and a member.

## What it must be

1. **Seamless.** Nobody signs in again, nobody's Home goes blank, nobody loses history, and nobody has to do anything.
2. **Informative.** The manager knows what happened, when, why, and what it cost, without being asked to decide in the moment.
   A person is told only what touches them, in plain words, where they look.
3. **Safe to be wrong.** A move the hub did not need costs a minute and loses nothing. A move it should have made and did not costs
   an evening. So it leans towards moving, and never undoes its own move by itself.

## The two servers are not alike

| | AIOMetadata | AIOStreams |
| --- | --- | --- |
| What the hub keeps there | a setup for each person (their Home, sign-in, history) and the hub's own | one setup for the whole hub, with a variant for each person who differs |
| State that lives only there | each person's history (copied here since 6 December, built) | none: it is rebuilt from the hub's settings on every save |
| When it is down, apps get | their last good Home, Continue Watching, Next Up and titles opened lately (kept copies, built); a title not opened lately, nothing; pressing play, nothing | Home and titles as usual; pressing play, a placeholder saying the stream source did not answer |
| How the hub sees it fail | the apps' calls go through the hub (servers.ts, built) | it hardly does: AIOMetadata asks AIOStreams for streams directly, so the hub only counts plays that came back empty, once a day |

So they get different answers. AIOStreams holds nothing of anyone's: it can be kept ready everywhere and chosen per request.
AIOMetadata holds each person's world: it is moved and filled.

## The design

### 1. A list of servers for each

On the Servers card the manager keeps an ordered list for **Streams** (AIOStreams) and for **Home** (AIOMetadata): the one in use
first, then those the hub may move to. Each is checked when added, as an address is today (api.ts, setHost; native.ts, tryServer).
A list of one means nothing moves by itself; that is the default for a new hub.

Adding a server to a list means trusting it with everyone's keys while it is on the list, and the card says so.

### 2. Streams: ready on every server, chosen per request

- **The hub keeps its one AIOStreams setup on every server on the Streams list,** kept in step on each save (one call per server
  per save; three servers at most). It holds no one's history, so there is nothing to fill or carry.
- **Each person's AIOMetadata setup asks the hub for streams, not AIOStreams directly.** Their setup's stream address becomes the
  hub's (`/api/streams/<token>`, as their rows already are, `/api/rows/<token>`: rows.ts). The hub passes each request to the first
  server on the list, and to the next if it errs or gives no answer in a few seconds. The answer goes back untouched: the hub never
  keeps or logs it (it carries links to files).
- So **a Streams server failing is seamless:** the next play is answered by the next server, and nothing is moved, saved or
  rewritten. Today the same move rewrites every person's setup a few at a time, which takes several runs and stalls while either
  server is down.
- And **the hub sees every stream request,** by person and minute, so it knows a Streams server is failing as surely as an
  AIOMetadata one (servers.ts, the same counts).
- When the first server answers again, requests go back to it. Choosing per request costs nothing, so there is no move to undo.
- Some servers do not offer every source. A request answered by one of those has fewer results; the card says which sources each
  server lacks, as saving an address does today.
- **Cost:** one more request to the hub and one outside call per stream lookup (this hub asked for 63 titles to play on its
  busiest day; the free plan allows 100,000 requests), and one save per server on the list on each settings change.

### 3. Home: moved, filled from the hub's copy, never back by itself

**When it moves.** All three of these:
1. **The hub's own check fails.** Each background run opens the hub's own setup on the server in use (one call). Failing in three
   of the last four runs (15 minutes or more) arms the trigger. The check takes the same path the apps' calls do, so it sees what
   they see, at any hour, even with nobody watching.
2. **The apps agree, or nobody is using it.** Two or more people's apps failed in three of the last four five-minute parts
   (servers.ts, server_people, built: people are counted, never named), or the only person on a one-person hub did; or no app
   called it at all. Apps calling it without trouble while the check fails means the trouble is in the hub's own path, not the
   server: nothing moves.
3. **The next server on the list passes** the check made when a server is added (a setup made there, the apps' first calls asked,
   people's pages on, the setup removed); failing that, the one after it. None passing: nothing moves, and the manager is told.

The uptime tracker is read only once these agree, to pass over a next server it lists as down right now. It never starts a move.

**Watching before moving.** For its first week on a hub the trigger only watches: it notes each time it would have moved, and the
card says so ("Would have moved to midnight.example at 19:42"). The thresholds are set from those weeks before it moves anyone.

**The move** is the one the manager makes today (native.ts, moveHome: make, check, switch, then leave), started by the background
run, a few people a run:
- **Each person's setup on a server is kept while that server is on the list,** and reused on moving back: checked that it still
  opens (one a server lost is made again), given their current settings, filled from the hub's copy, switched to. Nothing is sent
  to it while it is not in use. Moving over a list goes back and forth; a fresh setup each time would leave a trail of them.
- **Filled from the hub's copy (built):** everyone's history is copied here, half an hour after watching and weekly, never made
  thinner. The failing server is read once with a short wait, and anything it holds that the copy lacks is added.
- **Nothing is removed before its history is read (built),** and then not for 30 days. A setup on a server still on the list is not
  removed at all.
- **Where they stopped is never lost:** the hub's own records hold each person's place in what they played through it, so a setup
  made again gets those too, beside the copy (an addition to level.ts, which brings back watched marks only today).
- **Apps stay signed in:** their sign-in to the hub does not change; the hub signs in to the new setup for them (built).

**Never back by itself.** Once moved, it stays, even when the old server answers again: on 6 December the server answered and
failed by turns for hours, and a hub that followed it would move all night. It moves again only when the one it is on fails, to the
next on the list, which may be the one it left, reusing the setups there.

### 4. Each part stands alone

- An AIOStreams outage must not hold up anything about AIOMetadata. Today a save that cannot reach AIOStreams skips the rest of the
  sync, which also stops a move between AIOMetadata servers (native.ts, syncFronts). With streams chosen per request, the hub's
  AIOStreams setups are saved on their own, and one whose server does not answer is saved later.
- The kept copies of Homes and titles (kept.ts, built) carry everyone through the minutes before a move. The trigger is set so a
  short outage never moves the hub, because the copies already cover it.
- Pressing play on a title not opened lately while AIOMetadata is down still fails. The hub could answer it itself (with streams
  through the hub it can ask AIOStreams for that title directly), but that is a large piece of work for minutes of difference: later.

## What the manager sees

**The Servers card,** in the order a manager reads it:

```
Servers
What your hub depends on outside this site. If one stops working, the hub moves to the next by itself.

Streams   streams.example                                        Working
          Also ready: backup.example (2 sources not offered there)
Home      midnight.example                                        Working
          Then: other.example, yeb.example
          Moved here by itself at 19:42 on 6 Dec: yeb.example stopped answering for 3 people for 20 minutes.
          History brought over for everyone.
Your keys are kept on each server on these lists.
```

- **While there is trouble:** "Having trouble since 19:20: 1 in 3 app calls failing. Homes show their last good copy." (today's
  words), then "Moving to midnight.example: 7 of 11 people so far."
- **After a move:** when, why, from where, and whether history came for everyone; on the card for two days.
- **Watching only:** "Would have moved to midnight.example at 19:42."

**Needs a look,** only when the manager can do something:
- "No other Home server answered, so everyone is still on yeb.example. Add another one to the list."
- "History hasn't reached 2 people's new setups after a day." (built)

**A message to the manager's phone** when the hub moves by itself or cannot: the card's one sentence, to a notification address the
manager pastes in (an ntfy topic, or anything that takes a POST), off until they do. It names servers and a count of people, never
who or what they watch.

**Background work,** a row as every job has: "Watching the servers: checks the servers in use every five minutes."

## What a person sees

- **Nothing, almost always.** Their Home is there, their places are kept, and plays keep coming.
- **While their Home server is down, before a move:** their last good Home and titles opened lately, as today. A title they had not
  opened fails the way the app shows any server not answering.
- **If streams fail on every server on the list:** the placeholder their app shows names the hub, not a server they never heard of:
  "Your hub can't reach a stream source right now. Try again in a few minutes."
- **On their own page in the site,** only what touches them and only while it does: "Your history from before your setup was made
  again hasn't reached it yet" (built). Nothing about servers by name.

## In what order

1. **Built (6 December):** everyone's history copied; moves safe for history; who failed counted for the trigger.
2. **Streams per request:** the stream address through the hub, the hub's AIOStreams setup on each server on the list, the Streams
   list on the card, an AIOStreams save no longer holding up the rest. The biggest gain: Streams outages stop being seen, and
   Streams moves stop touching everyone's setup.
3. **The Home trigger, watching only:** the hub's own check each run, the Home list, "Would have moved" on the card. A week.
4. **Moving by itself:** setups kept and reused per server, places brought back from the hub's own records, the message to the
   manager.
5. **Later, if worth it:** answering play while AIOMetadata is down.

## What it costs

- **While all is well:** one outside call a run for the check, nothing written.
- **During trouble:** a row per person and failing minute (built), a few calls for the checks.
- **Streams per request:** one request and one outside call per stream lookup; one save per listed server per change.
- **A move:** a few calls a person, once, spread over runs.
- **Keys:** everyone's keys on each server on the lists, a choice the card states.

## Decided (6 December)

- **A hub of one person may move** on that person's evidence, with the hub's own check agreeing.
- **An old setup waits at most 30 days** (built): never let go before it is read once into the copy; a new setup still short after
  30 days is let be, the copy keeping the rest.
- **History is copied half an hour after watching settles,** and weekly regardless (built).
- **Thresholds come from watching weeks,** not from a guess.

## For the owner

- The message to the manager's phone is a new outside call (ntfy, or a POST address the manager gives). Approve or not.
- Whether a hub moves by itself as soon as a list has a second server, or only after its manager turns moving on.
