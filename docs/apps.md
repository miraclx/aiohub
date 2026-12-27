# Your apps

Any Jellyfin app signs in to your hub, and most need nothing more. A few have choices of their own that can get in the way of
yours; this page says what to set in each.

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
- **Username**: made from your name in lower case. Nora signs in as nora.
- **Password**: your app password, which works only in apps, never on your page.

The AIOStreams apps can sign in with a code instead: [A TV of your own, with a code](first-day.md#a-tv-of-your-own-with-a-code).
A screen several people share signs in once, with a circle: [A screen you share](shared-screen.md).

Any other Jellyfin app signs in the same way. Your hub offers it your audio and subtitle choices and puts the right stream first,
and if a title starts in the wrong language, look for a language setting in the app.

<br clear="right">

## Odin

- Audio: leave Odin’s Preferred audio on No Preference. Each title then starts in the audio you chose under **Playback →
  Audio**. Any other Preferred audio in Odin wins over yours. <!-- learned:D-AU-1 -->
- Subtitles: Odin starts each title with the subtitles that go with its audio. <!-- learned:L-PL-02 -->
- Saving: the heart adds a film or show to your watchlist, and to your Trakt or MDBList watchlist with that sync on.
  <!-- learned:L-PL-03 -->
- Streams: Odin plays the top stream by itself. Right-click to choose another.
- When you stop: leave the player. A player left open and paused keeps checking in, and uses up a daily limit if you have one.
  <!-- learned:D-NT-2 -->

## Strand

Strand picks audio and subtitles itself, from the file, so set them in Strand:

- Audio: set Audio Language to English, or your own language. Strand’s “Original” plays whichever track the file marks as its
  default, which is often a dub. For anime, set Anime Audio to Sub. <!-- learned:D-AU-1 -->
- Subtitles: Strand’s own Auto-Select Subtitles chooses, preferring a track inside the file. <!-- learned:L-PL-08 -->
- Signs: turn on Keep original ASS styling, so signs in anime are drawn as the release made them. <!-- learned:L-PL-08 -->
- Saving: Strand’s Favorite saves to your watchlist here, and taking it off removes it. Strand’s own Watchlist goes to the
  tracker you set in Strand, around your hub. <!-- learned:L-PL-01 -->

## Nuvio

- New rows: Nuvio keeps its own copy of your rows, so a new row shows once you press Refresh libraries in Nuvio. **Connect**
  notes it beside your Nuvio, with **Set up automatic refresh** if your manager offers that.
- Saving: Nuvio’s + adds to Nuvio’s own library, and reaches nothing else: not your watchlist, Trakt or MDBList.
  <!-- learned:L-PL-03 -->

## AIOStreams apps

The AIOStreams apps, on Android TV, Android phones and tablets, and the Mac, are the ones that sign in with a Quick Connect code and
ask who’s watching. That makes them the apps for a TV that several people share with a circle:
[A screen you share](shared-screen.md). Get them from **Connect → Where to watch**.

## A browser

**Connect → Where to watch** has **Watch in a browser**, unless your hub has turned it off. Pressing it opens the player and copies
your server address. The first time, paste that address, then sign in with your username and app password.

## At a glance

| | Odin | Strand | Nuvio |
|---|---|---|---|
| Saves to your watchlist | Yes, with the heart | Yes, with Favorite | No, its + stays in Nuvio |
| Audio follows your choice | Yes, with Preferred audio on No Preference | No, set its Audio Language | Offered; its own setting may win |
| Subtitles follow your choice | Yes | No, set Auto-Select Subtitles | Offered; its own setting may win |
| New rows show at once | Yes | Yes | After Refresh libraries, or by itself if your hub set that up |
| Signs in with a code | No | No | No |

---

Next: [Who sees what](who-sees-what.md).
