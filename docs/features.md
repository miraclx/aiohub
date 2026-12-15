# Everything AIOHub does

Every feature in a line, in the order of the stories. Each links to the moment that tells it, and each group ends with a link to
its exact behaviour, for when you need every detail.

## Homes and rows

- **A Home of their own.** Rows to switch off, rename, reorder, shuffle or add, and folders to hide, rename or move.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Following, until changed.** A person’s Home follows their group’s, and a group’s the hub’s, part by part, until it’s changed.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Continue Watching, Next Up and Upcoming** come first in every app. → [Shaping Homes](managers-week.md#shaping-homes)
- **Opens at once,** from the last copy kept, while a fresh one is fetched behind it.
  → [Home is already there](evening.md#home-is-already-there)
- **Changes reach the apps** within a minute or so. → [Home is already there](evening.md#home-is-already-there)
- **There while AIOMetadata is down:** each Home, up to three days old, and titles opened lately.
  → [Your two lists](server-fails.md#your-two-lists)
- **Rows with no account needed:** Recently Watched, New for you and Recommended. Watchlist and lists come with Trakt or MDBList.
  → [Your Home](first-day.md#your-home)
- **Never one source.** Trending, Top Rated, Popular and the daily rows carry on while TMDB or another source is down.
  → [What it does](introduction.md#what-it-does)
- **Services and Genres:** a folder for each streaming service or genre, freshened daily.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Ready-made rows** (film series, studios, seasons and more), and lists from MDBList, Trakt or Letterboxd by their link.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Lists shared with the hub.** Share your Trakt lists, and others add them as “Shared by Ada”.
  → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **A see-now list.** One of your Trakt lists leads your Watchlist row. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **Shuffle.** A row the hub makes takes a new order each day, different for each person.
  → [Shaping Homes](managers-week.md#shaping-homes)
- **Empty rows stay out of the way** until they have something. → [Shaping Homes](managers-week.md#shaping-homes)
- **A refresh address** for apps that look for new rows only when told. → [Once a week](managers-week.md#once-a-week)

Exact behaviour: [dev/features.md](dev/features.md#home-and-rows)

## Daily rows

- **Daily rows,** picked each day for each person from what they watch and what’s going on, each saying why.
  → [Your daily rows](evening.md#your-daily-rows)
- **Kinds of row:** more from a film series, a release coming up, more with an actor, a director’s films, the season, a Top 10,
  and more. → [Your daily rows](evening.md#your-daily-rows)
- **Only what’s good enough.** A row with nothing good enough that day isn’t shown. → [Your daily rows](evening.md#your-daily-rows)
- **Theirs to change:** keep a pick, swap it, or ask for nothing more from that title.
  → [Your daily rows](evening.md#your-daily-rows)
- **Fresh after a finish,** up to three times a day. → [Your daily rows](evening.md#your-daily-rows)
- **Five to start,** and Add row adds more. → [Shaping Homes](managers-week.md#shaping-homes)
- **Kinds of pick,** ranked or switched off, for the hub, a group or a person, and picked again within minutes.
  → [Shaping Homes](managers-week.md#shaping-homes)

Exact behaviour: [dev/features.md](dev/features.md#home-and-rows)

## Search

- **Understands what was typed:** misspellings, a year, themes (“korean thrillers”, “like Arrival”), people, studios and services.
  → [Finding something](evening.md#finding-something)
- **Their own titles,** with their posters and watched ticks, within their content limit.
  → [Finding something](evening.md#finding-something)
- **Suggestions as you type,** in Odin and apps like it. → [Finding something](evening.md#finding-something)
- **Where the words go:** to TMDB, and to Wikipedia only when TMDB finds nothing. The hub writes them nowhere.
  → [What a hub keeps](../PRIVACY.md#what-a-hub-keeps)

Exact behaviour: [dev/features.md](dev/features.md#search)

## Playing

- **The right file first,** so auto-play is safe. Versions that are probably another title go below the rest.
  → [Pressing play](evening.md#pressing-play)
- **One they can follow:** a first version with audio or subtitles in their languages. → [Pressing play](evening.md#pressing-play)
- **Audio:** Original language (the default), My language, or The file’s default. → [Pressing play](evening.md#pressing-play)
- **Subtitles:** When the audio isn’t in your language (the default), Always, Only forced lines, Never, or As the file says.
  → [Pressing play](evening.md#pressing-play)
- **Skip buttons** for intros, recaps and credits. → [Pressing play](evening.md#pressing-play)
- **Plays through a restart.** A version forgotten behind the hub still plays. → [Pressing play](evening.md#pressing-play)
- **Playback settings** for the hub, a group or a person: quality, largest file, instant streams first, hidden spoilers and more.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Subtitles from OpenSubtitles,** and from SubSource with the hub’s key.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Stream labels:** Standard, Full, Compact or your own. → [Playback and sources](managers-week.md#playback-and-sources)
- **The last screen you used wins.** A player left paused elsewhere doesn’t pull your place back.
  → [Carrying on elsewhere](evening.md#carrying-on-elsewhere)
- **Apps that keep their own choice,** and what to set in each. → [At a glance](apps.md#at-a-glance)
- **Watch in a browser,** from Devices. → [A browser](apps.md#a-browser)

Exact behaviour: [dev/features.md](dev/features.md#playing)

## Watched and sync

- **One meaning of watched:** 80% of the way through, or a tick, the same on every row and every account.
  → [What counts as watched](evening.md#what-counts-as-watched)
- **Downloads shape your daily rows,** and are never marked watched.
  → [What counts as watched](evening.md#what-counts-as-watched)
- **Watched titles:** left out of suggestions, left out everywhere, or shown everywhere.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Connect** Trakt or MDBList, and the hub only reads them. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **Sync** writes, and stays off until you turn it on. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **Earlier plays** go to Trakt only if you ask, and you can untick any. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **What sync does** and **What was synced,** at the foot of Accounts. → [Trakt and MDBList](first-day.md#trakt-and-mdblist)
- **As it plays:** with sync on, what you watch reaches Trakt.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **From Trakt,** with Trakt sync on: what you watch in other Trakt apps reaches your apps within about 20 minutes.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **A late finish keeps its time,** and a deleted play stays deleted.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Trakt’s wait.** When Trakt asks the hub to wait, changes wait in order, and the page says until when.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)
- **Changes on Trakt’s own site** mostly stay there, and an un-watch there is never followed. A show dropped there, and saves on
  MDBList’s site, cross over only where whoever runs the hub turns it on.
  → [Trakt and MDBList, afterwards](evening.md#trakt-and-mdblist-afterwards)

Exact behaviour: [dev/features.md](dev/features.md#history-and-tracking)

## Watching together

- **Off until you turn it on,** under You. Only people who turned it on can be asked, and only their names are listed.
  → [Turning it on](watching-together.md#turning-it-on)
- **An invite** with Join and Not now. Being asked writes nothing. → [Asking and joining](watching-together.md#asking-and-joining)
- **The play that leads counts for everyone who joined:** in their apps, Continue Watching and Next Up, and on Trakt with sync on.
  → [What counts](watching-together.md#what-counts)
- **A content limit holds,** and the starter is told. → [What counts](watching-together.md#what-counts)
- **One play at a time.** Another title meanwhile gets one version, saying who leads.
  → [Another title meanwhile](watching-together.md#another-title-meanwhile)
- **Handing over.** When the play stops, whoever presses play next leads. → [Handing over](watching-together.md#handing-over)
- **How it ends:** the starter ends it, 45 minutes pass with nothing playing, it runs 8 hours, or only the starter is left.
  → [How it ends](watching-together.md#how-it-ends)
- **Not me,** on Activity, takes a shared play back, in your apps and on Trakt. → [Not you?](watching-together.md#not-you)

Exact behaviour: [dev/features.md](dev/features.md#history-and-tracking)

## People and limits

- **Invites:** a link or a code to scan, and they choose their own password. → [Adding someone](managers-week.md#adding-someone)
- **Groups** such as Family and Friends. Settings pass from the hub to a group to a person, and Make a copy copies one.
  → [Adding someone](managers-week.md#adding-someone)
- **People** says where each person stands, with a green dot while they’re watching.
  → [Adding someone](managers-week.md#adding-someone)
- **What each person may change:** their Home, their own rows, playback, their content limit.
  → [Adding someone](managers-week.md#adding-someone)
- **Their page is theirs.** It asks for their own password or passkey, even in the manager’s browser.
  → [Adding someone](managers-week.md#adding-someone)
- **A forgotten password:** Reset sends a new link, and their apps stay signed in.
  → [Adding someone](managers-week.md#adding-someone)
- **Signing in:** apps with an app password, a TV with Quick Connect, the site with a password or a passkey.
  → [Signing in your apps](first-day.md#signing-in-your-apps)
- **Devices:** every app signed in, each with Sign out. Sign out everywhere replaces the app password.
  → [Signing in your apps](first-day.md#signing-in-your-apps)
- **Your browsers and your look:** every browser signed in to your page, and your own theme, under You.
  → [Your page](first-day.md#your-page)
- **Content limits,** Kids or Teens: rows, folders and search show only titles rated for it.
  → [A Kids or Teens profile](evening.md#a-kids-or-teens-profile)
- **Ratings read by age,** from every country, the first found from your country to the US to where the title is from.
  → [Limits](managers-week.md#limits)
- **Daily limits,** a share of the hub’s daily budget, said as hours of watching. → [Limits](managers-week.md#limits)
- **Add 10% today,** for a person or the whole hub. → [Limits](managers-week.md#limits)
- **When the day starts again,** said as how long until then. → [Late in the evening](evening.md#late-in-the-evening)
- **Debrid accounts:** several, one for each group or person. Nobody else sees the keys.
  → [Playback and sources](managers-week.md#playback-and-sources)
- **Leave this hub** signs your apps out and deletes nothing. → [Leaving](first-day.md#leaving)
- **Bring back** or **Remove** someone who left. → [When something needs you](managers-week.md#when-something-needs-you)
- **A safe account** for the manager: passkeys and recovery codes. → [Once a week](managers-week.md#once-a-week)

Exact behaviour: [dev/features.md](dev/features.md#people-and-limits)

## Notifications

- **On your own devices,** with nothing to install, turned on per device. → [Notifications](first-day.md#notifications)
- **For members:** their daily limit, Trakt, an app not sending progress, a player left paused, their watch sessions. Never
  what’s new to watch. → [Notifications](first-day.md#notifications)
- **For the manager:** Switched Servers when the hub acted by itself, and Needs a Look when it needs you.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Also to ntfy, Discord, Slack or another address,** proved with a six-digit code.
  → [When something needs you](managers-week.md#when-something-needs-you)

Exact behaviour: [dev/features.md](dev/features.md#servers-and-safety)

## Activity

- **Activity:** what was watched, how far, on which device, roughly where, and which version.
  → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Downloads and plays an app never reported** are listed as what they were.
  → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Who is watching now,** for the hub, a group or a person. → [Seeing what’s watched](managers-week.md#seeing-whats-watched)
- **Today,** under Hub, Status: what the hub has used today, by person and by app. → [Limits](managers-week.md#limits)

Exact behaviour: [dev/features.md](dev/features.md#for-the-manager)

## Servers

**Your hub keeps working when a server fails: streams switch per request, Home moves everyone in about three minutes, and you are
told.** → [When a server fails](server-fails.md)

- **Two lists,** Home and posters, and Streams: the server in use, a backup kept ready, the rest standing by.
  → [Your two lists](server-fails.md#your-two-lists)
- **Streams carry on.** A lookup the server in use fails goes to the next at once.
  → [Streams carry on](server-fails.md#streams-carry-on)
- **Two weeks of streams,** under the Streams list: how often apps asked, and how often none came.
  → [Streams carry on](server-fails.md#streams-carry-on)
- **Home per request.** Until a move, what the server in use fails is answered from the backup.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **Moving by itself,** in about three minutes, when the evidence is clear. Never back by itself.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **Nothing to redo in the apps.** Their address never changes, so they stay signed in, and history comes along.
  → [Home moves by itself](server-fails.md#home-moves-by-itself)
- **Told once:** Switched Servers, and Needs a Look only when you can act. → [What you’re told](server-fails.md#what-youre-told)
- **Moving on purpose,** with each new server tried first, and public servers’ uptime over 30 days.
  → [Moving on purpose](server-fails.md#moving-on-purpose)
- **A server that turns the setup down** is named under its row. → [Your two lists](server-fails.md#your-two-lists)
- **Old setups cleared** in the background, never given up on. → [Afterwards](server-fails.md#afterwards)

Exact behaviour: [dev/features.md](dev/features.md#servers-and-safety)

## Looking after the hub

- **Status and General:** how it all stands, and the hub’s own settings. → [A manager’s week](managers-week.md)
- **Needs a look,** only when there is something you can act on.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Background work:** every job the hub runs by itself, one quiet line while all is well.
  → [When something needs you](managers-week.md#when-something-needs-you)
- **Backups:** the whole hub in one file, locked with a passphrase only you know. → [Once a week](managers-week.md#once-a-week)
- **Advanced:** every person’s own setup, with its way in. → [Once a week](managers-week.md#once-a-week)
- **A setup page for your people,** linked from Devices for anyone whose app needs a refresher.
  → [Once a week](managers-week.md#once-a-week)
- **Updates** never ask anyone to sign in again. → [Keep it up to date](setup.md#keep-it-up-to-date)
- **Delete this hub** offers a backup first. → [Once a week](managers-week.md#once-a-week)
- **The preview:** the whole site on made-up data, kept only in your browser. → [Try the preview](../README.md#try-the-preview)

Exact behaviour: [dev/features.md](dev/features.md#for-the-manager)
