# Privacy

AIOHub is a small site that sets up Jellyfin player apps for a household or a group of friends. Whoever runs a hub runs their own copy; this page describes what any copy keeps and why.

## What a hub keeps

- **Sign-in:** the manager's username, a hashed password and any passkeys, and the same for each person who has joined: a hashed password and any passkeys. A passkey kept here is a device name and the public half of a key. The fingerprint, face or screen lock itself never leaves the device. Sessions expire.
- **People and groups:** the names the manager gives them and their Home and playback settings.
- **Devices:** the name and app of each signed-in player, when it was last seen, and the rough place (city, country, network name) the request came from, so a manager can spot a device they don't know.
- **What's watched:** for each person, the titles played in their apps, each time they watch: how far in, which parts were played and how often they were paused, on which device and from roughly where. Managers see this on the hub's Activity page. When an app saves a title to a device to watch later, the hub notes which title, on which device and when, how far into the file the app asked to read and the file's size as the app was told it, and shows it there as downloaded, started or stopped partway (a player only getting a title ready to play, or carrying on from the middle, reads too little of the file to count). When an app adds a film or a show to their watchlist or takes one off, drops or un-drops a show, or clears something from Continue Watching, the hub notes which title, on which device, from roughly where and when, and shows it there too, whatever their sync switches; an add (or a drop) taken back within ten minutes shows neither. These notes go after half a year, or when the person is removed. A download counts as interest for that person's own Recommended, New for you and For you rows; it is never counted as watched and is never sent to Trakt or MDBList. A tick they take back in an app is deleted from Activity; if they had really played the title, the play stays and a line says it was marked unwatched, on which device and when.
- **Up Next and New for you:** for a person who has either row on, the hub keeps which of the shows they watch here or on their MDBList, and of the titles on their MDBList watchlist, have something new out. With Trakt connected those rows are Trakt's own, and the hub keeps this only for what Trakt does not know of (a show watched here while Trakt sync was off, one only their MDBList has, or one they downloaded here); for someone with Trakt sync on and no MDBList key it keeps nothing. To find out it asks TMDB about each title by its id, with the hub's TMDB key, never about the person.
- **For you:** each person's picks for the day and the day's other options, with the title each came from and when it was watched, downloaded or saved, and any titles they asked never to be picked from again. Managers see these on that person's Home.
- **Request counts:** how many requests each kind of app made to the hub each day, estimated from one in twenty, so the manager can be warned on a busy day; and how many each person's apps made each day, for the daily limit a manager can set (counted one by one under a small limit, else estimated the same way). Counts only, never what was asked for or watched. The manager sees who is past their limit, and today's counts by app and by person under Background work. Kept eight days; a person's go when they are removed.
- **Subtitle counts:** when an app asks to play something, whether any subtitles came from a subtitle source, whether one came back as failed, and whether the file's own subtitles name their language, counted by person and hour. Counts only, never the title or the subtitles. Kept 90 days; a person's go when they are removed.
- **Connected accounts:** a person's Trakt sign-in and MDBList key, encrypted before they are stored. Nobody else in the hub can see or use them. The one exception is a list the person chooses to share with the hub (below): the hub reads that list with their sign-in for the others, and the others see only the list's name, the person's name and its titles.

## Trakt

Connecting an account and syncing with it are two things. Connect means the hub reads from the account, to fill the person's rows; it never writes to it. Sync is what writes, and each kind of sync has its own switch on that account's card, off until it is turned on. There are three: Trakt sync and MDBList sync, each so that what they do in their apps reaches that account, and "Sync my watchlist too", the one that writes saved titles into their own setup.

When a person connects Trakt, the hub only reads: their history, watchlist, lists and recommendations, their calendar of new episodes and releases, and the shows they dropped or hid, to fill their rows and to pick For you rows for them. Connecting writes nothing to Trakt.

A person can share their own Trakt lists, and lists they liked on Trakt, with everyone in their hub, from their own Accounts page, and stop sharing them there. Nobody else can share it for them, the hub's manager included. While a list is shared, the hub reads it with their Trakt sign-in to fill the "Shared by" row for anyone in the same hub who adds it. Those people see the sharer's name, each list's name and picture, and the titles on it, nothing else. People in other hubs never see it. A list stops being shared when they turn it off, disconnect Trakt, delete it or make it private on Trakt, or leave the hub.

While their sync is off, nothing they do in their apps is sent to Trakt (no play, tick, un-tick, watchlist change, drop or cleared spot), nothing is removed from Trakt, and nothing they watched elsewhere is brought back. Anything that was still waiting to be sent when they turned it off is dropped.

While their sync is on, the hub:

- adds to their Trakt history what they watch in their apps, as it plays, with where they paused. Trakt shows them as watching from the moment something starts. Something opened and closed again within a couple of minutes is never counted as watched: it ends on Trakt as paused, at the spot it had here before if there was one;
- brings back what they watch in other Trakt apps: plays and paused spots missing on either side are added, a paused spot gives way to a later one from Trakt, and nothing is removed. Coming from Trakt, that covers what they watched there in the last 14 days and everything after;
- brings in their whole history once, as they turn sync on: every film and episode Trakt has as watched that their own setup (or, with MDBList sync on, their MDBList) lacks is added there, with the date Trakt has for it, a little at a time in the background. It reads Trakt's list of what they watched for this, once. What they watched here goes to Trakt the same way only if they agreed to send what they watched before turning sync on. It only adds: nothing is removed or unwatched anywhere, and a title is added once however often it was watched;
- adds what they watched here before turning sync on only if they ask for it. Their page offers it once, with the list to look at first; if they say not now, those plays are not offered again;
- takes a tick on a whole season or show in an app as each of its episodes ticked, up to 60 at a time;
- adds a title to their Trakt watchlist when they add it to their watchlist in an app (the heart or Save button), and removes it when they take it off there. Only films and shows: apps can also heart a season or an episode, which their own setup ignores, and so does the hub. This is the only time the hub removes anything from their Trakt watchlist: never on its own, and never when a switch is turned off, Trakt is disconnected or the person is removed;
- adds a show to their dropped shows on Trakt when they drop it in an app (dropping one of its episodes or seasons drops the show), and takes it off when they un-drop it there, but only a show the hub itself dropped for them: a show they dropped on Trakt's own site stays dropped. A film dropped in an app sends nothing. Watching a dropped show's episode does not un-drop it on Trakt;
- drops in their apps a show they drop on Trakt's own site (or another Trakt app), within about 20 minutes, through their own setup (which, with MDBList sync on, passes it on to their MDBList too). It reads their dropped shows on Trakt only when Trakt says they changed. Only shows dropped after it first looked, never one the hub itself dropped there for them, a few at a time. A show un-dropped on Trakt stays dropped in their apps. Each one is listed under What was synced;
- with MDBList sync on too, adds to Trakt the titles they save to their MDBList watchlist and the shows they drop there outside their apps (on MDBList's own site, or another app that uses MDBList). It asks MDBList about once an hour whether either changed, and reads them only if so. Only what changed after it first looked goes, once; nothing from before then, nothing the hub or their apps did themselves, and no batch of more than 100 at once, such as an import. A title taken off their MDBList watchlist, or a show un-dropped or put on hold there, changes nothing on Trakt. Each one sent is listed under What was synced, and a show dropped this way can be un-dropped on Trakt from an app like one dropped there. It keeps only when it last looked;
- removes the paused spot of a film or an episode from their Trakt playback progress when they clear it from Continue Watching in an app. It reads their paused spots of that kind to find it, and removes only that one;
- removes a title's plays from their Trakt history when they mark it unwatched in an app. Trakt removes every play of that film or episode, not only the latest. There is one exception: when what they take back is a tick they made here that the hub sent to Trakt, the hub reads their Trakt history around that moment, finds the one play the tick added and removes only that, so a play Trakt had from before stays. If Trakt does not answer that read, the hub tries again like any other write, for up to a week, and drops it if they turn Trakt sync off. If Trakt has no such play, it removes nothing and says so on their page. A whole season or show marked unwatched is each of its episodes, up to 60 at a time; over that, nothing is sent. This is the only time the hub removes a play from Trakt: never on its own, and never when sync is turned off, Trakt is disconnected or the person is removed.

Something they mark unwatched in an app stays unwatched on their own setup, sync on or off: the hub notes the title and when, and never adds back plays of it from before then that Trakt or MDBList still list. If they watch it again, it syncs as usual.

Changes made directly on Trakt's own site stay there, apart from new watches, shows dropped (above) and, if they turned it on, their Trakt watchlist: a title unwatched there stays watched on their own setup, and a show un-dropped or a paused spot removed there does not reach their apps. Finding removals would mean reading whole histories again and again, and one short read would look like a mass un-watching. Each of these is sent only for something they did in an app, once their own setup took it (or, for saves and drops, on MDBList, as above), and only while Trakt sync is on. Ratings are never sent.

### Sync my watchlist too

One switch, for someone with Trakt connected and a setup of their own, off until it is turned on. People who had the older Watchlist switch on have this on. It is the only part of syncing that writes saved titles into their own setup. Saving a title is the heart or Save button in the apps.

What they save or un-save in their apps reaches Trakt with Trakt sync on (above) and MDBList with MDBList sync on (below), whatever this switch says. This switch is the other way:

- What is added. A title on their Trakt watchlist shows as saved on their own setup.
- What is removed. A title that leaves their Trakt watchlist stops showing as saved on their own setup, but only if the hub itself saw that title on the watchlist before. A saved title that was never on their Trakt watchlist is never touched.
- Titles they had already saved. With Trakt sync on too, the hub counts the saved titles on their own setup that their Trakt watchlist lacks and offers once, on their own page, to add them. Nothing is added unless they ask; if they say not now, those titles are not offered again.
- With MDBList sync on, their own setup passes each title the hub saves or un-saves there on to their MDBList watchlist too. The hub itself writes saved titles to MDBList at one moment only: as MDBList sync is turned on (below).

The hub keeps a note of each title it saved, passed on or saw on the watchlist, and of each show it dropped for them on Trakt, which is how it tells these apart; the notes go when Trakt is disconnected.

### Whose accounts and switches they are

A person connects their own accounts and sets their own switches, from their own page. Once they have joined (they have their own sign-in to the hub's site), all of it is theirs alone. Their manager sees whether Trakt and MDBList are connected, as whom, and whether each of the three switches is on, and can change none of it: a manager cannot connect, disconnect or reconnect their Trakt, save or remove their MDBList key, or turn any switch on or off. A manager can still remove the person from the hub, which deletes the hub's copies of their connections and sends nothing to any account.

For someone who has not joined, the manager can connect and disconnect accounts with them, and turn MDBList sync and "Sync my watchlist too" on or off for them; Trakt sync stays off until they join and turn it on themselves. Only the person sees the offers on their card and the list of what was synced.

It never posts comments or ratings, never touches other people's accounts, and never shares the sign-in with anyone else. Disconnecting Trakt deletes the stored sign-in; it can also be revoked any time at trakt.tv under Settings, Connected apps. The hub keeps which Trakt account it was and when it was first connected, and nothing else of it, so that connecting the same account again does not offer to send what Trakt was already told; that goes when the person is removed.

Trakt sync is the person's own choice, made on their own page. They are asked once, right after they sign in to Trakt themselves; it stays off until they turn it on, and a manager can never turn it on for them. The hub keeps a record of each play it synced (its title, where it was added and when) and of each title it removed from Trakt, so that nothing is sent twice and a play they delete stays deleted. Only they can see that list, on their own page; it goes when they are removed from the hub.

## MDBList

MDBList works the same way: connecting it only reads, and its Sync switch is off until it is turned on, by the person, or by their manager while the person has not joined.

Connecting saves the person's own MDBList key, which reads their watchlist, their own lists and the lists they liked for their rows. It also reads what they watched on MDBList, with or without Trakt connected and whether their MDBList sync is on or off: for Recently Watched, Recommended, For you and Up Next, and so that New for you leaves out what they already watched. That writes nothing to MDBList. Their lists are only ever read with their own key, never the hub's shared one.

While their MDBList sync is on, what they do in their apps is written to their MDBList by their own AIOMetadata setup (what they play, tick or un-tick, pause, save to or take off their watchlist, drop or un-drop, or clear from Continue Watching), what their MDBList has is what their apps show as watched and saved, and, with Trakt sync on too, plays and paused spots from their Trakt are added to it, and what they save or drop on MDBList's own site is added to their Trakt (above). Turning it on first adds what they watched here that their MDBList lacks, and the titles saved on their own setup to their MDBList watchlist, because their apps show one or the other as saved, never both; then, with Trakt sync on, what their Trakt has that their MDBList lacks, a little at a time in the background; once a day the hub adds anything that still never got there. Turning it off first copies back what only their MDBList has, titles on their MDBList watchlist included (those their content limit allows), so nothing is lost; nothing is taken off either side (with Trakt sync on, their own setup is then checked against their Trakt too, and what it lacks is added); after that nothing they watch is sent to MDBList and nothing comes back. When the hub moves to another AIOMetadata server, their new setup is given back what they watched, from what the hub kept of their watching here and, with Trakt sync on, from Trakt. The hub keeps a count of how far each of these has got, shown on their page and, as a count, to their manager.

Removing the key stops all of it; nothing in their MDBList account is removed.

## The address called when Home changes

A manager can enter one web address under Hub, General. After a Home change has reached the apps, the hub sends that address one empty request, at most once every five minutes. The request has no content and says nothing about the hub or anyone in it: no names, no titles, no ids, no sign-in. It goes only to the address the manager entered, and nowhere if none is set. As with any request the site makes, the receiving server can see that it came from Cloudflare, and Cloudflare adds a header naming the domain the site runs on.

The address is encrypted before it is stored, like a key. Only the manager is shown it, on that same page, where they can change or remove it; nobody else in the hub is, and it is never written to logs.

Beside it the manager can enter a second address: a page people can open to set the same thing up for themselves. It is stored the same way. It is a link meant for the hub's own people, so everyone signed in to the hub is sent it, and it shows on their Devices page beside an app it helps with. Nobody who is not signed in to the hub is shown it, and the hub never calls it. The hub keeps when it last called the address and whether that worked.

## Where it lives

Everything is stored with Cloudflare (Workers and D1), which hosts the site. Title details and artwork come from TMDB and the hub's AIOMetadata, which are asked about titles, never about people.

When a film has no skip markers from your AIOMetadata, the hub asks IntroDB for them by the film's id. Nothing about who is watching is sent.

Cloudflare also keeps a log of the requests a copy receives. It holds the address each player app called, which includes what people search for in their apps. Some player apps put their sign-in in that address too, so it appears in the log. For each request from a signed-in person's app, the hub adds one line saying which person it came from, by their id within the hub (such as `ada`) and nothing else: never a password, sign-in, key or device. The log is kept for three days (seven on Cloudflare's paid Workers plan). Whoever runs that copy can read it in their Cloudflare account, and nobody else can.

Whoever runs a copy can keep less of it, or none. In `wrangler.jsonc`, set `"observability": {"enabled": false}` to keep no log at all, or add `"head_sampling_rate": 0.1` inside `observability` to keep one request in ten (any number from 0 to 1), then deploy again. Cloudflare explains these settings at https://developers.cloudflare.com/workers/observability/logs/workers-logs/.

No ads, no analytics, nothing sold or shared.

## Removing your data

Removing a person from a hub deletes their plays, devices, settings and connected accounts. Ask your hub's manager, or open an issue at https://github.com/miraclx/aiohub/issues.
