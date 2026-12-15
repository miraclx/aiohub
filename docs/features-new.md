# Everything AIOHub does

Every feature in one line, in the order of the stories. Each links to the moment that explains it. Under each group, a link goes to
its exact behaviour, for when you need every detail.

## Homes and rows

- **A Home of their own.** Rows to rename, reorder, switch off, shuffle or add, and folders to rename, reorder or hide.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Kept as its changes: changed or following.** A person’s Home follows their group’s, and a group’s the hub’s. Each part follows
  until it is changed, then says "Changed · reset". → [Shaping Homes](managers-week.md#shaping-homes)
- **Every row in its place, on or off.** A row switched off stays where it is, greyed. Add row offers only rows a Home doesn’t have.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Each row pictured as it is in the apps:** posters for a row of titles, stacked tiles for a row of folders.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Continue Watching, Next Up and Upcoming, seen.** First in every app. On the site, a person’s Home opens their three shelves.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Opens at once.** Apps get the last copy of a Home while a fresh one is made behind it.
  → [Home is already there](evening.md#home-is-already-there)
- **There while AIOMetadata is down.** The last copy of each Home stands in, up to three days old.
  → [Your two lists](server-fails.md#your-two-lists)
- **Titles opened lately open while AIOMetadata is down,** with Continue Watching and Next Up.
  → [Your two lists](server-fails.md#your-two-lists)
- **Their own rows.** Recently Watched, Up Next, New for you and Recommended need no account. Watchlist, My lists and Lists I liked
  need Trakt or MDBList. → [Your Home](first-day.md#your-home)
- **Their own rows never wait on Trakt or MDBList.** They open from what the hub last read, and are read again behind.
  → [Home is already there](evening.md#home-is-already-there)
- **Trending, Top Rated and Popular never rest on one source.** Made once for the hub, with another source standing in while one is
  down. Learning Corner too. → [Home is already there](evening.md#home-is-already-there)
- **An empty one stays out of the way.** A row of theirs with nothing in it is left out of their apps until it has something.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Up Next** goes by the furthest episode finished. It is offered to people with Trakt connected and sync off, whose app’s own Next
  Up knows only what they play in their apps. → [Shaping Homes](managers-week.md#shaping-homes)
- **Recommended** is the hub’s own, worked out daily from what they watched, mixed with Trakt’s where it is connected.
  → [Your daily rows](evening.md#your-daily-rows)
- **Rows that turn.** Recommended and Because you watched lead with a different part of their first page four times a day.
  → [Your daily rows](evening.md#your-daily-rows)
- **Services.** A folder per streaming service, led by what’s on top there, blended daily.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Genres.** A folder per genre or theme, blended daily from its list and TMDB’s popular titles.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Folders.** Any folder on Services, Genres, list rows and ready-made rows can be hidden, renamed or moved.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Shuffle.** One switch a row. A row the hub makes takes a new order each day, different for each person.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Ready-made rows.** Film series, studios, seasons and more, from Add row. → [Shaping Homes](managers-week.md#shaping-homes)
- **Lists shared with the hub.** Share your own Trakt lists, and others add them as "Shared by Ada".
  → [Shaping Homes](managers-week.md#shaping-homes)
- **A see-now list.** One of your Trakt lists leads your Watchlist row, and a title leaves it once you start it.
  → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **When TMDB is down,** daily rows, Recommended, Up Next and Services go on its last answers, up to a month old.
  → [How it fits together](introduction.md#how-it-fits-together)
- **A call when Home changes.** A refresh address the hub calls, for apps that look for new rows only when told.
  → [Once a week](managers-week.md#once-a-week)

Exact behaviour: [dev/features.md](dev/features.md#home-and-rows)

## Daily rows

- **Daily rows.** Picked each day for each person from what they watch and what’s going on, each saying why it’s there.
  → [Your daily rows](evening.md#your-daily-rows)
- **Kinds of row:** More from a movie series, Before a big release, Because you watched or downloaded, Pick back up, More with an
  actor, a director’s films, the season, New to stream, a Top 10, their genres, Something different.
  → [Your daily rows](evening.md#your-daily-rows)
- **Remembering someone** and **Someone in the news** are about an actor, from public data only. Someone in the news starts off.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Only what’s good enough.** A row with nothing good enough that day isn’t shown. A quiet day still has one.
  → [Your daily rows](evening.md#your-daily-rows)
- **Five places.** A new Home has five daily rows, and Add row adds more. → [Shaping Homes](managers-week.md#shaping-homes)
- **Kinds of pick.** Rank the kinds and switch any off, for the hub, a group or a person.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **A pick is theirs to change.** Keep it, swap it for another of the day’s options, or never be picked from that title again.
  → [Your daily rows](evening.md#your-daily-rows)
- **After they finish something,** their daily rows are worked out again at once, up to three times a day.
  → [Your daily rows](evening.md#your-daily-rows)
- **The order stays true through the day.** As a release comes nearer or a watch fades, Home is laid out again, at most once an hour.
  → [Your daily rows](evening.md#your-daily-rows)
- **A change is picked in the next run.** A new daily row, or a changed kind or limit, is picked within minutes, and the row says
  when it will be ready. → [Shaping Homes](managers-week.md#shaping-homes)
- **The hub’s and a group’s Home** show in their daily rows what’s good enough for anyone.
  → [Shaping Homes](managers-week.md#shaping-homes)

Exact behaviour: [dev/features.md](dev/features.md#home-and-rows)

## Search

- **Understands what was typed:** misspellings, a year, themes ("korean thrillers", "like Arrival"), people, companies, networks and
  services. → [Finding something](evening.md#finding-something)
- **Their own titles.** Results come with their own posters and watched ticks, within their content limit.
  → [Finding something](evening.md#finding-something)
- **One answer for the same words.** When the hub finds nothing that fits, their AIOMetadata’s own search answers, every page alike.
  → [Finding something](evening.md#finding-something)
- **Suggestions in Odin,** and in any app that searches by suggestions, come from the hub. → [Odin](apps.md#odin)
- **Where the words go.** To TMDB, and to Wikipedia only when TMDB finds nothing. Written nowhere by the hub.
  → [Who sees what](first-day.md#who-sees-what)

Exact behaviour: [dev/features.md](dev/features.md#search)

## Playing

- **The right file first,** so auto-play is safe. Versions that are probably another title go below the rest, never out.
  → [Pressing play](evening.md#pressing-play)
- **Another show’s files** go down too, such as "Home Before Dark" when you asked for Dark.
  → [Pressing play](evening.md#pressing-play)
- **Lengths judged fairly.** Another cut, an extended episode or a misread length isn’t held against a version.
  → [Pressing play](evening.md#pressing-play)
- **A first version they can follow.** If its audio isn’t in their languages and it has no subtitles in theirs, one they can follow
  goes first. → [Pressing play](evening.md#pressing-play)
- **Which audio plays:** Original language (the default), My language, or The file’s default.
  → [Pressing play](evening.md#pressing-play)
- **When subtitles come on:** When the audio isn’t in your language (the default), Always, Only forced lines, Never, or As the file
  says. → [Pressing play](evening.md#pressing-play)
- **Subtitle languages.** Subtitles from OpenSubtitles in their languages only, beside the file’s own tracks.
  → [Pressing play](evening.md#pressing-play)
- **SubSource subtitles,** with the hub’s own key, beside OpenSubtitles’.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Skip credits on films,** from IntroDB when their server has no markers. → [Pressing play](evening.md#pressing-play)
- **Skip buttons** for intros, recaps and credits: one switch for the hub.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Playback settings:** Quality, Largest file, audio and subtitle languages, Instant streams first, How long to look, Hide episode
  spoilers, Hide unreleased titles and Posters. → [Playback and sources](managers-week.md#playback-and-sources)
- **Stream labels:** Standard, Full, Compact or your own. → [Playback and sources](managers-week.md#playback-and-sources)
- **Plays through a server restart.** A version their server forgot when it restarted still plays.
  → [Pressing play](evening.md#pressing-play)
- **Play reports kept going.** When their server is slow to take an app’s progress, the hub answers for it and passes it on.
  → [Pressing play](evening.md#pressing-play)
- **The last screen you used wins.** A player left paused on another device doesn’t pull your place back.
  → [Carrying on elsewhere](evening.md#carrying-on-elsewhere)
- **Apps that keep their own choice** of audio or subtitles, and what to set in each. → [At a glance](apps.md#at-a-glance)
- **Watch in a browser.** A link on Devices opens a web player. → [A browser](apps.md#a-browser)

Exact behaviour: [dev/features.md](dev/features.md#playing)

## Watched and sync

- **One meaning of seen.** Watched on Trakt or MDBList, finished in your apps, or downloaded: one set for each person, left out of
  every row suggesting something new. → [What counts as watched](evening.md#what-counts-as-watched)
- **Marked watched** from 80% of the way through, or with a tick, the same on every row and every account.
  → [What counts as watched](evening.md#what-counts-as-watched)
- **Watched titles.** One choice: left out of suggestions, left out everywhere, or shown everywhere.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Downloads and unreported plays shape suggestions,** and are never marked watched.
  → [What counts as watched](evening.md#what-counts-as-watched)
- **Connect** Trakt or MDBList and the hub only reads them. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **Sync:** three switches, each off until you turn it on: Trakt sync, MDBList sync, and Sync my watchlist too.
  → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **What syncs:** watching, marking watched or not, saving, dropping a show and clearing Continue Watching, in any app.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Copying their watch history.** Turning sync on brings every connected place level once. Earlier plays go to Trakt only if you
  ask. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **From Trakt:** what you watch in other Trakt apps reaches your apps within about 20 minutes while you’re using them.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **A deleted play stays deleted.** The hub never sends it again.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Changes on Trakt’s or MDBList’s own site:** a show dropped on Trakt, and with both syncs on a save or a drop on MDBList, cross
  over where the copy allows it. → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Not followed, on purpose:** un-watching on Trakt’s own site.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **A late finish keeps its time** on Trakt, and is never there twice.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Trakt’s wait.** When Trakt asks the hub to wait, changes wait in order, and the page says until when.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Kind to Trakt.** Changes go a second apart, alike ones together, so a burst is never turned away.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **What was synced** and **What sync does,** at the foot of Accounts, say what crossed and what crosses.
  → [Trakt and MDBList](first-day.md#trakt-and-mdblist)

Exact behaviour: [dev/features.md](dev/features.md#history-and-tracking)

## Watching together

- **Watch together.** Off until you turn it on, under You. Only people who turned it on can be asked, and only their names are
  listed. → [Turning it on](watching-together.md#turning-it-on)
- **Asking and joining.** An invite on their devices, with Join and Not now.
  → [Asking and joining](watching-together.md#asking-and-joining)
- **The play that leads counts for everyone who joined:** in their apps, their Continue Watching and Next Up, and on Trakt with sync
  on. → [What counts](watching-together.md#what-counts)
- **A content limit holds.** A title over someone’s limit isn’t counted for them, and the starter is told.
  → [What counts](watching-together.md#what-counts)
- **One play at a time.** Another title meanwhile gets one version, saying who leads.
  → [Another title meanwhile](watching-together.md#another-title-meanwhile)
- **Handing over.** When the play stops, whoever presses play next leads.
  → [Handing over](watching-together.md#handing-over)
- **How it ends:** the starter ends it, or 45 minutes with nothing playing, or 8 hours. → [How it ends](watching-together.md#how-it-ends)
- **Not me,** on Activity, takes a shared play back, in your apps and on Trakt. → [Not you?](watching-together.md#not-you)

Exact behaviour: [dev/features.md](dev/features.md#history-and-tracking)

## People and limits

- **Invites.** A link or a code to scan. They choose their own password. → [Adding someone](managers-week.md#adding-someone)
- **Groups:** Family, Friends, anything. Settings pass from the hub to a group to a person, and Make a copy copies one.
  → [Adding someone](managers-week.md#adding-someone)
- **People** says where each person stands in plain words, with a green dot while they’re watching.
  → [Adding someone](managers-week.md#adding-someone)
- **Names are the manager’s,** and are each person’s sign-in name in their apps too.
  → [Adding someone](managers-week.md#adding-someone)
- **Their page is theirs.** It asks for their own password or passkey, the manager’s browser included.
  → [Adding someone](managers-week.md#adding-someone)
- **Forgotten password.** Reset sends a new invite link, and their apps stay signed in.
  → [Adding someone](managers-week.md#adding-someone)
- **Signing in:** apps with an app password, TVs with Quick Connect, the site with a password or a passkey.
  → [Signing in your apps](first-day.md#signing-in-your-apps)
- **Passkeys:** fingerprint, face or screen lock, up to ten each. → [Opening your link](first-day.md#opening-your-link)
- **Devices.** Every app signed in, when it was last seen and roughly where. Sign out everywhere replaces the app password.
  → [Signing in your apps](first-day.md#signing-in-your-apps)
- **Signed in on.** Every browser signed in to your page, each with Sign out. Nobody else sees the list.
  → [Your page](first-day.md#your-page)
- **Theme and accent.** Each person picks their own, under You. → [Your page](first-day.md#your-page)
- **Content limits:** Kids or Teens. Rows, folders and search show only titles rated for it.
  → [A Kids or Teens profile](evening.md#a-kids-or-teens-profile)
- **Which rating counts:** the first along a chain, from your country to the US to where the title is from.
  → [A Kids or Teens profile](evening.md#a-kids-or-teens-profile)
- **What each rating means.** Every country’s ratings, read by age: Kids up to 10, Teens up to 14.
  → [Limits](managers-week.md#limits)
- **AIOMetadata’s own rows,** such as its search and More like this, go by the US rating alone. → [Limits](managers-week.md#limits)
- **What it costs:** nothing more. A title’s ratings come in the same answer the hub already asks for.
  → [Limits](managers-week.md#limits)
- **Ratings kept from before the chain** are looked up again by themselves, as rows list the titles.
  → [Limits](managers-week.md#limits)
- **Daily limits.** A share of the hub’s daily budget, said as hours of watching a day.
  → [Late in the evening](evening.md#late-in-the-evening)
- **Add 10% today:** a tenth more of someone’s limit, or of the hub’s budget, for today only. → [Limits](managers-week.md#limits)
- **The daily budget is a cap:** the most the hub uses in a day. → [Limits](managers-week.md#limits)
- **When the day starts again** is said as how long until then, never a clock time.
  → [Late in the evening](evening.md#late-in-the-evening)
- **Debrid accounts.** Several, one picked for each group or person. Nobody else sees the keys.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Leaving a hub.** Leave this hub signs your apps out and deletes nothing. → [Leaving](first-day.md#leaving)
- **Bring back** or **Remove** someone who left. → [When something needs you](managers-week.md#when-something-needs-you)
- **A safe account** for the manager: passkeys and recovery codes. → [Once a week](managers-week.md#once-a-week)

Exact behaviour: [dev/features.md](dev/features.md#people-and-limits)

## Notifications

- **Notifications** on your own devices, with nothing to install. **Turn on notifications** on each device you want them on.
  → [Notifications](first-day.md#notifications)
- **Members** get their own, with a switch for each kind: their daily limit, Trakt needing them, an app not sending their progress,
  a player left paused, and their watch sessions. Never what’s new to watch. → [Notifications](first-day.md#notifications)
- **For the manager:** Switched Servers when the hub acted by itself, and Needs a Look when it needs them.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Also send them to ntfy, Discord, Slack or another address,** proved with a six-digit code.
  → [When something needs you](managers-week.md#when-something-needs-you)

Exact behaviour: [dev/features.md](dev/features.md#servers-and-safety)

## Activity

- **Activity** shows what was watched: how far in, on which device, and which version.
  → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Downloads and plays an app never sent progress for** are listed too, as what they were.
  → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Who is watching now,** for the whole hub, a group or a person, with Show to pick any groups and people.
  → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Today**, under Hub, Status: what the hub has used today, by person and by app. → [Limits](managers-week.md#limits)

Exact behaviour: [dev/features.md](dev/features.md#for-the-manager)

## Servers

**Your hub keeps working when a server fails: streams switch per request, Home moves everyone in about three minutes, and you are
told.** → [When a server fails](server-fails.md)

- **Servers card.** A list for Home and posters and one for Streams: the server in use, the backup kept ready, the rest standing by.
  → [Your two lists](server-fails.md#your-two-lists)
- **A Streams list.** A lookup the server in use fails goes to the next at once. → [Streams carry on](server-fails.md#streams-carry-on)
- **Streams through the hub.** The hub asks AIOStreams for each person and hands the answer back untouched. Nothing is kept.
  → [Streams carry on](server-fails.md#streams-carry-on)
- **AIOStreams can’t hold up Home.** Home changes reach AIOMetadata whether AIOStreams answers or not.
  → [Streams carry on](server-fails.md#streams-carry-on)
- **What plays brought back.** Under the Streams list, the last two weeks: how often apps asked for versions, and how often none came.
  → [Streams carry on](server-fails.md#streams-carry-on)
- **A Home list.** Everyone’s setup is kept ready on the backup. → [Your two lists](server-fails.md#your-two-lists)
- **Home per request.** Until a move, what the server in use fails is answered from the backup.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **Moving by itself,** in about three minutes, when the evidence is clear. Never back by itself.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **One server for the apps.** The address the apps use never changes through a move, so they stay signed in.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **History taken along** to the new server, for everyone. → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **A kept copy of each history,** locked, so history survives a server that’s gone.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **Another server, safely.** A new server is tried first, and every setup made and checked before anyone moves.
  → [Moving on purpose](server-fails.md#moving-on-purpose)
- **Public servers’ uptime** over 30 days, where you pick a server. → [Moving on purpose](server-fails.md#moving-on-purpose)
- **A listed server that turns the setup down** is named under its row. → [Your two lists](server-fails.md#your-two-lists)
- **Old setups cleared** in the background, never given up on. → [Afterwards](server-fails.md#afterwards)

Exact behaviour: [dev/features.md](dev/features.md#servers-and-safety)

## Looking after the hub

- **Status and General.** Status says how it all stands; General holds the hub’s own settings.
  → [A manager’s week](managers-week.md)
- **Quiet when fine, folded with what needs a look.** Each part of Status is one line while all is well.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Needs a look,** only when there is something you can act on.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Background work:** every job the hub runs by itself, when it ran and how far it is.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Changes always land.** A change saved on the site reaches the apps, even if the page was closed or AIOMetadata was down.
  → [Home is already there](evening.md#home-is-already-there)
- **Refresh address,** for apps that look for new rows only when told. → [Once a week](managers-week.md#once-a-week)
- **Backups.** The whole hub in one file, locked with a passphrase only you know. → [Once a week](managers-week.md#once-a-week)
- **Advanced:** every person’s own setup, with its way in. → [Once a week](managers-week.md#once-a-week)
- **Updates** never ask anyone to sign in again. → [Keep it up to date](setup.md#keep-it-up-to-date)
- **Delete this hub** offers a backup first. → [Once a week](managers-week.md#once-a-week)
- **The preview:** the whole site on made-up data, kept only in your browser. → [Try the preview](../README.md#try-the-preview)

Exact behaviour: [dev/features.md](dev/features.md#for-the-manager)
