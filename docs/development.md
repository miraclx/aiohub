# Working on it

```sh
npm install
npm run dev          # the site alone, with made-up data at /?sample
npm run typecheck
npm test -- <path to a Chromium binary>
node scripts/shots.mjs   # the docs' pictures (docs/images), from the preview
```

`npm run dev` needs no account or keys: the preview runs on made-up data and saves nothing.

`npm test` builds the site and runs the four test parts side by side: the API tests (`api`), a browser walk-through
(`browser`), the AIOMetadata tests (`aiom`) and a check that the preview's recorded answers still match the Worker
(`sample`). Each part gets its own Worker on your machine, with a fresh database, its own stand-in servers and its own
ports, so the parts cannot disturb each other. With the shipped test values (`tests/local.vars`) every outside address
points at a stand-in on your own machine. If you keep a `.dev.vars` of your own, the run uses that instead (any address
in it at `127.0.0.1:8798` is moved to each part's own stand-ins). It needs a Chromium binary because the walk-through
drives one.

A full run takes about 4 minutes. `aiom` runs in four pieces side by side (`aiom` to `aiom4`) and takes the longest; `api`
takes under a minute, `browser` about 2.5 minutes and `sample` under 2. Each part prints its counts and any failures as it finishes. Its whole output is kept in
`/tmp/aiohub-test/<part>.log`, and its Worker's in `<part>-dev.log` beside it. The full run is the one to pass before a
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
name that one as well. Ada's Trakt, for example, is connected in "back from Trakt".

The tests read and change each part's database through `/api/__test/sql`. They wait for the Worker's background work to
finish through `/api/__test/idle`, and set `DAILY_REQUESTS` for the tests that follow through `/api/__test/vars`. The
routes exist only in `tests/entry.ts`, the Worker the test run starts
(`wrangler dev tests/entry.ts`). `wrangler.jsonc` still points at `worker/index.ts`, so a deploy never carries them, and
they refuse to answer unless `TEST_WHERE` is on. They sit under `/api/` because only `/api/*` and `/h/*` reach the Worker
before the site's files.

`tests/local.mjs` sends that SQL with curl from a file, not on curl's standard input: on macOS, Node's `execFileSync` with
an `input` over 8 KB now and then stops partway through the pipe and both sides wait for good. A statement not answered
within a minute fails, naming it.

## What a running copy keeps

A running copy of the Worker serves many requests, and module-level maps keep things between them. Keep only answers that came
(a value, with when), never a promise: a promise belongs to the request that made it, and when that request is cut off (the Free
plan's CPU or memory limit) it rejects in every other request, or never settles, and its own `.then` and `.finally` never run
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

## Layout

| Path | What it is |
| --- | --- |
| `src/` | The site: React and hand-written CSS. |
| `worker/` | The Worker: the site's API, the sign-in front that player apps talk to, and the code that keeps AIOStreams and AIOMetadata matching. |
| `migrations/` | The database tables. New ones are only ever added. |
| `tests/` | The test parts, their stand-in servers, and the check of learned.md (`learned.mjs`). |
| `public/` | Pictures the site shows: poster backdrops and collection covers. |
| `setup.mjs` | The terminal setup script. |
| `scripts/default-home.mjs` | Prints the rows a new hub's Home starts with. |

## When a change alters what setups are sent

If a change alters what the hub writes to people's AIOStreams or AIOMetadata setups without anyone's saved settings
changing (a stream label template in `src/labels.json`, what `patch` writes in `worker/native.ts`), add one to
`SETUPS_VERSION` in `worker/native.ts`. Each hub then has its setups saved again once, by itself, after the update.

## Links to the author

The footer's Sponsor link (`src/App.tsx`, shown to a signed-in manager only) and the two debrid "Get an account" referral
links (`signUp` in `src/data.ts`) are the author's. In your own copy you can change or remove them.

## Settings only the tests use

None of these belong on a real site. Each is described where it is declared, in `worker/util.ts`.

| Name | What it is |
| --- | --- |
| `TEST_WHERE` | The one test switch. With it on, the Worker reads a request's place and time from test headers and opens a few routes only the tests ask. |
| `NOTICE_VIA` | Sends the Home change call to a stand-in. Read only while `TEST_WHERE` is on. |
| `TMDB_API`, `TMDB_CHECK`, `MDBLIST_API`, `TRAKT_API`, `TRAKT_AUTH`, `FLIXPATROL_API` | Where the Worker reaches each service. The tests point them at stand-ins on your own machine. |
| `FORYOU_HOUR`, `RECS_HOUR` | The UTC hour from which the day's For you picks and Recommended rows are worked out (5 and 4). The tests move them. |

If you keep a `.dev.vars` from before the server settings were renamed, delete it before running the tests, so the
run copies the current `tests/local.vars`.
