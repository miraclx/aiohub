<p align="center"><img src="public/favicon.svg" width="88" alt=""></p>
<h1 align="center">AIOHub</h1>
<p align="center"><b>One address for everyone you share streaming with.</b></p>
<p align="center">
  <a href="https://aiohub.miraclx.workers.dev/?sample">Try the preview</a> ·
  <a href="docs/setup.md">Run your own</a> ·
  <a href="docs/README.md">Docs</a> ·
  <a href="CHANGELOG.md">What’s new</a>
</p>

You may already use [AIOStreams](https://github.com/Viren070/AIOStreams) and [AIOMetadata](https://github.com/cedya77/aiometadata)
for yourself. AIOHub puts a household or a group of friends on top of them, each person with their own Home, watch history and
settings, behind any Jellyfin app. You run all of it from one small website.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/home-light.png">
  <img src="docs/images/home.png" alt="A person’s Home on the hub’s website: their rows in order, each with its posters">
</picture>

## For the people you share with

<img src="docs/images/daily-row.png" width="300" align="right" alt="A daily row on a phone: why it was picked, and the day’s other options">

Each person signs in to the same address from the Jellyfin app they like, Odin, Strand, Nuvio or another, and finds a Home of their
own. Daily rows are picked for them from what they watch and what’s going on, and each says why it’s there. The right file plays
first, in the language they want. A TV signs in with a code they approve from their phone.

Their Trakt and MDBList stay theirs. The hub reads them to fill their rows, and sends nothing until they turn sync on.

<br clear="right">

## For you

![People: everyone in the hub by group, with where each of them stands](docs/images/people.png)

Invite people with a link and put them in groups such as Family or Friends. Shape one Home for the whole hub, then change it for a
group or a person. Set a Kids or Teens limit, or a daily limit shown as hours of watching. See who is watching what, and on which
device. Keep several debrid accounts and choose who uses which: nobody else sees the keys. When something needs you, it says so in
one place and on your phone.

## When something breaks

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/servers.png">
  <source media="(prefers-color-scheme: light)" srcset="docs/images/servers-light.png">
  <img src="docs/images/servers.png" alt="The Servers card: the server in use, its backup ready, and one standing by">
</picture>

AIOStreams and AIOMetadata servers are often run by volunteers, and every one of them goes down sometimes. List a backup for each and
the hub keeps it ready. A stream lookup that fails goes to the next server at once. If the Home server stops answering, the hub moves
everyone to the backup by itself in about three minutes, history included, and tells you in one line. The people you share with
mostly notice nothing.

## Where to start

- **Run your own:** [What AIOHub is](docs/introduction.md), then [Run your own](docs/setup.md).
- **You were invited:** [Your first day](docs/first-day.md), then [Your apps](docs/apps.md).
- **Work on AIOHub:** [Working on it](docs/dev/README.md).

[Everything AIOHub does](docs/features.md) lists it all on one page, and [the docs](docs/README.md) have every page.

## What you need

- A Cloudflare account. The Free plan is enough for a household: see [What it costs](docs/setup.md#what-it-costs).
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

The [preview](https://aiohub.miraclx.workers.dev/?sample) is the whole site on made-up people, titles and posters. It is kept only
in your browser, and nothing is saved.

## Good to know

- **Run your own copy.** A copy carries one hub: yours. The author’s site is a private household hub and takes no
  sign-ups.
- **Not affiliated.** AIOHub is an independent project. It is not part of, or endorsed by, AIOStreams, AIOMetadata,
  Jellyfin, Cloudflare, MDBList, any debrid service or any player app. It uses Trakt but is not endorsed or certified
  by Trakt. This product uses the TMDB API but is not endorsed or certified by TMDB.
- **Referral links.** The “Get an account” links for TorBox and Real-Debrid in `src/data.ts` are the author’s referral
  links. Change or remove them in your copy if you prefer.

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
