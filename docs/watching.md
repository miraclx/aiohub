# Watching

What to expect from Home to the end credits, in any app signed in to your hub.

## Home

Your Home is your own: your rows, your history, your settings. It opens at once, from the last copy the hub kept, and a fresh one
is fetched behind it, even while something behind the hub is slow or down. After you watch, tick or save something, your app waits
for the fresh one instead, so nothing you just did looks undone.

A change made on your page on the site shows the next time your app opens Home. An app that keeps its own copy of the rows, as Nuvio
does, shows new rows after it refreshes its libraries.

A row with nothing in it for you stays out of your apps until it has something.

## Daily rows

A few rows are picked for you each day from what you watch and what’s going on in film, and each says why it’s there. Finish
something, and they are picked again within seconds, up to three times a day. On your page you can keep one, swap it, or ask for
nothing more from a title. [How daily rows are picked](daily-rows.md).

## Search

Type into your app’s search as you would anywhere. The hub reads what you meant: a title misspelt or with its year, a theme
(“korean thrillers”, “90s”, “like Arrival”), a person, a studio, a network or a streaming service. What it finds is shown as your
own titles, with your posters and watched ticks, within any content limit you have. Suggestions as you type, in apps that offer
them, such as Odin, come from the hub too. If it finds nothing that fits, your app’s usual search answers.

## Playing

The version at the top is the right one, in a language you follow, so auto-play is safe. Versions that look like another title
(a sample, the wrong year, a length far from the film’s) go below the rest.

- **Audio** starts in the original language by default. Under Playback, Audio, it can start in your language, or as the file says.
- **Subtitles** come on when the audio isn’t in your language, by default. Playback, Subtitles also offers Always, Only forced lines,
  Never, or As the file says.
- **Skip buttons** for intros, recaps and credits, where they’re marked, if your hub has them on.
- **Press play and it plays**, even if AIOStreams restarts at that moment.

No Playback tab on your page? Whoever runs your hub sets these for you. An app with audio or subtitle settings of its own may follow
those instead: [Your apps](apps.md) says what to set in each.

**Your place follows the last screen you used.** Stop on the TV, carry on in bed on your phone: the paused TV can’t pull your place
back. Press play on the TV again, and it follows the TV from there.

## What counts as watched

A title is marked watched once you’re 80% of the way through, or when you tick it in an app. That one meaning holds everywhere:
your apps, Continue Watching, Next Up, your daily rows, Trakt and MDBList.

- Open something and close it within a couple of minutes, and it isn’t marked. Your place stays where it was.
- A download shapes your daily rows, but it’s never marked watched.
- Mark something unwatched in an app, and it stays unwatched.

## Trakt and MDBList

Connecting Trakt or MDBList only reads: your watchlist, your lists and what you watched there fill your rows. **Sync** is what
writes, and it’s off until you turn it on, on your Accounts tab. [Your first day](first-day.md#trakt-and-mdblist) walks through
connecting.

With Trakt sync on:

- What you watch reaches Trakt as it plays.
- What you watch in other Trakt apps reaches your apps within about 20 minutes while you’re using them, and within about an hour
  otherwise.
- If Trakt is down when you finish, the finish is added later, dated when it ended.
- A play you delete on Trakt stays deleted. The hub never sends it again.
- If Trakt asks the hub to wait, what you do meanwhile waits in order, and your Accounts tab says until when.

Trakt’s own site doesn’t steer your apps. An un-watch there is never followed. Drops, and saves on MDBList’s site, come over only if
whoever runs your hub turns that on. **What sync does**, on your Accounts tab, says exactly what goes each way.

## Limits

**A content limit**, Kids or Teens, means your rows, folders and search show only titles rated for it, and Kids also get rows and
folders made for children. A title is judged by the first rating found: the country you watch in, then the US, then where the
title is from. Rated nowhere, Teens lets it in and Kids leaves it out. If you may change your own limit, it’s under Playback.

**A daily limit** is said as hours of watching. You get a notification at 80% of it, if that notification is on. Past it, you can
still browse, and each title says how long until plays start again. Limits start again at midnight UTC; your page says how long
until then, never a clock time.

A player left paused still counts towards a daily limit. Close it, and you pick up where you left off.

---

**The exact rules:** [Features, exactly](dev/features.md#playing) (playing, search, history and Trakt) and
[How the player apps behave](dev/players.md).

Next: [Watching together](watching-together.md), [Your apps](apps.md), or [all the docs](README.md).
