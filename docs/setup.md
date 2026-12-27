# Run your own

From nothing to a hub with its first person in it, then keeping it up to date, and what it costs.

![Creating a hub: the first step, a password and the hub code made for you](images/setup.png)

## Before you start

AIOHub runs as one Cloudflare Worker with a D1 database, and runs comfortably on Cloudflare’s Free plan. You need:

- **A Cloudflare account.** The Free plan is enough for a household: see [What it costs](#what-it-costs).
- **A GitHub or GitLab account** for the Deploy button, or **Node 22 or newer** to set it up from a terminal.
- **A [debrid](introduction.md#the-words-we-use) key:** TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid.
- **A free [TMDB](https://www.themoviedb.org/settings/api) key.** A free [MDBList](https://mdblist.com/preferences/) key is
  optional, and fills the rows by streaming service and by genre.
- **An [AIOStreams](introduction.md#the-words-we-use) server and an [AIOMetadata](introduction.md#the-words-we-use) server.** You
  choose both when you create your hub. You can pick public ones that volunteers run, use your own, or let the hub pick for you, and
  you can change them at any time.

If you want your own domain, decide before you invite anyone: see [Use your own domain](#use-your-own-domain).

## Deploy

Both ways end in the same place: a site of your own, and a one-time link that creates your hub.

### With the button

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/miraclx/aiohub)

1. Sign in to Cloudflare and connect GitHub or GitLab when asked. Cloudflare copies this repository to your account.
2. Fill in the two secrets:
   - `VAULT_KEY`: a long random text, 40 characters or more. It locks every key and password the site stores. Keep a copy
     somewhere safe and never change it: without it, stored keys can’t be read again.
   - `CLAIM_CODE`: a code you make up. The site asks for it once, when your hub is created.
3. Leave the build command (`npm run build`) and the deploy command (`npm run deploy`) as they are. The deploy command is what
   makes and updates the database’s tables.
4. Press Deploy. When it finishes, open `https://<your site>/#/setup/<your claim code>`.
5. Optional: to be warned before a day’s requests run out, add one more secret the same way, under your Worker’s Settings, Variables
   and Secrets: `DAILY_REQUESTS`, set to `100000` on the Free plan. Add it as a secret: a plain variable added there is replaced at
   the next deploy.

### From a terminal

```sh
git clone https://github.com/miraclx/aiohub
cd aiohub
npm install
npx wrangler login
node setup.mjs
```

To have your own servers filled in when you create your hub, add them: `node setup.mjs --aiostreams https://your.aiostreams.host --aiometadata https://your.aiometadata.host`.
Without them, you choose both servers on the page.

The script asks how many requests a day your plan allows: enter `100000` on the Free plan, so the hub warns you before they run
out, or press Enter for no limit. It makes the database and its tables and the two secrets, builds and deploys the site, and prints
the one-time link that creates your hub. Running it again from the same folder is safe: it keeps what already exists.

It keeps the two secrets in `.instance.json` in that folder. **Back that file up.**

- *If `.instance.json` is missing* and the site already has its secrets, the script stops without changing anything, so it can
  never replace your `VAULT_KEY` by accident. Put the file back and run it again.

## Create your hub

Open the one-time link. The site takes you through six short steps:

1. **Create your hub.** Choose a password. The site makes a hub code for you. You sign in with the two together, so save both.
2. **Choose your servers.** Your hub needs a **Home server** (AIOMetadata) and a **Stream server** (AIOStreams). See
   [Choose your servers](#choose-your-servers), below.
3. **Which account do your streams come from?** Paste a debrid key. The people you add never see it, and more can be added later
   under **Hub → Sources**.
4. **What fills Home?** Paste your TMDB key, and an MDBList key if you have one.
5. **How should it pick streams?** Choose a starting quality for everyone. You can change it for anyone later.
6. **Who’s first?** Add your first group and person. It can be you.

Then, on **Your account**, add a passkey and make your recovery codes: any one of them, with your hub code, gets you back in if you
lose your password. Turn on notifications under **Hub → Status**, so the hub can tell you when it needs you
([Needs a look and notifications](running-your-hub.md#needs-a-look-and-notifications)).

- *If you lose the claim code* before your hub is created: if you set up from a terminal, it is in `.instance.json`. If you used
  the button, set a new `CLAIM_CODE` secret under your Worker’s Settings, Variables and Secrets. The code is only ever asked for at
  this step.
- *If you’re moving from another site*, choose Start from a backup on the site’s first page instead. Your hub comes back with
  everyone in it, and with everyone’s sync turned off.

### Choose your servers

The page lists the public servers for each kind, which volunteers run. Each one shows the name the uptime tracker gives it and how
much of the last 30 days it was up, with the best first. Press a name to use that server, or type the address of a server of your own.
If you set servers when you deployed, they are already filled in, and you can still change them.

Or press **Pick for me**. The hub takes the public servers that were up at least 98% of the last 30 days, checks them now, and picks
two of each kind at random from those that answer: one to use and one as a backup. It picks at random so that new hubs spread across the volunteers instead of all
landing on the same server. If only one server of a kind passes the check, it is used with no backup for now.

You can change either server later under **Hub → Status → Servers**, and list up to three more of each kind there. If the server in use
stops answering, the hub moves everyone to the backup by itself: see [Servers and failover](servers.md).

- *If the list of public servers doesn’t load,* type an address instead. Pick for me then checks the servers this site already knows
  about, or says why it can’t pick.

## Invite your first person

![A person’s Invite card on a phone: their link, and a code to scan](images/invite.png)

1. On **People**, press **+ Add someone to Family** (or whichever group they belong in), and type their name. Under **Start from**,
   you can give them a copy of someone else’s Home, playback and permissions.
2. Press **Add and get link**. Their Invite card has their link, and a code to scan. Send them either one.
3. They open it and choose a password only they know. Their Connect page then shows the server address, their username and an app
   password for any [Jellyfin app](introduction.md#the-words-we-use). A TV uses Quick Connect instead.

Point them to [Your first day](first-day.md): it’s written for them.

- *If the page is for a child or a shared TV*, press Open link on their Invite card and choose the password yourself.
- *If the link went somewhere it shouldn’t*, press New link. The old one stops working at once.

## Turn on Trakt

A new site has Trakt switched off. To offer it to everyone in your hub:

1. In your Trakt account, create an API app at <https://trakt.tv/oauth/applications>.
2. Set its redirect address to `https://<your site>/api/trakt/callback`.
3. Give the Worker the app’s client ID as a secret: `npx wrangler secret put TRAKT_CLIENT_ID`. With the button route, add it
   in the Cloudflare dashboard instead: your Worker, Settings, Variables and Secrets.

Only the client ID is needed. Each person then connects their own Trakt account from their own page.

## Use your own servers

Under **Hub → Status → Servers**, add your own AIOStreams and AIOMetadata servers to the lists, and drag one to the top to use it.
Every app stays signed in. Add a second server to each list as a backup, and the hub keeps everyone set up there, ready to take over.
[Servers and failover](servers.md) says what that protects you from. To change what a new hub starts with, see
[Settings](configuration.md).

## Use your own domain

A `workers.dev` address works, and Cloudflare means it for personal projects. If your domain is on your Cloudflare account, add it
to the Worker under Settings, Domains and Routes. Do it before you invite people: the server address they type into their apps
includes it.

- *If an app can’t reach the `workers.dev` address at all*, a domain of your own is the fix. Cloudflare checks requests to
  `workers.dev` before they reach the Worker, and that check can’t be turned off there.

## Keep it up to date

New versions come with a release note on [Releases](https://github.com/miraclx/aiohub/releases). To hear of each one, press
**Watch** on the repository’s GitHub page, then **Custom** and **Releases**. Every change in detail is in
[CHANGELOG.md](../CHANGELOG.md). Updating never asks anyone to sign in again, and the deploy adds any new
database tables itself.

**If you set it up from a terminal:**

```sh
git pull
npm install
npm run build
npm run deploy
```

The setup script wrote your database’s id into `wrangler.jsonc`. If `git pull` stops because of that file, run `git stash`, pull,
then `git stash pop`.

**If you used the button:** it made a repository of your own, and Cloudflare rebuilds your site each time that repository changes.
Bring this repository’s changes into yours:

```sh
git clone https://github.com/<you>/<your repository>
cd <your repository>
git remote add upstream https://github.com/miraclx/aiohub
git pull upstream main
git push
```

Cloudflare then builds and deploys by itself. Next time, only the last two lines are needed.

**To check it worked,** open **Hub → Status → Background work**. Every job should show a recent run within ten minutes of the deploy.

## What it costs

Nothing, for a household. AIOHub runs comfortably on Cloudflare’s Free plan. You still pay for your debrid account, as before.

The Free plan allows 100,000 requests a day, and its database allows 5,000,000 rows read and 100,000 written a day. On the author’s hub of
12 people, the busiest day measured used about a quarter of the day’s requests. Worked out from there:

- **Up to about 35 to 40 people,** the background work keeps up at its usual pace of every five minutes. Past that, nothing stops,
  but daily rows and syncs arrive later in the day, and Background work says so. Setting `RUN_EVERY_MINUTE` to `on` lets it keep up
  with far more people.
- **At about 50 people, a busy day uses up the day’s requests.** The apps and the site then get errors until the count starts again
  at midnight UTC. Nothing is lost.
- **The hub warns you first.** Once a day’s requests pass 60%, a warning appears on People and you get a notification. This works
  with `DAILY_REQUESTS` set, or with the Free plan’s number assumed while it isn’t. **Hub → Status → Today** says what has been used
  so far.
- **Several hubs on one site add up,** because every hub on it shares the same allowance. A site carries one hub unless you raise
  `MAX_HUBS`: read [Hosting for others](dev/limits.md#hosting-for-others) before you do.

Cloudflare’s paid plan is $5 a month and lifts every one of these far past what a hub needs. A household doesn’t need it. The
measurements behind these numbers are in [Cost and capacity](dev/limits.md).

Next: [Running your hub](running-your-hub.md).
