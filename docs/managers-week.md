# A manager’s week

A week of running a hub, from adding someone on Monday to the backup on Sunday. For whoever runs the hub.

![People: everyone in the hub, by group, with where each of them stands](images/people.png)

You run a hub for two groups: Family, with Ada, Ben and Chi, and Friends, with Dev. The site has three places you’ll use all week:
**People**, **Activity** and **Hub**. Hub has five tabs: Home, Playback and Sources for what everyone starts with, Status for how it
all stands, and General for the hub’s own settings.

## Adding someone

Monday. Eve is joining Friends.

On People, everyone is listed by group, with where each person stands in plain words: “Hasn’t joined yet”, “Watched today · 6 h this
week”, “Past today’s limit” or “Left”, and a green dot while they’re watching. You press **Add someone to Friends** and type Eve’s
name. **Start from** gives the group’s Home and playback, or a copy of someone’s setup: their Home, playback and permissions, never
their accounts, devices or history. Then **Add and get link**.

![Eve’s Invite card on a phone: their link, and a code to scan](images/invite.png)

Eve’s page opens on its Settings, with their Invite card on top: a link, and a code to scan. Send either. They open it, choose a
password only they know, and from there [Your first day](first-day.md) is theirs.

Under **Eve can**, choose what they may change themselves: Arrange their Home, Add their own rows, Change playback, and Change
their content limit. Their name is yours to set. They see it but can’t change it, because it is their sign-in name in their apps too.

Groups work the same way. **+ New group** on People adds one, and **Make a copy**, in a group’s or a person’s Settings, makes a new
one with the same setup. Moving someone to another group keeps their own changes and follows the new group for the rest. A hub has
no set number of people.

- *If the page is for a child or a shared TV,* press Open link on the Invite card and choose the password yourself.
- *If a link went somewhere it shouldn’t,* press New link. The old one stops working at once, and their password and sign-ins stay.
- *If someone forgets their password,* press Reset under Forgotten password in their Settings. They get a new invite link to choose a
  new password with, the old link stops working, and their apps stay signed in.
- *If you open someone’s link yourself after they’ve joined,* it asks for their password, even in your browser. Their page is theirs,
  and once they’ve joined only they connect their Trakt or MDBList and turn sync on.

## Shaping Homes

Tuesday. Family wants a film night row.

![A person’s Home on the site: every row in order, each with its posters](images/home.png)

A Home has three levels: the hub’s, a group’s and a person’s. Each part follows the level above until it is changed: a row’s switch,
name, place and Shuffle, and each folder. A row’s line says whose it follows (“Everyone”, or the group’s name), or “Changed · reset”
once it was changed here, and reset makes it follow again. A change above reaches every Home that hasn’t changed that part, and never
one that has. “Reset to the hub’s Home”, “Reset to Family’s Home” and “Back to the starting Home” put a whole Home back, after asking.

- **Drag** a row to place it. Only that row moves; the rest keep the order above.
- **Switch** a row off and it stays in its place, greyed, ready to be planned before it’s on.
- **Add row** offers ready-made rows (film series, studios, seasons and more, marked “Because you watched or saved” when they hold
  something the person watched or saved), a list from MDBList, Trakt or Letterboxd by its link, lists people shared with the hub
  (“Shared by Ada”), and another daily row, beyond the five a new Home has. A row you added says “Added · remove”, with Undo in case.
- **Folders** on Services, Genres and list rows can be hidden, renamed or moved, for that Home.
- **Shuffle**, in a row’s sheet: a row the hub makes takes a new order each day, different for each person.
- **Kinds of pick**, under the rows, ranks what the daily rows may hold. Higher wins more often; a kind can be switched off.
  Someone in the news starts off. A change here, or a new daily row, is picked within minutes, and the row says when it’s ready.

Continue Watching, Next Up and Upcoming come first in every app and can’t be moved. On a person’s Home, that entry opens their three
shelves as their apps have them, read from their server only when opened.

- *If an app keeps its own copy of the rows,* as Nuvio does, new rows show after it refreshes its libraries. A refresh address helps:
  see [Once a week](#once-a-week).
- *If a row has nothing in it* for someone, it is left out of their apps until it does, rather than showing empty.
- *If someone has only Arrange their Home,* they switch rows on and off and reorder them, but can’t add.

## Playback and sources

Wednesday. Chi wants subtitles on everything, and Friends should use their own debrid account.

![Hub, Playback: quality, audio and subtitles](images/playback.png)

**Playback** is set for the hub, a group or a person, the same way as Home: each setting follows the level above until changed.

- **Quality:** Data saver, Balanced or Best, with Largest file, Instant streams first and How long to look.
- **Audio:** Original language (the default), My language, or The file’s default, with the person’s audio languages.
- **Subtitles:** When the audio isn’t in your language (the default), Always, Only forced lines, Never, or As the file says, with
  their subtitle languages.
- **Watched titles:** left out of suggestions, left out everywhere, or shown everywhere.
- Hide episode spoilers, Hide unreleased titles, and Posters with ratings or an age rating.
- **Skip buttons** for intros, recaps and credits: one switch for the whole hub, on the hub’s Playback.

**Sources** holds the debrid accounts. The hub can keep several, and each group or person uses the one picked for them; nobody else
sees the keys. Stream labels (Standard, Full, Compact or your own) say how each version shows in the apps. A SubSource key, under
Subtitles, adds SubSource’s subtitles beside OpenSubtitles’ for everyone.

- *If you use Real-Debrid,* it allows one IP at a time, so people watching from different places can trip it. A proxy set in
  AIOStreams avoids that.
- *If someone’s app keeps an audio or subtitle choice of its own,* the site’s choice may not reach it: see [Your apps](apps.md).

## Limits

Thursday. Chi gets a Teens limit, and Ben a daily limit.

![A group’s Settings: the daily limit, said as hours of watching](images/limits.png)

**Content limits**, under Playback, are Kids or Teens, for a person or a group. Rows, folders and search then show only titles rated
for it, and Kids get rows and folders made for children. Every country’s ratings are read by age: Kids means up to 10, and Teens up
to 14. A title is judged by the first rating found along a chain: the person’s own country, then the US, then where the title is
from. Rated nowhere, Teens lets it in and Kids leaves it out. Rows AIOMetadata makes itself, such as its search and More like this,
go by the US rating alone.

**Daily limits**, in a person’s or a group’s Settings, are a share of the hub’s daily budget, said as watching time: “40% · about 4
hours of watching a day”. Past it, browsing still works, and each title says when plays start again. The day starts again at
midnight UTC, always said as how long until then.

**Add 10% today** gives someone a tenth of their limit more, for today only. It is beside anyone who reached their limit under Needs
a look, and beside anyone near it under Today. It reaches their apps within twenty seconds.

**Pause playing**, in the same Settings, stops anything new from playing for a person or a group. They can still browse and search,
and something already playing runs to its end.

![Hub, Status, Today: what the hub has used today, by person and by app](images/today.png)

**Today**, under Hub, Status, says what the hub has used today, by person and by app. At its foot is the hub’s **daily budget**: the
most the hub uses in a day. Once it is reached, nothing new plays for anyone until the day starts again, and Needs a look offers Add
10% today for the hub. With no budget there is no cap, and daily limits can’t be set.

- *If a newly limited person’s rows look short,* their titles’ ratings are still being looked up. That takes under an hour on a
  quiet day, and half a day at most.
- *If daily limits add up to more than 100%,* that’s on purpose: each person is measured against their own share, and the budget
  holds the total.

## Seeing what’s watched

Friday. You open Activity.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/activity.png">
  <source media="(prefers-color-scheme: light)" srcset="images/activity-light.png">
  <img src="images/activity.png" alt="Activity: who is watching what now, and what was watched before">
</picture>

**Activity** shows who is watching what right now, and what was watched before: how far in, and on which device. The ⋯ at the end of
a line shows roughly where, and which version played (“1080p · 12.4 GB”). It also lists downloads (“download stopped at about 40%”),
plays an app never sent progress for (“watched about 37 min”), and watchlist changes made in the apps. A watch session is one line
on everyone’s: “Ada +1”. Show picks any groups and people; a name opens that person’s own Activity, which starts on their week.

A title counts as watched from 80% of the way through, the same as Trakt and MDBList. Activity opens on the last week, and older weeks
load as you scroll. Notes go after half a year.

A person’s **Devices** tab lists every app signed in as them, when it was last seen and roughly where. Rename one or sign it out.
Above the list is what they type into an app, their app password included, so you can help them set one up. Sign out everywhere
signs every app out and replaces their app password.

- *If you wonder what else you can see,* [Who sees what](first-day.md#who-sees-what) is the list your people read. You never see
  where someone is signed in to the site, only on how many devices their notifications are on.

## When something needs you

Saturday morning. Your phone shows a line from the hub.

![Needs a look on People: one line, with what you can do about it](images/needs-a-look.png)

**Needs a look** sits on top of People and of Hub, Status, and only when there is something you can act on: Trakt to sign in to again,
MDBList refusing someone’s key, a profile no app can sign in to, someone’s apps failing to sign in for half an hour, a player left
paused that is using up requests, someone who reached today’s limit, someone who left, and the hub at its daily budget. The hub’s
own lines are there too: no backup in 7 days, old setups a server hasn’t removed, Trakt refusing the hub’s Trakt app. Each line has
what you can do about it beside it, or takes you there.

Things that put themselves right never go there: Trakt or MDBList not answering, or Trakt asking the hub to wait. **Background
work**, under Hub, Status, says those. It is one line while all is well (“All 20 jobs on time · last ran at 12:04”), and behind Show
jobs, every job the hub runs by itself, when it ran, when it runs next, and how far it is (“4 of 11 Homes”).

![The Notifications card on a phone, turned on](images/notifications.png)

**Notifications**, under Hub, Status, are off until you turn them on. **Turn on notifications** on each device you want them on;
there is nothing to install. On an iPhone or iPad, add the hub to your Home Screen first and open it from there. Lines come titled
**Switched Servers** when the hub acted by itself, and **Needs a Look** when it needs you. Each is sent once, not again while it
stays, and none says what anyone watches. **Also send them to ntfy, Discord, Slack or another address** adds one more place: the hub sends a
six-digit code there, and you type it back.

The people in your hub get their own notifications, about their own daily limit, Trakt, their apps and their watch sessions. On
their Settings you see only on how many devices they’re on.

- *If someone left the hub,* People marks them Left, and Needs a look says “Ada left the hub.” **Bring back** turns everything on
  again, and their apps sign in with a new app password. **Remove** deletes their plays, devices, settings and connected accounts.
  Nothing happens by itself either way.
- *If Background work says it is falling behind,* turn on `RUN_EVERY_MINUTE` ([Settings](configuration.md)).

## Once a week

Sunday. Ten minutes of looking after the hub.

![The Backup card under Hub, General](images/backup.png)

- **Download a backup**, under Hub, General: the whole hub in one file, locked with a passphrase only you know. The card says when
  you last did, and after 7 days without one Needs a look reminds you. A new copy of the site can start from it, with every sync off.
- **Update** when there is a new version: [Keep it up to date](setup.md#keep-it-up-to-date).
- **Advanced**, under Hub, General, lists every person’s own setup on the servers with its way in, for when you need to look at one by
  hand. Each person sees only their own.
- **Refresh address**, under Hub, Status: for apps that only look for new rows when told, an address the hub calls each time a Home
  change reaches the apps. Call it now tries it. If the refresher is something people sign up to themselves, put its page under
  **A page people can open to set this up**: the Devices tab of anyone whose app needs it then links there, as “Set up automatic
  refresh”.
- **Your account**: your passkeys, your recovery codes, and every browser you’re signed in on, each with its own Sign out.

- *If a server had trouble this week,* [When a server fails](server-fails.md) says what the hub did and what’s left to you.
- *If you want to close the hub,* Delete this hub, on Your account, offers a backup first.
