# Your apps

Almost any app that plays from a media server signs in to your hub: the ones below, and any other Jellyfin app. Most need nothing
more. A few have choices of their own that can get in the way of yours; this page says what to set in each.

Which app for which screen, as **Connect → Where to watch** has them:

| Screen | Apps |
|---|---|
| Apple TV, iPhone, iPad | Odin, Strand |
| Mac | the AIOStreams app, Strand, Odin, Nuvio |
| Android TV, Android phone or tablet | the AIOStreams app, Nuvio, Strand |
| Anything with a browser | **Watch in a browser** |

## Signing in

<img alt="Your app login on a phone: Server, Username and Password, each with Copy, and the line under them" src="images/app-login.png" width="300" align="right">

Every app signs in with the three things under **Connect → Your app login**:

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
- When you stop: leave the player. A player left open and paused keeps checking in, and uses up a daily limit if you have one.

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

Your hub sets four things in every AIOStreams app. The big picture at the top of Home follows the poster you’re on, and Play
starts the top stream straight away. To pick another stream, hold OK on the remote, or open the poster’s menu and pick “Choose a
version”. You can change either one in the app’s own settings, and your choice stays.

Trailers also start silent, and a poster stays a poster when you rest on it. A trailer plays with its sound off until you press Up
to watch it whole, and resting on a poster no longer grows it into a wide preview playing its trailer. These two belong to each
device rather than to you: turn trailer sound or card previews back on in that app’s settings, and that device keeps your choice.

Their **Activity** page is your own history on the hub, the same as **Activity** on the site: each title once, at the last time you
watched it, and what you’re playing now. Nobody else’s shows there, and a TV in a circle shows nothing until someone picks their
profile.

- **Played here**: what you played in any app signed in to the hub, even where the app didn’t send its progress.
- **Everything**: that, and what you downloaded, marked **Downloaded**.
- **Export** saves all of it as a file.
- “Remove from history” works like **Not me** on the site, for every time you watched that title: it’s gone from your history,
  no longer marked watched, and taken off your Trakt if Trakt was told. Clearing a whole history at once isn’t available.

What you watched elsewhere, on Trakt for one, isn’t in it; it’s in **Recently Watched** on your Home.

### On a TV

On a TV, the AIOStreams apps wear your hub’s TV look, made to be read from the sofa. Whatever the remote is on turns white, so you
always know where you are, and nothing jumps or grows. Words are bigger, there’s less on each screen, every button says its name
when you’re on it, and Subtitles sits right after the Pause button. Search puts the field on the left and the results on the right, so the
results stay in view while the TV’s keyboard is open. Nothing sits in the edge of the screen, where some TVs cut it off. The hub hands it to every app by itself: nobody installs anything. Phones, tablets and computers keep the look they had.

The look has a home of its own, [AIO TV](https://github.com/miraclx/aio-tv), so anyone with the AIOStreams app can use it, on a
hub or off one. [Why each choice was made](https://github.com/miraclx/aio-tv/blob/main/DESIGN.md) goes through it screen by
screen, beside the TV apps it was compared with. Your hub builds in one release of it, and a new one reaches your TV with the
hub’s next update.

Your hub’s TV look is yours to choose, under **Hub → General → TV look**. Every hub starts with **AIO TV** switched on, and the
page names the release it has, with **See it** for its own page. Switch it off and the TVs show the app’s own look, or take a
**stylesheet of your own**: paste the https address of a CSS file, up to 100 KB, and the hub fetches it as you save it, then hands
that copy to every app. **Remove** goes back to the app’s own look. Everything
it uses has to be inside it, pictures and fonts as `data:` addresses: the look also dresses the app’s sign-in screen, so a sheet
that loads anything from another address is turned away, with the line that does it. Changed the file? **Fetch again** brings the change in. If a fetch ever fails, the hub keeps handing out the last copy that worked, and the
page says so. Whatever you choose, TVs show it within about five minutes.

It shows whenever the app’s TV layout is on. On Android TV the app turns it on by itself. On a TV that opens the app in its web
browser, a VIDAA TV for one, turn it on once on that TV: in the app, Settings → Interface → TV layout → On. The app reloads in the
TV look.

Rather have the app’s own look on a device? In the app, Settings → Theme, turn off Use this server’s CSS. The sign-in screens keep
the hub’s look either way, and your own Custom CSS, if you have any, applies either way too.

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
