# Running your hub

Everything you do on the site as the hub’s manager, task by task. The site has three places: **People**, **Activity** and
**Hub**. Hub has five tabs:

- **Home**, **Playback** and **Sources**: what everyone starts with
- **Status**: how everything stands
- **General**: the hub itself

![People: everyone in the hub by group, with where each of them stands](images/people.png)

## Adding people

**People** lists everyone by group, with where each person stands: “Hasn’t joined yet”, “Watched today · 6 h this week”, “Past
today’s limit” or “Left”. A green dot shows while someone is watching. Groups show in the order you set with **Reorder groups**, and
everyone in a group A to Z by name. Every list of people on the site uses that same order.

<img src="images/invite.png" width="300" align="right" alt="Priya’s Invite card on a phone: their link, and a code to scan">

Press **+ Add someone to Friends**, at the end of the group’s people, and type their name. Under **Start from**, choose either the
group’s Home and playback, or a copy of someone’s setup. A copy brings that person’s Home, playback and permissions, never their
accounts, devices or history. **Add and get link** opens their Invite card, with a link and a code to scan. Send either one. They
choose a password only they know, and [Your first day](first-day.md) takes them from there.

Under **Priya can**, choose what they may change themselves:

- Arrange their Home
- Add their own rows
- Change playback
- Change their content limit

Arrange their Home covers their kinds of pick too: the order of the kinds, and which kinds are on.

Their name is yours to set, because it’s also their sign-in name in their apps.

**+ New group** adds a group. **Make a copy**, in a group’s or a person’s Settings, makes a new one set up the same way. When you
move someone to another group, they keep their own changes. A hub has no set number of people.

<br clear="right">

- **For a child or a shared TV,** press Open link on the Invite card and choose the password yourself.
- **A link went somewhere it shouldn’t?** Press New link. The old one stops working at once, and their password and sign-ins stay
  as they are.
- **A forgotten password?** Reset, under Forgotten password in their Settings, sends a new invite link. Their apps stay signed in.
- **Their page is theirs.** Once they’ve joined, opening their link asks for their password, even in your browser. Only they can
  then connect their Trakt or MDBList and change their syncs. Before they join, you can connect their accounts with them from their
  **Accounts** tab, but turning on Trakt sync still waits for them.
- **Their picture and display name.** Under their **Settings** you can set or clear their profile picture from an avatar pack or an
  https link, and change their display name, the name others in the hub and their apps see; their app login is still made from their **Name**.
- **Renaming them.** Change their **Name** and their app login follows, so Jonah renamed Jonah Reyes signs in to apps as jonah-reyes, as
  their **Connect** shows. The old login stops working at once, and apps already signed in stay signed in. Their page keeps its
  address, so a saved link to it still opens it.

## Homes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/home-editor.png">
  <source media="(prefers-color-scheme: light)" srcset="images/home-editor-light.png">
  <img src="images/home-editor.png" width="640" alt="The Home editor: every row in order, each with its posters, its switch and whose it follows">
</picture>

A Home has three levels: the hub’s, a group’s and a person’s. Each part of a Home follows the level above until it is changed at
its own level. The parts are a row’s switch, its name, its place and its Shuffle, and each folder. Each row says whose Home it follows
(“Everyone”, or the group’s name), or “Changed · reset” once it has been changed. A change at a higher level reaches every Home that
hasn’t changed that part, and never one that has.

- **Drag** a row to place it. Only that row moves.
- **Switch** a row off, and it stays in its place, greyed. You can still drag it, so you can arrange the order before you turn it
  on.
- **A dimmed row** on someone’s Home has nothing for them right now, so it’s on none of their apps. Its line says why and what fills
  it: “Nothing in it now”, “Needs Trakt or MDBList”, “Fills once they finish something in their apps”, “No pick today, picks again
  tomorrow at 6:00 AM”. Say Nora has only downloaded a film: their Recently Watched waits there, in its place, until they finish
  something. It comes onto their apps by itself, and you can move it or switch it off like any row.
- **+ Add a row**, above the rows, offers (a row it adds goes to the top):
  - ready-made rows (film series, studios, seasons, countries and languages, and more). Under Countries and languages, open
    Country or Language to search their list and add generated TMDB Movies and Shows rows; Nigeria also has Nollywood and Letterboxd lists
  - a list from MDBList, Trakt or Letterboxd, by its link
  - lists people shared with the hub (“Shared by Nora”)
  - more [daily rows](daily-rows.md), beyond the five a new Home has
- **Folders** on Services, Genres and list rows can be hidden, renamed or moved.
- **Shuffle** gives a row a new order each day, different for each person.
- **Kinds of pick**, under the rows, is the order the daily rows go down: the first kind with something worth a row that day takes
  the first daily row, and so on. Switch a kind off and it gives no rows.

Continue Watching, Next Up and Upcoming come first in every app and can’t be moved. On a person’s Home here you can open them to see
what they hold, read from that person’s own server. If their server can’t be read just then, you see the copy the hub keeps for
their apps, with how old it is, rather than nothing. Someone allowed only to arrange their Home can
switch rows off and reorder them, but can’t add rows. To undo every change at one level at once, press:

- **Back to the starting Home** on the hub’s Home
- **Use the hub’s Home again** on a group’s
- **Go back to Family’s Home** on a person’s

**Catalogs**, at the top of **Hub → Home**, holds the hub’s two keys. TMDB builds the rows. MDBList builds Services and Genres: a
folder for every streaming service and every genre, each blended daily from several lists. Without an MDBList key, those two rows
stay off. [How Home is made](how-home-is-made.md) says where every row’s titles come from.

## Playback and debrid

![Picking a stream: quality, largest file, instant streams first and how long to look](images/playback.png)

**Playback** is set for the hub, a group or a person, and follows the level above in the same way.

- **Quality:** Data saver (small files, up to about 3 GB a film, quickest to start), Balanced or Best. **Largest file** caps the
  size. **Instant streams first** puts what the debrid account already has, which plays at once, above what has to download first.
  **How long to look**: Fast stops within 8 seconds once a few instant streams turn up, and Thorough waits for every source.
- **Audio** and **Subtitles:** each person’s languages, and when subtitles come on. Each stream then starts in that audio, with
  the subtitles that go with it: [Audio and subtitles, as a pair](watching.md#audio-and-subtitles-as-a-pair).
- **Watched titles:** left out of suggestions, left out everywhere, or shown everywhere.
- **Hide episode spoilers** blurs the pictures of episodes not watched yet. Playback also offers Hide unreleased titles, and posters
  with ratings or an age rating.
- **Skip buttons** for intros, recaps and credits: one switch for the whole hub.

**Hub → Sources** holds the debrid accounts, and you can add several: **+ Connect a debrid account**, under the list, asks for the
service and its API key, with a link to sign up. To put a group or a person on a different one, choose it under **Debrid account** on
their own **Sources** tab. Nobody else sees the keys.

**Stream sources** are the addons searched for streams. Switch each on or off for the hub, a group or a person, and add another with
**+ Add a source by link**: paste its manifest link. A custom source is named by its manifest’s `name` (such as Pithos) and shows its manifest’s description, or its
host only when the manifest cannot be read. An addon with a setup page of its own shows **Configure**: change its setup on the page
that opens, then paste the new link it gives you in the field that appears, and the hub uses it from then on.

Each source that is on shows what it does for your hub. Its card fills from the left to its share of your hub’s plays, with the
number on the right (“38% of plays”), and the part no other source could have given you is shaded darker. The source that carries
the most comes first, and those switched off go last. Under its description, one line:

> Had streams on 264 of 412 lookups · played 38 · 9 only it had

**Had streams** counts the lookups, while it was on, where it offered at least one stream; **played** is the plays and downloads
whose stream came from it; **only it had** is those of them where no other source offered any stream for that title. When a source
failed on a lookup (AIOStreams says so in its answer), a line of its own says how often: “Failed on 3 lookups”. It counts everyone
in the hub together, and only you see it. A thin card means people rarely play what that source finds, and turning it off makes
every lookup a little quicker. AIOStreams keeps one copy of a file several sources found, so the credit goes to the source whose copy
it kept.

It covers the last 30 days. Plays have been counted since 25 December and lookups since the day your hub got this, so until 30 days
have passed the list says when each began, such as “Plays since 25 Dec · lookups since 28 Dec”.

Every 15 minutes the hub asks each source you added by link for The Shawshank Redemption, a film every general source has, the same
way an app asks. When a source stops answering, or answers with no streams where it had them before, twice in a row, its row says so
in one line, such as “Not finding streams since 2:10 AM”, followed by what the source itself says about it, when it says anything.
The same line goes under Needs a look on **Hub → Status**, and you get one notification. Once it works again the line goes by itself.
Only you see it, and the source’s link appears in none of it.

**Stream labels** (Standard, Full, Compact or your own) set how each stream shows in
the apps. Standard and
Compact lead with how soon a stream plays (⚡ at once) and its picture quality (🔥 for 4K, down to 💩 for below 720p). A SubSource
key adds SubSource’s subtitles beside those from OpenSubtitles.

Real-Debrid allows one IP address at a time, so people watching from different places can trip it. A proxy set in AIOStreams avoids
that.

## Limits

![A group’s daily limit: a share of the hub’s budget, said as hours of watching](images/limits.png)

**Content limits**, under **Playback**, are Kids (up to 10) or Teens (up to 14), for a person or a group. Rows, folders and search
then show only titles rated for that limit. Ratings are read from every country: the person’s country first, then the US, then
where the title is from. A title rated nowhere is let in under Teens and left out under Kids. Kids also get rows and folders made
for children. AIOMetadata’s own rows, such as its search and More like this, go by the US rating alone. When you limit someone, their
rows can look short for up to an hour while ratings are looked up.

**Daily limits**, in a person’s or a group’s Settings, are a share of the hub’s daily budget, from 5% to 100%. The share is shown as
watching time (“40% · about 4 hours of watching a day”). Past their limit, people can still browse, and each title says how long
until they can play again, at midnight UTC. Shares may add up to more than 100%: each person is measured against their own share,
and the budget caps the total. **Add 10% today** gives someone a tenth more, for today only, and reaches their apps within twenty
seconds.

**Pause playing**, in the same Settings, stops anything new from playing for a person or a group. They can still browse and search,
and anything already playing runs to its end.

<img src="images/today.png" width="640" alt="Today: about 310 of 20,000 requests used, by app and by person">

**Today**, under **Hub → Status**, shows what the hub has used today, by app and by person. Once enough of the day has gone by to
tell, a faint stretch on its bar shows where today will end if the rest of the day goes the way your hub’s days usually do. It knows
your hub’s evenings from the last week, so a quiet morning doesn’t look like a quiet day. If that is more than the budget, a line says
so: “At today’s pace, it runs out in about 5 hours.” That leaves time to raise the budget or ask someone to ease off.

At its foot is the **daily budget**: the most the hub may use in a day. Once the budget is reached, nothing new plays for anyone
until midnight UTC, and Needs a look offers Add 10% today for the whole hub. With no budget set there is no cap, and daily limits
can’t be set. A new hub starts at 20,000 requests a day; once you change it, or clear it for no budget, **Changed · reset** beside it
puts 20,000 back.

## Activity

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/activity.png">
  <source media="(prefers-color-scheme: light)" srcset="images/activity-light.png">
  <img src="images/activity.png" alt="Watching now: who is watching what, how far in, and on which device">
</picture>

**Activity** shows who is watching what right now, and what was watched before. Each entry says how far in, on which device,
roughly where, and which stream, with where it came from (“1080p · 12.4 GB · Torrentio”: the stream source that found it, or the
debrid service that served it when no source is known). Activity also lists:

- downloads
- plays an app never reported
- watchlist changes made in the apps

A paused player stays under Watching now while its app is still open. One that has gone quiet, like a phone locked with the player
paused, leaves it as soon as that person plays something else, and when the app says it stopped. Someone playing in two places at
once, say the TV and a laptop, shows as “watching on 2 screens”: a screen is one app on one device.

When people watch together, the play shows as a single entry, such as “Jonah +1”, and a tap on it lists everyone who was there. To
see only some people, use **Show** to pick groups or people. Pick one person, or press a name on an entry, to open that person’s own
Activity. This browser keeps what you picked last, so **Activity** opens on it next time; **Clear** goes back to everyone. Entries
are deleted once they are six months old.

From 26 Dec to the end of January, each person’s Activity also starts with their year in review, **Their 2026**, which only
they and you can see. From 26 Dec to 10 Jan its ten titles fill their first daily row, and on the evening of 26 Dec they get one
notification about it, if they turned notifications on. Someone without Trakt connected gets the time since they joined.

A person’s **Connect** tab has three parts. **Getting into the apps** is what they type into an app, including their app password, so
you can help them set one up, then their own Quick Connect block and the apps for each screen. **Their circles** come next,
each card with the devices signed in with its login and whether one is on them now, then their profile PIN. Last, **their sign-ins** lists every app signed in with
their own login, when it was last used and roughly where; those not used this week fold under one line. You can rename an app or sign
it out. If you open a device’s Quick Connect link in your browser, it
asks who the device is for and signs it in as them, never as you. It can start them in a circle they belong to, asking for
their profile PIN on the site when one is set.

**Circles** give a shared TV one login and a profile picker ([A TV the family
shares](first-day.md#a-tv-the-family-shares)). You manage every circle under **People**, and you alone can add someone to one
without an invitation. When you remove someone from the hub, the circle devices on them go back to the profile picker. A circle they
managed keeps its other managers; one you made stays yours, with only their role gone; one a member made passes to whoever has been in
it longest, who gets a notification, or goes if nobody is left. A person’s Connect lists each circle’s devices apart from their own apps,
with when each is or was on them; **Switch profile** there sends one on them to choosing who’s watching. The circle’s card shows you, and whoever
manages the circle, who each device is on now; **Switch profile** there sends one to choosing who’s watching the same way, and
**Sign out** signs a device out of the circle. You see whether someone has a profile PIN and can set, replace or remove it, but never see the PIN itself.
When wrong PINs have put their profile in a wait, their Connect says so beside the circle, and **Clear it** ends it. A
person’s display name is what others in their circles and watch sessions see, and what their apps show; you see it beside the
name you gave them.

What you see, and what you never see, is the same list your people read: [Who sees what](first-day.md#who-sees-what).

## Needs a look and notifications

![Needs a look with one entry: no backup downloaded in 7 days](images/needs-a-look.png)

**Needs a look** appears at the top of **People** and of **Hub → Status** only when there is something you can act on, such as:

- someone’s Trakt needs signing in to again
- MDBList refuses someone’s key
- someone’s apps have failed to sign in for half an hour
- an app stops sending someone’s progress
- a player left paused is using up requests
- someone has reached today’s limit
- someone left the hub
- the hub has reached its daily budget
- no backup has been downloaded in 7 days
- an old server still hasn’t removed the setups the hub left there
- a stream source you added by link stopped answering, or stopped finding streams

Each entry comes with what you can do about it.

Problems that put themselves right never go there, such as Trakt or MDBList not answering, or Trakt asking the hub to wait.
**Background work**, under **Hub → Status**, reports those instead. When all is well it shows a single summary (“All 20 jobs on time ·
last ran at 12:04”). Behind **Show jobs** is every job, with when it ran, when it runs next and how far it has got (“4 of 11 Homes”).

<img src="images/notifications.png" width="300" align="right" alt="The Notifications card on a phone, turned on, with the Recent list below it">

**Notifications**, under **Hub → Status**, are off until you turn them on, device by device, with nothing to install. On an iPhone or
iPad, add the hub to your Home Screen first and open it from there. A notification is titled **Switched Servers** when the hub acted
by itself, and **Needs a Look** when it needs you. Each one is sent once, and none says what anyone watches. **Also send them to
ntfy, Discord, Slack or another address** adds one more place to send them, confirmed with a six-digit code.

Below the card, **Recent** keeps every notification the hub sent you in the last 30 days, newest first, and says when one reached none
of your devices or your address.

Your people get their own notifications, about their own daily limit, their Trakt, their apps and their watch sessions. Each of them has
a Recent list of their own, which only they can read.

<br clear="right">

**Someone left?** People marks them Left. **Bring back** turns everything on again, with a new app password for their apps.
**Remove** deletes their plays, devices, settings and connected accounts. Nothing happens by itself either way.

## Backup and upkeep

- **Download a backup**, under **Hub → General**: the whole hub in one file, locked with a passphrase only you know. After 7 days
  without one, Needs a look reminds you. A new site can start from it, with everyone’s sync turned off.
- **Update** when there’s a new version: [Keep it up to date](setup.md#keep-it-up-to-date). Nobody has to sign in again.
- **Servers:** add a backup to each list, and the hub keeps everyone set up there, ready to take over.
  [Servers and failover](servers.md).
- **Name**, under **Hub → General**: what apps and Trakt call your hub. It’s the same for everyone, because apps read it before
  anyone signs in. It starts as AIOHub; once you give it a name of your own, **Changed · reset** beside it puts AIOHub back.
- **Avatar packs**, under **Hub → General**: the list of places the Picture sheet gets its avatars from, in order. Every hub starts
  with [the default gallery](https://aio-avatars.miraclx.workers.dev/), with DiceBear styles, Brand packs and Nuvio. **+ Add a pack source**
  takes any public https `packs.json` address, and the hub reads it there and then, saying how many packs it found. Each source shows the name its
  list gives itself, or its web address when it has none. Drag a source by its handle to change the order, or remove it. Once the
  list is yours, **Changed · reset** beside the heading takes it back to the default gallery alone. Each change saves at once. The Picture sheet shows every source’s packs together;
  when two sources have the same pack, the higher one’s is shown. If one can’t be read, the sheet says which and shows the rest.
  With no sources at all, people choose a picture by its link. No avatar artwork is stored by the hub.
- **Advanced**, under **Hub → General**, lists every person’s own setup on the servers and lets you open each one there, to change
  by hand anything the site doesn’t offer.
- **Refresh address**, under **Hub → Status**, is for apps that look for new rows only when told to, which today means Nuvio. Nuvio
  shows a new row only after someone presses **Refresh libraries**.
  [nuvio-library-refresh](https://github.com/miraclx/nuvio-library-refresh), a separate tool, presses it for them. Put its ping
  address here, and the hub calls it each time a change to a Home reaches the apps. It talks to Nuvio through an interface Nuvio
  hasn’t published, so read its notes before you use it. If people set it up for their own Nuvio accounts, put its page under **A page
  people can open to set this up**, and their **Connect** tab links there.
- **Your account** holds your hub code, your passkeys, your recovery codes, and every browser you’re signed in on. Lost your
  password? **Forgot your password?**, on the sign-in page, takes one recovery code and a new password. It also removes your passkeys
  and signs you out everywhere else.
- **Background work falling behind?** Turn on `RUN_EVERY_MINUTE` ([Settings](configuration.md)).
- **Closing the hub?** **Delete this hub**, on **Your account**, offers you a backup first.

---

**The exact rules:** [Features, exactly](dev/features.md#people-and-limits) (people, limits and the manager’s pages) and
[Cost and capacity](dev/limits.md#daily-limits-for-people) (the daily budget and limits).

Next: [Servers and failover](servers.md).
