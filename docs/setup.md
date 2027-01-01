# Run your own

Saturday after lunch, Sam presses the deploy button below. By the evening the hub has two groups, Family for the house and Friends
for Priya across town, and everyone in them has an invite link by text.

## Before you start

You need:

- A Cloudflare account. The Free plan carries a household: [What it costs](#what-it-costs).
- A GitHub or GitLab account, for the deploy button. Or Node 22 or newer, to set it up from a terminal.
- A debrid account with TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link or EasyDebrid, which the torrent sources play
  through. It can wait: skip it while creating your hub, and add a source by its link instead, or connect one later.
- A free [TMDB key](https://www.themoviedb.org/settings/api). A free [MDBList key](https://mdblist.com/preferences/) is optional,
  and fills the rows by streaming service and by genre.

Your hub also stands on two servers: a Home server (AIOMetadata) and a Stream server (AIOStreams). You choose them while you create
the hub, from public ones that volunteers run, or your own.

If you want a domain of your own, set it up before you invite anyone: [Your own domain](#your-own-domain).

## Deploy

Both ways end in the same place: a site of your own, and a one-time link that creates your hub.

### With the button

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/miraclx/aiohub)

1. Sign in to Cloudflare and connect GitHub or GitLab when asked. Cloudflare copies this repository to your account.
2. Fill in the two secrets:
   - `VAULT_KEY`: a long random text, 40 characters or more. It locks every key and password the site stores. Keep a copy
     somewhere safe, and keep it as it is: stored keys open only with the one that locked them.
   - `CLAIM_CODE`: a code you make up. The site asks for it once, when your hub is created.
3. Leave the build command (`npm run build`) and the deploy command (`npm run deploy`) as they are, and press Deploy.
4. Open `https://<your site>/#/setup/<your claim code>`.

### From a terminal

```sh
git clone https://github.com/miraclx/aiohub
cd aiohub
npm install
npx wrangler login
node setup.mjs
```

The script asks how many requests a day your plan allows: enter `100000` on the Free plan, so the hub can warn you before they run
out. It then makes the database and the two secrets, deploys the site, and prints the one-time link that creates your hub.

It keeps the two secrets in `.instance.json` in that folder: back that file up. Running the script again from the same folder is
safe. If the site already has its secrets and the file is missing, it stops and changes nothing.

To have your own servers filled in when you create your hub, add them:
`node setup.mjs --aiostreams https://your.aiostreams.host --aiometadata https://your.aiometadata.host`.

## Create your hub

![The first step of creating a hub: the hub code made for you, and a password to choose](images/setup.png)

Open the one-time link. Six short steps follow:

<img src="images/setup-debrid.png" width="300" align="right" alt="The third step on a phone, Which account do your streams come from?: six debrid services to pick from, a box for the API key, and Skip for now under Continue">

1. **Create your hub** asks for a password. The site makes a hub code for you, and you sign in with the two together, so save both.
2. **Choose your servers** lists the public Home servers and Stream servers. Pick one of each, type your own, or press
   **Pick for me**, which takes two of each kind that are up right now, one to use and one as a backup.
3. **Which account do your streams come from?** takes your debrid key. Your people never see it. No account yet? **Skip for now**
   goes on without one: until one is connected, or a source is added by its link under **Hub → Sources**, nothing can play, and
   **Needs a look** says so. [Where it plays from](sources.md#debrid-accounts) says what each plays.
4. **What fills Home?** takes your TMDB key, and your MDBList key if you have one.
5. **How should it pick streams?** sets a start for everyone: **Data saver**, **Balanced** or **Best**.
6. **Who’s first?** names your first group and the first person in it. It can be you.

Then, on **Your account**, add a passkey and make your **Recovery codes**, and turn on notifications under **Hub → Status**, so the
hub can tell you when it needs you ([Your notifications](keep-it-running.md#your-notifications)). Under **Hub → General**,
**Name** is what apps and Trakt call your hub.

- Lost the claim code before the hub was made? From a terminal, it’s in `.instance.json`. With the button, set a new `CLAIM_CODE`
  secret under your Worker’s Settings, Variables and Secrets.
- Moving from another site? Press **Start from a backup** on the first step. Everyone comes back with their syncs off, and their apps sign in again.

<br clear="right">

## Invite your first person

<img src="images/invite.png" width="300" align="right" alt="A person’s Invite card on a phone: a code to scan, their link, and Copy link, Open link and New link">

On **People**, press “+ Add someone to Family”, type their name, and press **Add and get link**. Their Invite card has the link
and a code to scan: send either one. They choose a password only they know, and [Your first day](first-day.md) takes them from
there.

Setting up a page for a child, or for a shared TV? Press **Open link** and choose the password yourself.
[Your people](people.md) has the rest: groups, what each person may change, and circles for a screen people share.

## Turn on Trakt

A new site has Trakt off. To offer it to everyone in your hub:

1. Create an API app in your Trakt account, at <https://trakt.tv/oauth/applications>.
2. Set its redirect address to `https://<your site>/api/trakt/callback`.
3. Give the Worker the app’s client ID as a secret named `TRAKT_CLIENT_ID`: run `npx wrangler secret put TRAKT_CLIENT_ID`, or add
   it under your Worker’s Settings, Variables and Secrets.

Each person then connects their own Trakt from their own page ([Trakt and MDBList](trakt-and-mdblist.md#connect)).

## Your own servers

Under **Hub → Status → Servers**, add your own AIOStreams and AIOMetadata servers with **+ Add a server**, and drag one to the top
to use it. Every app stays signed in. Keep a second server on each list, and the hub keeps everyone set up there, ready to take over
if the first stops answering: [Servers and the backup](keep-it-running.md#servers-and-the-backup).

## Your own domain

The `workers.dev` address your site starts with works. If your domain is on your Cloudflare account, add it to the Worker under
Settings, Domains and Routes. Do it before you invite people: the server address they type into their apps includes it.

If an app can’t reach the `workers.dev` address at all, a domain of your own fixes it.

## What it costs

Nothing: it runs on Cloudflare’s Free plan. You still pay for your debrid account, as before.

One hub of 18 people, each day in late December:

| | Used | The Free plan allows |
|---|---|---|
| Requests | 14,000 to 43,000 | 100,000 |
| Database rows written | 16,000 to 54,000 | 100,000 |
| Database rows read | about 1.2 million | 5,000,000 |

So a hub that size fits the Free plan with room to spare.

The hub keeps each day well inside them. Its **Daily budget** (20,000 requests to start with) is the most it uses in a day, and once
the hub passes 80% of it, **Needs a look** says how much is used and you get a notification. Past 70% of the day’s reads, **Needs a
look** says so too. **Hub → Status → Today** shows how much is used so far. If the plan’s own allowance ever ran out, the apps and
the site would stop until the day starts again at midnight UTC, and everything already saved stays.

Tell the hub your plan’s requests a day, so no budget is set above it. The terminal setup asks for it; with the button, add the
secret `DAILY_REQUESTS`, `100000` on the Free plan, under your Worker’s Settings, Variables and Secrets.

Cloudflare’s paid plan is $5 a month, and lifts these limits far past what a hub uses. On it, set `DAILY_REQUESTS` to `0`, so the
reads warning meant for the Free plan stops.

Updating to each new release is in [Keep it running](keep-it-running.md#updating). The measurements, and hosting hubs for other
people, are in [Cost and capacity](dev/limits.md).

---

Next: [Your people](people.md).
