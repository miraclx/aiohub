# Site settings

Almost everything is set on the site itself. These few are set where the site runs: the Worker’s secrets, and the `vars` in
`wrangler.jsonc`.

Set a secret with `npx wrangler secret put NAME`, or in the Cloudflare dashboard under your Worker’s Settings, Variables and
Secrets. Change a var in `wrangler.jsonc` and deploy. A var added in the dashboard is replaced by `wrangler.jsonc` at the next
deploy, so a value you set there goes in as a secret: any of the vars below can be one.

## Secrets

Two are needed:

- `VAULT_KEY`: a long random text, 40 characters or more. Every key and password the site stores is locked with it. Keep a
  copy, and keep it as it is: stored keys open only with the one that locked them.
- `CLAIM_CODE`: a code you make up. The site asks for it once, when a hub is created, so only you can claim your site.

One is optional:

- `TRAKT_CLIENT_ID`: the client ID of your own Trakt API app. With it, everyone in the hub can connect Trakt:
  [Turn on Trakt](setup.md#turn-on-trakt).

## Vars you may change

Each says what happens when it’s left unset.

- `DAILY_REQUESTS`: how many requests a day your plan allows, for every hub on the site together, counted again from midnight
  UTC. Set it to `100000` on the Free plan. It is each hub’s most for a day, unless the hub sets a smaller **Daily budget**, and
  the manager hears once the hub passes 80% of that. Up to `100000`, **Today** can also show the day’s database reads against the
  Free plan’s 5,000,000, and **Needs a look** warns past 70%. `0` turns that warning off. Unset, nobody is limited by it, and the
  reads are measured against the Free plan’s.
- `RUN_EVERY_MINUTE`: `on` runs the background work every minute, so a hub with more people keeps up, and reads more of the
  database each day ([Every-minute runs](dev/limits.md#every-minute-runs)). **Background work** says when it’s time. Unset, it
  runs every five minutes.
- `AIOSTREAMS_ORIGIN`: an AIOStreams server chosen in advance. Creating a hub starts with it filled in, and the manager can
  still choose another. A hub that never chose a server of its own uses this one, so once a hub does, keep it set. `UP_ORIGIN`
  is its old name, and still works.
- `AIOMETADATA_ORIGIN`: the same, for AIOMetadata. Its old name is `AIOM_ORIGIN`.
- `MAX_HUBS`: how many hubs this site carries, `1` unset. At the limit, the sign-up page says the site is full. Read
  [Hosting for others](dev/limits.md#hosting-for-others) before you raise it.
- `LIST_MOVES`: `send` makes what people change on Trakt’s or MDBList’s own site cross over. A show dropped on Trakt is dropped
  in their apps too, and with both syncs on, a title saved or a show dropped on MDBList reaches Trakt within about an hour.
  Unset, the hub only counts what it would send, and **What sync does** says so.
- `KEPT`: `off` saves no copies of Homes, so every request goes to the Home server, and nothing stands in while it is down.
  Unset, copies are kept.
- `TV_LOOK`: `off` stops handing the TV look to the AIOStreams apps ([On a TV](apps.md#on-a-tv)). Each app drops it the next
  time it checks in with the hub, within about five minutes. Set as a secret, it takes effect without a deploy, so that’s the quick
  way to pull it. Unset, every hub on the site hands it out. The look itself comes from [AIO TV](https://github.com/miraclx/aio-tv),
  one release built in as `worker/tv.css`. To take a newer one, run `npm run tv:pull <its tag>` and deploy, and every app gets it
  within the same five minutes.
- `KEPT_MB`: the most space all saved copies of Homes may take on this site, in MB, `300` unset. The database holds 500 MB on
  the Free plan.
- `HISTORY_KB`: the most space the saved copy of one person’s history may take, in KB, `1800` unset. A bigger history isn’t
  copied, and **Background work** says so.
- `WEB_PLAYER`: where **Watch in a browser**, under **Connect**, goes. Unset, it’s AIOStreams’ web player at
  web.aiostreams.org. Any Jellyfin web player works. `off` hides the button.
- `SERVER_UPTIME`: `off` lists no public servers under **+ Add a server**, offers no **Pick for me**, and the uptime tracker at
  uptime.ibbylabs.dev is never asked. Unset, it is asked with a plain request that says nothing about the hub, about once a day.
- `SITE_ORIGIN`: the site’s public address, for a site reached at more than one. The addresses of rows and their pictures in each
  person’s setup use it, and notifications name it to the push services as the site’s contact. Unset, it’s the address the site
  was opened on.
- `FORYOU_HOUR`: the hour, in UTC, each day’s daily rows start being picked, `5` unset.
- `RECS_HOUR`: the hour, in UTC, each day’s Recommended rows start being worked out, `4` unset.

Notifications on devices need no setting: the site makes its own key pair the first time someone turns them on, and keeps it with
the other keys, under `VAULT_KEY`.

The few names only the tests use are in [Working on it](dev/README.md#settings-only-the-tests-use).

## What Cloudflare provides

`DB` is the D1 database, and `ASSETS` the built site. Both are declared in `wrangler.jsonc` and need no values from you.

`wrangler.jsonc` also sets the compatibility flag `global_fetch_strictly_public`. Keep it: without it, the hub can’t reach a server
or a refresher that is another Worker on your own `workers.dev` subdomain.

Its schedule (`* * * * *`) wakes the Worker every minute. Leave it as it is. With `RUN_EVERY_MINUTE` unset, the background work runs
every fifth minute, and the wake-ups between only ask whether any app has failed lately, so a failing Home server is still moved
within minutes ([When a server fails](dev/failover.md)). A site still on the older schedule (`*/5 * * * *`) runs every five
minutes, whatever the setting.

---

Next: [Everything it does](features.md).
