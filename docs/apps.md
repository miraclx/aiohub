# Your apps

What to set in each app, so it plays the way your hub expects.

<img alt="Sign in to an app: the server, username and app password to type in" src="images/devices.png" width="300" align="right">

Any Jellyfin app can sign in to your hub, and most need nothing more. A few have choices of their own that can get in the way. Set
those as below.

## Signing in

Every app signs in the same way, with three things from the **Connect** tab of your page:

- **Server**: your hub’s address for apps.
- **Username**: the one shown there, made from your name (Ada’s TV signs in as adas-tv). Copy it as it is; capitals don’t matter.
- **Password**: your app password, not the one for the site.

Your apps then show your own Home, history and settings. A TV several people share signs in with a profile circle instead:
[A TV the family shares](first-day.md#a-tv-the-family-shares). [Your first day](first-day.md#signing-in-your-apps) has more on signing in.

<br clear="right">

## Odin

- **Audio**: leave Odin’s Preferred audio on No Preference. Each title then starts in the audio you chose on the site, under
  **Playback → Audio**, which is the original language unless you changed it. If you set any other Preferred audio in Odin, Odin
  uses that instead. <!-- learned:D-AU-1 -->
- **Subtitles**: Odin starts each title with the subtitles that go with its audio. An anime in Japanese, for example, starts with
  English subtitles for every line. <!-- learned:L-PL-02 -->
- **Saving**: the heart adds a film or show to your watchlist, and to your Trakt or MDBList watchlist with that sync on.
  <!-- learned:L-PL-03 -->
- **Versions**: Odin plays the first version by itself, and your hub puts the right one at the top. Right-click to choose another.
- **Next Up**: Odin can show Next Up inside Continue Watching. That’s a setting in Odin.
- **When you stop**: leave the player. A player left open and paused keeps checking in with your hub, and if you have a daily
  limit, that uses it up. Either way, you pick up where you left off. <!-- learned:D-NT-2 -->

## Strand

- **Audio**: set Strand’s Audio Language to English, or to your own language. Strand picks the audio itself, from the file, so
  your choice on the site doesn’t reach it. Strand’s “Original” plays whichever track the file marks as its default, which is often
  a dub. <!-- learned:D-AU-1 -->
- **Anime**: set Anime Audio to Sub, for the Japanese audio. <!-- learned:D-AU-1 -->
- **Subtitles**: Strand picks subtitles itself, with its own Auto-Select Subtitles, and prefers a track inside the file. Your
  Subtitles choice on the site doesn’t reach Strand, and neither do the subtitles your hub pairs with the audio, so set this in
  Strand. <!-- learned:L-PL-08 -->
- **Signs**: turn on Keep original ASS styling. Signs in anime are then drawn as the release made them, instead of printed as lines of
  text. <!-- learned:L-PL-08 -->
- **Saving**: Strand’s **Favorite** saves to your watchlist here, and taking it off removes it. Strand’s own **Watchlist** is a
  different thing: it goes to the tracker you set in Strand (Trakt or MDBList), not through your hub. <!-- learned:L-PL-01 -->

## Nuvio

- **Saving**: Nuvio’s + adds to Nuvio’s own library. It reaches nothing else: not your watchlist, Trakt or MDBList.
  <!-- learned:L-PL-03 -->
- **New rows**: Nuvio keeps its own copy of your rows, so a new row shows once you press **Refresh libraries** in Nuvio. Whoever runs
  your hub can make that automatic. When they have, your **Connect** tab links to where you set it up for your Nuvio account.
- **Two screens**: each Nuvio you sign in on stays signed in, and each is listed on its own under **Connect**. Give each one a name
  there, so you can tell them apart. <!-- learned:D-PE-4 -->

## Other apps

Any other Jellyfin app signs in the same way. Your hub offers it your Audio and Subtitles choices from the site, and puts the right
version first. An app with an audio or subtitle setting of its own may follow that instead. If a title starts in the wrong
language, look there first.

## Quick Connect

Quick Connect skips typing a password, which helps with a remote and works anywhere the app offers it (a TV, tablet, phone or
computer). Choose Quick Connect in the app, then type the six-digit code it shows into **Quick Connect** on your **Connect** tab,
and press Approve. In Plezy, it’s **Use Quick Connect**, beside the username and password on its **Add Jellyfin server** screen. A
shared TV uses its profile circle’s own Quick Connect block: [A TV the family shares](first-day.md#a-tv-the-family-shares).
[Your first day](first-day.md#quick-connect) walks through it.

Which app on a TV: on an **Apple TV**, Odin or Strand. On an **Android TV**, the AIOStreams app, then Nuvio or Strand. On a **Mac**, the AIOStreams desktop app, then Strand, Odin or Nuvio. On an **Android phone or tablet**, the AIOStreams app, then Nuvio or Strand.

## A browser

**Connect → Where to watch** lists the apps recommended for each platform, with links to get them, and a **Watch in a browser**
button unless the site has turned it off. Pressing it opens the player and copies your server address for you. The first time, paste
that address, then sign in with your username and app password.

## At a glance

| | Odin | Strand | Nuvio |
|---|---|---|---|
| Saves to your watchlist | Yes, with the heart | Yes, with Favorite | No, its + stays in Nuvio |
| Audio follows your choice on the site | Yes, with Preferred audio on No Preference | No, set its Audio Language | Offered, but its own setting may win |
| Subtitles follow your choice on the site | Yes <!-- learned:L-PL-02 --> | No, set its Auto-Select Subtitles | Offered, but its own setting may win |
| New rows show at once | Yes | Yes | After Refresh libraries, or automatically if your hub set that up |
| On a TV | Apple TV | Apple TV | Android TV and Google TV |

---

**The exact rules:** [How the player apps behave](dev/players.md), from each app’s own requests.

Next: [Watching](watching.md).
