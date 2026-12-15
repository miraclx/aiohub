# Running your hub

Everything whoever runs a hub does on the site, by task. The site has three places: **People**, **Activity** and **Hub**. Hub has
five tabs: Home, Playback and Sources for what everyone starts with, Status for how it all stands, and General for the hub itself.

![People: everyone in the hub by group, with where each of them stands](images/people.png)

## Adding people

On People, everyone is listed by group, with where each person stands: “Hasn’t joined yet”, “Watched today · 6 h this week”, “Past
today’s limit” or “Left”, and a green dot while they’re watching.

<img src="images/invite.png" width="300" align="right" alt="Priya’s Invite card on a phone: their link, and a code to scan">

Press **Add someone to Friends**, type their name, and choose **Start from**: the group’s Home and playback, or a copy of someone’s
setup (their Home, playback and permissions, never their accounts, devices or history). **Add and get link** opens their Invite
card: a link, and a code to scan. Send either. They choose a password only they know, and [Your first day](first-day.md) is
theirs from there.

Under **Priya can**, choose what they may change themselves: Arrange their Home, Add their own rows, Change playback, and Change
their content limit. Their name is yours to set: it’s their sign-in name in their apps too.

**+ New group** adds a group, and **Make a copy**, in a group’s or a person’s Settings, makes one with the same setup. Moving someone
to another group keeps their own changes. A hub has no set number of people.

<br clear="right">

- **For a child or a shared TV,** press Open link on the Invite card and choose the password yourself.
- **A link went somewhere it shouldn’t?** New link. The old one stops working at once, and their password and sign-ins stay.
- **A forgotten password?** Reset, under Forgotten password in their Settings, sends a new invite link. Their apps stay signed in.
- **Their page is theirs.** Opening their link after they’ve joined asks for their password, even in your browser. Once they’ve
  joined, only they connect their Trakt or MDBList and change their syncs. Before that, you can connect their accounts with them,
  from their **Accounts** tab; Trakt sync still waits for them.

## Homes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/home-editor.png">
  <source media="(prefers-color-scheme: light)" srcset="images/home-editor-light.png">
  <img src="images/home-editor.png" width="640" alt="The Home editor: every row in order, each with its posters, its switch and whose it follows">
</picture>

A Home has three levels: the hub’s, a group’s and a person’s. Each part follows the level above until it’s changed here: a row’s
switch, name, place and Shuffle, and each folder. A row says whose it follows (“Everyone”, or the group’s name), or “Changed · reset”.
A change above reaches every Home that hasn’t changed that part, and never one that has.

- **Drag** a row to place it. Only that row moves.
- **Switch** a row off and it stays in its place, greyed, ready to be planned.
- **Add row:** ready-made rows (film series, studios, seasons and more), a list from MDBList, Trakt or Letterboxd by its link, lists
  people shared with the hub (“Shared by Nora”), and more [daily rows](daily-rows.md) beyond the five a new Home has.
- **Folders** on Services, Genres and list rows can be hidden, renamed or moved.
- **Shuffle** gives a row a new order each day, different for each person.
- **Kinds of pick**, under the rows, ranks what the daily rows may hold.

Continue Watching, Next Up and Upcoming come first in every app and can’t be moved. Someone with only Arrange their Home switches
and reorders rows, but can’t add. To undo every change at one level at once: **Back to the starting Home** (the hub’s), **Use the
hub’s Home again** (a group’s) or **Go back to Family’s Home** (a person’s).

**Catalogs**, at the top of **Hub → Home**, holds the hub’s two keys. TMDB builds the rows. MDBList builds Services and Genres: a
folder for every streaming service and every genre, each blended daily from several lists. Without an MDBList key, those two rows
stay off. [How Home is made](how-home-is-made.md) says where every row’s titles come from.

## Playback and debrid

![Picking a stream: quality, largest file, instant streams first and how long to look](images/playback.png)

**Playback** is set for the hub, a group or a person, and follows the level above the same way.

- **Quality:** Data saver (small files, up to about 3 GB a film, quickest to start), Balanced or Best. **Largest file** caps the
  size. **Instant streams first** puts what the debrid account already has, which plays at once, above what has to download.
  **How long to look**: Fast stops within 8 seconds once a few instant streams turn up, Thorough waits for every source.
- **Audio** and **Subtitles:** each person’s languages, and when subtitles come on. Each version then starts on that audio and the
  subtitles that go with it: [Audio and subtitles, as a pair](watching.md#audio-and-subtitles-as-a-pair).
- **Watched titles:** left out of suggestions, left out everywhere, or shown everywhere.
- **Hide episode spoilers** blurs the pictures of episodes not watched yet. Hide unreleased titles, and posters with ratings or an
  age rating.
- **Skip buttons** for intros, recaps and credits: one switch for the whole hub.

**Hub → Sources** holds the debrid accounts: several if you like. A group or a person goes on another under **Debrid account**, on
their own **Sources** tab. Nobody else sees the keys. **Stream sources** are the addons searched for streams, switched on or off for
the hub, a group or a person; add another by its manifest link. Stream labels (Standard, Full, Compact or your own) set how each
version shows in the apps: Standard and Compact lead with how soon it plays (⚡ at once) and the picture (🔥 4K down to 💩 below 720p).
A SubSource key adds SubSource’s subtitles beside OpenSubtitles’.

Real-Debrid allows one IP at a time, so people watching from different places can trip it. A proxy set in AIOStreams avoids that.

## Limits

![A group’s daily limit: a share of the hub’s budget, said as hours of watching](images/limits.png)

**Content limits**, under **Playback**, are Kids (up to 10) or Teens (up to 14), for a person or a group. Rows, folders and search
then show only titles rated for it, read from every country’s ratings: the person’s country first, then the US, then where the title
is from. Rated nowhere, Teens lets it in and Kids leaves it out. Kids also get rows and folders made for children. AIOMetadata’s own
rows, such as its search and More like this, go by the US rating alone. A newly limited person’s rows can look short for up to an
hour while ratings are looked up.

**Daily limits**, in a person’s or a group’s Settings, are a share of the hub’s daily budget, from 5% to 100%, said as watching time
(“40% · about 4 hours of watching a day”). Past it, browsing still works, and each title says how long until plays start again, at
midnight UTC. Shares may add up to more than 100%: each person is measured against their own, and the budget holds the total.
**Add 10% today** gives a tenth more, for today only, and reaches their apps within twenty seconds.

**Pause playing**, in the same Settings, stops anything new from playing for a person or a group. They can still browse and search,
and anything already playing runs to its end.

<img src="images/today.png" width="640" alt="Today: about 310 of 20,000 requests used, by app and by person">

**Today**, under **Hub → Status**, is what the hub has used today, by app and by person. At its foot is the **daily budget**: the most the
hub uses in a day. Once reached, nothing new plays for anyone until midnight UTC, and Needs a look offers Add 10% today for the hub.
With no budget there is no cap, and daily limits can’t be set.

## Activity

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/activity.png">
  <source media="(prefers-color-scheme: light)" srcset="images/activity-light.png">
  <img src="images/activity.png" alt="Watching now: who is watching what, how far in, and on which device">
</picture>

**Activity** shows who is watching what right now, and what was watched before: how far in, on which device, roughly where, and
which version (“1080p · 12.4 GB”). It also lists downloads, plays an app never reported, and watchlist changes made in the apps. A
watch session is one line on everyone’s: “Jonah +1”. Show picks groups and people; a name opens that person’s own Activity. Lines go
after half a year.

A person’s **Devices** tab lists every app signed in as them, when it was last seen and roughly where. Rename one or sign it out.
Above the list is what they type into an app, their app password included, so you can help them set one up. A TV’s Quick Connect
link opened in your browser asks who the TV is for, and signs it in as them, never as you.

What you see, and what you never see, is the list your people read: [Who sees what](first-day.md#who-sees-what).

## Needs a look and notifications

![Needs a look: one line, with what you can do about it](images/needs-a-look.png)

**Needs a look** sits on top of **People** and of **Hub → Status**, only when there is something you can act on: Trakt to sign in to again,
MDBList refusing a key, someone’s apps failing to sign in for half an hour, an app that stops sending someone’s progress, a player
left paused using up requests, someone at today’s limit, someone who left, the hub at its budget, no backup in 7 days, old setups a
server hasn’t removed. Each line has what you can do about it beside it.

What puts itself right never goes there: Trakt or MDBList not answering, or Trakt asking the hub to wait. **Background work**, under
**Hub → Status**, says those: one line while all is well (“All 20 jobs on time · last ran at 12:04”), and behind Show jobs, every job, when
it ran, when it runs next and how far it is (“4 of 11 Homes”).

<img src="images/notifications.png" width="300" align="right" alt="The Notifications card on a phone, turned on">

**Notifications**, under **Hub → Status**, are off until you turn them on, device by device, with nothing to install. On an iPhone or iPad,
add the hub to your Home Screen first and open it from there. Lines come titled **Switched Servers** when the hub acted by itself,
and **Needs a Look** when it needs you. Each is sent once, and none says what anyone watches. **Also send them to ntfy, Discord,
Slack or another address** adds one more place, proved with a six-digit code.

Your people get their own notifications, about their own daily limit, Trakt, their apps and their watch sessions.

<br clear="right">

**Someone left?** People marks them Left. **Bring back** turns everything on again, with a new app password for their apps.
**Remove** deletes their plays, devices, settings and connected accounts. Nothing happens by itself either way.

## Backup and upkeep

- **Download a backup**, under **Hub → General**: the whole hub in one file, locked with a passphrase only you know. After 7 days without
  one, Needs a look reminds you. A new site can start from it, with every sync off.
- **Update** when there’s a new version: [Keep it up to date](setup.md#keep-it-up-to-date). Nobody signs in again.
- **Servers:** list a backup for each, and the hub keeps it ready. [Servers and failover](servers.md).
- **Name**, under **Hub → General**: what apps and Trakt call your hub. It’s the same for everyone, as apps read it before anyone
  signs in.
- **Advanced**, under **Hub → General**, lists every person’s own setup on the servers with its way in, for a look by hand.
- **Refresh address**, under **Hub → Status**: for apps that only look for new rows when told, an address the hub calls each time a Home
  change reaches the apps. If the refresher is something people sign up to themselves, put its page under **A page people can open
  to set this up**, and their **Devices** tab links there.
- **Your account:** your hub code, your passkeys, your recovery codes, and every browser you’re signed in on. Lost your password?
  **Forgot your password?**, on the sign-in page, takes one recovery code and a new password; it removes your passkeys and signs
  out everywhere else.
- **Background work falling behind?** Turn on `RUN_EVERY_MINUTE` ([Settings](configuration.md)).
- **Closing the hub?** **Delete this hub**, on **Your account**, offers a backup first.

---

**The exact rules:** [Features, exactly](dev/features.md#people-and-limits) (people, limits and the manager’s pages) and
[Cost and capacity](dev/limits.md#daily-limits-for-people) (the daily budget and limits).

Next: [Servers and failover](servers.md).
