# Servers and failover

Saturday, 8:45 PM: the Home server everyone is on stops answering. By 8:48 PM the hub has moved everyone to the backup server, history
included, and sent you a notification saying so. Nobody has to sign in again, and only you are told.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/failover.png">
  <source media="(prefers-color-scheme: light)" srcset="images/failover-light.png">
  <img src="images/failover.png" alt="Home server after the hub switched servers: the backup in use since the first stopped answering, the old server now the backup and ready, and history brought over for everyone">
</picture>

Your hub stands on two outside services. **AIOMetadata** gives everyone their Home, posters, title pages and search.
**AIOStreams** finds what plays. Volunteers run many of these servers, and every one of them goes down sometimes. This page says
what the hub does about it, and what is left to you.

## Two lists

Under **Hub → Status → Servers**, the card keeps a list for each kind of server: **Home server** (AIOMetadata) and **Stream
server** (AIOStreams). A server’s place on its list decides its role:

- **The top server is the one in use.**
- **The first working server below it is the backup.** The hub keeps a setup there for everyone (the settings that server holds
  for each person), matching their setup on the server in use. The row shows its progress (“Backup · Getting ready: 3 of 5”, then
  “Backup · Ready”).
- **Every server further down stands by.** Nothing is set up there until it becomes the backup.

Every listed server is checked once an hour. A public server shows the name it has on the uptime tracker, with its uptime over the
last 30 days. A server that fails its check twice in a row is greyed
(“Not answering since 7:42 PM”), and sinks below the first server under it that passes. Nothing climbs back up by itself.

Drag a row to reorder the list, or tap it to see its address, how ready it is and what the checks found. Each list holds up to
three servers besides the one in use.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/servers.png">
  <source media="(prefers-color-scheme: light)" srcset="images/servers-light.png">
  <img src="images/servers.png" width="640" alt="The Servers card: the Home server and Stream server lists, each with the server in use, its backup and one standing by">
</picture>

With only one server on a list, there is no backup. While that server is down, Home still opens from the last copy the hub saved
(up to three days old), and titles opened in the last three days still open. Nothing new plays.

## Streams switch per request

Streams never wait for the hub to switch servers. Each time an app asks for a title’s streams, the hub asks the Stream server in
use. If that server fails (it doesn’t answer, returns an error, or is too busy), the hub asks the next one at once. If a server says
nothing for 6 seconds, the hub asks the next one as well, and takes the first good answer. The next lookup starts at the top of the
list again, so nothing has to switch over, and nothing has to switch back.

When the server in use keeps failing its own check and lookups start coming from another server, the card says so under Stream server,
and you get a notification. Under the list, the card shows the last two weeks: how many times apps asked for streams, and how often none came back for
a title someone here had played before. A server that lacks a source you use says which one on its row (“4 of 5 sources (Torrentio
isn’t offered)”).

## Home moves by itself

Until the hub switches servers, any request the Home server in use fails to answer (for someone’s Home, a title, its streams, or
play) goes to that person’s setup on the backup instead. The copies the hub keeps of each Home answer first, so Home still opens at
once.

The hub moves everyone to the backup when all three of these are true:

1. **The server stops answering the apps of at least two people.** (On a hub with only one person, their apps are enough.)
2. **The hub’s own check of the server fails twice,** a minute apart. If the hub can reach the server while the apps can’t, nothing
   moves.
3. **The backup passes its own check.** If it doesn’t, the hub tries the next server down.

When no app has used the hub for 20 minutes, there are no apps to go by, so the hub’s own check is enough by itself.

That takes about three minutes from the first failures. Apps stay signed in, because the address they use never changes. Everyone’s
history follows within minutes. It comes from the old server if that answers, or from the copy of everyone’s history that the hub
keeps. That copy is brought up to date about half an hour after each thing someone watches, so at most the last half hour is
missing, and it comes back once the old server answers again.

**Why it leans towards moving.** Moving when it didn’t need to costs a minute and loses nothing. Failing to move costs an evening.
The rule comes from a server that had a good month (98.2% up), then failed every evening for a week. So the hub moves on clear
evidence, and never moves back by itself. The old server drops down the list, greyed, and everyone’s setup there is kept. Drag it
back to the top when you trust it again.

If no other server passes its check, everyone stays where they are, and Needs a look says “No other Home server answered, so
everyone is still on aiometadata.example.com. Add another one to the list.”

## What you’re told

When the hub switches servers by itself, you get a notification titled **Switched Servers** on each device where you turned
notifications on. It says which server is now in use, which one stopped answering, and for how many people. For a day afterwards,
the new server’s row says why it is on top (“In use since 8:48 PM: aiometadata.example.com stopped answering”), and the card
counts how many people’s history has been brought over.

A notification titled **Needs a Look** comes only when you can do something: no other server passed its check, or a listed server
stopped working. The same notification is sent at most once in six hours, so a server failing on and off can’t send you a burst of
them. Notifications name servers and count people. They never say who, or what anyone watches.

## What your people see

Home is there, their place in whatever they’re watching is kept, and plays carry on. In the minutes before the hub switches, posters
their app hasn’t shown yet can be blank, and a tick or a heart can fail. Both work again once the switch is done. Nobody in your hub
is sent a notification about servers.

If some of someone’s history is slow to come back, their page says “Some of your history isn’t back in your apps yet. It keeps
trying by itself.”, and Background work tells you who.

**What no list covers:** your debrid account. If it fails, every Stream server fails with it. The only cover is a second debrid
service in your AIOStreams setup. And if every Stream server fails at once, a title has no streams until one of them answers.

## Moving on purpose

To move everyone yourself, drag a server to the top of the Home server list. The hub asks you first, and says how many people are ready
on that server and that history follows within minutes. On the Stream server list, the top only sets the order servers are asked in,
so dragging there takes effect at once.

**+ Add a server**, under each list, opens right there and offers the public servers with their uptime over 30 days, from the IbbyLabs
Uptime Tracker. It also takes any address. The hub tries a server before listing it, and refuses one that won’t take setups or has
its Jellyfin side, the part apps sign in to, switched off, saying why under the address. **Remove**, in a server’s details, asks you first. The server then sits at the bottom of the list, greyed (“Leaving · removing
setups, 3 of 5 done”), until everyone’s setup there is gone.

## Where your keys are

Your keys are on two servers for each service: the one in use and the backup. Nothing is set up on a server that is standing by. A
note under both lists names every server holding your keys.

A server that stops being the backup keeps everyone’s setup for a week, and its row says so (“Standing by · still set up for 5
people until 19 Dec, then cleared”). After that week, and on any server you remove, the hub removes the setups in the background. It
asks the server daily for 30 days, then weekly, until the server confirms they are gone. It never gives up, and never removes anyone’s
setup before their history is safe on the new server. If a server still hasn’t confirmed the removal after 30 days, Needs a look
tells you, and warns that your keys may still be there.

Background work has a job for each part of this: Watching servers, Keeping Homes ready, Keeping streams ready, Keeping history safe
and Leaving old servers.

---

**The exact rules:** [When a server fails](dev/failover.md): the trigger, the checks, what each step costs, and why.

Next: [How Home is made](how-home-is-made.md).
