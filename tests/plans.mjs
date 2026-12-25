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
// ANALYZE), so the database chooses by the schema alone, as it does on a fresh copy. A SEARCH by an index's hub alone (every row of
// one hub: the 22 Dec case) passes here; the tests that count what a page read (worker/reads.ts, `log`) are what hold those.
// The few that may read a whole table are below, each with why: SMALL (a table that stays small for a whole copy) and ALLOWED (one
// statement that reads a growing table whole on purpose).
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
  [/^DELETE FROM quick WHERE expires < \?$/, 'quick', 'Quick Connect codes live minutes, and this, before each new one is written, leaves only the live ones'],
  [/^DELETE FROM circle_gates WHERE expires < \?$/, 'circle_gates', 'a circle sign-in in progress lives 30 minutes, and this, before each new one is written, leaves only the live ones'],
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
      if (SMALL[table] || ALLOWED.some(([pattern, allowed]) => allowed === table && pattern.test(sql))) continue;
      found.add(`${table}: ${read.detail} (ran ${calls}, most rows read ${most}): ${sql.slice(0, 400)}`);
    }
  }
  return [...found];
}
/* The check, at the end of a part (node:test's `after`, or the browser part's last step). */
export async function indexed() {
  const statements = await (await fetch(`http://127.0.0.1:${PORT}/api/__test/plans`)).json();
  const tables = new Set(query("SELECT name FROM sqlite_master WHERE type = 'table'")[0].results.map(row => row.name));
  try {writeFileSync(LOG.replace(/-dev\.log$/, '-plans.json'), JSON.stringify(statements, null, 1));} catch {/* the logs' folder is not needed for the check */}
  const found = wholeOf(statements, tables);
  assert.deepEqual(found, [], `${PART}: ${found.length} whole reads of a table that grows with use, in the ${statements.length} queries it ran (tests/plans.mjs: each needs an index, in a new migration, or a reason in SMALL or ALLOWED):\n${found.join('\n')}`);
}
