# Working on it

For people working on AIOHub. Using it? See [the docs](../README.md).

This is the way in for anyone changing AIOHub: how to run and test it, where things are, and the rules that keep the code and
the docs in step.

## What to read, in order

1. [What AIOHub is for](../vision.md): the yardstick every change is held to.
2. [A week in one hub](story.md): the story the docs are written from, the same people on every page.
3. [Features, exactly](features.md): what each feature does, in the site’s own words.
4. [How Home is made](how-home-is-made.md): where each row’s titles come from, saved copies and stand-ins, in plain words.
5. [The source graph](graph.md): how rows are made from sources, and which steps are built.
6. [What happens, step by step](flows.md): each moment, from an app opening Home to a person’s history taken along.
7. [What every row is made of](rows.md): each Home row as a short formula.
8. [How the player apps behave](players.md): what each app was seen doing through the hub.
9. [When a server fails](failover.md): how streams and Home move to another server.
10. [Cost and capacity](limits.md): what one copy reads and writes, measured, and how many people it carries.
11. [What the hub has learned](learned.md): one entry per fact and decision, with its evidence.

## Running and testing

```sh
npm install
npm run dev          # the site alone, with made-up data at /?sample
npm run typecheck
npm test -- <path to a Chromium binary>
node scripts/shots.mjs   # the docs' pictures (docs/images), from the preview
```

`npm run dev` needs no account or keys: the preview runs on made-up data and saves nothing.

`npm test` builds the site and runs the four test parts side by side: the API tests (`api`), a browser walk-through
(`browser`), the AIOMetadata tests (`aiom`) and a check that the preview’s recorded answers still match the Worker
(`sample`). Each part gets its own Worker on your machine, with a fresh database, its own stand-in servers and its own
ports, so the parts cannot disturb each other. With the shipped test values (`tests/local.vars`) every outside address
points at a stand-in on your own machine. If you keep a `.dev.vars` of your own, the run uses that instead (any address
in it at `127.0.0.1:8798` is moved to each part’s own stand-ins). It needs a Chromium binary because the walk-through
drives one.

A full run takes about 4 minutes. `aiom` runs in four pieces side by side (`aiom` to `aiom4`) and takes the longest; `api`
takes under a minute, `browser` about 2.5 minutes and `sample` under 2. Each part prints its counts and any failures as it finishes. Its whole output is kept in
`/tmp/aiohub-test/<part>.log`, and its Worker’s in `<part>-dev.log` beside it. The full run is the one to pass before a
deploy.

One run goes at a time in a checkout; a second waits for the first. Before a part starts, anything left on its ports
from an earlier run is stopped. If another program holds one, the part moves to free ports and says so. A part that
failed only because its Worker went away or a port was in use runs once more, and says so. A failed assertion never
reruns. Two checkouts can run at once, each with its own `AIOHUB_PORT_OFFSET` and `AIOHUB_TEST_LOGS`.

While working on something, run only some of it:

```sh
sh tests/run.sh <chromium> [shots] --only aiom                      # one part
sh tests/run.sh --only api,aiom                                     # a few parts (no Chromium needed without browser)
sh tests/run.sh --only aiom "For you" "a finished watch"            # only the aiom tests whose names match
```

The patterns are `node --test-name-pattern` patterns, and a test runs if its name matches any of them. They apply to
`api` and `aiom`; `browser` and `sample` always run whole. Tests lean on the ones before them, so the few at the start
that set the hub up always run too (`SETUP_api` and `SETUP_aiom` in `tests/run.sh`). If a test also needs a later one,
name that one as well. Nora’s Trakt, for example, is connected in "back from Trakt".

The tests read and change each part’s database through `/api/__test/sql`. They wait for the Worker’s background work to
finish through `/api/__test/idle`, and set `DAILY_REQUESTS` for the tests that follow through `/api/__test/vars`. The
routes exist only in `tests/entry.ts`, the Worker the test run starts
(`wrangler dev tests/entry.ts`). `wrangler.jsonc` still points at `worker/index.ts`, so a deploy never carries them, and
they refuse to answer unless `TEST_WHERE` is on. They sit under `/api/` because only `/api/*` and `/h/*` reach the Worker
before the site’s files.

`tests/local.mjs` sends that SQL with curl from a file, not on curl’s standard input: on macOS, Node’s `execFileSync` with
an `input` over 8 KB now and then stops partway through the pipe and both sides wait for good. A statement not answered
within a minute fails, naming it.

Each part ends by asking its database how it would run every query the part’s Worker sent it (`tests/plans.mjs`, through
`/api/__test/plans`). A query that reads a whole growing table fails the part, naming the query and the table, and so does
one that reads every row of one hub of it (`SEARCH … USING INDEX … (hub=?)`: an index used by its hub alone). Give it a
narrower index in a new migration, or the narrower key it already has (a `+` before a time column, as `ORDER BY +updated`,
stops the database walking the hub’s rows in time order), or, when reading it all is right, add it to the check’s lists
with the reason. One such query on every page or every minute can use up the Free plan’s 5,000,000 rows read in a day
(learned:D-CO-3).

## The public site

The landing page, the preview and the docs have a site of their own, apart from any hub: plain files on a static host (Cloudflare
Pages), so a stranger looking costs no hub a request and learns no hub's address.

- `site/index.html`, `site/landing.css` and `site/base.css`: the landing page. Its colours and buttons are the hub's own, copied from
  `src/styles.css` into `base.css`, which the docs pages share; its pictures come from `docs/images`. It runs no script.
- `site/preview/index.html`: the preview. It is the same site as a hub's (`src/main.tsx`), with the pretend hub always on: a meta
  tag on the page turns it on, as `?sample` does on a hub (`src/data.ts`, `SAMPLE`). Everything the site would ask a hub is answered
  in the browser (`src/sample/fake.ts`). The one thing it reads from elsewhere is the avatar gallery, when someone opens a Picture
  sheet, as a hub's own page does.
- `scripts/site.mjs`: the docs, made from the same Markdown GitHub shows (`docs/*.md` at `/docs/<name>/`, the docs home at `/docs/`,
  `PRIVACY.md` at `/privacy/`). Heading ids come from `scripts/anchors.mjs`, as `tests/docs.mjs`'s do; `.md` links become the
  site's, and links to `dev/`, `vision.md` and the rest of the repo go to GitHub. Pictures are made WebP at build time (the repo
  keeps PNG), each with its size and lazy loading; one without alt text fails the build. The sidebar and the lasting `/go/<key>`
  addresses are `site/docs-map.mjs`; the search is Pagefind's, built with the site (`site/search.js` starts it). Last, every link in
  `site/dist` is followed, and one that leads nowhere fails the build. `tests/run.sh` runs it before the parts.

```sh
npm run dev:site              # the landing at /, the preview at /preview/ (the docs are made only by a build)
npm run build:site            # into site/dist, docs and search included
npm run deploy:site           # builds, then sends site/dist to the Pages project "aiohub"
npm run deploy:site:preview   # the same, to its preview branch "pilot"
```

Both deploys go through `scripts/pages-deploy.mjs`, which runs wrangler from a copy of `site/dist` outside the repo: in the repo,
wrangler would read the hub's own `wrangler.jsonc` and take the deploy for the hub's Worker.

`public/` goes along whole, as every hub has it: the preview shows its pictures (`/art`), and the host reads `_headers` (the same
content policy as a hub's site) and `_redirects`. The host reads those two only at the top of `site/dist`, so `scripts/site.mjs`
writes them there as the hub's own with the site's lines added: the `/go/` addresses, and for `/docs/*` and `/privacy/*` the same
content policy with `'wasm-unsafe-eval'`, which the search needs (a rule there adds to `/*`, so it takes `/*`'s policy off first).
A hub's own build is untouched by any of it. The first `deploy:site` asks to create the Pages project; its address is
`aiohub.pages.dev` when that name is free.

## What a running copy keeps

A running copy of the Worker serves many requests, and module-level maps keep things between them. Keep only answers that came
(a value, with when), never a promise: a promise belongs to the request that made it, and when that request is cut off (the Free
plan’s CPU or memory limit) it rejects in every other request, or never settles, and its own `.then` and `.finally` never run
(learned:L-CF-03). To share one call among requests that come together, keep it with when it began and wait for it through
`borrowed` (`worker/util.ts`), for a bounded time; when that fails, do the work in this request and keep yours. A note that
something is under way (a set of keys taken out in a `finally`) is a time it lapses at, not a flag. And what the hub adds to an
answer on its own account never fails the answer.

## What the hub has learned

[learned.md](learned.md) holds one entry per thing learned about the apps and services the hub talks to, and per decision
made on it, with its evidence, what it led to and where that code is.

- Before changing an area, read its entries (search for the area and for the files you will change).
- A comment or doc that rests on one of those facts cites it as `learned:<id>` rather than restating it.
- A change that adds to, contradicts or overturns an entry updates it, or marks it superseded, in the same commit.

`node tests/learned.mjs` checks that every cited id has an entry and every file an entry names exists; the `api` part runs it.

## Keeping it current

1. **Which page owns what.** What people experience: its topic page (in the map on [the docs home](../README.md)) and
   its line in [Everything AIOHub does](../features.md); a short answer in [Good to know](../good-to-know.md) when people ask it.
   Exact behaviour: [features.md](features.md) here. How it works: [flows.md](flows.md) and [rows.md](rows.md). Why:
   [learned.md](learned.md). What is kept: [PRIVACY.md](../../PRIVACY.md). A product page never quotes a timing that lives in the
   code, unless people feel it (45 minutes, 8 hours, 80%, three times a day). Each topic page ends with its exact rules here.
2. **Same change, same commit**, as learned.md already asks. A change people would notice updates its topic page, its line in
   the product’s features page, features.md here, PRIVACY.md if it keeps something new, and [CHANGELOG.md](../../CHANGELOG.md).
3. **A picture follows its page.** A change to a page that a picture shows runs `node scripts/shots.mjs` in the same change.

`node tests/learned.mjs` reads every page under `docs/`, so a `<!-- learned:<id> -->` comment on a product page is checked as any
other citation is.

`node tests/docs.mjs` checks the docs themselves, reading files only; the `api` part runs it too. It holds that every relative link
and `#anchor` resolves, as does every `docs/….md` path the code names; every picture a page uses is there, and every picture in
`docs/images` is used; the product pages have no em dash and never say “Smart”; the hosting company is named only where a setup
step or a legal statement needs it; the pages a member reads never speak of a person being paused (a player left paused is fine);
the “Who sees what” blocks in PRIVACY.md and first-day.md say the same words; every product page is linked from the docs
home; and no product page has a straight apostrophe. A page rewritten to the docs plan of 27 Dec (its `REWRITTEN` list) is held to
more: each bold span is a label a screen shows (a string in `src/` or `worker/`; a path of labels joined by → is checked label by
label), each message under What a message means is one the UI has, the retired words (picks, versions, players, streaming server,
profile circle, Netflix, every source) appear only inside bold or quotes, and every picture has alt text.

## Layout

| Path | What it is |
| --- | --- |
| `src/` | The site: React and hand-written CSS. |
| `site/` | The public site: its landing page and the preview, built as plain files (see [The public site](#the-public-site)). |
| `worker/` | The Worker: the site’s API, the sign-in front that player apps talk to, and the code that keeps AIOStreams and AIOMetadata matching. |
| `migrations/` | The database tables. New ones are only ever added. |
| `tests/` | The test parts, their stand-in servers, the check of learned.md (`learned.mjs`) and the check of the docs (`docs.mjs`). |
| `public/` | Pictures the site shows: poster backdrops and collection covers. |
| `setup.mjs` | The terminal setup script. |
| `scripts/default-home.mjs` | Prints the rows a new hub’s Home starts with. |
| `scripts/down.mjs` | Turns a hub’s maintenance switch on or off (below). |
| `scripts/site.mjs` | Makes the public site’s docs, search and host files (see [The public site](#the-public-site)). |
| `scripts/sleeve-pull.mjs` | Brings in a released version of AIO Sleeve (see [The sleeve](#the-sleeve)). |
| `docs/` | The product docs: for the people who run a hub and the people in one. |
| `docs/dev/` | These pages: for people working on AIOHub. |

## The maintenance switch

Some work on the database must not meet the hub's own writes: a change to many rows at once, say, or a restore. For that, whoever
runs the hub takes it down for a few minutes, and nobody loses anything meanwhile:

```sh
node scripts/down.mjs https://<your site> on     # down for ten minutes; run it again to keep it down longer
node scripts/down.mjs https://<your site>        # whether it is down, and whether a background run is still under way
node scripts/down.mjs https://<your site> off    # up again
```

It asks for the manager's username and password. While the hub is down, player apps get 503 with `Retry-After: 30` and "The hub is
updating. Back in a minute.", so do AIOMetadata's calls for rows and streams, the site shows "Back in a minute" and loads afresh once
the hub answers again, the background work does not start and failover leaves the hub alone. A background run already under way
keeps going until it ends: start the work once the script says none is running. The switch comes off by itself ten minutes after it
was last turned on, so one left on never keeps the hub down for good. How it works: `worker/down.ts`.

## The sleeve

AIO Sleeve, the look the AIOStreams apps wear on a hub, lives in its own repository, [aio-sleeve](https://github.com/miraclx/aio-sleeve),
with its design write-up and the daily check that says when an AIOStreams release breaks part of it. The hub builds in a pinned copy
of one released version: `worker/sleeve.css`, its sheet, whose first line names the version; `worker/sleeve.json`, its
`sleeve.json`, which lists the app settings the sleeve sets; and `worker/sleeve-settings.json`, its `settings.json`, the map of
what any sleeve may set, in the app's own words. Nothing is fetched while the hub runs.

To change the sleeve, change it in aio-sleeve and release a new version there. Then bring it in here and ship:

```sh
npm run sleeve:pull v1.1.0   # writes worker/sleeve.css, worker/sleeve.json and worker/sleeve-settings.json from that aio-sleeve tag, and says which version it replaced
npm test                     # then commit and deploy, as any change
```

All three come from the one tag. The pull refuses a tag with no `sleeve.json` or `settings.json`, one whose file names another
version, a map or a file the hub's reading refuses (`worker/sleevefile.ts`, the same reading a manager's address gets), and a
`sleeve.json` that sets anything off that tag's map. The hub keeps no list of settings of its own: to let a sleeve set another,
add it to `settings.json` in aio-sleeve, where the daily check holds its words to the app. A version to
try first is pinned from a working copy: `npm run sleeve:pull v1.1.0-rc.1 -- --from ../aio-sleeve` (learned:D-TV-5).

The sleeve's settings go out in everyone's document (`worker/appdefaults.ts`, everyoneDoc), with the hub's own two laid after
them, and under each person's own choice. learned:D-TV-7.

Every app on a hub that uses AIO Sleeve has the new version within about five minutes of the deploy: the sheet goes out with its
version and a tag made from its content. AIO Sleeve is every hub's default; each hub's manager can turn it off or use a sleeve
from an address instead (a `sleeve.json`'s, or a stylesheet's), under Hub, General, Sleeve (`worker/api.ts`, setSleeve).
learned:D-TV-3.

## Tables no longer used

Migrations only add, so a table nothing reads or writes any more stays in the database. Removing a hub still deletes its rows there,
and a backup leaves them out.

| Table | Migration | What it was |
| --- | --- | --- |
| `heard_fields` | 0022 | A week's record, to 9 Dec 2026, of the field names each player app sent in its playback reports and PlaybackInfo. |
| `id_moves` | 0119 | The plan of the move of ids made from names to codes, while it ran (26 Dec 2026, learned:D-PE-15). Emptied at its finish; its code was removed on 27 Dec 2026. |

## When a change alters what setups are sent

If a change alters what the hub writes to people’s AIOStreams or AIOMetadata setups without anyone’s saved settings
changing (a stream label template in `src/labels.json`, what `patch` writes in `worker/native.ts`), add one to
`SETUPS_VERSION` in `worker/native.ts`. Each hub then has its setups saved again once, by itself, after the update.

## Links to the author

The footer’s Sponsor link (`src/App.tsx`, shown to a signed-in manager only) and the two debrid "Get an account" referral
links (`signUp` in `src/data.ts`) are the author’s. In your own copy you can change or remove them.

## Settings only the tests use

None of these belong on a real site. Each is described where it is declared, in `worker/util.ts`.

| Name | What it is |
| --- | --- |
| `TEST_WHERE` | The one test switch. With it on, the Worker reads a request’s place and time from test headers and opens a few routes only the tests ask. |
| `NOTICE_VIA` | Sends the Home change call to a stand-in. Read only while `TEST_WHERE` is on. |
| `TMDB_API`, `TMDB_CHECK`, `MDBLIST_API`, `TRAKT_API`, `TRAKT_AUTH`, `FLIXPATROL_API` | Where the Worker reaches each service. The tests point them at stand-ins on your own machine. |
| `FORYOU_HOUR`, `RECS_HOUR` | The UTC hour from which the day’s For you picks and Recommended rows are worked out (5 and 4). The tests move them. |

If you keep a `.dev.vars` from before the server settings were renamed, delete it before running the tests, so the
run copies the current `tests/local.vars`.
