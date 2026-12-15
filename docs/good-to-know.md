# Good to know

Short answers, each with a link to the whole of it.

## In your apps

### Why does a title start in the wrong language?
Your app has an audio or subtitle setting of its own that wins over the hub’s. [Your apps](apps.md) says which to set in each.

### Why does Strand play a dub?
Strand’s “Original” plays the track the file marks as its default, often a dub. Set Strand’s Audio Language to English or your own
language, and Anime Audio to Sub. [Strand](apps.md#strand)

### Why don’t new rows show in Nuvio?
Nuvio keeps its own copy of your rows and shows new ones after it refreshes its libraries. Your Devices tab says so beside it, with a
link to automatic refresh if your hub offers one. [Nuvio](apps.md#nuvio)

### Where did a row go?
A row with nothing in it for you stays out of your apps until it has something. A daily row with nothing good enough that day isn’t
shown. [The score](daily-rows.md#the-score)

### Does a download count as watched?
No. It shapes your daily rows, and it’s never marked watched or sent to Trakt. [What counts as watched](watching.md#what-counts-as-watched)

### When does today’s limit start again?
At midnight UTC. Your page says how long until then, never a clock time. [Limits](watching.md#limits)

### How do I get notifications on an iPhone?
Open the hub in Safari, tap Share, then Add to Home Screen, and turn notifications on from there. Apple allows them only that way.
[Notifications](first-day.md#notifications)

### Can whoever runs my hub see what I watch?
Yes: what, how far, on which device, roughly where, and the version. Never your password for the site, your browsers or your Trakt
sign-in. [Who sees what](first-day.md#who-sees-what)

### Are my searches kept?
Not by the hub. The hosting service’s request log holds them for three to seven days, and whoever runs the hub can read it.
[Privacy](../PRIVACY.md#what-a-hub-keeps)

## Running a hub

### Do my people need Stremio?
No. They need a Jellyfin app: Odin, Strand, Nuvio, or any other, on a phone, a computer or a TV. [Your apps](apps.md)

### What does it cost?
Nothing for a household. A 12-person hub used a quarter of the free daily requests on its busiest day. You still pay for your
debrid account. [What it costs](setup.md#what-it-costs)

### How many people can one hub hold?
There’s no set number. On the free plan, the background work keeps its usual pace up to 35 to 40 people, and a busy day’s
requests run out at about 50. [What it costs](setup.md#what-it-costs)

### Why does Real-Debrid stop when two people watch?
Real-Debrid allows one IP at a time, so people watching from different places trip it. A proxy set in AIOStreams avoids that.
[Playback and debrid](running-your-hub.md#playback-and-debrid)

### What if my debrid account fails?
No server list covers that: every Streams server uses the same account. A second debrid service in your AIOStreams setup is the
only cover. [What your people see](servers.md#what-your-people-see)

### Does the hub move back to a server by itself?
No. A server it moved away from drops down the list with its setups kept. Drag it back to the top when you trust it again.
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

- **No cover for the debrid account.** Only a second debrid service in AIOStreams.
- **Real-Debrid, one IP at a time.** A proxy in AIOStreams.
- **Some rows rest on one list:** the ready-made rows, a Genres folder with no TMDB theme, and the Mixed Genre folders on Letterboxd
  lists. Each is checked weekly. [Stand-ins](how-home-is-made.md#stand-ins)
- **Content limits go by ratings.** A title rated nowhere is let in under Teens and left out under Kids.
- **No moving a person, or a live hub, to another hub yet.** A backup restores into a new site, with every sync off.
