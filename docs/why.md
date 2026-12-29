# Why I built this

Streaming kept getting worse while it got more expensive. Each service cost a little more, its library thinned out, the quality
dropped, and every app worked its own way. Then came the crackdowns on sharing.

About a year ago I found Stremio, and a part of my brain unlocked. I kept it simple at first, with Torrentio, then learned about
debrid, a paid service that fetches the files for you.

The hard part was giving it to my family and friends. I spent hours rebuilding my setup on other people’s devices, until AIOStreams
let me install once in their apps and manage everything from my own machine. We watched in Fusion and Infuse, and it was seamless.
Downloading took a trick, so I sat each person down to show how to copy a stream’s link out of one app and open it in the other. It
worked for months. Months, I say. And it was beautiful.

Then AIOStreams and AIOMetadata learned to speak Jellyfin, and it happened again. It looks almost embarrassingly obvious now: any
Jellyfin app could be the way in, and I had far too much fun playing with everything it opened up.

Every hard part had already been solved, each by a different group of generous people: finding streams, filling Home with rows and
posters, letting any Jellyfin app in, remembering what you watched. They’re all in the [Thanks](../README.md#thanks). Nobody had
made them work as one.

I was already juggling seven AIOStreams setups for different parts of the family. Others were putting Jellyfin in front of streams
too. Each one I saw made me surer of the direction, and I had so many ideas for doing it right: one place that keeps a separate
setup for each person, with every setting that matters taken care of, posters from Better Posters because they’re beautiful, and my
defaults everywhere, each of them yours to change. I never imagined it would become this.

One evening the AIOMetadata server we used went down for an hour. Volunteers run those servers for free, and an hour off now and
then is fair. The hub already kept many setups, so why not many servers, moving everyone across when one stops?
That became failover.

My watch history has lived on Trakt for years. AIOMetadata stopped sending watches to Trakt in September, so the hub took that on.
It connects once for each person and does everything from there: it marks what you watch, keeps MDBList and your apps in step, and
gives Home the row I’d wanted for years, Recently Watched.

In most places I’d tried, the password for the website was the one you typed into every TV. AIOMetadata was the nice exception.
Here your apps get a password of their own too, so yours stays yours, and one press gives them a new one and signs every app out.

Then circles, for the screens people share. Ugh, circles.

I’ve tried every app I could find, to know what watching feels like on each of them. Eighteen people use my hub now, every day,
and it rarely hiccups. You press play and it plays.

It’s yours to run, and yours to read. A hub holds the history and sign-ins of the people you love, so I wanted every line of
it open, as AIOStreams and AIOMetadata are, for anyone to check. Bring your own accounts, press one button, and it’s up.

I hope you love it.

miraclx, December 2026

---

Next: [Run your own](setup.md), or [Your first day](first-day.md) if you were invited.
