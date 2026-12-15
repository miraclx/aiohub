# When a server fails

What happens when an AIOMetadata or AIOStreams server stops answering, what the hub does by itself, and what is left to you. For
whoever runs the hub, with [a part for everyone else](#what-your-people-see).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/servers.png">
  <source media="(prefers-color-scheme: light)" srcset="images/servers-light.png">
  <img src="images/servers.png" alt="The Servers card: the server in use for Home since a move, its backup ready, and Streams working">
</picture>

Saturday, 9 PM. Family is watching, and Juniper, the server your hub uses for Home, stops answering. (The server names here are made
up.)

## Your two lists

Your hub stands on two outside services. **AIOMetadata** gives everyone their Home, posters, title pages and search. **AIOStreams**
finds what plays. Both are often run by volunteers, and every one of them goes down sometimes.

Under Hub, Status, the Servers card keeps a list for each: **Home and posters**, and **Streams**. The place on a list is the role:

- **The top server is in use.**
- **The first working server below it is the backup.** The hub keeps it ready: everyone’s setup is made there and kept the same as
  the one in use (“Backup · Getting ready: 7 of 12”, then “Backup · Ready”).
- **Everything further down is standing by.** Nothing is made there until it becomes the backup.

Every listed server is checked once an hour, and each row shows its uptime over the last 30 days. Drag a row by its grip to reorder
the list, or tap it to see its address, how ready it is and what the hub’s checks found.

- *If a list has only one server,* there is no backup. While Juniper is down, the hub still answers from the last copy it kept of
  each Home (up to three days old), and titles opened in the last three days still open. Nothing new plays.
- *If a listed server fails its check twice in a row,* it is greyed (“Not answering since 19:42”) and sinks below the first one that
  passes. Nothing climbs back by itself.
- *If a listed server keeps turning the hub’s setup down,* its row says so: it can’t stand in until it takes one.

## Streams carry on

Streams never wait for a move. Each time an app asks for a title’s versions, the hub asks the Streams server in use. If that fails
(no answer, an error, or too busy), the next one on the list is asked at once, and a slow answer is joined by the next server after a
few seconds. The next lookup tries the top one again, so nothing has to move back when it recovers.

Under the Streams list, a line sums up the last two weeks: how many times apps asked for versions, and how often AIOStreams had none
for a title someone here has played before.

- *If streams are coming from another server,* the card says so under Streams, and you get one line (“Birch is now in use for
  streams: Cedar stopped answering.”).
- *If a Streams server doesn’t offer every source you use,* its row says which (“4 of 5 sources (Torrentio isn’t offered)”).
- *If the debrid account itself fails,* no list covers that. A second debrid service in your AIOStreams setup is the only cover.

## Home moves by itself

Until the hub moves, a request Juniper fails is answered from each person’s setup kept ready on Maple, the backup: their Home, a
title, its versions, play. The hub’s kept copies of Homes answer first, so Home still opens at once.

The hub moves everyone when the evidence is clear: two or more people’s apps fail on Juniper, and the hub’s own check of it fails
twice, a minute apart. Then everyone moves to the first listed server that passes its check, about three minutes from the first
failures. Everyone’s history follows within minutes, from Juniper if it answers, or from the copy the hub keeps of it. Apps stay
signed in throughout: the address they use never changes.

The hub never moves back by itself. Juniper drops down the list, greyed, with its setups kept. Drag it back to the top when you
trust it again.

- *If only one person’s apps fail,* nothing moves on that alone. On a hub of one person, their apps are enough.
- *If no other server passes,* everyone stays on Juniper, and Needs a look says “No other Home server answered, so everyone is still
  on Juniper. Add another one to the list.”
- *If the hub can reach Juniper while the apps can’t,* nothing moves.

## What you’re told

One line, on each device where you turned notifications on, titled **Switched Servers**: “Maple is now in use for Home: Juniper
stopped answering for 3 people.” For a day after the move, Maple’s row says why it is on top (“In use since 21:02: Juniper stopped
answering”), and under the list, how many people’s history has been brought over.

A line titled **Needs a Look** comes only when you can do something: no other server passed, or a listed one stopped working (“Rowan
isn’t working: Home has one backup fewer.”). The same line comes at most once in six hours, so a server failing on and off can’t send
a burst. Lines name servers and count people. They never say who, or what anyone watches.

- *If you haven’t turned notifications on,* the Servers card and Needs a look say the same things on the site.
  [A manager’s week](managers-week.md#when-something-needs-you) shows how to turn them on.

## What your people see

Almost nothing. Home is there, their place in what they watch is kept, and plays carry on.

In the minutes before the move, posters and backdrops their app hasn’t shown yet can be blank, and a tick or a heart can fail. Both
are fine again once the move is done. Nobody in your hub is sent a notification about servers.

- *If every Streams server fails at once,* a title has no versions to play until one answers. Their app shows what it shows for a
  title with none.
- *If some of someone’s history is slow to come back,* their page says “Some of your history isn’t back in your apps yet. It keeps
  trying by itself.” Background work says it to you, by name.

## Moving on purpose

To move everyone yourself, drag a server to the top of Home and posters. The hub asks first, and says what waits there: “Move
everyone to Maple now?”, with “Ready for 8 of 12 people. Juniper stays live for the other 4 until theirs is ready, a few minutes.
History follows within minutes, and Juniper stands by next.” On Streams, the top only sets the order in which servers are asked, and
it changes at once.

**Add a server**, under each list, lists the public servers with their uptime over 30 days, from the IbbyLabs Uptime Tracker, and
takes any address. The hub tries a new server before it lists it, and refuses one that won’t take setups or has player apps switched
off. Lists hold up to three servers besides the one in use.

**Remove**, in a server’s detail, asks first. The server then sits at the bottom, greyed, “Leaving · removing setups, 9 of 12 done”,
until they are gone.

## Afterwards

Setups left on a server the hub moved away from are removed in the background: once a day for 30 days, then once a week until the
server confirms they are gone. The hub never gives up. Each person’s stays until their history is safely on the new server. A server
that stopped being the backup keeps its setups for a week, and its row says so: “Standing by · still set up for 12 people until 19
Dec, then cleared”.

A line under both lists names every server your keys are kept on, so you always know where they are.

- *If a server still hasn’t confirmed after 30 days,* Needs a look says “Old setups on Juniper couldn’t be removed yet. The hub keeps
  trying weekly; your keys may still be there.”
- *If you want to see the work behind all this,* Background work has a line for each part: Watching servers, Keeping Homes ready,
  Keeping streams ready, Keeping history safe and Leaving old servers.
