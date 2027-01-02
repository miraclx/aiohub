# What's new

Newest first. Dates are the commit dates on `main`.

## 2027-01-02

- **Use the sleeve’s settings again, from your own page.** Under **You**, **AIO Sleeve’s settings → Use the sleeve’s…** shows
  each of your app settings that differs from the sleeve’s, in the app’s own words, yours beside the sleeve’s. **Apply** hands those back to the sleeve,
  and each app takes them up the next time it starts. learned:D-TV-8.
- **A subtitle OpenSubtitles can’t give shows as none, as in Jellyfin.** When OpenSubtitles couldn’t give a subtitle, its add-on sent its
  error as the subtitle, and apps showed “>>OpenSubtitles v3+ v0.0.4<< error getting sub” over the film. The hub now answers that
  as a failure, as a Jellyfin server does: the app shows no subtitle, and you can pick another. Each one counts as a failure someone
  saw, and **Hub → Sources → Subtitles** says how many there were in the last 7 days. learned:D-SS-2.
- **A sleeve now sets the few app settings that finish its look.** With **AIO Sleeve** on, subtitles in every AIOStreams app
  start on a dark box that reads on any picture, with clean letters inside it. Home’s banner following the poster you’re on, and
  posters that stay put when you rest on them, are the sleeve’s too now, so they come and go with it. Play starting the top
  stream and silent trailers stay your hub’s, with any sleeve or none. Each person’s own choice in the app still wins.
  [What it sets](https://aio-sleeve.miraclx.workers.dev/#what-it-sets). learned:D-TV-7.
- **A sleeve of your own, by its `sleeve.json`.** Under **Hub → General → Sleeve**, with AIO Sleeve off, paste the address of a
  sleeve’s `sleeve.json` and the hub hands out its sheet and its settings together. The hub takes the settings that are about how the
  app looks, leaves any other out, and names it. Which settings those are is the sleeve project’s own list, in the app’s own
  words, so your hub always describes a setting the way the app’s screen does. A stylesheet’s address still works, with no settings.
  [Make your own](https://aio-sleeve.miraclx.workers.dev/#make-your-own).
- **AIO Sleeve 1.1.0-rc.1 on the hub, to try.** The first version under its new name. A PIN looks the same on every TV and in the
  Mac app: four rings centred under the name, each dot in its ring, and a longer PIN continuing to the right, up to 12 digits.
  On Search, the field and the suggestions stay put while the results scroll. An episode’s summary and a track’s “Forced” are cut
  the same way in every app. Words on a Mac are drawn at the same weight as on a TV, a little lighter than before, and a search
  field has no clear button anywhere.

## 2027-01-01

- **Activity says what changed as something played.** A line’s **⋯** now opens on how the play is now: where, on which network,
  which stream. Under that, only when something changed, each moment gets a line of its own with where in the title it happened:
  “3:05 Spectranet → MTN Nigeria”, “12:40 1080p → 720p, after 9 min on the 1080p”. Changes at the same spot share a line, so what
  led to what sits together. Small dots under the bar mark the same spots, under **Watching now** and on a line whose details are
  open. The hub now keeps each network a play moved through, where it kept only the last. learned:D-AC-8.
- **AIO TV 1.0.5 on every hub.** Words a touch heavier and readable over bright pictures; a 4K TV the same size as an HD
  one; on a TV with a remote the side menu sits a little further in, with Search right under Home and the page you’re on
  in bold; Home’s bottom row no longer cut off; in the Mac app, the menu holds still when you come back and a PIN’s dots
  stay in their rings. [What’s new in AIO TV](https://github.com/miraclx/aio-tv/blob/main/CHANGELOG.md).
- **AIO TV 1.0.4 on every hub.** The side menu sits where the app puts it, at the screen’s edge; a card’s progress bar is the
  app’s colour a shade lighter, following the theme a person picks; the › after a row’s title is gone on a TV with a remote.
  [What’s new in AIO TV](https://github.com/miraclx/aio-tv/blob/main/CHANGELOG.md).
- **Activity no longer counts screens.** A line under Watching now no longer ends “watching on 2 screens”, and a week’s summary
  reads “Mostly on” its screen alone. The count was per person but sat on each title’s line, and it counted paused players too,
  so two titles left paused read as two screens. The same name on two lines, each with its device, already says it.
  learned:D-AC-5.
- **Shuffled rows mix properly.** Titles added together no longer sit together, and a new day always brings a new order.

## 2026-12-31

- **The TV look is a switch.** **Hub → General → TV look** is **AIO TV**, on or off, with its release and **See it** for its page.
  Off, the TVs show the app’s own look, or a stylesheet of your own from its address. [On a TV](docs/apps.md#on-a-tv).
- **AIO TV 1.0.3 on every hub.** A card’s progress bar stays in sight when the card is in focus, inside the white frame.
- **AIO TV 1.0.2 on every hub.** No AIOStreams logo on the sign-in screens and no Change server under the faces; the face you
  press keeps its white ring while it signs in; a PIN’s digits are dots the size of their rings, with Back beside a slimmer
  Continue; the side menu keeps the TV’s margin only on TVs; Home’s banner says what the title is while you’re in the rows.
  [What’s new in AIO TV](https://github.com/miraclx/aio-tv/blob/main/CHANGELOG.md).
- **A TV look can’t reach outside itself.** A stylesheet **From an address** under **Hub → General → TV look** now has to hold
  everything it uses, pictures and fonts as `data:` addresses. The look also dresses the app’s sign-in screen, and a sheet that
  loads from elsewhere could tell another server what people type there, or who opens the app. One that tries is turned away, and
  the page names its line; if it was a Fetch again, TVs keep the last copy that worked. AIO TV is held to the same rule.
  [On a TV](docs/apps.md#on-a-tv). learned:D-TV-4.
- **A TV’s link opens ready to approve.** When a TV shows its Quick Connect code as a link or a QR code, opening it on your phone
  brings up the page with the code filled in and **Approve** ready for your tap. It never approves by itself. If you aren’t signed
  in on that phone yet, the code waits while you sign in. The code comes out of the address bar once it’s read, so it isn’t left in
  your history. [A TV of your own, with a code](docs/first-day.md#a-tv-of-your-own-with-a-code). learned:D-PE-20.
- **Approve a TV from the AIOStreams app.** The app on your phone has its own Quick Connect, under **Settings → Account**: type
  the code a TV shows, and the TV signs in as you. It always said “No device is waiting with that code”; now it works, just as
  **Connect** on your hub page does. A circle’s TV can’t approve another device, and the app’s **Configuration** button now opens
  your hub page. [Your first day](docs/first-day.md#a-tv-of-your-own-with-a-code). learned:D-PE-19.
- **AIO TV 1.0.1 on every hub.** The card you’re on stays bright, the track that’s on has one quiet mark, buttons say which is
  the main one, menus open in place with headings at TV size, and the side menu sits inside the TV’s safe edge. [What’s new in
  AIO TV](https://github.com/miraclx/aio-tv/blob/main/CHANGELOG.md).
- **Limit notifications arrive when they’re sent.** Your own “You’ve used 80% of today’s limit”, “You’ve reached today’s limit”,
  a player left paused, apps busy while nothing plays, and “likely your last play today” now wake your phone, as the manager’s
  Needs a look notifications always have. Before, an iPhone could hold them until something else woke it: one evening the 80%
  warning came an hour late, together with the limit itself, and a player left paused overnight was never shown at all.
  [Notifications](docs/first-day.md#notifications). learned:L-NT-01.
- **Choose your hub’s TV look.** **Hub → General** has a new **TV look**: how the AIOStreams apps look on a TV signed in to your
  hub. Every hub starts on AIO TV, made for remotes, and the page names its release. Turn it **Off** for the app’s own look, or
  take a stylesheet **From an address**: the hub fetches it as you save it, up to 100 KB, and **Fetch again** brings in a change.
  If a fetch fails, TVs keep the last copy that worked, and the page says so. Anyone can still turn it off on their own TV, in
  the app’s Theme settings. This replaces the site-wide `TV_LOOK` setting. [On a TV](docs/apps.md#on-a-tv). learned:D-TV-3.
- **The TV look has a home of its own.** It now lives in [AIO TV](https://github.com/miraclx/aio-tv), with why each choice was
  made, so anyone with the AIOStreams app can use it, and your hub builds in its first release, 1.0.0. On a TV it looks the same.
  [On a TV](docs/apps.md#on-a-tv). learned:D-TV-3.
- **A tidier TV title page.** On TVs, seasons now read as a line of names instead of tall posters, so the episodes sit right
  below them. Trailers is a round button like Mark watched and Favourite, saying its name when you’re on it. The gaps
  between the buttons are even, the IMDb, TMDB and TVDB links are gone from title and person pages (on a TV they open a
  website the remote can’t use), “Resume from” and “From the start” read like the season names (the chosen one grey, the other just words). Above a
  version list, the Details button is gone, and a Home row no longer adds a small “Movies” or “Shows” after its name. [On a TV](docs/apps.md#on-a-tv).
- **Four settings set for everyone in the AIOStreams apps.** The big picture at the top of Home follows the poster you’re on,
  rather than taking turns through the row. Play starts the top stream straight away; holding OK on the remote, or “Choose a
  version” in a poster’s menu, still opens the full list. Trailers play silent until you press Up to watch one whole. And resting
  on a poster no longer grows it into a wide preview playing its trailer. Anyone can change any of them in the app’s settings, and
  their own choice wins; the last two are kept by each device, so you change them on the device you want them on. [AIOStreams
  apps](docs/apps.md#aiostreams-apps). learned:D-PL-2.
- **⚡ on every stream that plays at once.** A stream from a direct link, one added by its link rather than through a debrid
  service, plays at once too, but its label had no first mark, so it looked slower than one marked ⚡. It now shows ⚡ like any
  other, in Standard, Compact and Full. ⏳ and ☁️ mean what they did. And the sound line always starts with 🎧: a file that names
  only its languages read as a flag alone on the last line (“🇬🇧”), and now reads “🎧 🇬🇧”. Your apps show it a few minutes after
  the update; a custom label is left as it is.
- **A hub with no debrid account.** A source added by its link is now enough to run a hub: everyone’s apps are set up from it,
  Home and all. Before, the hub set nobody up until a debrid key was given. Your library and the torrent sources play through a
  debrid account, so they wait until one is connected, each saying so under **Hub → Sources**, and come on for everyone with it.
  Creating a hub, **Which account do your streams come from?** now has **Skip for now**. The last debrid account can be disconnected too: what plays without one plays on. With nothing that can play,
  **Needs a look** says so: “Nothing can play yet. Connect a debrid account under Hub, Sources, or add a source there by its link.”
  learned:D-AD-6.
- **Pause tonight, carry on tomorrow.** A film or an episode left paused in Strand or Nuvio now carries on the next day, or days
  later, with the same file. The hub remembers where each device’s play is read from and sends the rest of the file straight there,
  without asking AIOMetadata again, so seeking is quicker too. Before, AIOMetadata forgot a file after 12 hours and the hub after 6,
  and the play could not go on. A play never jumps to another version partway through. learned:D-PL-1, L-PL-13.
- **A play that can’t go on stops.** When a file keeps failing, the hub ends the play after 5 tries, and the app stops. Press play
  again and it starts from a fresh version at your saved place. Before, Strand kept trying about once a second: 9,374 requests in
  an hour and a half on 30 Dec, all counted toward that person’s daily limit. The few tries still count, and a play ended this way
  is never marked watched. learned:D-PL-1.
- **Apps keep reporting.** When AIOMetadata no longer knows a play, as after a restart, the hub now answers the app’s progress
  reports itself, so the app goes on sending them and Activity stays right. learned:L-PL-13.
- **Activity in the AIOStreams apps.** Their **Activity** page now loads. It shows your own history on the hub, the same as
  **Activity** on the site: each title once, at the last time you watched it, whether you finished it or how far you got, and what
  you’re playing now. **Played here** is what you played in any app signed in to the hub, **Everything** adds what you downloaded,
  and **Export** saves it all as a file. Nobody else’s history ever shows there, and a TV in a circle shows nothing until someone
  picks their profile. Before, the page said “Could not load the history” and kept asking every 15 seconds, each time counted toward
  your daily limit. learned:D-AC-6.
- **Remove from history in the AIOStreams apps.** It works like **Not me** on the site, for every time you watched that title: it
  leaves your history, your Continue Watching and your picks, it’s no longer marked watched in your apps, and if your Trakt was told
  you watched it, that watch is taken off there too. Anyone else who watched it keeps theirs. Clearing a whole history at once isn’t
  available. learned:D-AC-7.
- **Your picture in the AIOStreams apps.** If you have your own setup, the apps’ profile picker and your picture there now load:
  they list you alone.
- **The next episode starts sooner.** In the last two minutes of an episode, the hub now asks for the next episode’s versions
  itself, the way your app will. When the episode ends and the app asks, the answer comes in under a second instead of 4 to 10.
  Nuvio on a TV gives up after 3 seconds and shows the list of versions; now it can go straight on. It works from season to season,
  skips episodes that aren’t out yet, and doesn’t happen while someone is paused or past their limit. At most one extra lookup per
  episode, about 11 a day on this hub. learned:D-AD-7, L-AD-01.
- **A download is told by how it's asked for.** Activity now knows a download from any app, Strand or one the hub has never seen,
  by the way the app asks for the file: a download asks for all of it at once, and a player asks for the parts it needs as it goes.
  So a download from a new app shows up as one without anyone adding the app to a list, and a player that opens a title and is closed
  before it plays (Nuvio on an Android TV, Nuvio Web in a browser) never does. Downloading a version a few minutes after trying it in
  the player now counts too; before, the try hid it. Everything already on Activity stays as it was. learned:D-DL-4, L-DL-11.
- **A TV look for the AIOStreams apps.** On a TV, the AIOStreams apps now wear a look made for the sofa: whatever the remote is on
  turns white and nothing grows, words are bigger, each button says its name when you’re on it, Subtitles sits right after Pause,
  title pages and the side menu show less, and nothing sits in the edge of the screen. Search puts the field on the left and the
  results on the right, so the results stay in view while the TV’s keyboard is open. The hub hands it to every app
  by itself, so nobody installs anything, and phones, tablets and computers keep the look they had. A TV that opens the app in its
  browser, a VIDAA TV for one, needs TV layout turned on once in the app. Anyone can keep the app’s own look with Use this server’s
  CSS, under the app’s Theme settings.
  [On a TV](docs/apps.md#on-a-tv). learned:L-TV-01, D-TV-1.

## 2026-12-30

- **Downloads are downloads.** Activity no longer says someone “started a download” when they only opened a title in Nuvio Web, or
  when someone checked a file by hand with their sign-in. Those titles also stop counting as seen, so they come back to suggestion
  rows, and stop steering For you and Recommended. It applies to what’s already there, too: 8 of the last fortnight’s 11 downloads
  were these and now leave Activity. A download from Strand, and any app’s download through the download address (Streamyfin’s, for one),
  still shows. A command-line tool’s requests still count toward the person’s daily limit. learned:D-DL-3.
- **Limits stop at the number you set.** The hub now counts every request one by one. Before, it counted one in twenty and
  multiplied, which could put a limit of 30,400 about 760 requests early or late, about two hours of a film. Now a limit closes at
  its number, and **Today** shows the real count: “8,612 of 10,000 used today”. Each copy of the hub writes its counts every 20
  requests and a few seconds after its last one, a few thousand rows a day, well inside the Free plan’s 100,000. learned:D-CO-9.
- **The original before a dub.** On **Original language**, a stream named as a dub now comes after every other stream of the same
  sharpness, in any language, yours included. A Yoruba film’s original says no language the stream list knows, so its French dub
  came first for being the bigger file; now the original plays. The dub stays in the list, and plays when it’s all there is. My
  language and The file’s default rank as before. learned:D-AU-4.
- **A pause lets what’s playing finish.** Pause someone, or their group, in the middle of a film or an episode, and it now plays on
  to its end on that device, and it still counts, the way it does at a daily limit. Before, Strand and Nuvio were cut off mid-scene
  and showed the pause’s clip, while the setting already said it would play on. Anything new waits: the next episode, another title,
  another device, the same title opened again later, or picking it up after leaving it paused for more than half an hour.
  learned:D-CO-8.
- **What’s playing finishes.** When someone reaches their daily limit, or the hub its budget, in the middle of a film or an
  episode, it now plays on to its end on that device, and it still counts. Before, Strand and Nuvio were cut off mid-scene and showed
  the limit’s clip, because they read the file through the hub as they go. Anything new still waits: the next episode, another
  title, another device, the same title opened again later, or carrying on after a pause of more than half an hour.
  learned:D-CO-5.
- **See a limit coming.** Each person’s bar on **Hub → Status → Today** now has a faint stretch to where their count is headed:
  to the end of what they’re watching, at that play’s own pace, or to when the day starts again for an app left paused or busy with
  nothing playing. When that passes their limit, a line under the bar says so. While they watch: “At this pace, their limit runs out
  before The Long Night ends.”, with **Add 10% today** beside it, and a line on **Needs a look**. For an app left on, the app comes
  first, with what stops it: “Nuvio on their Mac is busy while nothing plays. Leaving that screen or closing the app saves their
  limit, which runs out in about 6 hours at this pace.” learned:D-CO-7.
- **Your own day, under You.** Members see their own bar for today under **You → Daily limit**, as a share of their own limit, with
  the same line in their words. No counts, and never the hub’s budget.
- **Told in time.** A member is now told as a play starts that it’s likely their last today: their limit runs out while it plays,
  and it plays on to the end. **An app left paused** is now **An app left paused or busy**: it also tells them when an app is busy with nothing playing,
  such as an app’s title page that keeps reloading, and says to leave that screen or close the app. learned:D-CO-7.
- **Add several rows at once.** **+ Add a row** now stays open after each pick, so you can add Movies and Shows from Nigeria, a
  ready-made row and a shared list in one go. Each row you add is ticked; tap it again to take it off. Press **Done** to close it. It
  works the same in the country and language lists, on every Home. learned:D-HM-6.
- **Every request counts on whoever made it.** Two kinds of request went on nobody’s count: an app reading the limit’s message clip
  (on 29 Dec one app read it about 2,250 times), and posters asked with a sign-in the hub hadn’t looked up yet. Both now count on
  that person and on the hub’s budget, as the rule says: whatever an app does counts. The clip’s link says who it was sent to,
  sealed so nobody can read it or make one for someone else. The estimate itself was checked against Cloudflare’s own logs for a
  week and is unbiased: within 0.4% over 220,000 requests. learned:D-CO-6.
- **Your place stays when you stop near the end.** Stop a film or episode with more than 5 minutes and more than 5% still to go, and
  it still counts as watched, for Trakt, MDBList and your Activity, and keeps your place, so your apps pick up right there. Before,
  past 80% your server dropped your place, and an app could start a film you’d left 20 minutes from the end from the beginning. Stopped
  in the last few minutes, or once a film’s credits roll, it’s done as before. Pick up where you left off and finish it, and it’s
  still one watch: Trakt, MDBList and your Activity count it once. Start it again from the beginning, and that’s a rewatch, counted
  again. learned:D-MK-2.
- **Skipping ahead leaves an episode unwatched.** Strand marks the episode you’re leaving as watched the moment the next one starts.
  When the hub heard under a couple of minutes of that episode, or none at all, the mark goes nowhere: your server, MDBList and Trakt
  keep the episode as it was, and the next one plays as usual. Watch most of an episode and press Next, and it counts. Marking an
  episode watched yourself, from a list or a title’s page, works as always. learned:D-MK-3.
- **Where you watch.** Your Trending rows, your daily Top 10 and New to stream rows, and the age ratings of a content limit go by
  one country. It’s still worked out from where most of your plays came from, and now **Where you watch**, under **You**, shows it
  (“Automatic: Nigeria”) and lets you pick another: home’s charts while you live abroad, or the right ones behind a VPN. Pick
  **Automatic** to go back. Managers can set it for anyone under **Where they watch**, on their **Settings**. While a content limit
  applies to someone, only the manager can change theirs, since the ratings go by it; they see it with why. learned:D-RC-3.
- **Switching streams counts.** When someone starts a stream and switches to another partway, the hub now keeps every stream they
  started, in order. Activity says them in the details, such as “1080p · 647 MB · Comet, then 1080p · 12.4 GB · Library”, and
  **Hub → Sources** says in amber how often each source’s streams were left for another, and how many of those before they played:
  “Switched away from 3 times, 2 before it played”. Before, a play kept only the stream it ended on. learned:D-VR-3.
- **Past the limit, a paused play stops at once.** When someone past today’s limit pressed play on something they had paused partway
  in, some apps tried to carry on from the middle of the file, got an answer they couldn’t use, and asked again over and over: Strand
  asked about 1,700 times in 18 minutes, with nothing on screen. Now the hub answers so the app stops at once; press play again and
  the limit’s message plays. learned:L-PL-12.
- **Rows by link show their link.** A row added with **Add a list by link** now keeps the list’s link. Tap the row: **Link** has
  **Open**, to go to the list on Trakt, Letterboxd, MDBList or TMDB, and **Copy link**, to send it to someone or add it to another
  Home. Anyone who sees the row sees its link, on the hub’s Home, a group’s or their own. Rows added by link before today get theirs
  within an hour of updating. **Add a list by link** also takes Letterboxd’s short links (boxd.it), the kind its Share button gives.
  learned:D-RW-5.
- **Countries are all the same.** Choosing a country in **+ Add a row** gives the same two rows for every country: movies and shows
  from it. Nigeria had four lists of its own as well; they’re gone from the choices. Any of them already on a Home stays there, in
  its place, as a row added by link. To keep a list for your hub, add it by its link on the hub’s Home, and everyone gets it.
  **Shape Home** says how to give everyone a row, and how people share their own lists. learned:D-RW-5.
- **A row you just added shows its own posters.** On the site, a row added a moment ago could show the wrong films, like Spider-Man,
  Interstellar and Home Alone on a row of a country’s films, and keep them for an hour, while your apps had the right ones. Right
  after a save, AIOMetadata can answer for a few seconds as if the row weren’t there yet, and then it sends its most popular films. Now
  the site waits a minute before showing a new or changed row’s posters, as your apps’ saved Homes already did, then shows them by
  itself. learned:L-AM-09.
- **4K on Balanced.** **Balanced** now lists 4K files that fit its sizes, up to about 15 GB a film, after its 1080p ones. A 1080p
  that fits still plays first, and 4K is there to pick on a good TV, or to play when no 1080p fits. Before, Balanced left out every
  4K file, even one smaller than its 1080p pick, and nobody had written down why. It still waits for its 1080p before it stops
  looking. learned:D-QL-1.
- **No more purple and green pictures.** **Data saver** and **Balanced** now leave out files made only for Dolby Vision screens.
  On other screens their colours come out purple and green, as they carry no ordinary HDR picture to fall back on. **Best** keeps
  them. learned:D-QL-1.

## 2026-12-29

- **Told again after more is added today.** When someone was given **Add 10% today** and then used that up too, nobody heard: the
  notifications that day had already gone. Now each new limit for the day gets its own warning and its own “reached”: past 80% of it
  they hear how much is left (“More was added to today’s limit. You’ve used 91% of it, with 9% left.”, at once when the extra still
  leaves them past 80%), and at it they hear “You’ve reached today’s limit, with what was added today.” Your **Needs a look**
  notification about them comes again the same way, and so do the hub’s own budget notifications after **Add 10% today** for the
  hub. The 80% notifications now say what’s left too. learned:D-NT-9.
- **Anime opens in Japanese.** On **Original language**, the default, the stream at the top now has the language the title was made
  in when you don’t speak it. Before, an English dub with only English inside often came first on anime, because dubs say “English”
  in their names and Japanese releases often say nothing, and there was no Japanese track to switch to. Now a dual-audio release, or
  Japanese with your subtitles, goes first when one plays as quickly, at 720p or better. **My language** and **The file’s default**
  are unchanged. learned:D-AU-3.
- **Forced lines in your language only.** Forced lines, the few for signs and foreign speech, now come on only in your subtitle
  languages, or from a track that names no language. Before, an English film could start with French or Italian forced lines on.
  And audio that names no language, on a title made in another language, now gets your subtitles. learned:D-AU-3.
- **Add 10% today for the hub, on Today too.** Once the hub passes 80% of its daily budget, or reaches it, **Hub → Status → Today**
  has **Add 10% today** right under the hub’s count, the same button **Needs a look** has. Press it as often as you need; it says
  in place how much was added.
- **Audio and subtitles in each app is gone.** The card added earlier today under **Hub → Playback** measured something the hub had
  already learned: only Odin says which audio and subtitle it plays, so the other apps could only ever read “Doesn’t say”. The card
  and its counting are removed, and what was counted is deleted within an hour of updating. The hub still picks each stream’s
  starting audio and subtitle as before. Privacy says so. learned:D-AU-2.
- **Bring your history.** What you watched in Stremio, Letterboxd and other apps can now come into your history here, so your apps
  carry on where you left off and your suggestions skip what you’ve seen. **Accounts → Bring your history** (or **Bring what you’ve
  watched** on your Home, your first days): sign in to Stremio, or choose a file from AIOStreams, AIOMetadata, Trakt, Letterboxd or a
  list of your own. You see what will come over before anything changes, and choose which profiles are you. It only adds, and
  nothing goes to Trakt or MDBList. Your manager can bring it in with you before you join; after that it’s yours alone. It needs
  your hub’s AIOMetadata on 4.3 or later. learned:D-HI-1.
- **Trending is what people around you watch.** With no content limit, Trending Movies and Trending Shows now put together the
  streaming Top 10s of the country you watch from, a title on several of them first, and say where: “Most watched movies in
  Nigeria”. Your country is where most of your plays came from over the last 30 days, so a weekend away changes nothing. With no
  country known, or one with no Top 10s, you get the world’s, named so. A row you renamed keeps your name. learned:D-RC-2.
- **How much of what you watch Home found.** Each night the hub counts how the new titles started were found, and **Background
  work**, under **Measuring what Homes show**, now shows the last 7 days: how many came from Home, and how many from search. The
  hub also notes which rows each Home was given each day, in order, never a title. learned:D-RC-2.
- **How each play went for the person.** Every time someone opens a title to play it, the hub now notes how it went for them:
  something to play on the first try, only after trying again, or nothing; whether it started playing within 10 minutes; and how
  long they waited. Counted by day and app, never the title or who. No page shows it yet: it's for the new Status and Sources rows.
- **A failure someone saw counts.** Changed from earlier today: when a try finds nothing and the person tries again and gets a
  stream, the Streams line and **Hub → Sources** now count one failure and one find, since someone saw the failure. Only an app's
  own repeat asks within a few seconds, which nobody sees, still count once, and a stream found that way is counted as needing a
  second ask. Privacy says so. learned:D-AD-5.
- **Heard before the hub’s budget runs out.** Once the hub passes 80% of its daily budget, counting anything you added today,
  **Needs a look** says so on top, with **Add 10% today**: “The hub has used about 32,000 of today’s 40,000. It resets in about 6
  hours.” You get it as a notification once that day, under the budget’s switch, now called **The hub near or at its daily
  budget**. The busy-day bar on **People**, which went by the site’s own allowance and not your hub’s budget, is gone.
  learned:D-CO-1.
- **The address’s line tells the latest.** Under **Hub → Status → Notifications**, the line for your ntfy, Discord or Slack address
  now says how the latest notification sent there went, whatever it was about. Before, it could still show a refused test from
  weeks ago while everything since had arrived. learned:D-NT-1.
- **More time for stream sources, and trouble that ends when it’s over.** The hub now gives each stream source you added by link 15
  seconds to find streams, as your apps do, so a slow source that is working counts as working. And a source in trouble stays
  under **Needs a look** until it works two checks in a row: one that comes back for a moment and drops again keeps its line and its
  time, and doesn’t send you another notification. learned:D-AD-2.
- **Fairer failure counts.** When a stream source sends its own trouble message instead of a stream (Pithos saying it can’t
  reach Proteus), **Hub → Sources** now counts that as the source failing, and the line under the Streams list (**Hub → Status → Servers**) no
  longer counts it as AIOStreams giving none: AIOStreams answered. An app asking again and again for the same title counts once
  every 10 minutes, for both, and if any of those tries got a stream, it counts as found. And
  the hub no longer logs “no answer” for a backup request it called off itself because the other Stream server answered first.
  learned:D-AD-5.
- **Name your servers.** Under **Hub → Status → Servers**, any server can have a name. A public one comes named by the uptime
  tracker; your own you can name yourself, Harbor or Home box, as you add it or under **Name** in its details, and your name wins.
  Each row now shows the server’s address under its name, so you always know which server it is. The lines under each list, the
  keys line, **Needs a look** and your notifications all use the same name. Clear it to go back to the tracker’s name, or the address.
  learned:D-FO-4.

## 2026-12-28

- **Track counts deleted.** The counts of which audio and subtitle tracks apps reported, kept from 9 to 17 Dec and read by nothing
  since, are deleted once, within an hour of updating. Privacy says so.
- **Help opens the new docs.** **What to expect**, **Set up your app**, **Help** and **run your own** open the docs on
  aiohub.pages.dev, each by an address that stays the same when a page is renamed, so a hub of any age lands on the page that holds
  it now.
- **No more Cancel on small forms.** Connecting MDBList, pasting a source’s new link after **Configure**, and **Replace key** open
  a field right there that closes by itself: press Escape, or tap away while it is empty. Something typed in it stays. **Watched
  with…** closes with its ×, as every sheet does. Writing a custom stream label, **Discard** puts the boxes back as they started, and
  the label in use, picked again, leaves without saving. learned:D-UI-6.
- **Stream sources, said plainly.** On **Hub → Sources**, one bar over the list now shows where your hub’s plays came from, each
  source in its own colour with its name and share under it, the busiest first. Under each source, one sentence says what it did and
  what that means: “Played 49 times, 75% of plays. 2 of them nothing else had.”, “Never played. It had streams on 27 of 42 lookups,
  but every play came from another source.”, or “No streams on any of 42 lookups.” Failures still show in amber, only when they
  happened, now out of its lookups (“Failed on 12 of 42 lookups”). The shaded cards and the long note under them are gone; one line
  says the window instead, such as “Counted for everyone in the hub since 25 Dec.” learned:D-AD-5.

## 2026-12-27

- **Every debrid service at setup.** **Which account do your streams come from?** now offers all six services the hub supports,
  Debrid-Link and EasyDebrid among them, so someone with only one of those can finish setting up a hub.
- **Your hub reads far less of its database each day.** An app that stops sending your progress no longer makes every Status page,
  member’s page and Needs a look read the whole hub’s watching, and kept copies and watching together read only what is theirs. On the
  author’s hub that is about a quarter of a day’s reads, which keeps a busy day well inside Cloudflare’s free plan. learned:L-CO-05.
- **Recommendations, said as such.** A daily row’s sheet now reads “This row takes one of the day’s best recommendations for you”, and
  **Background work** speaks of each day’s recommendations and of the daily rows being worked out.
- **Plainer words.** Each playable file an app lists is a **stream**; the servers are the **Home server** and the **Stream server**;
  a shared TV’s set of profiles is a **circle**; and the person who runs the hub is **the manager** in every message. learned:D-UI-1.
- **See at a glance which stream sources carry your hub.** On **Hub → Sources**, each source that’s on is now a card that fills from
  the left to its share of your hub’s plays, with “38% of plays” on the right, and the part only it found shaded darker. The busiest
  source comes first and those switched off go last. Under its description, one line: “Had streams on 264 of 412 lookups · played 38
  · 9 only it had”. A source that failed says so in a line of its own, such as “Failed on 3 lookups”, taken from what AIOStreams says
  in each answer; it shows only when it happened. Lookups are counted from the day your hub gets this, so until 30 days have passed
  the list says over it when each count began, such as “Plays since 25 Dec · lookups since 28 Dec”. “Offered on” is gone: had
  streams says the same, lookup by lookup. learned:D-AD-5.
- On a phone, each connected debrid account under **Hub → Sources** now reads across the whole width, with Replace key and
  Disconnect on a line under it, to the right, where its notes were squeezed into a narrow column beside them.
- **One way to add to a list.** Every list you add to now ends in the same dashed **+** button that opens its form right where it
  is: **+ New group** and **+ New circle** on People, **+ Add a pack source** under Avatar packs, **+ Add a server** under each server
  list, **+ Add a source by link** under Stream sources and **+ Add a list by link** in Add a row. If something can’t be added, the
  form stays open and says why. learned:D-UI-6.
- The same **+** now connects another debrid account under **Hub → Sources** (**+ Connect a debrid account**), and adds or invites
  people from the hub inside a circle (**+ Add or invite from the hub**), each opening right there. **+ New circle** on People opens
  in a sheet again, as you tick people in it: a short form opens in place, one where you pick people opens a sheet. learned:D-UI-6.
- **Adds close by themselves.** No add has a Cancel button any more. **+ New group** and **+ Connect a debrid account** now open in a
  sheet, as **+ New circle** does, since each has choices to make; the sheet’s × closes it. A form that opens in place closes with
  Escape, or when you tap or Tab away with nothing typed in it; once you’ve typed something, it stays open. In a circle, **+ Add or
  invite from the hub** opens straight onto the people to pick, and **Add now** and **Send invite** show once you’ve picked someone;
  with nobody picked, Escape or a tap away gives you the button back. learned:D-UI-6.
- Three more lists end in the same dashed **+** button: **+ Add a passkey** under your passkeys, which asks your device at once;
  **+ Add a row** at the end of a Home’s rows, opening the same Add a row sheet as before; and **+ Add someone to Family** at the end of
  each group’s people on People, in place of the round **+** tile, opening the same Add someone sheet. learned:D-UI-6.
- For whoever runs a hub: the one-time jobs that moved old ids to short codes and made every username clean have both run and are
  gone. The maintenance switch they used stays: `node scripts/down.mjs <your site> on` takes the hub down for a few minutes (apps are
  told to wait, the site says "Back in a minute"), and `off` brings it back. learned:D-PE-15.
- **Your username is exactly what Connect shows.** Connect now shows the login an app signs in with, made from your name, with Copy:
  Ada’s TV signs in as adas-tv, and José as jose. Capitals don’t matter, and nothing else is changed for you, so your name typed with
  its spaces no longer works. Some usernames changed form once, as the hub made them clean: apps already signed in stay signed in,
  and if you sign in again, type the username shown on Connect. A circle’s login works the same way. learned:D-PE-18.
- On a circle’s card, each device’s icon now sits level with its name. On a device you were on, the one with Switch profile,
  it rode a little high.
- **Connect, rearranged.** Your Connect tab now has three parts, each with a clear heading: **Getting into the apps** (your login,
  Quick Connect and which app to get for each screen, so a newcomer finds them first), **Your profile circles** (each circle’s card
  shows its shared devices and whether one is on you, then your profile PIN), and **Your sign-ins**, last: the apps you’ve used this
  week first, the rest folded under one line you can open. If you’re in no circle, the PIN is one short line until you need it.
  The devices signed in with each circle’s login sit on a quieter strip of its card, one compact line each, so they don’t read as
  more circles. They’re called devices now, not TVs, since a phone or a computer can use a circle’s login too, and every device, in a
  circle or your own, shows an icon for its kind: TV, phone, tablet, laptop or browser. Taking yourself off a shared device is now
  **Switch profile**, as it is on the circle’s card and on the device itself. learned:D-UI-3.
- **The app login reads better on a phone.** Each item is a small label over its value and buttons, the server address wraps only
  where it reads naturally, and Rotate is a link in the line under the card, on Connect and on a circle’s login alike.
- **Add someone to a circle from their page.** Whoever runs the hub now has **Add to a circle** under a person’s circles, beside
  **New circle with** them.
- The preview has a profile circle now, Living room, with two TVs, so you can try every circle screen there, and Nora has a long
  list of sign-ins, so you can see the fold. A second circle, Den, lets you try Add to a circle.

## 2026-12-26

- Giving someone a display name straight after adding them could fail with “This person is gone”: the name reached the hub before
  they did. Whatever you do on a page now reaches the hub after everything that page is still saving, in the order you did it. If one
  of those saves fails, what you did after it isn’t sent, and the message says why. Apps still catching up don’t hold anything up.
  learned:L-PE-01.
- While the hub is updating, the site says “Back in a minute. The hub is updating. This page comes back by itself.” and apps are
  told “The hub is updating. Back in a minute.”
- The hub now notes which rows each Home shows and what is opened and started from them, so the rows that lead to watching can be
  told from the ones passed over. Each night it works out which row led to each new title someone started, and whether someone else
  here had started it in the fortnight before, as a title passed from one person to the next is often in no row at all. A title
  someone searched for, or carried on with from Continue Watching, is told apart, so it never counts for or against a row. Nothing on
  anyone's Home changes. Hub → General → Background work shows the night's counts under **Measuring what Homes show**. learned:D-RC-1.
- A clear-out of what the hub kept for its own earlier versions. Only your hub runs it and it is on the latest, so the code that
  carried older data, pages and app setups forward has done its job and is gone. You won’t see a difference; the hub has less to read
  and less that can go wrong:
  - Opening a page now only reads. Tidying that used to happen as someone looked at something now happens in the nightly run: old
    notes of servers that were left, the lists someone stopped sharing on Trakt, a Daily row pick whose list is gone, the day’s
    request counts, TV sign-in codes, clips, subtitles and the rest of the short-lived traffic notes. The **Clearing old
    activity** line under Background work says what it clears.
  - A circle’s share link is made with the circle, never on the side as its card is opened.
  - Rows, labels and pictures under the names they had weeks ago (Recently Aired, the MDBList watchlist, “My Trakt lists”, Services
    and Genres as two rows each, the one-day label names) are no longer translated: nothing on your hub uses them. A folder whose
    picture or name changes later still finds its place on a saved Home.
  - The page’s address-name lookup for an add-on only answers a sent request now, so a full add-on address never lands in the logs.
  - Removing a passkey goes by its whole id. The older way a browser held your manager view while you looked at someone’s page
    (before 20 November) and the one-off fix for the way title ids were written before 9 December are gone.
- **Watched with.** Watched something together without starting a watch session? On your own finished entry in Activity, the ⋯ menu
  has Watched with…: pick who was there and they’re asked on their devices, “Watched With Ada”, with Yes, I did and No, I didn’t (also
  at the top of their page). It goes into their history, their apps and their Trakt only once they say yes. Your entry says “waiting
  on Ben” until then, and names whoever said yes. A TV’s Guest profile is added at once. A season ticked in one go is one ask,
  “Severance, Season 1”, and a yes adds every episode. learned:D-WT-2.
- **Let anyone in the hub find me** replaces “Let people invite me to watch together”. Everyone in a circle with you can pick you,
  always; anyone else once you turn it on. Starting or joining a watch session needs no switch now, and the pick shows each person’s
  picture with the circles you share under their name. If you had the old switch on, the new one is on. learned:D-PE-16.
- Two people in one circle can’t share a name any more: a new name already used there is refused with a clear message, and so is
  joining or being added to a circle where someone already goes by yours.
  learned:D-PE-17.
- Escape in a pick list inside a sheet closes the list alone, leaving the sheet open.
- On an iPhone, a pick list inside a sheet, like a circle’s Add or invite from the hub, closed as soon as you tapped someone, without
  ticking them. It now stays open and ticks them, as everywhere else.
- The watch-together people list closes when you tap outside it, including the empty space beside + Add, when you tab away from it, and
  on Escape, which puts you back on + Add. Ticking someone leaves it open, so you can pick several at once. Activity’s Show list and the
  "Ada +1" menu on a shared play close the same way.
- A circle’s TV username follows its name, as a person’s app login does. Rename a circle and its username changes to match at once;
  TVs already signed in stay signed in, and a TV signing in afresh uses the new one, shown on the circle’s card. learned:D-PE-14.
- New people and circles get a short code for an id, like a hub’s code, and a person’s page address is that code: it stays the same
  when they are renamed and shows no name. People added before keep the address they have. An address that leads to nobody says so.
  learned:D-PE-14.
- A circle’s card now says who each of its TVs is on, for whoever manages the circle and whoever runs the hub: “On Priya now”, by the
  name Priya chose, or “At the profile picker”. **Switch profile** beside it does what Switch profile does at the TV: it goes to
  choosing who’s watching, still signed in to the circle, so the next person picks their profile without the circle’s password; Priya
  stays signed in on their own devices. It’s quiet: nobody gets a notification. Everyone else in the circle still sees only whether a TV is on them.
  learned:D-PE-10, D-PE-11.
- The hub reads less of its database as it is used. Some of its looks read every row it keeps of everyone's viewing, or of
  everyone's watchlist taps, to find one person's or one title's: the latest viewing of a title, when an app last reported, a
  show's drop from a watchlist, who you last watched with, the start of Activity for one person. Each now reads only that person's
  or that title's, so they stay quick and cheap however long the hub is used. That leaves more of the Free plan's daily database
  reads for watching. learned:D-CO-3.
- Today now shows where the day is heading. Once enough of the day has gone by to tell, a faint stretch on its bar shows where today
  will end if the rest of the day goes the way your hub’s days usually do, and if that is past the budget, one line says when: “At
  today’s pace, it runs out in about 5 hours.” It goes by your own hub’s week hour by hour, so a quiet morning before a busy evening
  isn’t mistaken for a quiet day; a new hub starts from an even day until it has a few days of its own. What you added for today
  counts. learned:D-CO-4.
- **Hub → Sources** now shows what each stream source did for your hub, in one line under each source that’s on: “Last 30 days:
  offered on 214 titles · found 38 plays · 9 no other source had”. Offered on is the titles someone opened where it had a version;
  found is the plays and downloads that came from it; no other source had is those of them nothing else offered. It counts everyone
  together and only you see it, so a source that finds nothing for your hub is plain to see. Counting began on 25 December, so for
  now each line starts “Since 25 Dec”. The hub’s own sources lose their old notes (“The widest reach…”) for a plain line of what each
  is, such as “Torrent sources, played through TorBox.”; a source you added keeps its own description. learned:D-AD-4.
- Everyone, every circle and every group on a hub is now known inside it by a short code that says nothing about them, the ones
  added before included: their ids were made from the names they were added under, and are moved to codes once, by whoever runs the
  hub, in a few minutes with the hub paused (`node scripts/move-ids.mjs <your site>`). Meanwhile apps are told to wait a moment and the
  site says “Back in a minute”. Sign-ins, apps, passkeys, circles and TVs carry on as before. Page addresses change to the codes, and
  an address from before leads nowhere: open the page again from the site. A new group gets a code too. learned:D-PE-15.
- Two TVs that report the same device can no longer sign each other out of a circle. Some apps tell the hub they are the same device
  from every install, and a profile picked on one TV could have taken over another TV of the circle, or your own app signing in could
  have signed a shared TV out. Each TV of a circle is now known by its own sign-in to it, so picking, switching and going back to the
  picker only ever change the TV you are holding, and your own apps' sign-ins leave the circle's TVs alone. learned:D-PE-13.
- Activity names the sources the hub sets up as Sources does: a play found in your debrid account’s own files says “Library”, where it said
  “StremThru Store”, the name AIOStreams gives that source. learned:D-VR-2.

## 2026-12-25

- A row with nothing for someone yet now tells one story everywhere. Before, it went one of three ways: a row that had run dry stayed
  on their page saying “Nothing in it now”; a row that couldn’t be filled yet, like Recently Watched for someone who has only
  downloaded, vanished from their page altogether, so nobody could see, move or switch it; and a daily row with no pick said
  something else again. Now every such row is on none of their apps and stays in its place on their page, a little dimmed, with one
  line saying why and what fills it: “Needs Trakt or MDBList”, “Fills once you finish something in your apps”, “No pick today,
  picks again tomorrow at 6:00 AM”, “Nothing in it now”. Its sheet says the same in full, with **Connect** where an account is what
  it needs. It comes onto their apps by itself once it has something, with nothing to save, and you can move it or switch it off
  like any row. Each setup holding such a row is written once for this. learned:D-RW-4.
- Activity now says which source found each play, after its version: “1080p · 706 MB · Torrentio”, or “Pithos”, or your library.
  That is the one to know when you wonder whether a source earns its place; the debrid service is named only when no source is known,
  as nearly everything is served by the same one. Only the name ever shows, never a source’s link. Downloads say it too.
  learned:D-VR-2.
- Each version of a title is now known by one name, however an app calls it. AIOStreams apps, Nuvio and the others each name a
  version their own way, and the hub used to work each out on its own, so the same file could show as a different version, or as
  none, depending on the app. Now a play, a download and a play carried on while their server restarts all find the same version,
  whichever app it was. Where a version comes from is taken from what AIOStreams says of it on its way to their server; the hub keeps
  that by a fingerprint of the file’s address, never the address itself, and keeps what it knows of each version for 30 days.
  learned:D-VR-2.
- A version’s resolution is no longer read from its label, which anyone can write as they like. It comes from the file’s details, or
  from what AIOStreams read from the file’s name, so a version labelled in a custom way shows its size alone until one of those says
  more. learned:D-VR-2.
- The hub’s background work is a little faster and reads less of its database. The check every minute for a server that is
  failing, the tidying of each server’s counts, and the look for whose year in review is on Home now each read only the rows they
  need, where before they read all of them every time. That leaves more of the Free plan’s daily database reads for watching.
  learned:D-CO-3.
- A profile PIN typed wrong on a shared TV now waits longer each time instead of allowing tries every ten minutes. Five wrong PINs
  go by, since a TV remote makes mistakes easy; then the next try waits a minute, then 5 minutes, then 15, then an hour after each
  one, on every TV of that circle, and the TV says how long. The right PIN ends it, and so does a day with no wrong one. Nothing ever
  locks for good. If someone else’s guesses put your profile in a wait, your **Connect** says so beside that circle with **Clear it**;
  a new PIN clears it too, and whoever runs the hub can clear it from your page. At the ninth wrong PIN in a row you get one
  notification, under its own switch, **Someone got your PIN wrong**. learned:D-PE-9.
- The top of your own page now has **Needs a look** when something is yours to put right: your PIN waiting (with **Clear it**),
  Trakt needing you to sign in again or refusing your account, an app not sending your progress, or a player left on one spot. Each
  line is what your notifications would say, and it goes once it’s put right. Only you see it. learned:D-NT-8.
- A new notification you can turn on: **Your profile opened on a circle TV**, sent when someone picks your profile on a shared TV,
  with a way to change or set your PIN. It’s off on every device until you turn it on. learned:D-NT-4.
- Your **Connect** now lists each shared TV of your circles under **Signed in**, apart from your own apps: “On you now”, “Last on you
  2 days ago”, or “Not on you yet”, so you can see everywhere your profile can be opened. It never says who else uses a TV. Under a
  TV that was last on you, **Wasn’t you? Set a PIN** (or **Change your PIN**, if you have one) opens your PIN. learned:D-PE-10.
- Signing yourself out no longer signs a shared TV out of its circle. **Sign out** on a TV that is on you, **Sign out everywhere**,
  and a new app password now send a circle TV on you back to its profile picker, still signed in to the circle, and leave one on
  anyone else alone. To sign a TV out of a circle altogether, whoever manages the circle presses **Sign out** beside it on the
  circle’s card; **Rotate** still signs out every TV. Removing someone from the hub sends their circle TVs back to the picker too.
  learned:D-PE-11.
- A circle whoever runs the hub made now stays theirs. When its last manager is removed from the hub, only that role goes; it no
  longer passes to a member, it needs no manager of its own, and it stays even with nobody in it. A circle a member made still passes
  to the person who has been in it longest, who is now told. learned:D-PE-12.
- You now get a notification when you’re made a circle’s manager, saying who made you one, or when a circle is handed to you because
  its last manager left the hub. Its switch is **Made a circle manager**. learned:D-NT-4.
- **Daily budget** (Hub → Status, at the foot of Today) and **Server name** (Hub → General) now have the same “Changed · reset” as
  every other hub setting. It shows once the budget differs from the 20,000 requests a day a new hub starts with (clearing it for no
  budget counts too), or once the name is something other than AIOHub. Tap it to go back to 20,000, or to AIOHub.
- **Hub → Status → Background work** now says it is falling behind only when work someone is waiting for had to wait. Each run of
  the background work goes to one job, and some jobs are there to use the runs nothing else needs: making fresh copies of Homes,
  keeping history safe, looking up ratings, the weekly looks. Before, any run that did anything counted, so a hub whose spare runs went
  to those jobs read as busy (“it had work in 8 of every 10 runs”) and was told to run every minute, five times the runs. Now the hub
  notes which job took each run, and for the jobs someone waits on (a sync, the daily rows, a Home change, a server move) how long
  their work waited for a run. Yesterday reads “kept up, with room to spare”, “only just kept up: Trakt sync waited up to 40 min to
  run” or “fell behind: Daily rows waited up to 5 h to run”, and the advice to run every minute comes only when such work waited too
  long three days running. **Show jobs** lists yesterday’s runs by job: the work someone was waiting on, then the work with time to
  spare. The days before this change say nothing until a day has been counted this way. learned:D-ST-3.
- A stream source added by its link now reads “Configure · Remove” on Sources, so the two links no longer run together as one phrase.
- Activity now says which version was played (“1080p · 706 MB”) when an AIOStreams app plays a title’s first version, the one it
  picks unless you choose another. Those apps name that version in a way the hub didn’t look up, so most of their plays showed no
  version; Nuvio’s and the others’ always did. learned:L-VR-02.
- A member’s page no longer holds the links of the stream sources added to the hub. A source added by its link can carry its setup
  and keys, and every member’s browser was sent each one; now they get each source’s name and description only, and only whoever
  runs the hub has the links. learned:D-AD-3.
- Each stream source you added by link is now checked every 15 minutes: the hub asks it for The Shawshank Redemption, as an app would.
  When one stops answering, or answers with no streams where it had them before, twice in a row, its row under **Hub → Sources** says
  so in one line (“Not finding streams since 2:10 AM”), with what the source itself says about it, the same line shows under Needs a
  look on **Hub → Status**, and you get one notification, under its own switch, **A stream source having trouble**. Once it works
  again the line goes by itself. Only whoever runs the hub sees it, and the source’s link is never in it. On 24 and 25 December Pithos
  stopped finding streams twice, and nobody knew for about 15 hours. learned:D-AD-2.
- Someone who watches only shows now gets films in **Recommended Movies**, chosen from the shows they watch: for each show, well-known
  films from its country, in its language and genres, the most voted first, less what they have seen or saved. They come after any
  films that come from films they watched, and only when those don’t fill the row’s first page. Before, a person who watched only
  Korean dramas, or only cartoons, had no film there at all. learned:D-PK-16.
- Each person can now read the notifications their hub sent them. Under **You**, below their notification switches, **Recent** lists the
  last 30 days, newest first: each title and words as sent, its kind, and when (“2 hours ago”, with the exact time when you point at it
  or tap it). One that reached none of their devices says so. Whoever runs the hub has the same list for the hub’s own notifications,
  under **Hub → Status → Notifications**. Each list is its owner’s alone: whoever runs the hub reads only the hub’s, and each member only
  their own. learned:D-NT-7.
- A player left on one spot is now told about properly. A player counts as left once it has kept the same spot for over 30 minutes,
  whether it says paused or says it plays without moving on. Its person hears once each time it is left: when it would use up the rest
  of their daily limit, as before, or once it has been left 2 hours whatever their limit, so someone with no limit hears too ("Strand on
  your Mac has been stopped at the same spot for 3 hours."). Two players left at once are each told. On 23 to 24 December a Mac left
  paused for 17 hours went untold: its pace alone could not use up the limit until mid-afternoon, and by then a paused Odin of the same
  person had taken the day’s one paused notice. learned:D-NT-2.
- Members can now be told about their account and circles, each with its own switch: an app signing in as them ("Odin on Living Room TV
  signed in as you at 9:40 PM. Not you? Rotate your app password under Connect."), whoever runs the hub setting, changing or taking off
  their profile PIN, someone taking them out of a circle, and, for a circle they manage, someone joining it. learned:D-NT-4.
- Every notification sent is kept for 30 days (to whom, what it said, and how many devices it reached), cleared with the old activity.
  learned:D-NT-5.
- A stream source whose addon has a setup page now shows `Configure` under Hub → Sources. It opens the addon’s setup in a new tab, and
  the new link it gives you goes in the field beside it, checked like an added source; the source keeps its place and who has it on.
  The page now sends a source’s link in the request body, so it no longer appears in request logs. learned:D-AD-1.
- Whoever runs the hub now has a switch on each device for each kind of their notifications: the hub at its daily budget, someone
  needs a hand, someone reached their daily limit, a player left paused, someone left the hub, and switched to a backup server. Every
  device starts with all of them on, and the ntfy or other address still gets everything. learned:D-NT-6.
- A show someone drops on Trakt stops giving daily rows and Recommended rows as soon as the hub hears of the drop, and their Home is
  laid out again on the next run. Before, its `Because you watched` row could stay on their Home for the rest of the day. A show
  dropped after they finished it still counts as one they watched, and keeps giving rows. learned:D-PK-13.
- `More from a director` under a content limit lists only films that person directed, rated for the limit. Before, it could list
  films they only produced or wrote. learned:D-PK-14.
- Everyone’s daily rows are picked again once, with the rules above.
- `Copy` beside the username in a person’s app login now copies it. It did nothing before. Every `Copy` on the site now goes through
  one helper, so none can be wired that way again.
- A server address, username or password (once shown) in sign-in details is shown whole at every width, wrapping onto a second line
  instead of ending in an ellipsis: on a phone, in a circle’s sheet, and beside its label on a wider screen. Invite links and recovery
  codes wrap the same way. On a phone the password now sits on its own line too, its buttons under it at the right like the
  others’. learned:D-UI-2.
- Avatar packs under Hub → General: drag a source by its handle to reorder it, as every other list on the site (the up and down
  buttons are gone). Every source is named by the name its list gives itself, or by its web address, the default gallery too. Going
  back to the default gallery alone is the `Changed · reset` beside the heading, shown only once the list differs, as for any hub
  setting. learned:D-PX-3.
- On the Picture sheet a tapped picture is shown first, large at the top, and only `Use this picture` saves it. `Choose for me` fills
  the same preview at random, again on each press, and the packs stay under it to go on browsing. learned:D-PX-3.

## 2026-12-24

- Avatar packs under Hub → General is now a list of sources. Every hub starts with the default gallery, and a hub that had its own
  manifest starts with that one. Add a `packs.json` address and the hub reads it right away and says how many packs it found; move a
  source up or down, remove it, or go back to the default gallery. The Picture sheet shows every source’s packs together, the higher
  source’s pack when two share one, and says where each came from. A source that can’t be read is named in one line while the rest
  still show, and a broken manifest no longer stops the sheet. With no sources, the sheet offers a picture link. Each manifest is read
  to 4 MB at most. The gallery link now opens the gallery’s page instead of its list file. learned:D-PX-2.
- On a phone, sign-in details keep their action buttons aligned to the right under each value, so `Copy`, `Show` and `Rotate` line up at the edge.
- Only whoever runs the hub can now add someone to a profile circle directly. A member who manages a circle sends an invitation
  instead, and the person joins once they accept it, so nobody can be put in a circle (and picked on its TV) without their say. The
  circle sheet offers Add now only to whoever runs the hub. learned:D-PE-8.
- Versions that need RequiredHttpHeaders are now asked for in Odin alone, the one app that sends those headers. Strand, Nuvio, Plezy
  and the web player no longer list a version that would only fail to play. learned:L-PL-11.
- Leaving or removing someone from a circle now says what happens: their devices go back to the circle’s profile picker, and
  changing the circle password with Rotate cuts a device off completely.
- The `blocked` table is back, empty and unused, so rolling back to a version that reads it still works.
- Profile circles on Connect use `+ New circle` and `Join with code` in the split control, matching `+ New group` and `+ New circle` elsewhere.
- Whoever runs the hub now sees whether each person has a profile PIN and can set, replace or remove it from that person’s Connect tab, without seeing the PIN itself. The `You manage this` badge is gone from the manager’s circle lists, where every circle is manageable, and stays on a person’s own Connect page.
- DiceBear Animated pack credits link as `Open DiceBear` too, and `Choose for me` now sits under the category and count lines, just above the pictures.
- The Connect sign-in details stack cleanly on phones: each code value takes a full line and the buttons sit together beneath it.

## 2026-12-23

- Add row’s Countries and languages is now a general chooser with Country and Language rows, each opening a searchable picker sheet. Every ISO country and language has generated TMDB Movies and Shows rows, with optional curated lists per country on top. Choosing Nigeria offers Movies from Nigeria, Shows from Nigeria, Nollywood and Letterboxd lists. Old Nigeria discovery ids still resolve, and existing Homes are unchanged.
- App and site fallback avatars are now the same 256 px smooth monograms with a subtle deterministic pattern that varies by name (option C). The site renders the same PNG in the browser, and chosen remote pictures still win.
- The picture sheet says `Default` or `Custom` for the current picture, and a pack’s credit links to its source page (DiceBear style options for DiceBear packs) for more control.
- The picture sheet has `Choose for me`: it rolls one picture from the open pack, the search matches, or the current source, shows it with `Another` and `Use this picture`, and saves nothing until accepted.
- The default avatar gallery now has 12 seeds per DiceBear style and a separate DiceBear Animated source: 22 styles as animated SVG links, still 12 seeds each. The animated source is optional because some player apps do not render SVG animation.
- AIOStreams apps (Desktop, Android, Web) now play the first version of an arranged list instead of loading the player and
  falling back to the version list. They name a version by its stable `aiostreams.id`; the hub's Id exchange for apps that play
  the version under the title's own id put another version under that id. AIOStreams apps get the arranged order without the
  exchange, and an exchange kept for another app is ignored and left alone. learned:L-VR-02.
- The picture picker now uses the default avatar gallery’s 78 packs (69 DiceBear styles with 8 seeds each, 8 Brand packs and Nuvio)
  and shows each multi-pack source as pack cards with a mosaic of preview avatars. Opening a card shows that pack’s full grid with
  Back to packs, and search returns matching pictures across all packs in the source. The gallery uses the same cards with larger
  six-avatar mosaics. A single-pack source keeps its category chips, including All. Old bundled avatar presets and their redirects
  are gone; chosen pictures are remote https image URLs only, and avatars crop to fill their circle everywhere, including Activity’s
  sign-in lines.
- Whoever runs the hub can now set or clear another person’s picture. Their Settings profile header matches the person’s own You
  header: the picture opens the picker, the display name is edited in place, and there is no second Display name row.
- A profile circle’s join code is reusable until its 10-minute expiry. It sits in its own card below the link, counts down, and
  says Expired when it runs out: Copy code leaves and New code becomes the main action, with no wrapping or orphaned button.
  Reading the link no longer rotates it silently: only New code or New link makes a new one.
- Leaving or being removed from a profile circle no longer signs that device out. Its circle login becomes a picker gate, so the
  remaining people can be picked without signing in again; the leaving person cannot play through the circle until they rejoin,
  and other members’ devices stay signed in.
- Custom stream sources added by manifest URL now show the manifest’s own name (Pithos, not its hostname) and description, in place
  of “Added by link.”, even when the source’s host does not allow cross-origin browser requests or the page CSP would block them.
  The name and description are read by the hub when the source is added, and existing custom sources read their description once on
  the Sources page.
- Under Hub → General, Avatar packs is now a full-width manifest field linked to the default gallery, with Save only when changed.
- Profile circles on Connect show Create and Join as one split control, with the join code field opening on Join.
- Avatar pack settings save the manifest URL for the hub, and the picture sheet reads packs without bundling any artwork.
- Add row has a general Countries and languages section, and ready-made rows can now be Letterboxd lists as well as MDBList and
  TMDB parts. Its first opt-in rows are Nigerian Movies, Nigerian Shows, Nollywood & African Movies, Nollywood & African Series,
  Best Nigerian Films and New Nigerian Cinema. Nothing changes on existing Homes.

## 2026-12-20

- The SubSource subtitle add-on’s own cue (its name, version and a supporter or donate note) is now taken out wherever it appears in a
  file, not only at the start. Its newest version also drops one at the credits and one mid-film, which were getting through. learned:D-SS-1.
- A big release that isn’t on someone’s watchlist, or from a series they watch, no longer takes their first daily row while they
  have a row of their own: it comes just after the first one. Of the 145 Homes logged from 8 to 19 December, 50 had such a release
  first; 27 of them now start with a row of their own, the release second on 26. A release that is theirs, and a row someone
  kept, stay where they are. learned:D-PK-12.
- When a person’s server is down, their apps and the site now have their Next Up and Upcoming to fall back on, not only Continue
  Watching. These three lists are kept ahead of everything else the hub keeps for a person, so a busy evening of opening titles no
  longer pushes them out, and Plezy’s Next Up is kept at all. learned:D-HM-4.
- A big release that isn’t on someone’s watchlist, or from a series they watch, now takes one daily row at a time on their Home,
  not up to three: on the busiest day logged, Homes held 12 such rows instead of 25, and two more Homes had a row of their own in the
  first three. A release that is theirs is unchanged. learned:D-PK-11.
- A film you saved before it was out now tells you once you can play it: “<title> Is Now Available”, on the devices where you turned
  notifications on, once a film. Your hub checks once a day, from the film’s home release, as your own apps would find it. Switch it
  off under **You**, as **A film you saved is out**. Films only; new episodes stay with your tracker. learned:D-NT-3.
- A film that isn’t out to watch at home yet now offers no versions, instead of fakes labelled as home releases and short clips.
  Every Streams setup the hub writes has AIOStreams’ digital release filter on for films: a film of the last year is held back
  until TMDB lists a digital, disc or TV release anywhere. Episodes and older films are left alone. Every setup is written once.
  Measured first on 160 of the family’s films: the 14 held back are all still in cinemas or not out. learned:D-VR-1.
- Activity remembers whom you last picked under **Show**, on each browser, so the Activity link opens on that group or those
  people instead of everyone. Someone since removed drops out of it; **Clear** goes back to everyone. learned:D-AC-5.
- Someone playing in two places at once now reads “watching on 2 screens”, not “2 devices”: a screen is one app on one device, so
  two apps on one laptop count as two. A week’s summary counts screens too. learned:D-AC-5.
- Continue Watching, Next Up and Upcoming on a person’s Home here no longer go blank when their server can’t be read. Their apps
  already got the hub’s copy of these lists when the server was down; the site showed “Couldn’t read this just now”. Now the site
  shows that same copy, with how old it is (“As it was 2 h ago”), and where they got to in each title is what the hub has heard
  since. A list for one show or one library is never used in place of the whole list. learned:D-HM-4.
- Apps that show Continue Watching on each of your rows' pages, as Plezy does (“Continue Watching in …”), no longer repeat the same
  list under every row. Continue Watching and Next Up stay on your Home as before. learned:D-CW-1.
- A daily row’s own options (use another of today’s picks, keep one, “Not from … again”, Allow again) now need Arrange their Home on
  the hub too, as they already did on the screen. learned:D-PE-7.
- A show’s Play button in apps that ask the hub for that show’s next episode, like Plezy, now offers the right one. Before, it could
  offer an early episode that was never marked watched, even after you had watched well past it. Now the hub checks your server’s
  answer against the usual rule (the episode after the furthest one you’ve watched) and gives that one when the two differ. This is
  for now: the hub stops doing it once the server answers this way itself. learned:D-AM-2.

## 2026-12-19

- A player you’ve closed, or moved on from, no longer shows as still watching. Before, a phone locked with the player paused stayed
  under Watching now for 45 minutes, beside the screen you carried on with (“watching on 2 devices”), and when the app was opened
  again and said it had stopped, the hub could miss it. Now a paused player that has gone quiet leaves Watching now as soon as you
  play something else, on any screen, and an app saying it stopped always ends its play. A player still open and paused, like Odin
  on a Mac, stays. Activity, the People page and the paused-player notification all go by the same rule. learned:D-ON-1.

## 2026-12-18

- A play is no longer lost when the hub can’t tell what it is. Before, a play an app reported could reach the person’s own server,
  and show in their Continue Watching, yet be missing from Activity: when a report named its title in a form the hub didn’t read,
  or when their server didn’t say the title’s name in time, the hub let the report go unnoted. Now the hub reads both forms, notes a
  play whose name it doesn’t have yet and names it as soon as it can, and logs any report it still can’t note. learned:L-RP-05.
- Daily rows now go down Kinds of pick. Before, a kind’s place in the list only added a few points to each of its picks, so dragging
  a kind changed little that you could see. Now two things decide a daily row, each in one place. The hub decides whether a pick is
  worth a row: it must be about what you watch, or timely, and something of the moment (a release, someone remembered, the season)
  only while its moment lasts. Your order decides which comes first: the first kind with something worth a row takes Row 1, and so
  on down, three of a kind at most. Right after you finish something, the rows from it come first for about half a day. Something on
  Home three days running steps aside for a day. A new hub’s order starts with what has its moment, then what you just watched, then
  the rest. learned:D-PK-10.
- Kinds of pick now shows the day itself, kind by kind: what each kind found today (“Your genres · Drama”, “Before a big release ·
  Dune: Part Three”), the rows it holds, or why it has none (“No row left today”, “Not strong enough today”). Drag a kind and the
  rows are laid out again at once. The separate Today list is gone, so the day is said once. Your genres and Something different
  now give rows when you put them high; before, they almost never could. learned:D-PK-10.
- The daily picks on the hub’s and a group’s Home show their posters, Christmas films and the year’s best too. A person’s Continue
  Watching, Next Up and Upcoming show their posters as their Home opens, without a tap. learned:D-HM-4.
- Notifications, when they are on here, say so first: “On · this device, 1 other device and ntfy.sh”. learned:D-NT-1.
- SubSource under Sources says less: who sees what, and where to get a key.
- The count of which audio and subtitle tracks apps report has ended. Only Odin reports them; Strand and Nuvio never do.
  learned:L-PL-10.

- A paused group now quiets its members’ notifications, as pausing one person always has. Someone in a paused group is no longer told
  their daily limit is near or reached, that Trakt needs them to sign in or isn’t taking their plays, that an app isn’t sending their
  progress, or that a player was left paused. Once the group’s pause ends, anything still true is told as usual. What they ask for
  themselves (Send a test) and Watch Together’s notes from other members still reach them, paused or not. learned:D-NT-2.
- A paused group counts as paused everywhere else too. Needs a look no longer says “Reached today’s limit” for someone whose group is
  paused, on the page or in a notification to whoever runs the hub. And in a watch session, someone whose group is paused no longer
  has the session’s plays added to their history, their own server or their Trakt, just as when they are paused themselves.
  learned:D-NT-2.

## 2026-12-17

- Your year. From 26 Dec, each person’s Activity starts with their year in review: how long they watched, their top titles, their
  biggest month, binge and latest night, who they watched together with most, their first title of the year and how many they
  downloaded. With Trakt connected it covers the whole year, read from their Trakt history in the background and merged with what the
  hub saw; without it, the time since they joined, and it says so. Only they and their manager see it. From 26 Dec to 10 Jan the ten
  titles that made their year fill their first daily row place (the other places are picked as usual; no daily row place, no row), and
  on 26 Dec in the evening, in the hub’s time, people with a real year (10 hours or 10 titles) get one notification, “Your 2026 Is
  Ready”. Background work has a row for each. learned:D-YR-1.
- Today, on a person’s Home tab above Kinds of pick: everything the day had to choose from, in one list. Their daily rows come first,
  in their order on Home, then a line where the rows end, then the rest, best first. Each line says where it landed (“Row 2”, “6th”)
  and why, in a few words: a kept row says “Kept”, and one left out says why, such as “Already three of this kind”, “Same title as Row 1
  and Row 3” or “Not strong enough today”. A row’s line opens that row. Each kind in Kinds of pick now says only where its best landed,
  and dragging a kind lays Today out again at once. Whoever runs the hub sees the same on each person’s page. learned:D-PK-9.
- A new kind of daily row, Best of the year. From 15 December to the 31st it offers two rows, “Best films of 2026” and “Best shows
  of 2026”: what came out that year with the best reviews on TMDB and enough votes behind them, out to watch now, less what that
  person has seen and within their content limit. It counts for more each day towards the 31st, and for more again when much of it is
  in the genres they watch most. It is on for everyone and sits right after Seasonal in Kinds of pick; anyone who moved other kinds
  keeps their order. The rest of the year it has nothing, and Kinds of pick says “Back from 15 December”. Everyone’s daily rows are
  picked again once. learned:D-PK-8.
- Every list of people has one order: groups as you put them with Reorder groups, and people A to Z by name within each group, whatever
  the case or accents. People, Activity’s Show, Watch with, Start from when adding someone, Sign this TV in as…, Advanced’s setups and
  Needs a look all read it the same way. Activity’s Show, Start from and the TV’s picker list people under their group’s name once
  there is more than one group; Watch with names no group. People used to be listed in the order they were added. learned:D-PE-6.
- A site that isn’t taking new hubs says so with two ways on: Try the preview, on the same site, and run your own, which opens the
  setup guide.
- A fake of a film still in cinemas goes below the other versions. While TMDB lists no release of the film to watch at home (digital,
  disc or TV, in any country), a version that says BluRay, WEB-DL or WEBRip goes down, and a copy filmed in a cinema keeps its place.
  A series’ first film offered for a later one, under the shorter name the later one holds, goes down too when its length or its year
  says it is the other film. For a film out in the last half year the hub asks TMDB for its release dates and its series, kept for
  the hub, and asked again after a day while no home release is listed. learned:L-VR-01.

## 2026-12-16

- Kinds of pick follow Arrange their Home, not Change playback. They are part of Home, so someone allowed to arrange their Home can
  reorder the kinds, switch them, and use Less and Don’t pick on a daily row, with Change playback off. Those changes used to fail for
  anyone without Change playback. Without Arrange their Home, Kinds of pick shows the order and which kinds are on, with a line saying
  changing Home is turned off, and a daily row’s sheet has no Less or Don’t pick. Playback settings still go with Change playback.
  learned:D-PE-5.

## 2026-12-15

- Two Nuvio screens stay signed in side by side. Nuvio sends the same device id from every install, so signing in on a second screen
  used to sign the first one out, and the first one’s name under Devices was lost. Now, when someone else on the hub signs in from that
  device id too, each sign-in gets its own line, with its own name, renamed and signed out on its own. An app that sends an id of its
  own still replaces its earlier line when it signs in again. learned:D-PE-4.
- The preview shows real titles with their real posters: each row holds what a real Home's row holds, a daily row what its pick comes
  from, and a kids limit kids’ titles. Posters come from Better Posters, or TMDB with Plain, and the preview credits both. Its servers
  are real ones too: the public servers with the uptime tracker’s figures from the day it was recorded, and the server that fails is
  one the author runs. Its people are Nora, Theo, Keji, Jonah and Priya, and the docs’ pictures are made from it again, each cropped
  to what it shows.
- On a phone, a daily row’s "Daily · Row 1" pill sits under the row’s name and line, so the name keeps its width. It used to sit
  beside the switch and squeeze the name to a word a line. Wider screens are unchanged.
- Watching together, a play that stops counting for you stops on your own server and Trakt at once. When you leave a watch session,
  or it ends (ended by whoever started it, or by itself), what was still playing for you from someone else’s screen is stopped where
  it had got to, on your own server and, with your Trakt sync on, on Trakt. It used to stay "watching" there for about half an hour,
  until the hub noticed it had gone quiet. Nothing is marked watched by it, the person who was playing it plays on, and anything you
  play yourself is left alone. learned:D-WT-1.
- Docs for the people in a hub. Your first day, A family’s evening, Watching together and Your apps tell what happens, from opening
  your link to the end of an evening, and what to set in Odin, Strand and Nuvio. A member’s page links to them: What to expect and
  Set up your app, under You and under Devices. The account page of whoever runs the hub has Help, to the docs’ home. Privacy opens
  with In short and Who sees what, in the same words as Your first day.
- The short clips a title plays instead, when it isn’t playing right now, when today’s limit is reached, or while another screen leads
  your watch session, have a new look: the hub’s dark theme with its icon, the message in bold and what to do next in grey below it,
  6 seconds each. The watch-session clip now says what its version says: "Another screen is leading your watch session. Leave the
  session to play something else." Each clip is made from the same words the hub shows, so the two can’t drift apart. learned:D-WT-1.
- Watching together, a stop lets go at once. When the play leading your watch session stops, whoever presses play next has it
  straight away. It used to stay with that screen for a minute, so someone switching to their own pick got the watch-together clip
  if they tried in that minute, and every switch seen was tried 3 to 5 seconds after the stop. The screen that stopped is never held
  if it carries on within a minute (a seek, the next episode): it keeps the watch session if nobody else started something meanwhile,
  otherwise its play counts for that person alone. Opening a title, an app asking for its versions, or reading its file no longer
  counts as playing at all: only pressing play leads. Moving a film to another of your screens now carries the watch session over at once (it counted for nobody
  before) and tells nobody, and every change of who’s playing is told, however soon after the last. learned:D-WT-1.

## 2026-12-14

- Watching together, a title’s page left open no longer keeps someone else from playing. Odin asks for a title’s versions as its page
  opens and again while it stays open, and the hub took that as a play, so a page open on one profile held the watch session against
  another pressing play, which was given the watch-together clip for about two minutes. Now a page holds it only loosely: anyone else
  in the watch session can open another title and play it at once. It holds firmly once something actually plays there, and a
  minute after a play stops, as before, so a seek or the next episode carries on. The version you’re given while it’s held now says
  who leads it: "Ben is leading your watch session.", or "Your other screen is leading your watch session." when it’s a device of
  yours, then "Leave the session to play something else." learned:D-WT-1.
- Watching together says who is leading. Whoever takes the watch session hears "You’re leading your watch session with Ada.", and
  everyone else "Ada is playing Blade Runner." each time it really changes: another person, another screen or another title, never
  the next episode or a seek. It was at most one note in 5 minutes, so a second switch went unsaid. The starter hears "Dune won’t count
  for Ben: it’s over their content limit.", and joining from the notification says "What Ada plays now counts for you too."
  learned:D-WT-1.
- Continue Watching, Next Up and Upcoming look like the player's own Home when you open them: three shelves of posters, each
  named with how many it holds. A card shows the show or film, its season and episode, and for Continue Watching how far in, with
  a thin bar under the poster. An upcoming title has the day it comes out on its poster. On a phone a shelf scrolls sideways; on a
  wider screen it wraps. An empty shelf shows blank cards and says so. learned:D-HM-4.
- Every row on a Home keeps the place for its pictures. A row with nothing to show there, such as one each person fills for
  themselves on the hub's Home, shows blank cards, as a switched-off row does, so every name lines up. learned:D-HM-2.
- Continue Watching, Next Up and Upcoming are one locked entry first on Home, as the player adds them itself, each app its own way,
  so the rows you arrange stay where they are. On a person's Home it opens one sheet with the three, read from their own server at
  that moment: what they started, the next episode of each show, and what's coming out soon with the day it does. learned:D-HM-4.
- Activity keeps up while someone is watching: with something playing and the page in view, it brings itself up to date every
  minute, so Watching now moves on without a reload. Earlier weeks you scrolled to and anything you opened stay as they are; it
  stops while the page is out of sight, and once nothing is playing. learned:D-AC-4.
- Continue Watching and Next Up show on a person's Home as two rows of their own, first and greyed, as the player adds them itself.
  Open one to see what it holds right now, read from that person's own server at that moment: each title, which episode and how
  far in, with its picture. The manager can open anyone's, and everyone their own. Nothing is kept. On the hub's and a group's Home
  they stay one line, since they are each person's own. learned:D-HM-4.
- Watching together, someone's own Activity says whom a play counted for them is with from its first moment. It could take a few
  seconds, while the hub asked their server about the title, and a look in those seconds showed the play without "with". learned:D-WT-1.
- Your Watchlist, Recently Watched, Up Next and your For you rows (Right now too) are up to date every time you open Home. The hub
  had told AIOMetadata to keep its answer for these rows for 5 minutes to an hour, so something you just watched or added could take
  that long to show even though the hub already knew. These rows are now asked of the hub at every open. Recommended, New for you,
  your Trakt lists and the rows that are the same for everyone keep their times, since what fills them changes on a clock anyway.
  Everyone's Home is brought up to date by itself after the update; nobody needs to save anything. learned:L-AM-08.
- Up Next is right the first time you open it after finishing an episode, with Trakt connected. The hub reads your Up Next from
  Trakt as soon as Trakt takes the finish, where before the first open showed the list from before and caught up only on a later one.
  One Trakt call a finished episode. learned:D-GR-1.
- Up Next after finishing something Trakt doesn’t hear of, and Recommended after a change to someone’s content limit or Watched
  titles, are worked out on the next run at any hour. Before, a change made between midnight and 4:00 AM UTC waited for 4:00 AM.
- Something sent to Trakt late, after the app had its answer, makes someone’s Home copies again only when it changed a list their
  rows come from (their history, watchlist, dropped shows or one of their lists). Starts, pauses and stops no longer do, which saves
  calls to AIOMetadata and to their own server.
- The source graph says how each change reaches what depends on it: at once, or by a tick (an age found by an open, a free run,
  AIOMetadata’s own cache), and every mark is written from one place (docs/graph.md, step 4).

- Watch together: a pause now holds the watch session on every app. Nuvio says nothing more once paused, so its pause let another title
  through after 5 minutes; now a paused play holds until its screen stops or the watch session ends by itself. A play already going
  when someone joins no longer takes the watch session: only a play started after that does. Whoever's play becomes the watch
  session's is told too: "You’re playing for your watch session with Ada and Ben." And two of someone's devices with the same name
  are now two screens, each held or let through on its own. learned:D-WT-1.
- Playing on two devices: the last one you used wins. A player left paused on one device while you go on on another no longer sends
  your Continue Watching, Trakt or your own server back to where it sits, and no longer undoes a finish there; its stop goes no further
  than its own line on Activity. Pressing play or seeking on it takes the title back to it. With one device nothing changes.
  learned:D-PB-1.

## 2026-12-13

- Home: every Home is now kept as its changes to the Home above, part by part, the same way settings are. A row's switch, name, place
  and Shuffle, and each folder's place, name and switch, follow the hub's or the group's Home until changed on this one; each row
  says whose it follows ("Everyone", or the group's name) or "Changed · reset", and so do its name, Shuffle and folders in its sheet.
  A change on the hub's or a group's Home now reaches every Home that has not changed that part: a row added there simply arrives,
  where before a Home with any change of its own heard nothing more. Dragging a row moves that row alone. A row added on a Home says
  "Added · remove". The dots and their words ("Moved here", "Renamed from", "Switched off here") and the dimmed "New on" rows are gone.
  Kinds of pick work the same way: each kind's place is the level's own or follows the order above. Homes saved before were each
  turned into their changes once, so nothing changed in anyone's apps today; a few parts nobody chose may say "Changed", and
  `node scripts/homes.mjs` lists them to reset. learned:D-HM-1.
- Watched: playing the short clip the hub shows in place of a title (paused, past the daily limit, or held by a watch session) no longer
  marks that title watched. Strand ticks any file it plays to the end, the clip too, and the hub took that as the person's own tick,
  here, on Trakt and on MDBList. Now what that device sends about the title for 10 minutes after the clip (its play reports and ticks)
  belongs to the clip and is dropped, until it is given the title's own versions or file. A tick after that counts as before. learned:L-MK-03.
- Trakt: a change Trakt refuses because the person's account is locked, a list or their watchlist is full, or the hub's own Trakt app
  is refused, is now kept and sent once Trakt takes it, however long that is, instead of being dropped. A finished watch keeps the
  time it ended. A full watchlist holds back only the adds to it; plays go on. Their page says why, with how many changes wait.
  learned:D-ST-2.
- Audio: Odin now starts a film on the same audio track as Strand, the one your Audio setting picks (the original language unless you
  chose otherwise), when Odin's own Preferred audio is on No Preference. Before, Odin took the track the file marked as its default,
  such as a dub. learned:D-AU-1.

## 2026-12-12

- Servers: an old setup left on a server that later became next in line on the list is now removed like any other old setup, and
  counted on the Servers card until it is. It was kept for a reuse that was never built. learned:D-FO-2.
- Notifications: a member with a daily limit is now told when a player of theirs, left paused and still reporting, would use up the
  rest of today's limit before it starts again: "Strand on your Mac has been paused for 4 hours. Leave the player to save your daily
  limit; you’ll pick up where you left off." After 15 minutes paused at the earliest, once for each device while it stays paused, with a
  switch of its own, A player left paused. A Mac asleep with a player open is not said. learned:D-NT-2.
- Versions: during the few minutes a Home server is failing, before everyone is moved to the next one, a title's versions still come
  with the right file first, and they stay that way right after the move. Until now they could come in the server's own order then.
  learned:L-AM-02.
- Activity: an episode whose length is not listed yet now says where it stopped or paused as a time, such as "stopped at 48:40",
  instead of nothing. It never says finished without a length. A new show's later episodes can go weeks without one.
  learned:L-MK-02.
- Watched: when an episode has no listed length, the hub now takes it from the version being played, as the app was given it,
  and looks the listing up again each time someone sits down to play it. Once it has a length, those plays are drawn, finished and
  counted as watched like any other, earlier plays of it included on Activity. A length the hub already has is never changed.
  learned:L-MK-02.
- Subtitles: an ASS subtitle file now always reaches the app exactly as it came, drawn signs included. Apps that ask for ASS draw those
  shapes properly; the drawings are still taken out of subtitles converted to SRT, WebVTT or Jellyfin's JSON, where they could only
  show as numbers. learned:L-PL-08.

## 2026-12-11

- Subtitles (owner, 11 Dec, Attack on Titan in Strand): a drawn sign no longer shows as a wall of numbers in subtitles from a subtitle
  source. Anime signs are often a drawn box written as commands and points ("m -217.5 -319.5 l ..."); an app that shows subtitles as
  plain lines printed them. The hub now takes those drawings out of every subtitle file it passes on, in ASS, SRT, WebVTT and
  Jellyfin's JSON, and leaves every other line exactly as it was. A file's own subtitles are read by the player straight from the file,
  so the hub cannot clean those: in Strand, "Keep original ASS styling" draws them properly. learned:L-PL-08.
- Subtitle names: a file's own track named by its language and format, such as "English ass Forced", now reads by its title, such as
  "English · Full", for every subtitle format. Forced is left off where the title says it holds every line, since releases often flag
  their full track forced by mistake. learned:L-PL-08.
- Strand no longer lists a file's own subtitles twice. It shows them under "In this file" from the file itself; the copies it also
  listed under "Downloaded" could not be fetched (the person's server has no file for them), so they are left out for Strand only.
  Strand picks its starting subtitle itself, not by the hub's choice: the hub picked the full English track for that episode, and
  Strand started the signs and songs because the release flags its full track forced. learned:L-PL-08.
- Status, Notifications (owner, 11 Dec, on his iPhone): the card no longer folds away how to turn notifications on for this device.
  It folds to one line only once this device has them on (or the browser can't show them at all), and nothing is failing. Until
  then it shows this device's Turn on notifications first (on an iPhone in Safari, how to add the hub to the Home Screen), then the
  address they also go to. An address with nothing sent to it yet is no longer shown as trouble: nothing went wrong. learned:D-ST-1.
- Home, daily rows: the pill before a daily row now says "Daily · Row 2" (was "Picked · Row 2"), and a new one waiting for its
  first pick reads "Ready soon" (was "Picked soon"), in the house words (learned:D-UI-1).
- Docs brought in line with what the hub does (a docs audit, 11 Dec). Privacy: the Refresh address is under Hub, Status and is called
  at once after each Home change (not at most every five minutes); the manager's notifications list now names "Their apps can’t
  sign in", an app that stopped sending progress, and the hub's own lines (a backup, the database, the hub's Trakt app, old setups,
  the budget and a busy day), and no longer "their history isn't going through" (Background work says that; it is never told); the
  notification address is on the Notifications card; the watch-session hold names nobody, a play's screen keeps the watch session
  for a minute after it stops, and your own play on your own screen is the only one in your history while it plays; "daily rows"
  in place of "picked rows" and "the Right now row"; and the one read of someone's Trakt history the hub makes to check a late
  finished watch, so it is never added twice. Features, Flows, Failover, Limits, Rows and How it works follow (the same late
  finish; the member's message about history not back yet; a watch-session notification titled "Watch Together"; how often each
  member notification comes; a finish re-picks at once and the order rolls at most hourly).
- Watching together, Activity (owner, 11 Dec): an entry now names exactly who was there for that stretch. Before, an entry carried
  on whoever had been in the watch session: a film watched on after End (01:36 to 03:02, the watch session ended at 02:12) said "with
  Family TV" all the way, as did one where Family TV joined and left within seconds. Now, when someone leaves or the watch session
  ends (End, 45 minutes with nothing playing, 8 hours), every entry tied to it closes at that moment, for everyone in it, and a play
  that goes on becomes a new entry from where the last one ended, with whoever is still in it, or nobody once it is over. The one who
  left has their entry end when they left. Joining late splits nothing: a late joiner counts from the start, so their name is simply
  on the entry. A finish lands on the entry where it finished; Not me on a split entry takes that entry alone; Trakt still hears one
  play (a few minutes after a split are not "too little to count"). A watch session left with only its starter now ends by itself then,
  telling nobody more (they were just told who left). learned:D-WT-1.
- Watching together, who is playing (owner, 11 Dec): when the play that counts becomes someone else's (the first play, or another
  screen taking over once it was free) or another title (a film or show, not the next episode), everyone else in the watch session
  gets "Now playing: Blade Runner, on Ben’s screen." ("Now playing: Late Show S1 E3, on Ben’s screen." for an episode). Never for a pause, a seek, the next
  episode or the same screen starting again; at most once in 5 minutes each; no buttons, a tap opens their page. learned:D-WT-1.
- Watching together, Not me is a real undo (owner, 11 Dec): it took the play off their history here and their Trakt, but left their
  own server as the session had left it, so their apps still showed the title watched, or resumed from where the others stopped, and
  Next Up had moved on. Now their server is put back too: the watched mark the session set goes, unless they had it watched before (a
  rewatch keeps its mark and their earlier history), and where it was left goes back to where it was before the session wrote it
  (noted then), or is cleared. Only when nothing of the title was played after it, so on a split play Not me on an earlier stretch
  touches nothing there. Their MDBList follows their server. learned:D-WT-1, learned:D-MD-A.
- Finished now means 80% of a title's listed length everywhere the hub decides it (owner, 11 Dec), the line Trakt and MDBList already
  count a watch from. Before, the hub said finished from 90%, so a stop between 80% and 90% was watched on Trakt and MDBList but
  "stopped at 89%" on Activity, with no finish: no daily rows worked out again, nothing ticked for the others in a watch session. Now
  Activity says finished from 80%, Recently Watched and Up Next follow, a page the hub stands in with while AIOMetadata is down marks a
  title watched from 80% (it waited for 100%), and copying history from a server takes a title at 80% to 100% as watched (it was
  dropped). A file that runs longer than listed is finished as before, near where earlier plays of it got to. learned:D-MK-1.
- A play left running in an app that went quiet is still stopped on Trakt after half an hour; one stopped from 80% (a watch on Trakt)
  is now remembered as one. Before, the app's own tick a little later added a second play to their Trakt history, Not me (watching
  together) couldn't take it off Trakt, and the daily look didn't know the hub had told Trakt of it.
- Activity shows when an app sent someone's progress and then kept playing without it (Strand on a Mac did: it said stop 7 seconds in,
  then played on for 45 minutes): "kept playing about 45 min without sending progress", and "marked as watched" on the same line when
  the app ticked it, which is its finish. Without a tick it shapes suggestions, as a play an app never reported does, and is never
  marked watched. A play an app ticked as watched now always shows, however short. When an app does this twice in a week, Needs a look
  says so ("Looks like they’re watching on Strand on Mac, but it stops sending their progress partway through."), and they get their
  own "isn’t sending your progress" notification, without waiting three days as for an app that sends nothing. learned:D-DL-2.
- For four weeks (to 8 Jan), the manager can read counts of where plays stop between 70% and 95% and what came next, to check the
  80% line against what people do. Counts only, worked out from what is kept anyway.

- Right after someone finishes something, their daily rows are worked out again at once, and the new rows are sent to their
  apps' Home within seconds (owner, 11 Dec: "right after you finish something you're back on Home deciding what next"). Before,
  that waited for the background work's next run and the run after it, 5 to 10 minutes. When it can't be done at once (late at
  night before the day's picks, say), it happens within minutes, as before. What they just finished now counts as timely, so its
  row ("Because you watched", More from its series, its director or an actor in it) comes first, above the day's usual leaders,
  and moves down as the day goes on: by the next day it sits where it normally would. Still up to three times a day, and a title
  finished again counts once. When each app shows the new rows is up to the app (Nuvio with a refresher, within a minute).
- Daily rows are picked once a day, but what makes a row timely now rolls with the clock (owner, 11 Dec: "be true to the order"): a
  release coming nearer, someone remembered or in the news, the season's heart, a fresh watch fading. When that would change the
  order, Home is laid out again from the day's rows, at most once an hour, with nothing looked up, and the apps are sent it only
  when the rows changed. On the days logged on 8 and 9 Dec that is 1 or 2 people of 12 a day. A row swapped in by hand stays until
  the next pick.
- At most two daily rows come from one title they watched ("Because you watched", More from its series, its director, an actor in
  it): the third place goes to the next best row. Everyone's rows are picked again once with these. learned:D-PK-7.
- Home, switched-off rows (owner, 11 Dec): a row switched off now stays in the Home list where it is, greyed, with its switch off.
  It can still be dragged, so the order can be planned, and opened; nothing is hidden. The "Switched off" part of Add row is gone
  (and the list of them on the page for someone who may not add rows): Add row lists only rows the Home doesn't have. A row's sheet
  no longer has Show on Home; the switch on its line is the one. Remove is only for rows someone added (built-in rows have just the
  switch); it no longer asks first, and its toast has Undo, which puts the row back where it was with its settings. Its sheet says
  "Just want it hidden? Use its switch instead." Daily rows have a switch like any row, and "A daily row" in Add row always adds
  a new one at the top. learned:D-HM-3.
- After someone finishes something, their daily rows are worked out again by the same rule as the daily pick (owner, 11 Dec): each
  row the best left, the best highest, kept rows where they are. Before, only the bottom row not kept was picked again, so a new
  "Because you watched" that beat the second row still went to the bottom. Now it goes where its score puts it and the rows under it
  move down one; a row that scores under everything on their Home changes nothing; a row with nothing good enough that day is
  filled if what they finished brings something that is. The run works out only what the finish can bring
  (Because you watched, a series, a director, an actor) and takes the rest from the day's options, so it reads less than before.
  Still up to three times a day, and a title finished again counts once. The row's sheet says so: "After you finish something, your
  daily rows are worked out again, up to three times a day." learned:D-PK-6.
- Subtitle names (owner, 11 Dec): a subtitle from OpenSubtitles without a release name now says where it came from in Strand too
  ("English - OpenSubtitles"), as SubSource's do; other apps show "English · OpenSubtitles". learned:L-PL-06.
- Subtitle names (owner, 9 Dec): Strand listed a file's own subtitles as "English subrip" and "Italian subrip Forced", as the
  person's server labels them. They now read "English" and "Italian · Forced" in every app; a track whose name says more (a
  release's) stays as it was. learned:L-PL-06.
- Odin's live connection (its socket) now opens on Odin 1.2026.308, which signs it in by a header alone: the hub passed a socket on
  without its sign-in, so the person's server refused every one, and each refusal could cost a fresh sign-in there (about 24 s). The
  sign-in is now carried as on any request, as the person's own at their server, and nothing else of the app's; later Odin builds,
  which sign in in the address, connect as before. learned:L-PL-07.
- The hub's error lines in its Cloudflare log now say which kind of request each came with, in a fixed word (`versions`, `items`,
  `stream`, `episodes`, `api:people`…), never an id, a hub code or an address: on 7 December they said "front" and nothing more,
  and which route had failed had to be worked out from the request log by the second. A failure in the site's own API logged its
  whole path, which could hold a person's id; it now logs that word too. Worked out only when a line is written. learned:L-CF-03,
  PRIVACY.md.
- Opening an episode of a long show costs the hub far less. Its own look-up for ordering the episode's versions (which are probably
  another title) now asks the person's server for that episode's season, and the show's first and last seasons for the years it
  aired, instead of the show's whole episode list, and keeps each season's for the next episode. On a show of 1,500 episodes (4.7 MB
  as AIOMetadata lists them), the first episode opened reads 0.58 MB and takes about 1 ms of work instead of 4.7 MB and 11 ms; an
  episode of another season then reads that season's list alone. The order is the same but in one way: a version is judged to carry
  another episode's title against the titles of its own season only (in the versions study's 125 episode lists this changed one
  version: a special's right file, which carried the title of season 1's first episode, is no longer moved down). learned:L-CO-04.
- Trakt, a finished watch held up by faults (owner, 11 Dec): when sending a finished watch met a fault on Trakt's side, it may have
  got through anyway. If it is still waiting two minutes after it ended, the hub now first looks at that person's Trakt history,
  five minutes after the try that met the fault, so Trakt has had time to show it. If the watch is there, nothing more is sent. If
  it isn't, it is added to their history dated when it ended, not when Trakt finally takes it (hours late after an outage). If
  Trakt doesn't answer the look, the hub tries again later. A watch held up only because Trakt asked the hub to wait goes as before,
  straight to history dated when it ended. learned:L-TR-03.
- Watch together, one moment for the hand-over (11 Dec): when the playing screen stopped, another member's other title was let
  through at once, but the hub kept the old screen as the one that counts for five more minutes. A seek far (sent as a stop and a new
  start) or the next episode then made two titles play in one watch session, the second marked watched for nobody. Now the screen
  that stopped keeps the watch session for one minute, during which others stay held and it alone can go on; after that, or after 5
  minutes with no word from its app (the slowest app reports about every minute, paused too), the next play anyone presses has it at once (taken when its versions are asked for), and
  everyone else, the old screen too, is held for other titles. Two pressing play at the same moment: one has it, the other is held.
  The gate and the claim now share one rule, so they can't disagree. A pause still holds, as a paused app keeps reporting.
  learned:D-WT-1.
- Watch together, a member on a play of their own (owner, 11 Dec), one rule whatever the title: while someone's own play goes (a
  stream the hub couldn't stop, or the same title on their own screen), the watch session's play is not put in their history beside
  it. Once theirs stops, or has not been heard from for 5 minutes, the session's play counts for them again from then; of the same
  title it carries on their own entry, so there is one, not two, and that entry has no Not me (they were there). learned:D-WT-1.
- Watch together wording (owner, 11 Dec): the gate's version and its clip now say "Another screen is playing for your watch session.
  Leave it to play something else." The clip is 3 seconds, not 8. The notification for a play refused is titled "Watch Together", as
  the others are (an iPhone cut "You’re watching together with Family TV" short), and names whose play it is: "Family TV is playing
  for your watch session. Leave it to play something else." Watch-session notification titles are in title case with no full stop,
  as Apple's guidelines have them: "Watch Together", "You Left the Watch Session", "You Joined Ada’s Watch Session"; the text under
  them is unchanged.

- Watch together, answering an invite from the notification (owner, 11 Dec): on Android and computers, "Ada wants to watch together.
  Join?" now has Join and Not now buttons. Join joins from there and says "You joined Ada’s watch session"; Not now declines and
  closes quietly. Each answers that invite alone, never another one waiting beside it or a later one. When it can't be done (signed out
  on that device, the watch session over, or answered already), it opens their page instead. An iPhone shows no buttons, so a tap opens
  the page there, as before. learned:D-WT-1.
- Watch together wording (owner, 11 Dec): "counted" was the hub's word, not a person's. The card says "What plays is marked watched for
  everyone in it." and "Pick who you’re watching with. Once they join, what you play is marked watched for them too."; the starter is
  told "Ben is left out: Late Show is over their content limit." ("Priya and Jonah are left out: ... over their content limits."); Not me on a play that wasn't
  shared with them says "That play wasn’t shared with you."
- Plain words (owner, 11 Dec): the hub's own words for things are replaced, on the site, in the apps' messages and in notifications, by
  one house word each (learned:D-UI-1). "Played here" is "your apps" ("Trakt and your apps"). Picked rows are daily rows ("A daily
  row", "Your daily rows also learn from what you watch on Trakt"). "Not picked from" is "Left out of your daily rows", with "Allow
  again" (was "Count again"); "Higher in this list wins more often"; "Downloads shape your daily rows, but are never marked watched or
  sent to Trakt or MDBList." An app that stopped reporting plays is "Looks like you’re watching on Strand, but it isn’t sending your
  progress. Check it’s up to date." (its switch "An app isn’t sending your progress"; the manager's line "Looks like they’re watching on
  Strand on Mac, but it isn’t sending their progress"). Servers: in use, backup, working ("Backup · Ready", "Yeb is now in use for
  Home: Midnight stopped answering.", "Yeb isn’t working: Home has one backup fewer."); the manager's notification titles are Switched
  Servers and Needs a Look (were It acted, It needs you); every notification title outside watch sessions is in title case
  ("Daily Limit", "Your Apps", "Notifications Are On", "A Test"). "Bringing in history" is "Copying watch history"; the database line is
  "AIOHub has used 72% of today’s database allowance." Members no longer read of servers, debrid or the hub's budget: their daily
  limit shows as hours ("About 3 hours a day"), a profile still being set up says "It’s still being set up. If this lasts, let whoever
  runs the hub know.", and their history not back yet says "Some of your history isn’t back in your apps yet. It keeps trying by
  itself." A TV sign-in the server refuses says "Couldn’t sign in just now. Try again in a few minutes."
- Someone's apps that keep failing to sign in (owner, 11 Dec): each sign-in their server refuses, or the hub's brake holds, is noted; once
  it has failed for half an hour with none getting in since, Needs a look says "Their apps can’t sign in. Check their account on the
  streaming server." and the manager is told. The next good sign-in ends it. learned:D-ST-2.
- History copying stopped for a day, and history not yet back after a setup was made again, left Needs a look and its notifications
  (owner, 11 Dec): both put themselves right. Background work says each, by name. learned:D-ST-2.
- A row's picture is what it holds in the apps (owner, 11 Dec): a single list added as a row of its own (shared or not) shows its
  titles' posters, as any row of titles; on the hub's or a group's Home its posters come from someone who follows that Home under its
  content limit. A collection (My lists, Lists I liked, Shared by a name) shows its lists' pictures stacked as posters are, up to three.
  learned:D-HM-2.
- Backups (owner, 11 Dec): the card says "You last downloaded one 7 days ago." (or today, yesterday, "You haven’t downloaded one
  yet."), not "Last one made", which read as the site making them. Needs a look asks for one after 7 days, not 30: "No backup downloaded
  in 7 days.", in line with the database's own 7-day restore window.
- Needs a look, and its notifications, hold only what someone can do (owner, 11 Dec). A person's Trakt sync is a line only when Trakt
  wants them to sign in again, or when MDBList refuses their key. Trakt or MDBList not answering, or Trakt asking the hub to wait, is
  no longer "Their Trakt sync isn’t going through." after an hour, nor the MDBList key line: it goes by itself. Background work's
  Trakt line says what waits, once: "3 changes waiting for Trakt. They go by themselves.", or "Trakt isn’t answering just now. The hub
  tries again by itself." Trakt refusing someone's account (locked, over its limits, VIP only) is now told apart from not answering
  and said on their own page ("Trakt has locked this account. Trakt’s support can unlock it."); MDBList not answering is said there as
  a wait. Locked, or a list or the watchlist full, is told to that person on their devices ("Trakt isn’t taking your plays: your Trakt
  account is locked."), a new kind with its own switch, never to the manager. Trakt refusing the hub's own app for half an hour is
  the hub's own line under Needs a look, told as It needs you ("Trakt is refusing the hub’s Trakt app. Check its keys on trakt.tv.").
  Calls Trakt refuses (403, 420, 423, 426), which are let go, are now logged by path and status. learned:D-ST-2.
- Watch together, a play refused (owner, 10 and 11 Dec): asking to play another title while watching together now also sends a
  notification to that person's devices (their "Your watch sessions" switch): "You're watching together with Ben", "Leave the watch
  session to play something else." Tapping it opens their page, where the bar has Leave. On Android and computers it has a Leave button
  too, which leaves from the notification and says so; an iPhone shows no buttons, so a tap opens the page there. At most one every ten
  minutes for each person, and only for an actual play (its versions or its file asked for): opening a title's page sends nothing.
  learned:D-WT-1.
- Watch together, pausing (owner, 11 Dec): a paused play keeps the hold on other titles. Before, five minutes of pause let another title
  play, so a pause, another title, then the first again made two plays. The hold now lifts when the play stops, on Leave or End, or
  when the watch session ends by itself after 45 minutes with nothing moving (which also frees one whose app went away without
  saying it stopped). learned:D-WT-1.
- Watch together, leaving and ending told (owner, 11 Dec): when someone leaves, whoever started the watch session is told "Ben left.";
  when the starter ends it, everyone else still in it is told "Ada ended the watch session.". A watch session that ends by itself says
  nothing. The members' notification switch for these is now "Your watch sessions" (it was "Who joined your watch together").
  learned:D-WT-1.
- Wording: "watch session" wherever the app and the hub said "session" alone: the gate's version ("Leave the watch session to play
  something else."), its clip, and "You left the watch session" and "Watch session ended" after Leave and End. The feature keeps its
  name, Watch together.

## 2026-12-10

- Watch together, one play at a time (owner, 9 Dec): opening another title's page while the session's play is live now lists the one
  version "Watching together with Ben. Leave the session to play something else.", as a pause does, where it listed the title's real
  versions until play was pressed. The same goes for a title opened by its id, as Odin and the web app open one. The hub skips its
  own work on that title's versions (no look-up, no ordering). The same title or show, the screen playing it, a show's page, seasons
  and rows are as before, and so is everything once the play stops. learned:D-WT-1.
- Paused, past the day's limit, or held by watch together, an app that asks for a title's versions with its details (Infuse) no
  longer has the person's server look up streams for it: the hub leaves that out of what it asks, as the gate's version is all
  that is shown.
- A person's link opens straight in where this browser already holds their sign-in (owner, 10 Dec): once their password or passkey was
  given in one tab beside the manager's, their link in a new tab opens their page without asking again, that tab theirs with "Back to
  manager". It still asks everywhere else: in another browser, after Sign out in their tab, once that sign-in has ended, or for one from
  before 28 Nov. The manager's sign-in alone never opens it. learned:D-PE-3.
- The manager sees each person's watch together switch on their Settings, one line: "Watch together · On" or "Off". It stays theirs to
  turn on or off; the manager can't change it. learned:D-WT-1.

## 2026-12-09

- Watch together is each person's to turn on (owner, 10 Dec): "Let people invite me to watch together" under You, off for everyone to
  start with, those already here too. Only people who turned it on are listed to pick, can be asked, start one or join one, and their
  name shows to others only then ("Nobody here has turned on watch together yet." while nobody has). Turned off in a session, they stay
  in it; an invite not answered yet goes. The pick is Activity's Show control with people alone (chips, a search, initials; "1 picked"
  on a phone), with Start a normal primary button, disabled until someone is picked (the checkboxes no longer stretch). On Activity,
  "Ada +1" on a shared play is one button: its tooltip names everyone, and pressed it opens a small menu of them, each a link to their
  Activity (Escape or a press elsewhere closes it). The ⋯ details are place and quality again, without "With …"; on your own, "with
  Ada" after the device is a link to Ada's Activity on the manager's view. learned:D-WT-1, D-AC-3. Migration 0090 (one new column).
- One id per title (owner, 9 Dec; learned:L-AM-07): apps send a title's id in two forms (dashed with version 01, or bare with 00), which
  made two plays of one title (one person had 12 such pairs). Everything kept by a title's id is now kept in the form AIOMetadata writes,
  and what was kept twice before is folded once by the background work (Clearing old activity's hourly look, the first time it runs):
  one play per title with the furthest position, its sittings moved to it. Activity shows one line per title.
- TEMPORARY, until 17 Dec (owner: "we should know"): the hub counts, by day and app, whether apps' play reports say which audio and
  subtitle track they play and whether that matches what the hub gave the version (matched, different, absent, or unknown). Counts only,
  no titles or people; the manager reads them at GET /api/__report-tracks. To be removed after that date (front.ts, heardTracks).
- Audio (owner, 9 and 10 Dec), under Playback beside Subtitles, for the hub, a group or a person: Original language (the default),
  My language when there is one, or The file's default. Each version of a title starts on that track (the language the title was made
  in, else the file's default; or the person's own language where the file has it, else the original), and its subtitle is then
  picked for that audio: Japanese audio starts with English subtitles on "When the audio isn't in your language", an English dub with
  none. Versions stay in their order. Nothing saved changes; where nothing is set, Original language applies. learned:D-AU-1.
- Watch together (owner, 9 Dec): on your own page, under You, pick people of your hub and press Start. Each is asked on their devices and
  joins from their page; you hear who joined. While it runs, a slim bar at the top of every page says whom you're watching with, with
  Leave or End. The first play in it counts for everyone who joined, whoever presses play and whatever title, from the start even for
  someone who joined late: their history here, their own server's resume point and watched marks (so Continue Watching and Next Up move)
  and their Trakt with its sync on. One play at a time: while it plays, someone in it who picks another title gets one version only,
  named "Watching together with Ben. Leave the session to play something else.", playing a clip of its own (public/together.mp4, no
  names in it) (the same title or show, and the screen playing it, go on). The same title on two screens counts once each, from their own. A title over someone's content limit isn't counted for them and the starter is told once. It ends with End, 45 minutes
  with nothing playing, or 8 hours; one at a time each. Activity shows a shared play once ("Ada +1", names in the tooltip, "With Ben" in
  its ⋯); on your own, "with Ada", and Not me in its ⋯ takes one counted for you off your history and your Trakt. Two notification
  switches for members: Asked to watch together, and Who joined your watch together. learned:D-WT-1. Migration 0089 (three new tables).
- A one-off manager-only route recorded 8 Dec's evening as a watch together session; it was used once and is removed.
- A player gone quiet on a file that runs longer than its listing is a watch on Trakt only when the site counts it finished (95% of the
  furthest an earlier sitting got to); before that, the half-hour stop goes under 80%, so Trakt keeps a spot and counts no watch.
- A stop the app says itself, on a file that runs longer than its listing, follows the same rule (owner, 9 Dec: one meaning): a watch on
  Trakt only when that sitting finished it as the site counts it; before, a stop past the listed end always told Trakt 100%.
- The sign-up page's check (`/api/open`) asks for the setup code only while sign-up is open; a full site no longer says it needs one.
- An unused API action that set a person's app PIN is gone (nothing in the site called it).
- The app PIN itself is gone (owner, 9 Dec): made for every person, returned with their sign-in details, never asked for at sign-in.
  New sign-ins hold none; one kept before is left in place, never read or sent, and dropped when that sign-in is next written.
- Activity's Show is one pick of groups and people (owner; learned:D-AC-2). Open, it has a search ("Search people and groups…"),
  then the groups with how many are in each, then the people, each with a tick box. Picked, each shows as a chip ("Family ×",
  "Priya ×") with + Add and Clear; on a phone the control says "2 picked" and the chips wrap under it. Lines show for everyone in
  any group picked and everyone picked, each once. A picked group is whoever is in it now, so someone added later shows without
  picking again; while it is picked its people are ticked and greyed ("in Family"), and someone picked before their group is folded
  into it. The "All of" entries are gone (a picked group is that). The address keeps the pick (#/activity?show=group:<id>,person:<id>),
  so a reload and Back keep it; the older #/activity/person/<id> and #/activity/group/<id> still open, said the new way. The hub
  reads any number picked in one request, at the cost of one person's.
- Turning notifications on now sends that device one at once, "Notifications are on" ("Your hub can reach you on this device."), so
  you see what the hub's look like; members' devices the same. Once each time they are turned on; a new sign-in taking them up again
  sends nothing. Send a test now says "A test" ("This is how your hub’s notifications look."). Both titles fit one line on an iPhone.
  learned:D-NT-1.
- Background work, on Hub, Status, no longer opens by itself: while a job needs a look it stays folded and shows that job under its
  line (and the warning, when it is falling behind), the rest behind Show jobs, as Today shows only those near their limit.
  Notifications and the Refresh address the same: folded, only the line that didn't go through, with Send a test or Call it now, and
  Change for the rest. And a short Trakt wait no longer counts: Trakt asking the hub to wait counted however short, and such waits come
  several times a day. Now only Trakt's waits today past three hours count, where the card already warns; a shorter wait is still said
  on the Trakt group's line. learned:D-ST-1.
- A see-now list (owner; learned:D-RW-3). On their own Accounts page, under Trakt, a person can pick one of their own Trakt lists, or
  make one called See now (private), and its titles come first in their Watchlist row, in the list's own order, then the rest of
  their watchlist; it leaves their My lists row. Once they start one of its titles (two minutes of a film or of any episode of a
  show, or a tick), the hub takes it off the list on Trakt, with Trakt sync on, and it stops leading the row at once. Off by default.
  Reading it costs what that list as a row of its own would: one call to Trakt a quarter of an hour at most, while the row is open.
- Activity: a play's details no longer unfold in place when the line is hovered (owner; learned:D-AC-3). A long one (place, network,
  version and size, and a subtitle note) ran onto a second line, the ⋯ alone at its end, and the row grew and jumped under the
  pointer. Hovered or reached from the keyboard, they show in a small card under the line, over the page, moving nothing; pressing
  the ⋯ (or tapping it on a phone) unfolds them on their own line under the device line, within the text column, and pressing it
  again folds them. The device line stays one line, cut with an ellipsis where the column is narrow, its ⋯ at the end.
- Activity's details no longer say which subtitle a play started with ("Subtitles: English · Full (Always)"): it was for finding a
  fault (owner; learned:L-PL-04). It is still kept with each play.
- When the day starts again is said as how long until then, never a clock time, everywhere it is said (owner; learned:D-CO-2):
  Today says "Starts again in about 2 hours.", the hub at its budget "Plays start again in about 2 hours." (on the page and in its
  notification, no longer "midnight UTC"), the busy day and the database lines "apps stop until the day starts again, in about 2
  hours", the daily limit "nothing new plays until the day starts again, in about 2 hours", a used-up allowance "Apps work again in
  about 2 hours.", and the apps' gate "Back in about 2 hours." (the same wherever the app is). Under an hour, it says "in under an hour".
- Picks, the formula as vetted on its log (owner; learned:D-PK-4). F (fresh first) only orders the day now: the bar is checked before
  it, so a row of someone's own no longer leaves their Home after a few days shown, its place empty; and it applies to every row, so
  a release or the season no longer rises above their own rows after three days. Each place takes the best row left: the rule that
  kept two of a kind apart, and two of a kind at most, are gone; three of a kind at most stays (as the day's options keep). A big
  release with nothing of theirs in it is timely 20 at most, so it is still on everyone's Home in its weeks but no longer above a film
  they watched this week. A Before row ends on day 17 after its day where they watch (when it is no longer timely), not day 21, and
  as soon as they have seen the new film. The series of each of their four newest films is a candidate, with no "two a day": one with
  nothing left to show is no candidate, so it no longer keeps another series of theirs out. On the 9 Dec log replayed forward, for the
  six people with watching of their own: their own row first on 91 of 102 days to 25 Dec (was 58), places lost to a row with nothing
  of theirs 20 (was 85), and in a week with no events 168 of 203 places filled (was 127). Everyone is picked for again once.
- Picks: a film or an episode played here to a quarter or more and not finished now seeds picks as watched (Because you watched, More
  from a series, an actor, a director, their genres), counting for half of a finished one at a quarter and in full at 90%; under a
  quarter it is a peek (owner; learned:D-PK-5). It is watched nowhere else, and the reason says "watched part of".
- Notifications go to the manager's own devices, built in (Web Push): Turn on notifications, on top of Hub, Status, Notifications, asks
  the browser, and from then on It acted, It needs you and each new Needs a look line show up as the device's own notifications, opening
  Hub, Status when tapped. A switch turns them off for that device, and Send a test reaches it alone. On an iPhone or iPad in Safari the
  card says to add the hub to the Home Screen and open it from there; blocked, it says where to allow them again. Each message is
  encrypted for its device (RFC 8291) and signed with the site's own key pair (RFC 8292), made on first need and kept in the vault: no
  setting. A device is kept per sign-in, its push address sealed; it goes when turned off, when its sign-in ends, or when its push service
  says it is gone, and a device that signs in again takes them up again by itself. One send is about 0.75 ms of CPU. The ntfy, Discord or
  Slack address stays, folded under "Also send them to ntfy, Discord, Slack or another address", as an extra place the same lines go
  ("Also sent to ntfy.sh"). The site has a web app manifest (named after the hub) and a service worker that only shows notifications.
  Quiet when fine, as the rest of Status: one line ("On · 2 devices and ntfy.sh · Sent 8 Dec at 12:04") with Change; open by itself
  when a device's last one didn't go through, or nothing is set up. learned:D-NT-1.
- Members get notifications of their own on their devices (under You, and offered once after joining): 80% of their daily limit used
  ("You’ve used 80% of today’s limit."),
  reached it ("Plays start again in about 6 hours": how long, never a clock time), Trakt to sign in to again, and an app that stopped
  reporting plays, each with a switch on each device, each at most once a day, never while paused or after leaving. Worked out in the
  same look as the manager's Needs a look lines, reading nothing more. One list is the gate (src/data.ts, MEMBER_KINDS). learned:D-NT-2.
- Sign-ins to the site are recorded: when each began and was last used (written at most once an hour), its browser and device in short
  ("Safari on iPhone · Home Screen app"), never an address or the whole user agent. Signed in on, on the account page and under You, lists
  them with Sign out for each and Sign out everywhere else; a person's are theirs alone (their manager sees on their Settings only on how
  many devices they have notifications on). A sign-in now lasts 30 days from its last use, renewed (with its cookie) as it is used,
  so a device in use, and its notifications, never lapse. Ended sign-ins are deleted daily.
  learned:D-PE-2. Migration 0088 (sessions gain four columns; pushes, a new table, and a trigger that takes a device with its sign-in).

- Hub, Status is quiet when all is well and opens where something isn't (owner; learned:D-ST-1). Today and the daily budget are one
  section, Today, second from the top: what was used, by person, by app, then the budget and the daily limit; General keeps Name,
  Backup and Advanced. While all is well, Today shows its headline and anyone near their limit, Background work one line ("All 20
  jobs on time · last ran at 12:04"), and Notifications and the Refresh address their status line with Change; each opens by itself
  when the hub nears its budget, a job needs a look, or a last call didn't go through. Nothing is remembered: each load starts from
  how things stand. The order is Needs a look, Today, Servers, Background work, Notifications, Refresh address.
- A title's details or versions no longer fail when the hub's own look-up for ordering its versions fails: the versions then come in
  the order their server gave, as when the look-up is late. On 7 December one person's app had 16 such answers fail in three minutes
  (502), after another of their requests was cut off at the Free plan's CPU limit (learned:L-CF-03).
- What a running copy of the hub keeps from one request for the next is only an answer that came, never one still on its way: a
  request cut off at a limit leaves what it began unfinished for good, and a later request that waited on it failed, or waited in vain.
  So a title's look-up for ordering its versions is done again by the request that finds it so (it was kept an hour, failing every
  answer for that person and title), and the same holds for the hub's TMDB key and search words, a search under way, a Trakt read
  shared by a Home opening, a person's Trakt calls in line, a request shared by an app asking twice at once, the vault's keys, and the
  notes that a row's renewal or a fetch's naming is under way (each let go after a minute at most). A look-up that found nothing is
  now really asked again after five minutes. Nothing else changes in what is answered or asked.
- A very long answer, such as a show's whole episode list asked for at once (one app does; on 7 December such lists, while another
  person paged through a show of 1,200 episodes at the same moment, went past the Worker's memory), costs far less: one too long to keep a copy of (over 1.8 MB) is no longer read,
  copied and rewritten for a copy it then could not keep, and the hub's address and the person's ids are put into every answer in one
  pass over it, not one each. On a list of 1,500 episodes, 3.7 MB, one request's work went from 21 ms and 44 MB at its peak to 7 ms and
  7 MB; with versions in it (13 MB), from 99 ms and 145 MB to 23 ms and 25 MB. The answers are the same to the byte. One change in
  what is kept: a page with versions is read to take them out only up to 3.6 MB as it came (twice a copy's most); a longer one is not
  kept even where what would be left fits.
- When the hub itself fails a request from an app, the app is told "Something went wrong here. Try again in a moment.", not "The
  server behind this hub did not answer", which blamed a server that had answered.
- Hub, Health is called Status (#/hub/status; the old address still opens it): everything on it says how the hub stands and what it
  is doing.
- The Refresh address is under Hub, Health, below Notifications: like them, an outside address the hub calls, saying whether its last
  call went through (it was under General).
- A server standing by with setups still on it says for whom and what happens: "Standing by · still set up for 12 people until
  Dec 15, then cleared" (Streams: "for the hub"), not "ready until", which did not say they exist.
- A server row standing by (and one greyed or leaving) is as tall as the others: its hollow dot took the Home panel's `off` spacing,
  18 px over the line. That panel's class is `off-rows` now.
- The line under the Streams list says what it counts: times apps asked for versions, not titles. "Since Dec 4, apps asked for
  versions 222 times. AIOStreams never failed to answer. 30 times it had none for a title nobody here has played, which may have none
  anywhere."

## 2026-12-08

- When each person last played (the People page, Hub's Health and Activity) and whether anyone here has a title (an empty answer to a
  title's versions, for the Servers card) are read a row a person, not every play of the hub. On a local hub of 13,000 plays and 12
  people, 23 rows instead of 13,003 and 12 instead of 20,707 (with its fetches); the answers are the same. A person's or a group's
  Activity opened by the manager, and each earlier week, no longer read when everyone last played, which they leave out. No migration.
  docs/limits.md, When someone last played, and who has a title.
- Content limits judge a title by the best rating there is: the person's own country (where they last played or downloaded
  something), then the US, then the country the title is from; the first that rates it decides. Rated nowhere along that chain,
  Teens lets it in and Kids leaves it out, as AIOMetadata's own rows already did. Before, the hub's own rows went by the US rating
  alone and left every title without one (most anime, many foreign films and documentaries) out of Teens too. Each country's
  ratings are mapped to the two limits by age in a table beside the US ratings (src/data.ts): Kids at most 10, Teens 14 and under (as US
  TV-14), the US exactly as before; every country in TMDB's rating lists, and Nigeria and Iceland. No more calls to TMDB: one answer per title
  has every country (a film's comes with its release dates, which Before a big release already asks for, so one call now serves
  both; a show's with its details). Ratings kept from before are judged as before until a row lists the title again and the ratings
  step looks it up. AIOMetadata's own rows still go by the US rating alone; docs/features.md, Content limits, says where the two
  differ (learned:D-LM-1, L-LM-01). Setups are unchanged.
- Sending the hub's setups again reads a row a person to learn who has played or fetched anything, not every play on the hub. It
  read every play and named fetch each time, about 800,000 rows a day at 100 people, the background work's largest read; now about
  7,600. A day of the local test hub reads about 690,000 rows instead of 1.49 million at 100 people, and 350,000 instead of 600,000
  at 50; who counts as having played or fetched is the same. Migration 0087 adds an index of the fetches with a title, so someone who
  only opened titles is not read row by row. docs/limits.md, What sending the setups costs.
- SubSource's subtitle files reach the apps without the add-on server's own cue at their start (its name, version and a supporter's
  note). The translator's lines are left exactly as they are; a file without that cue, and every OpenSubtitles file, comes byte for
  byte. Done as the file passes through the hub, with no request or call more (docs/limits.md, What SubSource's cue costs). Sources
  says so under SubSource and links to the add-on's own page to support it: "The add-on's own note is taken out of each file.
  Support the add-on on its page."
- For you picks read far less of the database: about 1,100 rows a pick instead of about 21,800 at 100 people, the same picks. A pick read
  everyone's plays on the hub to find a person's latest ones, twice, and read everything the person had seen twice; it now reads their
  own latest plays once, by an index of their own (migration 0085), and what they have seen once. A day of the local test hub at 100
  people reads about 1.5 million rows instead of 5.9 million (the Free plan's database answers 5 million a day). docs/limits.md, What
  the picks cost, has the numbers, and corrects the earlier ones, which were measured with no history on the hub.
- A member can leave a hub: Leave this hub, under You on their own page, after a confirm that says what happens. Only they can; their
  manager's view of them has no such button (the manager has Remove). At once their apps are signed out (their app password is
  replaced) and nothing plays; their Trakt and MDBList syncs stop with their connections kept; and the background work passes them by:
  no picks, Recommended, syncs or setups for them, and what waits for their Trakt waits for them. Nothing of theirs is deleted and
  nothing goes by itself. Their page then says only "You left this hub. Whoever runs it can bring you back." The manager sees them as
  Left on People, and Needs a look says "Ada left the hub." (told as a notification too), with Bring back, which turns it all on again
  and says their apps sign in again with the new app password, and Remove, as anyone is removed. Background work names who left and
  counts nothing of theirs as waiting. Declared in the source graph as two changes, `left` and `back` (docs/graph.md, step 4;
  learned:D-PE-1). A backup carries who left. Migration 0086 adds `people.left_at`.
- Shuffle on any row: one switch in each row's sheet, beside Show on Home and drawn alike, with one line under it. A row the hub makes
  (Watchlist, Recently Watched, Recommended, Up Next, New for you, a picked row, lists, Trending, Top Rated, Popular, the hub's own
  folders in Services, Genres and Mixed Genre) takes a new order each day, the same all day and on every page; a list the apps read
  straight from MDBList, TMDB, Trakt or Letterboxd, a ready-made row, and the four Letterboxd folders of Mixed Genre are shuffled by
  AIOMetadata a page at a time each time they open. It replaces Order (In the list's order / Shuffled each day) on list rows; a list
  saved shuffled stays so. Nothing more is read from the database for it, and the read of the Home on each page of a shuffled list is
  gone (docs/limits.md, What shuffling costs). Every hub's setups are saved again once (a Home with nothing shuffled writes nothing).
- Every switch is one switch: a white knob in both themes, on the accent when on and the grey track when off. The knob took the
  accent's ink when on, near black in the dark theme, which looked like another control in a row's sheet.
- SubSource under Hub, Sources, Subtitles in two short lines: "Subtitles from SubSource beside OpenSubtitles, in each person's
  languages." and "Through SubSource's public add-on server, which sees the key and the titles asked for. 7,200 lookups a day for the
  whole hub." The key link, the line for a server without SubSource and the warning on saving are as short.
- A SubSource subtitle track's title is "SubSource", "SubSource 2" or "SubSource · <release>", so apps that name a track by its
  language and title read "English - SubSource 2" instead of "English - 2 (SubSource)", and list it after the file's own tracks.
- Before a big release goes by the day it opens in cinemas where each person watches, as before; with no day listed for their
  country, or no country known yet (and on a hub's or a group's Home), it goes by TMDB's own date and now says whose: "out 18 Dec in
  the US". A release that opens somewhere two or more weeks after TMDB's date stays on there for its week after, and is over for each
  person three weeks after their own day.
- docs/limits.md, What the picks cost: the one-pool picks measured at 50 and 100 people. About the same rows and calls as before; the
  day's log adds a row a pick; the picks are about 29% of the background work's reads at 100 people.
- Background work, under How often each runs, says what each row waits for ("Waits for 5:00 AM each day. A finished watch picks one row
  again (3 a day); ..."), from one declaration of what each thing the hub makes reads and when it goes stale (docs/graph.md, step 4).
  What's going on in film is looked up an hour before the day's picks wherever FORYOU_HOUR puts them, not at 4:00 whatever it is.
- SubSource subtitles, with a SubSource API key the manager gives under Hub, Sources, Subtitles: AIOStreams' own SubSource add-on beside
  OpenSubtitles in everyone's setup, in each person's subtitle languages (five at most), named "English (SubSource)" in the apps.
  OpenSubtitles' tracks come first and SubSource's at most two a language, so OpenSubtitles' best match is never pushed out. Off until
  a key is given; a hub without one changes nothing (every hub's setups are saved again once, and those without a key write nothing).
  A Streams server without SubSource leaves it out, and its card on Servers says so; SubSource's server down never holds up a change
  (it is left out until it answers). The key goes to a public SubSource add-on server (PRIVACY.md, SubSource subtitles).
- Reset (Forgotten password) makes a new invite link, and the old one stops working: whoever held it could otherwise choose the new
  password before the person did. The Invite card has New link too, to replace a link that went somewhere it shouldn't; their
  password, passkeys and signed-in pages stay.
- Passkeys: each sign-in's challenge works once (it was good for five minutes, however often it was sent); a passkey whose device's
  count of signatures doesn't go up is refused as a possible copy (one that always says 0, as many do, is fine); ten at most is
  counted as each is added, so two added at once can't make eleven; Remove names the passkey by its whole id (a page from before
  still removes by the short one, when no other begins the same).
- Signing in with a recovery code also removes the account's passkeys, as it already ended every other sign-in. The account page
  says so, says how many codes are left, and asks before New codes replaces them.
- Remove a person says what it does: what they watched here (their history and Activity) is deleted with them, and adding them
  again starts them fresh. Nothing is removed from their own Trakt or MDBList.
- Someone who isn't the hub's manager is no longer told to fix something under Hub, Sources, which only the manager opens: their
  page says whoever runs the hub needs to connect or replace the debrid key.
- A greyed button says why: Remove this group, on the hub's only group, and a debrid account's Disconnect, which names who still
  uses it (the hub's default, a group, a person).
- First-time setup can be left: once the hub is made, Sign out and Delete this hub sit under every step. Delete takes the site back
  to its first page, where Start from a backup is offered.
- Sign out everywhere is on Devices even with no device listed, so the app password can be retired anyway.
- The Standard and Full stream labels never end on an empty line: each line break sits inside its line's condition (a stream with
  no sound, channels or languages ends on its size line). Every hub's setups are saved again once for it.

- A change to how picks are scored re-picks everyone once, a person a run, as any Home change is; this update does so, so nobody keeps
  picks made the old way until the next daily pick.
- Refresh address: the card says what the refresher answered. Its "not this address" (404) says to use its ping address, and Change
  is then the one action; its "taken, but something needs a look" reads as called, with an amber dot, not as failed; a call that
  failed says when it was tried.
- The refresh address is called at once after every Home change, and Call it now always calls ("Called. The refresher will reload
  apps within a minute."). Calls were kept five minutes apart, which protected nothing: the refresher makes one run a minute however
  many calls come.
- Kinds of pick: a kind holding two rows names each row's pick beside its number, one a line, so the second is as readable as the
  first.
- Picked rows on the site's Home editor carry a pill where other rows have their switch, the same number Kinds of pick shows: "Picked ·
  Row 2" on a row named by today's pick, "Row 2" on one titled "Today's pick" (a hub's or group's Home, or nothing today).
- Home differences: a person's or a group's Home of its own shows how it differs from the one above it in the list: a dot beside each
  row added (filled) or moved or renamed (outlined; hover or tap for which), and dimmed rows at their places for what only the Home
  above shows or was added there since ("Only on the hub's Home", "New on the hub's Home"), each with Add here. "Reset to the hub's
  Home" sits in the header when there is something to reset.
- Lists shared with the hub can go on the hub's Home and on a group's: in Add row, under Shared in this hub, as on a person's. Everyone
  who follows that Home gets them, each under their own content limit. The person who shared them sees each list once: one already
  in their My lists or Lists I liked is left out of the shared row on their Home, and a row with nothing left says so. A list no
  longer shared leaves every Home that had it, the hub's and the groups' included.
- Up Next is offered in Add row only to someone with Trakt connected and Trakt sync off, the one case their app's own Next Up can't
  cover. Anyone who has it on keeps it; once their sync is on it says "Your app's Next Up covers this now." On the hub's or a group's
  Home it says "Shown only to people whose Trakt sync is off", and with it on there only those people get it.
- Folder art is filed by where it came from (public/art: fusion-starter-kit, Kometa, and what's made here), each with a credits file
  naming the source, its terms and every picture. Old picture addresses still work, and Homes saved with them find their folders.
- On the site, the Kids' Channels and Animation Studios tiles show their logos again (they were blank since the logos moved).
- The preview's posters are drawn for its made-up titles, in the look of the posters a real Home shows, instead of real films' posters.
- The README thanks Kometa and Better Posters too.
- The hub's database should read about a third of what it did: what was downloaded, what someone has seen, kept copies of Homes, Background
  work and the hub's keys are each read by what they need instead of every row of a person or the hub. Nothing shown changes.
- Today, under Hub, Health, says how much the hub's database has read today against the 5,000,000 rows the free plan allows. Past 70%
  it is a line on Needs a look ("The hub's database has used 72% of what it may read today. If it runs out, apps and this site stop
  until 1:00 AM."), and a notification once that day.
- A row of one Trakt list (your own, one you liked, or one shared in the hub) can be "In the list's order" or "Shuffled each
  day", from its row on Home: a new order each day, the same all day. Set on the hub's or a group's Home, it reaches everyone
  following that Home. Lists the apps read straight from MDBList, TMDB or Letterboxd say they keep their own order.
- The hub asks Trakt less: its recommendations every six hours instead of every 15 minutes, and the calendars behind New for you
  hourly. Every call to Trakt can make the whole site wait (on 7 Dec, about 3 hours in all, while plays waited to reach Trakt), and
  those came on its first call in minutes, not from it asking too often.
- A refresh address that is another Worker on your own workers.dev subdomain now gets the hub's calls: they never reached it
  before. `wrangler.jsonc` sets `global_fetch_strictly_public`; keep it in your copy.
- A subtitle track the apps listed as "subrip", with no language, is named: "English · OpenSubtitles", "Unknown language",
  "French · Forced". Tracks already named for their language keep their names.
- More with an actor counts shows as well as films: someone billed near the top of two of what you watched lately, films or
  shows, gets their row ("in Dune and Silo, which you watched lately").
- Someone paused or past the day's limit no longer sees an empty Watchlist (or any of their own rows with nothing in it) as an
  empty library in the apps: it is left out, as it is the rest of the time.
- Background work says what yesterday meant: "Background work kept up yesterday, with room to spare.", "only just kept up" or
  "fell behind yesterday: syncs and rows came later.", with how many runs had work on hover.

- Picked rows: For you and Right now are one kind of row now. Each day everything that could be picked for someone goes in one pool
  and is scored by how much it is about them (their watchlist, a series they've seen, what they watched lately), how timely it is (a
  release this week in their country, someone remembered, the season) and the kind's place in the order. Only what is good enough is
  shown, the best highest, never two of a kind side by side; a row with nothing good enough that day is left off Home in the apps. A
  quiet day still has one row: this week's Top 10 or what's new to stream. The popular stand-ins are gone.
- Every pick says why it is there: "On your watchlist · you've seen Dune and Dune: Part Two · out 15 Dec".
- A big release goes by its day in your country, and stays about a week after it is out.
- New kind: More with an actor, someone in two or more of the films you watched lately.
- A director's row is named "Denis Villeneuve, director of Dune".
- Five picked rows on a new Home: two right after Watchlist, then one each after Trending Shows, Genres and Top Rated Shows. The hub's
  Home gets the fifth, after Top Rated Shows. Homes of your own keep their rows where they are.
- Kinds of pick is one list: higher counts for more. Switch any kind off, drag to reorder, Reset order.
- Each day's picks are kept 60 days so how they are chosen can be tuned, then deleted.

- Servers: a server that stopped being next in line says "Standing by · ready until 15 Dec" for the week it keeps everyone's setups,
  and the line under the lists names where your keys actually are, including those servers and any with old setups still to remove.
- Old setups are named by their server, under its list, not on its row. One the server no longer holds now counts as removed, so
  those left behind by an earlier move clear by themselves.
- "History brought over to Yeb for 12 people" shows while a move's history is coming and for a day after, not for a month.
- Subtitles read a track's name before its forced flag: "Full", "Dialogue" or "SDH" is every line, "Signs", "Songs", "Forced" or
  "Foreign parts" only the forced ones. Always now picks an anime release's full English lines even when they are flagged forced, and
  a dub still starts with its signs and songs.
- Activity's details say which subtitle each play started with, and why: "Subtitles: English · Full (Always)".
- An app asking for a title by one of its versions' Ids (Odin, on each Home refresh) gets the title instead of "not found".
- Every folder picture is now kept by the hub, at the size it is shown, and kept by browsers and apps for good: the Genres row was
  about 15 MB of pictures from GitHub, fetched again every few minutes, and is now well under 2 MB, loaded once.
- Stop Motion has a picture like the other Genres: a still from Coraline with its name.
- The Kids' Channels and Animation Studios folders' logos come from the hub too, about 10 KB each instead of 1 MB.
- Call it now on the Refresh address calls again at once after a call that failed (at most once a minute). After one that went
  through it says when: "Called at 3:33 AM. You can call again in 3 minutes."
- New notifications, each also under Needs a look: someone's app that stopped reporting plays ("Jonah: Strand on Mac hasn't reported
  plays since 17 Nov. Ask them to check Strand is up to date."), until it reports again; old setups on a server that couldn't be
  removed in 30 days; and "No backup downloaded in 30 days." A busy day, past 60% of the site's allowance, is told once a day.
- The list of earlier plays to add to Trakt has each tick box beside its title, one compact row each.
- Old setups are never given up on. After 30 days the hub keeps trying once a week until the server confirms they are gone, and
  says so: "couldn't be removed yet. The hub keeps trying weekly; your keys may still be there."
- Trending, Top Rated and Popular now come from the hub, made once for everyone with the same content limit. Each opens at once
  from the last list the hub kept, and a fresh one is fetched in the background. While its source is down that list stays, and with
  none kept another source stands in: TMDB's trending for Trakt's, Trakt's charts for TMDB's. Posters and details still come from
  each person's own setup.
- Learning Corner, in Mixed Genre Collections, is kept by the hub too. The other four folders are Letterboxd lists, which the hub
  can't read, and are as they were.
- Everyone's Home setup is brought up to date by itself, a few people at a time, to point at the hub for these rows.

## 2026-12-07

- Servers, tiered: on each list the top is live, the first server under it that is not failing is the next in line, and only that one
  is kept ready. Everything further down stands by with nothing made there, so everyone's keys are on two servers, not every one listed.
  Each row says its place ("Next in line · Getting ready: 7 of 12", "Standing by"), and a failing one is greyed with since when ("Not
  answering since 19:42").
- A server counts as failing after two failed checks in a row, or when it fails as the hub tries to move there. A blip changes nothing.
  A failing server sinks below the first one that passes, and nothing climbs back by itself. The new next in line is made ready within
  about fifteen minutes; a server that stops being next in line keeps its setups a week.
- Every listed server is checked once an hour, once for the whole site however many hubs list it. One standing by gets a lighter check.
- After the hub moves Home by itself, the top row says why for a day ("Moved here at 19:42: Yeb stopped answering").
- Servers block: servers are named as the uptime tracker names them. Remove asks first, and a removed server stays at the bottom,
  greyed, "Leaving · removing setups, 9 of 12 done", until they are gone. Moving everyone asks with how many are ready ("Ready for 8 of
  12 people. Midnight stays live for the other 4 until theirs is ready, a few minutes."). Add a server shows every server the same two
  lines, and puts those that can't be used with your hub behind one line.
- A hand edit in someone's Home setup on the live server now reaches the next in line within a day.
- Plainer words across the site for the apps and the hub.
- The hub's tabs are now Home, Playback, Sources, Health and General. Health has Needs a look on top (the hub, people and servers together),
  the Servers lists, Notifications, Background work and Today. General has the name, daily budget, backups, the refresh address and
  Advanced.
- The refresh address is a card like Notifications: what it does in one line, how it stands, and Call it now, Change and Turn off.
- Add 10% today, for a person or the hub, says what it added in place, then offers Add 10% more.
- Background work only mentions how busy it is when it is falling behind, and Trakt's waits only when they last an hour or more.
- A Streams server's detail says which of your hub's sources it offers.
- Activity's device line is shorter: "Strand · MacBook Pro" rather than "Strand · Ada's MacBook Pro", at most 18 characters
  (hover for the full name). Where it was and which version played are behind one ⋯ at the end of the line instead of two
  dots; press or hover it and the line unfolds: "Nuvio · Web · Lagos · 1080p · 2.1 GB".
- Subtitles, under Playback: when they come on, for a person, a group or the whole hub. The default turns them on when the audio
  isn't in your language; the others are Always, Only forced lines, Never, and As the file says (how it was before). The apps are
  told it, with your first subtitle language, and each version of a title starts with the subtitle it calls for. Some apps keep a
  choice of their own; which ones follow it is still being checked. The languages setting below it is now called Subtitle languages.
- The hub's daily budget is now a real cap: the most the hub uses in a day. Once it is reached, nothing new plays for anyone
  until the reset, even someone with plenty of their own share left; browsing still works. Needs a look says so ("The hub reached
  today's budget. Plays wait until 1:00 AM.") with Add 10% today for the hub, and you are notified once. Each person's share works
  as before, inside it. With no budget, nothing changes.
- Activity reaches back as far as the hub keeps (half a year). It still opens on the last week; scroll to the end and the
  week before loads by itself (or press Show earlier), until it says "That's everything since" the earliest day kept.
  Nothing was ever lost: the page only showed one week.
- Activity's Show list now has each group's people under it, with "All of" the group first. The choice stays in the address, so
  Back and a reload keep it, and a person's or a group's Activity reaches back through their own weeks only, ending with their
  own earliest day.
- Activity no longer calls a play a download because its app read the file many times. Some apps (Strand in particular) can
  play a title without saying so, and the file read over and over at watching pace was being listed as "downloaded" (the
  30 November change counted ten reads or more as a download; that was wrong). A download is now only one made through the
  download address or read from the start of the file. A play the app never reported is listed as a play instead, "watched
  about 37 min", with the device and version, and no bar. It counts toward For you ("Because you watched"), Recommended and
  New for you, as a download does, and is never marked watched or sent to Trakt or MDBList.
- Their own rows (the Watchlist, Recently Watched, Up Next, New for you and Trakt lists) now open at once from what the hub last read
  of Trakt and MDBList, even while Trakt is slow or down. What is a few minutes old is read again in the background.
- Activity: which version a play was ("1080p · 12.4 GB") is folded behind a small pin beside the device until you press or hover it,
  and downloads now say it too.
- People can no longer rename themselves: their name is also how they sign in to their apps. They see it under You, set by whoever runs
  the hub.
- The offer of earlier plays for Trakt: with every one unticked, the button is now Leave these off, which leaves them all off for good.
  And an episode numbered differently at Trakt than at home (Cunk on Earth is its own show at TMDB and MDBList, season 2 of "Cunk on..."
  at Trakt) is matched by its ids, so it is no longer offered or sent twice.
- A player app's request for what was watched in a library no longer waits on a server that stops answering: the hub's look at that
  person's libraries gives up after three seconds.
- Someone who reached today's limit now has a line under Needs a look, with Add 10% today: a tenth of their limit more, for today only,
  as often as you press it, gone at the reset. Today, under Daily budget, offers the same beside anyone near their limit. Their apps
  now play a clip of its own past the limit: "Today's limit is reached. Try again later." A pause keeps its own.
- With notifications on, each new line under Needs a look is sent once, naming the person ("Ada: Reached today's limit."), never what
  anyone watched: not again while it stays, nor within a day of going. Background work has a line for it.
- The Servers card is redesigned. Each side, Home and posters and Streams, is one list in order: the first in use (marked "In use",
  the site's usual server while you have named none), the rest standing by with each one's readiness and, where the uptime tracker
  knows it, its uptime over 30 days. Drag a row by its grip to reorder (or move it from the keyboard), as on
  Home; tap a row to open it, with Remove at its foot. The top is the one in use: moving another Home server to the top asks first
  ("Move everyone to X now?") and moves everyone; for Streams it only changes which is asked first for each title's versions, at once. Add a server lists the tracker's public servers for that side, AIOStreams ones now
  too, or takes an address. Check now is gone: the hub checks its servers by itself, so each row now says what it found ("Didn't
  answer the hub's check at 14:05", "Didn't pass its hourly check"). Notifications and the refresh address are cards of
  their own, and notifications are now set up by a code: with ntfy, step by step (install it, subscribe to a topic the hub makes,
  press Send me a code and type it back), or any other address the same way. Nothing is kept until the code comes back. An address
  set before keeps working. A change to a list now reaches the apps at once instead of up to a minute later.
- Home fails over per request, as streams do. With a Home list, anything an app reads that the server in use fails (no answer, an
  error, or nothing in ten seconds) is answered from that person's setup kept ready on the next server on the list, with the same
  ids, so a Home, a title not opened lately and play all go on in the minutes before the hub moves. The hub's own copies still stand
  in first, as they hold what people watched. Play reports, ticks and other changes stay with the server in use. Nothing changes
  while it answers, or for a hub without a Home list.
- A server on the Streams or Home list that keeps refusing the hub's setup now says so under its row on the Servers card, instead of
  getting ready forever. One that is only down still just says getting ready.
- The hub moves Home by itself. With a Home list, when two or more people's apps fail on the server in use (or the only person's, on
  a hub of one; with nobody using it, its own check alone), and the hub can't open its own setup there either, twice, a minute
  apart, everyone is switched to the next server on the list that passes its check, exactly as Use this one now does, in about three
  minutes from the first failures. If the hub can still reach the server, the trouble is between, and nothing moves. It never moves
  back by itself: only when the one it is on fails. Under Home the card says "Moved here by itself at 19:42 on 6 Dec: midnight.example
  stopped answering for 3 people.", and while it switches, how many people so far. With no other server passing, nothing moves and
  Needs a look says so. Streams still go to the next server per lookup; the card now says when they have come from another one.
  Once an hour every listed server is checked, and one that stops passing is said. Background work has a line, Watching servers.
- Notifications: paste one address under Servers (an ntfy topic, a Discord or Slack webhook, or any address that takes a line), and
  the hub sends one line when it acted by itself or needs you. It names servers and counts people, never who or what they watch,
  and the same line comes at most once in six hours. Send a test checks it. Off until an address is set.
- A Home list: under Hub, General, Servers, Home and posters, add other AIOMetadata servers for the hub to fall back on. Each is
  tried as it is added, and one whose player apps are off is refused. Everyone's Home setup is then made on each, a few people
  every few minutes, and kept the same as the one in use after any change. Use this one now switches everyone there at once,
  with nothing made anew; someone whose setup there missed a change gets it first, and everyone's history follows within
  minutes, from the server they left and the copy the hub keeps. The server left goes to the top of the list, everyone's setups
  kept there. Setups on a listed server are never removed. The card says which are ready and, while one is getting ready, for
  how many people; Background work has a line, Keeping Homes ready.
- Check now, on the Servers card: each server's own check, made at once, and what the hub would do and why, a line for Home and
  one for Streams. It changes nothing.
- Streams come through the hub. Each person's setup now asks the hub for a title's versions, at an address of their own, and the
  hub asks AIOStreams and hands the answer back as it came. Nothing changes in the apps. It is what lets the hub try a second
  Streams server when the first fails. The list of what AIOStreams offers is kept at the hub, so subtitles keep working while
  AIOStreams has a bad moment, and the hub counts when it fails, as it does for AIOMetadata.
- A Streams list: under Hub, General, Servers, Streams, add other AIOStreams servers for the hub to fall back on. The hub keeps its
  stream setup on each, kept the same as the one in use (changes made in AIOStreams' own Advanced page too) a few minutes after any
  change. When a title's streams don't come from the one in use, or come too slowly, the next is asked straight away, and the app
  never knows; the next play asks the first again. Use this one now switches to a listed one at once, with nothing made anew.
  The card says which are ready, and how many of your sources one doesn't offer.
- A sync no longer waits for AIOStreams: while it doesn't answer, Home changes still reach everyone's apps.
- One of someone's own rows with nothing in it (an empty Watchlist, say) is left out of their libraries in the apps, instead of
  showing as an empty tile or row. The hub looks at it again every few minutes while their apps are open, and it is back once it
  has something in it. A list that couldn't be read is never taken for empty, and rows everyone shares are never left out.
- Kinds of pick: each kind's switch is set on its own now. A person or group who switched one kind used to stop following the
  hub for all of them; now they follow it for every kind they haven't changed, so a hub change to another kind reaches them. Each
  line says where its switch is from, with its own reset, and the order has its own "Reset order".
- The "things you've watched aren't on Trakt" offer lists each with a tick box. Add them sends the ones still ticked; one
  unticked stays off Trakt and is never offered again. An episode with no date of its own goes to Trakt dated by its airing.
- The AIOMetadata server picker greys out a public server whose player apps are switched off, with the reason, and it can't be
  picked. Each server is asked once a day at most, with the uptime list.
- Activity says which version each time played, quietly beside the device: its resolution and size ("1080p · 12.4 GB").
- Someone's watchlist is a reason of its own for For you now, not only for people with little else to go on: one "Because X is on
  your watchlist" from the newest title on it they haven't seen is among each day's options. It is a weaker reason than something
  they watched or downloaded, so it takes a row only when no Because from those fills it.
- For you rows go to the kinds made from someone's own titles first (a movie series, Because you watched, Pick back up, a
  director), then a second Because you watched, from another title of theirs, before Your genres and Something different. A
  second reason of their own says more than a genre. The order under Kinds of pick still orders the kinds within those two groups,
  and the card says so.
- Home is there at once after watching. Finishing an episode, ticking a title or saving one used to make every row of that
  person's wait for their server on the next open, Trending and Top Rated too. Now only the rows that follow what they do wait
  (Recommended, For you and Right now, their own lists, and every row while their Watched titles leaves watched titles out
  everywhere); Trending, Top Rated, Popular, the Services, Genres and Mixed Genre folders and the list of libraries open at once,
  and are asked for again behind so a title just watched shows as watched by the next open. Only the rows that follow what they do
  are made again after watching, so a busy evening asks their server for less.
- Rows made from what someone does (Recommended, Recently Watched, Up Next, New for you) say "From your activity" ("From their
  activity" on a manager's view) instead of naming each account and "watched here"; the row's own line still says what feeds it.
  A Watchlist or a list row still names its account.
- Remembering someone, a Right now row for an actor who just died, is on unless switched off, as streaming services have it.
  Someone in the news stays off until a manager switches it on: the hub can't tell good news from bad.
- Mixed Genre Collections sits lower on a new hub's Home, just above Recently Watched, below the two Top Rated rows. Learning
  Corner has its own name and picture back, and is the last of its folders. A Home saved before keeps its order.
- A person whose history is still on its way to their new setup is told the hub "keeps trying by itself": true whether it is
  sending it or waiting for their old server to answer.

## 2026-12-06

- An old setup is never removed before the hub has read it once, so whatever only it held reaches the copy; if its server never
  answers again, it is waited for 30 days. A new setup still short of the copy after 30 days (a title its server cannot take) is
  let be, the copy keeping the rest, instead of being sent the history again for good.
- The hub notes how many people's apps a server failed each minute there is trouble, without naming anyone, kept eight days. It is
  what a move to another server by itself would go by, so it can be checked against a week of real trouble first.
- A move to another server is safe for everyone's history. Each person's old setup stays until their new one holds at least as
  much of each kind as the hub's copy (what they watched, where they stopped, saves, drops, ratings); until then the hub reads the
  old setup once more when it answers, and sends the history again. Their old setup's 30 days to be removed start once it is
  there. The Servers card says how many people's history is brought over and how many are still being brought over. Before, the
  old setups were removed whatever happened to the history, and nothing recorded whether it got there.
- Everyone's history is kept safe now, MDBList sync or not: what they watched, where they stopped, and what they saved, dropped
  and rated on their own server. Before, a copy was kept only for people without MDBList sync, and only after something of theirs
  changed, so most people had none when a server failed; and MDBList sync brings back watched marks only. Now everyone has a copy
  at once (a few people a run), then half an hour after each change, and at least once a week. A smaller answer from the server
  never replaces a fuller copy: the two are put together. A move takes everyone's history along too. Background work's Keeping
  history safe says how many are still to copy.

## 2026-12-05

- Add row starts with two buttons side by side, Another For you row and Another Right now row, saying the same as before (how many
  are on Home, and when another Right now row would be empty); everything else in the sheet is as it was, below them. On a phone a
  long MDBList account name under Hub, Home, Catalogs wraps instead of pushing the row's buttons off the screen, and a backup's
  passphrase has the sheet's width, its Copy and New words on the line below, where the buttons used to squeeze it.
- A For you or Right now row just picked opens at once: its titles are kept ahead, once the pick has reached the person's setup, as
  their app asked for the row it replaced. Before, a row picked anew was a library no app had asked for yet, so its first open
  waited for their server, a second or two.
- A copy with more people can run its background work every minute instead of every five: set `RUN_EVERY_MINUTE` to `on`. Off
  by default, as it reads more of the database each day (see Cost and limits). Background work says when to turn it on: after
  three days over 70% of its runs at five minutes it names the setting; running every minute and still over, it says this copy
  has more people than it keeps up with and suggests a second copy, as before, and it says nothing more of the days before it was
  turned on. Runs never overlap (a run cut short holds the next ones for four minutes at most), and what goes by the hour (copies
  past their age, Activity's half year) or the half hour comes as often at either pace. The schedule now wakes the Worker every
  minute; with the setting off, the wakings between the fifth minutes end at once and read nothing. Copies due to be made again
  are found from the people who have copies, not from everyone: a third of the rows that look read at 100 people.
- While someone's AIOMetadata is down, what they opened lately still opens: Continue Watching, Next Up, and the page, seasons and
  episodes of a title opened in the last three days come from the last answer their server gave (on 2 December 70 of 165 Continue
  Watching and Next Up requests and 24 of 73 title pages failed: not found, too slow or no answer). Only when their server fails: while it
  answers, the app always gets its fresh answer, as these change with every play. Where they got to is the latest the hub heard,
  never an older spot. Nothing new plays while their server is down. The Servers card says so while it lasts ("Homes and titles
  opened lately show their last good copy"). PRIVACY.md says what is kept.
- A save the hub refuses, or anything else that fails on the site, now says so until its Close is pressed: the message used to
  fade after under three seconds, so a refused change to a Home could go unseen. What went well still fades.
- The manager hears of a busy day without anyone setting how many requests the plan allows: unset, the hub takes the free
  plan's 100,000 and says so ("about 70% of the 100,000 requests a day the free plan allows"). Nobody is limited by it: daily
  limits still need a budget. Set to 0, there is no warning.
- The background work takes people fairly: each step that does one person at a time (For you's daily picks, Recommended, Up
  Next and New for you, My lists rows, the daily look at Trakt and MDBList, filling gaps in MDBList) goes to whoever it served
  longest ago, whatever their hub, where it used to go by hub and by who was added first. On a day with more to do than the
  background work has time for, everyone's rows come a little later, rather than the last people, and the last hub, missing out
  every day.
- Background work says how much of its time the hub's work in the background needed ("Yesterday the background work needed 212
  of 288 runs") and, after three days over 70%, that this copy has more people than it keeps up with, so rows and syncs come
  later; and how long Trakt made it wait today, with a warning past three hours ("Trakt made this copy wait 2 h today;
  plays reached Trakt late").
- The hub's Home can go back to the Home a new hub starts with: Back to the starting Home, under Hub, Home, once it has changes,
  says what it replaces first. A group's way back is now named for where it goes, "Use the hub's Home again" (it said "the
  default Home"), and a new group starts from "The hub's Home and settings" (it said "The defaults").
- A play goes on when someone's AIOMetadata forgets the version an app asks to stream, as it does when it restarts (on 2 December
  17 of 26 such requests failed that way while every title still opened): the hub keeps where each version plays from, for six
  hours, locked to that person and title, and sends the app there when their server answers with not found, an error or
  nothing within five seconds. PRIVACY.md says what is kept.
- Picking an AIOMetadata server, under Hub, General, Servers or in the first-time setup, lists the public ones with how much of
  the last 30 days each was up, from the IbbyLabs Uptime Tracker, the best first; picking one fills the address. Whoever runs
  the copy can turn it off (`SERVER_UPTIME` set to `off`).
- The older way of connecting Trakt, a Token ID pasted from AIOMetadata's own Trakt page, is gone: the site had stopped offering it,
  and nobody used it. Trakt is connected one way, to the hub, on a person's Accounts page. A Token ID kept from before is no longer
  read, sent to AIOMetadata or mentioned; nothing is deleted.

## 2026-12-04

- A For you or Right now row just added, or kinds of pick or a content limit changed, is picked in the next five-minute run, ahead
  of the rest of the background work (only setups waiting to reach the apps go first). Several people's changes go oldest first,
  one a run, and never two runs in a row, so the rest of the work goes on between them. The row says when it is ready, "Right now · Being picked, ready by 9:45 PM", in your own time, in its sheet too, and
  so does Add row's toast; it said "Picked soon" before. If a run fails or something else holds it up, the time moves on and the
  row says it is taking longer. The page looks again at that time and fills the row where it is, without a reload.
- Hub, Home, Catalogs says whose the hub's MDBList key is ("Account: …"). A key saved before today is checked with MDBList once, when the
  page is opened; if MDBList refuses it or doesn't answer, the page says MDBList didn't say whose key it is, and asks again a day later.
- A Home kept from before 3 December saves again. Its Genres and Services folders named their pictures where they were kept
  before, so each such folder was counted twice once films and shows became one row (Genres at 97), over the 80 a row may
  send, and every change to that Home was refused with "Folders are not valid": adding a Right now row, among others. Each
  folder is there once now, in the order it was, and a row kept with more folders than may be sent saves as it is.
- A Right now row that holds nothing says so. On a person's Home, one just added says it is picked soon while something going on
  is held by none of their rows, and says it is empty when nothing else is going on; Add row says so before another is added, and
  the change says it after. On a hub's or a group's Home the same, by what is going on.
- Rows of shows say "Shows" under their name, as their name does, not "Series".
- Download a backup: password managers no longer fill the hub code or password into the passphrase, or save it. The passphrase
  comes after the password, the words offered can be copied or replaced by your own, and the sheet says how the file is used:
  on a new copy of the site with no hub, Start from a backup on its first page, with this passphrase.
- A play report an app sends (started, still playing, stopped) that the person's server could not take, because it failed
  or did not answer, is now answered as Jellyfin answers it, and sent to their server once more two seconds later. Strand
  sent nothing more for a whole play after its start was refused that way, so Activity showed a start that went quiet. A
  server that says the person is signed out is still passed on, so the app asks them to sign in again.
- When Trakt asks the hub to wait (it turns calls away for a while), nothing more goes to Trakt from the whole site until the
  wait is over: no hub, no person, no read and no write. Trakt limits each address that calls it, and the hub shares its
  addresses with many other sites, so a call made during the wait only makes it longer. What anyone does meanwhile waits and
  goes in order once it is over. Background work and each person's page say "Trakt asked us to wait until 3:40".
- The hub looks at a person's Trakt for what they watched in other apps (and at their Trakt watchlist, with "Sync my watchlist
  too") every 20 minutes while they are using their apps or watching, or something of theirs changed in the last half hour,
  as before, and about once an hour otherwise. Half of the calls Trakt turned away were these looks, made day and night.
- For someone without MDBList sync, a move to another AIOMetadata server takes their whole history along: what they watched
  and when, where they stopped, what they saved, dropped and rated. It is read from the old setup, or, with that server down
  or the setup lost there, from a locked copy the hub now keeps of each such person's history (made at most once a day, after
  something of theirs changed). The switch waits for the new server to take it in, for half an hour at most; then it goes
  ahead and the history is owed to the new setup. Background work has a row for the copies.
  If their new setup doesn't take it in, the hub keeps the copy as it is and sends it again by itself (three tries an hour
  apart, then daily) until it has; after a day their page says so. A copy too big to keep leaves the one before.
- Advanced lists every person's own setup again, with its way in, whether they have joined or not: whoever runs the hub keeps
  them working and can see them, their MDBList key included, and Privacy now says so. Each person sees their own.
- Search under Kids or Teens lists only titles whose rating the hub already knows for that person, as their rows do, and
  leaves the rest to their AIOMetadata's own search. With "Hide unreleased titles" on, a film from the last few months is
  listed once it is out to watch at home, where the hub knows that day; a title named exactly as typed is listed even before.
- Search gives the same words the same answer every time: the hub's list when it found titles that fit, otherwise their
  AIOMetadata's own search, which is asked only then (it used to be asked for every search, beside the hub, and whichever
  came first was shown). Every page, and the suggestions in Odin, come from the same side; a page past the end is empty.
  Genres said in the plural ("korean thrillers", "westerns") are understood. Wikipedia is asked only when TMDB finds nothing
  at all and typing has paused.
- Search results the hub lists come sooner: AIOMetadata is asked for their titles a few at a time, all at once, rather than
  in one long request.
- Moving the hub to another AIOMetadata or AIOStreams server no longer depends on the old one: each setup is made on the new
  server and checked before anyone is switched to it, so apps stay signed in and nobody is left without a Home, even if the
  old server is down. The old setups are removed afterwards, once a day for up to 30 days; Servers says what is still there,
  and Background work has a Leaving old servers line. A setup a server lost is made again there.
- Before the hub moves to another AIOMetadata server, the site tries it: one that takes no new setups or doesn't speak to
  player apps is refused in plain words, and nothing changes.
- The server apps see stays the same through a move, and an app that checks the server is there without signing in gets
  its last answer while AIOStreams doesn't answer.
- Delete this hub says which server didn't confirm removing its setups, and Delete anyway leaves them there.
- Servers counts what came back when titles were asked to play: how many got nothing from AIOStreams, and how many
  little-known titles simply had none.
- Backups: under Hub, General, a manager can download the whole hub as one file, locked with a passphrase only they know (and
  is offered one before deleting the hub). A new copy of the site can start from it, on its first-time setup page.
- What's been watched is one choice, Watched titles, under Playback (the hub's, a group's or someone's own): left out of
  suggestions (as before), left out everywhere (what "Hide what's been watched" did), or shown everywhere, where For you's
  suggestions and Recommended list what was watched after what's new. The hint says what each does and which rows never leave
  anything out; someone's own page says when left out everywhere can't reach every row for them, and why.
- A new For you pick no longer misses the apps when it comes in the same second as a save after an account change.
- When TMDB doesn't answer, For you, Right now, Recommended, Up Next and the Services folders go on its last answers, up to a
  month old (a search made yesterday too), rather than three days at most. The hub asks TMDB about 40% less: each
  answer is kept as long as it is good (a film's series and directors a month, recommendations three days, searches a day).
- A hub whose Home changes can't reach the apps (AIOMetadata down, or no debrid key yet) is tried again after 10 minutes,
  then less often, up to every 6 hours, rather than taking a run every few minutes.
- Odin's random unwatched row no longer holds titles already watched, or the same title twice.
- A list's count says where it ends once its last page has said so, and an app that asks for a page past the end (Strand
  does, at the end of every folder) is answered at once. A count is never cut short while more is still to come.
- The same list asked for twice at once (Odin, as it opens) is one request to the person's own server.
- Search no longer makes typing wait: the hub's answer comes as soon as it is ready, and once AIOMetadata's own has come
  it waits only a moment more for the hub's. A few letters, or a search taken back a letter while typing, are AIOMetadata's at once.
- Most Genres folders now rest on two sources: on a Home without a content limit they start with their public list mixed
  with TMDB's most popular, well rated titles in that genre or theme (the list counting twice, so its own first titles stay
  near the top), worked out once a day for the hub, TMDB's part once a week; the list follows, and the folder's old lists
  after it. A folder where TMDB's part was judged no better stays as it was, as does every folder under a content limit.
  Zombie-O-Rama's films get back the zombie films its search left out ([REC]³, Diary of the Dead, City of the Living
  Dead and others), after its first two hundred. Background work's Services line is now Services and Genres.
- Search understands what was typed: a title even misspelt or with its year, a theme ("zombie films", "korean thrillers",
  "90s", "like Arrival"), a person, a company or a TV network. The hub reads it with TMDB and the person's own server answers
  for the titles found, so posters, watched ticks and ids are theirs as before; within their content limit and "Hide unreleased
  titles". When the hub is not sure, or not quick enough, the search's answer is AIOMetadata's own, as before.
- Advanced no longer hands the manager the keys to the own setup of someone who has joined: it is listed, and said to be theirs
  alone, as it can hold their own Trakt and MDBList. A setup of someone removed is not listed at all.
- What Activity noted of anyone's watching, downloads and watchlist taps goes once it is half a year old, checked once a day, so a
  hub nobody plays on any more forgets too. Background work has a line for it, Clearing old activity.
- Up Next goes by the furthest episode someone finished: watching an early episode again no longer takes a show back there.
- New for you says that a Trakt user's films are their watchlist films out on disc or to stream, as Trakt dates them.
- Under a content limit, a service's folder asks what is on it in the US, as every other Services folder does.
- Background work names a list behind a ready-made folder or row that is gone or nearly empty (checked once a week with the
  hub's MDBList key, with how many didn't answer), and the services the day's Services round made without every source
  answering. A ready-made row's learnt titles are no longer wiped by a list that answers empty.
- PRIVACY.md says what holds now: list changes made on Trakt's or MDBList's own site cross only where `LIST_MOVES` is `send`,
  the real sizes of a whole season sent to Trakt, that Cloudflare blanks sign-ins in its log, the counts a pick keeps, the two
  new subtitle counts, and the TMDB search kept three days to order a title's versions.
- The right file first, by the versions study: a file named for another show whose longer name holds this one's ("Home
  Before Dark" when Dark is asked for) goes below the rest, and so do all of an episode's versions under another show's
  name when their lengths are all wrong. A length no longer counts against a film's other cut (Redux, Final Cut,
  remastered and the like), an extended episode, a length the server misread, or an episode whose stated running time
  every version disagrees with while its own versions agree (Columbo, Fauda, Star Trek). Six right files of one anime
  that names its season before the episode number are no longer moved down.
- The first version is one the person can follow: one whose audio is known and not in their languages, with no
  subtitle in theirs, gives its place to the next one ready to play the same way that they can follow.
- Subtitle counts also say when the first version's own tracks hold the person's language, and when there were no
  versions at all.
- Needs a look names a person once, with each of their lines beneath it, each its own link.
- For you and Right now are two stories. For you comes from what someone watches: a series, because you watched, a show to pick
  back up, a director, their genres, something different. Right now comes from what's going on: a big release, the season, what's
  new to stream, a Top 10, and someone remembered or in the news once a manager asks. Each row takes the next kind in its order
  with something today, and a For you row with nothing of the person's own takes Right now's next, so a newcomer's rows are never
  empty. Orders and switches saved before carry over, each side in its own order. Nothing is on two rows.
- Right now can have more than one row: Add row offers another, like For you's.
- Under the rows, Kinds of pick is two cards, For you and Right now, each one list: what each kind gives today, which rows it is
  on, and what it is on a tap. Dragging or switching shows the rows at once. On the hub's and a group's page, Right now's kinds
  say what is going on there, and For you's that they are each person's.
- A daily limit is set beside Pause playing, in a person's or a group's Settings, and the hub's under its daily budget. People
  see theirs under You, whether or not Playback is theirs to change.
- Needs a look lists only what someone can do something about, the same on People and under Background work, and each line opens
  where it is put right: Trakt or MDBList to sign in again, a sync that isn't going through, history that has not come in for a
  day, a profile no app can sign in to an hour after it was made, and a player left paused that has used 1,000 requests and is
  still using them ("Strand on Mac has been paused for 4 h and has used about 1,400 requests."). A wait Trakt asked for is not on
  it. A server having trouble has a plain line of its own on People.
- A player left paused stays under Watching now, "paused for 4 h", while it was heard from in the last 45 minutes, so one on a
  sleeping Mac no longer comes and goes. After that it is under its day, with when it was last heard.
- The daily budget opens with how much of it is used today, as a bar, and when it starts again. Posters asked for without a
  sign-in count to the app that asked for them where it says which it is, and Other says what is left in it. By person ends with
  those who have no count yet.
- What someone has watched on Trakt is read again an hour after Trakt turned the hub away, not the next day.
- Lists shared with the hub within a second of each other stay in the order they were shared.
- "More from" rows of Harry Potter, Fantastic Beasts, The Lord of the Rings, The Hobbit and James Bond no longer fail for a day each week,
  nor does For you for someone whose newest films include one.
- A Home is there when the app opens: the hub answers from the last good copy of it at once and asks for a fresh one behind. After you
  watch, tick, save or drop something, or change a setting, the app waits for the new answer, so nothing looks undone. The Watchlist,
  Recently Watched, Up Next and New for you are always asked for. While AIOMetadata is down, Home shows its last good copy, up to three
  days old, and the Servers card says so, a "not found" for every row during an outage too. Background work has a line for it.
- A service's folder starts with what's on top there: its Top 10 in the US, its most popular and well rated, what's new on it and what's
  trending, put together once a day, and then goes on with the list it had. So for the movies of Netflix, Prime Video, Disney+,
  Apple TV, HBO Max and Crunchyroll, and the shows of Prime Video, Disney+, HBO Max and Discovery+; the rest are as they were, where
  this was no better. Movies and shows still come in turn. Under a content limit nothing changes. If TMDB, the charts or the lists are
  down the folder keeps its last titles, and after a week, or if the hub can't answer, is the list it always was.
- Zombie-O-Rama's movies are zombie movies, and Creature Features holds creatures: giant monsters and deadly animals.
- Background work has a Services line, with how many are done.
- Odin and any app that searches by suggestions finds things now: AIOMetadata has none to give, so the hub fills them from its search.
- A search no longer mixes in anime nowhere near what was typed, and asks fewer places, so there is less to wait for. Anime is still
  found by its name. What someone chose for search on AIOMetadata is theirs.
- Right now on the hub's Home has its posters even from what was kept before it read them.

## 2026-12-03

- On Activity a person's name and picture open their own Activity, each of several's their own.
- People says where someone is in plain words: "Hasn't joined yet", "Joined · no app yet", then "Nothing watched yet" until they
  play or download something. Their page says the same.
- A change saved on the site reaches the apps even if the page was closed straight after or AIOMetadata was down: the hub sends it.
- One job that keeps failing no longer holds up the hub's other background work, and one person's calls waiting for Trakt no longer hold
  up the daily Trakt and MDBList check for everyone.
- Disconnecting Trakt forgets only what came from Trakt: ratings for a content limit and MDBList's pages stay.
- A tick your own server refuses isn't counted as sent, and the daily send to Trakt is tried again when it couldn't be finished.
- A length of time is written one way everywhere: "45 min", "2 h", "3 days".
- Background work says how far For you and Right now are while several people are being picked for ("4 of 11 Homes").
- The hub's Home and a group's show Right now as most people will see it, with its posters, and say that each person's may differ.
  With nothing on they say so, and under a content limit only what fits counts.
- Services is one row, and so is Genres: a folder opens its movies and its shows together, one of each in turn, instead of a row
  for movies and another for shows. Every Home keeps what it had: a row is on if either was, and a folder is hidden only if it was
  hidden in both. Under a content limit a folder opens only the kind that suits it.
- Folders that hold what they say. Crime is crime, Anime is all of it, Creature Features has creatures, Animated Comedies is
  comedies (and not anime), and Zombie shows has more than nine. HBO Max shows had one title: it is what HBO Max has in the US.
  Arthouse Animation is called Stop Motion, which is what it holds, and Learning Corner is History, in order; both have pictures
  without the old names. History, in order is no longer shown under the Kids limit, as it wasn't made for children.
- "More from …" lists a whole series you've started: what's left first, then the films you've seen. It goes once you've seen them all.
- Right now: a row on Home that holds something only while something big is going on in film, and is gone again after. It starts with
  "Before …", the earlier films of a series with a new one out soon. Two more kinds wait to be switched on, under For you: the films
  of someone who just died, and of an actor in the news. Public data only, never what anyone here watches.
  Its films are there whether they were watched or not. A series is there from two weeks before the new film to three after, someone
  who died for a week, and the row changes once a week as a rule, sooner when something bigger happens.
- What you've seen counts in full. For you and Recommended leave out everything Trakt has you as having watched, not only the
  newest, and everything you finished here, not only the last 300. A title is known by its IMDb id or its TMDB id, so one watched
  here without Trakt is recognised everywhere. A film you mark unwatched counts as not seen at once.
- Recommended leaves out what you've seen by the moment you open it, shows you dropped or hid on Trakt, and titles you chose not to
  pick from.
- Rows that suggest something new leave out what you've seen, everywhere: More from a director, Your genres, Something different, New
  to stream and the popular stand-ins too, which AIOMetadata used to fill. A season, a Top 10 and Right now list everything, watched
  or not, and may be picked however much of it you've seen. Under a content limit these are still AIOMetadata's, rated by TMDB.
- More from a director lists only films they directed, not ones they produced or wrote. What you watch as shows counts towards the
  film genre it is nearest to. Pick back up drops a show you've started again. A popular stand-in is what the Popular rows are.
- "Hide what's been watched" says exactly what it does.
- For you's three rows start with a movie series, then Because you watched, then the season while there is one (else New to stream).
  An order someone chose stays theirs.
- Someone in the news who dies is remembered at once, and is in the news no more. A series with more than 20 films lists all of them.
- Ratings for a content limit are looked up every half hour on a busy day too, so a Kids or Teens Home fills sooner. A row of shows
  under a limit no longer asks TMDB for ratings it has no way to give: what is rated above the limit is left out after, as before.
- The Watchlist says Trakt and MDBList only where both fill it. Add row says "Because you watched or saved". Ready-made rows for a
  season come and go by the same day (UTC) as For you's.
- What every row is made of is written down in docs/rows.md: where its titles come from, what is left out and in what order.
- Someone whose Trakt or MDBList has never answered is picked for once it has, instead of as if they had watched nothing.
- The bar for a busy day has no stripe down its side.
- The manager's Sponsor link has its own line under the credit, and is there from the start instead of appearing once the page
  has loaded.
- Long lists on Trakt and MDBList are read to the end everywhere, not only where it was noticed: Recently Watched and For you
  from MDBList, the lists you liked, and the shows you dropped or hid. A very long MDBList is read again less often, so it
  doesn't use up the calls MDBList allows in a day.
- A list you share stays shared when you like more lists than the hub reads. One it hadn't read could stop being shared.
- The daily check between Trakt and MDBList only compares as far back as it read. After a very busy two weeks it could take
  an older play for one Trakt was missing. Add row offers up to 500 of your own lists (it was 100).
- Marking a season or show of more than 60 episodes as watched counts every episode and reaches Trakt. It was left out
  before.
- Connecting the same Trakt account again after its sign-in ran out no longer offers to send what Trakt already had.
- A new MDBList key that MDBList is too busy to check is never called wrong. It asks you to try again.
- What sync does says how often Trakt is really looked at, and Background work shows the hours it really uses.
- If what you watched can't be read for a moment, For you keeps your rows and picks for the next person instead of picking
  as if you'd watched nothing. Problems after something done in an app are now logged.
- "Because you watched" in Add row knows every title its ready-made rows hold, learnt once a week from where each row gets its
  titles. It knew a short hand-kept list before. It has a line under Background work.
- Better sources for ready-made rows: Star Wars shows include the animated ones, Marvel films and Studio Ghibli leave out shorts,
  and there is a Halloween row made for children under a content limit.
- Each person's week sits with the person: People says it in brief ("Watched today · 6 h this week"), and their own
  Activity opens with it in full. The main Activity, and a group's, is only the feed.
- Hub, General has one Servers card: the AIOStreams server, the AIOMetadata server and the refresh address, each with how
  it is doing. When a server stops answering the apps properly, the card and "Needs a look" say since when; press a row to
  change its address. Today's requests against the daily budget are under it.
- A Home follows its group's until anything on it is changed, then it is its own copy. Switching a row on or off counts too: it
  used to be kept apart, and the page went on saying the Home followed the group. Homes with such a choice look as they did,
  and now say they have their own changes, with the way back to the group's Home.
- Continue watching and Upcoming are the first row on Home, greyed: the player adds these itself.
- Rows switched off are at the top of Add row, one tap from being back where they were (on the page itself, for someone who
  can't add rows). Moving a row leaves the ones that are off where they were.
- Lists shared with the hub wait in Add row instead of sitting on every Home: all of someone's lists as one row, or any list as
  a row of its own. Ones already switched on stay.
- Any folder can be hidden, on the rows by service and by genre, My lists and Lists I liked, lists shared with the hub and the
  ready-made rows with folders. All of them can be put in order and renamed for that Home, and a new list comes last.
- A hub has no set number of people any more (it was 20). The limit came from AIOStreams, which nobody signs in through any
  more; what really bounds a hub is how much its people watch in a day, which the daily request warning already watches.
- The last 2,000 titles watched on MDBList count (it was 300), so an older film isn't offered as if it had never been watched.
- The folder pictures for services and genres come from a fixed version of the art they're drawn from, so a change there
  can't blank them.
- Only your subtitle languages from OpenSubtitles reach the player, and a subtitle source that failed no longer shows as
  a track named "[❌] … fetch failed".
- Everything you've watched on MDBList is read, not just the first 500. MDBList hands its list over in pages, and the hub
  stopped after the first, so bringing your places level re-sent what MDBList already had (it kept one play each).

## 2026-12-02

- The hub keeps count of the subtitles offered at each play: whether a subtitle source answered, failed or gave nothing,
  and whether the file's own subtitles name their language. So when subtitles stop coming, it's clear since when. Counts
  only, never the title.
- For you moves on through everything it has to pick from before it repeats. Once each title had had its turn, one watched
  very lately could come back every day. What was not shown in the last days comes first, then what was shown longest ago.
- The site has a new logo (one hub, three people), its colour is violet, and each account picks its accent under Account,
  Appearance. The iPhone home screen has a proper icon.
- Accents read well as text in light too (amber, teal and sky were too pale), switches show plainly on and off, and the
  accent picker names the chosen one, works with the arrow keys and is thumb-sized on a phone.
- "Needs a look" is on top of People when something is wrong, instead of only under Hub, General. It also says when a
  player has been left paused for three hours or more: it keeps using up requests until it is closed.
- A play deleted on Trakt stays deleted. With both syncs on, a recent play told to Trakt as it happened, then deleted there,
  could come back once from MDBList. Plays told live now count as sent, and the daily check remembers every play it saw in
  both places, so one later missing from either is taken as deleted.
- A show dropped (or taken back) on Trakt's own site leaves the hub's rows within about 20 minutes of a check, not a day later.
- "Shared by …" on Home shows its lists' own pictures (it had blank posters). Sharing lists is a row of its own on the Trakt card,
  and its sheet shows that the lists are being read; opened again, the last ones show at once.
- Home's small posters show in Safari and on iPhone again (the box they sit in was 4 pixels wide there).
- Lists shared with the hub: Trakt not answering is no longer shown as "No lists on your Trakt yet". The last known lists show,
  or when to look again; nothing is shared until they can be read.
- Marking unwatched in an app something never played through the hub is a line on Activity, like a drop or a clear.
- The history catch-up says which places it copies between. What sync does names a change only where the hub sends it, and
  says why an un-watch on Trakt's site can't be followed.
- Where the copy sets `LIST_MOVES` to `send`, a show dropped on Trakt's own site is dropped in the apps too, within about 20
  minutes, through the person's own setup (and from there on MDBList, with MDBList Sync on). Elsewhere it is only counted. Only adds; listed under What was synced. What sync does now says what crosses
  from each site and what stays there.
- When something is waiting for Trakt, the Sync line on Accounts says how many and when they go, with a thin bar filling up
  to then, and Show them lists each title and what it is. Your manager sees the count and the time under Needs a look.
- The history catch-up keeps a play deleted on Trakt or MDBList deleted, like the daily look does.
- "Things you've watched aren't on Trakt" no longer lists what Trakt has. Trakt now gives its list of watched shows a
  hundred at a time and without their episodes, so the history catch-up saw none of them there and offered them all. It reads
  the Trakt history instead when the list comes like that.
- With both syncs on, and where the copy sets `LIST_MOVES` to `send`, what is saved to the MDBList watchlist or dropped on
  MDBList's own site reaches Trakt within about an hour (elsewhere it is only counted). Only adds, and only what changed after the first look; an import of over 100 at once is left alone. Taking something
  off MDBList changes nothing on Trakt. Listed under What was synced. (Migration 0057 adds where each look got to.)
- Turning MDBList Sync on or off keeps what is saved. Apps read saves from the server or from MDBList, never both, so a save
  only one of them had left the apps at the switch. It is now copied across first, either way. Nothing is taken off either.
  (PRIVACY.md said the hub never writes a saved title to MDBList: it now does, at that one moment, and says so.)
- The theme starts on Match device, for everyone and for pages shown signed out: light where the device asks for light, dark
  otherwise. (Migration 0056 moves everyone who was on dark, the default until now.) The browser's bar takes the page's colour.
- Each person picks their own theme and accent for their page, under You. Only they can.
  (Migration 0055 adds both to people.)
- Home is a list: one line a row, with small pictures, where it comes from, its switch and the grip. Tapping a row opens its
  sheet: all its pictures to scroll through (up to 20 posters, was 8), what it is, its name, its folders and Remove. The For
  you settings are one line under the rows.
- Accounts is about half as long. Each account is one card: who it is connected as, its switches under it, and Manage, which
  holds what connecting gives and Disconnect. What sync does is folded at the foot, beside What was synced. "Show my Trakt
  watchlist in your apps" is now "Sync my watchlist too", under Sync, and works the same: Sync alone sends what is saved in
  the apps to Trakt, and this brings Trakt's changes back.
- Quieter colours: filter buttons are tinted instead of filled, where a Home row comes from is said in grey, links inside
  a sentence are underlined, and deleting the hub is red while signing out is not. The accents Coral and Mono are gone;
  an account on either is on violet. (Migration 0054 moves them.)

## 2026-12-01

- A person can share their own Trakt lists, and lists they liked on Trakt, with the hub. On the Trakt card of their
  Accounts page, "Shared with the hub" says how many, and Change has a switch for each list. Everyone else in the hub gets
  one row per sharer, "Shared by Ada", with a wide tile for each list, pictured like the My lists row. It starts off and
  is offered under Add row, Shared in this hub; a manager can switch it on for the people they manage. The hub reads the
  lists with the sharer's Trakt, once for everyone, so viewers need no Trakt and private lists work; each viewer's
  content limit still applies. Viewers see only the sharer's name and each list's name, picture and titles. A list
  shared later becomes a new tile, an unshared one goes, and with nothing shared the row goes. Lists also go when the
  sharer disconnects Trakt, deletes a list or makes it private, or leaves the hub. Lists are never shared across hubs.
  MDBList lists can't be shared yet. (Migration 0051 adds the shared_lists table.)
- Recommended Movies and Recommended Shows use Trakt and the hub together. With Trakt connected the rows used to be
  Trakt's recommendations alone, and with Trakt sync off Trakt never heard what was watched here, so they drifted. Now
  each row is Trakt's list and the hub's own as one: titles both suggest come first, then one from Trakt and one from the
  hub in turn. Trakt's list leaves out anything the hub knows the person watched, downloaded or saved, including what
  they finished here a moment ago. It is the same with or without a content limit. In the hub's own list, a title more of
  the person's latest titles point to now comes first. Without Trakt nothing changes.
- A daily limit is now a share of the hub's daily budget, set with a slider from 5% to 100% in steps of 5, with no limit
  at its far left. The budget is `DAILY_REQUESTS`, or a smaller number set under Hub, General, Daily budget. With neither,
  the slider cannot be moved, it says "Set a daily budget for the hub first", and nothing is limited. Its words say what
  the share buys: "40% · about 4 hours of watching a day." Shares pass down from the hub to a group to a person as before,
  each against the person's own count, and may add up to more than 100%. A hub that had limits as numbers got a budget of
  the largest of them, and each number became its share of it, rounded to 5%.
- A new hub starts with a daily budget of 20,000 requests and 40% of it for each person (8,000 a day). Hubs made before
  keep what they had.
- Daily budget (Hub, General) has a Today card under it: the hub's requests so far today by app and by person, each with a bar and a percent,
  and the total, as a part of today's budget when there is one.
- AIOMetadata reading a person's rows now counts as their hub's requests, under AIOMetadata. It counted as this site's
  under no hub, which is why "this site" could show twice in a day's counts.
- Trakt's limit of one change a second per person is kept to. A person's changes to Trakt go a second apart, so a burst
  of hearts, ticks or un-marks in an app is no longer turned away. Those made while one is still being sent wait behind it
  and keep their order.
- Changes that wait for Trakt go together where Trakt allows it. Several watchlist adds, history adds or removals, or
  drops of one person's go in one call, in the order they were made. An add and a later remove of the same title stay
  two calls, in that order. A title Trakt does not recognise in such a call is done with, as it was when sent alone.
- A short wait Trakt asks for is sat out at once. A wait of up to twenty seconds is sat out by the request that met it,
  and a background run sits out waits of up to ten seconds rather than leaving the rest of that person's changes to the
  next run. "Trakt asked us to wait until …" now shows only for longer waits.

## 2026-11-30

- Activity shows whose line it is at a glance. Each title's poster has the person's initial on its corner, in their
  own colour, and their name leads the line in white. This covers Watching now, plays, downloads and watchlist lines.
  Sign-ins already show the person. A person's own Activity, or a group of one, leaves both out, since every line there
  is theirs.
- Sync is three switches now, with one promise. **Trakt sync:** what you do in your apps reaches Trakt. **MDBList sync:**
  what you do in your apps reaches MDBList. **Show my Trakt watchlist in your apps** is the one extra. Watch, mark watched
  or unwatched, add to or take off your watchlist, drop or un-drop a show, or clear something from Continue Watching in
  any app, and each account whose sync is on gets it. What's new for Trakt:
  - A show dropped in an app (Strand's Drop) goes on Trakt's dropped shows, and un-dropping it takes it off. Only a show
    the hub dropped is ever un-dropped there, so a drop made on Trakt's own site stays. A film dropped sends nothing.
  - Odin's way of ticking (UserData with Played) adds to or removes from Trakt history like any tick, and clearing
    something from Continue Watching removes its paused spot on Trakt.
  - "Up to Here Watched" and the older PlayingItems playback reports are handled like the rest.
  - A watchlist change in an app needs only Trakt sync now, not the old Watchlist switch. Hearts on a season or an
    episode, which the apps' server ignores, are ignored here too, and no longer show on Activity.
  - A tick reaches Trakt only once the person's server has taken it; a refused one sends nothing.
  - Turning Trakt sync off drops everything still waiting for Trakt, watchlist changes included.
- MDBList gets watchlist changes whenever MDBList sync is on: the person's setup passes them on and shows their MDBList
  watchlist as their saved titles. Without Trakt there is no watchlist switch any more.
- The old Watchlist switch is now "Show my Trakt watchlist in your apps": people who had it on keep it on. It no longer
  changes anyone's setup, and its offer to add saved titles to Trakt shows only while Trakt sync is on. The Background
  work row is renamed "Trakt watchlist in your apps".
- Activity has lines for shows dropped and un-dropped and for titles cleared from Continue Watching, like the watchlist
  lines. Changes made directly on Trakt's own site still stay there, apart from new watches and the Trakt watchlist,
  and the Sync card says so once.

- Activity says how far a download got. When the app was told the file's size (as it is when it looks at a title's
  versions), a download read to the end shows as downloaded, and one that stopped partway shows as "download stopped at
  about 40%" once nothing has been read of it for ten minutes. A download whose end the hub can't see shows as "started a
  download": the size wasn't given, the app asked for the whole file in one go (as Streamyfin does), or it is still
  going. The hub only notes how far each read asked to go and the size the app was told; it never reads the file or asks
  anyone its size. Downloads from before this update read as they did, and every download still counts toward For you and
  Recommended.
- The daily limit says what it buys in hours of watching: "About 3 hours of watching a day at this hub's usual rate." The
  rate is the hub's own requests per hour of watching over the last week, or 400 an hour until three hours have been
  watched.
- Activity no longer lists a player getting ready to play as a download. Some apps read the start of the next
  episode's file during the credits, or a little of a film's file as they start it or carry on from the middle, and
  then nobody pressed play; those were shown as downloaded. Now a file read with no play around it counts as a download
  only when it came through the download address, was read from the start in full (not a small peek), or was read ten
  times or more. Anything less isn't listed at all. Downloads from before this update are judged as they were.
- Activity shows watchlist changes made in the apps: "added to watchlist" and "took off watchlist", with the title, the
  device and app, and where, for everyone whatever their sync switches. An add and a remove of the same title within
  ten minutes cancel out, and neither shows. Changes the hub itself makes on someone's server (Watchlist sync) aren't
  listed. They are kept half a year, like the other Activity notes.
- Sign-in lines on Activity look like the rest: a picture-sized slot for the person, "Signed in", who, then the app,
  platform and place on the line below, and a day and time like a play's ("Tuesday, 2:01 PM"). Several people signed in
  on the same app and platform within five minutes are one line ("Ada, Ben and Chi", or "Ada, Ben and 3 others" for more
  than four). Filtered to a person or a group, the line names only them. Downloads and watchlist lines also give the
  time with the weekday now.

- Films get a skip-credits button. AIOMetadata only has skip markers for episodes, so when a film comes back with none,
  the hub asks IntroDB by the film's IMDb id and offers its end credits. The skip stops where a scene inside the credits
  starts. A film whose server has markers keeps its own, shows are untouched, and nothing about who is watching is sent. Answers are kept for everyone: 30 days when found, 7 when IntroDB has none, 3
  when it fails; a slow IntroDB (over two seconds) never holds up the player.
- Daily limits. Under Playback, a manager can give a person, a group or the whole hub a number of requests a day
  across their own apps. It passes down like any other setting: set on a group or the hub, each person in it gets
  that much, and one busy person only stops themselves. A person can't change their own. Past it, browsing still works, but each film or episode offers one version, "Today's limit is reached.
  Back at 1:00 AM." (the time where the app is; "Back after midnight" when that isn't known), until the count starts
  again at midnight UTC. Downloads are refused and nothing of it is recorded, as for a pause; a pause says its own
  words. People shows "Past today's limit" under the person's name. A limit under 2,000 is counted request by request.
- The site's daily allowance is now a setting, `DAILY_REQUESTS` (`setup.mjs` asks; 100000 on the Free plan). Unset, the
  hub assumes no limit and shows nothing about requests. The busy-day line measures against it. The automatic "bigger plan" check is gone: the setting says it.
- A paused person (or group) now sees why a title won't play, in every app. Each film or episode offers one version
  called "Not playing right now. Try again later.", and playing it shows a short clip saying the same. Nothing of it
  is recorded: no play, no Activity line, no Trakt or MDBList, no resume point moved. Downloads stay refused.
- A busy day is said before it runs out. Once the requests on a day pass about 60% of the daily allowance, the hub's
  manager sees one line on top of People (Dismiss puts it away until the next day) and on Hub, General, Background work:
  how much is used, which app used most, and when it starts again, in their own time. On a site with several hubs it also
  gives the other hubs' share as one total. The hub counts one request in twenty, as totals per app and day, nothing
  about who asked or what.
- If the allowance does run out, the site says so plainly, in place of an error: apps work again at the time it starts
  again, and nothing is lost.

- Trakt sync's one-off offer counts everything a person has watched that Trakt lacks: "N things you've watched aren't
  on Trakt." Their history lives in one home, their own server or, with MDBList sync on, their MDBList, and the offer
  is what that home has from before sync was turned on that Trakt doesn't: what they played or ticked here, what the hub
  ticked on their server, and with MDBList sync on everything their MDBList has. It is counted as their history is
  brought in, and nothing goes to Trakt until they press Add them (Not now is kept). A mark with no date is offered
  rather than sent. Everyone with Trakt sync on is brought in once more after this update so theirs is counted.
- Home looks fresher. Recommended Movies, Recommended Shows and For you's "Because you watched" rows (and downloaded,
  saved) show a different part of their first page four times a day, and not the same part for everyone. Nothing is
  added or removed: the same twenty titles, with a different part first, each part in its ranked order. Page two and
  later stay as they were, and rows with an order of their own (Up Next, New for you, Recently Watched, Watchlist,
  lists, Top 10, More from a series, Pick back up) never change. Under a content limit only titles that pass are shown.
- Settings are easier to find. A person's Settings tab names their content limit ("Now Kids") and links to Playback,
  where it is set; Change playback says it covers what shows up too. Each Home tab (hub, group, person, and a person's
  own page when they can see Playback) has one line above For you pointing to Playback for hiding watched titles,
  spoilers and posters. The TMDB and MDBList keys moved from Hub, Sources to Hub, Home, above the rows they build.
- On a phone, a tab bar with more tabs than fit fades at the edge where more are hidden.
- While anyone's history is being brought in, their Sync card and Hub, General, Background work update by themselves
  every 30 seconds, and stop once it is done or the page is out of sight.
- Background work names its rows plainly: Sending Home changes to the apps, Telling apps to refresh, Keeping Trakt and
  MDBList matched, Filling gaps in MDBList, Saved titles and Trakt watchlist.
- Activity: the group list beside Refresh is the same height on every phone, iPhones included.

- For you: downloads count as interest. A film or show someone downloaded and has not watched seeds their picks
  ("Because you downloaded …"), their Recommended rows and the shows New for you follows, and is left out of those rows.
  It is never counted as watched: not in Recently Watched, Up Next, Pick back up, hiding what's been watched, or Trakt and
  MDBList. With fewer than four titles to go on, titles on their watchlist seed "Because you saved …".
- For you: Top 10 comes from every streaming service charted in the person's country (where they last played, else last
  downloaded, else the world; every country the charts have), a different service leading each day. A new kind, New to
  stream: films out to stream or buy there in the last month. At most three of a kind in a day's pick.
- For you under a Kids or Teens limit: every kind can be picked. Rows the hub fills, and the Top 10 (from the kids chart
  where the country has one), count and show only titles rated for the limit; ratings not known yet are looked up for a
  later pick. "Because you watched, from" is gone (the daily rotation covers older watching); the "Hide what's been
  watched" line now says it needs MDBList sync.
- Turning on Trakt or MDBList sync brings everything level once: every place a person has connected (their own setup,
  their MDBList, their Trakt) ends up with every film and episode they watched in any of them, a little each background
  run, one person at a time. It also runs after a move to another AIOMetadata server, and when MDBList sync goes off
  while Trakt sync stays on. It only adds, compares by whether something was watched at all (so nothing is doubled on
  Trakt), and keeps to the same rules as the rest of sync: what was marked unwatched in an app, left out, or sent before
  stays as it is, and with Trakt sync off nothing goes to Trakt. A season their server still has wholly unwatched is one
  tick. Their Sync card shows "Bringing in your history" with a bar, and suggests MDBList while a long way is left to go
  to their own server. Replaces the one-off tick of the latest episode of each show watched on Trakt in the last 120 days.
- Background work under Hub, General: one line on top saying how it all stands, "Needs a look" for anyone whose sync is
  failing, whose MDBList key is refused, who needs to sign in to Trakt again or whom Trakt asked to wait, a bar for each
  person whose history is being brought in, and the jobs in three groups (Apps, Trakt and MDBList, Rows) with one line
  each. How often each runs is behind a button.

## 2026-11-29

- The right file first: in the versions an app is offered for a film or an episode, the hub puts the ones that are
  probably another title below the rest, files already in the library included. AIOStreams now also leaves out files
  dated another year and episode files named for another episode. A file that holds two episodes says so in every
  ready-made label. Each hub's setups are saved again once after the update.
- A stream label stored as 'short', one of the names the ready-made labels had for a day, now means Standard, not
  Compact. It was the unasked default of a design that was dropped, never anyone's choice. Each hub's setups are saved
  again once after the update, so a hub still holding it is sent Standard.
- The stream label examples show a fourth stream, one already in the debrid account's library, so the ☁️ mark is shown
  in all three labels. Like the others, it was rendered with AIOStreams' own formatter.
- People: the line under each name says when they last watched: "Watching now", "Watched today", "Watched yesterday",
  "Last watched 3 days ago" (up to 30 days), "Last watched over a month ago" or "Hasn’t watched anything yet", after
  "Paused" and "Link not opened yet" as before. It replaces the count of rows on Home. The dot beside a name shows only
  while that person is watching something, in green, as Activity's "Watching now" counts it. Activity's answer carries
  each person's last play time for it.
- Each app request from a signed-in person writes one line to the copy's Cloudflare request log naming the person by
  their id within the hub, and nothing else. The privacy page says what that log holds, for how long, who can read it,
  and how to keep less of it or none.

## 2026-11-28

- A person's page always needs that person's password or passkey. Opening someone's invite link asks for it, whoever is
  signed in on that browser, the manager included: the manager no longer gets into a joined person's page without it.
  Signed in that way next to the manager, the tab is the person's and the manager stays signed in in other tabs, with
  "Back to manager" as before; Sign out there ends only the person's sign-in. A manager's browser that was already inside
  someone's page from before this update is asked for the password too.
- A link nobody has used yet lets whoever opens it choose the password, the signed-in manager too. That is how a manager
  adds themselves, or sets up a page for a child or a shared TV: "Open link" on the person's Invite card. The "hasn't
  joined yet, send them this link" dead end is gone.
- Signed in as a person next to the manager, their page is complete: the Passkeys section shows on You, passkeys can be
  added and removed there, and the "Skip the password next time" offer follows its usual rules.
- Activity: a play that began before midnight and was last heard after it now says when it began ("Yesterday 11:40 PM,
  last heard 12:20 AM", or "Yesterday 11:40 PM to 12:20 AM" once it ended). It used to show the later time alone. Under
  an earlier day, both weekdays are named.
- Activity: a title whose file runs longer than its listing no longer shows a false "skipped N min" on the first sitting
  that runs past the listed length. Sittings noted before this update keep the gap they were stored with.
- Marking a whole show or season unwatched in an app now works at any size. Every episode is noted as unwatched at once,
  so none is brought back. With Trakt sync on, the plays are removed from Trakt 60 episodes a call: the first two calls
  go out at once and the rest follow in the background, a few every five minutes, tried again like any other write for
  up to a week. Until now, over 60 episodes nothing was sent or noted. With Trakt sync off nothing is sent, as before.
  A tick on a whole show or season is unchanged, 60 episodes at most.
- The preview's banner no longer lists the people to "see it as": they are on the page. A person's own page opens from
  "Open link" on their Invite card, which asks for a password as a real hub does; the preview takes any password, or
  none.
- The footer has a small "Sponsor" link for the signed-in manager. People who were invited never see it, nor do the
  signed-out pages or anyone's invite link. `docs/development.md` says where to change or remove it in your own copy.
- Setups catch up by themselves after an update. When a new version changes what the hub writes to people's setups
  with no setting changing, each hub's setups are saved again once in the background, one hub every other five-minute
  run, behind any hub with real Home changes waiting. Until then "Home changes to the apps" under Background work says
  an update is waiting. Nothing new in the database: the version a hub was last sent under is kept with its other
  kept answers (`rows_cache`).
- The privacy page says who can read a copy's request log at Cloudflare, and for how long.
- The old way of answering the player apps is gone, and the `FRONT` setting with it. Every copy already ran with each
  person's apps answered by their own AIOMetadata setup, with streams from AIOStreams. That is now the only way, with
  nothing to switch on. A copy that still sets `FRONT` is unaffected: the setting is no longer read, so it can be
  removed whenever convenient. Nothing in the database changes.
- The licence is now MIT or Apache 2.0, your choice. It was AGPL only because of the AIOStreams formatter code, which is
  no longer here. Earlier versions stay under the licence they were published with.
- Stream labels are ready-made now. Under Sources, "Stream label" offers three, each shown with three example streams:
  - Standard, four lines: the picture (resolution, source, video format, HDR and the like), the title with its year and
    episode, the size with bitrate and length, then the sound and a flag for each language.
  - Full: the label every hub has had until now, unchanged, with everything known about the stream.
  - Compact, two lines: the picture and the size, then the sound and the languages.
- Standard is the label for everyone who never picked one. A hub on the earlier default label now shows Standard, by
  itself, a few minutes after updating (see "Setups catch up by themselves", above). Full, the earlier label unchanged,
  is one click away under Hub, Sources. A label written in the Custom box is left as it is. New hubs start on Standard.
  A person can pick any of the three for themselves.
- In Standard and Compact every stream starts with two marks. The first says how soon it plays: ⚡ at once, ⏳ after the
  file is fetched, ☁️ already in the debrid account's library. The second is the picture: 🔥 4K, ✨ 1440p, 🚀 1080p,
  💿 720p, 💩 anything lower. A line with nothing to show is left out.
- Custom is for the manager, on the hub or a group: two boxes of AIOStreams formatter text, with a link to AIOStreams'
  own editor and to its reference. There is no live preview any more.
- The copy of AIOStreams' formatter that drew the live preview is gone (`formatter-preview/`, and the `buffer`
  dependency with it).
- Passkeys are for everyone now, not only the manager. A person adds one on their own page, under You, and after that
  signs in with their fingerprint, face or screen lock: from their link, or from the site's front page, where the one
  "Use a passkey" button opens a manager's hub or a person's own page, whoever the passkey belongs to. The password comes
  first and always works: a passkey is added only after signing in with one.
- After signing in with a password, a person or a manager with no passkey is offered one in a single line on their page,
  once on each device. "Not now" ends it there for good.
- A person's passkeys are theirs alone. Their manager sees how many they have and nothing else, and cannot add or remove
  one. "Reset" under a person's Forgotten password now removes their passkeys with
  their password, for a lost or stolen device. Removing a person or the hub removes them too.
- A passkey works only at the address it was made on. A site that moves to a new address keeps its passwords; passkeys
  are added again there. The Passkeys list says so.
- A passkey the site already holds is refused when added a second time, instead of being reported as added.
- New table `person_passkeys` (migration 0037).
- A content limit now covers every row the hub makes itself, not only the ones AIOMetadata builds: the Watchlist, Recently
  Watched, Up Next, New for you, a person's own Trakt lists and Recommended all leave out what is rated above Kids or Teens,
  and what has no US rating. A row is filtered as it is read, so a limit the manager changes counts at the next refresh.
  Ratings are looked up on TMDB a few titles each run (new row under Hub, General, Background work: "Ratings for content
  limits"), and a title is left out until its rating is known. Under a limit the hub also saves to Favorites only what the
  limit lets through; it never takes a saved title away for a limit, and what was watched is untouched.
- First-time setup has a Servers step, before anything is set up on a server: the site's own AIOStreams and AIOMetadata
  servers are filled in as recommended, and another address is checked the way it is under Hub, General.
- The Servers card names this site's own servers as it is set up, not a fixed name, and says what moving really does:
  the old setups are removed first and new ones made, apps stay signed in, and watched marks are kept on the server and do
  not move. With MDBList sync on, what was watched comes back by itself.
- The Hub page finds who has played something with one look per person, not a read of every play.
- The preview (`/?sample`) is the real site now, not a second copy of it: the same pages, asking a pretend hub kept in the
  browser instead of the network. Its data is recorded from the local test Worker (`npm run sample:record`), changes made
  in it are kept in that browser until Reset, and a person's own page opens from their link. The
  test run fails when the recording no longer matches what the Worker answers.
- The README is one page, and the rest moved to `docs/`: Setting up, Updating, Settings, Features, How it works, Cost and
  limits, Working on it. What's new lives in this file.
- The two server settings are named for what they are: `AIOSTREAMS_ORIGIN` and `AIOMETADATA_ORIGIN`. The earlier names,
  `UP_ORIGIN` and `AIOM_ORIGIN`, still work.
- New setting `WEB_PLAYER`: where "Watch in a browser" on a person's Devices page goes, or `off` to hide it.
- The Hub page asks the database for far less each time it opens.
- The setup script stops instead of making a new `VAULT_KEY` when the site already has one, says which database it uses,
  and explains a failed step in plain words. It needs Node 22 or newer.
- A few addresses only the tests ask are closed on a real site.

## 2026-11-27

- Trakt shows someone as watching as soon as they start, not two minutes in. Something opened and closed within two
  minutes still never counts as watched: it ends on Trakt as paused, at the spot it had before where there was one.
- A start, pause or stop that Trakt turns away for being asked too often is sent again when the wait Trakt asked for ends,
  as the title is by then, and never a start after its stop. Several rows opening at once read the same Trakt list once.
- New, under Hub, General: "Call this address when Home changes". After a Home change has reached the apps, the hub sends
  one empty request to an address the manager entered, at most once every five minutes. Background work shows how the
  last one went.
- What you watched is one list for every row: your Trakt history, your MDBList and what you finished here, newest first, a
  title in more than one of them once. Recently Watched is that list, For you and Recommended go by it, and connecting Trakt
  no longer stops your MDBList from being read. "Watched here" means finished or ticked, never only begun.
- Up Next and New for you add what Trakt does not know of: with Trakt connected, a show you finished an episode of here
  while Trakt sync was off, or one only your MDBList has, comes after Trakt's own. Without Trakt, shows you watch on
  MDBList count as well as the ones you watch here.
- A row that leaves out what you watched lists nothing while one of your accounts has never answered, instead of listing
  titles you may have seen.
- The offer to add earlier plays to Trakt is checked first. It lists only what you finished, leaves out anything Trakt
  already has, and does not show while Trakt is not answering. Connecting the same Trakt account again no longer offers
  what Trakt was already told.
- Right after connecting Trakt, the Trakt row in Sync carries a Recommended tag until you turn it on. The separate box that
  asked the same thing is gone.
- A change that alters someone's rows (connecting or removing Trakt or an MDBList key, the Watchlist switch) reaches their
  apps within seconds with no page open, and a Home change left waiting is sent by the next background run or the one after,
  ahead of the other background work. Hub, General, Background work says when one is waiting and since when.
- The rows by service and by genre say what order they are in: most popular first.
- A new hub's Home starts in a new order: New for you (on) and the Watchlist, a For you row and the Recommended rows,
  Trending and a For you row, the rows by service and by genre, a For you row and the themed collections, Top Rated, then
  Recently Watched. Up Next and the Popular rows start off. A Home saved before is left as it is;
  `node scripts/default-home.mjs` prints the new default rows for bringing one to it by hand.
- Up Next and New for you work without Trakt. Up Next lists the shows you watch here that have a next episode out. New for
  you lists new episodes of those shows and of shows on your MDBList watchlist, and watchlist movies now out to stream. The
  hub checks what has come out once a day. With Trakt connected both rows follow Trakt, as before.
- My lists and Lists I liked hold your MDBList lists too, next to your Trakt ones, or by themselves without Trakt. They are
  read with your own MDBList key only.
- The rows by streaming service and by genre say what order their titles are in: each tile opens a public list, in that
  list's own order. Under a content limit a service tile shows the most popular on TMDB first.
- Unwatching something you had only marked as watched here removes just that one play from Trakt. A play Trakt had from
  before stays. Unwatching something you really played here still removes every play of it, as before. If Trakt does not
  answer when that one play is looked for, it is tried again like any other write, for up to a week.
- A For you row of a film series is named "More from" the series, since what is left may be an earlier film. It no longer
  lists a film you watched elsewhere after you mark something else unwatched.
- The Trakt card says plainly what connecting does for For you: it also learns from what you watched on Trakt. The MDBList
  card says the same of MDBList, which For you reads only while Trakt is not connected.
- Activity shows what happened: marking something watched and then unwatched leaves nothing on it. If you had really played the title, the play
  stays and a small line says it was marked unwatched.

## 2026-11-26

- Unwatch something in an app and, with Trakt sync on, its plays leave your Trakt history too (every play of that film or
  episode; a season or show is each of its episodes, up to 60). It stays unwatched here: older plays Trakt or MDBList still
  list are not brought back, and watching it again syncs as usual. Unwatching on Trakt's own site or apps does not reach
  the hub.
- Once a person has joined, their accounts are theirs alone: a manager sees whether Trakt and MDBList are connected, and
  can no longer connect or disconnect them. A manager can still remove the person.
- Home rows say where they come from by one rule: a row from your own account or watching has a pill ("Your Trakt",
  "What you've watched"), and a row from a public source names it after its kind ("Movies · TMDB"). The two rows of your
  Trakt lists are now called My lists and Lists I liked.
- The Sync card is one row a switch: Trakt, MDBList and Watchlist, each with one sentence, and a status line only when
  something is unusual. Watchlist follows one rule for everyone: off, the titles you save stay in the apps; on, they and your
  watchlist are one list (Trakt's when connected, else MDBList's, which no longer happens by itself). A manager can set
  MDBList sync and Watchlist only for someone who has not joined.
- Accounts has one Sync card: a plain line of what is synced, a switch per account for your watching, and one switch that
  shows your watchlist as Favorites, with or without MDBList. Trakt leads the watchlist and MDBList follows; a title that
  leaves your Trakt watchlist loses its heart, and hearts that were never on Trakt are left alone. Earlier plays and hearts
  you already had are offered once, never added by themselves. A whole season ticked in an app counts as its episodes, and
  Recently Watched includes what you finished here while Trakt sync is off.
- Accounts have one idea each: Connect gives the rows, and one Sync switch moves watching both ways. Trakt sends nothing
  until its sync is on, and asks once right after you connect. MDBList's switch is called Sync too.
- Each account-driven row says in one line what it is, where it is edited and in Add row.
- Favorites: an opt-in switch on the Trakt card shows your Trakt watchlist as Favorites in the apps, and a heart added or removed in an app adds or removes the title on your watchlist.
- New for you: a row of new episodes of shows you watch, and watchlist movies that are now out to stream (needs Trakt).
- Recommended Movies and Recommended Shows work without Trakt, worked out from what you watched.
- One Watchlist row, from Trakt, MDBList or both merged.
- Your own Trakt lists and the lists you liked are separate rows.
- Activity shows titles saved to a device to watch later as downloaded.
- A TV's Quick Connect link opens a page on the hub where you approve the code.
- A For you row is picked again within minutes of finishing something.
- The Accounts page shows what was synced and where, and says when the hub is waiting on Trakt.
- Next Up in the apps carries on with shows watched on Trakt: with Trakt sync on (and MDBList sync off), the latest
  episode of each show from the last 120 days is ticked, with its Trakt date.

## 2026-11-25

- One switch syncs Trakt with your progress. It only adds, and a play you delete stays deleted. Plays from before you
  connected are added only if you agree.
- My Trakt lists: all of a person's Trakt lists as one Home row, with a pictured tile per list.
- Each For you row says why it was picked and offers the day's other options. You can keep a pick, or see less from a
  title or a kind of pick.
- For you also draws on older watching, and can offer something different from your usual genres.
- Add row groups its ready-made rows and marks what is already on Home.
- Rows that refresh on a schedule say when they were last filled and when they are next.
- Playback settings are a person's own to change by default. Their content limit stays the manager's unless opened up.

## 2026-11-24

- Activity shows which parts of a title were played, in the order watched, and tells a paused player from a playing one.
- Something opened and closed within two minutes is not counted as a watch and is not sent to Trakt.
- Each For you pick says what kind it is, and a person can add For you rows from their own page.
- A privacy page, and a clear notice about what connecting Trakt does.

## 2026-11-22 and 2026-11-23

- For you rows arrive: places on Home filled every day from what each person watches.
- Kids' Channels and Animation Studios collections, with a tile for each folder.
- Any row can be renamed.
- The site asks before removing a row, signing out a device, or disconnecting an account.

## 2026-11-20 and 2026-11-21

- Background work page: what the hub does by itself, when it last ran and when it runs next.
- Trakt sign-in happens from the person's own page.
- Recently Watched row, and a daily check that Trakt and MDBList agree on what was watched.
- Kids and Teens limits fill their rows with rated titles only, and Kids get the rows and folders made for children.
- A manager can open a person's page and see what they see.
- Activity keeps roughly where each play's device was.

## 2026-11-18 and 2026-11-19

- Each person's apps are served by their own AIOMetadata setup, with no one signed out by the move.
- The hub serves each person's Trakt rows itself.
- The hub has a name that apps and Trakt show.
- Quality choices (Data saver, Balanced, Best) pick streams by how heavy they are, with a size cap, and Data saver works
  at any resolution.
- A paused person sees a short, neutral message.

## 2026-11-17

- First release: hubs, groups and people on top of AIOStreams and AIOMetadata, with per-person Home, sign-in and history.
- Rename a signed-in device. Pause a whole group. Put groups in any order.
- Real posters on a person's own rows, and pictures on Activity.
