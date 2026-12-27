# What AIOHub is

AIOHub is your own streaming service for a household or a group of friends, all on one address. Each person signs in from the
Jellyfin app they like and finds their own Home, history and settings. Its manager runs it all from one small website.

## What it does

- **For the people in it:** one address and their own sign-in, in any Jellyfin app, on a phone, a computer or a TV. Each person
  gets their own Home and daily rows, their own watch history and devices, and their own playback settings. They can connect their
  own Trakt and MDBList if they want. There is nothing to install beyond the app.
- **For the manager:** one site to run everything from:
  - people and groups
  - a Home for the hub, for each group and for each person
  - playback settings, and a debrid account for any group or person
  - Kids and Teens limits, and daily limits
  - Activity, notifications and backups
- **Underneath:** AIOStreams finds what plays. AIOMetadata builds the rows and answers the apps. Trakt and MDBList remember what
  was watched. AIOStreams and AIOMetadata are each built to serve one set of settings at a time, called a setup. AIOHub gives every
  person a setup of their own and keeps each one matching what is chosen on the site.
- **It keeps working.** Home opens at once from the last copy the hub saved, even while a server is down. If a server fails to
  answer a stream lookup, the next one is asked. If the Home server stops answering, the hub moves everyone to a backup
  server by itself. [Servers and failover](servers.md).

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

- **Your apps** sign in to the hub as they would to a Jellyfin server. Each app gets a sign-in of its own, which you can see on the
  site and sign out from there. An app never sees the keys behind it.
- **AIOMetadata** gives each person their Home, title pages and search. The hub makes a setup there for each person and keeps it
  matching what is chosen on the site. It only touches setups it made itself.
- **AIOStreams** finds the streams for a title through your debrid account. The hub keeps a setup of its own there, and asks
  AIOStreams on everyone’s behalf.
- **Trakt and MDBList** belong to each person, and are connected only if that person wants. The hub reads them to fill rows. It
  writes to them only when that person has turned sync on.
- **TMDB** tells the hub about titles: release dates, people, ratings and what’s trending.
- **Video and artwork never pass through the hub.** They go straight to the device from wherever they are stored.

The hub itself is one small program and its database, and the same program serves the website. [Run your own](setup.md#before-you-start)
says where it runs and what you need.

### What happens when

- **Someone changes a setting on the site.** The hub updates that person’s setups, and their apps show the change the next time
  they refresh.
- **Someone presses play.** Their app reports their progress to the hub. That progress fills Activity and Recently Watched, and
  reaches their Trakt or MDBList if sync is on.
- **Someone finishes something.** Their daily rows are picked again from what they just finished, up to three times a day.
- **In the background**, every five minutes, the hub does the slow work, one person at a time: the daily rows, the Recommended rows,
  syncs, and anything that has to be tried again. **Hub → Status → Background work** shows each job and when it runs next.

### What it keeps

The hub’s database holds:

- people and groups, and their settings
- signed-in devices
- what was played
- each day’s daily rows
- connected accounts

Keys are encrypted before they are stored, and passwords are hashed or encrypted. There are no ads and no analytics, and nothing
is sold or shared. [Privacy](../PRIVACY.md) has the full list.

## Who does what

**The manager** creates the hub and looks after it. They:

- invite people and put them in groups
- shape Homes, and choose playback and sources
- set limits and pick the servers

They see what is watched in the hub’s apps, and on which devices. They never see the password someone chooses for their page. Once
someone has joined, only that person can connect their Trakt or MDBList, or turn their sync on.

**The people in it** (members) each have a page of their own, opened with a password only they know. On it they find:

- their app login, circles and devices
- their Trakt and MDBList
- their notifications, and watching together
- their theme, and Leave this hub

**Groups**, such as Family or Friends, share a Home and playback settings. Settings pass down from the hub to a group, and from a
group to a person. Each level changes only what it wants, and everything else follows the level above.

What a member may change is up to the manager, person by person. A member can be allowed to:

- arrange their own Home
- add rows to it
- change playback
- change their own content limit

A person’s name is the manager’s to set, because it is also their sign-in name in their apps.

[Your first day](first-day.md) is the member’s side, and [Running your hub](running-your-hub.md) is the manager’s.

## The words we use

One word means one thing, everywhere: on the site, in the apps’ messages, in notifications and in these pages.

| Word | What it means |
| --- | --- |
| Hub | A household or group of friends on one address, and the site that runs it. |
| Debrid service | A paid service (TorBox, Real-Debrid and others) that fetches files to its own servers and streams them to your apps. The video comes straight from it. |
| AIOStreams | An open server that finds the streams for a title through your debrid account. Volunteers run public ones, and you can run your own. |
| AIOMetadata | An open server that makes the rows, posters, title pages and search, and answers the apps. The hub keeps a setup there for each person. |
| Setup | The settings a server keeps for one person, or for the hub. The hub makes every setup and keeps it matching the site, so nobody edits one by hand. |
| Jellyfin app | An app that speaks Jellyfin’s language, such as Odin, Strand, Nuvio or one on a TV. It signs in to the hub, and no Jellyfin server is needed. |
| Manager | The person who set the hub up and looks after it. A circle’s manager looks after one circle. |
| Home server and Stream server | The two servers a hub stands on: AIOMetadata for Home, posters and search, and AIOStreams for what plays. Each keeps a backup ready. |
| Stream | One playable file an app lists for a title. The hub puts the right one at the top. |
| Your apps | Wherever you watch: the Jellyfin apps signed in to the hub. “Here” on the site means the site itself. |
| Home | The rows you see when you open an app. Each person’s Home follows their group’s, which follows the hub’s, until it is changed. |
| Daily rows | Rows picked for one person each day from what they watch and what’s going on in film. Each says why it’s there. |
| Marked watched | Finished (80% of the way through) or ticked. It means the same on every row, in every app and on every account. |
| Connect and sync | Connecting Trakt or MDBList lets the hub read it. Sync lets the hub send it what you do. Sync is off until you turn it on. |
| App password | What you type into your apps, from your Connect page. It is not the password for your page on the site. |
| Circle | A shared TV’s set of profiles: one app login, with a picker where each person chooses their own profile. [A TV the family shares](first-day.md#a-tv-the-family-shares) |
| Profile PIN | Optional digits asked only inside a circle, when someone picks or switches to a profile or Quick Connect starts a device in it. |
| Watch session | People watching together. The play that leads counts for everyone who joined. |
| Needs a look | The manager’s list of things they can act on, shown at the top of **People** and of **Hub → Status**. It appears only when there is something on it. |
| In use and backup | On each list under Servers, the top server is the one in use. The first working server below it is the backup, kept ready to take over. |

## What it isn’t

- **Not a Jellyfin server.** There is no library, no disks and no \*arr. The hub speaks the Jellyfin protocol so Jellyfin apps can
  sign in to it. The video comes from your debrid service.
- **Not Stremio.** The people you share with need no Stremio and no addons, only a Jellyfin app.
- **Not a player.** AIOHub ships no app and holds no video. It works with the Jellyfin apps people already have, and needs
  AIOStreams, AIOMetadata and a debrid account behind it.
- **Not a tracker.** Trakt and MDBList remember what you watched. The hub reads them, and with sync on it sends them what you do.
  It never sends a notification about what’s new to watch.
- **One site carries one hub.** Run your own. The author’s site is a private household hub and takes no sign-ups.
- **Not affiliated.** AIOHub is an independent project, not part of or endorsed by AIOStreams, AIOMetadata, Jellyfin, Trakt,
  MDBList, TMDB, any debrid service or any player app.

Next: [Run your own](setup.md).
