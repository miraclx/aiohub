// Every query the app ran in a part, read by an index: at the end of the part, each distinct statement its Worker sent the database
// (worker/reads.ts, `ran`) is asked of the database itself for how it would run it (EXPLAIN QUERY PLAN, on the part's own database,
// every migration applied: tests/entry.ts, /api/__test/plans). A statement that would read the whole of a table that grows with use
// fails the part, naming the statement and the table: on 22 Dec 2026 a few such queries took the day's 5,000,000 rows read in an
// afternoon and the database stopped answering for two hours (learned:D-CO-3). So a new query is checked as soon as a test runs it.
// What counts as reading the whole table:
//   SCAN <table>                          every row of it, one by one.
//   SCAN <table> USING (COVERING) INDEX   every entry of one of its indexes: as many rows (an index walked for its order, or a count).
//   SEARCH <table> USING AUTOMATIC INDEX  an index the database builds for this one statement, from every row of the table.
// Fine: SEARCH by an index (its key or a range of it), a virtual table (json_each), a subquery's or a WITH's own rows, and a
// TEMP B-TREE (a sort of the rows already found). A table's plan is the same whatever the values: there are no statistics (no
// ANALYZE), so the database chooses by the schema alone, as it does on a fresh copy.
// The few that may read a whole table are below, each with why: SMALL (a table that stays small for a whole copy) and ALLOWED (one
// statement that reads a growing table whole on purpose).
// And every row of one hub, the 22 Dec case itself: `SEARCH <table> USING INDEX <index> (hub=?)`, an index used by its hub alone, so
// the database reads the hub's every row of the table (or walks them in the index's order until one fits the rest), however many it
// returns. That fails the part too, for a table that grows with use, unless the table keeps few rows a hub (HUB_SMALL) or the
// statement has its reason (HUB_WIDE). A new one gets a narrower index, in a new migration, or a narrower key in the query: often a
// `+` before a column (`ORDER BY +updated`, `max(+updated)`), so the database stops walking an index by time for its order and
// takes the key the rest of the statement gives (worker/trakt.ts, stopQuiet).
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {PORT, query} from './local.mjs';

// Tables that stay small however much a copy is used, so a whole read of one costs a few rows: about one row a hub, or one a person
// (the cron's one-person-a-run steps read everyone's to choose whom to serve next: worker/util.ts, oldestFirst).
export const SMALL = {
  hubs: 'one row a hub',
  d1_migrations: 'one row a migration (wrangler keeps it); read newest first, a row at a time',
  notices: 'one row a hub: where its Home changes are told',
  foryou_sync: 'one row a hub: its picks waiting to be sent',
  addon_checks: 'one row a stream source a hub added by its link, a handful a hub',
  groups: 'a few rows a hub',
  people: 'one row a person',
  foryou: 'one row a person: their picks',
  sync: 'one row a person: their Trakt sync',
  favs: 'one row a person',
  kept_people: 'one row a person, and one for the hub',
  level: 'a few rows a person: their setups being brought in step',
  shared_lists: 'a few rows a person: the lists shared with them',
};
// Statements that read a growing table whole on purpose: [the statement, the table, why]. Each is matched from its start.
export const ALLOWED = [
  [/^DELETE FROM quick WHERE expires < \?$/, 'quick', 'once a day (worker/forget.ts): Quick Connect codes live minutes, so it holds a day of them at most'],
  [/^DELETE FROM circle_gates WHERE expires < \?$/, 'circle_gates', 'once a day (worker/forget.ts): a circle sign-in in progress lives 30 minutes, so it holds a day of them at most'],
  [/^DELETE FROM clips WHERE at < \?$/, 'clips', 'once a day (worker/forget.ts): a clip is fresh 10 minutes, so it holds a day of them at most'],
  [/^DELETE FROM sessions WHERE expires < \?$/, 'sessions', 'once a day (worker/forget.ts): the sign-ins that ended'],
  [/^DELETE FROM answers WHERE at < \?1 - coalesce\(/, 'answers', "once a day (worker/forget.ts, source.ts pruned): each kind of answer by its own keep, worked out a row at a time, which no index can serve"],
  // (Once ever: worker/forget.ts, foldIds, then FOLDED in runs.)
  ...['plays', 'sittings', 'fetches', 'together_plays', 'trakt_outbox'].flatMap(table => [new RegExp(`^(UPDATE OR IGNORE|UPDATE) ${table} SET item = \\(CASE `), new RegExp(`^DELETE FROM ${table} WHERE item <> \\(CASE `)]
    .map(pattern => [pattern, table, 'once ever: every title kept under two forms of its id folded into one (worker/forget.ts, foldIds)'])),
  [/^UPDATE plays SET position = max\(plays\.position, o\.position\)/, 'plays', 'once ever, with the fold above: two plays of one title under two forms made one'],
  [/^DELETE FROM kept WHERE rowid IN \(SELECT rowid FROM \(SELECT rowid, sum\(size\) OVER \(ORDER BY used DESC/, 'kept', "the whole site's copies past KEPT_MB, the oldest first: its guard, on the sums kept as each copy is written (migrations/0082), lets it read the copies only once they are past (worker/kept.ts)"],
  [/^DELETE FROM trakt_outbox WHERE kind IN /, 'trakt_outbox', 'a queue: a call goes from it once Trakt takes it, so it holds only what waits'],
  [/^UPDATE trakt_outbox SET next = \?1 WHERE id IN \(SELECT /, 'trakt_outbox', 'a queue, as above: claiming a few calls before they are sent (worker/trakt.ts)'],
  [/^SELECT 1 FROM trakt_outbox LIMIT 1$/, 'trakt_outbox', 'one row at the most: whether anything waits'],
  // (Any table: '*'.)
  [/^\/\* idmove \*\/ /, '*', 'once ever: an id made from a first name moved to a code (worker/idmove.ts), each of its rows found in every table that holds it, some by a column no index serves'],
];
// The part's name and logs' folder, from where tests/run.sh keeps its Worker's output (AIOHUB_LOG: <logs>/<part>-dev.log).
const LOG = process.env.AIOHUB_LOG || '/tmp/aiohub-test/local-dev.log', PART = LOG.replace(/^.*\//, '').replace(/-dev\.log$/, '');
/* Each whole read in a plan: the name the plan uses, how (scan, index walk, automatic index), the index walked. */
export function wholeReads(plan) {
  return plan.flatMap(({detail}) => {
    let match = /^SCAN (\S+)(?: USING (?:COVERING )?INDEX (\S+))?/.exec(detail);
    if (match && !/VIRTUAL TABLE/.test(detail) && !/^\(|^CONSTANT$/.test(match[1])) return [{name: match[1], how: match[2] ? 'index walk' : 'scan', index: match[2], detail}];
    match = /^SEARCH (\S+) USING AUTOMATIC (?:COVERING |PARTIAL )*INDEX/.exec(detail);
    return match ? [{name: match[1], how: 'automatic index', detail}] : [];
  });
}
/* The tables a plan's name stands for in the statement: the table itself, or each table it is an alias of (`plays p`, `plays AS p`). */
export function tablesOf(name, sql, tables) {
  if (tables.has(name)) return [name];
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [...tables].filter(table => new RegExp(`\\b${table}\\s+(?:AS\\s+)?${escaped}\\b`, 'i').test(sql));
}
/* Each whole read of a growing table in the part's statements, as one line naming the table and the statement (its first 400 characters). */
export function wholeOf(statements, tables) {
  const found = new Set();
  for (const {sql, calls, most, plan, error} of statements) {
    if (error) {found.add(`no plan (${error}): ${sql.slice(0, 400)}`); continue;}
    for (const read of wholeReads(plan)) for (const table of tablesOf(read.name, sql, tables)) {
      if (SMALL[table] || ALLOWED.some(([pattern, allowed]) => (allowed === table || allowed === '*') && pattern.test(sql))) continue;
      found.add(`${table}: ${read.detail} (ran ${calls}, most rows read ${most}): ${sql.slice(0, 400)}`);
    }
  }
  return [...found];
}
/* Each read of every row of one hub in a plan: a SEARCH whose only key is the hub (the name the plan uses, the index: none for a
   table's own primary key without a rowid). */
export function hubReads(plan) {
  return plan.flatMap(({detail}) => {
    const match = /^SEARCH (\S+) USING (?:COVERING )?(?:INDEX (\S+)|(?:INTEGER )?PRIMARY KEY) \(hub=\?\)$/.exec(detail);
    return match ? [{name: match[1], index: match[2], detail}] : [];
  });
}
// Tables of which a hub keeps few rows however long it is used: a row or a few for each person, or each circle, or kept days, not
// months. Reading all of one hub's costs a few dozen rows. (The counts: prod's one hub on 26 Dec 2026, 17 people, 40 days old.)
export const HUB_SMALL = {
  devices: 'the apps signed in, at most 30 a person (worker/front.ts, MOST_DEVICES), the least lately seen let go: 61 rows',
  secrets: 'a few a person (their app password, keys, setups) and a few for the hub: 156 rows',
  server_history: 'one row a person: their own server\'s history kept to make their setup again: 17 rows',
  drift: 'one row a person: their last daily check: 2 rows',
  years: 'one row a person a year: 17 rows',
  trakt_outbox: 'a queue: a call goes from it once Trakt takes it, so it holds only what waits: 0 rows',
  stream_counts: 'one row a day, 14 days kept (worker/servers.ts, STREAMS_KEEP): 15 rows',
  server_trouble: 'a server\'s spans of trouble, 3 days kept (worker/servers.ts, KEEP_SPANS): 7 rows',
  circles: 'a few a hub: 4 rows',
  circle_members: 'a row for each person in each circle: 14 rows',
  circle_managers: 'a row for each manager of each circle: 3 rows',
  circle_invites: 'the invites not yet taken: 0 rows',
  circle_links: 'a circle\'s sign-in links: 4 rows',
  circle_gates: 'a TV\'s sign-in to a circle in progress, 30 minutes, the ended ones gone once a day (worker/forget.ts): 57 rows',
  circle_seen: 'one row a person a circle TV: 0 rows',
  person_pins: 'one row a person with a PIN: 3 rows',
  person_passkeys: 'a few a person: 7 rows',
  pushes: 'one row a browser with notifications on: 7 rows',
  id_moves: 'the plan of an id move (worker/idmove.ts) while it runs, emptied at its finish: a row an id from before, 27 on prod',
};
// Statements that read every row of one hub on purpose, of a table that grows with use: [the statement, its table ('*' for any),
// why]. Each is matched from its start.
export const HUB_WIDE = [
  [/^DELETE FROM \w+ WHERE hub = \?( OR account = \?)?$/, '*', 'removing a hub: every row of it goes, once'],
  [/^DELETE FROM \w+ WHERE hub = \? AND person = \?$/, '*', 'removing someone from the hub: every row of theirs goes, once; a table with no index by person reads the hub\'s'],
  [/^SELECT rowid AS _at, .* FROM \w+ WHERE hub = \?1 AND rowid > \?2 /, '*', "a backup, which the manager asks for by hand (worker/backup.ts, backupPage): every row of the hub by design, 1,000 a page (each page reads them again for their order: prod's largest, sent, 5,124 rows, about 31,000 a backup)"],
  [/^SELECT \(SELECT count\(\*\) FROM groups WHERE hub = \?1\) AS groups, /, 'plays', 'once a restore (worker/api.ts): how many plays it brought in'],
  ...['sittings', 'fetches', 'watchlist_taps'].map(table => [/^SELECT max\(at\) AS older, \(SELECT min\(at\) FROM \( SELECT min\(updated\) AS at FROM sittings WHERE hub = \?1 UNION ALL /, table,
    "Activity's earliest of the whole hub's (worker/api.ts): min() by an index in time order reads its first entry alone (the downloads' by the one of titled ones)"]),
  [/^SELECT json_extract\(e\.value, '\$\.a'\) AS a, count\(DISTINCT v\.item\) AS n FROM versions v, json_each\(v\.items, '\$\.v'\) e WHERE v\.hub = \?1 AND v\.at > \?2 /, 'versions',
    "Sources' counts (worker/found.ts), when whoever runs the hub opens Hub → Sources: versions are kept 30 days (VERSIONS_KEEP), so the hub's rows are the window it counts: 5 rows on prod"],
  [/^DELETE FROM pick_days WHERE hub IN \(SELECT id FROM hubs\) AND day < \?$/, 'pick_days', "once a day (worker/forget.ts): each hub's days of picks past 60, a row a person a day: 234 rows"],
  [/^DELETE FROM together_plays WHERE hub IN \(SELECT id FROM hubs\) AND started < \?$/, 'together_plays', "once a day (worker/forget.ts): each hub's plays together past 180 days: 38 rows"],
  [/^DELETE FROM together_people WHERE hub IN \(SELECT id FROM hubs\) AND invited < \?$/, 'together_people', "with the one above: each hub's sessions' people past 180 days: 26 rows"],
  [/^SELECT f\.person, f\.device, \(SELECT max\(s\.updated\) FROM sittings s /, 'sittings', "an app that stopped reporting (worker/api.ts, silentQuery): its last report is looked for only for an app with plays it did not report on 3 days of the week, the hub's sittings newest first back to that device's last one; by the person's own sittings it would read every one of theirs each time (tests/api.test.mjs holds it under 80 rows for someone with hundreds)"],
  [/^\/\* idmove \*\/ /, '*', "once a run, by whoever runs the hub with the hub down (worker/idmove.ts): an id made from a name moved to a code, each of its rows found in every table that holds it"],
  [/^SELECT o\.person AS id, count\(DISTINCT m\.together\) AS times FROM together_plays m /, 'together_people', "a year in review, once a person a year (worker/year.ts): whom they watched with most"],
];
/* Each read of every row of one hub of a growing table that has no reason here (HUB_SMALL, HUB_WIDE), as one line as wholeOf's. The
   table is the index's, where the plan names one (a name like `c` can be an alias of two tables in one statement). */
export function hubWideOf(statements, tables, indexes = new Map()) {
  const found = new Set();
  for (const {sql, calls, most, plan} of statements) for (const read of hubReads(plan ?? [])) {
    for (const table of indexes.has(read.index) ? [indexes.get(read.index)] : tablesOf(read.name, sql, tables)) {
      if (SMALL[table] || HUB_SMALL[table] || HUB_WIDE.some(([pattern, allowed]) => (allowed === '*' || allowed === table) && pattern.test(sql))) continue;
      found.add(`${table}: ${read.detail} (ran ${calls}, most rows read ${most}): ${sql.slice(0, 400)}`);
    }
  }
  return [...found];
}
/* The check, at the end of a part (node:test's `after`, or the browser part's last step). */
export async function indexed() {
  const statements = await (await fetch(`http://127.0.0.1:${PORT}/api/__test/plans`)).json();
  const schema = query("SELECT type, name, tbl_name FROM sqlite_master WHERE type IN ('table', 'index')")[0].results;
  const tables = new Set(schema.filter(row => row.type === 'table').map(row => row.name)), indexes = new Map(schema.filter(row => row.type === 'index').map(row => [row.name, row.tbl_name]));
  try {writeFileSync(LOG.replace(/-dev\.log$/, '-plans.json'), JSON.stringify(statements, null, 1));} catch {/* the logs' folder is not needed for the check */}
  const found = wholeOf(statements, tables), hubWide = hubWideOf(statements, tables, indexes);
  assert.deepEqual([...found, ...hubWide], [], [
    found.length && `${PART}: ${found.length} whole reads of a table that grows with use, in the ${statements.length} queries it ran (tests/plans.mjs: each needs an index, in a new migration, or a reason in SMALL or ALLOWED):\n${found.join('\n')}`,
    hubWide.length && `${PART}: ${hubWide.length} reads of every row of one hub, of a table that grows with use, in the ${statements.length} queries it ran (tests/plans.mjs: each needs a narrower index, in a new migration, or a narrower key in the query, or a reason in HUB_SMALL or HUB_WIDE):\n${hubWide.join('\n')}`,
  ].filter(Boolean).join('\n'));
}
