# Settings

Most things are set on the site itself. This page lists what the Worker reads from its own configuration: secrets,
and the `vars` in `wrangler.jsonc`. The few extra names the tests use are in [Working on it](dev/README.md#settings-only-the-tests-use).

Set a secret with `npx wrangler secret put NAME`, or in the Cloudflare dashboard under your Worker, Settings, Variables
and Secrets. Change a var in `wrangler.jsonc` and deploy. A var added in the dashboard is replaced by the ones in
`wrangler.jsonc` at the next deploy, so a value you set there goes in as a secret: any of the vars below can be.

## Secrets

| Name | Needed | What it is |
| --- | --- | --- |
| `VAULT_KEY` | Yes | A long random text, 40 characters or more. Every key and password the site stores is encrypted with it. Keep a copy. Never change it: stored keys cannot be read with a different one. |
| `CLAIM_CODE` | Yes | A code you make up. The site asks for it once, when a hub is created, so a stranger cannot claim your site. |
| `TRAKT_CLIENT_ID` | No | The client ID of your own Trakt API app. Without it Trakt is not offered anywhere on the site. See [Run your own](setup.md#turn-on-trakt). |

## Vars you may want to change

| Name | Default | What it does |
| --- | --- | --- |
| `AIOSTREAMS_ORIGIN` | unset | An AIOStreams server chosen in advance. When it’s set, the page that creates a hub starts with it filled in, and the manager can still choose another, then or later under **Hub → Status → Servers**. When it’s unset, the manager chooses one while creating the hub, or presses Pick for me ([Run your own](setup.md#choose-your-servers)). |
| `AIOMETADATA_ORIGIN` | unset | The same, for AIOMetadata. |
| `MAX_HUBS` | `1` | How many hubs this site carries. At the limit, the sign-up page says the site is full. Raise it only if you mean to host hubs for other people, and read [Cost and capacity](dev/limits.md#hosting-for-others) first. |
| `KEPT_MB` | `300` | The most space all saved copies of Homes may take, in MB, on this site together (the database holds 500 MB on the Free plan). |
| `KEPT` | on | `off`: no copies of Homes are saved or served, so every request goes to AIOMetadata, and nothing stands in while it is down. |
| `WEB_PLAYER` | `https://web.aiostreams.org` | Where the “Watch in a browser” button under Connect → Where to watch goes. Any Jellyfin web player works. Set it to `off` to hide the button. |
| `SERVER_UPTIME` | on | `off`: Add a server lists no public servers, the Servers card shows no uptime, and the uptime tracker (`https://uptime.ibbylabs.dev/v1/status`) is never asked. On, it is asked with a plain request that says nothing about the hub, only when a manager opens the Servers card or Add a server, at most once a day for each hub. |
| `DAILY_REQUESTS` | unset: no limit, warned at 60% of `100000` | How many requests a day your plan answers, for every hub on this site together. Cloudflare’s Free plan allows `100000` a day, and the count starts again at midnight UTC. Once a day passes 60% of it, a hub’s manager sees a warning bar on People and gets a notification. Unset, the warning assumes the Free plan’s `100000` and says so. `0` turns it off. `setup.mjs` asks for it. It also sets the database warning. Unset or up to `100000` (the Free plan), Today shows the day’s reads against the Free plan’s 5,000,000, and Needs a look warns past 70%. Set larger (a paid plan) or to `0`, neither shows. It is also each hub’s daily budget, unless a hub’s manager sets a smaller one at the foot of **Hub → Status → Today**. The daily limits in a person’s or a group’s Settings are shares of that budget. |
| `RUN_EVERY_MINUTE` | unset: every five minutes | `on`: the background work runs every minute instead of every five, so a site with more people keeps up. **Hub → Status → Background work** says when to turn it on. It reads more of the database each day: see [Cost and capacity](dev/limits.md#every-minute-runs). |
| `LIST_MOVES` | unset: only counted | `send`: what people change on Trakt’s or MDBList’s own site crosses over. For anyone with Trakt sync on, a show dropped on Trakt is dropped in their apps too. With both syncs on, a title saved or a show dropped on MDBList reaches Trakt within about an hour. Unset, nothing crosses over: the hub only counts what it would have sent, and **What sync does** on Accounts says so. |
| `HISTORY_KB` | `1800` | The most space the saved copy of one person’s history may take, in KB (a database row holds 2 MB). A bigger history isn’t copied, and Background work says so. |
| `SITE_ORIGIN` | the address the site is opened on | The site’s public address. Set it only if the site is reached at more than one address and the apps should always be given one of them. Notifications on devices name it to the push services as the site’s contact. Unset, they name the address the site was opened on when they were first turned on. |

A hub that kept the server it was given, without choosing its own, goes on using whatever these say. So once your hub uses one,
keep it set: if you remove it, that hub has no server. `UP_ORIGIN` and `AIOM_ORIGIN` are the old names of the first two. A site that
still sets them keeps working.

Notifications on devices (Web Push) need no setting: the site makes its own key pair the first time someone turns them on, and keeps
it with the other keys, under `VAULT_KEY`.

## What Cloudflare provides

`DB` is the D1 database and `ASSETS` is the built site. Both are declared in `wrangler.jsonc` and need no values from
you.

`wrangler.jsonc` also sets the compatibility flag `global_fetch_strictly_public`. Keep it: without it the hub cannot reach a
refresher or server that is another Worker on your own workers.dev subdomain. <!-- learned:L-CF-02 -->

The schedule in `wrangler.jsonc` (`* * * * *`) wakes the Worker every minute. Leave it as it is. With `RUN_EVERY_MINUTE`
unset, the background work runs every five minutes. The wake-ups in between end at once, after one database read that asks whether
any app has failed lately. Only if one has do they go on to check the servers ([how failover works](dev/failover.md)). With
`RUN_EVERY_MINUTE` on, the background work runs every minute. A site still on the older schedule (`*/5 * * * *`) runs every five
minutes, whatever the setting.

Next: [Running your hub](running-your-hub.md).
