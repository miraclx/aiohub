# Where it plays from

Friday, Sam, who runs the hub, adds an anime source by its link under **Hub → Sources**. A week later, the line under it says “6 of
them nothing else had”, so it stays.

## Debrid accounts

Your library and the torrent sources play through a debrid account: a paid service that fetches a film’s file and streams it to the
app. A source you add by its link is on for everyone just as it is. Your hub needs one of the two to play anything, and can have both.
The account you gave while creating the hub plays for everyone.

Skipped the account while creating the hub? Everyone’s apps are set up all the same, and Your library and the torrent sources wait,
each saying “They play once one is connected.” Add a source by its link, or connect an account whenever you like, and it comes on for
everyone.

Under **Hub → Sources**, **Debrid accounts** lists each one you connected, and who uses it. **+ Connect a debrid account** takes
another: TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid, with its API key. To put a group or a person on a
different one, choose it under **Debrid account** on their own **Sources** tab. Nobody but you sees the keys.

- **Replace key** swaps a key. **Disconnect** asks first, and while you have others, waits until nobody uses that account. The
  last one can go too: Your library and the torrent sources stop, and a source you added by its link plays on.
- With nothing left that can play, **Needs a look** says so: “Nothing can play yet. Connect a debrid account under Hub, Sources, or
  add a source there by its link.”
- Real-Debrid allows one IP address at a time, so people watching from different places can trip it. A proxy set in AIOStreams
  avoids that: its login is under **Hub → General → Advanced**.
- If the debrid account fails, nothing plays through it: [Your debrid account](keep-it-running.md#your-debrid-account) says what covers it.

## Your library

**Your library** is the stream source that is always on: what is already saved in the debrid account. Its streams play at once,
and an app’s list marks them ☁️. It plays while a debrid account is connected.

## Stream sources and their counts

<img src="images/sources.png" width="640" alt="Stream sources under Hub, Sources: one bar of where the plays came from, then Torrentio, Your library, Comet and Meteor, each with a sentence of what it did, and StremThru Torz switched off">

Each time an app asks for a title’s streams, the hub asks each source that is on, and lists what they found, best first by the
playback settings. Under **Stream sources**, switch each source on or off for the hub, a group or a person. The hub starts with
Torrentio, Comet and Meteor on, and StremThru Torz off.

**+ Add a source by link** takes any source’s `manifest.json` link, and names it from there. A source with a setup page of its own
shows **Configure**: change its setup on the page that opens, then paste the new link it gives you, and the hub uses that from then
on. **Remove** takes it off the hub.

Over the list, one bar shows where your hub’s plays came from in the last 30 days: each source’s part as wide as its share, with
its name and share under it, such as “Torrentio 45%”. Under each source, one sentence says what it did:

> Played 38 times, 45% of plays. 9 of them nothing else had.

> Never played. It had streams on 230 of 412 lookups, but every play came from another source.

A source with plays nothing else had is worth keeping. One that is never played, or has no streams, only makes every lookup a little
slower, and you can switch it off. Only you see the counts.

When something goes wrong, a line in amber says so under the sentence: lookups it failed, and the times someone started one of its
streams and switched to another during the play, such as “Switched away from 3 times, 2 before it played”. Before it played means the
app never moved on from where that stream began: it didn’t start, or it was left at once, for its audio, say. Either way someone saw
it let them down.

The hub checks each source you added by link every 15 minutes. One that stops answering, or stops finding streams it found before,
says so on its card, such as “Not finding streams since 2:10 AM”, and on **Needs a look**, and you get one notification. A source
gets 15 seconds to find streams, as your apps give it. Once it works two checks in a row, the line goes by itself, so a source that
comes back for a moment and drops again doesn’t send you a new notification.

## Playback for everyone

![Picking a stream, under Playback: Quality, Largest file, Audio languages, Instant streams first and How long to look](images/playback.png)

**Playback**, under **Hub**, a group or a person, is how titles play. Each setting follows the level above until it’s changed, as a
Home does ([Shape Home](shape-home.md#levels-following-and-changed)). What people notice of it is on
[Press play](playing.md).

- **Picking a stream**: how good a picture, how big a file, which audio languages come first, and how long to look.
- **In the player**: the audio and the subtitles each stream starts with. **Skip buttons**, for intros, recaps and credits, is one
  switch for the whole hub.
- **What shows up**: the **Content limit** ([Limits](limits.md)), whether watched titles are left out, episode spoilers,
  unreleased titles, and posters.

**Stream label**, at the foot of **Sources**, is how each stream is named in an app’s list: **Standard**, **Full** or **Compact**,
each shown with examples, or for the hub or a group, **Custom**, in your own words. Standard leads with how soon a stream plays, ⚡
for at once, and its picture quality.

Who may change their own playback is up to you: [What each may change](people.md#what-each-may-change).

## Subtitles

Subtitles come from OpenSubtitles, in each person’s **Subtitle languages**, beside those inside the file. A SubSource key adds
SubSource’s too: paste it under **Hub → Sources → Subtitles**. **Get a key** opens subsource.net, where the key is in your account’s
API tab. SubSource’s add-on sees the key and which titles are looked up.

When OpenSubtitles can’t give a subtitle someone picks, their app shows none, and they can pick another. The hub counts each one,
and **Hub → Sources → Subtitles** says how many there were in the last 7 days.

---

Next: [Limits](limits.md).
