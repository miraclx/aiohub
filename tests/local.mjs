// What the test parts share: where this part's Worker and stand-in servers listen, and its local database.
// tests/run.sh gives each part its own ports (AIOHUB_PORT, AIOHUB_STANDIN), so the parts can run side by side; on their own they
// use the ports they always had.
import {execFileSync} from 'node:child_process';
// AIOHUB_TEST_SHIFT=<days>: the run as if made that many days later (tests/entry.ts moves the Worker's clock and the database's with
// this one; the stand-ins here go by this one too). A test's own fixed times are not moved. Unset, nothing changes.
export const SHIFT = Number(process.env.AIOHUB_TEST_SHIFT) * 86_400_000 || 0;
if (SHIFT) {const Real = Date; globalThis.Date = class extends Real {constructor(...args) {if (args.length) super(...args); else super(Real.now() + SHIFT);} static now() {return Real.now() + SHIFT;}};}
export const PORT = Number(process.env.AIOHUB_PORT || 8799), STANDIN = Number(process.env.AIOHUB_STANDIN || 8798);
// The stand-ins' address, as the Worker is told it (tests/run.sh).
export const UP = `http://127.0.0.1:${STANDIN}`;
/* Runs SQL on this part's local database and waits for it: every statement in one batch, as `wrangler d1 execute` would, and
   each statement's rows back. It goes through the route only the test Worker has (tests/entry.ts), in a few milliseconds. */
export function query(command) {
  try {
    return JSON.parse(execFileSync('curl', ['-sS', '--fail-with-body', '-H', 'content-type: text/plain', '--data-binary', '@-', `http://127.0.0.1:${PORT}/api/__test/sql`],
      {input: command, encoding: 'utf8', maxBuffer: 256 << 20, stdio: ['pipe', 'pipe', 'pipe']}));
  } catch (error) {throw new Error(`sql: ${String(error.stdout || error.stderr || error.message).trim()}`);}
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
