<p align="center"><img src="public/favicon.svg" width="88" alt=""></p>
<h1 align="center">AIOHub</h1>
<p align="center"><b>All-in-one, for everyone.</b></p>
<p align="center">
  Everyone you share with gets their own Home, history and daily picks, in the Jellyfin app they like.<br>
  You run it all from one website, with nothing to set up by hand, and it keeps playing when a server fails.<br>
  Built on AIOStreams and AIOMetadata. Free to run, one click to set up.
</p>
<p align="center">
  <a href="https://aiohub.miraclx.workers.dev/?sample">Try the preview</a> ·
  <a href="docs/setup.md">Run your own</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="https://github.com/miraclx/aiohub/releases">What’s new</a>
</p>

<p align="center">
  <img src="docs/images/activity.png" width="540" alt="Watching now: who in the hub is watching what, how far in, and on which device">
  <img src="docs/images/daily-row.png" width="200" alt="A daily row on a phone: why it was picked, Keep, and the day’s other options">
</p>

## Coming from Stremio?

Keep what your addons do, and lose the shared account. Your people get AIOStreams’ streams and AIOMetadata’s rows in a Jellyfin
app (Odin, Strand, Nuvio, a TV), each signed in as themselves: their own Continue Watching, history and Trakt. Nobody needs a
Stremio account, and nobody pastes an addon link.

## Already running AIOStreams and AIOMetadata for others?

Stop building configs by hand. You choose things on one website, in plain words: one Home for the hub, changed for a group or a
person. Behind it, the hub makes and keeps everyone’s setup on your servers, keeps a backup of each ready, moves everyone over when
one dies, brings their history along, and clears your keys off the old one. You never see any of it, and neither do your people:
they open their app, and it works.

## Picks that know you

- **Daily rows, for each person, every day.** “Before Dune: Part Three”. “Miyazaki, director of Spirited Away”. “Top 10 movies
  on Netflix in Nigeria”. “Because you watched Percy Jackson”. Each says why it’s there. Nobody writes them in by hand.
- **Picked again the moment you finish.** Finish a film or an episode, and your daily rows are worked out again from what you just
  watched. Your apps have them within seconds.
- **Search that understands you:** typos, years, people, studios, services, even “like Arrival”.
- **A folder for every service and genre,** ready-made rows, and any list from Trakt, MDBList or Letterboxd by its link.

[How daily rows are picked](docs/daily-rows.md)

## Plays right, first time

- **Their language, and the subtitles that go with it.** Japanese audio starts with English subtitles for every line, an English
  dub with none. A “Full” track is told from a “Signs” one, so anime never loses a line.
- **The right file on top,** so auto-play is safe. Home Before Dark’s files sink below Dark’s, as do samples, wrong years and two
  episodes in one.
- **Their place follows the last screen they used.** Stop on the TV, carry on in bed: the paused TV can’t pull it back.

[Playing](docs/watching.md#playing)

## Never down

- **A stream that fails is fetched from the next server on the same request.** Your people never notice.
- **Press play and it plays,** even if the server behind it restarts that second.
- **The Home server dies, everyone moves.** In about three minutes, with their history, without signing in again. You get one line on
  your phone.
- **Home opens instantly,** from a copy the hub keeps, and still opens while the server behind it is down: each Home up to three days
  old.
- **No single source can blank a row.** Trending, Top Rated and Popular are made by the hub itself, each with a stand-in.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/failover.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/failover-light.png">
  <img src="docs/images/failover.png" alt="Home and posters after a move: the backup in use since 8:48 PM, and history brought over for 5 people">
</picture>

[Servers and failover](docs/servers.md) · [How Home is made](docs/how-home-is-made.md)

## Everyone their own

<img src="docs/images/tv.png" width="240" align="right" alt="Approving a TV’s sign-in code on a phone">

- **One address, a sign-in each,** in Odin, Strand, Nuvio or any Jellyfin app. Their own Home, history, Trakt and devices. Nothing
  mixes, and nothing reaches their Trakt until they turn sync on.
- **A TV signs in with a code** approved from a phone. No password typed with a remote.
- **Watch together.** Ask someone, they tap Join, and what one of you plays counts for everyone in the session.

[Your first day](docs/first-day.md) · [Your apps](docs/apps.md)

<br clear="right">

## You, in control

- **Watching now:** the whole hub at a glance. Who is watching what, how far in, on which device.
- **One Home, changed where it matters:** for the hub, a group or one person.
- **Kids and Teens limits,** and daily limits in hours of watching.
- **A debrid account per group or person.** Nobody else sees the keys.
- **Told only when you can act,** on the site and on your phone.

[Running your hub](docs/running-your-hub.md)

## Made for one home first

I built AIOHub for my own: the way we search, watch together and keep track of what we’ve seen. Every feature here is one I wanted
and use every day, and it’s made with care. If it suits your home too, wonderful.

## Free, one click

A household runs on the free hosting plan: one site carries about 50 people. One button sets it up, below.

**Not a Jellyfin server:** no library, no disks, no \*arr. Your people use Jellyfin apps and need no Stremio; the video comes straight
from your debrid service. [What AIOHub is](docs/introduction.md) · [Everything it does](docs/features.md) · [All the docs](docs/README.md)

## Start in three steps

1. **[Deploy](docs/setup.md#deploy)** your site with one button, or three commands.
2. **[Create your hub](docs/setup.md#create-your-hub)** in six short steps: a password, your debrid and TMDB keys, who’s first.
3. **[Send invite links](docs/setup.md#invite-your-first-person):** each person picks their own password and signs in their apps.

## What you need

- A Cloudflare account. The Free plan carries about 50 people: a 12-person hub uses a quarter of its daily requests on its
  busiest day. [What it costs](docs/setup.md#what-it-costs)
- A key for a debrid service: TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid.
- A free [TMDB](https://www.themoviedb.org/settings/api) key. A free [MDBList](https://mdblist.com/preferences/) key is optional
  and fills the rows by streaming service and by genre.
- An AIOStreams server and an AIOMetadata server. A new site uses the public ForTheWeak servers until you point it at your own.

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

[Run your own](docs/setup.md) walks through both, then creating your hub, inviting people, updating and what it costs.

## Try the preview

The [preview](https://aiohub.miraclx.workers.dev/?sample) is the whole site on a made-up hub of five people, with real titles and
posters. It runs in your browser and saves nothing.

## Good to know

- **Run your own.** Your site carries one hub: yours. The author’s site is a private household hub and takes no
  sign-ups.
- **Not affiliated.** AIOHub is an independent project. It is not part of, or endorsed by, AIOStreams, AIOMetadata,
  Jellyfin, Cloudflare, MDBList, any debrid service or any player app. It uses Trakt but is not endorsed or certified
  by Trakt. This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Referral links.** The “Get an account” links for TorBox and Real-Debrid in `src/data.ts` are the author’s referral
  links. Change or remove them in your repository if you prefer.
- **Everything else,** from Strand’s dubs to Real-Debrid’s one IP at a time, is in [Good to know](docs/good-to-know.md).

## Thanks

AIOHub stands on other people’s work:

- [AIOStreams](https://github.com/Viren070/AIOStreams) by Viren070, which finds the streams.
- [AIOMetadata](https://github.com/cedya77/aiometadata) by cedya77, which builds the rows, artwork and search.
- Yeb, who runs the ForTheWeak servers a new site starts on.
- [fusion-starter-kit](https://github.com/itsrenoria/fusion-starter-kit) by itsrenoria, for the folder art of dannyrutledge and rdnoni.
- [Kometa](https://kometa.wiki), for the channel and studio posters from its default images.
- [Better Posters](https://btttr.cc), for the posters with ratings a Home can show.
- TMDB, MDBList and Trakt for the data (TMDB also for the still on the Stop Motion folder), and Jellyfin for the protocol every
  player app here speaks.

Artwork: public/art, credited folder by folder.

## Licence

The code is yours to use under either [MIT](LICENSE-MIT) or [Apache 2.0](LICENSE-APACHE), whichever suits you.

The pictures under `public/` are not covered by that. The posters and collection covers belong to their owners and are
included only so the preview and the collection rows look as they do in the apps.
