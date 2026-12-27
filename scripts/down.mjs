// The hub's maintenance switch (worker/down.ts), turned on or off by whoever runs the hub, from their own computer:
//   node scripts/down.mjs https://<your site> on       the hub down for ten minutes (run it again to keep it down longer)
//   node scripts/down.mjs https://<your site> off      the hub up again
//   node scripts/down.mjs https://<your site>          whether it is down
// It asks for the manager's username and password (typed, never shown or kept). While the hub is down, apps are told to wait a moment
// and ask again, the site says "Back in a minute", and the background work does not start. A background run already under way when it
// goes on keeps going until it ends: wait until this says none is running before working on the database.
import {createInterface} from 'node:readline';

const [given = '', what = 'status'] = process.argv.slice(2), site = given.replace(/\/+$/, '');
if (!/^https?:\/\//.test(site) || !['on', 'off', 'status'].includes(what)) {console.error('Usage: node scripts/down.mjs https://<your site> [on|off]'); process.exit(2);}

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
  if (!answer.ok) {console.error(`${method} ${path}: ${answer.status} ${data?.message ?? text.slice(0, 200)}`); process.exit(1);}
  return data;
}

const username = await ask('Manager username: '), password = await ask('Password: ', true);
await call('POST', '/api/signin', {username, password});
const got = what === 'status' ? await call('GET', '/api/hub/down') : await call('POST', '/api/hub/down', {on: what === 'on'});
const time = at => new Date(at * 1000).toLocaleTimeString();
console.log(got.down ? `The hub is down until ${time(got.down)}, when it comes up by itself.` : 'The hub is up.');
if (got.down) console.log(got.running ? `A background run is still under way: it ends within ${got.running} s.` : 'No background run is under way.');
