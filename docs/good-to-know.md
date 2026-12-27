# Good to know

Short answers, each with a link to the full story.

## Something’s wrong?

### My app won’t sign in
Copy the **Server**, **Username** and **Password** from **Connect** into the app: your app password, never your page’s. If the app
shows a message, look it up [below](#what-a-message-means). Still stuck? Tell your manager.

### It won’t play
If the only stream names a reason, it’s [today’s limit](#limit-reached) or [a watch session](#someone-leading). If it says “Not
playing right now. Try again later.”, or nothing plays on any title, tell your manager.

### A row is gone
A row with nothing in it for you right now stays off your apps until it has something, and your page shows what fills it. Gone from
**Home** on your page too? Ask your manager. [Worth a row](daily-rows.md#worth-a-row)

### Today’s limit
It starts again at midnight UTC, and your page says how long until then. Only your manager can add to today, so tell them if it
can’t wait. [Limits](watching.md#limits)

## In your apps

### Why does a title start in the wrong language?
Your app has an audio or subtitle setting of its own, and it wins over your choice on the site. [Your apps](apps.md) says what to
set in each app.

### Why does Strand play a dub?
Strand’s “Original” plays whichever track the file marks as its default, which is often a dub. Set Strand’s Audio Language to
English or your own language, and Anime Audio to Sub. [Strand](apps.md#strand)

### Why don’t new rows show in Nuvio?
Nuvio keeps its own copy of your rows, and shows new ones after it refreshes its libraries. Your **Connect** tab says so beside
Nuvio, with a link to set up automatic refresh if your hub offers one. [Nuvio](apps.md#nuvio)

### How do a few of us share a TV without sharing profiles?
Make a circle under **Connect** and sign the TV in with it once. Everyone in it picks their own profile.
[A screen you share](shared-screen.md)

### Where did a row go?
A row with nothing in it for you yet stays off your apps until it has something. Your page keeps it in its place and says what fills
it, like “Needs Trakt or MDBList” or “No pick today, picks again tomorrow at 6:00 AM”. [Worth a row](daily-rows.md#worth-a-row)

### Does a download count as watched?
No. It shapes your daily rows, and it’s never marked watched or sent to Trakt. [What counts as watched](watching.md#what-counts-as-watched)

### When does today’s limit start again?
At midnight UTC. Your page says how long until then, never a clock time. [Limits](watching.md#limits)

### How do I get notifications on an iPhone?
Open the hub in Safari, tap Share, then Add to Home Screen, and turn notifications on from there. Apple allows them only that way.
[Notifications](first-day.md#notifications)

### Can the manager see what I watch?
Yes: what you watch, how far you got, on which device, roughly where, and which stream. They never see your password for the
site, which browsers you’re signed in on, or your Trakt sign-in. [Who sees what](who-sees-what.md)

### Are my searches kept?
Not by your hub. The hosting service’s request log holds them for three to seven days, and the manager can read that
log. [Privacy](../PRIVACY.md#what-a-hub-keeps)

## Running a hub

### Do my people need Stremio?
No. They need a Jellyfin app: Odin, Strand, Nuvio, or any other, on a phone, a computer or a TV. [Your apps](apps.md)

### What does it cost?
Nothing for a household. A 12-person hub used a quarter of the free daily requests on its busiest day. You still pay for your
debrid account. [What it costs](setup.md#what-it-costs)

### How many people can one hub hold?
There’s no set number. On the free plan, the background work keeps its usual pace up to 35 to 40 people. At about 50
people, a busy day uses up the day’s requests. [What it costs](setup.md#what-it-costs)

### Why does Real-Debrid stop when two people watch?
Real-Debrid allows one IP address at a time, so people watching from different places trip it. A proxy set in AIOStreams avoids
that. [Playback and debrid](running-your-hub.md#playback-and-debrid)

### What if my debrid account fails?
No server list covers that, because every Stream server uses the same account. The only cover is a second debrid service in your
AIOStreams setup. [What your people see](servers.md#what-your-people-see)

### Does the hub move back to a server by itself?
No. A server the hub moved away from drops down the list, and everyone’s setup there is kept. Drag it back to the top when you
trust it again.
[Home moves by itself](servers.md#home-moves-by-itself)

### Why do a newly limited person’s rows look short?
Their titles’ ratings are still being looked up: under an hour on a quiet day, half a day at most. [Limits](running-your-hub.md#limits)

### When are daily rows picked?
Each morning from 05:00 UTC, a person at a time, and again within seconds of a finish, up to three times a day.
[How daily rows are picked](daily-rows.md)

### Can I host hubs for friends on my site?
You can, by raising `MAX_HUBS`. Their debrid keys, accounts and history then sit in your database, and their Trakt goes through your
Trakt app. For anyone you don’t know well, send them the Deploy button instead. [Hosting for others](dev/limits.md#hosting-for-others)

### Does updating sign anyone out?
No. Every app stays signed in, and the update adds any new database tables itself. [Keep it up to date](setup.md#keep-it-up-to-date)

## What a message means

The exact words you may see, and what to do about each.

<a id="invalid-login"></a>
### Invalid username or password
The app needs the username and app password from **Connect**, never your page’s password.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="not-ready"></a>
### This profile is not ready to play yet
Your hub is still setting up your login. Try again in a few minutes, and tell your manager if it stays.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="too-many-tries"></a>
### Too many tries. Wait ten minutes.
Too many wrong passwords in a row. Wait ten minutes, then use the app password from **Connect**.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="cant-sign-in-now"></a>
### Couldn’t sign in just now. Try again in a few minutes.
Your hub couldn’t reach its servers just then. Try again in a few minutes; if it lasts half an hour, your manager is told.
[Signing in your apps](first-day.md#signing-in-your-apps)

<a id="link-not-valid"></a>
### This link is no longer valid. Ask for a new one.
The link was replaced with a new one. Ask your manager for it. [Opening your link](first-day.md#opening-your-link)

<a id="limit-reached"></a>
### Today’s limit is reached.
Your daily limit, or the whole hub’s, is used up for today. Browsing still works, and plays start again at midnight UTC.
[Today’s limit](#todays-limit)

<a id="someone-leading"></a>
### Another screen is leading your watch session.
Someone else’s play leads your watch session. Play the same title, or leave the session.
[Another title meanwhile](watching-together.md#another-title-meanwhile)

### Looks like you’re watching on Strand, but it isn’t sending your progress. Check it’s up to date.
That app (the message names it) plays without telling your hub how far you got, so what you watch there isn’t marked. Update the
app.
[Your apps](apps.md)

### Trakt needs you to sign in again.
Open **Accounts → Trakt** and sign in again. What goes to Trakt waits until you do.

### Trakt isn’t taking your plays: your Trakt account is locked.
Trakt itself is turning your plays away, so sort it out on trakt.tv. If the message says “Trakt isn’t taking your plays: a list or
your watchlist is full on Trakt.”, make room there. Your hub keeps whatever it couldn’t send until Trakt takes it.

### Some of your history isn’t back in your apps yet. It keeps trying by itself.
Your hub has moved to another server, and a little of your history is still on its way. There’s nothing you need to do.

### This device no longer takes notifications. Turn them on again.
Under **You**, turn notifications on again on this device.

### Their apps can’t sign in. Check their debrid account and their setup.
For the manager: one person’s apps have failed to sign in for half an hour. Check their debrid account under
**Hub → Sources**, and their setup under **Hub → General → Advanced**. The message goes away the next time they sign in
successfully.

### MDBList refused this key. A new key from MDBList puts it right.
Get a new key from [MDBList](https://mdblist.com/preferences/) and paste it where the old one was.

### Trakt is refusing the hub’s Trakt app. Check its keys on trakt.tv.
For the manager: Trakt has turned down the hub’s own Trakt app for half an hour. Check that the app still exists on trakt.tv
and that its client ID is the one your site was given. [Turn on Trakt](setup.md#turn-on-trakt)

### AIOStreams is not taking new setups right now. Try again in an hour.
That AIOStreams server is too busy to take on a new setup. Try again in an hour, or use another server on the Stream server list.
[Servers and failover](servers.md)

### No backup downloaded in 7 days.
Download one under **Hub → General**. [Backup and upkeep](running-your-hub.md#backup-and-upkeep)

## What the hub never does

- Moves back to a server by itself.
- Writes to your Trakt or MDBList without your sync on.
- Follows an un-watch made on Trakt’s own site.
- Sends a notification about what’s new to watch.
- Touches an AIOMetadata setup it didn’t make.
- Gives up removing your keys from a server it left.
- Puts a hand-picked title in a row.
- Carries or stores video. It goes straight from your debrid service to the app.
- Shows ads, runs analytics, or sells or shares anything.

## Where it stops

- **No cover for the debrid account.** The only cover is a second debrid service in AIOStreams.
- **Real-Debrid allows one IP address at a time.** A proxy in AIOStreams gets around it.
- **Some rows depend on a single list:** the ready-made rows, a Genres folder with no TMDB theme, and the Mixed Genre folders made
  from Letterboxd lists. Each list is checked weekly. [Stand-ins](how-home-is-made.md#stand-ins)
- **Content limits go by ratings.** A title rated nowhere is let in under Teens and left out under Kids.
- **No moving a person, or a live hub, to another hub yet.** A backup restores into a new site, with everyone’s sync turned off.

Next: [Everything AIOHub does](features.md).
