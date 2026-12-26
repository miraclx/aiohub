// Moves a hub's ids made from names to short codes, once (worker/idmove.ts; docs/dev/idmove.md; learned:D-PE-15). Run by
// whoever runs the hub, from their own computer:
//   node scripts/move-ids.mjs https://<your site> --backup <private folder> --pause --report <private file>
// It asks for the manager's username and password (typed, never shown or kept), says what there is to move, and starts only once you
// type "move". The hub is down from then (apps told to wait, the site saying "back in a minute") until it is done, a few minutes;
// it lapses by itself ten minutes after the last step if this is stopped. Run it again to carry on: what moved stays moved.
// --report: the old and new ids with each table's rows before and after, written to that file (old ids are made from names: keep it private).
// The run goes switch on, restore point, backup, move, check, switch off:
// --backup <folder>: with the hub down and before anything moves, the database's Time Travel bookmark (`wrangler d1 time-travel info`)
//   is kept in <folder>/restore-point.json and in the report, and one export of it is written to <folder>/pre-run.sql (folder 700,
//   files 600). An export holds up the database's other queries while it runs, so it is taken only now. Either one failing switches
//   the hub back on and stops with nothing moved. Wrangler runs as you: signed in, CLOUDFLARE_ACCOUNT_ID set where you have several
//   accounts. --database <name>: the database (aiohub-next).
// --pause: without --backup, a wait for Enter once the hub is down, to take those by hand; and with or without it, once every id
//   moved, a wait with the hub still down for a check before the finish brings it up. Each wait within 9 minutes: the switch lapses
//   ten minutes after it was last set.
// The dry run (docs/dev/idmove.md) runs it against the local test Worker on a copy of the database, with no sign-in:
//   node scripts/move-ids.mjs http://127.0.0.1:<port> --local <hub id> [--carry] [--yes] [--report <file>]
import {spawn} from 'node:child_process';
import {chmodSync, closeSync, existsSync, mkdirSync, openSync, readSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const args = process.argv.slice(2), site = (args[0] ?? '').replace(/\/+$/, ''), flag = name => args.includes(name), value = name => (n => n >= 0 ? args[n + 1] : undefined)(args.indexOf(name));
if (!/^https?:\/\//.test(site)) {console.error('Usage: node scripts/move-ids.mjs https://<your site> --backup <private folder> --pause --report <private file>'); process.exit(2);}
const local = value('--local'), report = value('--report'), backup = value('--backup'), database = value('--database') ?? 'aiohub-next', sleep = seconds => new Promise(done => setTimeout(done, seconds * 1000));
if (backup && local) {console.error('--backup is for the real run: never with --local (it would read the real database).'); process.exit(2);}

/* Wrangler, as whoever runs this, from the repo (its config), its own output kept from the screen: it can name the account and the
   database. Stopped after `limit` (8 minutes for the export, well inside the switch's ten: the exports of 26 Dec took under a minute). */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
function wrangler(argv, limit) {
  return new Promise(done => {
    const child = spawn('npx', ['wrangler', ...argv], {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], env: process.env});
    let out = ''; child.stdout.on('data', chunk => {out += chunk;}); child.stderr.on('data', () => {});
    const timer = setTimeout(() => child.kill('SIGTERM'), limit);
    child.on('error', () => {clearTimeout(timer); done({ok: false, out, why: 'wrangler did not start'});});
    child.on('close', (code, signal) => {clearTimeout(timer); done({ok: code === 0 && !signal, out, why: signal ? 'it took too long' : `wrangler ended with ${code}`});});
  });
}
const bookmarkOf = out => {try {const got = JSON.parse(out.slice(out.indexOf('{'))); return typeof got?.bookmark === 'string' && got.bookmark.length > 10 ? got.bookmark : null;} catch {return null;}};
const restorePoint = async () => {const got = await wrangler(['d1', 'time-travel', 'info', database, '--json'], 60_000); return {bookmark: got.ok ? bookmarkOf(got.out) : null, why: got.ok ? 'no bookmark in its answer' : got.why};};
let restore = null;
/* The restore point and the backup, with the hub down. The size written, or why not. */
async function backUp() {
  const at = new Date().toISOString(), point = await restorePoint();
  if (!point.bookmark) return `the restore point could not be read (${point.why})`;
  restore = {database, bookmark: point.bookmark, at};
  writeFileSync(join(backup, 'restore-point.json'), `${JSON.stringify(restore, null, 1)}\n`, {mode: 0o600});
  const file = join(backup, 'pre-run.sql'), got = await wrangler(['d1', 'export', database, '--remote', '--output', file], 8 * 60_000);
  if (!got.ok) return `the backup could not be written (${got.why})`;
  if (!existsSync(file)) return 'the backup was not written';
  chmodSync(file, 0o600);
  const size = statSync(file).size, head = Buffer.alloc(65536), fd = openSync(file, 'r'), read = readSync(fd, head, 0, head.length, 0); closeSync(fd);
  if (!size || !/CREATE TABLE|INSERT INTO/.test(head.subarray(0, read).toString('utf8'))) return 'the backup does not hold the database';
  return size;
}

function ask(question, hidden = false) {
  return new Promise(done => {
    const line = createInterface({input: process.stdin, output: process.stdout, terminal: true});
    if (hidden) line._writeToOutput = text => {if (!text.includes(question)) return; line.output.write(text);};
    line.question(question, answer => {line.close(); if (hidden) process.stdout.write('\n'); done(answer);});
  });
}
let cookie = '';
async function call(method, path, body) {
  const headers = {origin: site, 'content-type': 'application/json', ...(cookie ? {cookie} : {})};
  const answer = await fetch(site + path, {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
  const set = answer.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
  const text = await answer.text(); let data = null; try {data = JSON.parse(text);} catch {/* a plain answer */}
  if (!answer.ok) throw new Error(`${method} ${path}: ${answer.status} ${data?.message ?? text.slice(0, 200)}`);
  return data;
}
// The route (worker/api.ts, idsAction), or with --local the test Worker's way to it (tests/entry.ts).
const ids = (method, body) => local ? call(method, method === 'GET' ? `/api/__test/idmove?hub=${encodeURIComponent(local)}` : '/api/__test/idmove', method === 'GET' ? undefined : {hub: local, ...body}) : call(method, '/api/hub/ids', body);

const began = Date.now(), seconds = () => Math.round((Date.now() - began) / 1000);
if (!local) {
  const username = await ask('Manager username: '), password = await ask('Password: ', true);
  await call('POST', '/api/signin', {username, password});
}
const now = await ids('GET');
if (now.gaps.length) {console.error(`The move does not know these columns yet, so nothing is moved: ${now.gaps.join(', ')}`); process.exit(1);}
const of = kind => now.toMove.filter(one => one.kind === kind).length, people = of('person'), groups = of('group'), circles = of('circle'), waiting = now.planned.filter(one => !one.moved).length;
const many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
console.log(`To move: ${many(people, 'person', 'people')}, ${many(groups, 'group', 'groups')} and ${many(circles, 'circle', 'circles')}${waiting ? `, and ${waiting} planned before and not moved yet` : ''}. Moved before: ${now.planned.filter(one => one.moved).length}.`);
// Every id moved, and the hub still down (a run stopped before its finish): it is finished now.
const finishing = !now.toMove.length && !waiting && !!now.down;
if (!now.toMove.length && !waiting && !finishing) {
  if (now.left.length) console.log(`Something was written under ${now.left.length} old ids since: sweeping it up.`), console.log(JSON.stringify((await ids('POST', {do: 'sweep'})).left));
  else console.log('Nothing to move.');
  process.exit(0);
}
if (!finishing && !flag('--yes') && (await ask('The hub goes down for a few minutes (apps told to wait). Type "move" to start: ')).trim() !== 'move') {console.log('Nothing done.'); process.exit(0);}
const pausing = flag('--pause'), write = (moves, swept, left) => {if (report) writeFileSync(report, JSON.stringify({at: new Date().toISOString(), seconds: seconds(), ...(restore ? {restore} : {}), moves, swept, left, timings}, null, 1), {mode: 0o600});};
if (!finishing && backup) {
  // Before the hub goes down: the folder is there and empty of a backup, and wrangler can read the restore point (nothing held up).
  mkdirSync(backup, {recursive: true, mode: 0o700}); chmodSync(backup, 0o700);
  if (existsSync(join(backup, 'pre-run.sql'))) {console.error(`A backup is in ${backup} already: give an empty folder (or, carrying on a run that stopped, leave --backup out). Nothing done.`); process.exit(1);}
  const point = await restorePoint();
  if (!point.bookmark) {console.error(`Wrangler could not read the database's restore point (${point.why}): is it signed in (npx wrangler whoami), with CLOUDFLARE_ACCOUNT_ID set if you have several accounts? Nothing done.`); process.exit(1);}
}
if (!finishing && (backup || pausing)) {
  await ids('POST', {do: 'on'});
  if (backup) {
    // Fail closed: either one not done, the hub goes back up and nothing moves.
    let got; try {got = await backUp();} catch (error) {got = `the backup stopped (${error.code ?? 'error'})`;}
    if (typeof got === 'string') {
      const up = await ids('POST', {do: 'off'}).then(() => true, () => false);
      console.error(`Stopped before moving anything: ${got}. ${up ? 'The hub is up again.' : 'The hub comes up by itself within ten minutes.'}`); process.exit(1);
    }
    console.log(`${seconds()} s: restore point kept · backup written (${Math.max(1, Math.round(got / 1048576))} MB)`);
  } else await ask(`${seconds()} s: the hub is down and nothing has moved. Note the restore point and take the backup now, then press Enter (within 9 minutes: the hub comes up by itself ten minutes after it went down). `);
}
const started = finishing ? {planned: [], drain: 0} : await ids('POST', {do: 'start'});
if (!finishing) console.log(`${seconds()} s: the hub is down; ${started.planned.length} ids planned; letting the work under way finish (${started.drain} s).`);
let carry = flag('--carry'), moved = 0, retries = 0, held = false, resealed = 0, carried = 0;
const timings = [];
for (;;) {
  const at = Date.now(), step = await ids('POST', {do: 'step', carry});
  if (step.wait) {
    // Past the drain and still waiting: a background run was under way when the hub went down, and it holds its lease until it ends.
    if (!held && !moved && seconds() > started.drain + 5) {held = true; console.log(`${seconds()} s: a background run was under way; waiting for it to end (4 minutes at most).`);}
    await sleep(Math.min(step.wait, 15)); continue;
  }
  if (step.done) break;
  if (step.retry) {
    if (++retries > 5) {console.error(`An id did not move after five tries (${step.why}). The hub stays down until it lapses; run this again, or turn it up: POST /api/hub/ids {"do": "off"}.`); process.exit(1);}
    console.log(`Something of one id changed while it moved; trying it again (${step.why}).`); await sleep(2); continue;
  }
  if (step.moved.stopped) {
    console.log(`${step.moved.kind} ${moved + 1}: stored values that do not open under the old id: ${step.moved.stopped.join(', ')}. They are unreadable already; carried, they stay as unreadable as they are.`);
    if (carry || (await ask('Carry them as they are and go on? (yes/no) ')).trim() !== 'yes') {await ids('POST', {do: 'off'}); console.log('Stopped; the hub is up again. Nothing of that one moved.'); process.exit(1);}
    carry = true; continue;
  }
  moved++; retries = 0; timings.push(Date.now() - at); resealed += step.moved.resealed; carried += step.moved.carried;
  console.log(`${seconds()} s: ${step.moved.kind} ${moved} moved (${many(Object.values(step.moved.counts).reduce((sum, [, after]) => sum + after, 0), 'row', 'rows')}, ${many(step.moved.resealed, 'sealed value', 'sealed values')}${step.moved.carried ? `, ${step.moved.carried} carried as they were` : ''}); ${step.left} to go.`);
}
if (pausing && !finishing) {
  // Every id moved, the hub still down: what moved, for the check (and in the report already, should the finish not come).
  const held = await ids('GET'); write(held.planned, [], held.left);
  const kinds = kind => held.planned.filter(one => one.kind === kind && one.moved).length, rows = held.planned.reduce((sum, one) => sum + Object.values(one.counts ?? {}).reduce((n, [, after]) => n + after, 0), 0);
  console.log(`${seconds()} s: check: ${held.planned.filter(one => one.moved).length} of ${held.planned.length} moved (${many(kinds('person'), 'person', 'people')}, ${many(kinds('group'), 'group', 'groups')}, ${many(kinds('circle'), 'circle', 'circles')}), ${rows === 1 ? '1 row' : `${rows.toLocaleString('en')} rows`}, ${many(resealed, 'sealed value', 'sealed values')} sealed again${carried ? `, ${carried} carried as they were` : ''}; ${held.left.length ? `STILL under an old id: ${JSON.stringify(held.left)}` : 'nothing is left under an old id'}. The hub is still down.${report ? ` The old and new ids: ${report}` : ''}`);
  await ask(held.left.length ? 'Something is left under an old id: the finish sweeps it up. Press Enter to finish and bring the hub up (within 9 minutes). ' : 'All in order. Press Enter to finish and bring the hub up (within 9 minutes). ');
}
const done = await ids('POST', {do: 'finish'});
console.log(`${seconds()} s: done. ${done.swept.length ? `Swept up what was written meanwhile under ${done.swept.length} old ids. ` : ''}${done.left.length ? `STILL under an old id: ${JSON.stringify(done.left)}` : 'Nothing is left under an old id.'} The hub is up.`);
console.log(`Steps took ${timings.length ? `${Math.min(...timings)} to ${Math.max(...timings)} ms, ${Math.round(timings.reduce((a, b) => a + b, 0) / timings.length)} ms on average` : 'nothing'}.`);
if (report) {write(done.planned, done.swept, done.left); console.log(`The old and new ids, with each table's rows: ${report}`);}
