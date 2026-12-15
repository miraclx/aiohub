# Servers and failover

Saturday, 8:45 PM: your own Home server stops answering. By 8:48 PM everyone is on the backup, with their history, and your phone has
one line. Nobody signs in again, and nobody else is told.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/failover.png">
  <source media="(prefers-color-scheme: light)" srcset="images/failover-light.png">
  <img src="images/failover.png" alt="Home and posters after a move: the backup in use since 8:48 PM, the next one ready, and history brought over for 5 people">
</picture>

Your hub stands on two outside services. **AIOMetadata** gives everyone their Home, posters, title pages and search.
**AIOStreams** finds what plays. Volunteers run many of them, and every one goes down sometimes. This is what the hub does about it,
and what is left to you.

## Two lists

Under **Hub → Status → Servers**, the card keeps a list for each: **Home and posters**, and **Streams**. The place on a list is the role:

- **The top server is in use.**
- **The first working server below it is the backup.** Everyone’s setup is made there and kept the same as the one in use
  (“Backup · Getting ready: 3 of 5”, then “Backup · Ready”).
- **Everything further down stands by.** Nothing is made there until it becomes the backup.

Every listed server is checked once an hour. A public server shows by its name on the uptime tracker (the ForTheWeak servers a new site starts on show as Yeb), with its uptime over the last 30 days. A server that fails its check twice
in a row is greyed (“Not answering since 7:42 PM”) and sinks below the first one that passes. Nothing climbs back by itself. Drag a
row to reorder, or tap it for its address, how ready it is and what the checks found. A list holds up to three servers besides the
one in use.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/servers.png">
  <source media="(prefers-color-scheme: light)" srcset="images/servers-light.png">
  <img src="images/servers.png" width="640" alt="The Servers card: Home and posters and Streams, each with the server in use, its backup and one standing by">
</picture>

With one server on a list there is no backup. While it is down, Home still opens from the copies the hub keeps (up to three days
old), and titles opened in the last three days still open. Nothing new plays.

## Streams switch per request

Streams never wait for a move. Each time an app asks for a title’s versions, the hub asks the Streams server in use. If it fails (no
answer, an error, too busy), the next one is asked at once. If it says nothing for 6 seconds, the next is asked too, and the first
good answer wins. The next lookup starts at the top again, so nothing moves and nothing has to move back.

When lookups come from another server, the card says so under Streams, and you get one line. Under the list, the last two weeks:
how many times apps asked for versions, and how often none came for a title someone here played before. A server that lacks a
source you use says which on its row (“4 of 5 sources (Torrentio isn’t offered)”).

## Home moves by itself

Until a move, anything the Home server in use fails is asked of each person’s setup on the backup: their Home, a title, its
versions, play. The hub’s kept copies answer first, so Home still opens at once.

The hub moves everyone when all three hold:

1. **Two or more people’s apps fail** on the server in use. On a hub of one person, theirs is enough.
2. **The hub’s own check fails twice,** a minute apart. If the hub can reach the server while the apps can’t, nothing moves.
3. **The backup passes its check.** If it doesn’t, the next one down is tried.

That is about three minutes from the first failures. Apps stay signed in: the address they use never changes. Everyone’s history
follows within minutes, from the old server if it answers, or from the copy the hub keeps of everyone’s.

**Why it leans towards moving.** A wrong move costs a minute and loses nothing. A missed one costs an evening. The rule comes from a
server with a good month (98.2% up) that then failed every evening for a week. So the hub moves on clear evidence, and never moves
back by itself: the old server drops down the list, greyed, with its setups kept. Drag it back to the top when you trust it again.

If no other server passes, everyone stays, and Needs a look says “No other Home server answered, so everyone is still on
aiometadata.miraclx.workers.dev. Add another one to the list.”

## What you’re told

One line, on each device where you turned notifications on, titled **Switched Servers**: which server is now in use, which one
stopped answering, and for how many people. For a day after, the new server’s row says why it is on top (“In use since 8:48 PM:
aiometadata.miraclx.workers.dev stopped answering”), and the card counts the history brought over.

A line titled **Needs a Look** comes only when you can act: no other server passed, or a listed one stopped working. The same line
comes at most once in six hours, so a server failing on and off can’t send a burst. Lines name servers and count people. They never
say who, or what anyone watches.

## What your people see

Home is there, their place in what they watch is kept, and plays carry on. In the minutes before a move, posters their app hasn’t
shown yet can be blank, and a tick or a heart can fail. Both work again once the move is done. Nobody in your hub is sent a
notification about servers.

If some of someone’s history is slow to come back, their page says “Some of your history isn’t back in your apps yet. It keeps
trying by itself.”, and Background work tells you who.

**What no list covers:** your debrid account. If it fails, every Streams server fails with it. A second debrid service in your
AIOStreams setup is the only cover. And if every Streams server fails at once, a title has no versions until one answers.

## Moving on purpose

Drag a server to the top of Home and posters to move everyone yourself. The hub asks first, and says how many people are ready there
and that history follows within minutes. On Streams, the top only sets the order servers are asked in, and it changes at once.

**Add a server**, under each list, offers the public servers with their uptime over 30 days, from the IbbyLabs Uptime Tracker, and
takes any address. The hub tries a server before it lists it, and refuses one that won’t take setups or has player apps switched off.
**Remove**, in a server’s detail, asks first. The server then sits at the bottom, greyed (“Leaving · removing setups, 3 of 5
done”), until they are gone.

## Where your keys are

Your keys are on two servers a side: the one in use and the backup. Nothing is made on a server standing by. A line under both
lists names every server holding them.

Setups left on a server the hub moved away from are removed in the background: daily for 30 days, then weekly until the server
confirms they are gone. The hub never gives up, and never removes anyone’s before their history is safe on the new server. A server
that stops being the backup keeps its setups a week, and its row says so (“Standing by · still set up for 5 people until 19 Dec,
then cleared”). If one still hasn’t confirmed after 30 days, Needs a look says so, and that your keys may still be there.

Background work has a line for each part: Watching servers, Keeping Homes ready, Keeping streams ready, Keeping history safe and
Leaving old servers.

---

**The exact rules:** [When a server fails](dev/failover.md): the trigger, the checks, what each step costs, and why.

Next: [How Home is made](how-home-is-made.md).
