# Your apps

What to set in each app, so it plays the way your hub expects.

<img alt="Sign in to an app: the server, username and app password to type in" src="images/devices.png" width="300" align="right">

Any Jellyfin app can sign in to your hub. Most need nothing more. A few keep choices of their own; set those as below.

## Signing in

Every app signs in the same way, with three things from the **Devices** tab of your page:

- **Server**: your hub’s address for apps.
- **Username**: your name. Capitals and spaces don’t matter.
- **Password**: your app password, not the one for the site.

Your apps then show your own Home, history and settings. [Your first day](first-day.md#signing-in-your-apps) has more on signing in.

<br clear="right">

## Odin

- **Audio**: leave Odin’s Preferred audio on No Preference. Each title then starts on the audio you chose on the site, under Playback,
  Audio: the original language, by default. Any other Preferred audio wins over yours in Odin. <!-- learned:D-AU-1 -->
- **Subtitles**: Odin starts each title on the subtitles the hub pairs with its audio: an anime in Japanese with English, every
  line. <!-- learned:L-PL-02 -->
- **Saving**: the heart adds a film or show to your watchlist, and to your Trakt or MDBList watchlist with that sync on.
  <!-- learned:L-PL-03 -->
- **Versions**: Odin plays the first version by itself, and the hub puts the right one at the top. Right-click to choose another.
- **Next Up**: Odin can show Next Up inside Continue Watching. That’s a setting in Odin.
- **When you stop**: leave the player. A player left open and paused keeps checking in with the hub, and if you have a daily limit,
  that uses it up. You pick up where you left off either way. <!-- learned:D-NT-2 -->

## Strand

- **Audio**: set Strand’s Audio Language to English, or to your own language. Strand chooses the audio itself, from the file, so the
  hub’s choice doesn’t reach it, and Strand’s “Original” plays the track the file marks as its default, often a dub.
  <!-- learned:D-AU-1 -->
- **Anime**: set Anime Audio to Sub, for the Japanese audio. <!-- learned:D-AU-1 -->
- **Subtitles**: Strand picks subtitles itself, with its own Auto-Select Subtitles, taking a track in the file first. Your Subtitles
  choice on the site, and the subtitles the hub pairs with the audio, don’t reach Strand, so set it there. <!-- learned:L-PL-08 -->
- **Signs**: turn on Keep original ASS styling. Signs in anime are then drawn as the release made them, instead of printed as lines of
  text. <!-- learned:L-PL-08 -->
- **Saving**: Strand’s Favorite stays in Strand. It doesn’t reach your watchlist here. <!-- learned:L-PL-01 -->

## Nuvio

- **Saving**: Nuvio’s + adds to Nuvio’s own library. It reaches nothing else: not your watchlist, Trakt or MDBList.
  <!-- learned:L-PL-03 -->
- **New rows**: Nuvio keeps its own copy of your rows, so a new row shows after it refreshes its libraries. Your **Devices** tab says so
  beside Nuvio, with a link to set up automatic refresh if your hub offers one.
- **Two screens**: each Nuvio you sign in on stays signed in, with its own line under **Devices**. Give each a name there, so you can
  tell them apart. <!-- learned:D-PE-4 -->

## Other apps

Any other Jellyfin app signs in the same way. Your Audio and Subtitles choices on the site are offered to it, and the right version
comes first. An app with an audio or subtitle setting of its own may go by that instead: if a title starts in the wrong
language, look there first.

## A TV

A TV app signs in with Quick Connect, so there’s no password to type with a remote. Choose Quick Connect in the app, then type the
six-digit code it shows into **On a TV**, on your **Devices** tab, and press Approve. [Your first day](first-day.md#your-tv) walks
through it.

## A browser

If your hub has a web player, your **Devices** tab has **Watch in a browser**. The first time, paste the server address, then sign in
with your username and app password. Pressing it copies the address for you.

## At a glance

| | Odin | Strand | Nuvio |
|---|---|---|---|
| Saves to your watchlist | Yes, with the heart | No, its Favorite stays in Strand | No, its + stays in Nuvio |
| Audio follows your choice on the site | Yes, with Preferred audio on No Preference | No, set its Audio Language | Offered; its own setting may win |
| Subtitles follow your choice on the site | Yes <!-- learned:L-PL-02 --> | No, set its Auto-Select Subtitles | Offered; its own setting may win |
| New rows show at once | Yes | Yes | After it refreshes its libraries |

---

**The exact rules:** [How the player apps behave](dev/players.md), from each app’s own requests.

Next: [Watching](watching.md).
