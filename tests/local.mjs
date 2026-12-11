// What the test parts share: where this part's Worker and stand-in servers listen, and its local database.
// tests/run.sh gives each part its own ports (AIOHUB_PORT, AIOHUB_STANDIN), so the parts can run side by side; on their own they
// use the ports they always had.
import {execFileSync} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// AIOHUB_TEST_SHIFT=<days>: the run as if made that many days later (a fraction of a day puts it at another hour; in whole seconds) (tests/entry.ts moves the Worker's clock and the database's with
// this one; the stand-ins here go by this one too). A test's own fixed times are not moved. Unset, nothing changes.
export const SHIFT = Math.round(Number(process.env.AIOHUB_TEST_SHIFT) * 86_400) * 1000 || 0;
if (SHIFT) {const Real = Date; globalThis.Date = class extends Real {constructor(...args) {if (args.length) super(...args); else super(Real.now() + SHIFT);} static now() {return Real.now() + SHIFT;}};}
export const PORT = Number(process.env.AIOHUB_PORT || 8799), STANDIN = Number(process.env.AIOHUB_STANDIN || 8798);
// The stand-ins' address, as the Worker is told it (tests/run.sh).
export const UP = `http://127.0.0.1:${STANDIN}`;
/* Runs SQL on this part's local database and waits for it: every statement in one batch, as `wrangler d1 execute` would, and
   each statement's rows back. It goes through the route only the test Worker has (tests/entry.ts), in a few milliseconds.
   The SQL reaches curl as a file, never on its standard input: on this macOS a synchronous child's input over a pipe now and then
   stops partway (Node's execFileSync, `input` over 8 KB: 11 runs in 1000 at 30 KB, measured 7 Dec with no Worker at all), curl
   waiting in read for the rest and Node for the pipe to drain, both for good; the request is never sent. That was the api part
   sitting in "a Home kept with folder pictures…", whose Homes are the largest SQL the tests send. From a file: none in 3000.
   An answer not there within `wait` seconds (a minute) fails, naming the request, instead of holding the part. */
const SQL_FILES = mkdtempSync(join(tmpdir(), 'aiohub-sql-'));
process.on('exit', () => rmSync(SQL_FILES, {recursive: true, force: true}));
let sent = 0;
export function query(command, {wait = 60, port = PORT} = {}) {
  const file = join(SQL_FILES, `${++sent}.sql`); writeFileSync(file, command);
  try {
    return JSON.parse(execFileSync('curl', ['-sS', '--fail-with-body', '--max-time', String(wait), '-H', 'content-type: text/plain', '--data-binary', `@${file}`, `http://127.0.0.1:${port}/api/__test/sql`],
      {encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['ignore', 'pipe', 'pipe'], timeout: (wait + 5) * 1000}));
  } catch (error) {
    // curl's own limit (exit 28), or curl itself held past it.
    if (error.status === 28 || error.code === 'ETIMEDOUT') throw new Error(`sql: no answer in ${wait} s to POST /api/__test/sql: ${command.replace(/\s+/g, ' ').slice(0, 200)}`);
    throw new Error(`sql: ${String(error.stdout || error.stderr || error.message).trim()}`);
  } finally {rmSync(file, {force: true});}
}
/* Waits for the work the Worker carries on with after its answers and cron runs (waitUntil) to be over, through the other route
   only the test Worker has: the moment a fixed pause would only guess at. Fails if it is still going after `most` ms. */
let clocksAgree = false;
export async function idle(most = 30_000) {
  const answer = await fetch(`http://127.0.0.1:${PORT}/api/__test/idle?most=${most}`);
  if (!answer.ok) throw new Error(`the Worker was still busy after ${most} ms`);
  const said = await answer.json();
  // Shifted, the three clocks must agree, or a green run proves nothing.
  if (SHIFT && !clocksAgree) {const [{at}] = query('SELECT unixepoch() AS at')[0].results; if (Math.abs(said.now - Date.now()) > 60_000 || Math.abs(at * 1000 - Date.now()) > 60_000) throw new Error(`clocks apart: ${said.now} ${at} ${Date.now()}`); clocksAgree = true;}
  return said.waited;
}
/* Waits out the last `most` seconds before midnight (UTC, by the run's clock, shifted or not), then a second or two: so a test that
   writes "today" (a date, a day's counts) and reads it back as the Worker counts it then never straddles two days. The api and aiom
   parts call it before every test, the browser part before each part of its run that does that. (learned:L-TS-01) */
export async function offMidnight(most = 120) {
  const left = 86400 - (Date.now() / 1000) % 86400;
  if (left < most) await new Promise(done => setTimeout(done, (left + 2) * 1000));
}
