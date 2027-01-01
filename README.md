<p align="center"><img src="public/favicon.svg" width="88" alt=""></p>
<h1 align="center">AIOHub</h1>
<p align="center"><b>Your own streaming service</b></p>
<p align="center">
  Everyone gets their own Home, history and recommendations.<br>
  Bring your own app. It plays on any device.<br>
  Nothing to keep running at home.
</p>
<p align="center">
  <a href="https://aiohub.pages.dev/preview/">Try the preview</a> ·
  <a href="https://aiohub.pages.dev/docs/setup/">Run your own</a> ·
  <a href="https://aiohub.pages.dev/docs/">Docs</a> ·
  <a href="https://aiohub.pages.dev/privacy/">Privacy</a> ·
  <a href="https://github.com/miraclx/aiohub/releases">What’s new</a>
</p>

<p align="center">
  <img src="docs/images/activity.png" width="540" alt="Watching now: who in the hub is watching what, how far in, and on which device">
  <img src="docs/images/daily-row.png" width="200" alt="A daily row on a phone: why it was picked, Keep, and the day’s other options">
</p>

## Wherever you’re starting from

- **Sharing one Stremio account?** Everyone gets an account of their own instead, in a Jellyfin app, with their own Continue
  Watching, history and Trakt. They get the same streams and rows your addons give you, and nobody needs a Stremio account or an
  addon link.
- **Keeping AIOStreams and AIOMetadata running for other people?** All of that becomes one service. You choose in plain
  words, and the hub sets everyone up on your servers and keeps them up to date. It keeps a backup server ready. If the main one
  dies, it moves everyone there, brings their history along and clears your keys off the old one.
- **Running a Plex or Jellyfin server at home?** You get the same kind of apps with no library to look after: no disks, no
  downloads, no \*arr. Titles play straight from your debrid service, in any Jellyfin app.

## Recommendations that know you

- **Daily rows, for each person, every day.** “Before Dune: Part Three”. “Miyazaki, director of Spirited Away”. “Top 10 shows
  on Disney+ in the UK”. “Because you watched Percy Jackson”. Each row says why it’s there, and nobody writes them in by hand.
- **Picked again when you finish.** Finish a film or an episode, and your daily rows are picked again, with what you just
  watched in mind.
- **Search that understands you.** It copes with typos and years, finds people, studios and streaming services, and even
  understands “like Arrival”.
- **A folder for every streaming service and genre,** ready-made rows, and any Trakt, MDBList or Letterboxd list, added by its link.

[How daily rows are picked](https://aiohub.pages.dev/docs/your-home/#daily-rows-and-why-each-is-there)

## Plays right, first time

- **Your language, and the subtitles that go with it.** Japanese audio starts with English subtitles for every line, and an
  English dub with only the signs and songs, or none. A “Full” subtitle track is told apart from a “Signs” one, so anime never loses a line.
- **The right file on top,** so auto-play is safe. When you ask for Dark, the files for Home Before Dark sink below Dark’s. So do
  samples, files with two episodes in one, and fakes of a film still in cinemas.
- **Your place follows the last screen you used.** Stop on the TV and carry on in bed: the paused TV can’t pull your place
  back.

[Press play](https://aiohub.pages.dev/docs/playing/)

## Never down

- **If a Stream server fails, the next one is asked on the same request.** Your people never notice.
- **Press play and it plays,** even if the server behind it restarts that second.
- **If the Home server dies, nobody is stuck.** Within about three minutes, the hub moves everyone to the backup server,
  where their setups are already waiting, and nobody has to sign in again. Their history follows a few minutes later. You get
  a notification on your phone saying what happened.
- **Home opens instantly.** The hub saves the last Home each person’s apps were shown, and opens that at once. It still opens while
  the Home server is down, from a saved Home up to three days old.
- **No single source can empty a row.** The hub makes Trending, Top Rated and Popular itself, and each has a second source to fall
  back on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/failover.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/failover-light.png">
  <img src="docs/images/failover.png" alt="Home server after the hub switched servers: Lighthouse in use since 8:48 PM, when Harbor stopped answering, and history brought over for 4 people">
</picture>

[Servers and the backup](https://aiohub.pages.dev/docs/keep-it-running/#servers-and-the-backup) · [How Home is made](docs/dev/how-home-is-made.md)

## Each person gets their own

<img src="docs/images/tv.png" width="240" align="right" alt="Approving a TV’s sign-in code on a phone">

- **One address, and a sign-in for each person,** in Odin, Strand, Nuvio or any Jellyfin app. Each person has their own Home,
  history, Trakt and devices. Nothing mixes, and nothing reaches anyone’s Trakt until they turn sync on.
- **A TV signs in with a code** that you approve from your phone. Nobody types a password with a remote.
- **Watch together.** Ask someone, they tap Join, and whatever one of you plays counts for everyone in the session.
- **Tailored to your screen.** On a TV, the AIOStreams apps wear [AIO Sleeve](https://github.com/miraclx/aio-sleeve): every
  title reads from across the room, the card you’re on is the bright one, and every button says its name.

[Your first day](https://aiohub.pages.dev/docs/first-day/) · [A screen you share](https://aiohub.pages.dev/docs/shared-screen/) · [Watch together](https://aiohub.pages.dev/docs/watching-together/) · [Your apps](https://aiohub.pages.dev/docs/apps/)

<br clear="right">

## You, in control

- **Watching now.** The whole hub at a glance: who is watching what, how far in, and on which device.
- **One Home, changed only where it matters.** Set it for the hub, then change it for a group or for one person.
- **Kids and Teens limits,** and daily limits shown as hours of watching.
- **A debrid account for any group or person.** Nobody else sees the keys.
- **Told when it matters,** on the site and on your phone.

[Your people](https://aiohub.pages.dev/docs/people/) · [Shape Home](https://aiohub.pages.dev/docs/shape-home/) · [Limits](https://aiohub.pages.dev/docs/limits/) · [Keep it running](https://aiohub.pages.dev/docs/keep-it-running/)

## Made for one home first

I built AIOHub for my own: the way we search, watch together and keep track of what we’ve seen. Every feature here is one I wanted
and use every day, and it’s made with care. If it suits your home too, wonderful.

[Why I built this](https://aiohub.pages.dev/docs/why/)

## Free, one click

It runs comfortably on Cloudflare’s free plan, and one click sets it up.

[What AIOHub is](https://aiohub.pages.dev/docs/what-it-is/) · [Everything it does](https://aiohub.pages.dev/docs/features/) · [All the docs](https://aiohub.pages.dev/docs/)

## Start in three steps

1. **[Deploy](https://aiohub.pages.dev/docs/setup/#deploy)** your site with one button, or three commands.
2. **[Create your hub](https://aiohub.pages.dev/docs/setup/#create-your-hub)** in six short steps, from choosing a password, your servers and your
   TMDB key to adding the first person.
3. **[Send invite links](https://aiohub.pages.dev/docs/setup/#invite-your-first-person).** Each person chooses their own password and signs in their apps.

## What you need

- A Cloudflare account. A household runs comfortably on its Free plan; [What it costs](https://aiohub.pages.dev/docs/setup/#what-it-costs) has a real
  hub’s numbers.
- A debrid account (TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid), or a stream source added by its link.
  The debrid account can wait until after your hub is made.
- A free [TMDB](https://www.themoviedb.org/settings/api) key. A free [MDBList](https://mdblist.com/preferences/) key is optional,
  and fills the rows by streaming service and by genre.
- A Stream server (AIOStreams) and a Home server (AIOMetadata). You choose them when you create your hub: public ones that
  volunteers run, your own, or healthy ones the hub picks for you at random, each with a backup.

## Run your own

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/miraclx/aiohub)

The button copies this repository to your account, makes the database and asks for two secrets: `VAULT_KEY`, a long random text
that locks every key the site stores, and `CLAIM_CODE`, a code you make up. Then open `https://<your site>/#/setup/<your claim code>`
and follow the steps on the page.

Prefer a terminal? After cloning, it takes three commands (Node 22 or newer):

```sh
npm install
npx wrangler login
node setup.mjs
```

[Run your own](https://aiohub.pages.dev/docs/setup/) walks through both, then creating your hub, inviting people, updating and what it costs.

## Try the preview

The [preview](https://aiohub.pages.dev/preview/) is the whole site on a made-up hub of five people, with real titles and
posters. It runs in your browser and saves nothing.

## Good to know

- **Run your own.** Your site carries one hub: yours. The author’s site is a private household hub and takes no
  sign-ups.
- **Not affiliated.** AIOHub is an independent project. It is not part of, or endorsed by, AIOStreams, AIOMetadata,
  Stremio, Jellyfin, Cloudflare, MDBList, any debrid service or any of the apps it works with. It uses Trakt but is not
  endorsed or certified by Trakt. This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Everything else** worth knowing before you start is in [Good to know](https://aiohub.pages.dev/docs/good-to-know/).

## Thanks

AIOHub stands on other people’s work:

- [AIOStreams](https://github.com/Viren070/AIOStreams) by Viren070, which finds the streams.
- [AIOMetadata](https://github.com/cedya77/aiometadata) by cedya77, which builds the rows, artwork and search.
- The volunteers who run public AIOStreams and AIOMetadata servers, and the [IbbyLabs Uptime Tracker](https://uptime.ibbylabs.dev),
  whose figures rank them at setup and on the Servers card.
- [fusion-starter-kit](https://github.com/itsrenoria/fusion-starter-kit) by itsrenoria, for the folder art of dannyrutledge and rdnoni.
- [Kometa](https://kometa.wiki), for the channel and studio posters from its default images.
- [Better Posters](https://btttr.cc), for the posters with ratings a Home can show.
- [OpenSubtitles](https://www.opensubtitles.com) for the subtitles, and [SubSource](https://subsource.net) beside it, through
  [its add-on](https://subsource.strem.top) when your hub has a SubSource key. The add-on asks for support on that page.
- [Stremio](https://www.stremio.com), whose addon format every stream source here speaks.
- TMDB, MDBList and Trakt for the data (TMDB also for the still on the Stop Motion folder), and Jellyfin for the protocol every
  app here speaks.

Artwork: public/art, credited folder by folder.

## Licence

The code is yours to use under either [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), whichever suits you.

The pictures under `public/` are not covered by that. The posters and collection covers belong to their owners and are
included only so the preview and the collection rows look as they do in the apps.
