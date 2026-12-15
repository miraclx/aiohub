# What AIOHub is

AIOHub puts a household or a group of friends on one address. Each person signs in from the Jellyfin app they like and finds a
Home, history and settings of their own. Whoever runs it does everything from one small website.

## What it does

- **For the people in it:** one address and a sign-in each, in any Jellyfin app, on a phone, a computer or a TV. Their own Home,
  daily rows, watch history, playback settings and devices, and their own Trakt and MDBList if they want them. Nothing to install
  beyond the app.
- **For whoever runs it:** people and groups, a Home for the hub, each group and each person, playback and a debrid account per
  group or person, Kids and Teens limits, daily limits, Activity, notifications and backups. All on one site.
- **Underneath:** AIOStreams finds what plays. AIOMetadata builds the rows and answers the apps. Trakt and MDBList remember what
  was watched. Each serves one setup at a time; AIOHub gives every person a setup of their own and keeps them all matching the
  site.
- **It keeps working.** Home opens at once from a kept copy, even while a server is down. Stream lookups skip a failing server,
  and the hub moves everyone to a backup Home server by itself. [Servers and failover](servers.md).

## How it fits together

```mermaid
flowchart LR
  apps["Your apps<br/>phone, computer, TV"] --> hub["Your hub"]
  hub --> aiom["AIOMetadata<br/>Home, titles, search"]
  hub --> aios["AIOStreams<br/>what plays"]
  hub <--> trackers["Trakt and MDBList<br/>what you watched"]
  hub --> tmdb["TMDB<br/>about titles"]
  apps -. "video and artwork" .-> kept["Your debrid service<br/>and artwork hosts"]
```

- **Your apps** sign in to the hub as they would to a Jellyfin server. Each app gets a sign-in of its own, which can be seen and
  signed out on the site. An app never sees the keys behind it.
- **AIOMetadata** gives each person their Home, title pages and search. The hub makes a setup there for each person and keeps it
  matching what is chosen on the site. It only touches setups it made itself.
- **AIOStreams** finds the versions of a title through your debrid account. The hub keeps its own setup there, and asks it on
  everyone’s behalf.
- **Trakt and MDBList** belong to each person, connected only if they want. The hub reads them to fill rows, and writes to them only
  with sync on.
- **TMDB** tells the hub about titles: release dates, people, ratings and what’s trending.
- **Video and artwork never pass through the hub.** They go straight from the device to where they’re kept.

The hub itself is one small program and its database, and the same program serves the website. [Run your own](setup.md#before-you-start)
says where it runs and what you need.

### What happens when

- **Someone changes a setting on the site.** The hub updates that person’s setups, and their apps show it on the next refresh.
- **Someone presses play.** Their app sends their progress to the hub. That fills Activity and Recently Watched, and, with sync on,
  their Trakt or MDBList.
- **Someone finishes something.** Their daily rows are worked out again from what they just finished, up to three times a day.
- **In the background**, every five minutes, the hub does the slow work a person at a time: the daily rows, the Recommended rows,
  syncs, and anything that has to be tried again. **Hub → Status → Background work** shows each job and when it runs next.

### What it keeps

The hub’s database holds people and groups, their settings, signed-in devices, what was played, each day’s daily rows and connected
accounts. Keys are locked before they are stored, and passwords are hashed or locked. There are no ads and no analytics, and nothing
is sold or shared. [Privacy](../PRIVACY.md) has the full list.

## Who does what

- **Whoever runs the hub** (the manager, in these pages) creates it and looks after it: they invite people, put them in groups,
  shape Homes, choose playback and sources, set limits, and pick the servers. They see what is watched in the hub’s apps and on
  which devices. They never see the password someone chooses for their page, and once someone has joined, only that person
  connects their Trakt or MDBList or turns their sync on.
- **The people in it** (members) each have a page of their own, opened with a password only they know. There they find their
  devices and app password, their Trakt and MDBList, their notifications, watching together, their theme, and Leave this hub.
- **Groups** such as Family or Friends share a Home and playback settings. Settings pass from the hub to a group to a person, and
  each level changes only what it wants; the rest follows the level above.

What a member may change is up to the manager, person by person: arranging their own Home, adding rows to it, changing playback, and
changing their own content limit. A person’s name is the manager’s to set: it is their sign-in name in their apps too.

[Your first day](first-day.md) is the member’s side, and [Running your hub](running-your-hub.md) the manager’s.

## The words we use

One word means one thing, everywhere: on the site, in the apps’ messages, in notifications and in these pages.

| Word | What it means |
| --- | --- |
| Hub | A household or group of friends on one address, and the site that runs it. |
| Debrid service | A paid service (TorBox, Real-Debrid and others) that fetches files to its own servers and streams them to your apps. The video comes straight from it. |
| AIOStreams | An open server that finds the versions of a title through your debrid account. Volunteers run public ones; you can run your own. |
| AIOMetadata | An open server that makes the rows, posters, title pages and search, and answers the apps. The hub keeps a setup there for each person. |
| Jellyfin app | A player app that speaks Jellyfin’s language, such as Odin, Strand, Nuvio or one on a TV. It signs in to the hub; no Jellyfin server is needed. |
| Whoever runs the hub | The manager: the one who set the hub up and looks after it. |
| Your apps | Wherever you watch: the Jellyfin apps signed in to the hub. “Here” on the site means the site itself. |
| Home | The rows you see when you open an app. Each person’s follows their group’s, which follows the hub’s, until changed. |
| Daily rows | Rows picked for one person each day from what they watch and what’s going on. Each says why it’s there. |
| Marked watched | Finished (80% of the way through) or ticked. The same on every row, in every app and on every account. |
| Connect and sync | Connecting Trakt or MDBList lets the hub read it. Sync lets the hub send it what you do. Sync is off until you turn it on. |
| App password | What you type into your apps, from your Devices page. It is not the password for your page on the site. |
| Watch session | People watching together. The play that leads counts for everyone who joined. |
| Needs a look | The manager’s list of things they can act on, on top of **People** and of **Hub → Status**. Only when there is something. |
| In use and backup | On each Servers list, the top server is in use. The first working one below it is the backup, kept ready. |

## What it isn’t

- **Not a Jellyfin server.** No library, no disks, no \*arr. It speaks the Jellyfin protocol so Jellyfin apps can sign in; the video
  comes from your debrid service.
- **Not Stremio.** The people you share with need no Stremio and no addons, only a Jellyfin app.
- **Not a player.** AIOHub ships no app and holds no video. It works with the Jellyfin apps people already have, and needs
  AIOStreams, AIOMetadata and a debrid account behind it.
- **Not a tracker.** Trakt and MDBList remember what you watched. The hub reads them, and with sync on it sends them what you do.
  It never sends a notification about what’s new to watch.
- **One site carries one hub.** Run your own. The author’s site is a private household hub and takes no sign-ups.
- **Not affiliated.** AIOHub is an independent project, not part of or endorsed by AIOStreams, AIOMetadata, Jellyfin, Trakt,
  MDBList, TMDB, any debrid service or any player app.

Next: [Run your own](setup.md).
