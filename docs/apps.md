# Your apps

Almost any app that plays from a media server signs in to your hub: the ones below, and any other Jellyfin app. Most need nothing
more. A few have choices of their own that can get in the way of yours; this page says what to set in each.

Which app for which screen, as **Connect → Where to watch** has them:

| Screen | Apps |
|---|---|
| Apple TV, iPhone, iPad, Mac | Odin, Strand, then [the AIOStreams app](https://aiostreams.org/apps/) and [Nuvio](https://nuvio.tv/), installed outside the App Store on an iPhone, iPad or Apple TV |
| Android TV, Android phone or tablet | the AIOStreams app, Nuvio, Strand |
| Samsung or LG TV | [the AIOStreams app](https://aiostreams.org/apps/smart-tv/), [Nuvio](https://github.com/NuvioMedia/NuvioTVSmart#readme), each installed from a phone or computer |
| Anything with a browser | **Watch in a browser** |

## Signing in

<img alt="Your app login on a phone: Server, Username and Password, each with Copy, and the line under them" src="images/app-login.png" width="300" align="right">

Every app signs in with the three things under **Your app login**, in **Connect → Getting into the apps**:

- **Server**: your hub’s address for apps.
- **Username**: made from your name in lower case. Nora, a member of the hub, signs in as nora.
- **Password**: your app password, which works only in apps, never on your page.

The AIOStreams apps can sign in with a code instead: [A TV of your own, with a code](first-day.md#a-tv-of-your-own-with-a-code).
A screen several people share signs in once, with a circle: [A screen you share](shared-screen.md).

Any other Jellyfin app signs in the same way. Your hub offers it your audio and subtitle choices and puts the right stream first,
and if a title starts in the wrong language, look for a language setting in the app.

<br clear="right">

## Odin

- Audio: leave Odin’s Preferred audio on No Preference. Each title then starts in the audio you chose under **Playback →
  Audio**. Any other Preferred audio in Odin wins over yours.
- Subtitles: Odin starts each title with the subtitles that go with its audio.
- Saving: the heart adds a film or show to your watchlist, and to your Trakt or MDBList watchlist with that sync on.
- Streams: Odin plays the top stream by itself.
- When you stop: leave the player. An app left paused on it keeps checking in, and uses up a daily limit if you have one.

## Strand

Strand picks audio and subtitles itself, from the file, so set them in Strand:

- Audio: set Audio Language to English, or your own language. Strand’s “Original” plays whichever track the file marks as its
  default, which is often a dub. For anime, set Anime Audio to Sub. The App Store Strand on a Mac keeps an Anime Audio of its own,
  so set it to Sub there too.
- Subtitles: Strand’s own Auto-Select Subtitles chooses, preferring a track inside the file.
- Signs: turn on Keep original ASS styling, so signs in anime are drawn as the release made them.
- Saving: Strand’s Favorite saves to your watchlist here, and taking it off removes it. Strand’s own Watchlist goes to the
  tracker you set in Strand, around your hub.

## Nuvio

- Audio: Nuvio Web may play a file’s first audio track, whatever you chose. If an anime starts dubbed, pick Japanese in its player:
  the stream the hub puts first has it, when any stream does.
- New rows: Nuvio keeps its own copy of your rows, so a new row shows once you press Refresh libraries in Nuvio. **Connect**
  notes it beside your Nuvio, with **Set up automatic refresh** if your manager offers that.
- Saving: Nuvio’s + adds to Nuvio’s own library, and reaches nothing else: not your watchlist, Trakt or MDBList.

## AIOStreams apps

The AIOStreams apps, on Android TV, Android phones and tablets, and the Mac, are the ones that sign in with a Quick Connect code and
ask who’s watching. That makes them the apps for a TV that several people share with a circle:
[A screen you share](shared-screen.md). Get them from **Connect → Where to watch**.

Your hub starts two things in every AIOStreams app. Play starts the top stream straight away: to pick another, hold OK on the
remote, or open the poster’s menu and pick “Choose a version”. And trailers start silent: press Up to watch one whole, with
sound. You can change either one in the app’s own settings, and your choice stays. Trailer sound belongs to each device, so that
device keeps it.

Your hub’s sleeve sets a few more, the ones that finish its look: with AIO Sleeve, Home’s big picture follows the poster you’re
on, a poster stays a poster when you rest on it, and subtitles sit on a dark box that reads on any picture.
[What it sets](https://aio-sleeve.miraclx.workers.dev/#what-it-sets) lists each one and where it is in the app’s settings. Your
own choice in the app stays yours there too.

Want the sleeve’s back where you chose your own? On your page, under **You**, press **Use the sleeve’s…**. It lists each of
your settings that differs from the sleeve’s, where it is in the app’s Settings, with yours and the sleeve’s side by side:
“Subtitles › Background › Opacity: yours 60% → AIO Sleeve’s 70%”. **Apply** hands those back to the sleeve. Each app takes them
up the next time it starts.

Their **Activity** page is your own history on the hub, the same as **Activity** on the site: each title once, at the last time you
watched it, and what you’re playing now. Nobody else’s shows there, and a TV in a circle shows nothing until someone picks their
profile.

- **Played here**: what you played in any app signed in to the hub, even where the app didn’t send its progress.
- **Everything**: that, and what you downloaded, marked **Downloaded**.
- **Export** saves all of it as a file.
- “Remove from history” works like **Not me** on the site, for every time you watched that title: it’s gone from your history,
  no longer marked watched, and taken off your Trakt if Trakt was told. Clearing a whole history at once isn’t available.

What you watched elsewhere, on Trakt for one, is in **Recently Watched** on your Home.

### On a TV

On a TV, the AIOStreams apps wear your hub’s sleeve, a look made to be read from the sofa. The hub hands it to every app by
itself, so nobody installs anything. Phones, tablets and computers keep the look they had.

<img src="images/aio-sleeve-home.jpg" width="640" alt="Home in the AIOStreams app on a TV, wearing AIO Sleeve: the title the remote is on, large across the top, a white frame around the first Continue watching card, a slim column of icons on the left, and Movies below">

The sleeve has a home of its own, [AIO Sleeve](https://github.com/miraclx/aio-sleeve), so anyone with the AIOStreams app can use
it, on a hub or off one. [Why each choice was made](https://github.com/miraclx/aio-sleeve/blob/main/DESIGN.md) goes through it
screen by screen, beside the TV apps it was compared with. Your hub’s manager chooses the sleeve for every app, under
**Hub → General → Sleeve** ([The sleeve](keep-it-running.md#the-sleeve)).

It shows whenever the app’s TV layout is on. On Android TV the app turns it on by itself. On a TV that opens the app in its web
browser, a VIDAA TV for one, turn it on once on that TV: in the app, Settings → Interface → TV layout → On. The app reloads
wearing the sleeve.

Rather have the app’s own look on a device? In the app, Settings → Theme, turn off Use this server’s CSS. The sign-in screens keep
the hub’s look either way, and your own Custom CSS, if you have any, applies either way too.

#### Who does what

Three things make what you see in the app, and each has its own part:

- AIOStreams, the app, owns what the app does: its screens, buttons, menus, settings and the player. We can’t change any of
  it, only ask.
- A sleeve owns how the app looks: sizes, colours, what’s white, spacing, what’s hidden. That’s its stylesheet, laid over the
  app, plus the few app settings that finish the look where a stylesheet can’t reach.
- Your hub owns the service: people, sign-ins, sources, rows and limits. It decides what the apps do from the start (Play starts
  the top stream, trailers start silent), and it carries the sleeve to every app. Each person can still change any setting in
  their app, and turn the sleeve off there, under Settings → Theme.

So where does a wish go? How it looks: the sleeve. What the apps do from the start: your hub. What the app can do at all:
AIOStreams. The box behind subtitles shows all three. The app’s subtitle engine draws it, where a stylesheet can’t reach on most
devices. How dark it starts is part of the look, so the sleeve sets it. Rounded corners on subtitles can only come from
AIOStreams.

## A browser

**Connect → Where to watch** has **Watch in a browser**, if your site offers it. Pressing it opens the player and copies
your server address. The first time, paste that address, then sign in with your username and app password.

## At a glance

| | Odin | Strand | Nuvio |
|---|---|---|---|
| Saves to your watchlist | Yes, with the heart | Yes, with Favorite | No, its + stays in Nuvio |
| Audio follows your choice | Yes, with Preferred audio on No Preference | No, set its Audio Language | Offered; its own setting may win |
| Subtitles follow your choice | Yes | No, set Auto-Select Subtitles | Offered; its own setting may win |
| New rows show at once | Yes | Yes | After Refresh libraries, or by itself if your hub set that up |

---

Next: [Who sees what](who-sees-what.md).
