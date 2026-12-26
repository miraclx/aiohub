# Moving ids made from names

People, circles and groups are known inside a hub by a six-character code that says nothing about them (learned:D-PE-15). Ids made
before that were slugs of the names they were added under. This page is how those are moved to codes, once: what moves, how the move
is run, how it was tried first on a copy, what happens to the old ids after, and how to undo it.

## What it does

Whoever runs the hub runs `node scripts/move-ids.mjs https://<the site>` and types the manager's username and password. The script
says how many people, groups and circles there are to move and starts once they type `move`. Then:

1. **The hub goes down** (`hubs.down`, migration 0119). Player apps get 503 with `Retry-After: 30` and "The hub is updating. Back in a minute."; the site shows
   "Back in a minute" ("The hub is updating. This page comes back by itself.") and loads afresh once the hub answers again; AIOMetadata's calls for rows and streams get the same 503; the background work does
   not take its lease; failover leaves the hub alone. The switch lapses by itself ten minutes after the last step, so a run stopped
   halfway never leaves the hub down for good.
2. **Work already under way finishes** (75 seconds), and the move takes the background work's lease and holds it to the end.
3. **One id at a time, one batch each** (worker/idmove.ts, `move`). The batch rewrites every column that holds the id, every value it
   sits inside, and every sealed value (opened with the old binding, sealed with the new one, opened again to check, all before the
   batch is sent). Its last statement fails the whole batch if anything of the old id is left. Each one is either moved whole or
   untouched; run the script again after anything goes wrong and it carries on with the next one not moved.
4. **The finish**: anything written under an old id while the hub went down is swept up, the setups are saved again (the AIOStreams
   variants are named by id), and the hub comes back up. The script prints how long each step took and can write the old and new ids
   with every table's rows before and after (`--report <file>`; old ids are made from names, so keep that file private).

A sealed value that does not open under its old binding (one already unreadable) stops its id; the script asks whether to carry it as
it is, which leaves it exactly as unreadable as it was. A column whose name looks like an id that the inventory does not know stops
the whole move before the hub goes down (`schemaGaps`): add it to the inventory first.

## The inventory

Whole ids, by column (`PERSON_COLUMNS`, `GROUP_COLUMNS`, `CIRCLE_COLUMNS`):

- A person: `people.id`, `sessions.person`, `devices.person`, `plays.person`, `quick.person`, `starts.person`, `rows_keys.person`,
  `trakt_outbox.person`, `rows_cache.person`, `drift.person`, `foryou.person`, `sittings.person`, `sync.person`, `sent.person`,
  `fetches.person`, `favs.person`, `hearts.person`, `person_passkeys.person`, `level.person`, `requests_people.person`,
  `watchlist_taps.person`, `drops.person`, `shared_lists.person`, `subtitles.person`, `kept.person`, `kept_people.person`,
  `server_history.person`, `pick_days.person`, `pushes.person`, `together.starter`, `together.lead_person`, `together_people.person`,
  `together_plays.person`, `together_plays.lead`, `clips.person`, `years.person`, `circles.owner`, `circle_members.person`,
  `circle_invites.person`, `circle_invites.by`, `circle_seen.person`, `person_pins.person`, `circle_managers.person`,
  `notes_sent.person`, `blocked.person`, `versions.person`, `passkey_challenges.owner`, `secrets.owner`.
- A circle: `circles.id`, `circle_members.circle`, `circle_managers.circle`, `circle_invites.circle`, `circle_links.circle`,
  `circle_gates.circle`, `circle_seen.circle`, `devices.circle`, `quick.circle`, and `secrets.owner` as
  `#circle:<id>`.
- A group: `groups.id`, `people.grp`, `secrets.owner` and `rows_cache.person` as `#g:<id>` (its setups and its kept previews), and
  `hubs.data` `$.order` (the groups in their order).

Ids inside values: the brakes in `attempts.key` (`mint:`, `quick:`, `circle-code:`, `circle-pin:<hub>:<circle>:<person>`), a person's
kept answers in `answers.id` (`<id>/...`), `ops.target` (`<id>` or `<id>@<host>`), the words of `notes_sent.key`, the first line of
`together.said`, `years.facts` (`$.together[].id`), and the keys of the hub's notifications kept (`rows_cache` `#hub` `needs`: `$.told`,
`$.last`, `$.members.told`, `$.members.last`, each key `<person> <need>`).

Sealed values, each moved to its new binding: `secrets.value` (`<hub>/<owner>/<kind>`), `pushes.value` (`<hub>/<person>/push/<session>`),
`server_history.body` (`<hub>/<person>/history`), `rows_cache.items` where sealed (`<hub>/<person>/<kind>`: a title's streams) and
`circles.shown` (`circle-pass:<hub>/<id>`); a group's secrets are under `<hub>/#g:<id>/<kind>`. A person's `streams` secret is moved with `variant` off, so their stream address goes through
the hub's own AIOStreams setup until the finish's sync gives AIOStreams their variant under the new id.

Never moved: the hub's own ids (`#hub`, `#site`, `#sync`), usernames (`people.login`, `circles.login`, the
`app:` and `site:` brakes are by username), and the stamps in `server_people.mark`.

What goes out: AIOMetadata setups go by their own uuid (a person's also by their name, a group's by nothing of its id), and the app
sign-ins by the person's `jf`, so neither changes. AIOStreams' variants are `hub-c-<id>`, and its personas (for someone without a setup
of their own) are by id: both are sent again under the new ids by the finish's sync. A circle's TV placeholder user is `circle-<id>`; a
TV reads it again when it signs in or goes back to its picker, and until then may show no picture for it.

## After: old ids are retired

Once moved, an old id finds nothing: no redirect, no alias, no lookup by it, and the hub keeps none. `id_moves` holds the run's plan
(each old id, its new one and the rows moved) only while the run goes, so a step cut short is taken again to the same new id; the
finish empties it. If something were still under an old id at the finish, the plan is kept so a `sweep` can take it up, and the next
finish empties it. The record of the run is the runner's report (`--report`, kept private) and the backup taken before it.

An address from before (`#/person/<old>`, `#/group/<old>`) is an address that is no one's, and the page says so; open the page again
from the site. A passkey made before the move still signs its person in: sign-in finds a passkey by its own id, and its person column
moved with them. Its user handle (what the phone filed it under) was made from the old id; a new one is made from the new id, so a
passkey removed on the site and added again on the same phone sits beside the old entry there instead of replacing it.

In memory: the move forgets this copy's apps' seats, its daily counts and the hub as it read it. Other running copies hold seats for 20
seconds and the hub for a minute; the hub being down for longer than both before the first move, and the sweep at the finish, cover them.

## The dry run

On a copy of the database, with this branch's Worker and the test vault key, so nothing is sent anywhere. An export of the live
database holds up every other query to it while it runs (apps and the site get errors meanwhile: seen 26 Dec, about 20 failed
requests over four exports), so take one copy only, by whoever runs the hub's say-so, and load that same file as many times as the dry
run needs; delete it once done, as it holds everyone's data.

```sh
npx wrangler d1 export <database> --remote --output <private folder>/prod.sql   # once, only with the go-ahead
npx wrangler d1 execute aiohub --local --persist-to <private folder>/d1 --command "SELECT 1"
sqlite3 <the D1 file under that folder> < <private folder>/prod.sql
# the hub's server addresses pointed at a closed local port, so nothing reaches a real server
sqlite3 <the D1 file> "UPDATE hubs SET data = json_remove(json_set(data, '$.hostUrl', 'http://127.0.0.1:9', '$.metaUrl', 'http://127.0.0.1:9'), '$.homesAlso', '$.streamsAlso')"
npx wrangler d1 migrations apply aiohub --local --persist-to <private folder>/d1
npx wrangler dev tests/entry.ts --local --port 8990 --persist-to <private folder>/d1 --var TEST_WHERE:1 \
  --var AIOSTREAMS_ORIGIN:http://127.0.0.1:9 --var AIOMETADATA_ORIGIN:http://127.0.0.1:9 --var MOMENTS:off --var SERVICES:off
node scripts/move-ids.mjs http://127.0.0.1:8990 --local <hub id> --carry --yes --report <private folder>/dry-run-report.json
```

`--carry` is needed only there: the copy's sealed values were sealed with the real key, which the test Worker does not have, so none
opens and each is moved as it is. That the re-sealing itself works is proven by the api part's test, with the test key, through the
same code (tests/api.test.mjs, "ids made from names move to codes once"). The copy is then compared with the database as it was:
rows per table, no old id in any column or JSON value, every person's devices, circles and group, and every circle's members, TVs and
owner.

## The real run

The owner runs it from the repo, with wrangler signed in to the account (and `CLOUDFLARE_ACCOUNT_ID` set if it has several):

```sh
node scripts/move-ids.mjs https://<the site> --backup <private folder> --pause --report <private file>
```

It asks for the manager's username and password, says what there is to move, and goes in this order:

1. **Switch on**: the hub goes down.
2. **Restore point**: the script reads the database's Time Travel bookmark into `<private folder>/restore-point.json` and the
   report. It holds nothing up.
3. **Backup**: one export into `<private folder>/pre-run.sql`, while the hub is down anyway (an export holds up the database's
   other queries while it runs). The folder is yours alone, and the file too. The script checks both and prints only "restore
   point kept · backup written (N MB)", never the bookmark, the account or the database. If either one fails, the hub comes back
   up and nothing moves.
4. **Move**: the drain, then one id a step.
5. **Check**: every id moved, how many rows and sealed values went with them, and the hub still down. The old and new ids are
   already in the report. The script waits for Enter.
6. **Switch off**: the finish sweeps, forgets the plan, saves the setups again and brings the hub up.

The switch lapses ten minutes after the last step. The script gives the restore point a minute and the export eight, so a slow
export stops (and the hub comes up) before then; the exports of 26 December took under a minute. Press Enter at the check within
9 minutes. If anything stops the run after it started moving, run the same command again without `--backup` or `--pause`: it
carries on with what is not moved yet.

## Undoing it

To undo the whole move (and anything written after it), to the bookmark in `<private folder>/restore-point.json`:

```sh
npx wrangler d1 time-travel restore <database> --bookmark=<the bookmark>
```

or to a moment just before the run (`--timestamp`, an RFC 3339 time or unix seconds). The backup from step 3 (`pre-run.sql`) is the copy kept beside it.

The old and new ids are in the script's report (the hub keeps none after the finish). The finish's sync will already have given AIOStreams the
variants under the new ids, so after a restore open the site once as the manager: opening it brings the apps in step (`POST /api/sync`,
src/App.tsx), which sends them again under the old ones. Until then, a person whose streams go through a variant of their own gets
none.
