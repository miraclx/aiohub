# Features

![The manager's People page](images/people.png)

## Each person

### Home

- **Their own rows.** Trending, popular and top rated rows, collections by streaming service (starting with what's on top there today) and by genre, and any
  list added by its link. Each row can be renamed, reordered or switched off.
- **Rows from their own watching.** A Watchlist, Recommended Movies and Recommended Shows, Recently Watched, Up Next
  (shows with a next episode out) and New for you (new episodes of shows they watch, and watchlist movies that are now
  out to stream). These work with whatever the person has. Without any account, the hub works them out from what they
  watched or downloaded here. Only the Watchlist needs an account, Trakt or MDBList. A download counts as interest, never
  as watched: nothing downloaded is marked watched or sent to Trakt or MDBList.
- **Recommended uses both.** The hub works out its own Recommended Movies and Shows once a day from what the person
  watched or downloaded, putting first what more of their latest titles point to. With Trakt connected, Trakt's
  recommendations are mixed in: titles both suggest come first, then one from each in turn. Anything the hub knows they
  watched, downloaded or saved is left out of Trakt's, so what they watch here counts even with Trakt sync off.
- **For you and Right now rows.** Places on Home the hub fills once a day for each person. For you comes from what they
  watch: because you watched (or downloaded), more films from a series, a show to pick back up, more from a director, their
  genres, something different. Right now comes from what's going on: the earlier films before a big release, a seasonal set,
  films new to stream in their country, a Top 10 from any streaming service charted there, and, once a manager asks, someone
  remembered or in the news. Each row takes the next kind in its order with something today; a For you row with nothing of
  the person's own takes Right now's next. Under a content limit every kind can be picked, showing only titles rated for it.
  Each pick says why it was made. A person can keep a pick, swap it for one of the day's other options, or ask never
  to be picked for from a title again.
  Recommended and Because-you-watched rows show a different part of their first page four times a day; nothing is removed.
- **Their lists.** Their own lists and the lists they liked, from Trakt and MDBList together, as rows with a tile per
  list.
- **Lists shared with the hub.** A person can share any of their own Trakt lists, and any list they liked on Trakt,
  with everyone in their hub: one line on the Trakt card of their Accounts page, "Shared with the hub", with a switch per
  list behind Change. Everyone else gets one row for that person, "Shared by Ada", with a wide tile for each list, off
  until they switch it on (a manager can switch it on for the people they manage). The hub reads the lists with the
  sharer's Trakt, so they work for people without Trakt and for private lists; each viewer's content limit still
  applies. A list shared later is a new tile, one unshared goes, and with nothing shared the row goes. Lists also go
  when the sharer disconnects Trakt, deletes a list or makes it private, or leaves the hub. MDBList lists can't be
  shared yet.
- **Search that understands what was typed.** In the apps' own search, the hub reads the words with TMDB: a title, even
  misspelt, or with its year; a theme ("zombie films", "korean thrillers", "90s", "like Arrival"); a person; a company,
  network or streaming service. It lists the titles that fit, as the person's own AIOMetadata shows them (their posters,
  their watched ticks), within their content limit and "Hide unreleased titles" (a title named exactly as typed is listed
  even before it is out). When the hub finds nothing that fits, their AIOMetadata's own search answers, as before; the same
  words always get the same answer, page after page. The hub never writes the words down or logs them: they are kept in
  memory for ten minutes, so asking again searches nothing.

### Trakt and MDBList

Both are services that keep a record of what you watch, plus watchlists and lists. A person can connect either, both
or neither.

Why connect one: it knows what you watched everywhere, not only here, so rows and recommendations start out right. It
also keeps your history in a place of your own, whatever happens to the hub.

- **Connect** only reads. It fills the person's rows and sends nothing.
- **Sync** is three switches, each off until the person turns it on:
  - **Trakt sync:** what you do in your apps reaches Trakt.
  - **MDBList sync:** what you do in your apps reaches MDBList, starting with what you watched and saved before.
  - **Sync my watchlist too:** the one extra, since it writes into the person's own setup. People who had
    the older Watchlist switch on have this on.

  Turning a sync on also brings in their whole history once, in the background: every place they have connected ends up
  with everything they watched in any of them. Their page shows how far it has got. It only ever adds.

What a person can rely on:

- Watch, mark watched or unwatched, add to or take off your watchlist, drop or un-drop a show, or clear something from
  Continue Watching in any app: Trakt and MDBList both get it (each while its sync is on).
- What you watch elsewhere and record on Trakt shows as watched in your apps within about 20 minutes while you're using them,
  and within about an hour otherwise.
- With the watchlist option on, what you add to your Trakt watchlist appears in your apps.

Not synced, on purpose: changes made directly on Trakt's own site stay there, apart from new watches and, if you turned it
on, your Trakt watchlist. Finding removals would mean reading whole histories again and again, which is costly, and one
short read would look like a mass un-watching. (With MDBList sync on, the apps read MDBList directly, so what changes there
shows in the apps.) [Privacy](../PRIVACY.md) has every detail of what is read and sent.

### Signing in

- **Phones and laptops:** the hub address, their name and an app password, all shown on their Devices page.
- **TVs:** Quick Connect, the Jellyfin way to sign in without typing on a remote. The TV shows a six-digit code and
  they approve it from their page.
- **In a browser:** a link on their Devices page opens a web player.
- **On the site:** their name and password, or a passkey (fingerprint, face or screen lock).

### Playback

Quality (Data saver, Balanced or Best), a size limit, audio languages, subtitles, skipping intros and credits where a
title has them marked, and hiding what they have already watched.

Films get a skip-credits button from IntroDB when their AIOMetadata has no markers for them. Their own server's markers
always win, and shows are left to it.

The first version an app offers is meant to be the right file, so auto-play can stay on. Versions that are probably
another title go below the rest, never out of the list: a length far from the title's running time, a year in the name
from another time, another episode's title in the name, two episodes in one file, a sample, another show's longer name
that holds this one's ("Home Before Dark" for Dark, one TMDB search a show, kept), or every version AIOStreams read
another show's name from when the measured ones are all the wrong length. A length is not held against another cut of a
film, an extended episode, or an episode whose stated running time no version fits while its own versions agree. Then
the first version is one the person can follow: when it names its audio and none of it is in their languages, and it
has no subtitle in theirs, the next one ready to play the same way that they can follow takes its place. A file that
holds two episodes says so at the end of its first line ("Episodes 7 and 8") in every ready-made label.

### Devices

Every signed-in app is listed with its name, when it was last seen and roughly where. Any of them can be renamed or
signed out.

## The manager

![Activity: who is watching what, and which parts were played](images/activity.png)

- **Invites.** Add a person, then send them a link or let them scan a code. They choose their own password. To set a page up for someone yourself, open the link and choose the password.
- **Groups.** Put people in groups such as Family or Friends. Settings and Home rows flow from the hub to a group to a
  person, and each level can change anything for itself.
- **Content limits.** Set a person or a group to Kids or Teens. Their rows then show only titles with a rating that
  fits, and Kids get rows and folders made for children. The manager decides whether a person may change their own
  limit.
- **Activity.** Who is watching what right now, and what was watched before: how far in, which parts were played, on
  which device and from roughly where. Titles saved to a device show as downloaded, as stopped partway ("download
  stopped at about 40%"), or as started when the hub can't see the end. Titles added to or taken off a watchlist in an
  app have a line of their own, and so do shows dropped or un-dropped and titles cleared from Continue Watching there.
  Each person's week is on their own Activity, and in brief under their name on People.
- **Debrid accounts.** The hub can hold several, and each group or person uses the one you pick for them.
- **Control.** Pause playing for a person or a whole group (they can still browse; a title offers one version, "Not
  playing right now. Try again later.", which plays a short clip saying so), give a person, a group or the hub a daily
  limit of requests (past it, a title offers "Today's limit is reached. Back at 1:00 AM." until midnight UTC, in local
  time; see [Cost and limits](limits.md#daily-limits-for-people)), sign a device out, reset a forgotten
  password, and choose how stream names are labelled in the apps.
- **Needs a look.** On top of People and under Background work, only when there is something to do: whose sync isn't going
  through, whose profile no app can sign in to yet, and any player left paused that has used 1,000 requests or more and goes
  on, by device. Each line opens the page where it is put right. A server having trouble has a line of its own on People.
- **Background work.** Under Hub, General: how it all stands, anyone whose sync needs a look, whose history is being
  brought in, and every job the hub runs by itself in three groups, when each last ran and when it runs next.
- **A safe account.** Passkeys (sign in with a fingerprint or face) and one-time recovery codes for the manager.

### A call when Home changes

Optional, under Hub, General. Enter a web address, and the hub sends it one empty request after a Home change has
reached the apps, at most once every five minutes. It is there for apps that only look for new rows when told to.
Beside it you can put a page people can open to set the same thing up themselves; it shows as a link on their Devices
page.
