<p align="center"><img src="public/favicon.svg" width="88" alt=""></p>
<h1 align="center">AIOHub</h1>
<p align="center"><b>Share your AIOStreams setup without sharing an account.</b></p>
<p align="center">
  Everyone you share with gets their own Home, history and Trakt, in the Jellyfin app they like.<br>
  You run it from one website, it keeps playing when a server goes down, and it’s free to run for a household.
</p>
<p align="center">
  <a href="https://aiohub.miraclx.workers.dev/?sample">Try the preview</a> ·
  <a href="docs/setup.md">Run your own</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="PRIVACY.md">Privacy</a> ·
  <a href="https://github.com/miraclx/aiohub/releases">What’s new</a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/hero.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/hero-light.png">
  <img src="docs/images/hero.png" alt="Nora’s Home: Continue Watching, a daily row that says why it’s there, and their own rows, with real posters">
</picture>

## You know how sharing goes

- One account for everyone, so the kids’ cartoons land in your Continue Watching and on your Trakt.
- Or a config for each person, built by hand and fixed by hand.
- A public server goes down, and everyone’s Home goes blank at once.
- The TV needs a password typed with a remote, and you get the call.
- “What do I watch?”

AIOHub fixes all five, from one website.

## Why AIOHub

**Everyone gets their own.** One address and a sign-in each, in any Jellyfin app: Odin, Strand, Nuvio, a TV. Each person has their
own Home, history, daily rows and devices. Their Trakt and MDBList stay theirs, and nothing is written to them until they turn sync
on. [Watching](docs/watching.md)

<img src="docs/images/daily-row.png" width="300" align="right" alt="A daily row on a phone: why it was picked, Keep, and the day’s other options">

**An answer to “what do I watch?”** A few rows on each Home are picked for that person every day: the films before a big release,
more from a series they started, a director they like, the Top 10 where they watch. Each says why it’s there. Finish something,
and they’re picked again within seconds. [How daily rows are picked](docs/daily-rows.md)

<br clear="right">

**It keeps playing when a server goes down.** A stream lookup that fails goes to the next server at once. If the Home server
stops answering, the hub moves everyone to the backup in about three minutes, history included. Your people keep watching, and
you get one line. [Servers and failover](docs/servers.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/failover.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/failover-light.png">
  <img src="docs/images/failover.png" alt="Home and posters after a move: the backup in use since 8:27 PM, and history brought over for 5 people">
</picture>

<img src="docs/images/tv.png" width="300" align="right" alt="Approving a TV’s Quick Connect code on a phone">

**Fewer calls to you.** A TV signs in with a six-digit code approved from a phone: no password typed with a remote. The right file
plays first, in a language they follow, so auto-play is safe. Their place follows the last screen they used.
[Your apps](docs/apps.md)

<br clear="right">

**One website, not a config each.** Invite with a link, and put people in groups. Change Home for the hub, a group or one person.
Set Kids or Teens limits, daily limits in hours of watching, and a debrid account per group or person: nobody else sees the keys.
See who is watching what, right now. [Running your hub](docs/running-your-hub.md)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/activity.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/activity-light.png">
  <img src="docs/images/activity.png" alt="Watching now: who is watching what, how far in, and on which device">
</picture>

**Not a Jellyfin server:** no library, no disks, no \*arr. Your people use Jellyfin apps, need no Stremio, and the video comes
straight from your debrid service. [What AIOHub is](docs/introduction.md) · [Everything it does](docs/features.md) ·
[All the docs](docs/README.md)

## What you need

- A Cloudflare account. The Free plan is enough: a 12-person hub uses a quarter of its daily requests on its busiest day, and
  one copy carries about 50 people on a busy day. [What it costs](docs/setup.md#what-it-costs)
- A key for a debrid service: TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid.
- A free [TMDB](https://www.themoviedb.org/settings/api) key. A free [MDBList](https://mdblist.com/preferences/) key is optional
  and fills the rows by streaming service and by genre.
- An AIOStreams server and an AIOMetadata server. A new copy uses the public ForTheWeak servers until you point it at your own.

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

- **Run your own copy.** A copy carries one hub: yours. The author’s site is a private household hub and takes no
  sign-ups.
- **Not affiliated.** AIOHub is an independent project. It is not part of, or endorsed by, AIOStreams, AIOMetadata,
  Jellyfin, Cloudflare, MDBList, any debrid service or any player app. It uses Trakt but is not endorsed or certified
  by Trakt. This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Referral links.** The “Get an account” links for TorBox and Real-Debrid in `src/data.ts` are the author’s referral
  links. Change or remove them in your copy if you prefer.
- **Everything else,** from Strand’s dubs to Real-Debrid’s one IP at a time, is in [Good to know](docs/good-to-know.md).

## Thanks

AIOHub stands on other people’s work:

- [AIOStreams](https://github.com/Viren070/AIOStreams) by Viren070, which finds the streams.
- [AIOMetadata](https://github.com/cedya77/aiometadata) by cedya77, which builds the rows, artwork and search.
- Yeb, who runs the ForTheWeak servers a new copy starts on.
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
