# Where it plays from

Friday, Sam adds an anime source by its link under **Hub → Sources**. A week later its card says “6 only it had”: six plays that
no other source found, so it stays.

## Debrid accounts

Everything your hub plays comes through a debrid account: a paid service that fetches a film’s file and streams it to the app. The
one you gave while creating the hub plays for everyone.

Under **Hub → Sources**, **Debrid accounts** lists each one you connected, and who uses it. **+ Connect a debrid account** takes
another: TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid, with its API key. To put a group or a person on a
different one, choose it under **Debrid account** on their own **Sources** tab. Nobody but you sees the keys.

- **Replace key** swaps a key. **Disconnect** asks first, and waits until nobody uses that account.
- Real-Debrid allows one IP address at a time, so people watching from different places can trip it. A proxy set in AIOStreams
  avoids that: its login is under **Hub → General → Advanced**.
- Every stream goes through the debrid account, so if it fails, nothing plays. A second debrid service in your AIOStreams setup
  covers it ([Your debrid account](keep-it-running.md#your-debrid-account)).

## Your library

**Your library** is the stream source that is always on: what is already saved in the debrid account. Its streams play at once,
and an app’s list marks them ☁️.

## Stream sources and their counts

<img src="images/sources.png" width="640" alt="Stream sources under Hub, Sources: Torrentio, Your library, Comet and Meteor, each card filled to its share of plays with its line of counts, and StremThru Torz switched off">

Each time an app asks for a title’s streams, the hub asks each source that is on, and lists what they found, best first by the
playback settings. Under **Stream sources**, switch each source on or off for the hub, a group or a person. The hub starts with
Torrentio, Comet and Meteor on, and StremThru Torz off.

**+ Add a source by link** takes any source’s `manifest.json` link, and names it from there. A source with a setup page of its own
shows **Configure**: change its setup on the page that opens, then paste the new link it gives you, and the hub uses that from then
on. **Remove** takes it off the hub.

Each source that is on shows what it did for your hub in the last 30 days. Its card fills to its share of everyone’s plays, such as
“45% of plays”, darker for the plays no other source had. Under it, one line:

> Had streams on 52 of 64 lookups · played 5 · 1 only it had

- Had streams: of the lookups while it was on, the ones where it offered at least one stream.
- Played: the plays and downloads whose stream came from it.
- Only it had: of those, the ones no other source had any stream for.

A thin card means people rarely play what it finds, and switching it off makes every lookup a little quicker. Only you see the
counts.

The hub checks each source you added by link every 15 minutes. One that stops answering, or stops finding streams it found before,
says so on its card, such as “Not finding streams since 2:10 AM”, and on **Needs a look**, and you get one notification. Once it
works again, the line goes by itself.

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

---

Next: [Limits](limits.md).
