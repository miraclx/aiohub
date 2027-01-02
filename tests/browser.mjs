// Drives the real site in a browser against `wrangler dev` with a throwaway local database: create the account, set up, invite, join.
// Usage: node tests/browser.mjs <chromium path> [screenshot dir]
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import http from 'node:http';
import {PORT, SHIFT, STANDIN, UP, offMidnight, query} from './local.mjs';
import {indexed} from './plans.mjs';
import {createECDH, createHash, randomBytes} from 'node:crypto';
import {mkdirSync, readFileSync, readdirSync} from 'node:fs';
import {registerHooks} from 'node:module';
// A stand-in answer for a request the page gave up on (a reload, or the stand-in taken away mid-request) has nowhere to go: not a failure.
process.on('unhandledRejection', error => {if (!/Route is already handled/.test(String(error?.message))) throw error;});
const BASE = process.env.BASE ?? `http://localhost:${PORT}`, shots = process.argv[3];
const browser = await chromium.launch({executablePath: process.argv[2]}), errors = [];
/* A browser context on the run's clock: shifted with the Worker's and the tests' (AIOHUB_TEST_SHIFT, tests/local.mjs), so a page says
   what the tests work out for the same moment. Unshifted, as it is. (A page that installs a clock of its own goes by that.) */
const newContext = async options => {const context = await browser.newContext(options);
  if (SHIFT) await context.addInitScript(shift => {const Real = Date; globalThis.Date = class extends Real {constructor(...args) {if (args.length) super(...args); else super(Real.now() + shift);} static now() {return Real.now() + shift;}};}, SHIFT);
  return context;};
// A notification shown now, as its service worker's tests date it: 0, as the device dates it; on a shifted run the run's clock, as a
// service worker keeps the device's clock (newContext shifts pages only).
const shownNow = () => SHIFT ? Date.now() : 0;
const open = async () => {const context = await newContext({viewport: {width: 390, height: 844}, colorScheme: 'dark'}), page = await context.newPage(); page.on('pageerror', error => errors.push(error.message)); return page;};
const shot = async (page, name) => {if (shots) await page.screenshot({path: `${shots}/real-${name}.png`, fullPage: true});};
const toast = page => page.locator('.toast span');
/* Waits for the focus to come back where a check says it goes once something closes: to the element `to` (a locator), or to the one
   whose text is `to`. The page moves it in an effect, after what closed is drawn gone, so a look taken at once can come between the
   two on a loaded machine (focus still on the page's body: failed so 4 times, 27 to 30 Dec). `said` names the check that failed. */
const focusOn = async (page, to, said) => {
  if (typeof to !== 'string') page = to.page();
  try {await (typeof to === 'string' ? page.waitForFunction(text => document.activeElement?.textContent === text, to) : page.waitForFunction(node => node === document.activeElement, await to.elementHandle()));}
  catch (error) {assert.fail(`${said} (focus on: ${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))}; ${error.message.split('\n')[0]})`);}
};
/* Drags by its grip a row of a list to just under the top of `to`, as a person would: the grip pressed where it is once the list holds
   still (rows still drawing their pictures move under a pointer aimed at where the grip was), the drag seen begun (the row marked
   `dragging`) before the pointer moves, and let go only once the page has drawn the pointer's last place (dnd-kit sorts the list on the
   frames after a move: let go before one, on a loaded machine, the row stays where it was and nothing is saved; browser, Order saved,
   30 Dec). */
const dragTo = async (page, grip, to) => {
  let from = await grip.boundingBox();
  for (let n = 0; n < 40; n++) {await page.waitForTimeout(50); const now = await grip.boundingBox(); if (now.x === from.x && now.y === from.y) break; from = now;}
  const target = await to.boundingBox(), x = from.x + from.width / 2, frames = () => page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.mouse.move(x, from.y + from.height / 2); await page.mouse.down(); await page.locator('li.dragging').first().waitFor({state: 'attached'});
  for (let step = 1; step <= 12; step++) {await page.mouse.move(x, from.y + (target.y + 4 - from.y) * step / 12); await page.waitForTimeout(30);}
  await frames(); await page.mouse.up();
};
/* What the page puts on the clipboard, from now until it is next loaded: a stand-in for the clipboard that keeps each value written
   (`copiedOn`), read back with `copied`. The page's own Copy buttons write through navigator.clipboard as on any device. */
const copiedOn = page => page.evaluate(() => {const seen = []; window.copiedSeen = seen; Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {writeText: async text => {seen.push(text);}}});});
const copied = page => page.evaluate(() => window.copiedSeen);
/* A row of sign-in details (`.creds`) by its label, and each value in some details as it shows: a value someone types by hand is never cut
   off (learned:D-UI-2): no wider than its box, and never set to end in an ellipsis. `long`: the server address is first made as long as
   a real hub's (a workers.dev address), as the test's own is short enough to fit anywhere. */
const credRow = (scope, label) => scope.locator(`.creds > div:has(> dt:text-is("${label}"))`);
const credsShown = (scope, long) => scope.locator('.creds').first().evaluate((creds, long) => [...creds.querySelectorAll(':scope > div')].map(row => {
  const code = row.querySelector('dd code'), style = getComputedStyle(code), card = creds.getBoundingClientRect();
  const was = code.firstChild?.nodeValue ?? '', text = document.createRange();
  // A long address, as the page's Address splits one (src/pages.tsx): pieces that never break inside, with a break allowed between. Put
  // in place within the page's own pieces (scheme, host, path), and taken out again after, so the page's nodes stay its own.
  const pieces = [...code.querySelectorAll(':scope > span')], kept = pieces.map(piece => piece.firstChild.nodeValue), added = [];
  if (long && row.querySelector('dt').textContent === 'Server') {
    if (pieces.length) {
      pieces[0].firstChild.nodeValue = 'https://'; const host = pieces[1]; host.firstChild.nodeValue = 'aiohub'; host.style.whiteSpace = 'normal';
      for (const part of ['.someone-of-many', '.workers', '.dev']) {const gap = document.createElement('wbr'), piece = document.createElement('span'); piece.textContent = part; piece.style.whiteSpace = 'nowrap'; host.append(gap, piece); added.push(gap, piece);}
    } else code.firstChild.nodeValue = `https://aiohub.someone-of-many.workers.dev/h/${was.split('/h/')[1]}`;
  }
  text.selectNodeContents(code); const shown = text.getBoundingClientRect(), said = code.textContent;
  const seen = {label: row.querySelector('dt').textContent, text: said, whole: code.scrollWidth <= code.clientWidth && shown.right <= card.right + 0.5 && [...code.querySelectorAll('span')].every(piece => piece.querySelector('span') || piece.getClientRects().length === 1), cut: style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap'};
  for (const node of added) node.remove(); pieces.forEach((piece, n) => {piece.firstChild.nodeValue = kept[n]; piece.style.whiteSpace = '';});
  if (!pieces.length && code.firstChild) code.firstChild.nodeValue = was;
  return seen;
}), long);
// A part of a page as it looks, for a screenshot, with no message over it.
const quietShot = async (page, part, name) => {if (!shots) return; const quiet = await page.addStyleTag({content: '.toast { visibility: hidden !important; }'}); await part.screenshot({path: `${shots}/${name}.png`}); await quiet.evaluate(tag => tag.remove());};
const allShown = (rows, where) => {for (const row of rows) assert.ok(row.whole && !row.cut, `${where}: ${row.label} is shown whole (${JSON.stringify(row)})`);};
/* A Home as the hub reads it, put together from each level's changes (src/data.ts; learned:D-HM-1): the hub's, a group's or a person's
   whole, as a copy kept before 13 Dec 2026 held it; null for a group or person that changes nothing of the Home above. `hub`: the state's
   hub as the page has it. */
const data = await (async () => {const hooks = registerHooks({load: (url, context, next) => url.endsWith('.json') ? {format: 'module', source: `export default ${readFileSync(new URL(url), 'utf8')}`, shortCircuit: true} : next(url, context)}); try {return await import('../src/data.ts');} finally {hooks.deregister();}})();
/* Each device's icon (src/data.ts, deviceKind) on the app and device names the hub sees (docs/dev/players.md; the sign-ins on a hub:
   AIOStreams' own apps on a circle's login, and the players people use), so the matching is tried where it matters. */
for (const [app, name, kind] of [
  ['AIOStreams Android TV', 'SHIELD', 'tv'], ['AIOStreams Android TV', 'Living room', 'tv'], ['AIOStreams Android', 'Pixel 8', 'phone'], ['AIOStreams Desktop', 'DESKTOP-4F2K', 'laptop'], ['AIOStreams Web', 'Chrome', 'browser'],
  ['Jellyfin Android TV', 'Chromecast', 'tv'], ['Jellyfin for Fire TV', 'Fire TV Stick', 'tv'], ['Plezy for Android TV', 'BRAVIA', 'tv'], ['Odin', 'Apple TV', 'tv'], ['Swiftfin', 'Apple TV', 'tv'], ['Jellyfin Roku', 'Roku Express', 'tv'], ['Strand', 'Living room TV', 'tv'],
  ['Streamyfin', 'Nora’s iPhone', 'phone'], ['Strand', 'iPhone', 'phone'], ['Jellyfin for Android', 'Galaxy S24', 'phone'], ['Findroid', 'Android', 'phone'],
  ['Swiftfin', 'Nora’s iPad', 'tablet'], ['Nuvio', 'Theo’s tablet', 'tablet'],
  ['Jellyfin Web', 'Firefox', 'browser'], ['Jellyfin Web', 'Safari', 'browser'], ['Jellyfin Web', 'Edge', 'browser'], ['Nuvio Web', 'Chrome', 'browser'],
  ['Jellyfin Media Player', 'Steam Deck', 'laptop'], ['Jellyfin Media Player', 'MacBook Air', 'laptop'], ['Infuse', 'Mac', 'laptop'],
  ['Nuvio', 'Nuvio', 'screen'], ['Infuse', 'Holiday flat', 'screen'], ['Player app', 'A device', 'screen'],
]) assert.equal(data.deviceKind(app, name), kind, `${app} on ${name}`);
const homeIn = (hub, who) => {
  if (!who) return data.hubHome(hub);
  if (!('groupId' in who)) return data.groupChanges(hub, who).length ? data.groupRows(hub, who) : null;
  const changes = data.ownChanges(hub, who), kids = data.linkedOf(hub, who).kids;
  return changes.length ? data.homeAt(data.personBase(data.groupRows(hub, hub.groups.find(group => group.id === who.groupId)), !!kids), changes) : null;
};
// The state's hub with each Home put together (homeIn) as `rows`, as the tests read them.
const asRead = hub => ({...hub, rows: homeIn(hub), groups: hub.groups.map(group => ({...group, rows: homeIn(hub, group)})), people: hub.people.map(person => ({...person, rows: homeIn(hub, person)}))});
const stateOf = async page => asRead((await page.evaluate(async () => (await fetch('/api/state')).json())).hub);
// When the day starts again (00:00 UTC), as the site says it everywhere (src/data.ts, inAbout): how long until then, under an hour and then
// to the nearest hour, never a clock time. `resetSaid`: a line with that in place of RESET, as a pattern taking the words a minute either
// side of now, so a page drawn just before or after a half hour still matches (`whole`: the line is all the text).
// `resetShown`: waits for such a line in any of those words, then checks the words it has by the clock at that moment, as the page
// drew it, on the page's own clock: never by one read before the page was drawn, as a pattern made before a reload was (failed near a
// half hour, 9 to 11 Dec), nor by this process's, which a clock installed in the page's context and moved on runs behind (16 to 18 Dec).
const RESET = '{reset}', inAbout = seconds => seconds < 3600 ? 'in under an hour' : (hours => hours === 1 ? 'in about an hour' : `in about ${hours} hours`)(Math.round(seconds / 3600));
const resetPattern = (line, words, whole) => {const pattern = line.split(RESET).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join(`(?:${words})`); return new RegExp(whole ? `^${pattern}$` : pattern);};
const resetSaid = (line, whole = true, at = Date.now()) => {const now = at / 1000; return resetPattern(line, [...new Set([-60, 0, 60].map(by => inAbout(86400 - (now + by) % 86400)))].join('|'), whole);};
// `pageNow`: a page's own clock. The manager's pages run about three minutes ahead of this process from the Health checks on (Background
// work's page on a clock moved on: a page's clock is its context's, so every page of the manager's moved with it), so a line drawn by
// them is read by theirs (failed within three minutes of a half hour: "in under an hour" where this process still said "about an hour").
const pageNow = page => page.evaluate(() => Date.now());
const resetShown = async (scope, line, whole = true) => {
  const found = scope.getByText(resetPattern(line, 'in under an hour|in about an hour|in about \\d+ hours', whole)).first(); await found.waitFor();
  // (By the page's own clock: a page whose context had its clock installed and moved on, as the live checks do, is ahead of this one.)
  assert.match(await found.innerText(), resetSaid(line, whole, await found.evaluate(() => Date.now()))); return found;
};

/* A page, or one part of it, as it looks at a size in a theme (screenshots only); then as it was. */
const SIZES = [['dark', 390, 844], ['light', 390, 844], ['dark', 1280, 900], ['light', 1280, 900]];
async function looked(page, name, theme, width, height, part) {
  if (!shots) return;
  const was = page.viewportSize(), had = await page.evaluate(theme => {const was = document.documentElement.dataset.theme; document.documentElement.dataset.theme = theme; return was;}, theme), quiet = await page.addStyleTag({content: '.toast { visibility: hidden !important; }'});
  await page.setViewportSize({width, height}); await page.waitForTimeout(250); if (part) await part.scrollIntoViewIfNeeded();
  await (part ?? page).screenshot({path: `${shots}/${name}-${width}-${theme}.png`});
  await quiet.evaluate(tag => tag.remove()); await page.evaluate(theme => {document.documentElement.dataset.theme = theme;}, had); await page.setViewportSize(was);
}
const sqlLocal = command => query(command);

/* The browser's own parts of Web Push, stood in for on a page whose localStorage asks (`test-push`: 'yes', or 'ios' and 'ios-home' for an
   iPhone in Safari and from its Home Screen): what Notification says and answers when asked (`test-push-permission`, `test-push-answer`),
   the service worker registered (`test-push-sw`) and the subscription, made from a device's keys made by the test (`test-push-device`) with
   the key the page subscribed with (`test-push-key`, gone when it is let go). Nothing is asked of a real push service. */
function pushStub() {
  const mode = localStorage.getItem('test-push'); if (!mode) return;
  if (mode.startsWith('ios')) {
    Object.defineProperty(navigator, 'userAgent', {get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'});
    const real = window.matchMedia.bind(window), home = mode === 'ios-home';
    window.matchMedia = query => /display-mode:\s*standalone/.test(query) ? {matches: home, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false} : real(query);
  }
  window.Notification = class {static get permission() {return localStorage.getItem('test-push-permission') ?? 'default';} static async requestPermission() {const answer = localStorage.getItem('test-push-answer') ?? 'granted'; localStorage.setItem('test-push-permission', answer); return answer;}};
  window.PushManager ??= function PushManager() {};
  const device = () => JSON.parse(localStorage.getItem('test-push-device')), b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const subscription = () => ({endpoint: device().endpoint, options: {applicationServerKey: Uint8Array.from(atob(localStorage.getItem('test-push-key').replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)).buffer},
    toJSON: () => ({endpoint: device().endpoint, expirationTime: null, keys: {p256dh: device().p256dh, auth: device().auth}}), unsubscribe: async () => {localStorage.removeItem('test-push-key'); return true;}});
  const registration = {pushManager: {getSubscription: async () => localStorage.getItem('test-push-key') ? subscription() : null,
    subscribe: async ({userVisibleOnly, applicationServerKey}) => {if (!userVisibleOnly) throw new Error('userVisibleOnly'); localStorage.setItem('test-push-key', b64(applicationServerKey)); return subscription();}}};
  Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: {register: async url => {localStorage.setItem('test-push-sw', url); return registration;}, ready: Promise.resolve(registration), getRegistration: async () => registration}});
}
// The Worker's DAILY_REQUESTS for what follows ({} for unset), through the test Worker's own route (tests/entry.ts).
const vars = async set => assert.equal((await fetch(`${BASE}/api/__test/vars`, {method: 'POST', body: JSON.stringify(set)})).status, 200);
// Stand-ins for the accounts a person connects: MDBList's check of a key, and Trakt's revoke.
// Nothing else answers, so the players never get set up here; that is not tested here. Trakt itself is answered inside the browser
// (traktIn, below), where the page calls it.
// The hub's notifications (worker/failover.ts: the test run sends each here as /notify/<host><path>), as they came.
const notifications = [];
// What Trakt answers when a list is made there (worker/seenow.ts, makeList).
const traktMade = {status: 201};
// The refresh address (worker/notice.ts: the test run sends each call here as /notice<path>), answering as `refresher` says.
const refresher = {status: 202, body: '{"wanted":true}'};
http.createServer(async (request, answer) => {
  const send = (status, body) => {answer.writeHead(status, {'content-type': 'application/json'}); answer.end(JSON.stringify(body));};
  let raw = ''; for await (const chunk of request) raw += chunk;
  if (request.url === '/trakt/oauth/revoke') return send(200, {});
  if (request.url.startsWith('/notice/')) {answer.writeHead(refresher.status, {'content-type': 'application/json'}); return answer.end(refresher.body);}
  if (request.url.startsWith('/notify/')) {notifications.push({url: request.url, title: request.headers.title, body: raw}); answer.writeHead(200); return answer.end();}
  // The uptime tracker's public status (worker/uptime.ts), made up: three AIOMetadata servers and one of another group; and each
  // server's own settings as it answers them (SERVERS_VIA): on meta-off, Jellyfin is off, so player apps can't use it.
  if (request.url.startsWith('/uptime')) return send(200, {services: [{group: 'AIOMetadata', url: 'https://meta-one.example/configure/', hoster: 'One', uptimeWindows: {d30: 98.5}},
    {group: 'AIOMetadata', url: 'https://meta-two.example/configure', hoster: 'Two', uptimeWindows: {d30: 99.97}}, {group: 'AIOMetadata', url: 'https://meta-off.example/', hoster: 'Off', uptimeWindows: {d30: 100}}, {group: 'AIOStreams', url: 'https://streams-three.example/', hoster: 'Three', uptimeWindows: {d30: 100}}]});
  if (request.url.startsWith('/servers/')) return send(200, {addonVersion: '4.2.3', jellyfinEnabled: !request.url.startsWith('/servers/meta-off.example/')});
  // AIOStreams' status, as the hub asks it before keeping a SubSource key (worker/api.ts, subsourceKey): SubSource offered.
  if (request.url === '/api/v1/status') return send(200, {data: {settings: {protected: false, presets: ['custom', 'stremthruStore', 'torrentio', 'comet', 'meteor', 'stremthruTorz', 'opensubtitles-v3-plus', 'subsource'].map(ID => ({ID}))}}});
  // Ada's own Trakt lists (one private) and one she liked, read through the hub's Trakt link once she connects it: more than Add
  // row shows at first.
  // A list made on her Trakt (the see-now list's Make one): Trakt's answer as `traktMade` says, 420 for an account at its list limit.
  if (request.method === 'POST' && request.url === '/trakt/users/me/lists') return traktMade.status === 201 ? send(201, {name: JSON.parse(raw).name, privacy: 'private', item_count: 0, ids: {trakt: 601}}) : send(traktMade.status, {});
  if (request.url.startsWith('/trakt/users/me/lists')) return send(200, [{name: 'Heist nights', privacy: 'private', item_count: 12, ids: {trakt: 501}},
    ...['Rainy days', 'Space operas', 'Courtroom', 'Road trips', 'Slow cinema'].map((name, n) => ({name, privacy: 'public', item_count: 20 + n, ids: {trakt: 502 + n}}))]);
  if (request.url.startsWith('/trakt/users/likes/lists')) return send(200, [{type: 'list', list: {name: 'Sunday westerns', item_count: 8, ids: {trakt: 777}}}]);
  if (request.url.startsWith('/mdblist/user')) return send(request.url.includes('apikey=ada-mdblist-key') ? 200 : 403, {username: 'adalists'});
  // What her MDBList holds when progress moves back here: nothing, unless it is made not to answer (`mdblistDown`).
  if (!mdblistDown && /^\/mdblist\/sync\/(watched|playback)/.test(request.url)) return send(200, request.url.includes('playback') ? [] : {movies: [], episodes: []});
  request.socket.destroy(); // as if nothing were there
}).listen(STANDIN, '127.0.0.1').unref();

// Trakt's two hosts, as the page meets them: its sign-in page (signs in at once and goes back with a code), its token exchange
// (busy once, then the login, only for the proof that matches), and the API's account details. The real sign-in host refuses a
// page's Trakt API headers, so this one does too.
const signins = [];
let mdblistDown = false;
async function traktIn(context) {
  let challenge = '', busy = 1;
  const json = (route, status, body) => route.fulfill({status, headers: {'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization,trakt-api-key,trakt-api-version'}, body: JSON.stringify(body)});
  await context.route('https://auth.trakt.tv/**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === 'OPTIONS') return json(route, 204, {});
    if (url.pathname === '/oauth/authorize') {
      const ask = Object.fromEntries(url.searchParams); signins.push(ask); challenge = ask.code_challenge;
      return route.fulfill({status: 302, headers: {location: `${ask.redirect_uri}?code=the-code&state=${ask.state}`}});
    }
    if (url.pathname !== '/oauth/token' || request.method() !== 'POST' || request.headers()['trakt-api-key']) return json(route, 403, {});
    if (busy-- > 0) return json(route, 429, {});
    const body = request.postDataJSON(), proof = Buffer.from(createHash('sha256').update(body.code_verifier ?? '').digest()).toString('base64url');
    const right = body.code === 'the-code' && body.grant_type === 'authorization_code' && body.client_id === 'local-trakt-client' && body.redirect_uri === `${BASE}/api/trakt/callback` && proof === challenge && !body.client_secret;
    return right ? json(route, 200, {access_token: 'access', refresh_token: 'refresh', expires_in: 7 * 86400, created_at: Math.floor(Date.now() / 1000), token_type: 'bearer', scope: 'public'}) : json(route, 400, {error: 'invalid_grant'});
  });
  await context.route('https://api.trakt.tv/**', route => route.request().method() === 'OPTIONS' ? json(route, 204, {})
    : route.request().url().endsWith('/users/settings') && route.request().headers().authorization === 'Bearer access' && route.request().headers()['trakt-api-key'] === 'local-trakt-client' ? json(route, 200, {user: {username: 'adatrakt'}}) : json(route, 401, {}));
}

// Two more AIOStreams servers, for the Streams list (worker/api.ts, setStreams): each says what it is, as the hub asks before listing
// it; the first does not offer Meteor. Nothing else answers, so the hub's setup is never made on them here.
const backups = await Promise.all([['meteor'], []].map(lacks => new Promise(done => {
  const server = http.createServer((request, answer) => {
    if (request.url !== '/api/v1/status') return request.socket.destroy();
    answer.writeHead(200, {'content-type': 'application/json'}); answer.end(JSON.stringify({data: {settings: {protected: false, presets: ['custom', 'stremthruStore', 'torrentio', 'comet', 'meteor', 'stremthruTorz', 'opensubtitles-v3-plus', 'subsource'].filter(ID => !lacks.includes(ID)).map(ID => ({ID}))}}}));
  }).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)); server.unref();
})));
// Two more AIOMetadata servers, for the Home list (worker/api.ts, setHomes): each says what it is and takes the setup the hub tries there
// (made, asked for its player apps' info, pages on, removed). Nothing else answers, so nobody's setup is ever made on them here.
const metaBackups = await Promise.all([1, 2].map(() => new Promise(done => {
  const server = http.createServer((request, answer) => {
    const send = body => {answer.writeHead(200, {'content-type': 'application/json'}); answer.end(JSON.stringify(body));};
    if (request.url === '/api/config' && request.method === 'GET') return send({addonVersion: '4.2.3'});
    if (request.url === '/api/config/save' && request.method === 'POST') return send({success: true, userUUID: '00000000-0000-4000-8000-0000000000b1'});
    if (/^\/jellyfin\/[0-9a-f-]{36}\/System\/Info\/Public$/.test(request.url)) return send({Id: 'backup', ServerName: 'AIOMetadata'});
    if (request.url === '/api/own-page/status') return send({enabled: true});
    if (request.url.startsWith('/api/config/delete-user/')) return send({success: true});
    request.socket.destroy();
  }).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)); server.unref();
})));
const owner = await open();
await owner.goto(BASE + '/'); await owner.getByRole('heading', {name: 'Sign in'}).waitFor(); await shot(owner, '1-signin');
// A quiet credit under every page, signed in or not.
// `sponsor`: the signed-in manager's own view also has one quiet Sponsor link there; nobody else's page does.
const credit = async (page, sponsor = false) => {
  const links = page.locator('footer.credit a'), link = links.first(); assert.equal(await link.textContent(), 'miraclx'); assert.equal(await link.getAttribute('href'), 'https://github.com/miraclx/aiohub'); assert.equal(await link.getAttribute('target'), '_blank'); assert.equal(await link.getAttribute('rel'), 'noreferrer');
  assert.deepEqual(await links.evaluateAll(all => all.slice(1).map(a => [a.textContent, a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('rel')])), sponsor ? [['Sponsor', 'https://github.com/sponsors/miraclx', '_blank', 'noreferrer']] : []);
};
// A picture for the record at one size (1280x820), whatever size the page is being walked through at.
const wide = async (page, name) => {if (!shots) return; const was = page.viewportSize(); await page.setViewportSize({width: 1280, height: 820}); await page.waitForTimeout(300); await page.screenshot({path: `${shots}/${name}.png`}); await page.setViewportSize(was);};
await credit(owner);
await owner.getByRole('link', {name: 'Create a hub'}).click(); await owner.getByRole('heading', {name: 'Create your hub'}).waitFor();
let shownCode = await owner.getByLabel('Hub code').inputValue(); assert.match(shownCode, /^[a-z0-9]{6}$/);
await owner.getByLabel('Password').fill('correct horse'); await owner.getByLabel('Setup code').fill('wrong');
await owner.getByRole('button', {name: 'Continue'}).click(); await toast(owner).filter({hasText: 'setup code'}).waitFor();
// A copy with no hub can start from a backup instead (src/pages.tsx, RestoreForm): the file and its passphrase first; Back returns.
await owner.goto(BASE + '/#/setup/local-claim'); await owner.getByRole('button', {name: 'Start from a backup'}).click(); await owner.getByRole('heading', {name: 'Start from a backup'}).waitFor();
assert.ok(await owner.getByRole('button', {name: 'Open it'}).isDisabled()); for (const [theme, width, height] of SIZES) await looked(owner, 'b24-restore', theme, width, height);
// Its passphrase is no login field either, so a password manager leaves it alone.
assert.deepEqual(await owner.getByLabel('Passphrase for the file').evaluate(field => ['name', 'autocomplete', 'data-1p-ignore', 'data-lpignore', 'data-bwignore'].map(name => field.getAttribute(name))), ['backup-words', 'off', '', 'true', 'true']);
await owner.getByRole('button', {name: 'Back', exact: true}).click(); await owner.getByRole('heading', {name: 'Create your hub'}).waitFor();
await owner.goto(BASE + '/#/setup/local-claim'); assert.equal(await owner.getByLabel('Setup code').count(), 0); await owner.getByRole('button', {name: 'Continue'}).click();
// Begun by mistake, or meant to start from a backup: once the first step has made the hub, Sign out and Delete this hub sit under every
// step. Delete (behind the password) takes the site back to its first page, where Start from a backup is offered, with a new code.
{
  const out = owner.locator('.setup-out'); await owner.getByRole('heading', {name: 'Choose your servers'}).waitFor(); await out.getByRole('button', {name: 'Sign out', exact: true}).waitFor();
  await out.getByRole('button', {name: 'Delete this hub'}).click(); const sheet = owner.getByRole('dialog', {name: 'Delete this hub?'}); await sheet.getByText('Nobody has been added yet, so nothing else goes.', {exact: false}).waitFor();
  await sheet.getByLabel('Password').fill('correct horse'); await sheet.getByRole('button', {name: 'Delete', exact: true}).click();
  await owner.getByRole('heading', {name: 'Create your hub'}).waitFor(); await owner.getByRole('button', {name: 'Start from a backup'}).waitFor(); assert.equal(await out.count(), 0);
  const again = await owner.getByLabel('Hub code').inputValue(); assert.notEqual(again, shownCode); shownCode = again;
  await owner.getByLabel('Password').fill('correct horse'); await owner.getByRole('button', {name: 'Continue'}).click();
}
// The servers come first, before anything is set up on one (learned:D-FO-3): the two this site chose in advance (AIOSTREAMS_ORIGIN and
// AIOMETADATA_ORIGIN: the local stand-ins here) filled in and marked as its choice, never a name written into the page.
await owner.getByRole('heading', {name: 'Choose your servers'}).waitFor(); const hubCode = await owner.locator('.notice strong').textContent(); assert.equal(hubCode, shownCode, 'the code shown before creating must be the one the hub gets');
{
  const up = owner.locator('#setup-aiostreams'), meta = owner.locator('#setup-aiometadata'), usual = UP;
  assert.equal(await up.inputValue(), usual); assert.equal(await meta.inputValue(), usual); assert.equal(await owner.locator('label .muted', {hasText: '(this site’s choice)'}).count(), 2);
  assert.ok(!(await owner.locator('.setup').textContent()).includes('ForTheWeak'), 'no server is named by hand');
  for (const [name, href] of [['More public AIOStreams servers', 'https://aiostreams.org/getting-started/public-instances'], ['Are they up?', 'https://uptime.ibbylabs.dev']]) {const link = owner.getByRole('link', {name}); assert.equal(await link.getAttribute('href'), href); assert.equal(await link.getAttribute('target'), '_blank');}
  // Public servers to pick from, a list for each side, each with its uptime over 30 days, the best first, the tracker credited once with a
  // link (worker/uptime.ts; a stand-in of its file here). One picked fills the address; the one in the field is marked.
  const lists = owner.locator('.public-servers'), listed = lists.first().locator('li');
  await listed.first().waitFor(); assert.deepEqual((await listed.allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()), ['Two meta-two.example · 99.97% up', 'One meta-one.example · 98.5% up']);
  assert.deepEqual((await lists.nth(1).locator('li').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()), ['Three streams-three.example · 100% up']);
  // One whose AIOMetadata has its app side off: behind one line, then greyed, last whatever its uptime, and not to be picked.
  await lists.first().getByRole('button', {name: '1 more can’t be used with your hub'}).click();
  assert.equal(await listed.filter({hasText: 'meta-off.example'}).getByRole('button').count(), 0); assert.equal(await listed.filter({hasText: 'meta-off.example'}).getAttribute('class'), 'unusable');
  assert.equal(await owner.getByRole('link', {name: 'IbbyLabs Uptime Tracker'}).count(), 1); assert.equal(await lists.nth(1).getByRole('link', {name: 'IbbyLabs Uptime Tracker'}).getAttribute('href'), new URL(UP).origin);
  await listed.getByRole('button', {name: 'One'}).click(); assert.equal(await meta.inputValue(), 'https://meta-one.example');
  await listed.filter({hasText: 'meta-one.example'}).getByText(/· This one$/).waitFor(); assert.equal(await owner.locator('label .muted', {hasText: '(this site’s choice)'}).count(), 1); await meta.fill(usual);
  await lists.nth(1).getByRole('button', {name: 'Three'}).click(); assert.equal(await up.inputValue(), 'https://streams-three.example'); await up.fill(usual);
  // Pick for me (worker/api.ts, pickServers, tried in the API tests): what it chose said in one line, the backup by name, or that there is
  // none; when it can't choose, why, and the fields stay as they were. (Its answers stood in for here, so this hub keeps the stand-ins.)
  await owner.route('**/api/host/pick', route => route.fulfill({json: {v: 1, home: [{url: 'https://meta-two.example', name: 'Two', d30: 99.97}, {url: 'https://meta-one.example', name: 'One', d30: 98.5}], streams: [{url: 'https://streams-three.example', name: 'Three', d30: 100}]}}));
  await owner.getByRole('button', {name: 'Pick for me'}).click();
  await owner.locator('.notice.picked').getByText('Home server: Two, with One as the backup. Stream server: Three. No second server passed a check, so there’s no backup yet.').waitFor();
  await owner.unroute('**/api/host/pick');
  await owner.route('**/api/host/pick', route => route.fulfill({status: 503, json: {message: 'The public server list can’t be reached right now, so Pick for me can’t choose. Type an address instead, or try again in a moment.'}}));
  await owner.getByRole('button', {name: 'Pick for me'}).click(); await owner.getByText('The public server list can’t be reached right now, so Pick for me can’t choose.', {exact: false}).waitFor();
  assert.equal(await owner.locator('.notice.picked').count(), 0); assert.equal(await up.inputValue(), usual); await owner.unroute('**/api/host/pick');
  if (shots) await owner.locator('.toast').first().waitFor({state: 'detached', timeout: 8000}).catch(() => {}); await shot(owner, '2a-setup-servers');
  // Another address is checked as it is under Hub, General, and says what is wrong in the same words; the step stays. Both are needed.
  await up.fill('http://streams.example'); assert.equal(await owner.locator('label .muted', {hasText: '(this site’s choice)'}).count(), 1);
  await owner.getByRole('button', {name: 'Check and continue'}).click(); await toast(owner).filter({hasText: 'The AIOStreams address must be a public https address'}).waitFor();
  await owner.getByRole('heading', {name: 'Choose your servers'}).waitFor();
  await up.fill(''); assert.ok(await owner.locator('.setup .split button.primary').isDisabled(), 'an empty address can’t go on');
  // Back to the site's own: nothing is kept for the hub, so it follows the site's choice.
  await up.fill(usual); await owner.getByRole('button', {name: 'Use these'}).click();
}
await owner.getByRole('heading', {name: /Which account/}).waitFor(); await shot(owner, '2-setup');
// Every supported debrid service is offered at setup, so someone with only Debrid-Link or EasyDebrid can finish it: picking one names
// its key and its sign-up page. Back to TorBox, which the rest of the run uses.
{
  const choices = owner.locator('.setup .choices button');
  assert.deepEqual(await choices.allInnerTexts(), ['TorBox', 'Real-Debrid', 'AllDebrid', 'Premiumize', 'Debrid-Link', 'EasyDebrid']);
  await owner.getByRole('button', {name: 'EasyDebrid', exact: true}).click(); assert.equal(await owner.getByRole('button', {name: 'EasyDebrid', exact: true}).getAttribute('aria-pressed'), 'true');
  await owner.getByLabel('EasyDebrid API key').waitFor(); assert.equal(await owner.getByRole('link', {name: 'Get one here'}).getAttribute('href'), 'https://easydebrid.com/');
  for (const [theme, width, height] of SIZES) if (theme === 'dark') await looked(owner, 'setup-debrid', theme, width, height);
  await owner.getByRole('button', {name: 'TorBox', exact: true}).click(); await owner.getByLabel('TorBox API key').waitFor();
  // Continue takes a key; Skip for now goes on without one (learned:D-AD-6), and Back comes here again.
  assert.ok(await owner.getByRole('button', {name: 'Continue'}).isDisabled(), 'no key');
  await owner.getByRole('button', {name: 'Skip for now'}).click(); await owner.getByRole('heading', {name: 'What fills Home?'}).waitFor();
  await owner.getByRole('button', {name: 'Back'}).click(); await owner.getByRole('heading', {name: /Which account/}).waitFor(); assert.equal(await owner.getByLabel('TorBox API key').inputValue(), '');
}
{const kept = (await (await owner.request.get(BASE + '/api/state')).json()).hub; assert.equal(kept.hostUrl, ''); assert.equal(kept.metaUrl, ''); assert.deepEqual(kept.usual, {aiostreams: UP, aiometadata: UP});}
await owner.getByLabel('TorBox API key').fill('tb-key-for-test'); await owner.getByRole('button', {name: 'Continue'}).click(); await owner.getByRole('heading', {name: 'What fills Home?'}).waitFor();
await owner.getByLabel('TMDB API key').fill('tmdb-key-for-test'); if (shots) await owner.screenshot({path: `${shots}/real-2b-home-keys.png`}); await owner.getByRole('button', {name: 'Continue'}).click(); await owner.getByRole('heading', {name: /How should it pick/}).waitFor();
await owner.getByRole('button', {name: 'Continue'}).click();
// A new person's id is a short code (worker/keys.ts, newKey; learned:D-PE-14), and their page is at it. Ada's, made here, is checked so;
// the rest of this flow reads her as 'ada', as a hub from before has its people, so until the next load what this page sends under the
// code goes under 'ada', and what comes back of 'ada' comes to it as the code.
let adaMade = '';
const sentAsAda = async route => {
  const request = route.request(), url = request.url(), made = /\/api\/people\/([a-z2-9]{6})(?:[/?]|$)/.exec(url)?.[1];
  if (!adaMade && made && request.method() === 'PUT') adaMade = made;
  if (!adaMade) return route.fallback();
  const response = await route.fetch({url: url.replaceAll(adaMade, 'ada')});
  if (!(response.headers()['content-type'] ?? '').includes('json')) return route.fulfill({response});
  return route.fulfill({response, body: (await response.text()).replaceAll('"ada"', `"${adaMade}"`)});
};
await owner.route('**/api/**', sentAsAda);
await owner.getByLabel('Name').fill('Ada'); await owner.getByRole('button', {name: 'Finish'}).click();
await owner.getByRole('heading', {name: 'Ada', exact: true}).waitFor();
// (Her page is drawn at once; her save follows a moment later.)
for (let n = 0; n < 100 && !adaMade; n++) await owner.waitForTimeout(100);
assert.match(adaMade, /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/, 'a short code: nothing of her name'); assert.equal(new URL(owner.url()).hash, `#/person/${adaMade}/settings`, 'her page is at it');
const code = owner.locator('.share-text code'); await assert.doesNotReject(code.filter({hasText: '/#/join/i'}).waitFor());
const link = await code.textContent(); await shot(owner, '3-person-settings');
// Her group, made with her, has a short code for an id too (src/data.ts, newGroupId; learned:D-PE-15): the rest of this flow reads it
// as `familyId`.
const familyId = sqlLocal(`SELECT grp FROM people WHERE id = 'ada'`)[0].results[0].grp;
assert.match(familyId, /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/, 'a new group’s id is a short code: nothing of its name');
// A refresh shows the same thing: it was saved, not just drawn. (Her page is under 'ada' from here, as above.)
await owner.unroute('**/api/**', sentAsAda); await owner.goto(BASE + '/#/person/ada/settings');
await owner.reload(); await owner.getByRole('heading', {name: 'Ada', exact: true}).waitFor(); assert.equal(await owner.locator('.share-text code').filter({hasText: '/#/join/i'}).textContent(), link);
// An address that is no one's says so plainly.
await owner.goto(BASE + '/#/person/no-one-here'); await owner.getByText('No one in the hub has this address.', {exact: false}).waitFor();
await owner.goto(BASE + '/#/person/ada/settings'); await owner.getByRole('heading', {name: 'Ada', exact: true}).waitFor();
// Playback is theirs to change from the start; the content limit stays the manager's until that is opened up too.
assert.equal(await owner.getByRole('switch', {name: 'Change playback'}).getAttribute('aria-checked'), 'true'); assert.equal(await owner.getByRole('switch', {name: 'Change their content limit'}).getAttribute('aria-checked'), 'false');
// What Change playback covers, and the content limit named as Playback names it, with the way there (the limit is set there).
{
  const row = title => owner.locator('.setting', {has: owner.getByRole('heading', {name: title, exact: true})});
  await row('Change playback').getByText('Quality, languages, subtitles, and what shows up.', {exact: true}).waitFor();
  assert.equal(await row('Change their content limit').locator('p').innerText(), 'Now Everything. Set it under Playback.');
  assert.equal(await row('Change their content limit').getByRole('link', {name: 'Playback'}).getAttribute('href'), '#/person/ada/playback');
}
// On a phone the person page's tabs do not all fit: the bar fades at the edge where more are hidden, and only there. The hub's
// four fit, with no fade.
{
  const bar = owner.locator('nav.tabs'), edges = () => bar.evaluate(nav => [nav.classList.contains('more-start'), nav.classList.contains('more-end'), getComputedStyle(nav).maskImage !== 'none' || getComputedStyle(nav).webkitMaskImage !== 'none']);
  assert.deepEqual(await edges(), [false, true, true], 'scrolled to the start: more at the end');
  await bar.evaluate(nav => {nav.scrollLeft = nav.scrollWidth;}); await owner.waitForFunction(() => document.querySelector('nav.tabs').classList.contains('more-start'));
  assert.deepEqual(await edges(), [true, false, true], 'scrolled to the end: more at the start');
  await bar.evaluate(nav => {nav.scrollLeft = 40;}); await owner.waitForFunction(() => document.querySelector('nav.tabs').classList.contains('more-end'));
  assert.deepEqual(await edges(), [true, true, true], 'in the middle: both');
  await owner.goto(BASE + '/#/hub/playback'); await owner.getByRole('heading', {name: 'Playback', exact: true}).waitFor(); assert.deepEqual(await edges(), [false, true, true], 'the hub\'s five tabs on a phone: more at the end');
  assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'the page itself fits');
  await owner.setViewportSize({width: 1280, height: 820}); await owner.goto(BASE + '/#/person/ada/settings'); await owner.getByRole('heading', {name: 'Profile'}).waitFor(); await owner.getByRole('heading', {name: 'Access & lifecycle', exact: true}).waitFor(); assert.deepEqual(await edges(), [false, false, false], 'a wide screen fits them all');
  await owner.setViewportSize({width: 390, height: 844});
}
await owner.goto(BASE + '/#/person/ada/connect'); await owner.getByRole('button', {name: 'Show'}).click();
// No device yet, and still a way to retire the app password: it may be written down somewhere.
await owner.getByText('No app signed in with Ada’s own login yet.', {exact: true}).waitFor(); await owner.locator('.connect-note').getByRole('button', {name: 'Rotate the password', exact: true}).waitFor();
// The member's docs links are on her own page only, never on the manager's view of it (pages.tsx, Guides).
assert.equal(await owner.getByRole('link', {name: 'Set up your app'}).count(), 0);
await owner.getByLabel('Password', {exact: true}).filter({hasText: /^[a-z]+-[a-z]+-[a-z]+-\d\d$/}).waitFor(); const password = await owner.getByLabel('Password', {exact: true}).textContent(); await shot(owner, '4-devices');
await owner.goto(BASE + '/#/hub/playback'); await owner.getByRole('radio', {name: 'Best'}).click().catch(() => owner.getByText('Best', {exact: true}).first().click()); await owner.waitForTimeout(900);
await owner.goto(BASE + '/#/hub/sources'); await owner.getByText('TorBox').first().waitFor(); await shot(owner, '5-sources');
// The stream label, under Sources: three ready-made labels, each with six streams as an app lists them, and picking one saves it.
// The manager can also write one, with a way to AIOStreams' own editor and to what such a label can hold. On a person's page
// only the ready-made ones can be picked, and a custom label that reaches them is said, not shown for editing.
{
  // Screenshots of this setting are taken on a wide dark page; the walk-through goes back to the phone size after.
  const wide = async (name, block = 'end') => {if (!shots) return; await owner.setViewportSize({width: 1280, height: 820}); await toast(owner).first().waitFor({state: 'hidden'}).catch(() => {}); await owner.locator('.labels').evaluate((node, block) => node.scrollIntoView({block}), block); await owner.evaluate(by => window.scrollBy(0, by), block === 'end' ? 24 : -96); await owner.waitForTimeout(150); await owner.screenshot({path: `${shots}/${name}.png`}); await owner.setViewportSize({width: 390, height: 844});};
  const label = () => owner.evaluate(() => fetch('/api/state').then(answer => answer.json()).then(state => ({hub: state.hub.defaults.formatter, ada: state.hub.people.find(person => person.id === 'ada').settings.formatter})));
  const pick = owner.getByRole('radiogroup', {name: 'Stream label'}), choice = name => pick.getByRole('radio', {name: new RegExp(`^${name}`)});
  const examples = async name => (await choice(name).locator('.label-example').allInnerTexts()).map(text => text.split('\n').map(line => line.trim()));
  // Standard, Full, Compact, in that order, then Custom; a new hub is on Standard.
  assert.deepEqual(await pick.getByRole('radio').locator('strong').allInnerTexts(), ['Standard', 'Full', 'Compact', 'Custom']);
  assert.deepEqual(await Promise.all(['Standard', 'Full', 'Compact'].map(name => choice(name).getAttribute('aria-checked'))), ['true', 'false', 'false']);
  assert.deepEqual(await pick.getByRole('radio').locator('strong + span').allInnerTexts(), ['Four lines: the picture, the title, the size and length, the sound.', 'Everything known about the stream, one kind of fact a line.', 'Two lines, for small screens: the picture and the size, then the sound.', 'A label in your own wording.']);
  assert.deepEqual(await examples('Standard'), [['⚡ 🚀 1080p · WEB-DL · AVC', '🎬 The Show (2023) · S01 E02', '📦 645 MB · 1.63 Mbps · ⏱️ 52m', '🎧 DD+ 5.1 · 🇬🇧'], ['⚡ 🔥 4K · BluRay REMUX · HEVC · DV · HDR10 · 10bit', '🎬 The Film (2024)', '📦 58 GB · 62.4 Mbps · ⏱️ 2h 4m', '🎧 Atmos 7.1 · 🇬🇧 🇫🇷'], ['⏳ 🚀 1080p · BluRay · HEVC · 10bit', '🎬 The Film (2024)', '📦 2.1 GB · 2.26 Mbps · ⏱️ 2h 4m', '🎧 AAC 5.1 · 🇬🇧'], ['☁️ 🚀 1080p · BluRay · AVC', '🎬 The Film (2024)', '📦 8.4 GB · 9.03 Mbps · ⏱️ 2h 4m', '🎧 DTS-HD MA 5.1 · 🇬🇧'], ['☁️ 🚀 1080p · WEBRip · HEVC · Episodes 7 and 8', '🎬 The Show (2023) · S01 E07-08', '📦 222 MB · 1.31 Mbps · ⏱️ 22m', '🎧 AAC 2.0 · 🇬🇧'], ['⚡ 🚀 1080p · AVC', '🎬 The Film (2024)', '📦 2.41 GB · 2.59 Mbps · ⏱️ 2h 4m', '🎧 🇬🇧']]);
  assert.deepEqual(await examples('Compact'), [['⚡ 🚀 1080p · WEB-DL · 📦 645 MB', '🎧 DD+ 5.1 · 🇬🇧'], ['⚡ 🔥 4K · Dolby Vision · REMUX · 📦 58 GB', '🎧 Atmos 7.1 · 🇬🇧 🇫🇷'], ['⏳ 🚀 1080p · BluRay · 📦 2.1 GB', '🎧 AAC 5.1 · 🇬🇧'], ['☁️ 🚀 1080p · BluRay · 📦 8.4 GB', '🎧 DTS-HD MA 5.1 · 🇬🇧'], ['☁️ 🚀 1080p · WEBRip · 📦 222 MB · Episodes 7 and 8', '🎧 AAC 2.0 · 🇬🇧'], ['⚡ 🚀 1080p · 📦 2.41 GB', '🎧 🇬🇧']]);
  const full = await examples('Full');
  assert.deepEqual(full.map(lines => lines.length), [9, 9, 9, 9, 9, 8]); assert.equal(full[4][0], '☁️ 🚀 1080p FHD · Episodes 7 and 8'); assert.deepEqual(full[0], ['⚡ 🚀 1080p FHD', '🎬 The Show (2023) 🍂 S01 • E02', '🎥 WEB-DL 🎞️ AVC', '🎧 DD+ 🔊 5.1', '👥 148 📡 EZTV 🔍Torrentio', '📦 615.12 MiB • 1.63 Mbps', '⏱️ 52m:41s', '🌐 🇬🇧', '📁 The.Show.S01E02.1080p.WEB-DL.DDP5.1.H.264-GROUP.mkv']);
  assert.equal(await choice('Standard').locator('.label-example').first().getAttribute('aria-label'), 'Standard: an episode');
  await owner.getByText('The examples are an episode, a 4K film, a stream that is not ready yet, one already in the library, a file that holds two episodes, and a film from a direct link. ⚡ plays at once. ⏳ has to be fetched first, which can take minutes. ☁️ is already in the debrid account’s library.', {exact: true}).waitFor();
  assert.equal(await owner.locator('.labels textarea').count(), 0, 'no boxes until Custom is picked');
  await wide('label-hub', 'start'); await wide('label-hub-2');
  await choice('Compact').click(); await toast(owner).filter({hasText: 'Label saved'}).waitFor(); assert.equal(await choice('Compact').getAttribute('aria-checked'), 'true'); await owner.waitForTimeout(900); assert.equal((await label()).hub, 'compact');
  await choice('Full').click(); await toast(owner).filter({hasText: 'Label saved'}).waitFor(); assert.equal(await choice('Full').getAttribute('aria-checked'), 'true');
  await owner.waitForTimeout(900); assert.equal((await label()).hub, 'full');
  // Custom: two boxes holding the label in use, to start from, and the two links, each in a new tab.
  await choice('Custom').click(); const first = owner.getByLabel('First line', {exact: true}), rest = owner.getByLabel('The rest', {exact: true});
  assert.match(await first.inputValue(), /^\{stream\.size::>1073741824/); assert.equal((await rest.inputValue()).split('\n').length, 8);
  const build = owner.getByRole('link', {name: 'Build one in AIOStreams’ editor', exact: true}), about = owner.getByRole('link', {name: 'What can go in a template', exact: true});
  assert.match(await build.getAttribute('href'), /^https?:\/\/[^/]+\/stremio\/configure\?menu=formatter$/); assert.equal(await build.getAttribute('target'), '_blank');
  assert.equal(await about.getAttribute('href'), 'https://aiostreams.org/reference/custom-formatter/'); assert.equal(await about.getAttribute('target'), '_blank');
  assert.equal((await label()).hub, 'full', 'opening the boxes saves nothing');
  // No Cancel (learned:D-UI-6). Discard puts back what the boxes started with, and is greyed until they are changed; the label in use,
  // said under them, is the way back, pressed again saving nothing.
  const discard = owner.getByRole('button', {name: 'Discard', exact: true}), startedAs = await first.inputValue();
  assert.equal(await owner.locator('.label-edit').getByRole('button', {name: 'Cancel'}).count(), 0, 'no Cancel'); assert.equal(await discard.isDisabled(), true, 'nothing to discard yet');
  await owner.getByText('Full stays in use until you save. Pick it above to leave this.', {exact: true}).waitFor();
  await first.fill('{stream.name}'); await discard.click(); assert.equal(await first.inputValue(), startedAs, 'Discard puts back the start'); assert.equal(await discard.isDisabled(), true);
  await toast(owner).filter({hasText: 'Label saved'}).waitFor({state: 'detached'}); await first.fill('{stream.name}'); await choice('Full').click(); await first.waitFor({state: 'detached'}); assert.equal(await choice('Full').getAttribute('aria-checked'), 'true');
  await owner.waitForTimeout(900); assert.equal((await label()).hub, 'full', 'leaving saves nothing'); assert.equal(await toast(owner).filter({hasText: 'Label saved'}).count(), 0);
  await choice('Custom').click(); assert.equal(await first.inputValue(), startedAs, 'opened again, it starts from the label in use');
  await first.fill('{stream.resolution}'); await rest.fill('{stream.filename}'); await owner.getByRole('button', {name: 'Save', exact: true}).click(); await toast(owner).filter({hasText: 'Label saved'}).waitFor();
  await owner.waitForTimeout(900); assert.deepEqual((await label()).hub, {name: '{stream.resolution}', description: '{stream.filename}', custom: true});
  assert.equal(await choice('Custom').getAttribute('aria-checked'), 'true'); assert.equal(await first.inputValue(), '{stream.resolution}'); await wide('label-custom');
  // A person's page: no Custom, and the custom label that reaches them is said. Compact picked there is theirs, and can be reset.
  await owner.goto(BASE + '/#/person/ada/sources'); await choice('Compact').waitFor(); assert.equal(await choice('Custom').count(), 0); assert.equal(await owner.locator('.labels textarea').count(), 0);
  await owner.getByText('A custom label is in use. It is written under Hub or on the group. Pick Standard, Full or Compact to use one of those here.', {exact: true}).waitFor();
  assert.deepEqual(await Promise.all(['Standard', 'Full', 'Compact'].map(name => choice(name).getAttribute('aria-checked'))), ['false', 'false', 'false']);
  await choice('Compact').click(); await toast(owner).filter({hasText: 'Label saved'}).waitFor(); await owner.waitForTimeout(900); assert.equal((await label()).ada, 'compact'); assert.equal(await choice('Compact').getAttribute('aria-checked'), 'true'); await wide('label-person');
  await owner.getByRole('button', {name: /^Reset Stream label to /}).click(); await owner.waitForTimeout(900); assert.equal((await label()).ada, undefined);
  // Back to Standard for the hub.
  await owner.goto(BASE + '/#/hub/sources'); await choice('Standard').click(); await toast(owner).filter({hasText: 'Label saved'}).waitFor(); await owner.waitForTimeout(900); assert.equal((await label()).hub, 'standard');
}
// Background work on Hub, Status: one cron run (before the daily check's hour), then when it ran, runs next, and how often it has.
await fetch(`${BASE}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent('*/5 * * * *')}&time=${Date.UTC(2026, 0, 1, 3)}`);
await owner.goto(BASE + '/#/hub/status'); await owner.reload(); const work = owner.locator('section', {has: owner.getByRole('heading', {name: 'Background work'})});
const job = name => work.locator('.job', {has: owner.getByRole('heading', {name, exact: true})});
// Quiet when fine (learned:D-ST-1): Background work is one line while every job is on time, its jobs behind Show jobs. While one needs
// a look it stays folded and shows that job alone under the line (owner, 9 Dec); Show jobs shows them all. It never opens by itself.
// Nothing remembers a tap: each load starts from how things stand. (Opened here
// wherever a test reads the jobs; Today the same, for its settings.)
const openWork = async (page = owner) => {const button = page.locator('section.background .background-summary button'); await button.waitFor(); if (await button.getAttribute('aria-expanded') === 'false') await button.click(); await page.locator('section.background .job-group').first().waitFor();};
const openToday = async (page = owner) => {const button = page.locator('section.today-section .today-toggle'); await button.waitFor(); if (await button.getAttribute('aria-expanded') === 'false') await button.click(); await page.getByLabel('Daily budget in requests').waitFor();};
const jobsToggle = work.locator('.background-summary button');
await work.getByText('The hub does these by itself for everyone, one person at a time. Buttons on a person’s own page act for that person only, right away.').waitFor();
// On top, how it all stands, in one line: every job on time, when it last ran, and Show jobs; nothing else until asked.
await work.locator('.background-state').getByText(/^All \d+ jobs on time · last ran at \d/).waitFor(); assert.equal(await owner.locator('.card.needs').count(), 0); assert.equal(await work.locator('.levels').count(), 0);
assert.equal(await jobsToggle.innerText(), 'Show jobs'); assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'false'); assert.equal(await work.locator('.job-group').count(), 0, 'folded while all is on time');
for (const size of SIZES) await looked(owner, '5b-background-quiet', ...size, work);
// Shown with a tap (a keyboard's Enter the same), folded with another; the line stays, and so does how many jobs it counts.
await jobsToggle.focus(); await owner.keyboard.press('Enter'); await work.locator('.job-group').first().waitFor(); assert.equal(await jobsToggle.innerText(), 'Hide jobs'); assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'true');
assert.equal(Number(/^All (\d+) jobs/.exec(await work.locator('.background-state').innerText())[1]), await work.locator('.jobs .job').count());
await jobsToggle.click(); await work.locator('.job-group').first().waitFor({state: 'detached'}); await openWork();
// Then the jobs in three groups, each with one plain line of what it does. How often each runs only when asked.
assert.deepEqual(await work.locator('.group-head h3').allTextContents(), ['Apps', 'Trakt and MDBList', 'Rows']);
const states = await work.locator('.group-head p').allTextContents(); assert.equal(states.length, 3); assert.equal(states[1], 'Nobody has a sync on yet.'); assert.ok(states.every(line => /^[A-Z].*\.$/.test(line) && !/—|in step|ledger/.test(line)), JSON.stringify(states));
assert.deepEqual(await work.locator('.jobs .job > p').allTextContents(), ['When a Home changes, the apps show it within 10 minutes.', 'Makes a fresh copy of a Home after something on it changes, so it’s there when an app opens.', 'Calls your refresh address after Home changes. Off unless you set one above.', 'Deletes what Activity noted of what was watched, downloaded or saved once it is half a year old, the log of each day’s recommendations after 60 days, the record of notifications sent and what was known of each stream offered after 30 days, each day’s request counts after a week, and TV sign-in codes once they end.',
  'Tells Trakt what you watch as you watch it, and once a day sends anything that didn’t get there.', 'Every 20 minutes while you’re using your apps, and hourly otherwise, brings in what you watched in other Trakt apps.',
  'Once a day, copies between Trakt and MDBList what one has and the other is missing.', 'Once a day, sends MDBList anything you watched in your apps that it missed.',
  'Once, when you turn a sync on, copies your whole history so every place starts the same.', 'Keeps a locked copy of what each person watched, saved, dropped and rated on their server, so it comes back if their setup has to be made again or moves to another server. After a move, checks it reached each person’s new setup.', 'Keeps your apps in line with your Trakt watchlist.',
  'Picks your daily rows each day, after reading all you’ve watched, and keeps each day’s recommendations 60 days to tune them.', 'Updates your lists rows once a day, or when your lists change.', 'Works out your Recommended rows once a day.', 'Works out how each new title someone started was found: a row on their Home, a search, Continue Watching, and whether someone else here started it first. Also notes where each person watches, for the Trending rows.',
  'Finds new episodes and films for these rows once a day.', 'Looks up ratings so Kids and Teens rows can show new titles.', 'Looks up big releases and who is being remembered, for the daily rows.', 'Works out what’s on top on each streaming service, and what each genre folder starts with, for the Services and Genres rows.', 'Learns which titles each ready-made row holds, so Add a row can say “Because you watched or saved …”.', 'Works out each person’s year from their Trakt history and what they watched in their apps. It shows on their Activity from 26 Dec, and its ten titles take their first daily row until 10 Jan.', 'Sends each person with a real year to show one notification, if they turned notifications on.', 'Sends one notification when a film on someone’s watchlist that wasn’t out yet can be played, if they turned notifications on.', 'Checks that the lists behind the ready-made folders and rows are still there and not nearly empty.']);
assert.deepEqual(await work.locator('.jobs .job h3').allTextContents(), ['Updating Home', 'Homes ready to open', 'Telling apps to refresh', 'Clearing old activity', 'Trakt sync: apps to Trakt', 'Trakt sync: Trakt to apps', 'Keeping Trakt and MDBList matched',
  'Filling gaps in MDBList', 'Copying watch history', 'Keeping history safe', 'Syncing watchlists', 'Daily rows', 'My lists rows', 'Recommended rows', 'Measuring what Homes show', 'Up Next and New for you', 'Ratings for content limits', 'What’s going on in film', 'Services and Genres', 'Ready-made rows', 'Year in review', 'Telling people their year is ready', 'Telling people a saved film is out', 'Ready-made lists']);
assert.equal(await work.getByText(/^As each person plays, every 5 minutes/).count(), 0, 'not until asked');
// Trakt asked the hub to wait (one wait for the whole site, worker/trakt.ts, traktPause): the Trakt group says until when, first.
// A short wait (half an hour, counted in full as it begins: hold) comes several times on a usual day: no job needs a look, and
// Background work stays folded (owner, 9 Dec: learned:D-ST-1). Past three hours of waits today it does: the line says how many, the
// job shows under the line with an amber dot, the rest still folded behind Show jobs, and the warning says why.
await offMidnight(300); const today = new Date().toISOString().slice(0, 10), waitFor = seconds => sqlLocal(`INSERT INTO runs (job, at, count, since) VALUES ('trakt-pause', unixepoch() + ${seconds}, 1, unixepoch()) ON CONFLICT (job) DO UPDATE SET at = excluded.at, since = excluded.since; INSERT INTO runs (job, at, count) VALUES ('trakt-waited:${today}', unixepoch() + ${seconds}, ${seconds}) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = excluded.count`);
waitFor(1800); await owner.reload();
await work.locator('.background-state').getByText(/^All \d+ jobs on time · last ran at \d/).waitFor(); assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'false', 'a short wait: folded'); assert.equal(await work.locator('.job-group').count(), 0);
await openWork(); await work.locator('.group-head p').getByText(/^Trakt asked us to wait until \d[^.]*\. Nothing goes to Trakt before then\.$/).waitFor();
assert.equal(await work.locator('.jobs li.look').count(), 0, 'no job needs a look'); assert.equal(await work.locator('.background-trakt').count(), 0, 'under an hour: not said');
waitFor(4 * 3600); await owner.reload();
await work.locator('.background-state').getByText(/^1 job needs a look · last ran at \d/).waitFor(); assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'false', 'past three hours: still folded');
assert.equal(await work.locator('.job-group').count(), 0, 'the rest behind Show jobs'); assert.deepEqual(await work.locator('.jobs .job h3').allTextContents(), ['Trakt sync: apps to Trakt'], 'that job alone');
assert.equal(await work.locator('.jobs li.look .dot').count(), 1); await work.locator('.background-trakt.notice').waitFor();
for (const size of SIZES) await looked(owner, '5b-background-open', ...size, work);
await openWork(); await work.locator('.group-head p').getByText(/^Trakt asked us to wait until \d[^.]*\. Nothing goes to Trakt before then\.$/).waitFor();
assert.deepEqual(await work.locator('.jobs li.look h3').allTextContents(), ['Trakt sync: apps to Trakt'], 'in its place, once'); assert.ok(await work.locator('.jobs .job').count() > 10, 'all of them');
sqlLocal(`DELETE FROM runs WHERE job IN ('trakt-pause', 'trakt-waited:${today}')`); await owner.reload(); await work.locator('.background-state').getByText(/^All \d+ jobs on time/).waitFor(); assert.equal(await work.locator('.job-group').count(), 0, 'quiet again');
await openWork(); await work.locator('.group-head p').getByText('Nobody has a sync on yet.').waitFor();
// Someone whose history has not been able to come in for a day: it puts itself right, so it is no Needs a look line and nobody is told
// (owner, 11 Dec: learned:D-ST-2); Background work says it, by name, on the Trakt and MDBList group, with their bar under Copying watch
// history. (Made here directly in the local database; nothing runs it.)
{
  const who = sqlLocal('SELECT id, name FROM people ORDER BY created LIMIT 1')[0].results[0];
  sqlLocal(`INSERT INTO level (hub, person, why, work, total, done, at, next, failing, fault) SELECT hub, id, 'trakt', '{}', 40, 10, 0, 9000000000, unixepoch() - 7200, 'Trakt didn’t answer just now.' FROM people WHERE id = '${who.id}'`);
  // (It tries again by itself: two hours of it is nothing to say.)
  await owner.reload(); const needs = owner.locator('.card.needs'), STOPPED = `Copying ${who.name}’s watch history has stopped for now. It tries again by itself.`;
  await openWork(); await work.locator('.levels').waitFor(); assert.equal(await needs.count(), 0); await work.locator('.background-state').getByText(/^All \d+ jobs on time/).waitFor();
  sqlLocal(`UPDATE level SET failing = unixepoch() - 90000 WHERE person = '${who.id}'`); await owner.reload(); await openWork();
  await work.locator('.group-head .group-note').getByText(STOPPED, {exact: true}).waitFor(); assert.equal(await needs.count(), 0, 'no Needs a look line');
  // Background work's own line is about its jobs.
  await work.locator('.background-state').getByText(/^All \d+ jobs on time · last ran at \d/).waitFor();
  assert.equal(await work.locator('.levels').getByRole('progressbar').getAttribute('aria-valuenow'), '25'); await shot(owner, '5c-background-needs-a-look');
  // People, the first page the manager sees, says the same on top, and a player left paused that has used a thousand requests and
  // still does, by its device, never its title (api.test.mjs: which). Every line is its own link. A profile no app can sign in to an
  // hour after it was made is said too (answered so here); what waits by itself, as Trakt asking for time does, is not.
  const paused = (device, hours, heard, reports, pace) => sqlLocal(`INSERT INTO sittings (hub, person, item, started, device, playing, paused, since, updated, reports, pace, parts) SELECT hub, id, 'left-${device}', unixepoch() - 40000, '${device}', 1, 1, unixepoch() - ${hours * 3600}, unixepoch() - ${heard}, ${reports}, ${pace}, '0-900' FROM people WHERE id = '${who.id}'`);
  sqlLocal(`INSERT OR IGNORE INTO plays (hub, person, item, title, updated) SELECT hub, id, 'left-' || d, 'A Title Not Said', 0 FROM people, (SELECT 'Strand · Mac' AS d UNION SELECT 'Kitchen' UNION SELECT 'Bus') WHERE id = '${who.id}'`);
  paused('Strand · Mac', 4, 60, 1440, 90); paused('Kitchen', 2, 60, 700, 90); paused('Bus', 5, 300, 1800, 1);
  let until = 600, why = 'Trakt didn’t answer', outbox = 0;
  const waits = async route => {const got = await route.fetch(), body = await got.json(), one = body.hub.people.find(person => person.id === who.id), time = Math.floor(Date.now() / 1000); Object.assign(one, {ready: false, made: time - 4000, matching: {on: true, earlier: false, ask: false, good: 0, failing: time - 9000, why, waiting: time - 9000, queued: 3, until: time + until}}); if (body.hub.jobs) body.hub.jobs.waiting = outbox; await route.fulfill({response: got, json: body});};
  await owner.route('**/api/state', waits); await owner.goto(BASE + '/#/'); await owner.reload(); const look = owner.locator('.card.needs'), to = `#/person/${who.id}`;
  await look.getByText('Strand on Mac has been paused for 4 h and has used about 1,400 requests.', {exact: true}).waitFor();
  const lines = () => look.locator('li a').evaluateAll(all => all.map(one => [one.textContent, one.getAttribute('href')])), said = [['Their apps can’t sign in yet.', `${to}/connect`], ['Strand on Mac has been paused for 4 h and has used about 1,400 requests.', `${to}/connect`]];
  assert.deepEqual(await lines(), said, 'too few yet, one that only wakes, and a wait for Trakt are not said'); assert.ok(!(await look.textContent()).includes('A Title Not Said'));
  // Their name once, each of their lines beneath it.
  assert.deepEqual(await look.locator(':scope > ul > li > strong').allTextContents(), [who.name]);
  await owner.locator('ul.people li', {hasText: who.name}).getByText(/^Paused for \d h/).waitFor();
  for (const size of SIZES) await looked(owner, '5c-people-needs-a-look', ...size);
  // The same list on top of Status, and Background work says how many people it is about.
  await owner.goto(BASE + '/#/hub/status'); await needs.getByText(said[1][0], {exact: true}).waitFor(); assert.deepEqual(await lines(), said); await work.locator('.background-state').getByText(/^All \d+ jobs on time/).waitFor();
  assert.ok(await needs.evaluate(el => !!(el.compareDocumentPosition(document.querySelector('section.servers')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'Needs a look on top');
  for (const size of SIZES) await looked(owner, '5c-background-needs-a-look', ...size);
  // Told to wait no longer, Trakt still not answering is no line however long it lasts, as nobody can do anything about it (owner,
  // 11 Dec: learned:D-ST-2): Background work says it, once, on the Trakt group's line, and what waits for Trakt goes by itself. Trakt
  // refusing their account is not a line yet either (the owner decides who hears it), nor Trakt not answering on the group's line; a
  // key MDBList refuses is a line, whatever Trakt says.
  const group = work.locator('.group-head p'), NOT_ANSWERING = 'Trakt isn’t answering just now. The hub tries again by itself.';
  until = -60; await owner.reload(); await needs.getByText(said[1][0], {exact: true}).waitFor(); assert.deepEqual(await lines(), said, 'Trakt not answering is no line');
  await openWork(); await group.getByText(NOT_ANSWERING, {exact: true}).waitFor();
  outbox = 3; await owner.reload(); await openWork(); await group.getByText('3 changes waiting for Trakt. They go by themselves.', {exact: true}).waitFor();
  // (The paused player's line comes from a read of its own, after the page's: waited for, as after every reload here.)
  assert.equal(await work.getByText(/waiting for Trakt|waiting to send/).count(), 1, 'said once'); await needs.getByText(said[1][0], {exact: true}).waitFor(); assert.deepEqual(await lines(), said);
  outbox = 0; why = 'Trakt has locked this account. Trakt’s support can unlock it.'; await owner.reload(); await needs.getByText(said[1][0], {exact: true}).waitFor();
  assert.deepEqual(await lines(), said, 'not yet a line');
  await openWork(); await group.nth(1).waitFor(); assert.ok(!(await group.nth(1).textContent()).includes('answering'), 'a refusal is not Trakt not answering');
  // (MDBList not answering is no line either; its refusing their key is.)
  until = 600; why = 'MDBList isn’t taking requests from your key right now. If this lasts a day, paste a new key.'; await owner.reload(); await needs.getByText(said[1][0], {exact: true}).waitFor(); assert.deepEqual(await lines(), said, 'MDBList not answering is no line');
  why = 'MDBList refused this key. A new key from MDBList puts it right.'; await owner.reload(); await needs.getByText(said[1][0], {exact: true}).waitFor(); assert.deepEqual((await lines())[0], ['MDBList isn’t accepting their key.', `${to}/accounts`]);
  await owner.unroute('**/api/state', waits); sqlLocal(`DELETE FROM sittings WHERE item LIKE 'left-%'`); sqlLocal(`DELETE FROM plays WHERE item LIKE 'left-%'`);
  await owner.goto(BASE + '/#/hub/status'); await owner.reload(); await openWork(); await work.locator('.levels').waitFor(); assert.equal(await needs.count(), 0);
  // While it runs, the page reads the hub again every 30 seconds, so the bar moves without a reload; never while the page is
  // hidden, and no more once nothing runs. (A page of its own, on a clock the test moves on.)
  {
    const watch = await owner.context().newPage(), reads = []; watch.on('pageerror', error => errors.push(error.message));
    await watch.clock.install(); await watch.goto(BASE + '/#/hub/status'); await openWork(watch);
    const bar = watch.locator('.levels').getByRole('progressbar'), at = share => watch.waitForFunction(share => document.querySelector('.levels [role=progressbar]')?.getAttribute('aria-valuenow') === share, share);
    // (Opening the site also brings the apps in step once, which reads the hub again when done: let that finish first.)
    await bar.waitFor(); assert.equal(await bar.getAttribute('aria-valuenow'), '25'); await watch.waitForLoadState('networkidle');
    watch.on('request', request => {if (new URL(request.url()).pathname === '/api/state') reads.push(1);});
    sqlLocal(`UPDATE level SET done = 30 WHERE person = '${who.id}'`); await watch.clock.fastForward(31_000); await at('75');
    await watch.evaluate(() => Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}));
    sqlLocal(`UPDATE level SET done = 35 WHERE person = '${who.id}'`); let was = reads.length; await watch.clock.fastForward(31_000); await watch.waitForTimeout(800);
    assert.equal(reads.length, was, 'nothing read while the page is hidden'); assert.equal(await bar.getAttribute('aria-valuenow'), '75');
    await watch.evaluate(() => {delete document.hidden;}); await watch.clock.fastForward(31_000); await at('88');
    sqlLocal('DELETE FROM level'); await watch.clock.fastForward(31_000); await watch.locator('.levels').waitFor({state: 'detached'});
    was = reads.length; await watch.clock.fastForward(31_000); await watch.clock.fastForward(31_000); await watch.waitForTimeout(800);
    assert.equal(reads.length, was, 'nothing read once nothing runs'); await watch.close();
  }
  sqlLocal('DELETE FROM level'); await owner.reload(); await needs.waitFor({state: 'detached'});
}
// The day's allowance used up (a site's own, never the hub's budget, which the hub says itself): said in place of Loading.
{
  await offMidnight(300);
  // The day's allowance used up: the hub's own code cannot answer, so its host does, with a 429 or its error page naming 1027. The
  // site says so in place of Loading, or of the usual error; a 429 that is the hub's own (it always says why) is shown as before.
  const used = `Your hub has used today’s allowance. Apps work again ${RESET}. Nothing is lost.`, out = await owner.context().newPage(); out.on('pageerror', error => errors.push(error.message));
  await out.route('**/api/state', route => route.fulfill({status: 429, contentType: 'text/plain', body: 'error code: 1027'}));
  await out.goto(BASE + '/#/'); await resetShown(out.getByRole('alert'), used); await shot(out, '5e-used-up');
  await out.unroute('**/api/state'); await out.route('**/api/activity', route => route.fulfill({status: 503, contentType: 'text/html', body: '<html><body><h1>Error 1027</h1></body></html>'}));
  await out.goto(BASE + '/#/activity'); await out.reload(); await resetShown(out.locator('.toast'), used, false);
  await out.unroute('**/api/activity'); await out.route('**/api/activity', route => route.fulfill({status: 429, contentType: 'application/json', body: JSON.stringify({message: 'Too many tries. Wait ten minutes.'})}));
  await out.reload(); await toast(out).filter({hasText: 'Too many tries. Wait ten minutes.'}).waitFor(); await out.close();
  await vars({});
  await owner.goto(BASE + '/#/hub/status'); await owner.reload(); await work.locator('.background-state').waitFor();
}
// How the background work kept up, and how long Trakt held this copy today (worker/index.ts, trakt.ts: rows a day in `runs`, made here;
// learned:D-ST-3). Which step took the runs: work someone waits on, or fillers soaking up spare runs. Yesterday said from how long the
// work someone waits on waited for a run, against how long it may: nearly every run taken, most of them by fillers, is keeping up. That
// work waiting too long on each of the last three days, a warning with what helps, never naming the host: running every minute, by the
// setting's name, while it runs every five; a second copy once it runs every minute and still waits, and nothing for days that ran every
// five just after it was turned on, nor for days before runs were counted by step. Trakt's wait from a minute, a warning past three hours.
{
  await offMidnight(300); const day = back => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10), runs = (back, used, made = 288) => `('used:${day(back)}', 0, ${used}, ${made})`;
  const took = (back, step, n, waited = 0, threw = 0) => `('took:${day(back)}:${step}', 0, ${n}, ${threw}, ${waited})`, waits = (back, step, waited) => `UPDATE runs SET until = ${waited} WHERE job = 'took:${day(back)}:${step}'`;
  const line = work.locator('.background-runs'), trakt = work.locator('.background-trakt'), daily = work.locator('.background-day'), steps = work.locator('.background-took');
  // Three days of nearly every run taken (270 of 288), most by the kept copies and history copies; the syncs and picks never waited long.
  const days = [1, 2, 3].flatMap(back => [took(back, 'kept', 150), took(back, 'history', 40), took(back, 'match', 50, 600), took(back, 'foryou', 30, 3000, 1)]);
  sqlLocal(`DELETE FROM runs WHERE job LIKE 'used:%' OR job LIKE 'took:%' OR job LIKE 'trakt-waited:%'; INSERT INTO runs (job, at, count, since) VALUES ${runs(1, 270)}, ${runs(2, 270)}, ${runs(3, 270)};
    INSERT INTO runs (job, at, count, since, until) VALUES ${days.join(', ')}; INSERT INTO runs (job, at, count) VALUES ('trakt-waited:${day(0)}', 0, 7800)`);
  // Not falling behind, however many runs the fillers took: nothing said of it. Trakt's wait over an hour: said, not warned.
  await owner.reload(); await openWork(); await trakt.getByText('Trakt made the hub wait 2 h today; plays reached Trakt late.', {exact: true}).waitFor(); assert.equal(await line.count(), 0, 'fillers taking the runs: not falling behind');
  assert.equal(await trakt.evaluate(el => el.classList.contains('notice')), false, 'under three hours: said, not warned');
  await daily.getByText('Background work kept up yesterday, with room to spare.', {exact: true}).waitFor();
  assert.equal(await daily.getAttribute('title'), 'Of its 288 runs, 80 did work someone was waiting on, 190 did work with time to spare, and 18 had nothing to do.');
  // Yesterday's runs by job, the work someone was waiting on first, so the fillers read as fillers.
  assert.deepEqual(await steps.locator('p').allTextContents(), ['Yesterday’s runs, for work someone was waiting on: Trakt sync: Trakt to apps 50 · Daily rows 30 (1 didn’t finish).',
    'For work with time to spare: Homes ready to open 150 · Keeping history safe 40.', 'With nothing to do: 18.']);
  // The syncs waiting 40 minutes of the hour they may: only just. The day's picks 5 hours of the 4 they may: behind, with whose and how long.
  for (const [update, said] of [[waits(1, 'match', 2400), 'Background work only just kept up yesterday: Trakt sync: Trakt to apps waited up to 40 min to run.'], [waits(1, 'foryou', 18000), 'Background work fell behind yesterday: Daily rows waited up to 5 h to run.']]) {
    sqlLocal(update); await owner.reload(); await openWork(); await daily.getByText(said, {exact: true}).waitFor(); assert.equal(await line.count(), 0, 'one day: no warning');
  }
  // On each of the last three days: the warning, in place of the day's line.
  sqlLocal(`${waits(2, 'foryou', 16000)}; ${waits(3, 'match', 4000)}; UPDATE runs SET count = 11400 WHERE job = 'trakt-waited:${day(0)}'`);
  await owner.reload(); await line.getByText('The background work is falling behind: on each of the last 3 days, work someone was waiting for waited too long to run (yesterday Daily rows, up to 5 h). Running it every minute (RUN_EVERY_MINUTE) lets it keep up.', {exact: true}).waitFor();
  assert.ok(await line.evaluate(el => el.classList.contains('notice'))); assert.ok(!/cloudflare/i.test(await line.textContent())); assert.equal(await daily.count(), 0, 'the warning says it instead');
  await trakt.getByText(/^Trakt made the hub wait 3 h today; plays reached Trakt late\. That is more than usual/).waitFor(); assert.ok(await trakt.evaluate(el => el.classList.contains('notice')));
  // Both warnings show while folded, never opening the jobs; Trakt's is the sending job's, counted in the line and shown under it.
  assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'false'); await work.locator('.background-state').getByText(/^1 job needs a look · /).waitFor();
  assert.equal(await work.locator('.job-group').count(), 0); assert.deepEqual(await work.locator('.jobs li.look h3').allTextContents(), ['Trakt sync: apps to Trakt']);
  assert.equal(await steps.count(), 0, 'yesterday’s runs are behind Show jobs');
  await shot(owner, '5f-runs-and-trakt');
  // Turned on: the days that ran every five minutes say nothing more; three days every minute and still waiting, a second copy.
  const every = () => owner.evaluate(() => fetch('/api/state').then(answer => answer.json()).then(state => state.hub.jobs.every));
  assert.equal(await every(), 300, 'every five minutes, said to the page');
  await vars({RUN_EVERY_MINUTE: 'on'}); await owner.reload(); await work.locator('.background-state').waitFor(); await owner.waitForLoadState('networkidle'); assert.equal(await every(), 60, 'every minute');
  assert.equal(await line.count(), 0, 'just turned on: no warning for the days before');
  sqlLocal(`DELETE FROM runs WHERE job LIKE 'used:%'; INSERT INTO runs (job, at, count, since) VALUES ${runs(1, 1100, 1440)}, ${runs(2, 1050, 1440)}, ${runs(3, 1200, 1440)}`);
  await owner.reload(); await line.getByText('The background work is falling behind: on each of the last 3 days, work someone was waiting for waited too long to run (yesterday Daily rows, up to 5 h), even running every minute. Moving some people to a hub on a second copy of the site lets it keep up.', {exact: true}).waitFor();
  assert.ok(await line.evaluate(el => el.classList.contains('notice'))); assert.ok(!/cloudflare|RUN_EVERY_MINUTE/i.test(await line.textContent()));
  // Trakt's wait under an hour: not said.
  sqlLocal(`UPDATE runs SET count = 1800 WHERE job = 'trakt-waited:${day(0)}'`); await owner.reload(); await line.waitFor(); assert.equal(await trakt.count(), 0, 'under an hour: not said');
  await vars({});
  // Days from before runs were counted by step (25 Dec 2026), however busy: nothing said of them.
  sqlLocal(`DELETE FROM runs WHERE job LIKE 'used:%' OR job LIKE 'took:%'; INSERT INTO runs (job, at, count, since) VALUES ${runs(1, 280)}, ${runs(2, 280)}, ${runs(3, 280)}`);
  await owner.reload(); await work.locator('.background-state').waitFor(); await owner.waitForLoadState('networkidle'); await openWork();
  assert.equal(await line.count() + await daily.count() + await steps.count(), 0, 'counted before steps were: nothing said');
  sqlLocal("DELETE FROM runs WHERE job LIKE 'used:%' OR job LIKE 'took:%' OR job LIKE 'trakt-waited:%'"); await owner.reload(); await work.locator('.background-state').waitFor(); await owner.waitForLoadState('networkidle'); await openWork();
  assert.equal(await line.count() + await trakt.count() + await daily.count() + await steps.count(), 0, 'nothing to say: nothing said');
}
// The daily limit, with Pause playing in a person's and a group's Settings and under the daily budget for the hub: a share of that
// budget (Hub, Status, at the foot of Today), on a slider in steps of 5% whose far left is no limit, saved when it is let go (never while it
// moves). With no budget the slider cannot be moved and says why. Its words say what the share buys in hours of watching, follow
// where it comes from, and say how long until it starts again (00:00 UTC). Then what Today says above them.
{
  await offMidnight(300); const {id} = sqlLocal('SELECT id FROM hubs LIMIT 1')[0].results[0], day = new Date().toISOString().slice(0, 10);
  // What a share buys, in hours of watching: with no requests on record, at 400 an hour (worker/requests.ts, rateOf).
  sqlLocal('DELETE FROM requests_people');
  const after = `Past it, nothing new plays until the day starts again, ${RESET}; browsing still works.`, none = who => `No limit for ${who}. Move the slider to give a share of the hub’s daily budget.`;
  const row = owner.locator('.setting', {has: owner.getByRole('heading', {name: /^Daily limit/})}), slider = owner.getByLabel('Daily limit as a share of the hub’s budget'), hint = () => row.locator('p').innerText();
  const budget = owner.getByLabel('Daily budget in requests');
  const saved = () => owner.evaluate(async id => {const hub = (await (await fetch('/api/state')).json()).hub; return [hub.budget, hub.defaults.dailyShare, hub.groups.find(group => group.id === id).settings.dailyShare, hub.people.find(person => person.id === 'ada').settings.dailyShare];}, familyId);
  // A new hub starts with a budget of 20,000 and 40% for each person (data.ts, STARTING_BUDGET). Taken back to none for what follows.
  assert.deepEqual(await saved(), [20000, 40, undefined, undefined]);
  sqlLocal(`UPDATE hubs SET data = json_set(data, '$.budget', 0, '$.defaults.dailyShare', 0), version = version + 1 WHERE id = '${id}'`);
  // No budget yet (none set, and no allowance for the site): shown, not movable, and why.
  await owner.goto(BASE + '/#/hub/playback'); await owner.reload(); await owner.getByRole('heading', {name: 'Picking a stream'}).waitFor(); assert.equal(await slider.count(), 0, 'no longer under Playback');
  await owner.goto(BASE + '/#/hub/general'); await owner.getByRole('heading', {name: 'Backup', level: 2}).waitFor(); assert.equal(await budget.count() + await slider.count(), 0, 'no longer under General');
  await owner.goto(BASE + '/#/hub/status'); await openToday(); await slider.waitFor(); assert.ok(await slider.isDisabled());
  // Changed from the default this site ships with (40%): the hub's own line offers the way back, as a group's or person's does.
  await row.getByRole('button', {name: 'Reset Daily limit to default'}).waitFor(); assert.equal(await hint(), 'Set a daily budget for the hub first.');
  assert.equal(await row.locator('output').innerText(), 'No limit');
  // The budget, above it: a number, saved when the box is left. None is a choice of its own, so it reads as changed from the 20,000 a
  // hub starts with, as any other number does; reset puts that back, and the pill goes.
  const budgetReset = owner.locator('.setting', {has: owner.getByRole('heading', {name: /^Daily budget/})}).getByRole('button', {name: 'Reset Daily budget to default'});
  await budget.waitFor(); assert.equal(await budget.getAttribute('placeholder'), 'No budget'); await budgetReset.waitFor();
  await budget.fill('10000'); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [0, 0, undefined, undefined], 'nothing saved while typing');
  await budget.press('Enter'); await toast(owner).filter({hasText: 'Daily budget saved'}).waitFor(); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 0, undefined, undefined]);
  await budgetReset.click(); await toast(owner).filter({hasText: 'Back to the default'}).waitFor(); await budgetReset.waitFor({state: 'detached'});
  await owner.waitForFunction(() => document.querySelector('input[aria-label="Daily budget in requests"]').value === '20000');
  await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [20000, 0, undefined, undefined]);
  await budget.fill('10000'); await budget.press('Enter'); await budgetReset.waitFor(); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 0, undefined, undefined]);
  // 40% for everyone: 4,000 requests a day each, about 10 hours at 400 an hour. Nothing is saved while it moves.
  await slider.waitFor(); assert.ok(await slider.isEnabled()); assert.equal(await hint(), none('each person on this hub'));
  await slider.fill('40'); assert.match(await hint(), resetSaid(`40% · about 10 hours of watching a day. A share of the hub’s daily budget for each person on this hub, counted on their own. ${after}`, true, await pageNow(owner)));
  await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 0, undefined, undefined], 'nothing saved while it moves');
  await slider.blur(); await toast(owner).filter({hasText: 'Daily limit saved'}).waitFor(); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 40, undefined, undefined]); assert.equal(await row.getByRole('button', {name: 'Reset Daily limit to default'}).count(), 0, 'back at the default, nothing to reset');
  await owner.reload(); await openToday(); await slider.waitFor(); assert.equal(await slider.inputValue(), '40'); assert.equal(await row.locator('output').innerText(), '40%');
  // A group follows the hub's, said as the hub's.
  await owner.goto(BASE + `/#/group/${familyId}/settings`); await slider.waitFor(); assert.equal(await slider.inputValue(), '40'); assert.deepEqual(await owner.locator('.settings').first().locator('h3').evaluateAll(all => all.map(one => one.firstChild.textContent)), ['Name', 'Pause playing', 'Daily limit', 'Make a copy']);
  assert.match(await hint(), resetSaid(`40% · about 10 hours of watching a day. A share of the hub’s daily budget for each person on the hub, counted on their own. ${after}`, true, await pageNow(owner))); await row.locator('.from').getByText('Everyone', {exact: true}).waitFor();
  // A person's own: theirs alone, here moved with the keyboard (each key a step of 5%). No limit is the far left, on purpose, and
  // reset follows the group again.
  await owner.goto(BASE + '/#/person/ada/settings'); await slider.waitFor(); assert.match(await row.evaluate(one => one.previousElementSibling.textContent), /^Pause playing/); await slider.fill('5'); await slider.blur(); await toast(owner).filter({hasText: 'Daily limit saved'}).waitFor();
  assert.match(await hint(), resetSaid(`5% · about 1 hour of watching a day. A share of the hub’s daily budget for this person, counted on their own. ${after}`, true, await pageNow(owner))); await row.getByRole('button', {name: 'Reset Daily limit to Family'}).waitFor(); await shot(owner, '5f-daily-limit');
  await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 40, undefined, 5]);
  await slider.focus(); await owner.keyboard.press('ArrowRight'); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 40, undefined, 10]);
  for (const size of SIZES) await looked(owner, '5f-daily-limit', ...size);
  // Past it: People says so under their name. A daily limit is each person's own, so it says nothing of the hub's budget, however far past.
  sqlLocal(`INSERT INTO requests_people (day, hub, person, count) VALUES ('${day}', '${id}', 'ada', 1000)`);
  await owner.goto(BASE + '/#/'); await owner.reload(); const ada = owner.locator('ul.people li', {hasText: 'Ada'}); await ada.getByText('Past today’s limit', {exact: true}).waitFor(); assert.equal(await owner.locator('.card.needs li', {hasText: 'The hub '}).count(), 0);
  // Today, on Status: what is used of the budget today, when it starts again, then by person against their own limit, and this hub's
  // requests so far by app, each with its part of the whole. Every request, said as counted (learned:D-CO-9: the site's own count grows by
  // this page's requests, so the totals here are read to the hundred). 'site' is this site; an app not known is last, as Other, with what
  // it is; people with no count yet are not left out without a word. Quiet when fine (learned:D-ST-1):
  // with the hub well within its budget, only those near their limit (80%) or past it, the rest behind Show everyone, apps and the budget.
  sqlLocal(`DELETE FROM requests; INSERT INTO requests (day, hub, app, count) VALUES ('${day}', '${id}', 'Odin', 1800), ('${day}', '${id}', 'other', 100), ('${day}', '${id}', 'site', 500), ('${day}', '', 'site', 900)`);
  // (Someone else on the hub, whose apps have asked nothing yet today.)
  const another = async route => {const got = await route.fetch(), body = await got.json(); body.hub.people.push({...body.hub.people.find(person => person.id === 'ada'), id: 'zed', name: 'Zed'}); await route.fulfill({response: got, json: body});};
  await owner.route('**/api/state', another);
  await owner.goto(BASE + '/#/hub/status'); await owner.reload(); const today = owner.locator('section', {has: owner.getByRole('heading', {name: 'Today', exact: true})}).locator('.today'); assert.equal(await work.locator('.today').count(), 0); await today.getByRole('heading', {name: /^2,4\d\d of 10,000 used today$/}).waitFor();
  await today.getByRole('progressbar', {name: '24% of today’s budget used'}).waitFor(); await resetShown(today, `Starts again ${RESET}.`); assert.equal(await owner.getByText('requests of 10,000').count(), 0, 'said once');
  const more = today.locator('.today-toggle'), heads = () => today.locator('h4').allTextContents();
  // Ada is at her limit: listed, with Add 10% today; nobody else, no apps and no settings until asked.
  assert.deepEqual(await heads(), ['By person']); assert.deepEqual(await today.locator('li .level-head > span:first-child').allInnerTexts(), ['Ada']); await today.locator('li', {hasText: 'Ada'}).getByRole('button', {name: 'Add 10% today for Ada'}).waitFor();
  assert.equal(await more.innerText(), 'Show everyone, apps and the budget'); assert.equal(await more.getAttribute('aria-expanded'), 'false'); assert.equal(await budget.count(), 0, 'the settings are behind it too');
  for (const size of SIZES) await looked(owner, '5g-today-near', ...size, today.locator('xpath=..'));
  await more.click(); assert.equal(await more.innerText(), 'Show less'); assert.equal(await more.getAttribute('aria-expanded'), 'true'); assert.deepEqual(await heads(), ['By person', 'By app']); await budget.waitFor(); await slider.waitFor();
  assert.match(await owner.locator('.today-about').innerText(), resetSaid(`The most this hub uses in a day. Once it’s reached, nothing new plays until the day starts again, ${RESET}; browsing still works. A daily limit is a person’s share of it.`, true, await pageNow(owner)));
  assert.equal(await today.locator('ul').last().locator('li', {hasText: 'Other'}).locator('p').innerText(), 'Posters and the like, asked for by apps that don’t say which they are.'); assert.equal((await today.locator('ul').first().locator('li').last().innerText()).trim(), 'Everyone else: nothing yet today');
  for (const size of SIZES) await looked(owner, '5g-today', ...size, today.locator('xpath=..'));
  await owner.unroute('**/api/state', another);
  const names = await today.locator('li .level-head > span:first-child').allInnerTexts(), counts = await today.locator('li .level-head > span:last-child').allInnerTexts();
  assert.deepEqual(names, ['Ada', 'Odin', 'This site', 'Other'], 'people first, then apps');
  assert.match(counts[1], /^1,800 · 7[45]%$/); assert.equal(counts[0], '1,000 of 1,000', 'a person against their own limit (10% of 10,000)'); await today.getByRole('progressbar', {name: 'Ada: 100% of their daily limit'}).waitFor();
  assert.equal(await today.getByRole('progressbar', {name: 'Odin: 75%'}).count() + await today.getByRole('progressbar', {name: 'Odin: 74%'}).count(), 1);
  assert.equal(await today.getByRole('link', {name: 'Ada', exact: true}).getAttribute('href'), '#/person/ada');
  assert.ok(!/—|cloudflare/i.test(await today.innerText())); await shot(owner, '5g-today');
  // Reached: a line of its own under Needs a look, with Add 10% today beside it; pressed, a tenth of her limit more for today only, and she
  // is no longer past it. Near it still, Today offers the same, as often as wanted.
  await owner.goto(BASE + '/#/'); await owner.reload(); const need = owner.locator('.card.needs li.with-action', {hasText: 'Reached today’s limit.'}); await need.waitFor();
  assert.equal(await need.getByRole('link', {name: 'Reached today’s limit.'}).getAttribute('href'), '#/person/ada/settings'); for (const size of SIZES) await looked(owner, '5h-needs-limit', ...size);
  // Said in place, the Reached line gone (she is under her limit now), and the button is Add 10% more.
  await need.getByRole('button', {name: 'Add 10% today for Ada'}).click(); const added = owner.locator('.card.needs li.with-action', {hasText: 'Added 100 for today'});
  await added.getByText('Added 100 for today: 1,000 of 1,100 used', {exact: true}).waitFor(); await owner.locator('.card.needs').getByText('Reached today’s limit.').waitFor({state: 'detached'});
  await added.getByRole('button', {name: 'Add 10% more for Ada'}).waitFor(); for (const size of SIZES) await looked(owner, '5h-needs-limit-added', ...size);
  await owner.locator('ul.people li', {hasText: 'Ada'}).getByText('Past today’s limit', {exact: true}).waitFor({state: 'detached'});
  assert.equal(await owner.locator('.card.needs a', {hasText: 'Reached today’s limit.'}).count(), 0, 'under her limit: the Reached line is gone');
  await owner.goto(BASE + '/#/hub/status'); const adaToday = today.locator('li', {hasText: 'Ada'}); await adaToday.getByText('1,000 of 1,100, 100 added today', {exact: true}).waitFor();
  await adaToday.getByRole('button', {name: 'Add 10% today for Ada'}).click(); await adaToday.getByText('1,000 of 1,200, 200 added today', {exact: true}).waitFor();
  await adaToday.getByText('Added 100 for today: 1,000 of 1,200 used', {exact: true}).waitFor(); await adaToday.getByRole('button', {name: 'Add 10% more for Ada'}).waitFor(); await shot(owner, '5g-today-added');
  sqlLocal(`UPDATE requests_people SET extra = 0`);
  // The hub at its daily budget (worker/requests.ts, the cap): a line of its own on top of Needs a look, on People and in Health's one card
  // with the servers' lines, saying when plays come back in this browser's time, linked to the budget, with Add 10% today for the hub;
  // pressed, a tenth of the budget more for today, said in place as a person's is, the Reached line gone, the button then Add 10% more,
  // and Today counts against the budget with it.
  // Before it, past 80% of it (learned:D-CO-1, 29 Dec): the same place, saying how much of it is used and left (as Today says it) and when the
  // count starts again, with Add 10% today for the hub; the reached line takes its place once at it.
  sqlLocal(`DELETE FROM requests; INSERT INTO requests (day, hub, app, count) VALUES ('${day}', '${id}', 'Odin', 8500)`);
  await owner.goto(BASE + '/#/'); await owner.reload(); const nearing = owner.locator('.card.needs > ul > li.with-action', {hasText: 'The hub has used'}); await nearing.waitFor();
  assert.match(await nearing.getByRole('link').innerText(), /^The hub has used 8,5\d\d of today’s 10,000, with 1,[45]\d\d left\. It resets in (under an hour|about an hour|about \d+ hours)\.$/);
  assert.equal(await nearing.getByRole('link').getAttribute('href'), '#/hub/status'); await nearing.getByRole('button', {name: 'Add 10% today for the hub'}).waitFor();
  assert.equal(await owner.locator('.card.needs > ul > li').first().evaluate(el => el.classList.contains('with-action')), true, 'on top'); await shot(owner, '5h-needs-hub-near');
  sqlLocal(`DELETE FROM requests; INSERT INTO requests (day, hub, app, count) VALUES ('${day}', '${id}', 'Odin', 10000)`);
  await owner.goto(BASE + '/#/'); await owner.reload(); await nearing.waitFor({state: 'detached'}); const capped = owner.locator('.card.needs > ul > li.with-action', {hasText: 'The hub reached today’s budget.'}); await capped.waitFor();
  assert.match(await capped.getByRole('link').innerText(), resetSaid(`The hub reached today’s budget. Plays start again ${RESET}.`, true, await pageNow(owner))); assert.equal(await capped.getByRole('link').getAttribute('href'), '#/hub/status');
  assert.equal(await owner.locator('.card.needs > ul > li').first().evaluate(el => el.classList.contains('with-action')), true, 'on top'); await shot(owner, '5h-needs-hub');
  await owner.goto(BASE + '/#/hub/status'); await capped.waitFor(); assert.equal(await owner.locator('.card.needs').count(), 1, 'one Needs a look on Health');
  // At its budget (as near it, 80%), Today shows everything by itself: everyone, the apps and the settings.
  assert.equal(await more.getAttribute('aria-expanded'), 'true', 'open by itself'); assert.deepEqual(await heads(), ['By person', 'By app']); await budget.waitFor();
  for (const size of SIZES) await looked(owner, '5g-today-open', ...size, today.locator('xpath=..'));
  assert.match(await owner.locator('.card.needs > ul > li').first().getByRole('link').innerText(), resetSaid(`The hub reached today’s budget. Plays start again ${RESET}.`, true, await pageNow(owner)), 'on top on Health');
  await capped.getByRole('button', {name: 'Add 10% today for the hub'}).click(); const hubGiven = owner.locator('.card.needs > ul > li.with-action', {hasText: 'to today’s budget'});
  await hubGiven.getByText(/^Added 1,000 to today’s budget: 10,0\d\d of 11,000 used$/).waitFor(); await capped.waitFor({state: 'detached'});
  await today.getByRole('heading', {name: /^10,0\d\d of 11,000 used today$/}).waitFor(); await resetShown(today, `1,000 added today. Starts again ${RESET}.`);
  await hubGiven.getByRole('button', {name: 'Add 10% more for the hub'}).click(); await hubGiven.getByText(/^Added 1,000 to today’s budget: 10,0\d\d of 12,000 used$/).waitFor();
  await today.getByRole('heading', {name: /^10,0\d\d of 12,000 used today$/}).waitFor(); await shot(owner, '5h-needs-hub-added');
  // Today offers the same, under the hub's own count (owner, 29 Dec; learned:D-CO-1): near its budget (80%) or at it, the same action
  // and words, said in place there once pressed.
  const hubToday = today.locator(':scope > .today-more'); await hubToday.getByRole('button', {name: 'Add 10% today for the hub'}).click();
  await hubToday.getByText(/^Added 1,000 to today’s budget: 10,0\d\d of 13,000 used$/).waitFor(); await hubToday.getByRole('button', {name: 'Add 10% more for the hub'}).waitFor();
  await today.getByRole('heading', {name: /^10,0\d\d of 13,000 used today$/}).waitFor(); await shot(owner, '5g-today-hub-added');
  sqlLocal(`DELETE FROM requests_people WHERE person = '#hub'; DELETE FROM requests WHERE hub = '${id}'`);
  // Nobody near their limit and the hub well within its budget: the headline alone, with the button; a tap shows the rest and the
  // settings, another folds them (a keyboard's Enter the same).
  const calm = async route => {const got = await route.fetch(), body = await got.json(); body.hub.today = {apps: [{app: 'Odin', count: 500}], people: [{id: 'ada', count: 100}]}; delete body.hub.reached; await route.fulfill({response: got, json: body});};
  await owner.route('**/api/state', calm); await owner.reload(); await today.getByRole('heading', {name: '500 of 10,000 used today', exact: true}).waitFor();
  assert.deepEqual(await heads(), []); assert.equal(await today.locator('li').count(), 0); assert.equal(await more.getAttribute('aria-expanded'), 'false'); assert.equal(await budget.count(), 0);
  assert.equal(await today.locator(':scope > .today-more').count(), 0, 'well within its budget: no Add 10% today for the hub');
  for (const size of SIZES) await looked(owner, '5g-today-quiet', ...size, today.locator('xpath=..'));
  await more.focus(); await owner.keyboard.press('Enter'); await budget.waitFor(); assert.deepEqual(await heads(), ['By person', 'By app']); assert.equal(await today.locator('li', {hasText: 'Ada'}).locator('.level-head > span:last-child').innerText(), '100 of 1,000');
  await owner.keyboard.press('Enter'); await budget.waitFor({state: 'detached'}); assert.deepEqual(await heads(), []);
  await owner.unroute('**/api/state', calm);
  // Today's pace (worker/requests.ts, paceOf; learned:D-CO-4): a faint stretch of the bar to where the day ends at today's pace, said to a
  // screen reader with the bar; only when that is past the budget, a line saying when it runs out, as a length of time (learned:D-CO-2).
  // Before enough of the day is done, neither.
  const pacing = pace => async route => {const got = await route.fetch(), body = await got.json(); body.hub.today = {apps: [{app: 'Odin', count: 3000}], people: [], pace}; delete body.hub.reached; await route.fulfill({response: got, json: body});};
  const paceLine = today.locator('.today-pace'), stretch = today.locator('.bar .pace');
  for (const [pace, check] of [
    [{end: 8000, out: null}, async () => {await today.getByRole('progressbar', {name: '30% of today’s budget used, about 80% by the end of the day at today’s pace', exact: true}).waitFor(); assert.equal(await stretch.evaluate(el => el.style.width), '80%'); assert.equal(await paceLine.count(), 0, 'within the budget: no line');}],
    [{end: 14_000, out: Math.round(await owner.evaluate(() => Date.now()) / 1000) + 5 * 3600}, async () => {
      await paceLine.getByText('At today’s pace, it runs out in about 5 hours.', {exact: true}).waitFor(); assert.equal(await stretch.evaluate(el => el.style.width), '100%');
      await today.getByRole('progressbar', {name: '30% of today’s budget used, about 100% by the end of the day at today’s pace', exact: true}).waitFor(); await resetShown(today, `Starts again ${RESET}.`);
      assert.ok(!/—/.test(await today.innerText())); for (const size of SIZES) await looked(owner, '5g-today-pace', ...size, today.locator('xpath=..'));}],
    [null, async () => {await today.getByRole('progressbar', {name: '30% of today’s budget used', exact: true}).waitFor(); assert.deepEqual([await stretch.count(), await paceLine.count()], [0, 0]);}],
  ]) {
    const route = pacing(pace); await owner.route('**/api/state', route); await owner.reload(); await today.getByRole('heading', {name: '3,000 of 10,000 used today', exact: true}).waitFor();
    await check(); await owner.unroute('**/api/state', route);
  }
  // A person's lead (src/data.ts, leadOf; learned:D-CO-7): a faint stretch of their bar to where their count is headed, and, when that
  // passes their limit, one line. Playing: before the title ends, at the play's own rate, with Add 10% today beside it (under 80% too)
  // and a line on Needs a look; an app busy while nothing plays (30 minutes at 10 a minute or more by the hour counts): the app and what
  // stops it, without Add 10%; nothing on: neither, and Ada folded away under 80%. Ada's limit here is 1,000 (10% of 10,000).
  {
    const now = Math.round(await owner.evaluate(() => Date.now()) / 1000), early = now % 86_400 < 1800;
    const leading = ({hours, sittings, devices}) => async route => {
      const got = await route.fetch(), body = await got.json();
      if (route.request().url().endsWith('/api/activity')) {body.now = now; body.sittings = sittings; return route.fulfill({response: got, json: body});}
      body.hub.today = {apps: [{app: 'Odin', count: 3000}], people: [{id: 'ada', count: 700, ...(hours ? {hours} : {})}], at: now}; delete body.hub.reached;
      const ada = body.hub.people.find(person => person.id === 'ada'); ada.devices = devices ?? []; await route.fulfill({response: got, json: body});
    };
    const play = {person: 'ada', item: 'tt0000001', title: 'The Long Night', detail: '', device: 'Strand · Mac', started: now - 600, updated: now - 5, playing: 1, position: 600, duration: 7200, sent: 600};
    const adaLi = today.locator('li', {hasText: 'Ada'}), line = adaLi.locator('.lead-line'), lean = adaLi.locator('.bar .pace');
    for (const [name, fixture, check] of [
      ['playing', {sittings: [play]}, async () => {
        // 60 a minute (600 reports in its 10 minutes) from 700: the rest of her 1,000 in 5 minutes, well before the film's last 1 h 50 min.
        await line.getByText('At this pace, their limit runs out before The Long Night ends.', {exact: true}).waitFor(); assert.equal(await lean.evaluate(el => el.style.width), '100%');
        await adaLi.getByRole('progressbar', {name: 'Ada: 70% of their daily limit used, about 100% by the end of The Long Night', exact: true}).waitFor();
        await adaLi.getByRole('button', {name: 'Add 10% today for Ada'}).waitFor();
        const last = owner.locator('.card.needs li.with-action', {hasText: 'Last play today, likely'}); await last.getByText('Last play today, likely: their limit runs out before The Long Night ends.').waitFor();
        await last.getByRole('button', {name: 'Add 10% today for Ada'}).waitFor(); assert.equal(await last.count(), 1, 'one line'); assert.ok(!/—/.test(await today.innerText()));
        for (const size of SIZES) await looked(owner, '5g-today-lead', ...size, today.locator('xpath=..'));}],
      ['busy', {hours: [10_000, 10_000, 10_000], sittings: [], devices: [{id: 'nuvio-mac', app: 'Nuvio', name: 'Mac', seen: 'now', used: now - 60}]}, async () => {
        if (early) return; // The day's first half hour: never busy (Fable's false alarms; tests/api.test.mjs).
        await line.getByText(/^Nuvio on their Mac is busy while nothing plays\. Leaving that screen or closing the app saves their limit, which runs out in (under an hour|about an hour|about \d{1,2} hours) at this pace\.$/).waitFor();
        await adaLi.getByRole('progressbar', {name: 'Ada: 70% of their daily limit used, about 100% by the time it starts again', exact: true}).waitFor();
        assert.equal(await adaLi.getByRole('button', {name: 'Add 10% today for Ada'}).count(), 0, 'more for today only feeds an app left busy');
        assert.equal(await owner.locator('.card.needs li', {hasText: 'Last play today'}).count(), 0);}],
      ['none', {sittings: []}, async () => {
        await today.getByRole('heading', {name: '3,000 of 10,000 used today', exact: true}).waitFor(); await owner.waitForTimeout(300);
        assert.equal(await adaLi.count(), 0, 'under 80% and nothing headed past it: folded away'); assert.equal(await owner.locator('.card.needs li', {hasText: 'Last play today'}).count(), 0);}],
    ]) {
      const route = leading(fixture); await owner.route('**/api/state', route); await owner.route('**/api/activity', route); await owner.reload();
      await today.getByRole('heading', {name: '3,000 of 10,000 used today', exact: true}).waitFor(); await check();
      await owner.unroute('**/api/state', route); await owner.unroute('**/api/activity', route); void name;
    }
  }
  // Back to no limit: Ada's own far left, then reset to the group's; the hub's far left; the budget emptied.
  await owner.goto(BASE + '/#/person/ada/settings'); await slider.waitFor(); await slider.fill('0'); await slider.blur(); await toast(owner).filter({hasText: 'No daily limit'}).waitFor();
  assert.equal(await hint(), none('this person')); await owner.waitForTimeout(1200); assert.deepEqual(await saved(), [10000, 40, undefined, 0]);
  await row.getByRole('button', {name: 'Reset Daily limit to Family'}).click(); await owner.waitForTimeout(1200); assert.equal(await slider.inputValue(), '40'); assert.deepEqual(await saved(), [10000, 40, undefined, undefined]);
  await owner.goto(BASE + '/#/hub/status'); await openToday(); await slider.waitFor(); await slider.fill('0'); await slider.blur(); await toast(owner).filter({hasText: 'No daily limit'}).waitFor(); await owner.waitForTimeout(1200);
  await budget.waitFor(); await budget.fill(''); await budget.press('Enter'); await toast(owner).filter({hasText: 'No daily budget'}).waitFor(); await owner.waitForTimeout(1200);
  assert.deepEqual(await saved(), [0, 0, undefined, undefined]); sqlLocal("DELETE FROM requests_people; DELETE FROM requests WHERE app <> 'site'");
  await owner.goto(BASE + '/#/hub/status'); await owner.reload(); await work.locator('.background-state').waitFor();
}
await openWork(); await work.getByRole('button', {name: 'How often each runs'}).click();
await job('Copying watch history').getByText('Not run yet').waitFor(); await job('Copying watch history').getByText('when someone turns a sync on').waitFor();
// The section headings of Hub, Status, kept to hold the preview's against (further down: the preview is this same page).
const generalHeads = page => page.locator('main h2, main .accounts:not(.jobs) > li > div > h3').allTextContents(), realGeneral = await generalHeads(owner);
// Trakt sync has two rows, one for each direction, and each says it is only for people with sync on.
const SENDING = 'Trakt sync: apps to Trakt', BRINGING = 'Trakt sync: Trakt to apps';
await job(SENDING).getByText(/^As each person plays, every 5 minutes, and the daily send from \d[^;]+\.$/).waitFor();
await job(SENDING).getByText(/^Ran today at \d/).waitFor(); await job(SENDING).getByText(/^next run in \d min$/).waitFor();
// Trakt sync takes one person each run: about every 20 minutes each, and longer once more than four people sync (tests/aiom.test.mjs).
await job(BRINGING).getByText('One person at a time, so it takes longer once more than four people sync.', {exact: true}).waitFor(); await job(BRINGING).getByText('Nobody has it on yet').waitFor(); await job(BRINGING).getByText('once someone turns it on').waitFor();
await job('Filling gaps in MDBList').getByText(/^Every day from \d[^;]+\.$/).waitFor(); await job('Filling gaps in MDBList').getByText('Nobody has MDBList sync on yet').waitFor(); await job('Filling gaps in MDBList').getByText('once someone does').waitFor();
assert.equal(await work.getByText(/matching|scrobbl|progress/i).count(), 0);
await job('Keeping Trakt and MDBList matched').getByText(/^Every day at \d[^;]+\.$/).waitFor(); await job('Keeping Trakt and MDBList matched').getByText('Not run yet').waitFor(); await job('Keeping Trakt and MDBList matched').getByText(/^next run (today|tomorrow)$/).waitFor();
// Recommended rows the hub works out itself: from four (UTC), so this run before then left it be.
await job('Recommended rows').getByText(/^Waits for \d[^;]+ each day, and for a change to someone’s content limit or Watched titles\.$/).waitFor(); await job('Recommended rows').getByText('Not run yet').waitFor(); await job('Recommended rows').getByText(/^next run in \d min$/).waitFor();
await work.scrollIntoViewIfNeeded(); await shot(owner, '5b-background');
// The cron run cleared what Activity noted half a year ago. Lists behind the ready-made folders that are gone or nearly empty, and
// services a source did not answer for, are named (made so here in the answer: nothing reads MDBList or TMDB in this part).
await job('Clearing old activity').getByText(/^Ran (today|yesterday) at \d/).waitFor();
{
  const named = async route => {const got = await route.fetch(), body = await got.json(); Object.assign(body.hub.jobs, {listsAt: Math.floor(Date.now() / 1000) - 3600, listsChecked: Math.floor(Date.now() / 1000) - 3600, listsUnknown: 1, listsBad: ['Genres: Anime (gone)', 'Star Wars: Movies (5 titles)'], servicesAt: Math.floor(Date.now() / 1000) - 600, servicesMissed: ['Netflix', 'Prime Video']}); await route.fulfill({response: got, json: body});};
  await owner.route('**/api/state', named); await owner.reload();
  // A list gone: that job needs a look, shown under the line, folded. (Not every source answering is said, not counted: it stood in.)
  await work.locator('.background-state').getByText(/^1 job needs a look · /).waitFor(); assert.deepEqual(await work.locator('.jobs li.look h3').allTextContents(), ['Ready-made lists']);
  assert.equal(await jobsToggle.getAttribute('aria-expanded'), 'false'); assert.equal(await work.locator('.job-group').count(), 0);
  await job('Ready-made lists').getByText(/ · 2 gone or nearly empty: Genres: Anime \(gone\), Star Wars: Movies \(5 titles\) · 1 didn’t answer$/).waitFor();
  await openWork(); await job('Services and Genres').getByText(/ · not every source answered for Netflix and Prime Video$/).waitFor();
  for (const size of SIZES) await looked(owner, '5b-background-lists', ...size, work);
  await owner.unroute('**/api/state', named); await owner.reload();
}
// Advanced (Hub, General): behind the password again, then one line a setup, grouped, its keys folded away until asked for.
await owner.goto(BASE + '/#/hub/general'); const advanced = owner.locator('section', {has: owner.getByRole('heading', {name: 'Advanced'})});
await advanced.getByRole('button', {name: 'Show'}).click(); await advanced.getByLabel('Your password').fill('correct horse'); await advanced.getByRole('button', {name: 'Show'}).click();
await advanced.getByRole('heading', {name: 'Shared'}).waitFor(); assert.equal(await advanced.locator('.creds code').count(), 0, 'keys start folded');
if (await advanced.getByRole('button', {name: 'Keys'}).count()) {await advanced.getByRole('button', {name: 'Keys'}).first().click(); await advanced.locator('.creds code').first().waitFor();}
await advanced.scrollIntoViewIfNeeded(); await shot(owner, '5e-advanced');
// Each person's own setup, joined (Ada) or not (Ben), with its way in. (The setups are made so here in the answer: no player setups
// are made in this part.)
{
  const own = async route => {const got = await route.fetch(), body = await got.json(); body.own = [{name: 'Ada', group: false, player: true, open: 'https://aiometadata.example/stremio/00000000-0000-4000-8000-000000000002/configure', id: '00000000-0000-4000-8000-000000000002', password: 'not-a-real-one-either'}, {name: 'Ben', group: false, player: true, open: 'https://aiometadata.example/stremio/00000000-0000-4000-8000-000000000001/configure', id: '00000000-0000-4000-8000-000000000001', password: 'not-a-real-one'}]; await route.fulfill({response: got, json: body});};
  // (Hidden again, the password is asked for at once.)
  await owner.route('**/api/hub/advanced', own); await advanced.getByRole('button', {name: 'Hide'}).click();
  await advanced.getByLabel('Your password').fill('correct horse'); await advanced.getByRole('button', {name: 'Show'}).click();
  // Everyone's, joined or not: whoever runs the hub keeps them working, and is told so.
  await advanced.getByText(/ Each holds that person’s own Trakt and MDBList: you can see them because the hub keeps them working\. Each person sees their own\.$/).waitFor();
  assert.deepEqual(await advanced.getByRole('link', {name: /^Open (Ada|Ben)$/}).evaluateAll(all => all.map(one => one.getAttribute('aria-label'))), ['Open Ada', 'Open Ben']);
  for (const size of SIZES) await looked(owner, '5e-advanced-joined', ...size, advanced);
  await owner.unroute('**/api/hub/advanced', own); await advanced.getByRole('button', {name: 'Hide'}).click();
}
// The Home a new hub starts with, top to bottom: act on it tonight (New for you, on, then the Watchlist), chosen for you, what's
// popular, browse, evergreen, look back, with the five pick places among them; Up Next and the Popular rows off at the end.
await owner.goto(BASE + '/#/hub'); await owner.locator('.rows .row').first().waitFor();
// The two keys the rows are built from sit on Hub, Home above the rows (Catalogs); Sources keeps the debrid accounts, the stream
// sources and how a stream is listed.
{
  const keys = owner.locator('.accounts.catalogs'); assert.deepEqual(await keys.locator('li > div > h3').allTextContents(), ['TMDB', 'MDBList']);
  assert.ok(await keys.evaluate(list => !!(list.compareDocumentPosition(document.querySelector('.rows')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'above the rows');
  await keys.locator('li', {hasText: 'TMDB'}).getByText('Builds the Home rows.', {exact: true}).waitFor();
  await owner.goto(BASE + '/#/hub/sources'); await owner.getByRole('heading', {name: 'Stream sources'}).waitFor();
  assert.equal(await owner.getByRole('heading', {name: 'Catalogs'}).count(), 0); assert.equal(await owner.getByRole('heading', {name: 'TMDB', exact: true}).count(), 0);
  assert.deepEqual(await owner.locator('main h3.sub').allTextContents(), ['Debrid accounts', 'Subtitles', 'Stream sources', 'How a stream is listed']);
  // Another debrid account is connected from the shared add, opened in a sheet as a form with choices is (learned:D-UI-6): the services
  // not connected yet, the key, and where to get an account; no Cancel (the sheet's × closes it). A refusal is said in the form, which
  // stays open; connected, it closes and the account is listed. (Disconnected again, to leave the hub as it was.)
  {
    const debrid = owner.locator('main ul.accounts').first(), names = () => debrid.locator('li > div > h3').allTextContents(), had = await names();
    await owner.getByRole('button', {name: '+ Connect a debrid account', exact: true}).click(); const debridSheet = owner.getByRole('dialog', {name: 'Connect a debrid account'}), form = debridSheet.getByRole('form', {name: 'Connect a debrid account'});
    assert.equal(await owner.evaluate(() => document.activeElement?.id), 'debrid-service', 'the first field has the focus');
    assert.equal(await form.evaluate(node => !!node.closest('dialog.sheet[open]')), true, 'in a sheet, not in place'); assert.equal(await form.getByRole('button', {name: 'Cancel'}).count(), 0, 'no Cancel');
    assert.ok((await form.getByLabel('Service').locator('option').allTextContents()).every(name => !had.includes(name)), 'only services not connected yet');
    await form.getByLabel('Service').selectOption('Premiumize'); await form.getByRole('link', {name: 'Get one here'}).waitFor(); assert.equal(await form.getByRole('button', {name: 'Connect', exact: true}).isDisabled(), true);
    await owner.route('**/api/services/**', route => route.fulfill({status: 400, contentType: 'application/json', body: JSON.stringify({message: 'Paste the key'})}));
    await form.getByLabel('API key').fill('not-a-key'); await form.getByRole('button', {name: 'Connect', exact: true}).click(); await form.getByRole('alert').filter({hasText: 'Paste the key'}).waitFor();
    await owner.unroute('**/api/services/**'); await form.getByRole('button', {name: 'Connect', exact: true}).click(); await toast(owner).filter({hasText: 'Premiumize connected'}).waitFor(); await form.waitFor({state: 'detached'});
    await owner.waitForFunction(() => [...document.querySelectorAll('main ul.accounts')][0]?.textContent.includes('Premiumize')); assert.deepEqual(await names(), [...had, 'Premiumize']);
    await debrid.locator('li', {hasText: 'Premiumize'}).getByRole('button', {name: 'Disconnect'}).click(); await owner.getByRole('dialog', {name: 'Disconnect Premiumize?'}).getByRole('button', {name: 'Disconnect'}).click();
    await toast(owner).filter({hasText: 'Premiumize disconnected'}).waitFor(); await owner.waitForFunction(() => !document.querySelector('main ul.accounts')?.textContent.includes('Premiumize'));
    // A connected account's Replace key opens its field in place, closed as one is (learned:D-UI-6): Escape, focus back on Replace key.
    const replaceKey = debrid.locator('li').first().getByRole('button', {name: 'Replace key'}); await replaceKey.click(); const newKey = debrid.getByLabel(/^New .+ key$/);
    await newKey.waitFor(); await newKey.press('Escape'); await newKey.waitFor({state: 'detached'}); await focusOn(owner, replaceKey, 'focus back on Replace key');
    if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await owner.getByRole('button', {name: '+ Connect a debrid account', exact: true}).click(); await form.scrollIntoViewIfNeeded(); await owner.screenshot({path: `${shots}/debrid-connect-${width}.png`}); await debridSheet.getByRole('button', {name: 'Close'}).click(); await debridSheet.waitFor({state: 'detached'});}
    if (shots) await owner.setViewportSize({width: 390, height: 844});
  }
  // A custom source shows its manifest's description, not "Added by link.", both when added and when saved before descriptions.
  {
    const pithos = 'https://pithos.miraclx.workers.dev/c/testtoken0123456789/manifest.json', desc = 'MovieBox streams. Direct CDN links with the Referer they require.';
    const meta = route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({name: 'Pithos', description: desc})});
    await owner.route('**/api/addon-name*', meta);
    await owner.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); body.hub.addons.push({id: 'custom-oldpithos', name: 'Pithos', note: 'Added by link.', custom: true, url: pithos}); await route.fulfill({response: got, json: body}).catch(() => {});});
    const noteOf = row => row.locator('div > small:not(.addon-trouble)').first().evaluate(el => el.firstChild?.textContent ?? '');
    await owner.reload(); const saved = owner.locator('.addons li', {hasText: 'Pithos'});
    await saved.waitFor(); await owner.waitForFunction(desc => [...document.querySelectorAll('.addons li small')].some(el => el.firstChild?.textContent === desc), desc);
    assert.equal(await noteOf(saved), desc); assert.equal(await saved.getByText(/Added by link/).count(), 0); assert.equal(await saved.getByRole('button', {name: 'Remove'}).count(), 1);
    await owner.unroute('**/api/state'); await owner.reload(); await owner.getByRole('heading', {name: 'Stream sources'}).waitFor();
    await owner.getByRole('button', {name: '+ Add a source by link', exact: true}).click(); const field = owner.getByLabel('Addon link'); await field.fill(pithos); await field.press('Enter');
    const added = owner.locator('.addons li', {hasText: 'Pithos'}); await added.waitFor();
    await owner.waitForFunction(desc => [...document.querySelectorAll('.addons li small')].some(el => el.firstChild?.textContent === desc), desc);
    assert.equal(await noteOf(added), desc); assert.equal(await added.getByText(/Added by link/).count(), 0); await added.getByRole('button', {name: 'Remove'}).click();
    await toast(owner).filter({hasText: 'Pithos removed'}).waitFor(); await added.waitFor({state: 'detached'}); await owner.unroute('**/api/addon-name*'); await owner.waitForTimeout(900);
  }
  // What each source did for the hub (learned:D-AD-4, D-AD-5, amended 28 Dec), read once as Sources opens: one bar of the hub's plays by
  // source over the list, each part its share in its source's own colour, the most first, plays from a source no longer listed as
  // Other, and a legend of each name and share; a sentence on each source saying what it did (played, never played, no streams, off),
  // and a warning only when it failed. Most plays first, those off last. The hub's own sources say what they are in a plain line (the
  // torrent ones naming the debrid account they play through); a source added by link keeps its own description. The window is said
  // once under them, each count's own while they differ.
  {
    const desc = 'MovieBox streams for Stremio.', id = 'custom-countedpithos'; let debrid = '';
    await owner.route('**/api/addon-name*', route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({name: 'Pithos', description: desc})}));
    await owner.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); debrid = body.hub.defaults.debrid; body.hub.addons.push({id, name: 'Pithos', note: desc, custom: true, url: 'https://pithos.example/manifest.json'}); body.hub.defaults.sources = [...body.hub.defaults.sources.filter(one => one !== 'torz'), id]; await route.fulfill({response: got, json: body}).catch(() => {});});
    const lookups = (asked, had, failed = 0, late = 0) => ({asked, had, failed, late});
    await owner.route('**/api/sources', route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({since: Date.UTC(2026, 11, 25) / 1000, looked: Date.UTC(2026, 11, 27) / 1000, plays: 86, counts: {
      library: {found: 31, only: 12, ...lookups(412, 140)}, torrentio: {found: 38, only: 9, ...lookups(412, 264)}, comet: {found: 14, only: 1, ...lookups(412, 354), switched: 3, early: 2},
      meteor: {found: 0, only: 0, ...lookups(412, 230, 3)}, torz: {found: 1, only: 1, ...lookups(9, 2)}, [id]: {found: 0, only: 0, ...lookups(148, 0, 21, 4)}}, subtitlesFailed: 3})}));
    await owner.reload(); await owner.locator('.addons li', {hasText: 'Pithos'}).locator('.found').waitFor();
    // Subtitles OpenSubtitles couldn't give that someone picked this week (learned:D-SS-2): one line under Subtitles, in amber.
    const refused = owner.locator('.subtitles-failed');
    assert.equal(await refused.textContent(), 'OpenSubtitles couldn’t give 3 subtitles people picked in the last 7 days. Their apps showed none, and they could pick another.');
    assert.equal(await refused.evaluate(line => line.previousElementSibling?.textContent), 'Subtitles');
    if (shots) {
      const [from, to] = await Promise.all([owner.getByRole('heading', {name: 'Subtitles', exact: true}).boundingBox(), owner.locator('ul.accounts', {hasText: 'SubSource'}).boundingBox()]);
      await owner.screenshot({path: `${shots}/real-subtitles-failed.png`, fullPage: true, clip: {x: Math.min(from.x, to.x) - 8, y: from.y - 8, width: Math.max(from.width, to.width) + 16, height: to.y + to.height - from.y + 16}});
    }
    const cards = await owner.locator('.addons li').evaluateAll(rows => rows.map(row => ({name: row.querySelector('strong')?.textContent, note: row.querySelector('small')?.firstChild?.textContent,
      line: row.querySelector('.found')?.textContent ?? null, failed: row.querySelector('.found-failed')?.textContent ?? null, hue: row.querySelector('strong .hue')?.style.background ?? null})));
    const torrents = `Torrent sources, played through ${debrid}.`; assert.ok(debrid, 'the hub’s debrid service');
    // (Each source's colour by its place in the hub's list: library, torrentio, comet, meteor, torz, then Pithos.)
    const hue = n => `var(--source-${n})`;
    assert.deepEqual(cards, [
      {name: 'Torrentio', note: torrents, line: 'Played 38 times, 44% of plays. 9 of them nothing else had.', failed: null, hue: hue(2)},
      {name: 'Your library', note: 'What is already saved in the debrid account.', line: 'Played 31 times, 36% of plays. 12 of them nothing else had.', failed: null, hue: hue(1)},
      {name: 'Comet', note: torrents, line: 'Played 14 times, 16% of plays. 1 of them nothing else had.', failed: 'Switched away from 3 times, 2 before it played', hue: hue(3)},
      {name: 'Meteor', note: torrents, line: 'Never played. It had streams on 230 of 412 lookups, but every play came from another source.', failed: 'Failed on 3 of 412 lookups', hue: null},
      {name: 'Pithos', note: desc, line: 'No streams on any of 148 lookups.', failed: 'Failed on 21 of 148 lookups · no answer in time on at least 4', hue: null},
      {name: 'StremThru Torz', note: torrents, line: 'Off now. Played once while it was on, 1% of plays.', failed: null, hue: hue(5)}]);
    // The bar: a part a source with plays, the most first, Other last, each as wide as its share; its legend names each, and the bar
    // says the same to a screen reader.
    const bar = owner.locator('.plays-bar');
    assert.deepEqual(await bar.locator('.bar span').evaluateAll(parts => parts.map(part => [part.style.background, Math.round(parseFloat(part.style.flexGrow) * 100) / 100])),
      [[hue(2), 44.19], [hue(1), 36.05], [hue(3), 16.28], [hue(5), 1.16], ['var(--track)', 2.33]]);
    assert.deepEqual(await bar.locator('.legend li').allTextContents(), ['Torrentio 44%', 'Your library 36%', 'Comet 16%', 'StremThru Torz 1%', 'Other 2%']);
    assert.equal(await bar.getByRole('img').getAttribute('aria-label'), 'Plays by source: Torrentio 44%, Your library 36%, Comet 16%, StremThru Torz 1%, Other 2%');
    assert.equal(await owner.locator('.found-how').textContent(), 'Counted for everyone in the hub: plays since 25 Dec, lookups since 27 Dec.');
    await shot(owner, '5s-source-counts');
    // On a phone, a connected debrid account's name and notes take the whole width, its buttons on a line under them, to the right.
    {
      const wide = owner.viewportSize(); await owner.setViewportSize({width: 390, height: 844});
      const [text, button, row] = await owner.locator('ul.accounts li.debrid').first().evaluate(li => [li.querySelector(':scope > div'), [...li.querySelectorAll(':scope > button')].at(-1), li].map(el => el.getBoundingClientRect()).map(({top, bottom, left, right}) => ({top, bottom, left, right})));
      assert.ok(button.top >= text.bottom, 'the buttons sit under the text'); assert.ok(text.right - text.left > (row.right - row.left) * 0.8, 'the text takes the row'); assert.ok(row.right - button.right < 40, 'the last button sits at the right');
      await owner.setViewportSize(wide);
    }
    // On the hub as it is: switched off, the source with the most plays keeps its place under the finger and its sentence says it is
    // off; switched on again, its sentence comes back. The bar is the window's plays, so it stays as it was.
    await owner.unroute('**/api/state'); await owner.unroute('**/api/addon-name*'); await owner.reload(); await owner.locator('.addons li .found').first().waitFor();
    const order = await owner.locator('.addons li strong').allTextContents(), legend = await owner.locator('.plays-bar .legend li').allTextContents();
    const name = await owner.locator('.addons li').filter({has: owner.locator('.found', {hasText: /^Played /})}).filter({has: owner.locator('[role=switch]:not([disabled])')}).first().locator('strong').textContent();
    const top = owner.locator('.addons li').filter({has: owner.getByText(name, {exact: true})}), said = await top.locator('.found').textContent();
    await top.getByRole('switch', {name}).click(); await top.locator('.found', {hasText: /^Off now\. Played /}).waitFor();
    assert.deepEqual(await owner.locator('.addons li strong').allTextContents(), order); assert.deepEqual(await owner.locator('.plays-bar .legend li').allTextContents(), legend);
    await top.getByRole('switch', {name}).click(); await top.locator('.found', {hasText: said}).waitFor();
    await owner.unroute('**/api/sources'); await owner.reload(); await owner.getByRole('heading', {name: 'Stream sources'}).waitFor();
    // None in the week: no line at all.
    await owner.locator('.addons li .found').first().waitFor(); assert.equal(await owner.locator('.subtitles-failed').count(), 0);
  }
  // A source whose manifest says it can be configured (learned:D-AD-1): Configure opens its own page (the install link with /configure) in a
  // new tab, and a field right there takes the new link it gives, checked as an added one is; the link itself never shown.
  {
    const one = 'https://tuned.example/setup-one/manifest.json', two = 'https://tuned.example/setup-two/manifest.json', asked = [];
    await owner.route('**/api/addon-name*', route => {const sent = route.request().postDataJSON() ?? {}; asked.push([route.request().method(), sent.url]); return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({name: 'Tuned Streams', description: sent.url === two ? 'Made-up streams, set up again.' : 'Made-up streams with a setup page.', configurable: true})});});
    await owner.context().route('https://tuned.example/**', route => route.fulfill({status: 200, contentType: 'text/html', body: '<p>Its setup</p>'}));
    await owner.getByRole('button', {name: '+ Add a source by link', exact: true}).click(); const field = owner.getByLabel('Addon link'); await field.fill(one); await field.press('Enter');
    const row = owner.locator('.addons li', {hasText: 'Tuned Streams'}), configure = row.getByRole('link', {name: 'Configure'}); await configure.waitFor();
    assert.deepEqual([await configure.getAttribute('href'), await configure.getAttribute('target')], ['https://tuned.example/setup-one/configure', '_blank']);
    assert.equal(await row.getByText(/tuned\.example/).count(), 0, 'the link is never shown'); assert.ok(asked.every(([method]) => method === 'POST') && asked.some(([, url]) => url === one), JSON.stringify(asked));
    const [tab] = await Promise.all([owner.context().waitForEvent('page'), configure.click()]); await tab.close();
    const fresh = row.getByLabel('New link for Tuned Streams'); await fresh.waitFor(); assert.equal(await fresh.getAttribute('placeholder'), 'New link from tuned.example');
    // No Cancel (learned:D-UI-6): Escape closes the field, focus back on Configure; opened again it is there to paste into.
    assert.equal(await row.getByRole('button', {name: 'Cancel'}).count(), 0, 'no Cancel'); assert.equal(await fresh.evaluate(node => node === document.activeElement), true);
    await fresh.press('Escape'); await fresh.waitFor({state: 'detached'}); await focusOn(owner, configure, 'focus back on Configure');
    await Promise.all([owner.context().waitForEvent('page'), configure.click()]).then(([again]) => again.close()); await fresh.waitFor();
    await fresh.fill('https://tuned.example/setup-two/configure'); await fresh.press('Enter'); await toast(owner).filter({hasText: 'Paste the https address of the source’s manifest.json'}).waitFor();
    await fresh.fill(two); await fresh.press('Enter'); await toast(owner).filter({hasText: 'Tuned Streams link replaced'}).waitFor(); await fresh.waitFor({state: 'detached'});
    const saved = () => owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.addons.filter(addon => addon.name === 'Tuned Streams').map(addon => [addon.url, addon.note]));
    for (let n = 0; n < 50 && JSON.stringify(await saved()) !== JSON.stringify([[two, 'Made-up streams, set up again.']]); n++) await owner.waitForTimeout(100);
    assert.deepEqual(await saved(), [[two, 'Made-up streams, set up again.']], 'the same source, its new link');
    assert.equal(await row.getByRole('link', {name: 'Configure'}).getAttribute('href'), 'https://tuned.example/setup-two/configure');
    await row.getByRole('button', {name: 'Remove'}).click(); await toast(owner).filter({hasText: 'Tuned Streams removed'}).waitFor(); await row.waitFor({state: 'detached'});
    await owner.unroute('**/api/addon-name*'); await owner.context().unroute('https://tuned.example/**'); await owner.waitForTimeout(900);
  }
  // SubSource (learned:D-SS-1), beside the debrid accounts: off until a key is given, with what it costs and where to get a key said beside
  // the field, in two short lines; once given, never shown again, only replaced or removed (asked first), and a credit to the add-on,
  // whose own note is taken out of its files (worker/cue.ts).
  const subsource = owner.locator('.accounts li', {hasText: 'SubSource'}), KEY = 'browser-subsource-key-1';
  await subsource.getByText('Optional. Subtitles from SubSource beside OpenSubtitles, in each person’s languages.', {exact: true}).waitFor();
  const costs = 'Its add-on sees the key and which titles are looked up.', credit = 'Support the add-on';
  await subsource.getByText(costs, {exact: true}).waitFor(); assert.equal(await subsource.locator('p', {hasText: 'Get a key'}).textContent(), 'Get a key on subsource.net, in your account’s API tab.');
  assert.deepEqual(await subsource.locator('p').allTextContents(), ['Optional. Subtitles from SubSource beside OpenSubtitles, in each person’s languages.', costs, 'Get a key on subsource.net, in your account’s API tab.']);
  assert.equal(await subsource.getByRole('link', {name: 'Get a key'}).getAttribute('href'), 'https://subsource.net/dashboard/profile');
  await shot(owner, '5f-subsource-off');
  await subsource.getByLabel('SubSource API key').fill(KEY); await subsource.getByRole('button', {name: 'Connect'}).click();
  await toast(owner).filter({hasText: 'SubSource key saved'}).waitFor(); await subsource.getByRole('button', {name: 'Replace key'}).waitFor();
  await subsource.getByText('Subtitles from SubSource beside OpenSubtitles, in each person’s languages.', {exact: true}).waitFor(); assert.deepEqual(await subsource.locator('p').allTextContents(), ['Subtitles from SubSource beside OpenSubtitles, in each person’s languages.', credit]);
  assert.equal(await subsource.getByRole('link', {name: 'Support the add-on'}).getAttribute('href'), 'https://subsource.strem.top/configure');
  assert.ok(!(await owner.content()).includes(KEY), 'never shown again'); assert.equal(await subsource.getByRole('link', {name: 'Get a key'}).count(), 0);
  await shot(owner, '5f-subsource-on');
  // A Streams server in use without SubSource (`missing`, as the Worker notes it): said in one short line, the credit kept.
  await owner.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); body.hub.missing = ['subsource']; await route.fulfill({response: got, json: body});});
  await owner.reload(); await subsource.getByText('so it’s left out', {exact: false}).waitFor(); assert.deepEqual(await subsource.locator('p').allTextContents(), ['Your AIOStreams server doesn’t offer SubSource, so it’s left out. OpenSubtitles goes on.', credit]);
  await owner.unroute('**/api/state'); await owner.reload(); await subsource.getByRole('button', {name: 'Replace key'}).waitFor();
  await subsource.getByRole('button', {name: 'Remove'}).click(); await owner.getByRole('dialog').getByRole('button', {name: 'Remove'}).click();
  await toast(owner).filter({hasText: 'SubSource key removed'}).waitFor(); await subsource.getByRole('button', {name: 'Connect'}).waitFor();
  await owner.goto(BASE + '/#/hub'); await owner.locator('.rows .row').first().waitFor();
}
assert.deepEqual(await owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.rows.map(row => `${row.id}${row.on ? '' : ' off'}`)), ['new-for-you', 'watchlist', 'right-now', 'for-you-1', 'recommended-movies', 'recommended-series', 'trakt-lists', 'trakt-liked-lists', 'trending-movies', 'trending-series',
  'for-you-2', 'movies-by-service', 'movies-by-genre', 'for-you-3', 'top-movies', 'top-series', 'for-you-4', 'mixed-genre', 'recently-watched', 'up-next off', 'popular-movies off', 'popular-series off']);
// The player's own rows come first, fixed: a row like the others, greyed, with nothing to drag, switch or open (on the hub's Home, one
// line: they are each person's own).
{const first = owner.locator('.rows > li').first(); assert.deepEqual(await first.locator('h3, p').allTextContents(), ['Continue Watching, Next Up and Upcoming', 'Always first, and each person’s own. Their apps add these themselves.']); assert.equal(await first.locator('button, [role=switch]').count(), 0); assert.ok(Number(await first.evaluate(row => getComputedStyle(row).opacity)) < 1);}
assert.deepEqual((await owner.locator('.rows .row:not(.fixed) h3').evaluateAll(items => items.map(item => item.firstChild?.textContent ?? ''))).slice(0, 10), ['New for you', 'Watchlist', 'Today’s pick', 'Today’s pick', 'Recommended Movies', 'Recommended Shows', 'My lists', 'Lists I liked', 'Trending Movies', 'Trending Shows']);
await shot(owner, '5f-default-home');
// (What follows was written against a Home as hubs made before that order have it saved: only the shared rows, a person's own
// rows taking the places they are given when a Home does not hold them. It is saved so here, as a manager could.)
assert.equal(await owner.evaluate(async before => {const hub = (await (await fetch('/api/state')).json()).hub; return (await fetch('/api/hub', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({...hub, rows: before.map(id => hub.rows.find(row => row.id === id))})})).status;},
  ['trending-movies', 'trending-series', 'movies-by-service', 'top-movies', 'top-series', 'movies-by-genre', 'mixed-genre', 'popular-movies', 'popular-series']), 200);
// The hub's Home keeps a place for each of a person's own rows, each saying what fills it: one Watchlist from Trakt, MDBList or
// both, Recommended from Trakt or their watching, and Recently Watched from whichever the person has.
await owner.goto(BASE + '/#/hub'); await owner.reload(); await owner.locator('.rows .row.later', {hasText: 'Watchlist'}).getByText('Fills for each person from Trakt or MDBList. With both, it is one list').waitFor();
await owner.locator('.rows .row.later', {hasText: 'Recommended Movies'}).getByText('Fills for each person from what they watch, and from Trakt').waitFor();
await owner.locator('.rows .row.later', {hasText: 'Recently Watched'}).getByText('Fills for each person from Trakt, MDBList or what they watch in their apps').waitFor();
// All six, Recently Watched among those on Home (it is on by default); the ones off are greyed in their places, switched off (below).
// The five pick places are kept the same way (this Home was saved without any, so they take the places they are given).
// (A pick place says what is going on once the hub has said: below.)
assert.deepEqual((await owner.locator('.rows .row.later:not(.off) h3').allTextContents()).filter(name => name !== 'Today’s pick'), ['Watchlist', 'Recommended Movies', 'Recommended Shows', 'Recently Watched']);
assert.equal(await owner.locator('.rows .row h3', {hasText: /^Today’s pick$/}).count(), 5);
// Every row keeps its picture's place (owner, 14 Dec): one each person fills, with nothing to show here, has blank cards where another
// has posters, so every name lines up; the first row too.
{const art = async row => (await row.locator('.row-art').boundingBox()), watch = owner.locator('.rows .row.later', {has: owner.locator('h3', {hasText: /^Watchlist$/})}), first = owner.locator('.rows .row.fixed').first();
  assert.equal(await watch.locator('.row-art .posters span.blank').count() > 0, true, 'blank cards'); assert.equal(await watch.locator('.row-art .posters span:not(.blank)').count(), 0, 'no posters of its own');
  const titles = owner.locator('.rows .row:not(.later):not(.fixed)', {has: owner.locator('.row-art .posters')}).first(); await titles.waitFor();
  const [a, b, c] = [await art(watch), await art(titles), await art(first)]; assert.ok(a && b && c && a.width > 0, 'a place for pictures on each');
  assert.equal(Math.round(a.width), Math.round(b.width), 'the same width as a row of titles'); assert.equal(Math.round(c.width), Math.round(b.width), 'the first row too');
  assert.equal(await first.locator('.row-art .posters span.blank').count() > 0, true, 'the first row: blank cards');}
// (On a hub's Home a pick place has no one pick to be named by: "Today's pick", its pill "Row 1" as Kinds of pick numbers it.)
assert.deepEqual(await owner.locator('.rows .row[data-place] .mark.picked').allTextContents(), ['Row 1', 'Row 2', 'Row 3', 'Row 4', 'Row 5']);
// What is going on is the hub's, so its Home shows what of it clears the bar in its first pick places, with its posters, and says each
// person's own may come first; with nothing on, that each person's is their own.
{const says = async body => {await owner.unroute('**/api/previews*'); if (body) await owner.route('**/api/previews*', async route => {const answer = await route.fetch(); await route.fulfill({response: answer, json: {...await answer.json(), ...body}}).catch(() => {});}); await owner.reload(); await owner.locator('.rows .row', {hasText: 'Today’s pick'}).first().waitFor();};
  const row = owner.locator('.rows .row', {has: owner.getByRole('heading', {name: 'Today’s pick', exact: true})}).first(), sheet = owner.getByRole('dialog', {name: 'Daily row'}), poster = `${BASE}/art/fusion-starter-kit/action-c3e4da6d.jpg`;
  const sand = {key: 'ahead:1', kind: 'ahead', name: 'Before Sand: Part Three', why: {title: 'Sand: Part Three', seen: Math.floor(Date.now() / 1000) + 5 * 86400, more: 2}, parts: {A: 0, T: 25, Q: 3, F: 0}, posters: [poster, poster, poster]};
  await says({now: sand, going: [sand]});
  await row.getByText('Before Sand: Part Three · Unless something of their own is better').waitFor(); assert.equal(await row.locator('.posters span').count(), 3); assert.equal(await row.evaluate(one => one.classList.contains('later')), false); await shot(owner, 'now-1-hub');
  await row.getByRole('button', {name: 'Edit Today’s pick'}).click(); await sheet.getByText('now it’s “Before Sand: Part Three”.', {exact: false}).waitFor(); await sheet.getByText('Someone’s own picks can come first', {exact: false}).waitFor(); await sheet.getByText('2 earlier films lead up to it.').waitFor(); assert.equal(await sheet.locator('.strip .posters span').count(), 3); await shot(owner, 'now-2-hub-sheet'); await owner.keyboard.press('Escape');
  // New to stream and a Top 10 go by where each person watches: said as kinds. Under the bar alone, it is a quiet day's one row.
  await says({now: null, going: [{key: 'new:each', kind: 'new', name: 'New to stream', each: true, parts: {T: 15}, posters: []}]}); await row.getByText('New to stream · Where each person watches').waitFor();
  await says({now: null, going: []}); await row.getByText('Each person’s best pick of the day, from what they watch and what’s going on in film').waitFor(); assert.equal(await row.locator('.posters span:not(.blank)').count(), 0); assert.ok(await row.locator('.posters span.blank').count() > 0, 'blank cards: nothing to show here'); await shot(owner, 'now-3-hub-nothing');
  await says({now: null, going: [], barred: true}); await row.getByText('Nothing that’s going on is known to fit this content limit').waitFor(); await shot(owner, 'now-4-barred'); await says();}
// Rows switched off stay in the list where they are, greyed, their switch off, with their grip to plan the order (learned:D-HM-3):
// no section of their own, on the page or in Add row.
assert.equal(await owner.getByText('Not on Home').count(), 0); assert.equal(await owner.locator('.off-rows').count(), 0);
assert.deepEqual((await owner.locator('.rows .row.off h3').allTextContents()).sort(), ['Lists I liked', 'My lists', 'New for you', 'Popular Movies', 'Popular Shows', 'Up Next']);
for (const name of ['Up Next', 'Popular Movies']) {const line = owner.locator('.rows .row.off', {has: owner.locator('h3', {hasText: new RegExp(`^${name}$`)})});
  assert.equal(await line.getByRole('switch', {name: `Show ${name} on Home`}).getAttribute('aria-checked'), 'false'); await line.getByRole('button', {name: `Move ${name}`}).waitFor();}
await owner.locator('.rows .row.off', {hasText: 'New for you'}).getByText('Fills for each person from Trakt, or from what they watch in their apps and their watchlist').waitFor();
if (shots) {await owner.locator('.rows .row.off', {hasText: 'Popular Movies'}).scrollIntoViewIfNeeded(); for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/home-1-off-in-place-${width}.png`});}}
await owner.setViewportSize({width: 390, height: 844});
await owner.getByRole('button', {name: '+ Add a row'}).click(); const offSheet = owner.getByRole('dialog', {name: 'Add a row'}); await offSheet.getByRole('button', {name: /^Another daily row/}).waitFor();
assert.equal(await offSheet.locator('.switched-off').count(), 0); assert.equal(await offSheet.getByText('Switched off', {exact: true}).count(), 0, 'Add row is for rows not on the list');
if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/home-1-add-row-${width}.png`});}
await owner.setViewportSize({width: 390, height: 844}); await offSheet.getByRole('button', {name: 'Close'}).click();
// Any row can be renamed from its Edit sheet: only the name changes, and it can be put back.
const rename = async (from, to) => {
  await owner.locator('.rows .row', {has: owner.locator('h3', {hasText: new RegExp(`^${from}$`)})}).getByRole('button', {name: 'Edit'}).click();
  const field = owner.getByRole('textbox', {name: 'Name of this row'}); await field.fill(to); await field.press('Enter');
  await toast(owner).filter({hasText: `Renamed to “${to}”`}).waitFor(); await owner.getByRole('button', {name: 'Close'}).click();
  await owner.locator('.rows .row h3', {hasText: new RegExp(`^${to}$`)}).waitFor();
};
await rename('Top Rated Movies', 'Best Films'); await rename('Best Films', 'Top Rated Movies');
// (The page saves a change 0.4 s after the last one, as the hub's changes to the starting Home: a name back to the starting one is no
// change, so a rename and its undoing in that moment save nothing at all. Whatever was sent is waited for, so the Home kept below is
// the same on every run.)
{const saved = () => !(JSON.parse(sqlLocal('SELECT data FROM hubs LIMIT 1')[0].results[0].data).home ?? []).some(change => change.id === 'top-movies' && change.title);
  await owner.waitForTimeout(900); for (let n = 0; n < 100 && !saved(); n++) await owner.waitForTimeout(100); assert.ok(saved(), 'the renames are saved');}
// The hub's Home goes back to the one a new hub starts with, after a confirm that says what is replaced; then it says nothing more,
// after a reload too (what was saved is that Home, as it was made). One meaning a level: a group's goes back to the hub's.
{
  const kept = sqlLocal('SELECT id, data FROM hubs LIMIT 1')[0].results[0], back = owner.locator('.section-head').getByRole('button', {name: 'Back to the starting Home'});
  try {
    await rename('Top Rated Movies', 'Best Films'); await back.click();
    const asked = owner.getByRole('dialog', {name: 'Back to the starting Home?'}); await asked.getByText(/^The hub’s Home is replaced by the one a new hub starts with: its rows, in their order, with their names and folders\. Rows added here go/).waitFor();
    await asked.getByRole('button', {name: 'Back to the starting Home'}).click(); await toast(owner).filter({hasText: 'Back to the starting Home'}).waitFor();
    await owner.locator('.rows .row h3', {hasText: /^Top Rated Movies$/}).waitFor(); await back.waitFor({state: 'detached'});
    await owner.waitForTimeout(900); await owner.reload(); await owner.locator('.rows .row h3', {hasText: /^Top Rated Movies$/}).waitFor(); await owner.waitForLoadState('networkidle'); assert.equal(await back.count(), 0, 'saved as the starting Home');
  } finally {sqlLocal(`UPDATE hubs SET data = '${kept.data.replaceAll("'", "''")}' WHERE id = '${kept.id}'`); await owner.reload(); await owner.locator('.rows .row').first().waitFor();}
}
await owner.setViewportSize({width: 390, height: 844}); await shot(owner, '5c-hub-home');
// A group's Home is kept as its changes to the hub's, part by part (home.tsx; data.ts, HomeChange; learned:D-HM-1). Each row's pill says
// whose it follows ("Everyone") or, changed here, "Changed · reset"; in its sheet, so do its name and Shuffle. A change on the hub's Home
// reaches the group's where it did not change that part, and never where it did; a row added on the hub's simply arrives in its place.
// A row's reset makes it follow again; Reset in the header does it all at once, asked first. Nothing above the rows.
{
  const kept = sqlLocal('SELECT id, data FROM hubs LIMIT 1')[0].results[0], keptGroup = sqlLocal(`SELECT data FROM groups WHERE id = '${familyId}'`)[0].results[0];
  const groupRow = name => owner.locator('.rows .row', {has: owner.locator('h3', {hasText: new RegExp(`^${name}$`)})}), pill = name => groupRow(name).locator('.row-name .from');
  const reset = owner.locator('.section-head').getByRole('button', {name: 'Reset to the hub’s Home'}), family = async () => (await stateOf(owner)).groups.find(group => group.id === familyId);
  const familySaved = async (test, what) => {for (let n = 0; n < 60; n++) {const group = await family(); if (test(group)) return group; await owner.waitForTimeout(250);} assert.fail(`not saved: ${what}`);};
  try {
    await owner.goto(BASE + `/#/group/${familyId}/home`); await owner.reload(); await groupRow('Top Rated Movies').waitFor(); assert.equal(await reset.count(), 0, 'following the hub’s: nothing to reset');
    assert.equal(await pill('Top Rated Movies').textContent(), 'Everyone'); assert.equal(await pill('Top Rated Movies').evaluate(node => node.tagName), 'SPAN');
    await rename('Top Rated Movies', 'Best Films'); await reset.waitFor(); assert.equal(await owner.locator('.notice').count(), 0, 'nothing above the rows');
    await pill('Best Films').getByText('Changed · reset', {exact: true}).waitFor(); assert.equal(await owner.locator('.rows .diff, .rows .ghost').count(), 0, 'no dots, no rows to add here');
    // In its sheet: its name changed here, its Shuffle following the hub's.
    await groupRow('Best Films').getByRole('button', {name: 'Edit Best Films'}).click(); const sheet = owner.getByRole('dialog', {name: 'Best Films'});
    await sheet.locator('h3.sheet-sub', {hasText: /^Name/}).getByRole('button', {name: 'Reset Name to Everyone'}).waitFor();
    assert.equal(await sheet.locator('.show-row .name-line .from').textContent(), 'Everyone'); await sheet.getByRole('button', {name: 'Close'}).click();
    // Switched off here: greyed where it was, its switch off, its pill saying so.
    await owner.getByRole('switch', {name: 'Show Trending Shows on Home'}).click(); await toast(owner).filter({hasText: '“Trending Shows” is off Home'}).waitFor();
    await groupRow('Trending Shows').and(owner.locator('.row.off')).locator('.row-name .from', {hasText: 'Changed · reset'}).waitFor(); assert.equal(await groupRow('Trending Shows').getByRole('switch').getAttribute('aria-checked'), 'false');
    {const names = await owner.locator('.rows > li h3').allTextContents(); assert.equal(names[names.indexOf('Trending Shows') - 1], 'Trending Movies', 'at its place');}
    const changed = await familySaved(group => group.home?.length === 2, 'its two changes');
    assert.deepEqual(changed.home, [{id: 'top-movies', title: 'Best Films'}, {id: 'trending-series', on: false}], 'only the parts changed here');
    // The hub renames both rows, switches Trending Shows off and on again in passing, and adds a row after Trending Shows: the group keeps
    // its own name for Top Rated Movies, takes the hub's for Trending Movies, and gets the new row in its place, following the hub's.
    const hub = (await owner.evaluate(async () => (await fetch('/api/state')).json())).hub;
    const home = [...hub.home ?? [], {id: 'top-movies', title: 'Top Films'}, {id: 'trending-movies', title: 'Hot Films'}, {id: 'sg.bond', added: {id: 'sg.bond', title: 'James Bond', kind: 'Movies, in order', source: 'TMDB', origin: 'hub', on: true}, after: 'trending-series'}];
    assert.equal(await owner.evaluate(async body => (await fetch('/api/hub', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)})).status, {...hub, home: home.filter((change, n) => home.findLastIndex(each => each.id === change.id) === n)}), 200);
    await owner.reload(); await groupRow('James Bond').waitFor(); await groupRow('Best Films').waitFor(); await groupRow('Hot Films').waitFor();
    assert.equal(await groupRow('Top Films').count(), 0, 'its own name is never the hub’s'); assert.equal(await pill('James Bond').textContent(), 'Everyone'); assert.equal(await pill('Hot Films').textContent(), 'Everyone');
    {const names = await owner.locator('.rows > li h3').allTextContents(); assert.equal(names[names.indexOf('James Bond') - 1], 'Trending Shows', 'right after the row it was put after');}
    if (shots) {const calm = await owner.addStyleTag({content: '.toast { visibility: hidden !important; }'}); await groupRow('Trending Shows').scrollIntoViewIfNeeded(); await shot(owner, 'changed-or-following-1-group'); await wide(owner, 'changed-or-following-1-group-wide'); await calm.evaluate(node => node.remove());}
    // Dragging one row places that row alone: right after the row now before it; nothing else moves or changes.
    const shownBefore = await owner.locator('.rows > li h3').allTextContents();
    await owner.setViewportSize({width: 390, height: 2000}); await owner.locator('.rows').evaluate(list => window.scrollTo(0, list.getBoundingClientRect().top + window.scrollY - 450));
    await dragTo(owner, groupRow('James Bond').getByRole('button', {name: 'Move James Bond'}), owner.locator('.rows .row:not(.fixed)').first());
    await toast(owner).filter({hasText: 'Order saved'}).waitFor(); await owner.setViewportSize({width: 390, height: 844});
    const moved = await familySaved(group => group.home?.some(change => change.id === 'sg.bond'), 'one row placed');
    assert.deepEqual(moved.home.map(change => change.id), ['top-movies', 'trending-series', 'sg.bond']); const placed = moved.home.find(change => change.id === 'sg.bond');
    assert.deepEqual(Object.keys(placed), ['id', 'after']);
    {const names = await owner.locator('.rows > li h3').allTextContents(), others = list => list.filter(name => name !== 'James Bond'), anchor = (await family()).rows.find(row => row.id === placed.after);
      assert.notEqual(names.indexOf('James Bond'), shownBefore.indexOf('James Bond'), 'moved'); assert.deepEqual(others(names), others(shownBefore), 'nothing else moved');
      assert.equal(names[names.indexOf('James Bond') - 1], placed.after === null ? 'Continue Watching, Next Up and Upcoming' : /^(for-you|right-now)/.test(anchor.id) ? 'Today’s pick' : anchor.title, 'right after the row it was put after');}
    await pill('James Bond').getByText('Changed · reset', {exact: true}).waitFor();
    // A row's reset: it follows the hub's again, wholly, its name the hub's now.
    await pill('Best Films').click(); await toast(owner).filter({hasText: '“Best Films” follows Everyone again'}).waitFor(); await groupRow('Top Films').waitFor(); assert.equal(await pill('Top Films').textContent(), 'Everyone');
    // Its switch puts Trending Shows back on where it is: switched here, so still changed.
    await groupRow('Trending Shows').getByRole('switch').click(); await toast(owner).filter({hasText: '“Trending Shows” is on Home'}).waitFor(); await groupRow('Trending Shows').and(owner.locator('.row:not(.off)')).waitFor();
    // Reset asks first, as going back to the hub's Home always did; then every row follows it, and there is nothing to reset.
    await reset.click(); const asked = owner.getByRole('dialog', {name: 'Use the hub’s Home again?'}); await asked.getByRole('button', {name: 'Use the hub’s Home again'}).click();
    await toast(owner).filter({hasText: 'Back to the hub’s Home'}).waitFor(); await reset.waitFor({state: 'detached'}); assert.equal(await owner.locator('.rows .row-name .from.own').count(), 0);
    assert.deepEqual((await familySaved(group => group.home?.length === 0, 'following')).rows, null);
  } finally {sqlLocal(`UPDATE hubs SET data = '${kept.data.replaceAll("'", "''")}' WHERE id = '${kept.id}'`); sqlLocal(`UPDATE groups SET data = '${keptGroup.data.replaceAll("'", "''")}' WHERE id = '${familyId}'`); await owner.goto(BASE + '/#/hub'); await owner.reload(); await owner.locator('.rows .row').first().waitFor();}
}
await owner.goto(BASE + '/#/'); await owner.getByText('Add someone to Family').waitFor(); await shot(owner, '6-people');
await credit(owner, true);
// It is there while the page still loads, for a browser the manager last used.
{let go; const held = new Promise(done => {go = done;}); await owner.route('**/api/state', async route => {await held; await route.continue();}); await owner.reload({waitUntil: 'domcontentloaded'}); await owner.getByText('Loading…', {exact: true}).waitFor(); await credit(owner, true); go(); await owner.getByText('Add someone to Family').waitFor(); await owner.unroute('**/api/state');}
if (shots) {await owner.setViewportSize({width: 1280, height: 820}); await owner.locator('footer.credit').scrollIntoViewIfNeeded(); await owner.waitForTimeout(200); await owner.screenshot({path: `${shots}/batch8-footer-sponsor.png`}); await owner.setViewportSize({width: 390, height: 844});}
// The manager opening the invite link before Ada has joined is asked to choose the page's password, like anyone holding the link
// (no dead end), and is told they stay signed in. Left unanswered here: Ada chooses hers below.
await owner.goto(link); await owner.getByRole('heading', {name: 'Hi Ada'}).waitFor(); await owner.getByText('Nobody has used this link yet. Choose a password for Ada’s page. It is asked for on any other browser, and after signing out.', {exact: true}).waitFor();
await owner.getByText('You stay signed in as the manager in your other tabs. This tab opens Ada’s page.', {exact: true}).waitFor(); assert.equal(await owner.getByText('hasn’t joined yet', {exact: false}).count(), 0); assert.ok(await owner.getByRole('button', {name: 'Continue'}).isDisabled());
await credit(owner); await wide(owner, 'batch8-join-unused-link-as-manager');
await owner.goto(BASE + '/#/'); await owner.getByText('Add someone to Family').waitFor();

const guest = await open();
await guest.goto(link); await guest.getByRole('heading', {name: 'Hi Ada'}).waitFor(); await shot(guest, '7-join');
await guest.getByLabel('Password').fill('my own password'); await guest.getByRole('button', {name: 'Continue'}).click();
await guest.getByRole('tab', {name: 'Playback'}).or(guest.getByRole('link', {name: 'Playback'})).first().waitFor(); await shot(guest, '8-own-page');
// Having chosen a password, she is offered a passkey in one line on her page. It waits there until she answers; "Not now" ends it
// on this browser for good.
const passkeyLine = page => page.locator('.notice.offer:not(.push-offer)');
await passkeyLine(guest).getByText('Skip the password next time. Add a passkey to sign in with your fingerprint, face or screen lock.').waitFor();
await guest.reload(); await passkeyLine(guest).waitFor(); await passkeyLine(guest).getByRole('button', {name: 'Not now'}).click(); assert.equal(await passkeyLine(guest).count(), 0);
await guest.reload(); await guest.getByRole('heading', {name: 'Ada', exact: true}).waitFor(); await guest.getByRole('tab', {name: 'Playback'}).or(guest.getByRole('link', {name: 'Playback'})).first().waitFor(); assert.equal(await passkeyLine(guest).count(), 0, '“Not now” lasts across a reload');
assert.equal(await guest.getByRole('link', {name: 'People'}).count(), 0);
// Her own Home, with no account connected yet: the rows an account would fill wait in their places, dimmed, each saying what it needs
// (learned:D-RW-4), so Add row has none of them to offer. Each one's sheet says it whole, with a Connect that goes to her Accounts tab.
await guest.goto(BASE + '/#/me/home'); const waits = name => guest.locator('.rows .row.waits', {has: guest.getByRole('heading', {name, exact: true})});
await waits('Watchlist').getByText('Needs Trakt or MDBList', {exact: true}).waitFor();
// (Her lists rows the same, where her Home has them on.)
for (const name of ['My lists', 'Lists I liked']) {const row = guest.locator('.rows .row', {has: guest.getByRole('heading', {name, exact: true})}); if (await row.count() && !await row.evaluate(item => item.classList.contains('off'))) await waits(name).getByText('Needs Trakt or MDBList', {exact: true}).waitFor();}
await guest.getByRole('button', {name: '+ Add a row'}).click(); const wanting = guest.getByRole('dialog', {name: 'Add a row'}); await wanting.getByRole('heading', {name: 'Ready-made rows'}).waitFor();
assert.equal(await wanting.getByRole('heading', {name: 'With an account'}).count(), 0, 'on her Home already, waiting'); await wanting.getByRole('button', {name: 'Close'}).click();
if (shots) {await waits('Watchlist').scrollIntoViewIfNeeded(); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/real-sync-8-waiting-rows-phone.png`});}
await waits('Watchlist').getByRole('button', {name: /^(Edit|About) Watchlist$/}).click(); const listSheet = guest.getByRole('dialog', {name: 'Watchlist'});
await listSheet.getByText('Needs Trakt or MDBList, so it’s on none of your apps. It comes on by itself once you connect one.').waitFor();
await listSheet.getByRole('link', {name: 'Connect Trakt or MDBList, for Watchlist'}).click(); await guest.getByRole('heading', {name: 'Trakt Free', exact: true}).waitFor();
await guest.goto(BASE + '/#/me/playback'); await guest.getByText('Set for you by the manager.').waitFor();
// Left out everywhere with no MDBList sync: her page says how far it goes for her, rather than do half of it quietly.
{const everywhere = async route => {const response = await route.fetch(), body = await response.json(); body.hub.people[0].settings = {...body.hub.people[0].settings, hideWatched: true}; return route.fulfill({response, json: body});};
  await guest.route('**/api/state', everywhere); await guest.reload(); const row = guest.locator('.setting', {has: guest.getByRole('heading', {name: 'Watched titles'})});
  await row.getByText('Every row leaves out what you’ve watched, but the Watchlist, Up Next, New for you, Recently Watched, Pick back up, a film series to finish, and daily rows about what’s going on in film other than New to stream. Beyond the rows that suggest something new, that goes by what MDBList has as watched, so it needs MDBList sync. Without MDBList sync, only the rows that suggest something new leave it out for you: turn it on under Accounts.', {exact: true}).waitFor();
  // (`both`, below, is not made yet here: the same two shots.)
  await row.scrollIntoViewIfNeeded(); await shot(guest, '15w-watched-titles-own-no-mdblist-phone'); await guest.setViewportSize({width: 1280, height: 900}); await row.scrollIntoViewIfNeeded(); await shot(guest, '15w-watched-titles-own-no-mdblist-wide');
  await guest.setViewportSize({width: 390, height: 844}); await guest.unroute('**/api/state', everywhere);}
await guest.goto(BASE + '/#/me/connect'); await guest.locator('.creds code').filter({hasText: /^ada$/}).waitFor(); await guest.getByRole('button', {name: 'Show'}).click(); // her login, as kept: learned:D-PE-18
await guest.getByLabel('Password', {exact: true}).filter({hasText: password}).waitFor(); // the player password, not the one just chosen
// The docs a member is sent to (pages.tsx, Guides), by their lasting address on the public site, each in a new tab: under Connect, and
// again under You.
const DOCS = 'https://aiohub.pages.dev/go/';
const guides = async page => {
  for (const [name, path] of [['What to expect', 'first-day'], ['Set up your app', 'apps']]) {
    const link = page.getByRole('link', {name, exact: true}); await link.waitFor();
    assert.equal(await link.getAttribute('href'), DOCS + path); assert.equal(await link.getAttribute('target'), '_blank');
  }
};
await guides(guest);
// A member's own notifications (src/push.tsx; worker/members.ts), with the browser's parts stood in for (pushStub): offered once on
// their page, put away for this device by Not now; under You, Turn on notifications, then a switch for each of their kinds on this
// device, kept by the hub; and where she is signed in to the site.
{
  await guest.addInitScript(pushStub); const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
  await guest.goto(BASE + '/#/me/home'); await guest.evaluate(device => {localStorage.setItem('test-push', 'yes'); localStorage.setItem('test-push-device', device);}, JSON.stringify({endpoint: 'https://fcm.googleapis.com/fcm/send/browser-ada', p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url')}));
  await guest.reload(); const offered = guest.locator('.push-offer'); await offered.getByText('Turn on notifications on this device?', {exact: true}).waitFor();
  await offered.getByRole('button', {name: 'Not now'}).click(); await offered.waitFor({state: 'detached'}); await guest.reload(); await guest.locator('.person-head').waitFor(); assert.equal(await offered.count(), 0, 'put away on this device');
  await guest.goto(BASE + '/#/me/you'); const mine = guest.locator('.push-device');
  await guides(guest);
  await mine.getByText('When someone asks you to watch together or says you watched something with them, when you’re near or at your daily limit, when Trakt needs you to sign in again, when an app isn’t sending your progress, and when a player is left paused.', {exact: true}).waitFor();
  notifications.length = 0; await mine.getByRole('button', {name: 'Turn on notifications'}).click(); await toast(guest).filter({hasText: 'Notifications are on for this device'}).waitFor();
  const toAda = () => notifications.filter(one => one.url.endsWith('/browser-ada'));
  for (let i = 0; i < 100 && !toAda().length; i++) await new Promise(done => setTimeout(done, 50));
  await new Promise(done => setTimeout(done, 300)); assert.equal(toAda().length, 1, 'hers, one at once');
  const kinds = ['Nearing your daily limit', 'Daily limit reached', 'Your last play today', 'Trakt needs you to sign in again', 'Trakt isn’t taking your plays', 'An app isn’t sending your progress', 'An app left paused or busy', 'Asked to watch together', 'Someone says you watched with them', 'Your watch sessions', 'Your year in review', 'A film you saved is out', 'A new sign-in on your account', 'Your PIN changed by the hub’s manager', 'Someone got your PIN wrong', 'Removed from a circle', 'Someone joined your circle', 'Made a circle manager'];
  for (const kind of kinds) assert.equal(await mine.getByRole('switch', {name: kind}).getAttribute('aria-checked'), 'true', kind);
  // One kind is off until turned on (learned:D-NT-4, amended 25 Dec), and says so.
  const opened = mine.locator('.setting', {hasText: 'Your profile opened on a circle device'}); await opened.getByText('Off until you turn it on', {exact: true}).waitFor();
  assert.equal(await opened.getByRole('switch', {name: 'Your profile opened on a circle device'}).getAttribute('aria-checked'), 'false');
  assert.equal(sqlLocal("SELECT count(*) AS n FROM pushes WHERE person = 'ada'")[0].results[0].n, 1);
  if (shots) await mine.screenshot({path: `${shots}/real-11b-member-push.png`});
  // What the hub sent her, under her notifications (src/push.tsx, RecentNotes; learned:D-NT-7): the one just sent, its words, its kind and
  // when, the exact time in the site's tooltip.
  {
    await guest.reload(); const recent = guest.locator('.recent-notes'), newest = recent.locator('li').first();
    await newest.getByText('Your hub can reach you on this device.', {exact: true}).waitFor();
    assert.equal(await newest.locator('strong').textContent(), 'Notifications Are On'); assert.match(await newest.locator('small').first().innerText(), /^Notifications turned on · (just now|1 minute ago)$/);
    assert.match(await newest.locator('time').getAttribute('data-time'), /\d:\d\d/); assert.equal(await recent.getByText(/Didn’t reach/).count(), 0, 'it reached her device');
    if (shots) await recent.screenshot({path: `${shots}/real-11c-member-recent.png`});
  }
  await mine.getByRole('switch', {name: 'Nearing your daily limit'}).click(); await toast(guest).filter({hasText: 'Turned off for this device'}).waitFor();
  await guest.waitForFunction(() => document.querySelector('[role=switch][aria-label="Nearing your daily limit"]')?.getAttribute('aria-checked') === 'false');
  assert.equal(sqlLocal("SELECT off FROM pushes WHERE person = 'ada'")[0].results[0].off, '["near"]');
  // Her manager's view of her: on how many devices she has them on, and nothing of where she is signed in (docs/vision.md, 7).
  {
    const was = owner.url(); await owner.goto(BASE + '/#/person/ada/settings'); await owner.reload();
    await owner.locator('.setting', {hasText: 'Notifications'}).locator('.their-notifications').getByText('On one device', {exact: true}).waitFor();
    assert.equal(await owner.locator('section.signins').count(), 0); assert.equal(await owner.getByText('Signed in on').count(), 0); assert.equal(await owner.getByText(/Last used|This device/).count(), 0);
    await owner.goto(was); await owner.reload();
  }
  await mine.getByRole('switch', {name: 'Notifications on this device'}).click(); await toast(guest).filter({hasText: 'Notifications are off for this device'}).waitFor();
  assert.equal(sqlLocal("SELECT count(*) AS n FROM pushes WHERE person = 'ada'")[0].results[0].n, 0);
  await guest.evaluate(() => {for (const key of Object.keys(localStorage)) if (key.startsWith('test-push')) localStorage.removeItem(key);});
}
await guest.reload(); await guest.locator('section.signins li', {hasText: 'This device'}).waitFor();
await guest.getByRole('button', {name: 'Sign out', exact: true}).click(); await guest.getByRole('heading', {name: 'Sign in'}).waitFor();
// Coming back through the link now asks for the password.
await guest.goto(link); await guest.getByText('Type your password').waitFor();
await guest.getByLabel('Password').fill('my own password'); await guest.getByRole('button', {name: 'Continue'}).click(); await guest.getByRole('heading', {name: 'Ada', exact: true}).waitFor();
assert.equal(await passkeyLine(guest).count(), 0, '“Not now” lasts across signing in again');

// Accounts, on her own page: Trakt and MDBList, each saying what connecting gives in short lines, each with one Connect, and
// that connecting only reads. With nothing connected there is no Sync card, and nothing on the page says where her progress is kept.
// (Toasts are kept out of these pictures: they sit over the card.)
const both = async (page, name, part) => {const calm = await page.addStyleTag({content: '.toast { visibility: hidden !important; }'}); await part.scrollIntoViewIfNeeded(); await shot(page, `${name}-phone`); await page.setViewportSize({width: 1280, height: 900}); await part.scrollIntoViewIfNeeded(); await shot(page, `${name}-wide`); await page.setViewportSize({width: 390, height: 844}); await calm.evaluate(node => node.remove());};
await guest.goto(BASE + '/#/me/accounts'); const trakt = guest.locator('.accounts > li', {has: guest.getByRole('heading', {name: 'Trakt Free', exact: true})});
await guest.getByText('Connect your own accounts. Connecting only reads. Sync is what writes.', {exact: true}).waitFor(); const accountCards = guest.locator('ul.accounts');
// What Connect gives, and nothing about sync: that is the Sync card's, once something is connected.
assert.deepEqual(await trakt.locator('.gains p').allTextContents(), ['Your daily rows also learn from what you watch on Trakt.', 'Up Next and New for you follow your Trakt, so they include what you watch anywhere.', 'Adds your Trakt lists to Home.']); assert.equal(await guest.getByText('Trakt history').count(), 0);
assert.equal(await guest.getByText('as it plays', {exact: false}).count(), 0);
// MDBList is an account like Trakt, optional, and says what it is for before anything else; with none connected there is no switch.
const mdb = guest.locator('.accounts > li', {has: guest.getByRole('heading', {name: 'MDBList Free', exact: true})}).first();
assert.deepEqual(await mdb.locator('.gains p').allTextContents(), ['Adds your MDBList watchlist to Watchlist, and your MDBList lists to My lists and Add a row.', 'Your daily rows also learn from what you watch on MDBList, while Trakt isn’t connected.', 'Rows can hide what you’ve watched, once MDBList sync is on.']);
const MDB_SYNC = 'MDBList sync', TRAKT_SYNC = 'Trakt sync', LIST_SYNC = 'Sync my watchlist too', LIST_ROW = LIST_SYNC; assert.equal(await guest.getByRole('switch', {name: MDB_SYNC}).count(), 0);
// The Sync card, the row of each switch, and the card as it reads: every line of it, top to bottom (`said`), and its rows by name.
// Never on it: the words the card used to need explaining, or a long dash.
const BANNED = /favou?rites|hearts|lockstep|\bleads\b|in step|scrobbl|ledger|mirror|—/i;
const sync = guest.locator('.sync-card'), syncRow = (page, name) => page.locator('.sync-card .sync-row', {has: page.getByRole('switch', {name, exact: true})}), traktRow = syncRow(guest, TRAKT_SYNC), mdbRow = syncRow(guest, MDB_SYNC), listRow = syncRow(guest, LIST_SYNC);
// (Bringing her history in, while it is under way, is checked on its own, below: what else the card says is the same with it.)
const saidOn = async page => {const text = await page.locator('.sync-card').evaluateAll(cards => cards.flatMap(card => [...card.children]).filter(child => !child.classList.contains('levelling')).map(child => {const fold = child.querySelector('details'); if (fold) fold.open = true; const read = child.innerText; if (fold) fold.open = false; return read;}).join('\n')); assert.ok(!BANNED.test(text), text); return text.split('\n').map(part => part.trim()).filter(Boolean);}, said = () => saidOn(guest), rows = (page = guest) => page.locator('.sync-card .switch-row').getByRole('switch').evaluateAll(all => all.map(one => one.getAttribute('aria-label')));
const SENTENCE = {trakt: 'What you do in your apps reaches Trakt.', back: 'What you watch elsewhere and record on Trakt shows as watched in your apps within about 20 minutes while you’re using them, and within about an hour otherwise.', mdblist: 'What you do in your apps reaches MDBList, starting with what you watched and saved before.', list: 'Titles you add or take off on Trakt change in your apps. The other way needs Sync on.', listOn: 'Titles you add or take off on Trakt change in your apps too. What you save in your apps already reaches Trakt.'};
const TRAKT = [SENTENCE.trakt, SENTENCE.back];
// The foot, only while a sync is on: what reaches the accounts that are on, once; with Trakt sync on, what is not synced on purpose
// (the watchlist part only where that option is there).
const PROMISE = (to, your = 'your') => `Watch, mark watched or unwatched, add to or take off ${your} watchlist, drop or un-drop a show, or clear something from Continue Watching in any app: ${to}.`;
const NOT_SYNCED = 'Changes made directly on Trakt’s own site stay there, apart from new watches and drops. An un-watch made there can’t be followed, because Trakt keeps no list of them.', NOT_SYNCED_LIST = 'Changes made directly on Trakt’s own site stay there, apart from new watches, drops and, if you turned it on, your Trakt watchlist. An un-watch made there can’t be followed, because Trakt keeps no list of them.';
const LISTS_STAY = 'What you take off or undo on MDBList’s own site doesn’t reach Trakt.';
const FROM_LISTS = 'What you save or drop on MDBList’s own site reaches Trakt within about an hour.';
const DOES = 'What sync does', FOOT = {one: [DOES, PROMISE('MDBList gets it')], trakt: [DOES, PROMISE('Trakt gets it'), SENTENCE.back, NOT_SYNCED], traktList: [DOES, PROMISE('Trakt gets it'), SENTENCE.back, NOT_SYNCED_LIST], both: [DOES, PROMISE('Trakt and MDBList both get it'), SENTENCE.back, FROM_LISTS, NOT_SYNCED_LIST, LISTS_STAY], never: 'Sync never marks anything as unwatched.'};
const traktSwitch = sync.getByRole('switch', {name: TRAKT_SYNC});
assert.equal(await guest.getByRole('heading', {name: 'Your progress'}).count(), 0); assert.equal(await sync.count(), 0, 'no Sync card until something is connected'); assert.equal(await guest.locator('ul.accounts').count(), 1);
await both(guest, 'simple-01-nothing-connected', accountCards);
// Connect asks for her key, in place and with no Cancel (learned:D-UI-6): Escape closes it, focus back on Connect; left empty (a tap or
// Tab away) it closes too, and with something typed in it it stays. Nothing is changed either way.
{
  const mdbKey = guest.getByLabel('MDBList API key'), connectMdb = mdb.getByRole('button', {name: 'Connect'});
  await connectMdb.click(); await mdbKey.waitFor(); assert.equal(await mdbKey.evaluate(node => node === document.activeElement), true, 'the field has the focus');
  assert.equal(await mdb.getByRole('button', {name: 'Cancel'}).count(), 0, 'no Cancel');
  await mdbKey.press('Escape'); await mdbKey.waitFor({state: 'detached'}); await focusOn(guest, connectMdb, 'focus back on Connect');
  await connectMdb.click(); await mdbKey.fill('half-typed'); await guest.locator('main h1, main h2').first().click(); assert.equal(await mdbKey.count(), 1, 'typed in, it stays');
  await mdbKey.fill(''); await guest.locator('main h1, main h2').first().click(); await mdbKey.waitFor({state: 'detached'});
}
// Connecting Trakt: off to Trakt's sign-in and back to this page, which finishes it with Trakt (busy at first) and says so.
await traktIn(guest.context());
await trakt.getByRole('button', {name: 'Connect'}).click(); await trakt.getByText('Trakt asked us to wait a moment. Still connecting…').waitFor();
await toast(guest).filter({hasText: 'Trakt connected as adatrakt'}).waitFor(); await trakt.getByText('Connected as adatrakt').waitFor();
assert.equal(new URL(guest.url()).hash, '#/me/accounts', 'back where Connect was pressed, with nothing from Trakt left in the address');
// Signed in herself, the Sync card is now there with one row: Trakt, off, with a small Recommended tag beside its name and the
// row's one sentence. No box, no question, no second button for the same thing: the switch is the answer. Earlier plays are no
// part of it. Until she turns it on sync is off and the tag stays, through a reload too.
const tag = traktRow.locator('.switch-row h4 .tag');
await tag.getByText('Recommended', {exact: true}).waitFor(); assert.equal(await sync.locator('.consent').count(), 0); assert.equal(await sync.getByRole('checkbox').count(), 0);
assert.equal(await trakt.getByRole('heading', {name: /^Sync/}).count(), 1); assert.deepEqual(await rows(), [TRAKT_SYNC]);
// The whole card: its name, then one row. No line on top, no headings, no explaining, and with no sync on no line at the foot.
assert.deepEqual(await said(), ['Sync', 'Recommended', ...TRAKT]); assert.equal(await sync.locator('.sync-foot').count(), 0); assert.equal(await guest.getByText(FOOT.never).count(), 0); assert.equal(await sync.locator('h4').count(), 1);
assert.equal(await sync.locator('.status-line').count(), 0); assert.equal(await traktSwitch.getAttribute('aria-checked'), 'false'); assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).matching.on, false, 'off until she says');
assert.equal(await sync.getByRole('button').count(), 0, 'the switch is the only control');
await both(guest, 'simple-02-question-at-connect', accountCards);
await guest.reload(); await tag.waitFor();
// What she watched here before (made here directly in the local database) is no part of it, and with sync off nothing of it is
// offered or asked about.
sqlLocal(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'old-1', 'Old Film', 'Movie', 6000, 6000, 'Strand · Mac', 0, unixepoch() - 40 * 86400, '' FROM hubs;
  INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'old-2', 'Old Show', 'Season 1 · Episode 2', 2400, 2400, 'Strand · Mac', 0, unixepoch() - 30 * 86400, '' FROM hubs;
  INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'old-3', 'Barely Begun', 'Movie', 10, 6000, 'Strand · Mac', 0, unixepoch() - 20 * 86400, '' FROM hubs`);
// The offer as bringing her history in keeps it: a film and an episode Trakt lacks, by their TMDB ids, each with its date.
const offerFound = () => sqlLocal(`INSERT INTO rows_cache (hub, person, kind, at, items) SELECT id, 'ada', 'earlier', unixepoch(), json_object('keys', json_array(json_array('show/9001:1:2', unixepoch() - 30 * 86400), json_array('movie/9002', unixepoch() - 40 * 86400)),
  'names', json_object('show/9001', 'Old Show', 'movie/9002', 'Old Film')) FROM hubs WHERE true ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`);
const asks = []; guest.on('request', request => {const path = new URL(request.url()).pathname; if (/\/api\/people\/ada\/matching(\/|$)/.test(path)) asks.push(`${request.method()} ${path.split('/ada/')[1]}`);});
await guest.reload(); await tag.waitFor(); assert.equal(await sync.locator('.offer').count(), 0);
const isOff = () => sync.getByRole('switch', {name: TRAKT_SYNC, checked: false}).waitFor(), isOn = () => sync.getByRole('switch', {name: TRAKT_SYNC, checked: true}).waitFor(), dot = kind => traktRow.locator(`.status-line .dot.${kind}`).count(), under = () => traktRow.locator('.status-line, .quiet').allTextContents();
// Off: the switch says so, and nothing under it does. Her manager, looking at her page, sees the row without the tag.
await isOff(); assert.deepEqual(await under(), []);
await owner.goto(BASE + '/#/person/ada/accounts'); await owner.reload(); await owner.locator('.sync-card .switch-row h4').first().waitFor(); assert.deepEqual(await rows(owner), [TRAKT_SYNC]); assert.equal(await owner.locator('.sync-card .tag').count(), 0, 'no tag on the manager’s view');
assert.equal(await sync.locator('.offer').count(), 0); assert.deepEqual(asks, [], 'with sync off nothing is asked about earlier plays');
assert.deepEqual(await said(), ['Sync', 'Recommended', ...TRAKT]); await both(guest, 'simple-03-trakt-only-off', accountCards);
// The switch turns it on, with no other step: catching up starts at once, a pass at a time, with one calm line meanwhile (the passes
// are answered here, the second held a moment, so the line can be seen).
let passGo; const held = new Promise(done => {passGo = done;}), passed = {n: 0}, passAt = /\/api\/people\/ada\/matching\/pass$/, turned = [];
const passing = async route => {if (++passed.n === 1) return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({trakt: 12, home: 0, left: 25, more: true})}); await held; return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({trakt: 0, home: 0, left: 0, more: false})});};
guest.on('request', request => {if (request.method() === 'POST' && /\/api\/people\/ada\/matching$/.test(new URL(request.url()).pathname)) turned.push(request.postDataJSON());});
await guest.route(passAt, passing); await traktSwitch.click(); await toast(guest).filter({hasText: 'Trakt sync is on'}).waitFor();
assert.deepEqual(turned.at(-1), {on: true, earlier: false}, 'turning sync on never sends earlier plays');
await traktRow.locator('.status-line').getByText('Catching up. You can keep watching.', {exact: true}).waitFor(); await guest.waitForTimeout(600); assert.equal(passed.n, 2, 'one round of passes, not two');
assert.equal(await traktSwitch.getAttribute('aria-checked'), 'true'); assert.deepEqual(await under(), ['Catching up. You can keep watching.']);
await both(guest, 'simple-09a-status-catching-up', accountCards); passGo();
// Just on: nothing under the switch repeats what sync does, and nothing is said of a check before one has run. The question does not come back.
const syncIs = sets => {sqlLocal(`UPDATE sync SET ${sets}`); return guest.reload();}, time = () => Math.floor(Date.now() / 1000);
await traktRow.locator('.status-line').waitFor({state: 'detached'}); await isOn(); assert.equal(await tag.count(), 0, 'turned on: the tag is gone'); assert.equal(await traktRow.locator('.quiet').count(), 0);
// Turned on, her history is brought in by the hub (worker/level.ts): one line on top of the card, a bar and how far it has got, and
// while a long way is left to go to her own server, that MDBList would be quicker. Gone once it is done.
{
  const levelling = sync.locator('.levelling');
  await levelling.getByText('Copying your watch history', {exact: true}).waitFor(); await levelling.getByText('Getting started', {exact: true}).waitFor();
  sqlLocal("UPDATE level SET total = 3000, done = 1200, home = 1800 WHERE person = 'ada'"); await guest.reload();
  await levelling.getByText('1,200 of 3,000 done', {exact: true}).waitFor(); assert.equal(await levelling.getByRole('progressbar').getAttribute('aria-valuenow'), '40');
  await levelling.getByText(/^Connecting MDBList above would finish this sooner\. MDBList keeps a copy of your watched marks too\.$/).waitFor();
  assert.ok(!BANNED.test(await levelling.innerText())); await both(guest, 'simple-09c-bringing-in-history', accountCards);
  // What bringing it in found that Trakt lacks from before, as it keeps it for the offer (worker/level.ts, offered): put in place
  // here, as no background run comes round in this test.
  offerFound(); sqlLocal('DELETE FROM level'); await guest.reload(); await levelling.waitFor({state: 'detached'}); await traktRow.locator('.status-line').waitFor({state: 'detached'}); await isOn();
}
// Under the switch, once: what she watched before turning sync on that Trakt lacks. How many, then Show them (each with its date,
// newest first), Add them and Not now. What adding means is said only when asked.
const offer = traktRow.locator('.offer');
const EARLIER = '2 things you’ve watched aren’t on Trakt.'; await offer.getByText(EARLIER, {exact: true}).waitFor(); assert.equal(await guest.getByText('Trakt can’t undo this in one go.').count(), 0, 'only in the confirm');
assert.deepEqual(await offer.locator('.offer-actions button').allTextContents(), ['Show them', 'Add them', 'Not now']); assert.equal(await offer.locator('.listed').count(), 0);
// Each with a tick box, all ticked to start with.
await offer.getByRole('button', {name: 'Show them'}).click(); const listed = await offer.locator('.listed .pick-play').allTextContents();
assert.deepEqual(await offer.locator('.listed input[type=checkbox]').evaluateAll(all => all.map(box => box.checked)), [true, true]);
assert.equal(listed.length, 2, 'as many as the line says'); assert.match(listed[0], /^Old Show · Season 1 · Episode 2 · \S/); assert.match(listed[1], /^Old Film · Movie · \S/);
// Each tick box beside its title, on one compact row: the box's top within the title's first line, the row about one line tall.
for (const row of await offer.locator('.listed .pick-play').all()) {
  const box = await row.locator('input').boundingBox(), text = await row.locator('span').boundingBox(), whole = await row.boundingBox();
  assert.ok(box.x + box.width <= text.x && box.y < text.y + 18 && box.y + box.height > text.y && whole.height <= 40, JSON.stringify({box, text, whole}));
}
assert.deepEqual(turned.at(-1), {on: true, earlier: false}, 'looking sends nothing');
// Every one unticked: the button is Leave these off (all of them, for good), asked first; Cancel leaves it as it was.
for (const box of await offer.locator('.listed input[type=checkbox]').all()) await box.uncheck();
assert.deepEqual(await offer.locator('.offer-actions button').allTextContents(), ['Hide them', 'Leave these off', 'Not now']);
await offer.getByRole('button', {name: 'Leave these off'}).click(); const leaving = guest.getByRole('dialog', {name: 'Leave 2 things off Trakt?'}); await leaving.getByText('They won’t be sent to Trakt or offered again.', {exact: true}).waitFor();
await leaving.getByRole('button', {name: 'Cancel'}).click(); assert.ok(!asks.includes('POST matching/leave'), 'nothing left off');
for (const box of await offer.locator('.listed input[type=checkbox]').all()) await box.check();
assert.deepEqual(await offer.locator('.offer-actions button').allTextContents(), ['Hide them', 'Add them', 'Not now']); await offer.getByRole('button', {name: 'Hide them'}).click();
assert.deepEqual(await said(), ['Sync', EARLIER, 'Show them', 'Add them', 'Not now', ...FOOT.trakt, 'What was synced']); await both(guest, 'simple-05-offer-earlier-plays', accountCards);
// Not now hides the line for good for those plays: through a reload, and the hub remembers it.
await offer.getByRole('button', {name: 'Not now'}).click(); await offer.waitFor({state: 'detached'}); assert.ok(asks.includes('POST matching/later'));
await guest.reload(); await isOn(); await guest.waitForTimeout(400); assert.equal(await offer.count(), 0, 'stays hidden');
assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).matching.passed, true);
// Turned off and on again later, the plays from before this turning on are offered once more, and Add them sends them: the one
// write that says earlier plays too, then a round of catching up.
await traktSwitch.click(); await toast(guest).filter({hasText: 'Trakt sync is off. Nothing is sent to Trakt and nothing comes back.'}).waitFor(); await isOff();
assert.deepEqual(await under(), []); assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).matching.on, false); assert.equal(await offer.count(), 0);
assert.equal(await sync.getByText('still reaches', {exact: false}).count(), 0);
await guest.waitForTimeout(1100); passed.n = 1; await traktSwitch.click(); await toast(guest).filter({hasText: 'Trakt sync is on'}).waitFor();
// Brought in again as it turns on, and counted again.
await sync.locator('.levelling').waitFor(); assert.equal(await offer.count(), 0, 'not while it is being brought in'); offerFound(); sqlLocal('DELETE FROM level'); await guest.reload(); await isOn();
await offer.getByText(EARLIER, {exact: true}).waitFor(); const rounds = passed.n;
// Add them asks first, in a small confirm that says the one thing worth knowing; Cancel sends nothing.
const sure = guest.locator('dialog.sheet'); await offer.getByRole('button', {name: 'Add them'}).click(); await sure.getByRole('heading', {name: 'Add 2 things to Trakt?'}).waitFor();
await sure.getByText('Trakt can’t undo this in one go.', {exact: true}).waitFor(); await both(guest, 'simple-05b-offer-earlier-plays-confirm', sure);
await sure.getByRole('button', {name: 'Cancel'}).click(); await sure.waitFor({state: 'detached'}); assert.deepEqual(turned.at(-1), {on: true, earlier: false}, 'nothing sent'); await offer.getByText(EARLIER, {exact: true}).waitFor();
// One unticked: Add them sends the other, and the hub leaves that one out for good (never sent, never offered again).
await offer.getByRole('button', {name: 'Show them'}).click(); await offer.locator('.pick-play', {hasText: 'Old Film'}).getByRole('checkbox').uncheck();
await offer.getByText('1 thing unticked stays off Trakt and won’t be offered again.', {exact: true}).waitFor();
await offer.getByRole('button', {name: 'Add them'}).click(); await sure.getByRole('heading', {name: 'Add 1 thing to Trakt?'}).waitFor(); await sure.getByRole('button', {name: 'Add them'}).click();
await toast(guest).filter({hasText: 'Adding 1 thing to Trakt'}).waitFor(); assert.deepEqual(turned.at(-1), {on: true, earlier: true, leave: ['movie/9002']});
assert.ok(JSON.parse(sqlLocal("SELECT skipped FROM drift WHERE person = 'ada'")[0].results[0]?.skipped ?? '[]').includes('w:movie/9002'), 'left out for good');
await offer.waitFor({state: 'detached'}); await guest.waitForTimeout(400); assert.equal(passed.n, rounds + 1, 'one more round, for them'); await guest.unroute(passAt, passing);
sqlLocal("DELETE FROM plays WHERE item LIKE 'old-%'");
await guest.reload(); await isOn(); assert.equal(await tag.count(), 0, 'no tag again'); assert.equal(await offer.count(), 0);
assert.equal(await sync.getByRole('button', {name: /^(Done|Turn off|Change|Turn on)$/}).count(), 0, 'on is on and off is off: the switch is the only control');
// Once a good check has run: when, quietly, and nothing else under the switch. The card, whole.
await syncIs(`good = ${time()}`); const CHECKED = /^Last checked \d[^.]*$/; await traktRow.locator('.quiet').getByText(CHECKED).waitFor(); assert.equal(await traktRow.locator('.status-line').count(), 0);
{const all = await said(); assert.match(all[1], CHECKED); assert.deepEqual([...all.slice(0, 1), ...all.slice(2)], ['Sync', ...FOOT.trakt, 'What was synced']);} await both(guest, 'simple-04-trakt-only-on', accountCards);
// What was synced: one short list, newest first, of what the hub did (made here directly in the local database). A play only noted
// as never to be sent again has no title and is not listed.
sqlLocal(`INSERT INTO sent (hub, person, place, play, at, title, detail) SELECT id, 'ada', 'trakt', 'w:movie/438631', unixepoch() - 86400, 'Dune', 'Movie' FROM hubs;
  INSERT INTO sent (hub, person, place, play, at, title, detail) SELECT id, 'ada', 'here', 'ip:show/83867:2:4@2026-01-01T00:00:00.000Z', unixepoch() - 3600, 'Andor', 'Season 2 · Episode 4' FROM hubs;
  INSERT INTO sent (hub, person, place, play, at, title, detail) SELECT id, 'ada', 'here', 'ir:movie/949@2026-01-02T00:00:00.000Z', unixepoch() - 90000, 'Heat', 'Movie' FROM hubs;
  INSERT INTO sent (hub, person, place, play, at, title, detail) SELECT id, 'ada', 'trakt', 'r:movie/603@1', unixepoch() - 100000, 'The Matrix', 'Movie' FROM hubs;
  INSERT INTO sent (hub, person, place, play, at) SELECT id, 'ada', 'here', 'u:movie/603', unixepoch() FROM hubs;
  INSERT INTO sent (hub, person, place, play, at) SELECT id, 'ada', 'here', 'i:movie/1', unixepoch() FROM hubs`);
await sync.getByRole('button', {name: 'What was synced'}).click(); await sync.locator('.synced .listed p').first().waitFor(); const synced = await sync.locator('.synced .listed p').allTextContents();
assert.equal(synced.length, 4); assert.match(synced[0], /^Andor · Season 2 · Episode 4 · paused spot added here · \S/); assert.match(synced[1], /^Dune · Movie · added to Trakt · \S/);
// A spot that took the place of an earlier one says so.
assert.match(synced[2], /^Heat · Movie · paused spot updated here · \S/);
// A title she marked unwatched in an app says so in plain words; the note that keeps it unwatched is not listed.
assert.match(synced[3], /^The Matrix · Movie · removed from Trakt · \S/);
await both(guest, '12i-trakt-what-was-synced', accountCards); await sync.getByRole('button', {name: 'Hide what was synced'}).click(); sqlLocal('DELETE FROM sent');
// Trakt asked the hub to wait: said with the time in one short sentence, in place of the quiet line, and no button until then.
const told = () => sqlLocal("INSERT INTO runs (job, at, count, since) VALUES ('trakt-pause', unixepoch() + 1800, 1, unixepoch()) ON CONFLICT (job) DO UPDATE SET at = excluded.at, since = excluded.since");
told(); await guest.reload();
await traktRow.locator('.status-line').getByText(/^Trakt asked us to wait until \d[^.]*\.$/).waitFor(); assert.equal((await under()).length, 1, 'one line, and not Last checked beside it'); assert.equal(await dot('wait'), 1);
assert.equal(await traktRow.locator('.status-line button').count(), 0, 'no button until then'); await both(guest, 'simple-09b-status-told-to-wait', accountCards); sqlLocal("DELETE FROM runs WHERE job = 'trakt-pause'");
// A wait over within seconds is not said.
sqlLocal("INSERT INTO runs (job, at, count, since) VALUES ('trakt-pause', unixepoch() + 15, 1, unixepoch())"); await guest.reload(); await guest.waitForLoadState('networkidle');
assert.equal(await traktRow.locator('.status-line').getByText(/^Trakt asked us to wait/).count(), 0, 'a short wait is not said'); told(); await guest.reload();
await traktRow.locator('.status-line').getByText(/^Trakt asked us to wait until \d[^.]*\.$/).waitFor(); assert.equal((await under()).length, 1);
// With something of hers waiting for it: how many and when, a bar filling up to then, and what they are when she opens them.
sqlLocal(`INSERT INTO plays (hub, person, item, title, detail, updated) SELECT id, 'ada', 'wait-ep', 'Nocturne', 'Season 1 · Episode 4', unixepoch() FROM hubs;
  INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', 'wait-ep', k.kind, '/x', '{}', unixepoch() - 600, 1, unixepoch() + 1800, 0 FROM hubs, (SELECT 'stop' AS kind UNION ALL SELECT 'mark') k`); await guest.reload();
await traktRow.locator('.status-line').getByText(/^2 changes waiting for Trakt\. Going at \d[^.]*\.$/).waitFor(); assert.equal(await traktRow.locator('.wait-bar').count(), 1);
const filled = Number(await traktRow.locator('.wait-bar').getAttribute('aria-valuenow')); assert.ok(filled > 10 && filled < 40, String(filled));
await traktRow.getByRole('button', {name: 'Show them'}).click(); await traktRow.locator('.waiting .listed p').first().waitFor();
assert.deepEqual(await traktRow.locator('.waiting .listed p').allTextContents(), ['Nocturne · Season 1 · Episode 4 · watched, ticked']);
await both(guest, 'simple-09b2-status-waiting', accountCards); sqlLocal("DELETE FROM trakt_outbox; DELETE FROM plays WHERE item = 'wait-ep'; DELETE FROM runs WHERE job = 'trakt-pause'");
// Not answering, with no time given: said at once, in one short sentence.
await syncIs(`failing = ${time() - 3600}, why = 'Trakt didn’t answer just now.'`);
await traktRow.locator('.status-line').getByText('Trakt isn’t answering. We’ll try again within the hour.', {exact: true}).waitFor(); assert.equal((await under()).length, 1); await both(guest, 'simple-09c-status-not-answering', accountCards);
// Plays of hers waiting for Trakt a while (it keeps turning them away), though no look has failed: the same, not green.
await syncIs('failing = NULL, why = NULL'); sqlLocal(`INSERT INTO trakt_outbox (hub, person, item, kind, path, body, made, tries, next, doubt) SELECT id, 'ada', 'x', 'mark', '/sync/history', '{}', unixepoch() - 1200, 3, unixepoch() + 9000, 0 FROM hubs`); await guest.reload();
await traktRow.locator('.status-line').getByText('1 change waiting for Trakt. Trakt isn’t answering. We’ll try again within the hour.', {exact: true}).waitFor(); assert.equal((await under()).length, 1); sqlLocal('DELETE FROM trakt_outbox');
// Three days of it: since when, and Try again.
await syncIs(`failing = ${time() - 4 * 86400}, why = 'Trakt didn’t answer just now.'`);
await traktRow.locator('.status-line').getByText(/^Trakt hasn’t answered since \w+\. Try again$/).waitFor(); await traktRow.getByRole('button', {name: 'Try again'}).waitFor(); assert.equal((await under()).length, 1); await both(guest, 'simple-09d-status-stopped-try-again', accountCards);
// MDBList not answering: said as it is, a wait. MDBList refusing her key (401 or 403): said, with what to do about it. Trakt refusing
// her account itself: said as Trakt says it, however long (learned:D-ST-2), never as Trakt not answering.
await syncIs(`failing = ${time() - 3600}, why = 'MDBList isn’t taking requests from your key right now. If this lasts a day, paste a new key.'`);
await traktRow.locator('.status-line').getByText('MDBList isn’t taking requests from your key right now. If this lasts a day, paste a new key.', {exact: true}).waitFor(); assert.equal(await traktRow.locator('.status-line .dot.wait').count(), 1);
await syncIs(`failing = ${time() - 3600}, why = 'MDBList refused this key. A new key from MDBList puts it right.'`);
await traktRow.locator('.status-line').getByText('MDBList isn’t accepting your key. Connect MDBList again with a new one.', {exact: true}).waitFor(); assert.equal((await under()).length, 1); await both(guest, 'simple-09e-status-mdblist-key', accountCards);
await syncIs(`failing = ${time() - 4 * 86400}, why = 'Trakt has locked this account. Trakt’s support can unlock it.'`);
await traktRow.locator('.status-line').getByText('Trakt has locked this account. Trakt’s support can unlock it.', {exact: true}).waitFor(); assert.equal(await traktRow.locator('.status-line .dot.off').count(), 1);
// Her Trakt sign-in lapsed (as the hub would say it; the login itself is sealed, so the answer is changed on its way to the page):
// the Trakt card says to sign in again and offers Connect; the Sync card says it is paused and where to sign in, its switch not to be used.
const lapsed = async route => {const response = await route.fetch(), body = await response.json(); body.hub.people[0].history.again = true; return route.fulfill({response, json: body});};
await syncIs('failing = NULL, why = NULL'); await guest.route('**/api/state', lapsed); await guest.reload();
await trakt.getByText('Trakt needs you to sign in again.', {exact: true}).waitFor(); await trakt.getByRole('button', {name: 'Connect'}).waitFor();
await traktRow.locator('.status-line').getByText('Paused. Sign in to Trakt again, above.', {exact: true}).waitFor(); assert.equal((await under()).length, 1); assert.ok(await traktSwitch.isDisabled());
await both(guest, 'simple-09f-status-sign-in-again', accountCards); await guest.unroute('**/api/state', lapsed);
// She turns it off with the switch: the toast says so, and nothing is left under the switch.
await guest.reload(); await isOn(); await traktSwitch.click();
await toast(guest).filter({hasText: 'Trakt sync is off. Nothing is sent to Trakt and nothing comes back.'}).waitFor();
await isOff(); assert.deepEqual(await under(), []); assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).matching.on, false);
const [asked] = signins; assert.equal(asked.response_type, 'code'); assert.equal(asked.code_challenge_method, 'S256'); assert.equal(asked.prompt, undefined);
assert.equal(asked.redirect_uri, `${BASE}/api/trakt/callback`); assert.equal(await guest.evaluate(() => sessionStorage.length), 0);
// The Trakt watchlist in her apps (worker/hearts.ts): not offered here, where nobody has a setup of their own. As the hub offers
// it to someone who may have it (the answer is changed on its way to the page, as above): one row, off, with its one sentence;
// turning it on asks the hub, which says so, and her setup stays as it is.
const favs = sync.getByRole('switch', {name: LIST_SYNC}), part = listRow;
assert.equal(await favs.count(), 0); assert.deepEqual(await rows(), [TRAKT_SYNC]);
let favsOn = false, favExtra = 0, favSync = false; const favAsked = [];
// (`favSync`: her Trakt sync shown as on, checked just now, which the offer under the switch needs: it writes to Trakt.)
const favOffered = async route => {const response = await route.fetch(), body = await response.json(), me = body.hub.people[0]; me.hearts = {on: favsOn, ...(favsOn && favExtra ? {extra: favExtra, more: false} : {})}; if (favSync) Object.assign(me.matching, {on: true, good: Math.floor(Date.now() / 1000)}); return route.fulfill({response, json: body});};
const favTurning = route => {const path = new URL(route.request().url()).pathname.split('/favorites')[1]; favAsked.push(path ? path : route.request().postDataJSON()); if (!path) favsOn = favAsked.at(-1).on; const added = path === '/add' ? favExtra : 0; if (path) favExtra = 0; return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(path ? {added} : {})});};
const synced_ = []; guest.on('request', request => {if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/sync') synced_.push(1);});
await guest.route('**/api/state', favOffered); await guest.route('**/api/people/ada/favorites', favTurning); await guest.route('**/api/people/ada/favorites/*', favTurning); await guest.reload();
await favs.waitFor(); assert.equal(await favs.getAttribute('aria-checked'), 'false'); assert.deepEqual(await rows(), [TRAKT_SYNC, LIST_SYNC]);
// Only Trakt is connected: nothing is said of MDBList. The card, whole.
assert.deepEqual(await part.locator('p').allTextContents(), [SENTENCE.list]); assert.ok(!/MDBList/.test((await sync.allTextContents()).join(' '))); assert.equal(await part.locator('.offer').count(), 0);
assert.deepEqual(await said(), ['Sync', ...TRAKT, LIST_ROW, SENTENCE.list]);
await both(guest, 'simple-03b-trakt-only-watchlist-off', accountCards);
// On, with titles she had saved that Trakt lacks (as the cron counted them): with Trakt sync off nothing is offered (adding them
// writes to Trakt); with it on, offered once under the switch, in one line, to add or leave.
// (Opening the page brings her setup in step, in as many passes as that takes: over before counting starts, or its last passes
// would be counted as the switch's.)
{let quiet = 0, last = -1; for (let i = 0; i < 120 && quiet < 8; i++) {quiet = synced_.length === last ? quiet + 1 : 0; last = synced_.length; await guest.waitForTimeout(250);} assert.equal(quiet, 8, `still syncing after ${last} calls`);}
favExtra = 3; const before_ = synced_.length; await favs.click(); await toast(guest).filter({hasText: 'Your Trakt watchlist changes your apps too'}).waitFor(); assert.deepEqual(favAsked, [{on: true}]);
await sync.getByRole('switch', {name: LIST_SYNC, checked: true}).waitFor(); await guest.waitForTimeout(600); assert.equal(synced_.length, before_, 'her setup does not change with it');
assert.equal(await part.locator('.offer').count(), 0); favSync = true; await guest.reload(); await favs.waitFor();
await part.locator('.offer').getByText('3 titles on your watchlist in the apps aren’t on your Trakt watchlist.', {exact: true}).waitFor(); assert.deepEqual(await part.locator('.offer-actions button').allTextContents(), ['Add them', 'Not now']);
assert.deepEqual((await said()).filter(line => !CHECKED.test(line)), ['Sync', LIST_ROW, SENTENCE.listOn, '3 titles on your watchlist in the apps aren’t on your Trakt watchlist.', 'Add them', 'Not now', ...FOOT.traktList, 'What was synced']);
await both(guest, 'simple-06-offer-saved-titles', accountCards);
// Add them asks first, in a small confirm; Cancel sends nothing.
await part.getByRole('button', {name: 'Add them'}).click(); await sure.getByRole('heading', {name: 'Add 3 titles to your watchlist?'}).waitFor(); await sure.getByText('They go on your Trakt watchlist. You can take any of them off later.', {exact: true}).waitFor();
await both(guest, 'simple-06b-offer-saved-titles-confirm', sure); await sure.getByRole('button', {name: 'Cancel'}).click(); await sure.waitFor({state: 'detached'}); assert.deepEqual(favAsked, [{on: true}], 'nothing sent');
await part.getByRole('button', {name: 'Add them'}).click(); await sure.getByRole('button', {name: 'Add them'}).click(); await toast(guest).filter({hasText: 'Adding 3 to your watchlist'}).waitFor(); assert.equal(favAsked.at(-1), '/add'); await part.locator('.offer').waitFor({state: 'detached'});
favExtra = 1; await guest.reload(); await part.locator('.offer').getByText('1 title on your watchlist in the apps isn’t on your Trakt watchlist.', {exact: true}).waitFor();
await part.getByRole('button', {name: 'Not now'}).click(); await toast(guest).filter({hasText: 'Left as they are'}).waitFor(); assert.equal(favAsked.at(-1), '/later'); await part.locator('.offer').waitFor({state: 'detached'});
await favs.click(); await toast(guest).filter({hasText: 'Your Trakt watchlist no longer changes your apps. Nothing was removed.'}).waitFor(); assert.deepEqual(favAsked.at(-1), {on: false}); favSync = false;
await guest.unroute('**/api/state', favOffered); await guest.unroute('**/api/people/ada/favorites', favTurning); await guest.unroute('**/api/people/ada/favorites/*', favTurning); await guest.reload(); await isOff(); assert.equal(await favs.count(), 0);
// An older Trakt link made through AIOMetadata, kept from before (made here directly in the local database), is never mentioned:
// nothing reads or offers it any more.
sqlLocal("INSERT INTO secrets (hub, owner, kind, value) SELECT id, 'ada', 'trakt', 'x' FROM hubs");
await guest.reload(); await trakt.getByText('Connected as adatrakt').waitFor(); await shot(guest, '13-accounts-connected');
assert.equal(await guest.getByText(/older Trakt link|Nothing uses it any more/).count(), 0); assert.equal(await trakt.getByRole('button', {name: 'Disconnect it'}).count(), 0);
sqlLocal("DELETE FROM secrets WHERE owner = 'ada' AND kind = 'trakt'");
await trakt.getByRole('button', {name: 'Manage Trakt'}).click(); await trakt.getByRole('button', {name: 'Disconnect', exact: true}).click(); await guest.getByRole('heading', {name: 'Disconnect Trakt?'}).waitFor(); await guest.getByRole('button', {name: 'Cancel'}).click(); await trakt.getByText('Connected as adatrakt').waitFor();
// With Trakt connected, Recently Watched is on Home right after Watchlist. Switching any row makes her Home her own.
// (The picked rows, two of them right after Watchlist, aside.)
await guest.goto(BASE + '/#/me/home'); const onHome = guest.locator('.rows .row:not(.fixed):not([data-place]):not(.ghost):not(.off) h3');
// One rule for where a row comes from. A row from her own account or watching says so in a pill, and its line says only what
// it holds; a row from a public source names it in plain text after its kind, and has no pill. Never both.
assert.deepEqual((await onHome.allTextContents()).slice(0, 4), ['Watchlist', 'Recommended Movies', 'Recommended Shows', 'Recently Watched']); assert.deepEqual((await guest.locator('.rows li .whence').allTextContents()).slice(0, 4), ['Your Trakt', 'From your activity', 'From your activity', 'From your activity']);
assert.equal(await guest.locator('.rows li', {hasText: 'Recommended Movies'}).locator('.row-text p span').textContent(), 'Movies');
assert.equal(await guest.locator('.rows li', {hasText: 'Watchlist'}).locator('.row-text p span').textContent(), 'Movies & shows, newest first');
{const lines = await guest.locator('.rows li').evaluateAll(rows => rows.map(row => [row.querySelector('.whence')?.textContent ?? '', row.querySelector('.row-text p span')?.textContent ?? '']));
  for (const [pill, line] of lines) assert.ok(pill ? !/ · (Trakt|MDBList|TMDB)$/.test(line) : true, `a pill and a source on one row: ${pill} / ${line}`);
  assert.ok(lines.some(([pill, line]) => !pill && / · (Trakt|TMDB)$/.test(line)), 'public rows still name their source in the line'); assert.ok(lines.every(([pill]) => !/^From /.test(pill) || pill === 'From your activity'), 'a pill names an account, or says the row is from their activity');}
await both(guest, '13e-home-own-rows', guest.locator('.rows'));
// Continue Watching, Next Up and Upcoming on her own Home (learned:D-HM-4): one locked entry first, greyed, with nothing to drag or
// switch; its posters on the line as her Home opens (read then: its answer stood in for here, tests/api.test.mjs has the read itself);
// opened, read again, one sheet with the three as her own server has them now, each a shelf of poster cards.
{const fixed = guest.locator('.rows > li.fixed'), first = fixed.first(); let asked = 0;
  assert.deepEqual(await fixed.locator('h3').allTextContents(), ['Continue Watching, Next Up and Upcoming']);
  assert.equal(await first.locator('[role=switch], .grip').count(), 0); assert.ok(Number(await first.evaluate(row => getComputedStyle(row).opacity)) < 1);
  await guest.route('**/api/firstrows*', route => {asked++; return route.fulfill({json: {signedIn: true, continueWatching: [{name: 'Quiet Film', at: 65, runTime: 6000, art: 'film-rows'}, {name: 'Harbour Lights', season: 1, episode: 2, title: 'Row 2', at: 996}], nextUp: [], upcoming: [{name: 'Harbour Lights', season: 2, episode: 1, title: 'Return', out: '2027-01-08'}]}});});
  await guest.reload(); await first.locator('.row-art .posters span:not(.blank)').first().waitFor(); assert.equal(asked, 1, 'read as her Home opens, its posters on the line at once');
  await first.getByRole('button', {name: 'About Continue Watching, Next Up and Upcoming'}).click(); const sheet = guest.getByRole('dialog', {name: 'Continue Watching, Next Up and Upcoming'});
  await sheet.getByText('Quiet Film').waitFor(); assert.equal(asked, 2);
  // Laid out as the player's Home: three shelves of poster cards, each named with its count, under one short lead.
  assert.equal(await sheet.locator('.sheet-lead').textContent(), 'As your server has them now. Your apps put these first.');
  assert.deepEqual(await sheet.locator('.app-list h3').allTextContents(), ['Continue Watching · 2', 'Next Up · 0', 'Upcoming · 1']);
  const part = name => sheet.getByRole('region', {name}), going = part('Continue Watching').locator('.shelf-card');
  // A card: the name, then a short line (no episode title); the whole of it in its title and label, so nothing is lost.
  assert.deepEqual(await going.locator('strong').allTextContents(), ['Quiet Film', 'Harbour Lights']);
  assert.deepEqual(await going.locator('small').allTextContents(), ['1:05 in', 'S1 · E2 · 16:36 in']);
  assert.deepEqual(await going.evaluateAll(cards => cards.map(card => [card.title, card.getAttribute('aria-label')])), [['Quiet Film · 1:05 in', 'Quiet Film · 1:05 in'], ['Harbour Lights · Season 1 · Episode 2 · Row 2 · 16:36 in', 'Harbour Lights · Season 1 · Episode 2 · Row 2 · 16:36 in']]);
  // How far in, a thin bar under the poster, only where both that and the length are known; the other card keeps its place.
  assert.equal(await going.nth(0).locator('.bar i').evaluate(bar => bar.style.width), '1.1%'); assert.equal(await going.nth(1).locator('.bar i').count(), 0);
  {const [one, two] = await going.locator('strong').evaluateAll(names => names.map(name => name.getBoundingClientRect().top)); assert.equal(one, two, 'the names line up');}
  // An empty shelf keeps its place with blank cards, and says so.
  await part('Next Up').getByText('Nothing here now.').waitFor(); assert.ok(await part('Next Up').locator('.shelf-empty .posters span.blank').count() > 0); assert.equal(await part('Next Up').locator('.shelf-card').count(), 0);
  // Upcoming: the day it comes out as a chip on the poster, its year as it isn't this one; no "Out".
  const soon = part('Upcoming').locator('.shelf-card');
  assert.match(await soon.locator('.shelf-date').textContent(), new Date().getFullYear() === 2027 ? /^(Jan 8|8 Jan)$/ : /^(Jan 8, 2027|8 Jan 2027)$/); // the year shows only outside this one assert.equal(await soon.locator('small').textContent(), 'S2 · E1');
  assert.match(await soon.getAttribute('aria-label'), new Date().getFullYear() === 2027 ? /^Harbour Lights · Season 2 · Episode 1 · Return · Out (January 8|8 January)$/ : /^Harbour Lights · Season 2 · Episode 1 · Return · Out (January 8, 2027|8 January 2027)$/);
  await sheet.getByRole('button', {name: 'Close'}).click(); await first.locator('.row-art .posters span:not(.blank)').first().waitFor();
  await first.getByRole('button', {name: 'About Continue Watching, Next Up and Upcoming'}).click(); await sheet.getByText('Quiet Film').waitFor(); assert.equal(asked, 3, 'read again each time it is opened');
  await sheet.getByRole('button', {name: 'Close'}).click(); await guest.unroute('**/api/firstrows*');
  // Her server not read just then: a shelf from the hub's copy says how old it is (worker/approws.ts); one with no copy stays blank.
  await guest.route('**/api/firstrows*', route => route.fulfill({json: {signedIn: true, refused: true, continueWatching: [{name: 'Quiet Film', at: 65, runTime: 6000}], nextUp: null, upcoming: null, kept: {continueWatching: Date.now() - 2 * 3600_000}}}));
  await first.getByRole('button', {name: 'About Continue Watching, Next Up and Upcoming'}).click(); await sheet.locator('.shelf-note').waitFor();
  assert.equal(await sheet.locator('.sheet-lead').textContent(), 'As your server has them, or last had them. Your apps put these first.');
  await sheet.getByText('Your server turned the hub’s sign-in away just now.').waitFor();
  assert.equal(await part('Continue Watching').locator('.shelf-note').textContent(), 'As it was 2 h ago. Your server couldn’t be read just now.');
  assert.equal(await part('Upcoming').locator('.shelf-note, .shelf-card').count(), 0); assert.equal(await part('Upcoming').locator('.shelf-empty p').count(), 0, 'turned away with no copy: blank, the line above says why');
  await sheet.getByRole('button', {name: 'Close'}).click(); await guest.unroute('**/api/firstrows*');}
// Each account-driven row says in one line, where it is edited, what it is and how it is put together.
const aboutOf = async name => {await guest.locator('.rows li', {hasText: name}).first().getByRole('button', {name: 'Edit'}).click(); const about = await guest.locator('dialog.sheet .about-row').textContent(); return about;};
const closeSheet = () => guest.locator('dialog.sheet').getByRole('button', {name: 'Close'}).click();
assert.equal(await aboutOf('Watchlist'), 'Your Trakt watchlist, newest added first.');
if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/real-sync-7-row-edit-about-${width < 600 ? 'phone' : 'wide'}.png`});} await guest.setViewportSize({width: 390, height: 844});
await closeSheet(); assert.equal(await aboutOf('Recommended Movies'), 'Movies Trakt recommends for you, mixed with movies like the ones you watched or downloaded lately. What both suggest comes first. What you watched, downloaded or have on a watchlist is left out.');
await closeSheet(); // Her Trakt sync is off, so Trakt does not hear of what she watches here: the row says it takes both.
assert.equal(await aboutOf('Recently Watched'), 'What you watched lately, newest first, each show once. From your Trakt history and what you finished in your apps.'); await closeSheet();
// The rows that start off (Up Next, New for you) are in the list, greyed, switched off, and open like any row: their sheet says the
// same line. With her Trakt sync off, each also says what her watching here adds to Trakt's own.
const addSheet = guest.getByRole('dialog', {name: 'Add a row'}), openAdd = async () => {await guest.getByRole('button', {name: '+ Add a row'}).click(); await addSheet.waitFor();}, offRow = name => guest.locator('.rows .row.off', {has: guest.locator('h3', {hasText: new RegExp(`^${name}$`)})});
await offRow('Up Next').waitFor(); if (shots) {await offRow('Up Next').scrollIntoViewIfNeeded(); for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/home-2-off-in-place-own-${width}.png`});} await guest.setViewportSize({width: 390, height: 844});}
assert.equal(await aboutOf('New for you'), 'From your Trakt: new episodes of shows you watch and watchlist movies out on disc or to stream, as Trakt dates them, newest first. A title leaves once you start it. Anything only in your apps is added, and shows you downloaded in your apps, checked once a day.');
for (const size of SIZES) await looked(guest, '7-new-for-you-trakt', ...size, guest.locator('dialog.sheet .about-row'));
await closeSheet(); assert.equal(await aboutOf('Up Next'), 'From your Trakt: shows with an episode you haven’t watched yet, the ones you watched most lately first. Shows only in your apps come after.');
// Its sheet has no Show on Home: the line's switch is the one. A built-in row has no Remove.
assert.equal(await guest.locator('dialog.sheet').getByRole('switch', {name: /on Home$/}).count(), 0); assert.equal(await guest.locator('dialog.sheet').getByRole('button', {name: 'Remove'}).count(), 0);
await closeSheet();
// A Home follows its group's until a change is made on it, and says nothing of its own until then.
// (Her Home as the hub reads it, put together from its changes, as `rows`: homeIn.)
const savedMe = async (test, what) => {for (let i = 0; i < 60; i++) {const me = (await stateOf(guest)).people[0]; if (test(me)) return me; await guest.waitForTimeout(250);} assert.fail(`not saved: ${what}`);};
// What differs from the Home above is said in the list (home.tsx), with Reset in the header: the way back to her group's.
const toFamily = guest.locator('.section-head').getByRole('button', {name: /^Reset to the /}), ownNotice = toFamily;
assert.equal((await savedMe(() => true)).rows, null); assert.equal(await ownNotice.count(), 0);
// Where a switch was kept on top of the group's Home instead (until 2026-12-03), it looks as it did, and says it has changes: read as
// her changes (data.ts, changesFrom), and kept as them at the next save, with what was kept the old way left as it was.
sqlLocal("UPDATE people SET data = json_remove(json_set(data, '$.picks', json('{\"recently-watched\":false}')), '$.home'), version = version + 1 WHERE id = 'ada'");
await guest.reload(); await ownNotice.waitFor(); await toFamily.waitFor(); assert.deepEqual((await onHome.allTextContents()).slice(0, 3), ['Watchlist', 'Recommended Movies', 'Recommended Shows']); assert.ok(!(await onHome.allTextContents()).includes('Recently Watched'));
// Her group follows the hub's Home, so each row she has not changed says it follows Everyone's; the one she switched off is greyed at
// its place, its pill saying it was changed here.
assert.equal(await toFamily.textContent(), 'Reset to the hub’s Home'); assert.equal(await guest.locator('.rows .row.ghost, .rows .diff').count(), 0);
assert.deepEqual(await guest.locator('.rows .row-name').evaluateAll(lines => lines.map(line => [line.querySelector('h3').textContent, line.querySelector('.from').textContent]).filter(([, pill]) => pill !== 'Everyone')), [['Recently Watched', 'Changed · reset']]); await offRow('Recently Watched').waitFor();
assert.ok(await guest.locator('.rows .row-name .from', {hasText: /^Everyone$/}).count() > 5, 'the rest follow Everyone');
await shot(guest, 'home-3-kept-choice');
await guest.getByRole('switch', {name: 'Show Recommended Shows on Home'}).click(); await toast(guest).filter({hasText: '“Recommended Shows” is off Home'}).waitFor();
const converted = await savedMe(me => me.home?.length === 2, 'her changes'); assert.deepEqual(converted.picks, {'recently-watched': false}, 'kept as it was'); assert.deepEqual(converted.rows.filter(row => ['recently-watched', 'recommended-series'].includes(row.id)).map(row => row.on), [false, false]);
assert.deepEqual(converted.home, [{id: 'recently-watched', on: false}, {id: 'recommended-series', on: false}], 'only what she switched');
// Switched off, it stays where it was, greyed; its switch puts it back on there. Add row does not offer it.
{const names = await guest.locator('.rows .row:not(.fixed):not([data-place]) h3').allTextContents(); assert.equal(names[names.indexOf('Recommended Shows') - 1], 'Recommended Movies', 'in its place');}
await offRow('Recommended Shows').getByRole('switch').click(); await toast(guest).filter({hasText: '“Recommended Shows” is on Home'}).waitFor();
assert.deepEqual((await onHome.allTextContents()).slice(0, 3), ['Watchlist', 'Recommended Movies', 'Recommended Shows']); await savedMe(me => me.rows?.find(row => row.id === 'recommended-series').on, 'back on');
// Switched here, it is still hers to reset, as a setting set to what the level above has is (ui.tsx, FromPill).
await guest.locator('.rows .row', {has: guest.locator('h3', {hasText: /^Recommended Shows$/})}).locator('.row-name .from', {hasText: 'Changed · reset'}).waitFor();
// Back to the group's Home, asked first: her own changes go, and what was kept the old way with them.
await toFamily.click(); await guest.getByRole('heading', {name: 'Go back to Family’s Home?'}).waitFor(); await shot(guest, 'home-4-go-back'); await guest.getByRole('dialog').getByRole('button', {name: 'Go back to Family’s Home'}).click(); await toast(guest).filter({hasText: 'Back to Family’s Home'}).waitFor();
assert.equal(await ownNotice.count(), 0); assert.deepEqual((await savedMe(me => me.rows === null, 'following')).home, []); assert.equal((await onHome.allTextContents())[3], 'Recently Watched');
// Switching a single row is a change like any other.
await guest.getByRole('switch', {name: 'Show Recently Watched on Home'}).click(); await toast(guest).filter({hasText: '“Recently Watched” is off Home'}).waitFor(); await ownNotice.waitFor();
const changed = await savedMe(me => me.rows, 'her own'); assert.equal(changed.rows.find(row => row.id === 'recently-watched').on, false); assert.deepEqual(changed.home, [{id: 'recently-watched', on: false}]); await shot(guest, '13d-recently-watched-off');
// Dragged to the top, a row lands under the fixed first one, and the rows that are off keep their places.
await guest.setViewportSize({width: 390, height: 2000}); await guest.locator('.rows').evaluate(list => window.scrollTo(0, list.getBoundingClientRect().top + window.scrollY - 450));
await dragTo(guest, guest.getByRole('button', {name: 'Move Recommended Shows'}), guest.locator('.rows .row:not(.fixed)').first()); await toast(guest).filter({hasText: 'Order saved'}).waitFor();
const dragged = await savedMe(me => me.rows[0].id === 'recommended-series', 'dragged to the top'); assert.equal(dragged.rows.findIndex(row => row.id === 'recently-watched'), changed.rows.findIndex(row => row.id === 'recently-watched'));
// Only the row dragged is placed (first); every other row keeps following her group's order.
assert.deepEqual(dragged.home, [{id: 'recently-watched', on: false}, {id: 'recommended-series', after: null}]);
assert.deepEqual((await guest.locator('.rows .row:not([data-place]):not(.ghost) h3').allTextContents()).slice(0, 4), ['Continue Watching, Next Up and Upcoming', 'Recommended Shows', 'Watchlist', 'Recommended Movies']); await guest.setViewportSize({width: 390, height: 844}); await shot(guest, 'home-5-dragged');
// Add row on her own Home: her own Trakt lists first (five, then the rest on asking), then the ready-made rows in labelled sections.
// Picking one makes it a row of her own.
const adding = async (page, name, phone = true) => {
  await page.getByRole('button', {name: '+ Add a row'}).click(); const sheet = page.getByRole('dialog', {name: 'Add a row'}); await sheet.getByRole('heading', {name: 'Ready-made rows'}).waitFor();
  if (shots) {await page.waitForTimeout(300); await page.screenshot({path: `${shots}/real-${name}-phone.png`}); await page.setViewportSize({width: 1280, height: 900}); await page.waitForTimeout(300); await page.screenshot({path: `${shots}/real-${name}-wide.png`}); await page.setViewportSize({width: 390, height: 844});}
  return sheet;
};
let sheet = await adding(guest, '6a-add-row-own');
// With Trakt connected nothing waits for an account any more (MDBList alone adds no row of its own now).
assert.equal(await sheet.getByRole('heading', {name: 'With an account'}).count(), 0);
await sheet.getByRole('heading', {name: 'Your lists'}).waitFor(); await sheet.getByText('Heist nights').waitFor(); await sheet.getByRole('button', {name: /^Heist nights\s*Your Trakt\s*12 titles$/}).waitFor();
assert.equal(await sheet.getByText('Sunday westerns').count(), 0, 'past the first five'); // (the two rows of her lists, My lists and Lists I liked, lead them)
await sheet.getByRole('button', {name: 'Show all 9'}).click(); await sheet.getByText('Sunday westerns').waitFor(); assert.equal(await sheet.getByRole('button', {name: /^Show all/}).count(), 0);
// Without an MDBList key only the TMDB picks are offered, and the rest are said to be waiting for one. Sections
// with nothing in them are left out: the lists for children are all MDBList.
assert.deepEqual(await sheet.locator('.pick-section h4, .pick-section summary').allTextContents(), ['Worlds and series', 'Countries and languages', 'Studios and channels']);
assert.deepEqual(await sheet.locator('.pick-section').nth(0).locator('li strong').allTextContents(), ['Marvel Cinematic Universe', 'Wizarding World', 'Middle-earth', 'James Bond']);
assert.deepEqual(await sheet.locator('.pick-section').nth(1).locator('li strong').allTextContents(), ['Country', 'Language']);
// Countries and languages open a chooser sheet: search any country or language, then pick the rows to add.
await sheet.getByRole('button', {name: /^Country/}).click();
const countrySheet = guest.getByRole('dialog', {name: 'Choose a country'});
await countrySheet.getByLabel('Search countries').fill('not-a-country');
assert.equal(await countrySheet.getByText('No countries match “not-a-country”.').count(), 1);
await countrySheet.getByLabel('Search countries').fill('Nigeria');
await countrySheet.getByRole('button', {name: /^Nigeria/}).click();
assert.deepEqual(await countrySheet.locator('li strong').allTextContents(), ['Movies from Nigeria', 'Shows from Nigeria'], 'the same two rows as any country');
// Several rows in one go (learned:D-HM-6): the sheet stays open after each, the row ticked where it is offered, a toast for each, and
// the sheet's × reads Done once one is added. Pressed again, a ticked row comes off.
const nigeria = name => countrySheet.getByRole('button', {name: new RegExp(`^${name}`)});
await nigeria('Movies from Nigeria').click(); await toast(guest).filter({hasText: 'Added “Movies from Nigeria”'}).waitFor();
await nigeria('Shows from Nigeria').click(); await toast(guest).filter({hasText: 'Added “Shows from Nigeria”'}).waitFor();
for (const name of ['Movies from Nigeria', 'Shows from Nigeria']) {assert.equal(await nigeria(name).getAttribute('aria-pressed'), 'true', name); assert.equal(await nigeria(name).locator('small').textContent(), 'Added · remove'); assert.equal(await nigeria(name).locator('.tick').count(), 1);}
assert.equal(await nigeria('Shows from Nigeria').evaluate(node => node === document.activeElement), true, 'focus stays on the row pressed');
assert.equal(await countrySheet.getByRole('button', {name: 'Close'}).count(), 0, 'one way out'); await countrySheet.getByRole('button', {name: 'Done'}).waitFor();
assert.deepEqual((await onHome.allTextContents()).slice(0, 2), ['Shows from Nigeria', 'Movies from Nigeria'], 'both on Home, the last added first');
await savedMe(me => me.rows?.[0].title === 'Shows from Nigeria' && me.rows?.[1].title === 'Movies from Nigeria', 'both added');
for (const size of SIZES) await looked(guest, '6b-add-several', ...size, countrySheet);
// On a phone and a desktop, Done stays in reach with the sheet scrolled to its end (the sheet's header stays put).
for (const width of [390, 1280]) {
  await guest.setViewportSize({width, height: width === 390 ? 844 : 900}); await countrySheet.locator('.sheet-body').evaluate(body => {body.scrollTop = body.scrollHeight;}); await guest.waitForTimeout(150);
  const box = await countrySheet.getByRole('button', {name: 'Done'}).boundingBox(), view = guest.viewportSize(); assert.ok(box && box.y >= 0 && box.y + box.height <= view.height && box.x + box.width <= view.width, `Done in view at ${width}`);
}
await guest.setViewportSize({width: 390, height: 844});
await nigeria('Movies from Nigeria').click(); await toast(guest).filter({hasText: 'Removed “Movies from Nigeria”.'}).waitFor();
assert.equal(await nigeria('Movies from Nigeria').getAttribute('aria-pressed'), 'false'); assert.equal(await nigeria('Movies from Nigeria').locator('small').textContent(), 'Movies');
await nigeria('Shows from Nigeria').click(); await toast(guest).filter({hasText: 'Removed “Shows from Nigeria”.'}).waitFor();
await savedMe(me => !me.rows?.some(row => / from Nigeria$/.test(row.title)), 'both taken off');
// Done stays (rows were added in this go) and closes both sheets; focus goes back to + Add a row.
await countrySheet.getByRole('button', {name: 'Done'}).click(); await countrySheet.waitFor({state: 'detached'}); assert.equal(await guest.getByRole('dialog', {name: 'Add a row'}).count(), 0);
assert.equal(await guest.evaluate(() => document.activeElement?.textContent), '+ Add a row');
// Opened again: nothing added yet, so its × and no Done.
sheet = await adding(guest, '6c-add-row-again'); assert.equal(await sheet.getByRole('button', {name: 'Done'}).count(), 0);
await sheet.getByRole('button', {name: /^Country/}).click(); await countrySheet.getByRole('button', {name: 'Close'}).click();
sheet = guest.getByRole('dialog', {name: 'Add a row'}); await sheet.waitFor();
await sheet.getByRole('button', {name: /^Language/}).click();
const languageSheet = guest.getByRole('dialog', {name: 'Choose a language'});
await languageSheet.getByLabel('Search languages').fill('Japanese');
await languageSheet.getByRole('button', {name: /^Japanese/}).click();
assert.deepEqual(await languageSheet.locator('li strong').allTextContents(), ['Movies in Japanese', 'Shows in Japanese']);
await languageSheet.getByRole('button', {name: 'Close'}).click();
sheet = guest.getByRole('dialog', {name: 'Add a row'}); await sheet.waitFor();
assert.deepEqual(await sheet.locator('.pick-section').nth(2).locator('li strong').allTextContents(), ['Pixar', 'Studio Ghibli', 'Kids’ Channels', 'Animation Studios']);
await sheet.getByText(/more ready-made rows read MDBList lists/).waitFor();
await sheet.getByRole('button', {name: /^Heist nights/}).click(); await toast(guest).filter({hasText: 'Added “Heist nights”'}).waitFor();
await sheet.getByRole('button', {name: /^Heist nights\s*Your Trakt\s*Added · remove$/, pressed: true}).waitFor(); await sheet.getByRole('button', {name: 'Done'}).click(); await sheet.waitFor({state: 'detached'});
// Her own Trakt list: the account pill, which wins over "Yours" (a row she added that is not from an account keeps that).
assert.equal((await onHome.allTextContents())[0], 'Heist nights'); assert.equal(await guest.locator('.rows .row:not(.fixed)').first().locator('.row-text p').textContent(), 'Your TraktList · 12 titles');
const mine = (await savedMe(me => me.rows?.[0].id === 'trakt-mine.501', 'her list')).rows[0];
assert.deepEqual([mine.id, mine.origin], ['trakt-mine.501', 'own']); await guest.locator('.rows .row', {has: guest.locator('h3', {hasText: /^Heist nights$/})}).getByRole('button', {name: 'Remove Heist nights'}).getByText('Added · remove').waitFor();
// Already on Home, it stays in its place, dimmed and saying so; so does a ready-made row once added.
// Added before this go, it is on Home, dimmed, no longer ticked: its pill and its sheet's Remove take it off.
await guest.getByRole('button', {name: '+ Add a row'}).click(); sheet = guest.getByRole('dialog', {name: 'Add a row'}); await sheet.getByRole('button', {name: /^Heist nights\s*Your Trakt\s*On Home$/}).and(guest.locator(':disabled')).waitFor();
await sheet.getByRole('button', {name: /^Pixar/}).click(); await toast(guest).filter({hasText: 'Added “Pixar”'}).waitFor(); await sheet.getByRole('button', {name: 'Done'}).click();
await guest.getByRole('button', {name: '+ Add a row'}).click(); await sheet.getByRole('button', {name: /^Pixar\s*On Home$/}).and(guest.locator(':disabled')).waitFor();
assert.deepEqual(await sheet.locator('.pick-section').nth(2).locator('li strong').allTextContents(), ['Pixar', 'Studio Ghibli', 'Kids’ Channels', 'Animation Studios'], 'nothing shifts');
await sheet.getByRole('button', {name: 'Close'}).click();
// On her own page her daily limit is under You, whether Playback is hers to change or not: hers to read, never to move.
{
  const was = sqlLocal("SELECT data FROM hubs LIMIT 1")[0].results[0].data;
  sqlLocal("UPDATE hubs SET data = json_set(data, '$.budget', 10000, '$.defaults.dailyShare', 10), version = version + 1"); await guest.goto(BASE + '/#/me/you'); await guest.reload();
  const own = guest.locator('.setting', {has: guest.getByRole('heading', {name: 'Daily limit'})}); await own.getByText('About 3 hours a day', {exact: true}).waitFor(); assert.equal(await guest.locator('input[type=range]').count(), 0);
  // Her own limit as hours of watching, never as a share of the hub’s budget, which is the manager’s alone.
  assert.match(await own.locator('p').innerText(), /^Set by the manager\./); assert.equal(await own.getByText(/budget|%/).count(), 0);
  // Their name in the hub is theirs to choose, shown only to them; the app login doesn't change with it, and is under Connect.
  await guest.locator('.you-profile').getByRole('button', {name: 'Edit display name'}).click();
  await guest.locator('.you-profile').getByText('Shown to other people in the hub and in apps. Your app login doesn’t change with it; it’s on Connect.', {exact: true}).waitFor();
  const nameInput = guest.locator('.you-profile').getByLabel('Display name', {exact: true});
  assert.equal(await nameInput.count(), 1); assert.equal(await nameInput.getAttribute('placeholder'), (await (await guest.request.get(BASE + '/api/state')).json()).hub.people[0].name);
  await nameInput.press('Escape'); await guest.locator('.you-profile').getByRole('button', {name: 'Edit display name'}).waitFor();
  for (const size of SIZES) await looked(guest, '5h-own-daily-limit', ...size);
  // Her own bar for today under it, a share of her own limit only, and, when her count is headed past it, the line in her words: never a
  // count and never the hub's budget (learned:D-CO-7).
  const ownToday = guest.locator('.own-today'); await ownToday.getByRole('progressbar', {name: 'Today: 0% of your daily limit used', exact: true}).waitFor(); assert.equal(await ownToday.locator('.lead-line').count(), 0);
  {
    const now = Math.round(await guest.evaluate(() => Date.now()) / 1000);
    const busy = async route => {const got = await route.fetch(), body = await got.json(); body.hub.ownToday = {used: 40, lead: {kind: 'busy', until: now + 6 * 3600, out: now + 3 * 3600 + 60, devices: ['Nuvio · Mac'], ends: 100}}; await route.fulfill({response: got, json: body});};
    await guest.route('**/api/state', busy); await guest.reload();
    await ownToday.getByRole('progressbar', {name: 'Today: 40% of your daily limit used, about 100% by the time it starts again', exact: true}).waitFor();
    await ownToday.locator('.lead-line').getByText('Nuvio on your Mac is busy while nothing plays. Leave that screen or close the app to save your limit, which runs out in about 3 hours at this pace.', {exact: true}).waitFor();
    assert.equal(await ownToday.getByText(/budget|%|\d,\d{3}/).count(), 0, 'no counts and no budget, said or shown');
    for (const size of SIZES) await looked(guest, '5h-own-today-lead', ...size);
    await guest.unroute('**/api/state', busy);
  }
  sqlLocal(`UPDATE hubs SET data = '${was.replace(/'/g, "''")}', version = version + 1`);
}
// Hers alone: the hub's Home, her group's and the manager's view of her own Home never list her lists.
for (const where of ['/#/hub', `/#/group/${familyId}`, '/#/person/ada/home']) {
  await owner.goto(BASE + where); await owner.reload();
  // Under the rows, For you, then one line on what else shapes Home, with the way to the same page's Playback tab.
  {const hint = owner.locator('.home-hint'); assert.equal(await hint.innerText(), 'Hiding watched titles, spoilers and posters: under Playback.'); assert.equal(await hint.getByRole('link').getAttribute('href'), `${where.slice(1).replace(/\/home$/, '')}/playback`);
    assert.ok(await hint.evaluate(line => !!(document.querySelector('.rows').compareDocumentPosition(document.querySelector('.for-you-set')) & 4) && !!(document.querySelector('.for-you-set').compareDocumentPosition(line) & 4)), 'the rows, then For you, then this');}
  const theirs = await adding(owner, where === '/#/hub' ? '6b-add-row-hub' : where === `/#/group/${familyId}` ? '6c-add-row-group' : '6d-add-row-manager-view');
  assert.equal(await theirs.getByText('Heist nights').count(), 0, where); assert.equal(await theirs.getByText('Sunday westerns').count(), 0, where);
  // The manager's view of her Home says why her lists are not there: only she can add them.
  if (where === '/#/person/ada/home') await theirs.getByText('Their own Trakt and MDBList lists stay private', {exact: false}).waitFor(); else assert.equal(await theirs.getByRole('heading', {name: /lists$/}).count(), 0, where);
  if (where === '/#/hub') await theirs.getByText(/more ready-made rows? reads? MDBList lists/).waitFor();
  await theirs.getByRole('button', {name: 'Close'}).click();
}
// Lists shared with the hub (worker/shared.ts): one line on the Trakt card of her own Accounts page, None to start with; Change
// opens her own Trakt lists and the ones she liked, a switch each, all off.
await guest.goto(BASE + '/#/me/accounts'); await guest.reload(); const sharing = trakt.locator('.shared-lists'); await sharing.getByRole('button', {name: 'Shared with the hub: None'}).waitFor();
await sharing.locator('.share-open').click(); const shareSheet = guest.getByRole('dialog', {name: 'Shared with the hub'});
await shareSheet.getByText('Sunday westerns').waitFor(); assert.deepEqual(await shareSheet.locator('h3.sheet-sub').allTextContents(), ['My lists', 'Lists I liked']);
assert.equal(await shareSheet.getByRole('switch').count(), 7, 'her own six lists and the one she liked'); assert.equal(await shareSheet.getByRole('switch', {checked: true}).count(), 0);
await shareSheet.getByRole('switch', {name: 'Share Heist nights with the hub'}).click(); await toast(guest).filter({hasText: 'Shared “Heist nights” with the hub'}).waitFor();
await shareSheet.getByRole('switch', {name: 'Share Heist nights with the hub', checked: true}).waitFor(); await shot(guest, '6e-share-lists');
await shareSheet.getByRole('button', {name: 'Close'}).click(); await sharing.getByRole('button', {name: 'Shared with the hub: 1 list'}).waitFor();
// Lu, someone else here (made through the API, removed after): on the manager's view of her Home nothing of it is listed, on or off;
// Add row offers it under Shared in this hub, by who shared it: all of it as one row, or a list as a row of its own.
assert.equal(await owner.evaluate(async () => {const hub = (await (await fetch('/api/state')).json()).hub; return (await fetch('/api/people/lu', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: 'Lu', groupId: hub.groups[0].id, rows: null, settings: {}, can: {arrange: true, add: true, playback: false}, trakt: false, lists: false})})).status;}), 200);
await owner.goto(BASE + '/#/person/lu/home'); await owner.reload();
await owner.getByRole('button', {name: '+ Add a row'}).click(); const luSheet = owner.getByRole('dialog', {name: 'Add a row'}); await luSheet.getByRole('heading', {name: 'Shared in this hub'}).waitFor();
assert.equal(await owner.locator('.rows .row', {hasText: 'Shared by Ada'}).count(), 0);
const ofAda = luSheet.locator('.pick-section', {has: owner.getByRole('heading', {name: 'Ada', exact: true})}); assert.deepEqual(await ofAda.locator('strong').allTextContents(), ['All of Ada’s lists, as a collection', 'Heist nights']);
await ofAda.getByRole('button', {name: /^All of Ada’s lists, as a collection\s*1 list, a folder for each$/}).click(); await toast(owner).filter({hasText: 'Added “Shared by Ada”'}).waitFor(); await luSheet.getByRole('button', {name: 'Done'}).click();
// (Screenshots only: the shared lists' pictures from the site's own art, and up to `count` of them, the third made up.)
const sharedArt = count => async route => {const got = await route.fetch(), body = await got.json(), wide = ['action-c3e4da6d', 'aliens-e0d10d41', 'adventure-407b2023'].map(name => `${BASE}/art/fusion-starter-kit/${name}.jpg`);
  for (const share of body.hub.shared ?? []) share.lists = [...share.lists, {id: 'shared.000000000003', title: 'Third list', cover: ''}].slice(0, Math.max(count, share.lists.length)).map((list, n) => ({...list, cover: wide[n]}));
  await route.fulfill({response: got, json: body}).catch(() => {});};
const luRow = owner.locator('.rows .row', {hasText: 'Shared by Ada'}); await luRow.waitFor(); assert.equal(await luRow.locator('.row-art .covers span').count(), 1, 'a wide tile a list'); assert.equal(await luRow.locator('.posters').count(), 0);
assert.equal(await luRow.locator('.whence').count(), 0, 'not a row of her own making'); await shot(owner, '6f-shared-row-on');
const luSaved = async (test, what) => {for (let i = 0; i < 60; i++) {const lu = (await stateOf(owner)).people.find(person => person.id === 'lu'); if (test(lu)) return lu; await owner.waitForTimeout(250);} assert.fail(`not saved: ${what}`);};
const luHome = await luSaved(lu => lu.rows, 'a Home of her own'); assert.equal(luHome.picks, undefined); const sharedOf = (lu, start) => lu.rows?.find(row => row.id.startsWith(start));
if (shots) {const state = sharedArt(1); await owner.route('**/api/state', state); await owner.reload(); await luRow.locator('.row-art .covers span').first().waitFor();
  for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await luRow.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/row-art-shared-1-${width}.png`});}
  await owner.unroute('**/api/state', state); await owner.setViewportSize({width: 390, height: 844}); await owner.reload(); await luRow.waitFor();}
assert.match(sharedOf(luHome, 'shared-by.').id, /^shared-by\.[a-f0-9]{12}$/); assert.equal(sharedOf(luHome, 'shared-by.').core, undefined);
// Kept as the one change on her Home: a row added here, first; her own rows that wait for an account follow her group's Home.
assert.deepEqual(luHome.home.map(change => [change.id.replace(/\.[a-f0-9]{12}$/, ''), change.after]), [['shared-by', null]]); assert.equal(luHome.rows[0].id, sharedOf(luHome, 'shared-by.').id); assert.equal(await owner.locator('.rows .row:not(.fixed) h3').first().textContent(), 'Shared by Ada');
await owner.locator('.rows .row', {hasText: 'Shared by Ada'}).getByRole('button', {name: 'Remove Shared by Ada'}).getByText('Added · remove', {exact: true}).waitFor();
await owner.locator('.section-head').getByRole('button', {name: 'Reset to the hub’s Home'}).waitFor();
// A second list she shares is a second tile of the same row; none on her own Home, which never offers her own.
await sharing.locator('.share-open').click(); await shareSheet.getByRole('switch', {name: 'Share Sunday westerns with the hub'}).click(); await toast(guest).filter({hasText: 'Shared “Sunday westerns” with the hub'}).waitFor();
await shareSheet.getByRole('button', {name: 'Close'}).click(); await sharing.getByRole('button', {name: 'Shared with the hub: 2 lists'}).waitFor();
await owner.reload(); await luRow.getByText('Collection · 2 lists · Trakt').waitFor();
// Its folders can be hidden, renamed and put in order on her Home alone; a list can be a row of its own too.
await luRow.getByRole('button', {name: 'Edit'}).click(); const luFolders = owner.getByRole('dialog', {name: 'Shared by Ada'}); assert.deepEqual(await luFolders.locator('.folders input').evaluateAll(all => all.map(one => one.value)), ['Heist nights', 'Sunday westerns']);
await luFolders.getByRole('switch', {name: 'Show Sunday westerns in this row'}).click(); await toast(owner).filter({hasText: '“Sunday westerns” is hidden'}).waitFor();
await luFolders.getByLabel('Name of Heist nights').fill('Capers'); await luFolders.getByLabel('Name of Heist nights').press('Enter'); await toast(owner).filter({hasText: 'Renamed'}).waitFor();
if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/home-6-shared-folders-${width}.png`});} await owner.setViewportSize({width: 390, height: 844});
{const {tiles} = sharedOf(await luSaved(lu => sharedOf(lu, 'shared-by.')?.tiles?.some(tile => tile.title === 'Capers'), 'its folders'), 'shared-by.'); assert.deepEqual(tiles.map(({title, hidden}) => [title, hidden]).sort(), [['Capers', undefined], [undefined, true]].sort());}
assert.deepEqual(await luFolders.locator('.folders input').evaluateAll(all => all.map(one => one.value)), ['Capers', 'Sunday westerns'], 'in their places');
await luFolders.getByRole('button', {name: 'Close'}).click();
await owner.getByRole('button', {name: '+ Add a row'}).click(); await ofAda.getByRole('button', {name: /^All of Ada’s lists.*On Home$/}).and(owner.locator(':disabled')).waitFor(); await ofAda.scrollIntoViewIfNeeded(); await shot(owner, 'home-7-add-shared');
await ofAda.getByRole('button', {name: /^Sunday westerns\s*List, as a row of its own$/}).click(); await toast(owner).filter({hasText: 'Added “Sunday westerns”'}).waitFor(); await luSheet.getByRole('button', {name: 'Done'}).click();
const luList = owner.locator('.rows .row', {has: owner.locator('h3', {hasText: /^Sunday westerns$/})}); await luList.getByText('List · Shared by Ada', {exact: true}).waitFor(); assert.match(sharedOf(await luSaved(lu => sharedOf(lu, 'shared.'), 'the list'), 'shared.').id, /^shared\.[a-f0-9]{12}$/); await shot(owner, 'home-8-shared-list-row');
assert.equal(await luList.locator('.row-art .posters').count(), 1, 'a row of titles: its posters'); assert.equal(await luList.locator('.covers').count(), 0);
// Every switch alike, on and off, in a sheet and in the list, dark and light (screenshots only): a folder switched off, Show on Home on.
if (shots) {
  for (const [row, name, file] of [[owner.locator('.rows .row', {has: owner.locator('h3', {hasText: /^Shared by Ada$/})}), 'Shared by Ada', 'switch-sheet-folders'], [luList, 'Sunday westerns', 'switch-sheet-row']]) {
    await row.getByRole('button', {name: 'Edit'}).click(); const sheet = owner.getByRole('dialog', {name});
    for (const theme of ['dark', 'light']) await looked(owner, file, theme, 390, 844, sheet);
    await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'});
  }
  for (const theme of ['dark', 'light']) await looked(owner, 'switch-list', theme, 390, 844, owner.locator('ol.rows'));
}
// Shuffle (learned:D-RW-2; data.ts, shuffleSaid): off to start, one switch drawn like the row's own in the list, its one line saying how; on,
// kept on the row; off again, gone from it. (The sheet has no Show on Home: the line's switch is the one.)
await luList.getByRole('button', {name: 'Edit'}).click(); const luListSheet = owner.getByRole('dialog', {name: 'Sunday westerns'}), shuffle = luListSheet.getByRole('switch', {name: 'Shuffle Sunday westerns'});
assert.equal(await luListSheet.getByRole('radiogroup').count(), 0, 'no two-way choice'); assert.equal(await shuffle.getAttribute('aria-checked'), 'false');
assert.deepEqual(await luListSheet.locator('.show-row').evaluateAll(all => all.map(row => [row.querySelector('strong').textContent, row.querySelector('small')?.textContent ?? ''])), [['Shuffle', 'A new order each day.']]);
await luListSheet.getByText('A Trakt list someone here shared with the hub. If they stop sharing it, it goes.', {exact: true}).waitFor();
// Both switches drawn alike, the sheet's (off) and the row's in the list (on): the same size, a white knob, the accent's track when on.
const drawnSwitch = one => {const knob = getComputedStyle(one.querySelector('span')), track = getComputedStyle(one); return [one.getBoundingClientRect().width, knob.backgroundColor, track.backgroundColor];};
const switches = [await luListSheet.locator('.switch').evaluate(drawnSwitch), await luList.getByRole('switch').evaluate(drawnSwitch)];
assert.equal(switches[0][1], 'rgb(255, 255, 255)'); assert.deepEqual(switches.map(([width, knob]) => [width, knob]), [switches[0].slice(0, 2), switches[0].slice(0, 2)]); assert.notEqual(switches[0][2], switches[1][2], 'off and on tracks differ');
await shuffle.click(); await toast(owner).filter({hasText: '“Sunday westerns” is shuffled'}).waitFor(); assert.equal(await shuffle.getAttribute('aria-checked'), 'true');
assert.equal(sharedOf(await luSaved(lu => sharedOf(lu, 'shared.')?.shuffle, 'shuffled'), 'shared.').shuffle, true); await shot(owner, 'home-8b-shuffled');
await shuffle.click(); await toast(owner).filter({hasText: '“Sunday westerns” is in its own order'}).waitFor(); assert.equal(sharedOf(await luSaved(lu => !sharedOf(lu, 'shared.')?.shuffle, 'not shuffled'), 'shared.').shuffle, undefined);
await shuffle.click(); await toast(owner).filter({hasText: '“Sunday westerns” is shuffled'}).waitFor(); await luSaved(lu => sharedOf(lu, 'shared.')?.shuffle, 'shuffled again'); await luListSheet.getByRole('button', {name: 'Close'}).click();
// Remove, for a row added here (learned:D-HM-3): in its sheet, with a line that points to the switch, and nothing asked. It leaves the
// list; Undo on its toast puts it back where it was, as it was (still shuffled).
{const names = () => owner.locator('.rows .row:not(.fixed) h3').allTextContents(), before = await names();
  await luList.getByRole('button', {name: 'Edit'}).click(); await luListSheet.getByText('Just want it hidden? Use its switch instead.', {exact: true}).waitFor();
  if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/home-8c-remove-${width}.png`});} await owner.setViewportSize({width: 390, height: 844});
  await luListSheet.getByRole('button', {name: 'Remove'}).click(); const removed = toast(owner).filter({hasText: 'Removed “Sunday westerns”.'}); await removed.waitFor(); await luList.waitFor({state: 'detached'});
  assert.equal(await owner.getByRole('dialog').count(), 0, 'nothing asked'); await luSaved(lu => !sharedOf(lu, 'shared.'), 'removed');
  if (shots) await shot(owner, 'home-8d-removed-undo');
  await removed.getByRole('button', {name: 'Undo'}).click(); await toast(owner).filter({hasText: '“Sunday westerns” is back'}).waitFor(); await luList.waitFor();
  assert.deepEqual(await names(), before, 'where it was'); assert.equal(sharedOf(await luSaved(lu => sharedOf(lu, 'shared.'), 'back'), 'shared.').shuffle, true);}
await guest.goto(BASE + '/#/me/home'); await guest.locator('.rows li').first().waitFor(); assert.equal(await guest.locator('.rows li', {hasText: 'Shared by'}).count(), 0); await openAdd(); assert.equal(await addSheet.getByRole('heading', {name: 'Shared in this hub'}).count(), 0); await closeSheet();
// The hub's Home: Add row offers what was shared there too, everyone's (learned:D-SH-1), and Up Next says whom it reaches (learned:D-RW-1).
await owner.goto(BASE + '/#/hub'); await owner.reload(); await owner.locator('.rows .row.off', {hasText: 'Up Next'}).getByText('Shown only to people whose Trakt sync is off').waitFor(); await owner.getByRole('button', {name: '+ Add a row'}).click();
const hubSheet = owner.getByRole('dialog', {name: 'Add a row'}); await hubSheet.getByRole('heading', {name: 'Shared in this hub'}).waitFor();
await hubSheet.locator('.pick-section', {has: owner.getByRole('heading', {name: 'Ada', exact: true})}).getByRole('button', {name: /^All of Ada’s lists, as a collection/}).click(); await toast(owner).filter({hasText: 'Added “Shared by Ada”'}).waitFor(); await hubSheet.getByRole('button', {name: 'Done'}).click();
const hubShared = owner.locator('.rows .row', {has: owner.locator('h3', {hasText: /^Shared by Ada$/})}); await hubShared.getByText('Collection · 2 lists · Trakt').waitFor(); assert.equal(await hubShared.locator('.row-art .covers span').count(), 2, 'a wide tile a list');
// One rule for a row's picture (learned:D-HM-2): what it holds in the apps, stacked the same way. A list as a row of its own is a row of
// titles there, so its posters (asked of the setup of someone who follows this Home: worker/native.ts, previews), never the list's wide
// picture; the collection, a wide tile a list, stacked as posters are (up to three, overlapping).
await owner.getByRole('button', {name: '+ Add a row'}).click(); await hubSheet.locator('.pick-section', {has: owner.getByRole('heading', {name: 'Ada', exact: true})}).getByRole('button', {name: /^Sunday westerns\s*List, as a row of its own$/}).click();
await toast(owner).filter({hasText: 'Added “Sunday westerns”'}).waitFor(); await hubSheet.getByRole('button', {name: 'Done'}).click(); const hubList = owner.locator('.rows .row', {has: owner.locator('h3', {hasText: /^Sunday westerns$/})});
await hubList.locator('.row-art .posters').waitFor(); assert.equal(await hubList.locator('.covers').count(), 0, 'posters, not the list’s wide picture');
{const [one, two] = await hubShared.locator('.row-art .covers span').evaluateAll(all => all.map(span => span.getBoundingClientRect())); assert.ok(two.left > one.left && two.top > one.top && two.left < one.right, 'stacked, overlapping');}
if (shots) {
  // (Screenshots only: the lists' pictures and the list's posters as a hub with them has them, from the site's own art, and a third list.)
  const posters = ['aardman-6c0d3df1', 'cartoon-network-28a94c0c', 'dreamworks-4db7f7db', 'illumination-a0077e91', 'disney-animation-97158fdc'].map(name => `${BASE}/art/kometa/poster-${name}.jpg`);
  let listId; for (let i = 0; i < 60 && !listId; i++) {listId = (await stateOf(owner)).rows.find(row => row.id.startsWith('shared.'))?.id; if (!listId) await owner.waitForTimeout(250);}
  const state = sharedArt(3), art = async route => {const got = await route.fetch(), body = await got.json(); await route.fulfill({response: got, json: {...body, rows: {...body.rows, ...(listId ? {[listId]: posters} : {})}}}).catch(() => {});};
  await owner.route('**/api/state', state); await owner.route('**/api/previews*', art); await owner.reload();
  await hubShared.getByText('Collection · 3 lists · Trakt').waitFor(); await hubList.locator('.posters span:not(.blank)').first().waitFor();
  for (const [width, height] of [[390, 844], [1280, 900]]) {await owner.setViewportSize({width, height}); await hubShared.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/row-art-shared-3-and-list-${width}.png`});}
  await owner.unroute('**/api/state', state); await owner.unroute('**/api/previews*', art); await owner.setViewportSize({width: 390, height: 844}); await owner.reload(); await hubShared.waitFor();
}
const hubRows = async () => (await stateOf(owner)).rows.map(row => row.id);
for (let i = 0; i < 60 && !(await hubRows()).some(id => id.startsWith('shared-by.')); i++) await owner.waitForTimeout(250); assert.ok((await hubRows()).some(id => id.startsWith('shared-by.')), 'saved on the hub’s Home');
// Shuffle on any row of the hub's Home, each kind with its own line (data.ts, shuffleSaid): Trending (the hub's), a row of folders, a pick
// place; saved on the hub's row and taken off again.
// (Opened by its button's click alone: a pick place still being picked has no pictures, so its button has no size of its own.)
const hubShuffle = async (row, line) => {
  await owner.locator('.rows .row', {has: owner.locator('h3', {hasText: new RegExp(`^${row}$`)})}).first().getByRole('button', {name: /^Edit /}).dispatchEvent('click');
  const sheet = owner.getByRole('dialog', {name: row === 'Today’s pick' ? /./ : row}), shuffle = sheet.getByRole('switch', {name: /^Shuffle /});
  assert.equal(await shuffle.getAttribute('aria-checked'), 'false', row); assert.equal(await sheet.locator('.show-row', {has: owner.getByRole('switch', {name: /^Shuffle /})}).locator('small').textContent(), line, row);
  return {sheet, shuffle};
};
const hubSaved = async (title, want) => {for (let i = 0; i < 60; i++) {const {rows} = await stateOf(owner); if (rows.some(row => row.title === title && !!row.shuffle === want)) return; await owner.waitForTimeout(250);} assert.fail(`${title}: shuffle ${want} not saved`);};
{
  const {sheet, shuffle} = await hubShuffle('Trending Movies', 'A new order each day.');
  await shuffle.click(); await toast(owner).filter({hasText: '“Trending Movies” is shuffled'}).waitFor(); await hubSaved('Trending Movies', true);
  await shuffle.click(); await toast(owner).filter({hasText: '“Trending Movies” is in its own order'}).waitFor(); await hubSaved('Trending Movies', false); await sheet.getByRole('button', {name: 'Close'}).click();
  for (const row of ['Mixed Genre Collections', 'Today’s pick']) {const {sheet} = await hubShuffle(row, 'A new order each day.'); await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'});}
}
await owner.goto(BASE + '/#/person/lu/home');
// She stops sharing both: the row and the list leave Lu's Home.
await guest.goto(BASE + '/#/me/accounts'); await sharing.locator('.share-open').click();
for (const name of ['Heist nights', 'Sunday westerns']) {await shareSheet.getByRole('switch', {name: `Share ${name} with the hub`}).click(); await toast(guest).filter({hasText: `Stopped sharing “${name}”`}).waitFor(); await shareSheet.getByRole('switch', {name: `Share ${name} with the hub`, checked: false}).waitFor();}
await shareSheet.getByRole('button', {name: 'Close'}).click(); await sharing.getByRole('button', {name: 'Shared with the hub: None'}).waitFor();
await owner.reload(); await owner.getByRole('button', {name: '+ Add a row'}).waitFor(); assert.equal(await owner.getByText('Shared by Ada').count(), 0); assert.equal(await luList.count(), 0);
// Gone from the hub's Home as from Lu's (kept there by id only until the hub's Home is next saved: taken off here by hand).
await owner.goto(BASE + '/#/hub'); await owner.reload(); await owner.getByRole('button', {name: '+ Add a row'}).waitFor(); assert.equal(await hubShared.count(), 0);
assert.equal(await owner.evaluate(async () => {const hub = (await (await fetch('/api/state')).json()).hub; return (await fetch('/api/hub', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({...hub, home: (hub.home ?? []).filter(change => !change.id.startsWith('shared'))})})).status;}), 200);
assert.equal(await owner.evaluate(async () => (await fetch('/api/people/lu', {method: 'DELETE'})).status), 200);
await guest.goto(BASE + '/#/me/accounts'); await trakt.getByText('Connected as adatrakt').waitFor();
// The see-now list (worker/seenow.ts, learned:D-RW-3): one line on the Trakt card of her own Accounts page, off to start with. Choose
// opens her own Trakt lists (never the ones she liked), a Use each, and Make one called See now; with her sync off it says what that
// changes. Trakt's list limit is said plainly, and nothing is chosen.
const seeNow = trakt.locator('.see-now'), seeSheet = guest.getByRole('dialog', {name: 'See now list'}), seeLine = text => seeNow.locator('.share-line > span').filter({hasText: new RegExp(`^${text}$`)}).waitFor();
await seeLine('See now list · Off'); await seeNow.getByText('Pick one of your Trakt lists to come first in your Watchlist row.', {exact: true}).waitFor();
await seeNow.getByRole('button', {name: 'Choose a see-now list'}).click(); await seeSheet.getByText('Slow cinema').waitFor();
assert.equal(await seeSheet.getByRole('button', {name: /^Use .+ as your see-now list$/}).count(), 6, 'her own six'); assert.equal(await seeSheet.getByText('Sunday westerns').count(), 0);
await seeSheet.getByText('That needs Trakt sync on: with it off, titles stay on the list until you take them off.', {exact: false}).waitFor();
traktMade.status = 420; await seeSheet.getByRole('button', {name: 'Make one called See now'}).click();
await toast(guest).filter({hasText: 'Your Trakt account is at its list limit. Pick one of your lists instead.'}).waitFor(); await seeSheet.getByText('Slow cinema').waitFor();
await seeSheet.getByRole('button', {name: 'Use Heist nights as your see-now list'}).click(); await toast(guest).filter({hasText: '“Heist nights” is your see-now list'}).waitFor(); await seeSheet.waitFor({state: 'detached'});
await seeLine('Your see-now list: Heist nights · 12 titles'); await seeNow.getByText('Its titles come first in your Watchlist row. With Trakt sync on, a title leaves the list once you start it.', {exact: true}).waitFor();
await shot(guest, '6g-see-now'); for (const size of SIZES) await looked(guest, '6g-see-now', ...size, trakt);
// Change: the one in use says so; Make one called See now makes it and uses it; then she stops using one.
traktMade.status = 201; await seeNow.getByRole('button', {name: 'Change your see-now list'}).click(); await seeSheet.getByRole('button', {name: 'Heist nights is your see-now list'}).and(guest.locator(':disabled')).waitFor();
if (shots) for (const size of SIZES) await looked(guest, '6h-see-now-sheet', ...size, seeSheet);
await seeSheet.getByRole('button', {name: 'Make one called See now'}).click(); await toast(guest).filter({hasText: '“See now” is your see-now list'}).waitFor();
await seeLine('Your see-now list: See now · 0 titles');
await seeNow.getByRole('button', {name: 'Change your see-now list'}).click(); await seeSheet.getByRole('button', {name: 'Stop using a see-now list'}).click(); await toast(guest).filter({hasText: 'You have no see-now list now'}).waitFor();
await seeLine('See now list · Off'); assert.equal(sqlLocal("SELECT count(*) AS n FROM rows_cache WHERE kind = 'seenow'")[0].results[0].n, 0);
// With sync off nothing is compared with Trakt or offered to add by hand: the switch is off, and the page asks the hub nothing more.
const looks = []; guest.on('request', request => {if (/\/(compare\/[a-z]+-trakt|drift|carry|matching\/pass)(\?|$)/.test(new URL(request.url()).pathname)) looks.push(new URL(request.url()).pathname.split('/').pop());});
await guest.reload(); await isOff(); await guest.waitForTimeout(500);
assert.equal(await guest.locator('.differ').count(), 0); assert.equal(await guest.getByRole('button', {name: /Add them|Show them|Check again/}).count(), 0); assert.deepEqual(looks, []);
// Connecting MDBList saves the key and gives its rows; its switch is a row on the Sync card, off to start with, with its one sentence.
await mdb.getByRole('button', {name: 'Connect'}).click(); await guest.getByLabel('MDBList API key').fill('ada-mdblist-key');
await guest.getByRole('button', {name: 'Save'}).click(); await toast(guest).filter({hasText: 'MDBList connected'}).waitFor();
const keepIn = guest.getByRole('switch', {name: MDB_SYNC}); await keepIn.waitFor(); assert.equal(await keepIn.getAttribute('aria-checked'), 'false');
assert.equal(await mdbRow.locator('.switch-row h4').textContent(), 'Sync'); const HINT = 'Want watched titles left out of every row? Choose Left out everywhere under Playback.', mdbOff = () => guest.getByRole('switch', {name: MDB_SYNC, checked: false}).waitFor();
await mdbOff(); assert.deepEqual(await mdbRow.locator('p').allTextContents(), [SENTENCE.mdblist], 'the sentence, and nothing under it'); assert.equal(await mdb.getByRole('switch').count(), 1, 'its one switch on its own card');
assert.ok(!/progress|kept|this hub/i.test(await mdb.textContent() + (await sync.allTextContents()).join(' ')), 'where progress lives is not named');
assert.equal(await mdb.locator('.gains p').count(), 0); await mdb.getByRole('button', {name: 'Manage MDBList'}).click(); assert.equal(await mdb.locator('.gains p').count(), 3, 'the same three lines, behind Manage once connected'); await mdb.getByRole('button', {name: 'Disconnect'}).waitFor(); await mdb.getByRole('button', {name: 'Done with MDBList'}).click(); assert.equal(await mdb.getByRole('button', {name: 'Disconnect'}).count(), 0); assert.equal(await guest.locator('ul.accounts').count(), 1);
// Both connected, nothing synced yet: a row each. (Watchlist is not offered here: nobody has a setup of their own.) The card, whole.
assert.deepEqual(await rows(), [TRAKT_SYNC, MDB_SYNC]); assert.deepEqual(await said(), ['Sync', ...TRAKT, 'Sync', SENTENCE.mdblist]);
await both(guest, 'simple-08a-both-connected-all-off', accountCards);
// With Trakt and MDBList both connected there is still one Watchlist, and it says it comes from both.
await guest.goto(BASE + '/#/me/home'); await guest.locator('.rows li', {hasText: 'Watchlist'}).getByText('Your Trakt and MDBList', {exact: true}).waitFor();
assert.equal((await onHome.allTextContents()).filter(name => name.startsWith('Watchlist')).length, 1); assert.equal(await guest.locator('.rows .row h3', {hasText: /^Watchlist/}).count(), 1, 'none other switched off');
await both(guest, '12c-one-watchlist', guest.locator('.rows li', {hasText: 'Watchlist'}));
await guest.goto(BASE + '/#/me/accounts');
// Turning it on copies what was watched here that MDBList lacks, a pass at a time, then switches; meanwhile one calm line.
// (The first pass is answered here, and the next held a moment, so the line can be seen.)
let release; const hold = new Promise(done => {release = done;}), passes = {n: 0}, moveTo = /\/api\/people\/ada\/compare\/here-mdblist$/;
const copying = async route => {if (++passes.n === 1) return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({added: 12, unmatched: 0, more: true, left: 28, switched: false})}); await hold; return route.continue();};
await guest.route(moveTo, copying);
await keepIn.click(); await mdbRow.locator('.status-line').getByText('Catching up. You can keep watching.', {exact: true}).waitFor(); assert.equal(await keepIn.getAttribute('aria-checked'), 'true');
assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).lists, false, 'not switched yet');
await both(guest, 'simple-09g-status-mdblist-catching-up', accountCards); release();
await toast(guest).filter({hasText: 'MDBList sync is on'}).waitFor(); await guest.unroute(moveTo, copying);
// On now (underneath, her progress is kept there: the hub says so, the page does not). Leaving watched titles out of rows takes a second
// switch, under Playback: one quiet hint says so, only while MDBList sync is on and that setting is off.
assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).lists, true, 'switched underneath, as before');
await mdbRow.locator('.quiet').getByText(HINT, {exact: true}).waitFor(); assert.equal(await mdbRow.locator('.status-line').count(), 0); assert.equal(await mdbRow.getByRole('link', {name: 'Playback'}).getAttribute('href'), '#/me/playback');
// With only MDBList sync on the foot says what reaches MDBList, and nothing of Trakt's side.
assert.deepEqual(await said(), ['Sync', ...TRAKT, 'Sync', HINT, ...FOOT.one]); await both(guest, 'simple-08b-both-connected-mdblist-on', accountCards);
const hides = async route => {const response = await route.fetch(), body = await response.json(); body.hub.people[0].settings = {...body.hub.people[0].settings, hideWatched: true}; return route.fulfill({response, json: body});};
await guest.route('**/api/state', hides); await guest.reload(); await guest.getByRole('switch', {name: MDB_SYNC, checked: true}).waitFor(); await guest.waitForTimeout(300); assert.deepEqual(await mdbRow.locator('p').allTextContents(), [], 'no hint once it is on');
await both(guest, '13q-mdblist-kept-hiding-on', accountCards); await guest.unroute('**/api/state', hides); await guest.reload(); await mdbRow.locator('.quiet').getByText(HINT, {exact: true}).waitFor();
// Trakt's row reads the same whichever account keeps her progress: it never says where. Both synced, and (as the hub offers
// the Trakt watchlist in her apps to someone with a setup of their own: the answer is changed on its way to the page) that on.
// The foot says both accounts get what she does in her apps, and what is not synced, once. The card, whole.
await isOff(); await syncIs(`matching = 1, good = ${time()}`); await traktRow.locator('.quiet').getByText(CHECKED).waitFor(); assert.ok(!/MDBList|this hub/.test((await under()).join(' ')));
const as = change => async route => {const response = await route.fetch(), body = await response.json(); change(body.hub.people[0]); return route.fulfill({response, json: body});};
const shownAs = async (change, check, wait = favs) => {const route = as(change); await guest.route('**/api/state', route); await guest.reload(); await wait.waitFor(); await check(); await guest.unroute('**/api/state', route);};
await shownAs(me => {me.hearts = {on: true};}, async () => {
  await listRow.getByText(SENTENCE.listOn, {exact: true}).waitFor(); assert.ok(!/MDBList/.test(await listRow.innerText()), 'MDBList is not named in its row'); assert.equal(await favs.getAttribute('aria-checked'), 'true');
  const all = await said(); assert.match(all[1], CHECKED); assert.deepEqual([...all.slice(0, 1), ...all.slice(2)], ['Sync', LIST_ROW, SENTENCE.listOn, 'Sync', HINT, ...FOOT.both, 'What was synced']);
  assert.deepEqual(await rows(), [TRAKT_SYNC, LIST_SYNC, MDB_SYNC]); await both(guest, 'simple-08-both-connected-watchlist-on', accountCards);
});
// Both connected with MDBList sync off: the same one line.
await shownAs(me => {Object.assign(me, {hearts: {on: true}, lists: false, listsKept: true});}, async () => {assert.deepEqual(await listRow.locator('p').allTextContents(), [SENTENCE.listOn]);});
// MDBList alone (as the hub would say it for someone without Trakt, on a setup of their own): its row alone, nothing about a
// watchlist switch (there is none without Trakt), and Trakt is not named anywhere on the card. The card, whole, with MDBList
// sync on and off.
const alone = me => Object.assign(me, {history: null, matching: null, hearts: null}), mdbHead = mdb.locator('.switch-row h4');
await shownAs(me => {alone(me);}, async () => {
  assert.deepEqual(await rows(), [MDB_SYNC]); assert.deepEqual(await said(), ['Sync', HINT, ...FOOT.one]);
  assert.equal(await sync.getByText('Trakt', {exact: false}).count(), 0); assert.equal(await favs.count(), 0); await both(guest, 'simple-07-mdblist-only', accountCards);
}, mdbHead);
await shownAs(me => {alone(me); Object.assign(me, {lists: false, listsKept: true});}, async () => {assert.deepEqual(await said(), ['Sync', SENTENCE.mdblist]);}, mdbHead);
await guest.reload(); await isOn();
await syncIs('matching = 0');
// Turning it off copies back what only MDBList has, then switches back. MDBList not answering stops it and says why, briefly; Try again
// carries on from there, saying how far it has got (the first pass is answered here and the next held a moment).
mdblistDown = true; await keepIn.click();
await mdbRow.locator('.status-line').getByText(/^Catching up stopped\. MDBList isn’t taking requests from your key right now\. Try again$/).waitFor(); await both(guest, 'simple-09h-status-mdblist-stopped', accountCards);
let goBack; const waitBack = new Promise(done => {goBack = done;}), backs = {n: 0}, moveBack = /\/api\/people\/ada\/compare\/mdblist-here$/;
const copyingBack = async route => {if (++backs.n === 1) return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({added: 12, unmatched: 0, more: true, left: 28, switched: false})}); await waitBack; return route.continue();};
await guest.route(moveBack, copyingBack);
mdblistDown = false; await mdbRow.getByRole('button', {name: 'Try again'}).click();
await mdbRow.locator('.status-line').getByText('Catching up. You can keep watching.', {exact: true}).waitFor(); await both(guest, '13r-mdblist-copying-back', accountCards); goBack();
await toast(guest).filter({hasText: 'MDBList sync is off. Nothing was lost.'}).waitFor(); await guest.unroute(moveBack, copyingBack); assert.equal(await keepIn.getAttribute('aria-checked'), 'false');
// (The page says it is done, with the toast, while it reads the hub again; its "Catching up" line goes once that is read.)
await mdbOff(); await mdbRow.locator('.status-line').waitFor({state: 'detached'}); assert.deepEqual(await mdbRow.locator('p').allTextContents(), [SENTENCE.mdblist]); assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).lists, false, 'switched back underneath, as before');
// The manager's view of someone who has joined (Ada): her accounts and her sync are hers alone. One line at the top says so; each
// account card says only who it is connected as, with no button; every sync switch of hers is shown as it stands and cannot be
// used (Watchlist as the hub offers it: the answer is changed on its way to the page); no comparison and nothing of what she
// watched; and the hub refuses the manager whatever they send.
const they = {trakt: 'What they do in their apps reaches Trakt.', back: 'What they watch elsewhere and record on Trakt shows as watched in their apps within about 20 minutes while they’re using them, and within about an hour otherwise.', mdblist: 'What they do in their apps reaches MDBList, starting with what they watched and saved before.', list: 'Titles they add or take off on Trakt change in their apps. The other way needs Sync on.', foot: PROMISE('MDBList gets it', 'their'), hint: 'Want watched titles left out of every row? Choose Left out everywhere under Playback.'};
const THEIR_SYNC = 'Sync their watchlist too', THEIR_ROW = THEIR_SYNC;
const syncOffered = id => async route => {const response = await route.fetch(), body = await response.json(), one = body.hub.people.find(person => person.id === id); if (id === 'ada') one.hearts = {on: true}; else Object.assign(one, {hearts: {on: chiOn}, history: {username: 'chitrakt', again: false}, matching: {on: false, earlier: false, passed: false, ask: false, good: 0, failing: null, why: null, waiting: null}}); return route.fulfill({response, json: body});};
let chiOn = false; const forAda = syncOffered('ada'), theirs = owner.locator('.sync-card'), switchOf = name => theirs.getByRole('switch', {name});
await owner.route('**/api/state', forAda); await owner.goto(BASE + '/#/person/ada/accounts'); await owner.reload();
await owner.locator('.section-head p').getByText('Ada manages their own accounts and sync.', {exact: true}).waitFor(); assert.equal(await owner.getByRole('button', {name: 'Turn on'}).count(), 0);
assert.equal(await owner.getByText('or you can do it here with them', {exact: false}).count(), 0); assert.equal(await owner.getByText('manages their own', {exact: false}).count(), 1, 'said once');
const cardOf = name => owner.locator('.accounts > li', {has: owner.getByRole('heading', {name: `${name} Free`, exact: true})});
await cardOf('Trakt').getByText('Connected as adatrakt').waitFor(); await cardOf('MDBList').getByText('Connected as adalists').waitFor();
assert.equal(await owner.locator('ul.accounts button:not([role=switch])').count(), 0, 'no Connect, Disconnect or anything else to press on her accounts'); assert.equal(await owner.locator('ul.accounts .gains').count(), 0); assert.equal(await owner.getByLabel('MDBList API key').count(), 0);
await both(owner, 'unwatch-manager-joined-accounts', owner.locator('ul.accounts'));
assert.deepEqual(await rows(owner), [TRAKT_SYNC, THEIR_SYNC, MDB_SYNC]);
for (const [name, on] of [[TRAKT_SYNC, 'false'], [MDB_SYNC, 'false'], [THEIR_SYNC, 'true']]) {assert.ok(await switchOf(name).isDisabled(), `${name} cannot be used`); assert.equal(await switchOf(name).getAttribute('aria-checked'), on, `${name} as it stands`);}
assert.deepEqual(await saidOn(owner), ['Sync', they.trakt, they.back, THEIR_ROW, they.list, 'Sync', they.mdblist]);
assert.equal(await owner.getByRole('button', {name: 'What was synced'}).count(), 0); assert.equal(await owner.locator('.consent, .offer').count(), 0);
const sends = (who, id, calls) => who.evaluate(async ([id, calls]) => {const out = []; for (const [method, path, body] of calls) {const got = await fetch(`/api/people/${id}/${path}`, {method, headers: {'content-type': 'application/json'}, body: method === 'GET' ? undefined : JSON.stringify(body ?? {})}); out.push([got.status, got.ok ? '' : (await got.json().catch(() => ({}))).message ?? '']);} return out;}, [id, calls]);
// Trakt sync: never a manager's.
assert.deepEqual((await sends(owner, 'ada', [['POST', 'matching', {on: true, earlier: true}], ['GET', 'matching'], ['GET', 'matching/synced'], ['POST', 'matching/pass']])).map(([status]) => status), [403, 403, 403, 403]);
assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).matching.on, false, 'still off');
// MDBList sync and Watchlist: not a manager's once she has joined, by any of the routes the page uses.
const MANAGES = [403, 'Ada manages their own sync.'], ACCOUNTS = [403, 'Ada manages their own accounts.'];
assert.deepEqual(await sends(owner, 'ada', [['POST', 'compare/here-mdblist', {switch: true}], ['POST', 'moving', {to: null}], ['POST', 'favorites', {on: true}]]), [MANAGES, MANAGES, MANAGES]);
// Nor her accounts: connecting, disconnecting or reconnecting Trakt, saving or removing her MDBList key. (The older way of
// connecting Trakt, a Token ID, is no route at all.)
assert.deepEqual(await sends(owner, 'ada', [['POST', 'scrobble/link', {access: 'a', refresh: 'r'}], ['DELETE', 'scrobble'], ['POST', 'mdblist', {key: 'ada-mdblist-key', keep: true}], ['POST', 'mdblist', {key: 'ada-mdblist-key'}], ['POST', 'mdblist', {reuse: true, moving: true}], ['DELETE', 'mdblist/key']]), Array(6).fill(ACCOUNTS));
assert.deepEqual((await sends(owner, 'ada', [['POST', 'trakt', {tokenId: 'trakt-token-id-0001'}], ['DELETE', 'trakt']])).map(([status]) => status), [404, 404]);
await owner.reload(); await cardOf('Trakt').getByText('Connected as adatrakt').waitFor(); await cardOf('MDBList').getByText('Connected as adalists').waitFor();
assert.equal((await guest.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people[0])).lists, false, 'still off'); await both(owner, 'simple-10-manager-joined-person', owner.locator('ul.accounts'));
// She turns her MDBList sync on herself; her manager then sees it on, still not theirs to use, and is not offered Disconnect
// on the MDBList card while it is (disconnecting would turn her sync off). Turning it off or removing her key is refused too.
await guest.reload(); await mdbOff(); await keepIn.click(); await toast(guest).filter({hasText: 'MDBList sync is on'}).waitFor();
await owner.reload(); await theirs.getByText(they.hint, {exact: true}).waitFor(); assert.ok(await switchOf(MDB_SYNC).isDisabled()); assert.equal(await switchOf(MDB_SYNC).getAttribute('aria-checked'), 'true');
await theirs.getByText(they.list, {exact: true}).waitFor(); await theirs.locator('.sync-foot').getByText(they.foot, {exact: true}).waitFor({state: 'attached'}); assert.equal(await theirs.getByRole('link', {name: 'Playback'}).getAttribute('href'), '#/person/ada/playback');
assert.equal(await owner.locator('.accounts > li', {has: owner.getByRole('heading', {name: 'MDBList Free', exact: true})}).getByRole('button', {name: 'Disconnect'}).count(), 0); assert.equal(await owner.getByLabel('MDBList API key').count(), 0);
assert.deepEqual(await sends(owner, 'ada', [['DELETE', 'mdblist'], ['DELETE', 'mdblist/key'], ['POST', 'moving', {to: 'here'}], ['POST', 'compare/mdblist-here', {switch: true}]]), [MANAGES, ACCOUNTS, MANAGES, MANAGES]);
assert.equal(await owner.locator('ul.accounts').count(), 1); await both(owner, 'simple-10b-manager-joined-person-mdblist-on', owner.locator('ul.accounts')); await owner.unroute('**/api/state', forAda);
// The manager's view of someone who has not joined (Chi, made here through the API with an MDBList key, and removed after;
// Trakt and Watchlist as the hub would say them): MDBList sync and Watchlist are the manager's to set, and Trakt sync waits for
// Chi, in one line. The manager connects accounts with them, as before. Nothing says anyone manages their own accounts or sync.
assert.deepEqual(await owner.evaluate(async () => {const send = (method, path, body) => fetch(path, {method, headers: {'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined}); const hub = (await (await send('GET', '/api/state')).json()).hub;
  return [(await send('PUT', '/api/people/chi', {name: 'Chi', groupId: hub.groups[0].id, rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false})).status, (await send('POST', '/api/people/chi/mdblist', {key: 'ada-mdblist-key', keep: true})).status];}), [200, 200]);
const forChi = syncOffered('chi'), chiAsked = [], chiTurning = route => {chiAsked.push(route.request().postDataJSON()); chiOn = chiAsked.at(-1).on; return route.fulfill({status: 200, contentType: 'application/json', body: '{}'});};
await owner.route('**/api/state', forChi); await owner.route('**/api/people/chi/favorites', chiTurning); await owner.goto(BASE + '/#/person/chi/accounts'); await owner.reload(); await switchOf(THEIR_SYNC).waitFor();
const WAITS = 'Only Chi can turn this on, from their own page.';
assert.deepEqual(await saidOn(owner), ['Sync', they.trakt, they.back, WAITS, THEIR_ROW, they.list, 'Sync', they.mdblist]); assert.equal(await owner.getByText('manages their own', {exact: false}).count(), 0);
await owner.getByText('Chi can connect their own accounts, or you can do it here with them. Connecting only reads. Sync is what writes.', {exact: true}).waitFor();
await cardOf('MDBList').getByRole('button', {name: 'Manage MDBList'}).click(); await cardOf('Trakt').getByRole('button', {name: 'Manage Trakt'}).click(); await owner.getByText('Up Next and New for you follow their Trakt, so they include what they watch anywhere.', {exact: true}).waitFor(); await owner.getByText('Adds their Trakt lists to Home.', {exact: true}).waitFor(); await owner.getByText('Their daily rows also learn from what they watch on Trakt.', {exact: true}).waitFor();
await owner.getByText('Adds their MDBList watchlist to Watchlist, and their MDBList lists to My lists and Add a row.', {exact: true}).waitFor(); await owner.getByText('Their daily rows also learn from what they watch on MDBList, while Trakt isn’t connected.', {exact: true}).waitFor(); await owner.getByText('Rows can hide what they’ve watched, once MDBList sync is on.').waitFor();
assert.equal(await cardOf('Trakt').getByRole('button', {name: 'Disconnect', exact: true}).count(), 1); assert.equal(await cardOf('MDBList').getByRole('button', {name: 'Disconnect'}).count(), 1);
assert.ok(await switchOf(TRAKT_SYNC).isDisabled()); assert.ok(await switchOf(MDB_SYNC).isEnabled()); assert.ok(await switchOf(THEIR_SYNC).isEnabled());
// The manager's MDBList switch goes the same way as theirs would: copied first, then switched; nothing to paste. Then Watchlist.
await switchOf(MDB_SYNC).click(); await toast(owner).filter({hasText: 'MDBList sync is on'}).waitFor(); await theirs.getByText(they.hint, {exact: true}).waitFor(); assert.equal(await owner.getByLabel('MDBList API key').count(), 0);
assert.equal((await owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people.find(person => person.id === 'chi'))).lists, true, 'switched by the manager, for someone who has not joined');
await switchOf(THEIR_SYNC).click(); await toast(owner).filter({hasText: 'Their Trakt watchlist changes their apps too'}).waitFor(); assert.deepEqual(chiAsked, [{on: true}]); await theirs.getByRole('switch', {name: THEIR_SYNC, checked: true}).waitFor();
assert.deepEqual(await saidOn(owner), ['Sync', they.trakt, they.back, WAITS, THEIR_ROW, they.list, 'Sync', they.hint, DOES, they.foot]);
await both(owner, 'simple-11-manager-not-joined-person', owner.locator('ul.accounts'));
// Trakt sync is still not the manager's, for someone who has not joined either.
assert.deepEqual((await sends(owner, 'chi', [['POST', 'matching', {on: true}]])).map(([status]) => status), [403]);
await owner.unroute('**/api/state', forChi); await owner.unroute('**/api/people/chi/favorites', chiTurning); assert.equal(await owner.evaluate(async () => (await fetch('/api/people/chi', {method: 'DELETE'})).status), 200);
// With an MDBList key the lists for children are offered too: folded, at the end of the ready-made rows, without a content limit.
// The manager's view of her Home says why her own lists are not there.
await owner.goto(BASE + '/#/person/ada/home'); await owner.reload();
// Her manager's view of her rows says whose account each comes from in their words ("Their Trakt"), never "Your".
await owner.locator('.rows .whence').filter({hasText: /^Their Trakt/}).first().waitFor(); assert.equal(await owner.locator('.rows .whence').filter({hasText: /^(Your |What you|From your)/}).count(), 0);
const keyed = await adding(owner, '6e-add-row-with-key'), young = keyed.locator('details.pick-section'); assert.equal(await keyed.locator('.tag').filter({hasText: /^(Your |What you)/}).count(), 0);
assert.equal(await young.locator('summary').textContent(), 'For children 4'); assert.equal(await young.evaluate(fold => fold.open), false);
assert.equal(await keyed.locator('.pick-section').last().locator('summary').count(), 1, 'for children comes last');
await keyed.getByRole('button', {name: /^Star Wars/}).waitFor(); await keyed.getByText('Their own Trakt and MDBList lists stay private', {exact: false}).waitFor();
await young.locator('summary').click(); assert.deepEqual(await young.locator('li strong').allTextContents(), ['Kids’ Movies, around 7', 'Kids’ Shows, around 7', 'Movies for 9 to 12', 'Kids’ Shows, up to 12']);
await keyed.getByRole('button', {name: 'Close'}).click();
// MDBList sync on, Trakt connected, Trakt sync off: still nothing compared or offered.
looks.length = 0; await guest.reload(); await isOff(); await guest.waitForTimeout(500); assert.deepEqual(looks.filter(look => look !== 'pass'), []);
// With sync on, nothing is compared or offered: when it last checked, and What was synced.
looks.length = 0; await syncIs(`matching = 1, good = ${time()}`); await traktRow.locator('.quiet').getByText(CHECKED).waitFor(); await sync.getByRole('button', {name: 'What was synced'}).waitFor();
assert.equal(await guest.locator('.differ').count(), 0); assert.equal(await guest.getByText('Nothing differs').count(), 0); await guest.waitForTimeout(500); assert.deepEqual(looks, []);
await guest.setViewportSize({width: 390, height: 844}); await shot(guest, '13n-accounts-syncing-phone'); await guest.setViewportSize({width: 1280, height: 900}); await shot(guest, '13n-accounts-syncing-wide'); await guest.setViewportSize({width: 390, height: 844});
await sync.getByRole('button', {name: 'What was synced'}).click(); await sync.getByText('Nothing has needed syncing yet.').waitFor(); await syncIs('matching = 0'); await isOff();
// Disconnecting while MDBList sync is on turns it off first, the same way (what only MDBList has is copied back). When MDBList won't answer, she can
// disconnect anyway; then she connects it again.
mdblistDown = true; await guest.reload(); await mdb.getByRole('button', {name: 'Manage MDBList'}).click(); await mdb.getByRole('button', {name: 'Disconnect'}).click(); await guest.getByRole('heading', {name: 'Disconnect MDBList?'}).waitFor();
await guest.locator('dialog.sheet').getByRole('button', {name: 'Disconnect'}).click(); await guest.getByRole('heading', {name: 'Disconnect anyway?'}).waitFor(); await shot(guest, '13o-mdblist-disconnect-anyway');
await guest.locator('dialog.sheet').getByRole('button', {name: 'Disconnect anyway'}).click(); await toast(guest).filter({hasText: 'MDBList disconnected'}).waitFor(); mdblistDown = false;
await mdb.getByRole('button', {name: 'Connect', exact: true}).waitFor(); assert.equal(await guest.getByRole('switch', {name: MDB_SYNC}).count(), 0);
sqlLocal('DELETE FROM drift');
// The manager who is Ada too opens her link once she has joined: asked for her page's password like anyone, and told the manager
// stays signed in. A wrong one is refused. With hers, that tab is her own view, as if she had signed in anywhere, with her own
// things there and the passkey offer anyone gets after a password. "Back to manager" returns to the manager's view.
const asAda = async page => {await page.goto(link); await page.getByLabel('Password').fill('my own password'); await page.getByRole('button', {name: 'Continue'}).click(); await page.waitForURL(/#\/me/); await page.locator('.person-head h1').waitFor();};
await owner.goto(link); await owner.getByText('Type your password to open your page', {exact: false}).waitFor(); await owner.getByText('You stay signed in as the manager in your other tabs. This tab opens Ada’s page.', {exact: true}).waitFor();
assert.equal(await owner.locator('.person-head h1').count(), 0, 'nothing of hers is shown before the password'); await credit(owner); await wide(owner, 'batch8-join-joined-link-as-manager');
await owner.getByLabel('Password').fill('not her password'); await owner.getByRole('button', {name: 'Continue'}).click(); await toast(owner).filter({hasText: 'That password is not right'}).waitFor(); await owner.getByRole('heading', {name: 'Hi Ada'}).waitFor();
await asAda(owner); await owner.getByRole('button', {name: 'Back to manager'}).waitFor(); await credit(owner);
await passkeyLine(owner).getByText('Skip the password next time.', {exact: false}).waitFor(); await passkeyLine(owner).getByRole('button', {name: 'Not now'}).click();
await owner.goto(BASE + '/#/me/accounts'); await owner.getByText('Connect your own accounts.', {exact: false}).waitFor(); assert.equal(await owner.getByText('can connect their own accounts, or you can do it here', {exact: false}).count(), 0); await shot(owner, '14b-accounts-as-ada');
// Side by side: another tab in the same browser is still the manager's, and stays so while Ada's tab is used and reloaded.
const beside = await owner.context().newPage(); await beside.goto(BASE + '/#/'); await beside.getByText('Add someone to Family').waitFor();
await owner.reload(); await owner.getByText('Connect your own accounts.', {exact: false}).waitFor(); await beside.reload(); await beside.getByText('Add someone to Family').waitFor();
await beside.goto(BASE + '/#/person/ada/accounts'); await beside.getByText('Ada manages their own accounts and sync.', {exact: true}).waitFor(); await owner.reload(); await owner.getByText('Connect your own accounts.', {exact: false}).waitFor();
// Signing out of Ada's view ends only hers; the manager's tab stays signed in.
await owner.goto(BASE + '/#/me/you'); await owner.getByRole('button', {name: 'Sign out', exact: true}).click(); await owner.getByText('Add someone to Family').waitFor();
await beside.reload(); await beside.getByText('Ada manages their own accounts and sync.', {exact: true}).waitFor(); await beside.close();
await owner.goto(link); await owner.getByText('Type your password to open your page', {exact: false}).waitFor(); await asAda(owner);
await owner.getByRole('button', {name: 'Back to manager'}).click(); await owner.getByText('Add someone to Family').waitFor();
// This browser holds her sign-in now (made with her password): her link in a new tab opens her page at once, no password asked, that
// tab hers with the way back, the manager's tab still the manager's. (Without it, above, after Sign out: the gate.)
{
  const fresh = await owner.context().newPage(); fresh.on('pageerror', error => errors.push(error.message)); await fresh.goto(link);
  await fresh.waitForURL(/#\/me/); await fresh.locator('.person-head h1').waitFor(); await fresh.getByRole('button', {name: 'Back to manager'}).waitFor();
  assert.equal(await fresh.getByLabel('Password').count(), 0); await owner.reload(); await owner.getByText('Add someone to Family').waitFor(); await fresh.close();
}
// A page the manager sets up themselves (their own, a child's, a shared TV's): "Open link" on the Invite card of someone whose link
// nobody has used asks the manager to choose its password, eight characters at least, and lands that tab as them, with the way
// back. Their page then shows as joined. (Kit is made here through the API, and removed after.)
assert.equal(await owner.evaluate(async () => {const hub = (await (await fetch('/api/state')).json()).hub; return (await fetch('/api/people/kit', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: 'Kit', groupId: hub.groups[0].id, rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false})})).status;}), 200);
await owner.goto(BASE + '/#/person/kit/settings'); await owner.reload(); await owner.getByText('Setting it up for them? Open the link here and choose the password yourself.', {exact: false}).waitFor(); await owner.getByText('Family · hasn’t joined yet').waitFor();
await owner.getByRole('link', {name: 'Open link'}).click(); await owner.getByRole('heading', {name: 'Hi Kit'}).waitFor(); await owner.getByText('Nobody has used this link yet. Choose a password for Kit’s page.', {exact: false}).waitFor();
await owner.getByLabel('Password').fill('short'); assert.ok(await owner.getByRole('button', {name: 'Continue'}).isDisabled()); await owner.getByLabel('Password').fill('kits own password'); await owner.getByRole('button', {name: 'Continue'}).click();
await owner.waitForURL(/#\/me/); await owner.getByRole('heading', {name: 'Kit', exact: true}).waitFor(); await owner.locator('.person-head h1').waitFor(); await owner.getByRole('button', {name: 'Back to manager'}).waitFor(); await credit(owner);
await passkeyLine(owner).getByText('Skip the password next time.', {exact: false}).waitFor();
await owner.getByRole('button', {name: 'Back to manager'}).click(); await owner.getByText('Add someone to Family').waitFor(); await credit(owner, true);
await owner.goto(BASE + '/#/person/kit/settings'); await owner.getByText('Family · joined').waitFor(); await owner.getByText('Kit has joined. The link still opens their page on a new device.', {exact: false}).waitFor();
// The link opens Kit's page straight away now: this browser holds the sign-in the password just chosen made. Anywhere else it asks.
await owner.getByRole('link', {name: 'Open link'}).click(); await owner.waitForURL(/#\/me/); await owner.getByRole('heading', {name: 'Kit', exact: true}).waitFor(); assert.equal(await owner.getByLabel('Password').count(), 0);
await owner.getByRole('button', {name: 'Back to manager'}).click(); await owner.getByText('Add someone to Family').waitFor(); await owner.goto(BASE + '/#/person/kit/settings'); await owner.getByText('Family · joined').waitFor();
assert.equal(await owner.evaluate(async () => (await fetch('/api/people/kit', {method: 'DELETE'})).status), 200); await owner.goto(BASE + '/#/'); await owner.reload(); await owner.getByText('Add someone to Family').waitFor();
// Someone added and named at once: the name waits for the save that adds them, however slow (on 26 Dec it reached the hub first and
// was refused, "This person is gone": learned:L-PE-01). Neither waits for the apps catching up, which can fail with the person saved.
{
  const later = ms => new Promise(done => setTimeout(done, ms)), sayAfter = 'So this wasn’t sent either.';
  let created = 0, failing = false, letSync; const named = [], syncHeld = new Promise(done => {letSync = done;});
  const slowAdd = async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    await later(3000);
    if (failing) return route.fulfill({status: 500, json: {message: 'Something went wrong here. Try again in a moment.'}});
    const got = await route.fetch(); created++; await route.fulfill({response: got});
  };
  const naming = async route => {const got = await route.fetch(); named.push({saved: created > 0, status: got.status()}); await route.fulfill({response: got});};
  const appsFail = async route => {await syncHeld; await route.fulfill({json: {state: 'error', message: 'AIOStreams did not answer. Your changes are saved here and will be sent on the next try.'}}).catch(() => {});};
  await owner.route('**/api/people/*', slowAdd); await owner.route('**/api/people/*/alias', naming); await owner.route('**/api/sync', appsFail);
  const addAndName = async (name, alias) => {
    await owner.getByRole('button', {name: '+ Add someone to Family', exact: true}).click(); await owner.getByLabel('Their name').fill(name); await owner.getByRole('button', {name: 'Add and get link'}).click();
    await owner.getByRole('heading', {name, exact: true}).waitFor(); const id = new URL(owner.url()).hash.split('/')[2];
    await owner.getByRole('button', {name: 'Edit display name'}).click(); const field = owner.getByLabel('Display name', {exact: true}); await field.fill(alias); await field.blur();
    return id;
  };
  const marlo = await addAndName('Marlo', 'Mars'); await toast(owner).filter({hasText: 'Display name saved'}).waitFor();
  assert.deepEqual(named, [{saved: true, status: 200}], 'the name went once Marlo was saved, and was taken');
  assert.equal((await stateOf(owner)).people.find(person => person.id === marlo)?.alias, 'Mars');
  // The apps were still catching up all along, and fail now: Marlo stays saved, and so does the name.
  letSync(); await owner.locator('.toast .apps').filter({hasText: 'AIOStreams did not answer'}).waitFor();
  assert.equal((await stateOf(owner)).people.find(person => person.id === marlo)?.alias, 'Mars');
  // The save that adds someone fails: the name is about nobody the hub holds, so it is not sent, and the page says why.
  await owner.goto(BASE + '/#/'); failing = true; named.length = 0;
  await addAndName('Tamsin', 'Tam'); await toast(owner).filter({hasText: `Something went wrong here. Try again in a moment. ${sayAfter}`}).waitFor();
  assert.deepEqual(named, [], 'no name sent for someone never saved'); assert.ok(!(await stateOf(owner)).people.some(person => person.name === 'Tamsin'));
  await owner.unroute('**/api/people/*', slowAdd); await owner.unroute('**/api/people/*/alias', naming); await owner.unroute('**/api/sync', appsFail);
  assert.equal(await owner.evaluate(async id => (await fetch(`/api/people/${id}`, {method: 'DELETE'})).status, marlo), 200); await owner.goto(BASE + '/#/'); await owner.reload(); await owner.getByText('Add someone to Family').waitFor();
}
// Her rows' posters stay on her page: the hub's Home shows only blanks where her Trakt rows would go.
await owner.goto(BASE + '/#/hub'); await owner.locator('.rows .row.later').first().waitFor(); assert.equal(await owner.locator('.rows .row.later .posters span:not(.blank)').count(), 0);
// Watched titles, one choice of three, each saying what it does and what never leaves anything out (docs/dev/rows.md). The hub's is
// as it was kept (the switch off: suggestions); the others as the page would have them, its answer changed on the way.
const WATCHED_SAYS = {
  false: 'Rows that suggest something new (daily rows such as Because you watched or New to stream, and Recommended) leave out what each person has watched. Every other row shows everything.',
  true: 'Every row leaves out what each person has watched, but the Watchlist, Up Next, New for you, Recently Watched, Pick back up, a film series to finish, and daily rows about what’s going on in film other than New to stream. Beyond the rows that suggest something new, that goes by what MDBList has as watched, so it needs MDBList sync.',
  shown: 'No row leaves out what each person has watched. Rows that suggest something new list it after what’s new, and are still picked for what’s new.'};
await owner.goto(BASE + '/#/hub/playback'); const watchedRow = owner.locator('.setting', {has: owner.getByRole('heading', {name: 'Watched titles'})});
await watchedRow.getByText(WATCHED_SAYS.false, {exact: true}).waitFor(); assert.equal(await watchedRow.getByRole('radio', {name: 'Left out of suggestions'}).getAttribute('aria-checked'), 'true');
assert.deepEqual(await watchedRow.getByRole('radio').allTextContents(), ['Left out of suggestions', 'Left out everywhere', 'Shown everywhere']);
await both(owner, '15w-watched-titles-dark', watchedRow); await owner.emulateMedia({colorScheme: 'light'}); await both(owner, '15w-watched-titles-light', watchedRow);
for (const [kept, label] of [[true, 'Left out everywhere'], ['shown', 'Shown everywhere']]) {
  const keeps = async route => {const response = await route.fetch(), body = await response.json(); body.hub.defaults = {...body.hub.defaults, hideWatched: kept}; return route.fulfill({response, json: body});};
  await owner.route('**/api/state', keeps); await owner.reload(); await watchedRow.getByText(WATCHED_SAYS[kept], {exact: true}).waitFor();
  assert.equal(await watchedRow.getByRole('radio', {name: label}).getAttribute('aria-checked'), 'true'); await both(owner, `15w-watched-titles-${kept === true ? 'everywhere' : 'shown'}-light`, watchedRow);
  await owner.unroute('**/api/state', keeps);
}
await owner.emulateMedia({colorScheme: 'dark'}); await owner.reload(); await watchedRow.getByText(WATCHED_SAYS.false, {exact: true}).waitFor();

// Activity says each device in short ("Odin · Living Room Apple…": its owner's possessive dropped, then capped), with one quiet ⋯ for
// where it was reported from and the version: hovered on a wide screen or reached from the keyboard, they show in a card under the
// line that moves nothing; pressed, they unfold on their own line under it (learned:D-AC-3). No ⋯ when neither is known.
// (Plays made here directly in the local database, one sitting each: one with a made-up place, one without, one playing now with a
// skip after a jump back, and three episodes one after another, the first also watched halfway earlier: two sittings, two entries.)
sqlLocal("INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, place, net) SELECT id, 'ada', 'm-1', 'Paper Kites', 'Movie', 600, 6000, 'Strand · Mac', 0, CAST(strftime('%s', 'now') AS INTEGER), '', 'Lagos, NG', 'SpaceX Services, Inc.' FROM hubs; INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'm-2', 'Small Engines', 'Movie', 300, 6000, 'Odin · Ada’s Living Room Apple TV', 0, CAST(strftime('%s', 'now') AS INTEGER) - 60, '' FROM hubs; INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, parts, pauses) SELECT id, 'ada', 'm-3', 'Glass Garden', 'Movie', 2700, 3000, 'Strand · iPad', 1, CAST(strftime('%s', 'now') AS INTEGER), '', '1500-2700 1210-1215 0-1200', 2 FROM hubs; INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'e-1', 'Harbor Lights', 'Season 1 · Episode 1', 1790, 1800, 'Strand · iPad', 0, CAST(strftime('%s', 'now') AS INTEGER) - 7200, '' FROM hubs; INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'e-2', 'Harbor Lights', 'Season 1 · Episode 2', 1790, 1800, 'Strand · iPad', 0, CAST(strftime('%s', 'now') AS INTEGER) - 5400, '' FROM hubs; INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art) SELECT id, 'ada', 'e-3', 'Harbor Lights', 'Season 1 · Episode 3', 1790, 1800, 'Strand · iPad', 0, CAST(strftime('%s', 'now') AS INTEGER) - 3600, '' FROM hubs; INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, place, net, parts, pauses, idle) SELECT hub, person, item, updated, device, position, playing, paused, since, updated, place, net, parts, pauses, idle FROM plays WHERE person = 'ada' AND item IN ('m-1', 'm-2', 'm-3', 'e-1', 'e-2', 'e-3'); INSERT INTO sittings (hub, person, item, started, device, position, playing, updated) SELECT id, 'ada', 'e-1', CAST(strftime('%s', 'now') AS INTEGER) - 30000, 'Strand · iPad', 900, 0, CAST(strftime('%s', 'now') AS INTEGER) - 29000 FROM hubs");
/* The ⋯'s centre against the device text's x-height centre (in px), and whether Paper Kites' device line runs onto a second. */
const lineUp = page => page.evaluate(() => {
  const line = [...document.querySelectorAll('.feed li')].find(item => item.textContent.includes('Paper Kites')).querySelector('.on-device .device-line'), text = line.querySelector('.device-text'), mark = document.createElement('span');
  mark.style.cssText = 'display:inline-block;width:0;height:1ex;vertical-align:baseline'; text.insertBefore(mark, text.firstChild);
  const dots = line.querySelector('.details').getBoundingClientRect(), a = mark.getBoundingClientRect(), lh = parseFloat(getComputedStyle(text).lineHeight); mark.remove();
  return {pin: Math.abs(dots.top + dots.height / 2 - (a.top + a.height / 2)), wrapped: line.getBoundingClientRect().height > lh * 1.5};
});
const lined = async (page, label) => {const got = await lineUp(page); assert.ok(got.pin <= 1.5, `${label}: the ⋯ lines up with the device text (${JSON.stringify(got)})`);};
const where = async page => {
  await page.getByText('Paper Kites').waitFor(); await page.getByText('Small Engines').waitFor();
  // Only the parts played are filled in, with a mark where it is now; a skip or a pause gets one line.
  await page.getByText('Watched 40 of 50 min · skipped 5 min').waitFor(); assert.equal(await page.locator('.bar .part').count(), 2); assert.equal(await page.locator('.bar b').count(), 1);
  // Hovering a part says which was played first: here the later stretch, then a jump back to the start (with a moment ten
  // seconds on, as a skip-ahead tap leaves, shown as part of it).
  assert.deepEqual(await page.locator('.bar .part').evaluateAll(parts => parts.map(part => part.dataset.time)), ['1st · 25:00–45:00', '2nd · 0:00–20:15']);
  assert.equal(await page.getByText('skipped', {exact: false}).count(), 1, 'no line for a play with nothing to say');
  // A person's own Activity opens with their week; the hub's is only the feed.
  if (page === owner) {assert.equal(await page.getByRole('heading', {name: 'This week', exact: true}).count(), 0); assert.equal(await page.locator('.feed.week').count(), 0);}
  else {await page.getByRole('heading', {name: 'This week', exact: true}).waitFor(); await page.getByText(/^3 episodes in a row (today|yesterday)$/).waitFor(); assert.match(await page.locator('.feed.week li').textContent(), /6 titles · .* · pressed play 7 times/); assert.match(await page.locator('.feed.week .on-device').textContent(), /^Mostly on /); assert.doesNotMatch(await page.locator('.feed.week .on-device').textContent(), /screens/, 'no count of screens (learned:D-AC-5)');}
  assert.equal(await page.locator('.feed li', {hasText: 'Season 1 · Episode 1'}).count(), 2, 'each sitting is its own entry');
  // (What the line shows: its text as drawn, less what is there for a screen reader alone.)
  const line = title => page.locator('.feed li', {hasText: title}).locator('.on-device'), seen = async title => (await line(title).evaluate(el => [...el.querySelectorAll('.unseen')].reduce((text, node) => text.replace(node.textContent, ''), el.innerText))).replace(/\s+/g, ' ').trim();
  assert.equal(await page.getByRole('button', {name: 'Show details'}).count(), 1, 'a ⋯ only where more is known');
  assert.equal(await seen('Paper Kites'), 'Strand · Mac⋯'); assert.equal(await seen('Small Engines'), 'Odin · Living Room Apple…', 'her possessive dropped, then capped; nothing more known');
  // Shortened, the full name is its tooltip (on a pointer's hover, or from the keyboard) and what a screen reader says; not shortened, nothing.
  const full = line('Small Engines').locator('.device-name'); assert.equal(await full.getAttribute('data-full'), 'Odin · Ada’s Living Room Apple TV');
  assert.equal(await full.locator('.unseen').textContent(), 'Odin · Ada’s Living Room Apple TV'); assert.equal(await full.locator('[aria-hidden="true"]').textContent(), 'Odin · Living Room Apple…');
  assert.equal(await line('Paper Kites').locator('.device-name').count(), 0, 'not shortened: no tooltip');
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {await full.hover(); assert.equal(await full.evaluate(el => getComputedStyle(el, '::after').content), '"Odin · Ada’s Living Room Apple TV"'); await page.mouse.move(0, 0);}
  assert.equal(await line('Harbor Lights').first().getByRole('button').count(), 0); assert.equal((await line('Harbor Lights').first().innerText()).trim(), 'Strand · iPad', 'nothing more: no ⋯');
  const more = line('Paper Kites').getByRole('button', {name: 'Show details'}); assert.equal(await more.getAttribute('aria-expanded'), 'false'); await lined(page, 'folded');
  const peek = line('Paper Kites').locator('.device-peek'), unfolded = line('Paper Kites').locator('.device-more'), tall = () => page.locator('.feed li', {hasText: 'Paper Kites'}).evaluate(item => item.getBoundingClientRect().height);
  const folded = await tall(); assert.equal(await unfolded.isVisible(), false); assert.equal(await peek.isVisible(), false);
  await page.mouse.move(0, 0); await more.click(); assert.equal(await more.getAttribute('aria-expanded'), 'true'); assert.equal(await more.getAttribute('aria-controls'), await unfolded.getAttribute('id'));
  assert.equal(await seen('Paper Kites'), 'Strand · Mac⋯ Lagos, NG · SpaceX', 'unfolded on a line of its own, the network said briefly'); assert.equal(await unfolded.innerText(), 'Lagos, NG · SpaceX');
  assert.equal(await peek.isVisible(), false, 'pressed: no card as well'); assert.ok(await tall() > folded, 'the row grows downward'); await lined(page, 'unfolded');
  await more.click(); await page.mouse.move(0, 0); assert.equal(await more.getAttribute('aria-expanded'), 'false'); assert.equal(await tall(), folded, 'folded again, as it was');
  // Where there is a pointer, hovering the line shows them in a card under it, over the page: nothing moves.
  if (await page.evaluate(() => matchMedia('(hover: hover)').matches)) {
    await line('Paper Kites').locator('.device-text').hover(); await peek.waitFor(); assert.equal(await peek.innerText(), 'Lagos, NG · SpaceX'); assert.equal(await tall(), folded, 'hovering moves nothing');
    await page.mouse.move(0, 0); assert.equal(await peek.isVisible(), false); assert.equal(await seen('Paper Kites'), 'Strand · Mac⋯');
  }
  // From the keyboard, the same, on her page and the manager's. (The manager's page stays loaded across these addresses, so the keys
  // pressed here come before the Servers drags further on, which still go through: a key pressed elsewhere leaves the drag as it was.)
  await full.focus(); await page.keyboard.press('Shift'); assert.equal(await full.evaluate(el => getComputedStyle(el, '::after').content), '"Odin · Ada’s Living Room Apple TV"', 'from the keyboard'); await full.blur();
  await more.focus(); await page.keyboard.press('Shift'); await peek.waitFor(); assert.equal(await peek.innerText(), 'Lagos, NG · SpaceX', 'reached from the keyboard: the card'); assert.equal(await tall(), folded, 'reached from the keyboard, nothing moves');
  await page.keyboard.press('Enter'); assert.equal(await unfolded.isVisible(), true, 'Enter unfolds it'); assert.equal(await peek.isVisible(), false); await page.keyboard.press('Enter'); assert.equal(await unfolded.isVisible(), false); await more.blur();
};
await guest.goto(BASE + '/#/me/activity'); await where(guest); await credit(guest); await shot(guest, '15-activity-own');
await owner.goto(BASE + '/#/activity'); await where(owner); await owner.locator('.feed li', {hasText: 'Paper Kites'}).getByRole('button', {name: 'Show details'}).click(); await shot(owner, '16-activity-where');
// The line itself, for the record (/tmp/aiohub-design/shots): on a phone, folded and unfolded.
const lineShot = async (page, name) => {mkdirSync('/tmp/aiohub-design/shots', {recursive: true}); await page.locator('.feed li', {hasText: 'Paper Kites'}).screenshot({path: `/tmp/aiohub-design/shots/${name}.png`});};
await lineShot(owner, 'activity-line-phone-open'); await owner.locator('.feed li', {hasText: 'Paper Kites'}).getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0); await lineShot(owner, 'activity-line-phone');
// The bar holds the Show control beside Refresh whenever the hub has two people or more (activity.tsx, ShowPick): Wren joins for these,
// in a group of her own, Friends. The control and Refresh are one height, with the same look.
assert.equal(await owner.evaluate(async () => {
  const put = (path, body) => fetch(path, {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}).then(answer => answer.status);
  return [await put('/api/groups/friends', {name: 'Friends', rows: null, settings: {}}), await put('/api/people/wren', {name: 'Wren', groupId: 'friends', rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false})].join();
}), '200,200');
await owner.reload(); await owner.locator('.show-open').waitFor();
{
  const got = await owner.locator('.activity-bar').evaluate(bar => {
    const open = bar.querySelector('.show-open'), refresh = bar.querySelector(':scope > button.ghost.small'), a = getComputedStyle(open), b = getComputedStyle(refresh);
    return {open: open.getBoundingClientRect().height, refresh: refresh.getBoundingClientRect().height, text: open.textContent, same: ['backgroundColor', 'borderRadius', 'fontSize', 'fontWeight', 'borderTopWidth'].filter(key => a[key] !== b[key])};
  });
  assert.deepEqual(got, {open: 34, refresh: 34, text: 'Everyone', same: []});
}
// Watching together (src/together.tsx; learned:D-WT-1, D-PE-16): under You, "Let anyone in the hub find me", each person's own, off to start
// with; with nobody in her circles and nobody else findable, the card says whom it would show; with Wren findable, the pick is Activity's Show control for people (chips, a search,
// initials), Start a primary button disabled until someone is picked. Wren asks Ada; the invite is at the top of her page with Join and Not
// now; joined, a slim bar on every page of hers says whom she's watching with, and Leave; her card under You says the same. On Activity a
// play watched together is one line on everyone's: the two initials stacked on the poster's corner and "Ada +1", one button (every name in
// its tooltip) opening a menu of both, each a link to their Activity; its ⋯ is the place alone. On Ada's own, "with Wren" after the device
// (a link on the manager's view of her page, plain on hers) and Not me in its ⋯ on the one counted for her.
{
  const hubId = sqlLocal('SELECT id FROM hubs')[0].results[0].id, at = Math.floor(Date.now() / 1000), design = '/tmp/aiohub-design/shots';
  mkdirSync(design, {recursive: true}); const keep = async (part, name) => part.screenshot({path: `${design}/${name}.png`});
  const card = guest.locator('.together-card'), findMe = guest.locator('.find-me'), open = findMe.getByRole('switch', {name: 'Let anyone in the hub find me'}), start = card.getByRole('button', {name: 'Start'});
  await guest.goto(BASE + '/#/me/you'); await guest.reload(); await card.getByRole('heading', {name: 'Watch together', exact: true}).waitFor();
  assert.equal(await open.getAttribute('aria-checked'), 'false', 'off to start with');
  await findMe.getByText('Only people in your circles can pick you to watch together, or say you watched something with them. Others here don’t see your name.', {exact: true}).waitFor(); assert.equal(await start.count(), 0);
  assert.equal(await card.getByRole('switch').count(), 0, 'the switch is its own, above the card');
  // Her manager sees whether it is on, as one quiet line on her Settings, with nothing to change it by: it is hers (the Worker refuses
  // the manager's).
  const together = owner.locator('.setting').filter({has: owner.getByRole('heading', {name: 'Anyone in the hub can find them', exact: true})});
  await owner.goto(BASE + '/#/person/ada/settings'); await owner.reload(); await together.locator('.setting-value').getByText('Off', {exact: true}).waitFor();
  await open.click(); await toast(guest).filter({hasText: 'Anyone here can find you'}).waitFor(); await findMe.getByRole('switch', {name: 'Let anyone in the hub find me', checked: true}).waitFor();
  await findMe.getByText('Anyone here can pick you to watch together, or say you watched something with them. You say yes or no each time.', {exact: true}).waitFor(); await keep(findMe, 'find-me-on-phone');
  await owner.reload(); await together.locator('.setting-value').getByText('On', {exact: true}).waitFor(); assert.equal(await together.locator('button, input, select, [role=switch]').count(), 0);
  {
    const profile = owner.locator('.card.settings').filter({has: together}); await profile.scrollIntoViewIfNeeded(); await keep(profile, 'manager-together-line-phone');
    const was = owner.viewportSize(); await owner.setViewportSize({width: 1280, height: 820}); await owner.waitForTimeout(300); await profile.scrollIntoViewIfNeeded(); await keep(profile, 'manager-together-line-wide'); await owner.setViewportSize(was);
  }
  await card.getByText('Nobody to pick yet. People in your circles show here, and so does anyone who lets the whole hub find them.', {exact: true}).waitFor(); assert.equal(await card.locator('.show-pick').count(), 0);
  await keep(card, 'together-card-nobody-phone');
  // Wren lets the whole hub find her (her own switch, done here in the database).
  sqlLocal(`UPDATE people SET findable = 1 WHERE hub = '${hubId}' AND id = 'wren'`);
  sqlLocal(`INSERT INTO together (id, hub, starter, started, moved) VALUES ('tg-b', '${hubId}', 'wren', ${at}, ${at}); INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('tg-b', '${hubId}', 'wren', ${at}, ${at}, ${at}), ('tg-b', '${hubId}', 'ada', ${at}, 0, 0)`);
  await guest.goto(BASE + '/#/me/home'); await guest.reload(); const invite = guest.locator('.together-bar.invite');
  await invite.getByText('Wren wants to watch together.', {exact: true}).waitFor(); await shot(guest, '17-together-invite');
  await invite.getByRole('button', {name: 'Join'}).click(); const bar = guest.locator('.together-bar').filter({hasText: 'Watching with Wren'});
  await bar.waitFor(); assert.equal(await bar.getByRole('button', {name: 'Leave'}).count(), 1); await shot(guest, '17-together-bar');
  for (const tab of ['connect', 'activity', 'you']) {await guest.goto(BASE + `/#/me/${tab}`); await bar.waitFor();}
  await card.getByText('With Wren. What plays is marked watched for everyone in it.', {exact: true}).waitFor(); await shot(guest, '17-together-card-in');
  await card.getByRole('button', {name: 'Leave'}).click(); await toast(guest).filter({hasText: 'You left the watch session'}).waitFor();
  await card.getByRole('heading', {name: 'Watch together', exact: true}).waitFor(); assert.equal(await bar.count(), 0, 'the bar goes with it');
  // Leave on a notification of hers (public/sw.js, where the device shows its buttons; worker/together.ts, refusedPlay): the site's own
  // service worker leaves the watch session she is in with her sign-in here, meeting the rule every change meets (it comes from this
  // site: worker/api.ts), and says so on the device; her page has no bar after. One that began after the notification is never left.
  {
    sqlLocal(`INSERT INTO together (id, hub, starter, started, moved) VALUES ('tg-sw', '${hubId}', 'wren', ${at}, ${at}); INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('tg-sw', '${hubId}', 'wren', ${at}, ${at}, ${at}), ('tg-sw', '${hubId}', 'ada', ${at}, ${at}, ${at})`);
    const context = guest.context(), plain = await context.newPage(); plain.on('pageerror', error => errors.push(error.message)); await context.grantPermissions(['notifications'], {origin: BASE});
    await plain.goto(BASE + '/#/me/home'); await plain.locator('.together-bar').filter({hasText: 'Watching with Wren'}).waitFor();
    const worker = context.serviceWorkers().find(one => one.url().endsWith('/sw.js')) ?? await (async () => {const waiting = context.waitForEvent('serviceworker'); await plain.evaluate(() => navigator.serviceWorker.register('/sw.js')); return waiting;})();
    await plain.evaluate(() => navigator.serviceWorker.ready);
    const leaving = when => worker.evaluate(async when => {
      for (const one of await self.registration.getNotifications()) one.close();
      await self.registration.showNotification('Watch Together', {body: 'Wren is leading your watch session. Leave the session to play something else.', data: {open: '#/me/you', act: 'leave'}, actions: [{action: 'leave', title: 'Leave'}]});
      const [shown] = await self.registration.getNotifications();
      // (`when`: as if shown then.)
      await clicked(when ? {data: shown.data, timestamp: when, close: () => shown.close()} : shown, 'leave');
      return (await self.registration.getNotifications()).map(one => [one.title, one.body]);
    }, when);
    assert.deepEqual(await leaving((at - 60) * 1000), [], 'shown before it began: not left (her page opens instead)'); assert.deepEqual(sqlLocal(`SELECT left_at FROM together_people WHERE together = 'tg-sw' AND person = 'ada'`)[0].results, [{left_at: 0}]);
    assert.deepEqual(await leaving(shownNow()), [['You Left the Watch Session', 'What you play now is yours alone.']]);
    assert.ok(sqlLocal(`SELECT left_at FROM together_people WHERE together = 'tg-sw' AND person = 'ada'`)[0].results[0].left_at > 0, 'left');
    await plain.goto(BASE + '/#/me/you'); await plain.reload(); await plain.locator('.together-card').getByRole('heading', {name: 'Watch together', exact: true}).waitFor();
    assert.equal(await plain.locator('.together-bar').count(), 0, 'no bar after');
    await worker.evaluate(async () => {for (const one of await self.registration.getNotifications()) one.close(); await self.registration.unregister();}); await plain.close();
    sqlLocal(`UPDATE together SET ended = unixepoch(), why = 'end' WHERE id = 'tg-sw'`);
  }
  // Join and Not now on an invite of hers (public/sw.js, where the device shows its buttons; worker/together.ts, start and invitedBy): the
  // service worker answers that invite with her sign-in here, by the name its line says and when it was shown, no id. Not now closes
  // quietly; Join says so, and her page has the bar after. Shown before that watch session began, or answered already, her page opens.
  {
    const asked = (id, when) => sqlLocal(`INSERT INTO together (id, hub, starter, started, moved) VALUES ('${id}', '${hubId}', 'wren', ${when}, ${when}); INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('${id}', '${hubId}', 'wren', ${when}, ${when}, ${when}), ('${id}', '${hubId}', 'ada', ${when}, 0, 0)`);
    const hers = id => sqlLocal(`SELECT joined > 0 AS joined, answered > 0 AS answered FROM together_people WHERE together = '${id}' AND person = 'ada'`)[0].results[0];
    const begun = Math.floor(Date.now() / 1000); asked('tg-inv', begun);
    const context = guest.context(), plain = await context.newPage(); plain.on('pageerror', error => errors.push(error.message)); await context.grantPermissions(['notifications'], {origin: BASE});
    await plain.goto(BASE + '/#/me/home'); await plain.locator('.together-bar.invite').getByText('Wren wants to watch together.', {exact: true}).waitFor();
    // (Registered afresh: the one above was let go, though the context may still list it.)
    const fresh = context.waitForEvent('serviceworker', {timeout: 10_000}).catch(() => null);
    await plain.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready));
    const worker = await fresh ?? context.serviceWorkers().findLast(one => one.url().endsWith('/sw.js'));
    const answering = (action, when) => worker.evaluate(async ([action, when]) => {
      for (const one of await self.registration.getNotifications()) one.close();
      // (As the push shows it: its buttons are the worker's own, ACTS.)
      await self.registration.showNotification('Watch Together', {body: 'Wren wants to watch together. Join?', data: {open: '#/me/you', act: 'invite', who: 'Wren'}, actions: ACTS.invite.map(([action, title]) => ({action, title}))});
      const [shown] = await self.registration.getNotifications(), buttons = shown.actions.map(one => one.title);
      // (The page it opens, noted: the worker's own show, which brings forward whichever tab of the site there is, held aside meanwhile.)
      const real = show; let opened = null; show = async open => {opened = open;};
      try {await clicked(when ? {data: shown.data, timestamp: when, close: () => shown.close()} : shown, action);} finally {show = real;}
      return {buttons, opened, after: (await self.registration.getNotifications()).map(one => [one.title, one.body])};
    }, [action, when]);
    assert.deepEqual(await answering('join', (begun - 120) * 1000), {buttons: ['Join', 'Not now'], opened: '#/me/you', after: []}, 'shown before it began: not answered, her page opens');
    assert.deepEqual(hers('tg-inv'), {joined: 0, answered: 0});
    await plain.goto(BASE + '/#/me/home'); await plain.locator('.together-bar.invite').waitFor();
    assert.deepEqual(await answering('no', shownNow()), {buttons: ['Join', 'Not now'], opened: null, after: []}, 'Not now: closed quietly'); assert.deepEqual(hers('tg-inv'), {joined: 0, answered: 1});
    await plain.goto(BASE + '/#/me/you'); await plain.reload(); await plain.locator('.together-card').getByRole('heading', {name: 'Watch together', exact: true}).waitFor(); assert.equal(await plain.locator('.together-bar.invite').count(), 0, 'the invite goes');
    assert.deepEqual(await answering('join', shownNow()), {buttons: ['Join', 'Not now'], opened: '#/me/you', after: []}, 'answered already: her page opens'); assert.deepEqual(hers('tg-inv'), {joined: 0, answered: 1});
    sqlLocal(`UPDATE together SET ended = unixepoch(), why = 'end' WHERE id = 'tg-inv'`); asked('tg-inv2', Math.floor(Date.now() / 1000));
    assert.deepEqual(await answering('join', shownNow()), {buttons: ['Join', 'Not now'], opened: null, after: [['You Joined Wren’s Watch Session', 'What Wren plays now counts for you too.']]}); assert.deepEqual(hers('tg-inv2'), {joined: 1, answered: 1});
    await plain.goto(BASE + '/#/me/home'); await plain.reload(); await plain.locator('.together-bar').filter({hasText: 'Watching with Wren'}).waitFor();
    await worker.evaluate(async () => {for (const one of await self.registration.getNotifications()) one.close(); await self.registration.unregister();}); await plain.close();
    sqlLocal(`UPDATE together SET ended = unixepoch(), why = 'end' WHERE id = 'tg-inv2'`);
    // (Her first tab may have heard of the join meanwhile: read again, with that watch session over.)
    await guest.goto(BASE + '/#/me/you'); await guest.reload(); await card.getByRole('heading', {name: 'Watch together', exact: true}).waitFor();
  }
  // The pick: closed, "Pick people" and Start disabled (the standard disabled look); open, a search and Wren with her initial.
  const pick = card.locator('.show-pick'), panel = guest.getByRole('dialog', {name: 'Watch with'});
  assert.equal(await pick.locator('.show-open').textContent(), 'Pick people'); assert.equal(await start.isDisabled(), true);
  assert.deepEqual(await start.evaluate(button => [button.className, getComputedStyle(button).opacity]), ['primary together-start', '0.45']);
  await keep(card, 'together-card-phone');
  await pick.locator('.show-open').click(); await panel.getByRole('searchbox', {name: 'Search people'}).waitFor();
  await panel.locator('li img.avatar').first().waitFor();
  assert.deepEqual(await panel.locator('li').evaluateAll(items => items.map(item => {const img = item.querySelector('img.avatar'); return [img?.tagName, !!img?.src.startsWith('data:image/png;base64,'), item.querySelector('.show-name')?.textContent];})), [['IMG', true, 'Wren']]);
  // Under each name, where they are from to her: the circles shared, or (Wren shares none) that she lets the whole hub find her; never a TV.
  assert.equal(await panel.locator('li .show-who small').textContent(), 'Anyone in the hub can find them');
  assert.deepEqual(await panel.locator('li img.avatar').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight])), [256, 256]);
  await panel.getByRole('searchbox').fill('zzz'); await panel.getByText('Nothing matches “zzz”.').waitFor(); await panel.getByRole('searchbox').fill('');
  // A tick keeps it open, for a pick of several. It closes as every popover on the site does (useDismiss, src/ui.tsx), with focus back on
  // its button on Escape (on a phone, the count): a tap outside it, a click in the empty space beside its buttons, the keyboard leaving it and Escape.
  await keep(guest, 'together-pick-open-phone');
  const focused = () => guest.evaluate(() => document.activeElement?.textContent), reopen = async () => {await pick.locator('button[aria-expanded]:visible').last().click(); await panel.waitFor();};
  await panel.getByRole('checkbox', {name: 'Wren'}).click(); assert.equal(await panel.getByRole('checkbox', {name: 'Wren'}).isChecked(), true); assert.equal(await panel.isVisible(), true, 'a tick: still open');
  await guest.keyboard.press('Escape'); await panel.waitFor({state: 'hidden'}); assert.equal(await focused(), '1 picked', 'Escape: closed, focus back on its button');
  assert.deepEqual(await pick.locator('.show-chip').evaluateAll(items => items.map(item => item.getAttribute('aria-label'))), ['Remove Wren']);
  assert.equal(await start.isDisabled(), false); assert.equal(await start.evaluate(button => getComputedStyle(button).opacity), '1');
  const touch = await guest.context().newCDPSession(guest), title = card.getByRole('heading', {name: 'Watch together', exact: true});
  await reopen(); await title.scrollIntoViewIfNeeded(); const heading = await title.boundingBox();
  await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: heading.x + 10, y: heading.y + heading.height / 2}]}); await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
  await panel.waitFor({state: 'hidden'}); await touch.detach();
  await reopen(); await card.getByText('Pick who you’re watching with.', {exact: false}).click(); await panel.waitFor({state: 'hidden'});
  await reopen(); await guest.keyboard.press('Escape'); await panel.waitFor({state: 'hidden'}); assert.equal(await focused(), '1 picked', 'Escape: focus back on its button');
  await reopen(); await panel.getByRole('searchbox').focus(); for (let tab = 0; tab < 3 && await panel.count(); tab++) await guest.keyboard.press('Tab');
  await panel.waitFor({state: 'hidden'});
  await keep(card, 'together-card-picked-phone');
  await guest.setViewportSize({width: 1280, height: 820}); await guest.waitForTimeout(250); await keep(card, 'together-card-picked-wide');
  assert.equal(await pick.locator('.show-add').isVisible(), true);
  {
    // Wide, + Add and Clear sit on a row as wide as the card: the space beside them is outside.
    const row = await pick.boundingBox(); await reopen(); await guest.mouse.click(row.x + row.width - 4, row.y + row.height / 2); await panel.waitFor({state: 'hidden'});
    await reopen(); await guest.keyboard.press('Escape'); await panel.waitFor({state: 'hidden'}); assert.equal(await focused(), '+ Add', 'Escape: focus back on + Add');
  }
  await guest.setViewportSize({width: 390, height: 844});
  await start.click(); await guest.locator('.together-bar').getByText('Waiting for Wren to join', {exact: true}).waitFor();
  await guest.locator('.together-bar').getByRole('button', {name: 'End'}).click(); await start.waitFor();
  // Whom she asked last time is picked to start with, while she can still pick them.
  assert.deepEqual(await pick.locator('.show-chip').evaluateAll(items => items.map(item => item.getAttribute('aria-label'))), ['Remove Wren']);
  sqlLocal(`UPDATE people SET findable = 0 WHERE hub = '${hubId}' AND id = 'wren'`); await guest.reload();
  await card.getByText('Nobody to pick yet. People in your circles show here, and so does anyone who lets the whole hub find them.', {exact: true}).waitFor();
  // Activity: a film Wren played and was counted for Ada, in a session Ada started.
  sqlLocal(`INSERT INTO together (id, hub, starter, started, ended, why) VALUES ('tg-c', '${hubId}', 'ada', ${at - 4000}, ${at - 100}, 'end');
    INSERT INTO plays (hub, person, item, title, detail, position, duration, device, updated, art, place, net) VALUES ('${hubId}', 'ada', 'tg-m', 'Shared Evening', 'Movie', 2900, 3000, 'Odin · Living room', ${at - 600}, '', 'Lagos, NG', 'Example Fibre'), ('${hubId}', 'wren', 'tg-m', 'Shared Evening', 'Movie', 2900, 3000, 'Odin · Living room', ${at - 600}, '', 'Lagos, NG', 'Example Fibre');
    INSERT INTO sittings (hub, person, item, started, device, position, updated, place, net, parts) VALUES ('${hubId}', 'ada', 'tg-m', ${at - 3600}, 'Odin · Living room', 2900, ${at - 600}, 'Lagos, NG', 'Example Fibre', '0-2900'), ('${hubId}', 'wren', 'tg-m', ${at - 3600}, 'Odin · Living room', 2900, ${at - 600}, 'Lagos, NG', 'Example Fibre', '0-2900');
    INSERT INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES ('${hubId}', 'ada', 'tg-m', ${at - 3600}, 'tg-c', 'wren', ${at - 3600}), ('${hubId}', 'wren', 'tg-m', ${at - 3600}, 'tg-c', 'wren', ${at - 3600})`);
  // Wren findable again, so Ada's page has her name for her own line.
  sqlLocal(`UPDATE people SET findable = 1 WHERE hub = '${hubId}' AND id = 'wren'`);
  await owner.goto(BASE + '/#/activity'); await owner.reload(); const shared = owner.locator('.feed li', {hasText: 'Shared Evening'});
  await shared.first().waitFor(); assert.equal(await shared.count(), 1, 'one line for the play watched together');
  await shared.locator('.whose-badge.stacked img.avatar').nth(1).waitFor();
  assert.deepEqual(await shared.locator('.whose-badge.stacked .avatar').evaluateAll(items => items.map(item => [item.tagName, item.src.startsWith('data:image/png;base64,')])), [['IMG', true], ['IMG', true]]);
  const who = shared.getByRole('button', {name: 'Watched together: Ada and Wren'}), menu = shared.locator('.who-menu');
  assert.equal(await who.textContent(), 'Ada +1'); assert.equal(await who.getAttribute('aria-expanded'), 'false'); assert.equal(await shared.locator('.whose-many').count(), 1, 'the name and +1 are one button');
  await who.hover(); assert.equal(await who.evaluate(button => getComputedStyle(button, '::after').content), '"Ada and Wren"', 'every name in its tooltip');
  await keep(shared, 'activity-together-tooltip-phone');
  await who.click(); await menu.waitFor(); assert.equal(await who.getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await menu.locator('a').evaluateAll(links => links.map(link => [link.textContent, link.getAttribute('href')])), [['Ada', '#/person/ada/activity'], ['Wren', '#/person/wren/activity']]);
  assert.equal(await menu.locator('a').first().evaluate(link => link === document.activeElement), true, 'the first name has focus');
  await owner.mouse.move(0, 0); await owner.waitForTimeout(200); assert.equal(await menu.isVisible(), true, 'stays open with the pointer gone');
  await keep(owner.locator('.feed').first(), 'activity-together-menu-phone');
  await owner.keyboard.press('Escape'); await menu.waitFor({state: 'detached'}); await focusOn(owner, who, 'Escape: back to the button');
  await owner.keyboard.press('Enter'); await menu.waitFor(); await owner.locator('h1').first().click(); await menu.waitFor({state: 'detached'});
  // Its ⋯: the place alone, no "With", no Not me (that is theirs alone).
  await shared.getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0);
  assert.equal((await shared.locator('.device-more').innerText()).replace(/\s+/g, ' ').trim(), 'Lagos, NG · Example Fibre');
  assert.equal(await shared.locator('.on-device a').count(), 0); assert.equal(await shared.getByRole('button', {name: 'Not me'}).count(), 0, 'Not me is theirs alone');
  await shot(owner, '17-together-activity'); await keep(shared, 'activity-together-line-phone');
  await shared.getByRole('button', {name: 'Show details'}).click();
  await owner.setViewportSize({width: 1280, height: 820}); await owner.waitForTimeout(250); await keep(shared, 'activity-together-line-wide');
  await who.click(); await menu.waitFor(); await keep(owner.locator('.feed').first(), 'activity-together-menu-wide'); await owner.keyboard.press('Escape');
  await owner.setViewportSize({width: 390, height: 844});
  // Ada's own, as the manager sees it: "with Wren", a link to Wren's Activity.
  await owner.goto(BASE + '/#/person/ada/activity'); const hers = owner.locator('.feed li', {hasText: 'Shared Evening'}); await hers.waitFor();
  assert.match(await hers.locator('.on-device').innerText(), /^Odin · Living room · with Wren/); assert.equal(await hers.locator('.on-device a.whose').getAttribute('href'), '#/person/wren/activity');
  await keep(hers, 'activity-together-own-manager-phone');
  // Ada's own page: "with Wren", plain (her page opens nobody else's), and Not me in its ⋯.
  // (Read again: her page was last read while Wren could not be found, and Wren's name reaches it only from a read made since.)
  await guest.goto(BASE + '/#/me/activity'); await guest.reload(); const mine = guest.locator('.feed li', {hasText: 'Shared Evening'}); await mine.waitFor();
  assert.match(await mine.locator('.on-device').innerText(), /^Odin · Living room · with Wren/); assert.equal(await mine.locator('.on-device a').count(), 0);
  await mine.getByRole('button', {name: 'Show details'}).click(); await shot(guest, '17-together-own'); await keep(mine, 'activity-together-own-phone');
  assert.equal((await mine.locator('.device-more').innerText()).replace(/\s+/g, ' ').trim(), 'Lagos, NG · Example Fibre · Not me');
  await mine.getByRole('button', {name: 'Not me'}).click();
  const sure = guest.getByRole('dialog', {name: 'Not you?'}); await sure.getByText('Shared Evening comes off your history here, and off your Trakt if it went there. Nothing else changes.', {exact: true}).waitFor();
  // Its toast stays as the feed is read again: "Up to date" answers Refresh alone (src/activity.tsx, refreshed).
  await sure.getByRole('button', {name: 'Remove'}).click(); await toast(guest).filter({hasText: 'Removed from your history'}).waitFor(); await mine.waitFor({state: 'detached'});
  assert.equal(await toast(guest).filter({hasText: 'Up to date'}).count(), 0, 'not said over it');
  assert.deepEqual(sqlLocal("SELECT person FROM sittings WHERE item = 'tg-m'")[0].results, [{person: 'wren'}]);
  sqlLocal(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM together_plays WHERE hub = '${hubId}'; DELETE FROM sittings WHERE item = 'tg-m'; DELETE FROM plays WHERE item = 'tg-m'; UPDATE people SET findable = 0 WHERE hub = '${hubId}'`);
  await owner.goto(BASE + '/#/activity'); await owner.locator('.show-open').waitFor();
}
// Watched with (src/activity.tsx, WatchedWith; src/together.tsx, WithAsks; public/sw.js; learned:D-WT-2): on an entry of her own she
// finished, its ⋯ has "Watched with…", a sheet of whom she can pick, each with where they are from to her; Ask, and her line says
// "waiting on Wren" until Wren answers. Asked herself, her Needs a look has the ask in the words of its notification, with Yes, I did and
// No, I didn't; yes puts it in her history. On the device, the notification's own two buttons answer it by the name and title it says.
{
  const hubId = sqlLocal('SELECT id FROM hubs')[0].results[0].id, at = Math.floor(Date.now() / 1000), design = '/tmp/aiohub-design/shots';
  const keep = async (part, name) => part.screenshot({path: `${design}/${name}.png`});
  // (The day a play is said to be on, as the page says it: these start an hour or two back, which is yesterday just after midnight.
  // Activity says the day it started; an ask says the day the entry ended, its last report: worker/together.ts, asksOf.)
  const dayOf = started => new Date(started * 1000).toDateString() === new Date().toDateString() ? 'today' : 'yesterday';
  const film = (person, item, title, started) => `INSERT INTO plays (hub, person, item, title, detail, position, duration, device, updated, art, place, net) VALUES ('${hubId}', '${person}', '${item}', '${title}', 'Movie', 2950, 3000, 'Odin · Living room', ${started + 3000}, '', 'Lagos, NG', 'Example Fibre');
    INSERT INTO sittings (hub, person, item, started, device, position, updated, place, net, parts) VALUES ('${hubId}', '${person}', '${item}', ${started}, 'Odin · Living room', 2950, ${started + 3000}, 'Lagos, NG', 'Example Fibre', '0-2950')`;
  const askedBy = (id, item, started) => sqlLocal(`INSERT INTO together (id, hub, starter, started, ended, why, lead_person, lead_item, lead_at) VALUES ('${id}', '${hubId}', 'wren', ${started}, ${started + 3000}, 'with', 'wren', '${item}', ${started});
    INSERT INTO together_people (together, hub, person, invited, joined, answered) VALUES ('${id}', '${hubId}', 'wren', ${at}, ${at}, ${at}), ('${id}', '${hubId}', 'ada', ${Math.floor(Date.now() / 1000)}, 0, 0);
    INSERT INTO together_plays (hub, person, item, started, together, lead, lead_started) VALUES ('${hubId}', 'wren', '${item}', ${started}, '${id}', 'wren', ${started})`);
  // (Wren signs in as herself for this, so she is asked: a profile nobody uses as their own is added at once instead.)
  const wrenJoined = sqlLocal(`SELECT joined FROM people WHERE hub = '${hubId}' AND id = 'wren'`)[0].results[0].joined;
  sqlLocal(`${film('ada', 'ww-m', 'Quiet Harbour', at - 4000)}; UPDATE people SET findable = 1, joined = ${at} WHERE hub = '${hubId}' AND id = 'wren'`);
  await guest.goto(BASE + '/#/me/activity'); await guest.reload(); const line = guest.locator('.feed li', {hasText: 'Quiet Harbour'}); await line.waitFor();
  await line.getByRole('button', {name: 'Show details'}).click();
  assert.equal((await line.locator('.device-more').innerText()).replace(/\s+/g, ' ').trim(), 'Lagos, NG · Example Fibre · Watched with…');
  await line.getByRole('button', {name: 'Watched with…'}).click(); const sheet = guest.getByRole('dialog', {name: 'Who watched it with you?'});
  assert.match(await sheet.locator('.sheet-lead').textContent(), new RegExp(`^Quiet Harbour, ${dayOf(at - 4000)} .+\\.$`));
  await sheet.getByText('Each person you pick is asked on their own devices, and it goes into their history once they say yes.', {exact: true}).waitFor();
  assert.equal(await sheet.getByRole('button', {name: 'Ask'}).count(), 0, 'nobody new picked: Save');
  assert.equal(await sheet.getByRole('button', {name: 'Cancel'}).count(), 0, 'no Cancel: the sheet’s × closes it (learned:D-UI-6)');
  await sheet.locator('.show-open').click(); const panel = guest.getByRole('dialog', {name: 'Watched with'});
  await panel.getByRole('checkbox', {name: 'Wren, Anyone in the hub can find them', exact: true}).check(); await keep(guest, 'watched-with-pick-phone'); await guest.keyboard.press('Escape'); await panel.waitFor({state: 'hidden'});
  await keep(sheet, 'watched-with-sheet-phone');
  await sheet.getByRole('button', {name: 'Ask'}).click(); await toast(guest).filter({hasText: 'Asked Wren'}).waitFor(); await sheet.waitFor({state: 'detached'});
  await line.locator('.on-device').getByText(/· waiting on Wren/).waitFor(); assert.match(await line.locator('.on-device').innerText(), /^Odin · Living room · waiting on Wren/);
  // (The feed read again after it says nothing over "Asked Wren"; Refresh, pressed, says it is up to date.)
  assert.equal(await toast(guest).filter({hasText: 'Up to date'}).count(), 0, 'not said over it');
  await guest.locator('.activity-bar').getByRole('button', {name: 'Refresh'}).click(); await toast(guest).filter({hasText: 'Up to date'}).waitFor();
  assert.deepEqual(sqlLocal("SELECT person FROM sittings WHERE item = 'ww-m' AND undone = 0")[0].results, [{person: 'ada'}], 'nothing for Wren until she says yes');
  await keep(line, 'watched-with-waiting-phone');
  // Asked herself: on her page, with Yes, I did and No, I didn't; yes, and it is hers.
  sqlLocal(film('wren', 'ww-n', 'Night Ferry', at - 9000)); askedBy('ww-ask', 'ww-n', at - 9000);
  await guest.goto(BASE + '/#/me/home'); await guest.reload(); const ask = guest.locator('.own-needs li.with-ask');
  await ask.getByText(`Wren says you watched Night Ferry with them ${dayOf(at - 6000)}.`, {exact: true}).waitFor(); await keep(guest.locator('.own-needs'), 'watched-with-ask-phone');
  assert.deepEqual(await ask.getByRole('button').allTextContents(), ['Yes, I did', 'No, I didn’t']);
  await ask.getByRole('button', {name: 'Yes, I did'}).click(); await toast(guest).filter({hasText: 'Night Ferry is in your history'}).waitFor(); await ask.waitFor({state: 'detached'});
  assert.deepEqual(sqlLocal("SELECT person FROM sittings WHERE item = 'ww-n' AND undone = 0 ORDER BY person")[0].results, [{person: 'ada'}, {person: 'wren'}]);
  // On the device: the worker answers by the name and title the notification says, asked before it was shown. No closes quietly; then,
  // answered already, Yes opens her page.
  {
    sqlLocal(film('wren', 'ww-t', 'Low Tide', at - 20000)); askedBy('ww-ask2', 'ww-t', at - 20000);
    const context = guest.context(), plain = await context.newPage(); plain.on('pageerror', error => errors.push(error.message)); await context.grantPermissions(['notifications'], {origin: BASE});
    await plain.goto(BASE + '/#/me/home'); await plain.locator('.own-needs li.with-ask').waitFor();
    const fresh = context.waitForEvent('serviceworker', {timeout: 10_000}).catch(() => null);
    await plain.evaluate(() => navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready));
    const worker = await fresh ?? context.serviceWorkers().findLast(one => one.url().endsWith('/sw.js'));
    const answering = action => worker.evaluate(async ([action, when]) => {
      for (const one of await self.registration.getNotifications()) one.close();
      await self.registration.showNotification('Watched With Wren', {body: 'Wren says you watched Low Tide with them today.', data: {open: '#/me/activity', act: 'with', who: 'Wren', what: 'Low Tide'}, actions: ACTS.with.map(([action, title]) => ({action, title}))});
      const [shown] = await self.registration.getNotifications(), buttons = shown.actions.map(one => one.title);
      const real = show; let opened = null; show = async open => {opened = open;};
      try {await clicked(when ? {data: shown.data, timestamp: when, close: () => shown.close()} : shown, action);} finally {show = real;}
      return {buttons, opened, after: (await self.registration.getNotifications()).map(one => [one.title, one.body])};
    }, [action, shownNow()]);
    const hers = () => sqlLocal("SELECT joined > 0 AS joined, answered > 0 AS answered FROM together_people WHERE together = 'ww-ask2' AND person = 'ada'")[0].results[0];
    assert.deepEqual(await answering('no'), {buttons: ['Yes, I did', 'No, I didn’t'], opened: null, after: []}, 'No: closed quietly'); assert.deepEqual(hers(), {joined: 0, answered: 1});
    assert.deepEqual(await answering('yes'), {buttons: ['Yes, I did', 'No, I didn’t'], opened: '#/me/activity', after: []}, 'answered already: her page opens'); assert.deepEqual(hers(), {joined: 0, answered: 1});
    sqlLocal("UPDATE together_people SET answered = 0 WHERE together = 'ww-ask2' AND person = 'ada'");
    assert.deepEqual(await answering('yes'), {buttons: ['Yes, I did', 'No, I didn’t'], opened: null, after: [['Added to Your History', 'Low Tide, watched with Wren.']]}); assert.deepEqual(hers(), {joined: 1, answered: 1});
    await worker.evaluate(async () => {for (const one of await self.registration.getNotifications()) one.close(); await self.registration.unregister();}); await plain.close();
  }
  sqlLocal(`DELETE FROM together WHERE hub = '${hubId}'; DELETE FROM together_people WHERE hub = '${hubId}'; DELETE FROM together_plays WHERE hub = '${hubId}'; DELETE FROM sittings WHERE item IN ('ww-m', 'ww-n', 'ww-t'); DELETE FROM plays WHERE item IN ('ww-m', 'ww-n', 'ww-t'); UPDATE people SET findable = 0 WHERE hub = '${hubId}'; UPDATE people SET joined = ${wrenJoined} WHERE hub = '${hubId}' AND id = 'wren'`);
  await guest.goto(BASE + '/#/me/you'); await guest.reload(); await guest.locator('.find-me').waitFor();
}
// Whose (learned:D-AC-2, owner 9 Dec): one pick of groups and people. Open: a search, the groups (how many in each), then the people
// under their group's name, each with a tick box. A picked group's people show ticked, greyed and "in" it, and cannot be ticked alone; someone picked and then their
// group folds into it. The address keeps the pick, so a reload and Back from elsewhere keep it, and the Worker is asked for it in one go.
{
  const hubNow = await owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub), family = hubNow.groups.find(group => group.id !== 'friends');
  const members = hubNow.people.filter(item => item.groupId === family.id), panel = owner.getByRole('dialog', {name: 'Show'}), url = () => decodeURIComponent(new URL(owner.url()).hash);
  const chips = () => owner.locator('.show-chip').evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
  const box = name => panel.getByRole('checkbox', {name: new RegExp(`^${name}(,|$)`)}), shotTo = async (part, name) => {mkdirSync('/tmp/aiohub-design/shots', {recursive: true}); await part.screenshot({path: `/tmp/aiohub-design/shots/${name}.png`});};
  const asks = []; const note = request => {if (request.url().includes('/api/activity')) asks.push(decodeURIComponent(new URL(request.url()).search));}; owner.on('request', note);
  await owner.locator('.show-open').click(); await panel.getByRole('searchbox', {name: 'Search people and groups'}).waitFor();
  assert.equal(await panel.getByRole('searchbox').getAttribute('placeholder'), 'Search people and groups…');
  // The people under their groups' names, in the hub's order: the groups as the manager put them, A to Z within each (learned:D-PE-6).
  const groupsShown = hubNow.groups.filter(group => hubNow.people.some(item => item.groupId === group.id)), byName = new Intl.Collator('en', {sensitivity: 'base'});
  assert.deepEqual(await panel.locator('h3').allTextContents(), ['Groups', ...groupsShown.map(group => group.name)]);
  for (const group of groupsShown) {const names = hubNow.people.filter(item => item.groupId === group.id).map(item => item.name); assert.deepEqual(names, [...names].sort(byName.compare), group.name);}
  const listed = () => panel.locator('ul').evaluateAll(lists => lists.map(list => [...list.querySelectorAll('input')].map(input => input.getAttribute('aria-label'))));
  const many = n => n === 0 ? 'Nobody yet' : n === 1 ? '1 person' : `${n} people`;
  assert.deepEqual(await listed(), [hubNow.groups.map(group => `${group.name}, ${many(hubNow.people.filter(item => item.groupId === group.id).length)}`), ...groupsShown.map(group => hubNow.people.filter(item => item.groupId === group.id).map(item => item.name))]);
  assert.equal(await panel.locator('li', {hasText: 'Friends'}).locator('small').textContent(), '1 person');
  await panel.getByRole('searchbox').fill('wre'); assert.deepEqual(await listed(), [['Wren']]);
  await panel.getByRole('searchbox').fill('zzz'); await panel.getByText('Nothing matches “zzz”.').waitFor(); await panel.getByRole('searchbox').fill('');
  // A group: its people ticked, greyed and in it; someone of another group still free.
  await box(family.name).check(); await owner.waitForURL(url => decodeURIComponent(url.hash) === `#/activity?show=group:${family.id}`);
  for (const item of members) {const name = `${item.name}, in ${family.name}`, one = panel.getByRole('checkbox', {name, exact: true}); assert.ok(await one.isChecked() && await one.isDisabled(), item.name); assert.equal(await panel.locator('label', {has: owner.getByRole('checkbox', {name, exact: true})}).locator('small').textContent(), `in ${family.name}`);}
  assert.ok(!await box('Wren').isChecked() && !await box('Wren').isDisabled());
  await box('Wren').check(); await owner.waitForURL(url => decodeURIComponent(url.hash) === `#/activity?show=group:${family.id},person:wren`);
  await shotTo(owner, 'activity-show-open-phone');
  await owner.keyboard.press('Escape'); await panel.waitFor({state: 'hidden'});
  assert.deepEqual(await chips(), [`Remove ${family.name}`, 'Remove Wren']); assert.equal(await owner.locator('.show-open').textContent(), '2 picked');
  await owner.locator('.plays li').first().waitFor(); assert.ok(asks.includes(`?show=group:${family.id},person:wren`), asks.join());
  // On a phone the control says how many and the chips wrap under it, with Clear (+ Add is the control itself); Refresh stays beside it.
  {
    const at = await owner.locator('.activity-bar').evaluate(bar => {const box = selector => bar.querySelector(selector).getBoundingClientRect(); return {open: box('.show-open'), chip: box('.show-chip'), refresh: box(':scope > button.ghost.small'), add: getComputedStyle(bar.querySelector('.show-add')).display};});
    assert.ok(at.chip.top >= at.open.bottom && Math.abs(at.refresh.top - at.open.top) < 1 && at.add === 'none', JSON.stringify(at));
  }
  await shotTo(owner.locator('.activity-bar'), 'activity-show-phone'); await shot(owner, '16c-activity-show-phone');
  // A reload keeps it; so does Back from someone's own page.
  await owner.reload(); await owner.locator('.show-chip').first().waitFor(); assert.deepEqual(await chips(), [`Remove ${family.name}`, 'Remove Wren']);
  await owner.goto(BASE + '/#/person/ada/activity'); await owner.locator('.feed.week').waitFor(); await owner.goBack();
  await owner.locator('.show-chip').first().waitFor(); assert.deepEqual(await chips(), [`Remove ${family.name}`, 'Remove Wren']); assert.equal(url(), `#/activity?show=group:${family.id},person:wren`);
  // A chip pressed goes; Clear is Everyone again.
  await owner.getByRole('button', {name: `Remove ${family.name}`}).click(); await owner.waitForURL(url => decodeURIComponent(url.hash) === '#/activity?show=person:wren');
  await owner.getByText('Nothing watched yet. It shows up here once Wren presses play.').waitFor();
  // Someone picked, then their group: folded into it.
  await owner.locator('.show-open').click(); await box('Friends').check(); await owner.keyboard.press('Escape');
  assert.deepEqual(await chips(), ['Remove Friends']); assert.equal(url(), '#/activity?show=group:friends');
  await owner.getByRole('button', {name: 'Clear', exact: true}).click(); await owner.waitForURL(/#\/activity$/); await owner.locator('.show-open', {hasText: 'Everyone'}).waitFor(); await owner.locator('.plays li').first().waitFor();
  // One person picked alone is their own Activity: their week, no names.
  await owner.locator('.show-open').click(); await box('Ada').check(); await owner.keyboard.press('Escape');
  await owner.locator('.feed.week').waitFor(); assert.equal(await owner.locator('.feed.plays a.whose').count(), 0, 'every line is hers: no names'); assert.ok(asks.includes('?show=person:ada'), asks.join());
  // A wide screen: the chips in the bar, then + Add and Clear.
  await owner.locator('.show-open').click(); await box(family.name).check(); await owner.keyboard.press('Escape');
  await owner.setViewportSize({width: 1280, height: 800}); await owner.locator('.show-add').waitFor(); assert.equal(await owner.locator('.show-open').isVisible(), false);
  await owner.locator('.show-add').click(); await panel.waitFor(); await shotTo(owner, 'activity-show-open-wide'); await owner.keyboard.press('Escape');
  await shotTo(owner.locator('.activity-bar'), 'activity-show-wide'); await owner.setViewportSize({width: 390, height: 844});
  // The older addresses still read, said the new way.
  await owner.goto(BASE + `/#/activity/group/${family.id}`); await owner.waitForURL(url => decodeURIComponent(url.hash) === `#/activity?show=group:${family.id}`);
  await owner.locator('.plays li').first().waitFor(); assert.deepEqual(await chips(), [`Remove ${family.name}`]);
  // A person's own tab asks for theirs, the week before too.
  asks.length = 0; await owner.goto(BASE + '/#/person/ada/activity'); await owner.locator('.feed.week').waitFor(); await owner.mouse.wheel(0, 100000);
  await owner.getByText(/^That’s everything since /).waitFor(); assert.ok(asks.length && asks.every(search => /[?&]person=ada(&|$)/.test(search)), asks.join());
  owner.off('request', note);
  // One the hub does not have: left out, and with nothing left, Everyone.
  await owner.goto(BASE + '/#/activity/person/nobody'); await owner.waitForURL(/#\/activity$/);
  await owner.goto(BASE + '/#/activity?show=person:nobody,person:wren'); await owner.waitForURL(url => decodeURIComponent(url.hash) === '#/activity?show=person:wren');
  // The Activity link (an address that picks nothing) opens on the last pick on this browser, a reload too (learned:D-AC-5); Clear is
  // Everyone, and that is kept as well.
  await owner.goto(BASE + '/#/people'); await owner.goto(BASE + '/#/activity'); await owner.waitForURL(url => decodeURIComponent(url.hash) === '#/activity?show=person:wren');
  await owner.locator('.show-chip').first().waitFor(); assert.deepEqual(await chips(), ['Remove Wren']);
  await owner.goto(BASE + '/#/activity'); await owner.reload(); await owner.waitForURL(url => decodeURIComponent(url.hash) === '#/activity?show=person:wren');
  assert.equal(await owner.evaluate(code => localStorage.getItem(`activity-show:${code}`), hubNow.code), 'person:wren');
  await owner.getByRole('button', {name: 'Clear', exact: true}).click(); await owner.waitForURL(/#\/activity$/);
  await owner.goto(BASE + '/#/people'); await owner.goto(BASE + '/#/activity'); await owner.locator('.show-open', {hasText: 'Everyone'}).waitFor(); await owner.locator('.plays li').first().waitFor();
  assert.equal(url(), '#/activity');
  // Someone kept who has since gone drops out of it: here, with nothing left, Everyone.
  await owner.locator('.show-open').click(); await box('Wren').check(); await owner.keyboard.press('Escape'); await owner.waitForURL(url => decodeURIComponent(url.hash) === '#/activity?show=person:wren');
  assert.equal(await owner.evaluate(async () => [(await fetch('/api/people/wren', {method: 'DELETE'})).status, (await fetch('/api/groups/friends', {method: 'DELETE'})).status].join()), '200,200');
  await owner.goto(BASE + '/#/people'); await owner.goto(BASE + '/#/activity'); await owner.reload(); await owner.locator('.plays li').first().waitFor();
  assert.equal(url(), '#/activity');
}
// The same on a wide screen, folded and unfolded.
await owner.setViewportSize({width: 1280, height: 800}); await owner.reload(); await owner.mouse.move(0, 0); await where(owner);
await owner.locator('.feed li', {hasText: 'Paper Kites'}).getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0);
assert.equal((await lineUp(owner)).wrapped, false, 'on a wide screen the unfolded line stays one line'); await shot(owner, '16b-activity-where-wide'); await lineShot(owner, 'activity-line-desktop-open');
await owner.locator('.feed li', {hasText: 'Paper Kites'}).getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0); await lineShot(owner, 'activity-line-desktop');
// A long details line (learned:D-AC-3; the owner, 9 Dec: hovered, the line unfolded in place, ran onto a second line with the ⋯ alone at
// its end, and the row grew and jumped): a long place, a network, a version, its size and where it came from (learned:D-VR-2; the answer
// made up here). The subtitle the
// sitting started with comes too, and is not shown (the owner, 9 Dec: it is for finding a fault; learned:L-PL-04).
// Hovered, or its ⋯ reached from the keyboard, the details show in a card under the line, over the page, within the text column, and
// nothing moves. Pressed, they unfold on their own line under the device line, which stays one line with its ⋯, within the text column
// (never under the time); pressed again, they fold, and the row is as it was. Screenshots of each, on a phone and a wide screen, light
// and dark (/tmp/aiohub-design/shots).
{
  const at = Math.floor(Date.now() / 1000), LONG = 'Long Way Round';
  const sitting = (item, title, started, more) => ({person: 'ada', item, started, title, detail: 'Movie', position: 1200, duration: 6000, device: 'Nuvio · Web', playing: 0, paused: 0, since: started, updated: started + 1200, art: '', place: '', net: '', parts: '0-1200', pauses: 0, idle: 0, ...more});
  const rows = [sitting('d-long', LONG, at - 1800, {place: 'Port Harcourt, NG', net: 'MTN Nigeria', version: '2160p · 18.2 GB', source: 'Torrentio', subtitles: 'no forced lines (the audio is in your language)'}), sitting('d-next', 'Short Line', at - 7200)];
  const answer = route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({now: at, sittings: rows, downloads: []})});
  await owner.route('**/api/activity', answer); await owner.reload(); await owner.getByText(LONG).waitFor(); await owner.mouse.move(0, 0);
  const row = owner.locator('.feed li', {hasText: LONG}), more = row.getByRole('button', {name: 'Show details'});
  const pictured = async (name, theme, width) => {
    mkdirSync('/tmp/aiohub-design/shots', {recursive: true}); const box = await row.boundingBox();
    await owner.screenshot({path: `/tmp/aiohub-design/shots/activity-details-long-${width}-${theme}-${name}.png`, clip: {x: 0, y: Math.max(0, box.y - 8), width, height: box.height + 96}});
  };
  // (Where each part is: the row's height, the device line's, the card's and the unfolded details' boxes against the text column's,
  // where the time and the bar are, and whether the ⋯ is on the device line and inside the column.)
  const measure = () => row.evaluate(item => {
    const box = node => {if (!node || getComputedStyle(node).display === 'none') return null; const got = node.getBoundingClientRect(); return {top: got.top, bottom: got.bottom, left: got.left, right: got.right};};
    const line = item.querySelector('.device-line'), text = line.querySelector('.device-text'), dots = box(line.querySelector('.details')), column = box(item.querySelector('.title').parentElement), lined = box(line);
    return {height: item.getBoundingClientRect().height, line: lined, column, peek: box(item.querySelector('.device-peek')), more: box(item.querySelector('.device-more')), said: item.querySelector('.device-more').innerText,
      oneLine: lined.bottom - lined.top < 1.5 * parseFloat(getComputedStyle(text).lineHeight), dotsIn: dots.right <= column.right + 0.5 && dots.top >= lined.top - 6 && dots.bottom <= lined.bottom + 6,
      time: box(item.querySelector('time')).top, timeLeft: box(item.querySelector('time')).left, bar: box(item.querySelector('.bar'))?.top, barLeft: box(item.querySelector('.bar'))?.left};
  });
  const had = await owner.evaluate(() => document.documentElement.dataset.theme), was = owner.viewportSize();
  for (const [width, height] of [[390, 844], [1280, 900]]) for (const theme of ['light', 'dark']) {
    await owner.evaluate(theme => {document.documentElement.dataset.theme = theme;}, theme); await owner.setViewportSize({width, height}); await owner.mouse.move(0, 0); await owner.waitForTimeout(200);
    await row.scrollIntoViewIfNeeded(); await pictured('folded', theme, width); const folded = await measure(), label = `${width} ${theme}`;
    assert.ok(folded.oneLine && folded.dotsIn, `${label}, folded: one line, its ⋯ inside the column (${JSON.stringify(folded)})`);
    await row.locator('.on-device').hover({position: {x: 8, y: 6}}); await owner.waitForTimeout(100); await pictured('hovered', theme, width); const hovered = await measure();
    assert.ok(hovered.peek && !hovered.more && hovered.height === folded.height && hovered.time === folded.time && hovered.bar === folded.bar && hovered.oneLine, `${label}, hovered: a card, and nothing moves (${JSON.stringify(hovered)})`);
    assert.ok(hovered.peek.top >= hovered.line.bottom && hovered.peek.left >= hovered.column.left - 0.5 && hovered.peek.right <= hovered.column.right + 0.5 && hovered.peek.right <= width, `${label}, the card under the line, within the column (${JSON.stringify(hovered)})`);
    await owner.mouse.move(0, 0); await more.click(); await owner.mouse.move(0, 0); await owner.waitForTimeout(100); await pictured('pressed', theme, width); const pressed = await measure();
    assert.equal(await more.getAttribute('aria-expanded'), 'true'); assert.equal(pressed.said, 'Port Harcourt, NG · MTN Nigeria · 2160p · 18.2 GB · Torrentio', 'where the version came from beside it; the subtitle it started with is kept, not shown'); assert.doesNotMatch(await row.innerText(), /Subtitles|forced lines/);
    assert.ok(!pressed.peek && pressed.more && pressed.oneLine && pressed.dotsIn && pressed.more.top >= pressed.line.bottom - 0.5 && Math.abs(pressed.more.left - pressed.column.left) <= 0.5 && pressed.more.right <= pressed.column.right + 0.5, `${label}, pressed: the details on their own line under the device line, within the column (${JSON.stringify(pressed)})`);
    assert.ok(pressed.height > folded.height && pressed.barLeft === folded.barLeft, `${label}, pressed: the row grows downward, the bar where it was across (${JSON.stringify(pressed)})`);
    if (width > 600) assert.ok(pressed.more.right <= pressed.timeLeft && pressed.timeLeft === folded.timeLeft, `${label}, never under the time (${JSON.stringify(pressed)})`);
    await more.click(); await owner.mouse.move(0, 0); const again = await measure();
    assert.ok(again.height === folded.height && !again.more && !again.peek && (await more.getAttribute('aria-expanded')) === 'false', `${label}, pressed again: folded, as it was (${JSON.stringify(again)})`);
  }
  await owner.evaluate(theme => {document.documentElement.dataset.theme = theme;}, had); await owner.setViewportSize(was);
  await owner.unroute('**/api/activity', answer); await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Paper Kites').waitFor();
}
// A title whose file runs longer than its listing (11 minutes listed, reports up to 17:21): four sittings, made in the local database
// as above. The first got past the listed end, so nothing said where the end was: stopped. Of the later ones (which began knowing
// the furthest point reached), one got near it (finished), one stopped halfway (stopped), and one sits paused now. Each bar is
// drawn against the furthest point reached, where it is is a time, and one quiet line says the listing is short.
const weekOf = async page => {await page.goto(BASE + '/#/person/ada/activity'); const line = await page.locator('.feed.week li').textContent(); await page.goto(BASE + '/#/activity'); await page.locator('.plays li').first().waitFor(); return {titles: Number(/(\d+) titles?/.exec(line)?.[1] ?? 0), finished: Number(/(\d+) finished/.exec(line)?.[1] ?? 0)};};
const weekBefore = await weekOf(owner), T = "CAST(strftime('%s', 'now') AS INTEGER)";
sqlLocal(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, paused, since, updated, art, parts, over) SELECT id, 'ada', 'long-1', 'Tiny Tales', 'Season 1 · Episode 2', 755, 660, 'Strand · iPad', 1, 1, ${T} - 120, ${T}, '', '0-1041', 1041 FROM hubs;
  INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reached) SELECT id, 'ada', 'long-1', ${T} - 13000, 'Strand · iPad', 1041, 0, 0, ${T} - 11900, ${T} - 11900, '0-1041', 0 FROM hubs;
  INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reached) SELECT id, 'ada', 'long-1', ${T} - 9000, 'Strand · iPad', 1030, 0, 0, ${T} - 8200, ${T} - 8200, '300-1030', 1041 FROM hubs;
  INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reached) SELECT id, 'ada', 'long-1', ${T} - 5000, 'Strand · iPad', 520, 0, 0, ${T} - 4400, ${T} - 4400, '0-520', 1041 FROM hubs;
  INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reached) SELECT id, 'ada', 'long-1', ${T} - 900, 'Strand · iPad', 755, 1, 1, ${T} - 120, ${T}, '0-755', 1041 FROM hubs`);
await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Tiny Tales').first().waitFor();
const long = owner.locator('li', {hasText: 'Tiny Tales'}), pausedLong = owner.locator('ul.now li', {hasText: 'Tiny Tales'});
assert.equal(await long.count(), 4, 'each sitting is its own entry'); assert.equal(await long.getByText('Runs longer than listed (11 min)').count(), 4);
assert.match(await pausedLong.textContent(), /Season 1 · Episode 2 · paused at 12:35 for \d+ min/); assert.doesNotMatch(await pausedLong.textContent(), /%|finished/);
// Paused at 12:35 of the 17:21 reached so far: the bar is filled to there and no further, with its mark at the same place.
const drawn = await pausedLong.locator('.bar').evaluate(bar => {const all = bar.getBoundingClientRect(), part = bar.querySelector('.part').getBoundingClientRect(), mark = bar.querySelector('b').getBoundingClientRect(); return {filled: part.width / all.width, mark: (mark.left + mark.width / 2 - all.left) / all.width, label: bar.getAttribute('aria-label')};});
assert.ok(Math.abs(drawn.filled - 755 / 1041) < 0.01 && Math.abs(drawn.mark - 755 / 1041) < 0.01, JSON.stringify(drawn)); assert.equal(drawn.label, 'Now at 12:35');
const past = await owner.locator('ul.plays li', {hasText: 'Tiny Tales'}).evaluateAll(items => items.map(item => item.querySelector('small').textContent.replace(/^.*Episode 2/, '')));
assert.deepEqual(past, [' · stopped at 8:40', ' · finished', ' · stopped at 17:21'], 'newest first: halfway, near the furthest point an earlier sitting reached, and the first to pass the listed end');
// This week counts it once as a title, and as finished once (by the sitting that got near the end, not by 90% of the listed length).
assert.deepEqual(await weekOf(owner), {titles: weekBefore.titles + 1, finished: weekBefore.finished + 1});
// Their line on People says the same week in brief, after how lately they watched.
await owner.goto(BASE + '/#/'); await owner.locator('.people li', {hasText: 'Ada'}).locator('.person-text small').filter({hasText: /^Watching now · (\d+ min|\d+ h) this week/}).waitFor(); await shot(owner, '16d-people-week');
await owner.goto(BASE + '/#/person/ada/activity'); await owner.locator('.feed.week').waitFor(); await shot(owner, '16d-person-week');
// Earlier weeks (activity.tsx, loadEarlier; learned:D-AC-1): a sitting ten days old is not in the first week shown. On a page with
// no IntersectionObserver, only the Show earlier button brings it in; then nothing older is kept, and the page says since when.
// With the observer, scrolling to the end brings it in by itself.
sqlLocal(`INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, paused, since, updated, art, parts) SELECT id, 'ada', 'old-1', 'Old Harbour', 'Movie', 1200, 6000, 'Strand · iPad', 0, 0, 0, ${T} - 864000, '', '0-1200' FROM hubs;
  INSERT INTO sittings (hub, person, item, started, device, position, playing, paused, since, updated, parts, reached) SELECT id, 'ada', 'old-1', ${T} - 866000, 'Strand · iPad', 1200, 0, 0, 0, ${T} - 864000, '0-1200', 0 FROM hubs`);
{
  const plain = await owner.context().newPage(); plain.on('pageerror', error => errors.push(error.message)); await plain.addInitScript(() => {delete window.IntersectionObserver;});
  await plain.goto(BASE + '/#/activity'); await plain.getByText('Tiny Tales').first().waitFor(); await plain.getByRole('button', {name: 'Show earlier'}).waitFor();
  assert.equal(await plain.getByText('Old Harbour').count(), 0, 'not in the first week');
  await plain.getByRole('button', {name: 'Show earlier'}).click(); await plain.getByText('Old Harbour').first().waitFor();
  assert.match(await plain.locator('li', {hasText: 'Old Harbour'}).textContent(), /Movie · stopped at 20%/);
  await plain.getByText(/^That’s everything since \d{1,2} \w{3}\.$|^That’s everything since \w{3} \d{1,2}\.$/).waitFor(); assert.equal(await plain.getByRole('button', {name: 'Show earlier'}).count(), 0);
  await plain.close();
  await owner.goto(BASE + '/#/activity'); await owner.getByText('Tiny Tales').first().waitFor(); await owner.mouse.wheel(0, 100000);
  await owner.getByText('Old Harbour').first().waitFor(); await owner.getByText(/^That’s everything since /).waitFor();
  sqlLocal("DELETE FROM sittings WHERE item = 'old-1'; DELETE FROM plays WHERE item = 'old-1'");
}
await owner.goto(BASE + '/#/activity'); await owner.getByText('Tiny Tales').first().waitFor();
if (shots) {
  await pausedLong.scrollIntoViewIfNeeded(); await pausedLong.screenshot({path: `${shots}/real-16d-activity-longer-paused-wide.png`}); await shot(owner, '16d-activity-longer-page-wide');
  await owner.setViewportSize({width: 390, height: 844}); await owner.waitForTimeout(300); await pausedLong.scrollIntoViewIfNeeded(); await pausedLong.screenshot({path: `${shots}/real-16d-activity-longer-paused-phone.png`}); await shot(owner, '16d-activity-longer-page-phone');
  await owner.setViewportSize({width: 1280, height: 800});
}
// When each play ran is said as a span, from when it started to when its player was last heard, in this device's own time zone
// (plays made in the local database as above): on now, ended, gone quiet without saying it stopped, a tick in an app (a moment: one
// time, though its row has a start), and one from three days ago, which leads with its weekday. A start and end in the same
// minute say the end alone. One that ran past midnight says which day it began ("Yesterday", or the weekday), whenever this runs.
{
  const t0 = Math.floor(Date.now() / 1000), made = [
    // item, title, position, duration, playing, started, updated, parts
    ['w-live', 'Night Ferry', 600, 6000, 1, t0 - 600, t0, '0-600'], ['w-ended', 'Copper Coast', 1250, 1300, 0, t0 - 6000, t0 - 4800, '0-1250'], ['w-quiet', 'The Quiet Orbit', 1200, 6000, 1, t0 - 2400, t0 - 1200, '0-1200'],
    ['w-tick', 'North of Nowhere', 3000, 3000, 0, t0 - 3300, t0 - 3000, 'marked'], ['w-old', 'Letters from the Northern Sea', 3000, 6000, 0, t0 - 3 * 86400 - 3000, t0 - 3 * 86400, '0-3000']];
  sqlLocal(made.map(([item, title, position, duration, playing, started, updated, parts]) => `INSERT INTO plays (hub, person, item, title, detail, position, duration, device, playing, updated, art, parts) SELECT id, 'ada', '${item}', '${title}', 'Movie', ${position}, ${duration}, 'Strand · iPad', ${playing}, ${updated}, '', '${parts}' FROM hubs; INSERT INTO sittings (hub, person, item, started, device, position, playing, updated, parts) SELECT id, 'ada', '${item}', ${started}, 'Strand · iPad', ${position}, ${playing}, ${updated}, '${parts}' FROM hubs`).join('; '));
  await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Letters from the Northern Sea').waitFor();
  // The same times as the page says them, worked out in the page (its own locale and time zone).
  const said = Object.fromEntries(await owner.evaluate(rows => rows.map(([item, started, updated]) => {
    const clock = at => at.toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), a = new Date(started * 1000), b = new Date(updated * 1000), from = clock(a), to = clock(b);
    const weekday = at => at.toLocaleDateString(undefined, {weekday: 'long'}), midnight = at => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime(), daysAgo = at => Math.round((midnight(new Date()) - midnight(at)) / 86400000);
    const crossed = a.toDateString() !== b.toDateString(), start = crossed ? `${daysAgo(b) === 0 && daysAgo(a) === 1 ? 'Yesterday' : weekday(a)} ${from}` : from;
    return [item, {from, to, start, crossed, span: crossed ? `${start} to ${daysAgo(b) === 0 ? to : `${weekday(b)} ${to}`}` : from === to ? to : `${from} to ${to}`, apart: !crossed && from !== to, today: b.toDateString() === new Date().toDateString(), weekday: weekday(b)}];
  }), made.map(row => [row[0], row[5], row[6]])));
  const entry = title => owner.locator('ul.now li, ul.plays li', {hasText: title}), when = title => entry(title).locator('time').textContent();
  assert.equal(await owner.locator('ul.now li', {hasText: 'Night Ferry'}).locator('time').textContent(), `Since ${said['w-live'].from}`, 'on now: since when');
  assert.equal(await when('Copper Coast'), said['w-ended'].span, 'ended: from when to when'); assert.match(await entry('Copper Coast').locator('small').first().textContent(), /Movie · finished$/, 'the detail line says no time');
  assert.equal(await when('The Quiet Orbit'), !said['w-quiet'].today ? said['w-quiet'].span : said['w-quiet'].apart || said['w-quiet'].crossed ? `${said['w-quiet'].start}, last heard ${said['w-quiet'].to}` : `Last heard ${said['w-quiet'].to}`, 'gone quiet: its start, and when it was last heard');
  assert.equal(await when('North of Nowhere'), said['w-tick'].to, 'a tick is a moment: one time'); assert.match(await entry('North of Nowhere').locator('small').first().textContent(), /Movie · marked as watched$/);
  assert.equal(await when('Letters from the Northern Sea'), said['w-old'].crossed ? said['w-old'].span : `${said['w-old'].weekday}, ${said['w-old'].span}`, 'before yesterday: the weekday, then the span');
  if (said['w-ended'].apart) assert.match(await when('Copper Coast'), /^\d{1,2}:\d\d(\s?[AP]M)? to \d{1,2}:\d\d(\s?[AP]M)?$/i);
  for (const title of ['Night Ferry', 'Copper Coast', 'The Quiet Orbit', 'North of Nowhere', 'Letters from the Northern Sea']) assert.doesNotMatch(await when(title), /[–—]/, 'no dashes');
  // Where it sits: at the right of the title on a wide screen; on a phone under the device line (above the bar), so the title
  // keeps the whole width and its one line.
  const placed = title => entry(title).evaluate(item => {
    const box = part => item.querySelector(part)?.getBoundingClientRect(), time = box('time'), name = box('.title'), device = box('.on-device'), bar = box('.bar'), text = item.querySelector('.title').parentElement.getBoundingClientRect(), all = item.getBoundingClientRect(), pad = parseFloat(getComputedStyle(item).paddingRight);
    return {beside: time.left >= name.right - 1 && time.top < device.top, under: time.top >= device.bottom - 1 && Math.abs(time.left - device.left) <= 1 && (!bar || time.bottom <= bar.top + 1), whole: Math.abs(text.right - (all.right - pad)) <= 1, oneLine: name.height < 2 * parseFloat(getComputedStyle(item.querySelector('.title')).fontSize), inside: time.right <= all.right - pad + 1};
  });
  const titles = ['Night Ferry', 'Copper Coast', 'The Quiet Orbit', 'North of Nowhere', 'Letters from the Northern Sea'];
  for (const title of titles) {const got = await placed(title); assert.ok(got.beside && !got.under && got.oneLine && got.inside, `wide, ${title}: ${JSON.stringify(got)}`);}
  await shot(owner, '16e-activity-when-wide');
  // The sheet of who watched a title says the day too, in the same words.
  const who = owner.locator('dialog.sheet'), asked = async () => {await entry('Copper Coast').getByRole('button', {name: 'Copper Coast'}).click(); const text = await who.locator('time').textContent(); if (shots) await owner.screenshot({path: `${shots}/real-16e-activity-when-sheet-${owner.viewportSize().width < 600 ? 'phone' : 'wide'}.png`}); await who.getByRole('button', {name: 'Close'}).click(); return text;};
  if (!said['w-ended'].crossed) assert.match(await asked(), /^(Today|Yesterday), /); assert.ok((await asked()).endsWith(said['w-ended'].span));
  await owner.setViewportSize({width: 390, height: 844}); await owner.waitForTimeout(300);
  for (const title of titles) {const got = await placed(title); assert.ok(got.under && !got.beside && got.whole && got.oneLine && got.inside, `phone, ${title}: ${JSON.stringify(got)}`);}
  assert.ok((await asked()).endsWith(said['w-ended'].span)); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'nothing runs off the side of a phone');
  await shot(owner, '16e-activity-when-phone'); await owner.setViewportSize({width: 1280, height: 800});
  sqlLocal("DELETE FROM sittings WHERE item LIKE 'w-%'; DELETE FROM plays WHERE item LIKE 'w-%'");
  await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Tiny Tales').first().waitFor();
  // Just after midnight (forty minutes past, by the hub's own time in its answer, which is what the page goes by; the answer is
  // made up here). A play that began before midnight and went quiet after it says when it began, as "Yesterday" and the time:
  // it used to read "Last heard" and nothing else. So does one that ended after midnight. Under Yesterday, one that began the
  // night before names both weekdays, and so does one from earlier in the week. One wholly before midnight reads as ever.
  {
    const zero = new Date(); zero.setHours(0, 0, 0, 0); const m = Math.floor(zero.getTime() / 1000), MIN = 60, DAY = 86400;
    const row = (item, title, started, updated, playing) => ({person: 'ada', item, started, title, detail: 'Movie', position: 1200, duration: 6000, device: 'Strand · iPad', playing, paused: 0, since: started, updated, art: '', place: '', net: '', parts: '0-1200', pauses: 0, idle: 0});
    // What changed as two of them played, as the Worker says it (worker/sittings.ts, momentsOf; learned:D-AC-8). Midnight Ended: heard from
    // another network 3:05 in and, five seconds of the film on, on another version, the one left never having moved; the same network
    // under its longer name 12:40 in, which is no change; a smaller version at 15:00. Midnight Many: six changes of network.
    const MTN = 'MTN Nigeria Communication limited', CHANGED = [{t: 180, at: 185, net: ['Spectranet', MTN]}, {t: 200, at: 190, was: {version: '1080p · 647 MB', source: 'Comet'}, now: {version: '1080p · 12.4 GB', source: 'Library'}, on: 200, unplayed: 1},
      {t: 700, at: 760, net: [MTN, 'MTN Nigeria']}, {t: 1000, at: 900, was: {version: '1080p · 12.4 GB', source: 'Library'}, now: {version: '720p · 800 MB', source: 'Library'}, on: 800}];
    const MANY = [100, 200, 500, 700, 900, 1100].map((at, n) => ({t: at, at, net: n % 2 ? ['Starlink', 'Spectranet'] : ['Spectranet', 'Starlink']}));
    const rows = [row('m-quiet', 'Midnight Quiet', m - 20 * MIN, m + 10 * MIN, 1), {...row('m-ended', 'Midnight Ended', m - 50 * MIN, m + 5 * MIN, 0), version: '720p · 800 MB', source: 'Library', place: 'Lagos, NG', net: 'MTN Nigeria Communication limited', moments: CHANGED}, {...row('m-many', 'Midnight Many', m - 55 * MIN, m + 4 * MIN, 0), place: 'Lagos, NG', net: 'Spectranet', moments: MANY}, row('m-before', 'Before Midnight', m - 60 * MIN, m - 30 * MIN, 1),
      row('m-older', 'Night Before', m - DAY - 20 * MIN, m - DAY + 10 * MIN, 0), row('m-week', 'Nights Ago', m - 3 * DAY - 20 * MIN, m - 3 * DAY + 10 * MIN, 0)];
    const late = route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({now: m + 40 * MIN, sittings: rows, downloads: []})});
    await owner.route('**/api/activity', late); await owner.reload(); await owner.getByText('Midnight Quiet').waitFor();
    const t = await owner.evaluate(list => Object.fromEntries(list.map(([item, started, updated]) => {const clock = at => new Date(at * 1000).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), day = at => new Date(at * 1000).toLocaleDateString(undefined, {weekday: 'long'});
      return [item, {from: clock(started), to: clock(updated), fromDay: day(started), toDay: day(updated)}];})), rows.map(made => [made.item, made.started, made.updated]));
    assert.equal(await when('Midnight Quiet'), `Yesterday ${t['m-quiet'].from}, last heard ${t['m-quiet'].to}`, 'gone quiet after midnight: its start too');
    assert.equal(await when('Midnight Ended'), `Yesterday ${t['m-ended'].from} to ${t['m-ended'].to}`); assert.equal(await when('Before Midnight'), `${t['m-before'].from} to ${t['m-before'].to}`);
    assert.equal(await when('Night Before'), `${t['m-older'].fromDay} ${t['m-older'].from} to ${t['m-older'].toDay} ${t['m-older'].to}`); assert.equal(await when('Nights Ago'), `${t['m-week'].fromDay} ${t['m-week'].from} to ${t['m-week'].toDay} ${t['m-week'].to}`);
    // Where a sitting was last heard from and which version it played, behind the line's ⋯ until pressed (or, in a card, hovered); no ⋯
    // where nothing more is known. The first line is how it is now. Under it, only for a play something changed in, a line for each
    // moment it did, in the order they happened, each led by where in the title it was and saying only what differed (learned:D-AC-8):
    // two changes at one place in the title share a line; a network heard again under another form of its name is no line; a version
    // says what the hub knows of the one left and no more.
    const version = entry('Midnight Ended').getByRole('button', {name: 'Show details'}), held = entry('Midnight Ended').locator('.on-device');
    const details = line => line.locator('.device-more').evaluate(more => ({now: more.firstChild.textContent, lines: [...more.querySelectorAll('.moment')].map(one => [one.querySelector('.at').textContent, one.querySelector('.what').textContent]), read: [...more.querySelectorAll('.moment .unseen')].map(one => one.textContent)}));
    const ticks = line => line.locator('.bar .tick').evaluateAll(all => all.map(tick => [Math.round(parseFloat(tick.style.left)), tick.textContent, getComputedStyle(tick).display !== 'none']));
    assert.equal(await version.getAttribute('aria-expanded'), 'false'); assert.equal((await held.innerText()).trim(), 'Strand · iPad⋯', 'folded');
    // Its bar's dots, one where each moment was, are kept until the details unfold, so a feed of finished plays stays plain.
    assert.deepEqual(await ticks(entry('Midnight Ended')), [[3, '2', false], [15, '', false]]);
    await owner.mouse.move(0, 0); await version.click(); await owner.mouse.move(0, 0); assert.equal(await version.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await details(held), {now: 'Lagos, NG · MTN Nigeria · 720p · 800 MB · Library', lines: [['3:05', 'Spectranet → MTN Nigeria · Comet → Library, before the Comet one played'], ['15:00', '1080p → 720p, after 13 min on the 1080p']],
      read: ['At 3:05: Spectranet to MTN Nigeria · Comet to Library, before the Comet one played', 'At 15:00: 1080p to 720p, after 13 min on the 1080p']});
    assert.deepEqual(await ticks(entry('Midnight Ended')), [[3, '2', true], [15, '', true]], 'unfolded: a dot under the bar where each moment was, two changes in the first');
    // Below the bar, clear of it, so the mark stays the one place that says where it is now.
    assert.ok(await entry('Midnight Ended').locator('.bar').evaluate(bar => [...bar.querySelectorAll('.tick')].every(tick => tick.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom)));
    // The card says the same, on a pointer's hover, with nothing moved.
    await version.click(); await owner.mouse.move(0, 0); assert.deepEqual(await held.locator('.device-peek .moment .what').allTextContents(), ['Spectranet → MTN Nigeria · Comet → Library, before the Comet one played', '1080p → 720p, after 13 min on the 1080p']);
    // Many moments: the first, how many more, and the last two. Two dots closer than a dot is wide are one, with how many.
    {
      const many = entry('Midnight Many'); await many.getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0);
      assert.deepEqual(await details(many.locator('.on-device')), {now: 'Lagos, NG · Spectranet', lines: [['1:40', 'Spectranet → Starlink'], ['', 'and 3 more'], ['15:00', 'Spectranet → Starlink'], ['18:20', 'Starlink → Spectranet']],
        read: ['At 1:40: Spectranet to Starlink', 'and 3 more', 'At 15:00: Spectranet to Starlink', 'At 18:20: Starlink to Spectranet']});
      assert.deepEqual(await ticks(many), [[2, '2', true], [8, '', true], [12, '', true], [15, '', true], [18, '', true]]);
      if (shots) await owner.screenshot({path: `${shots}/activity-moments.png`});
      await many.getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0);
    }
    await version.click(); await owner.mouse.move(0, 0); assert.equal(await entry('Midnight Quiet').getByRole('button', {name: 'Show details'}).count(), 0); assert.equal(await entry('Midnight Quiet').locator('.on-device').textContent(), 'Strand · iPad');
    const under = async title => owner.locator('main h2.sub', {hasText: /^(Today|Yesterday|Earlier this week)$/}).evaluateAll((heads, name) => heads.find(head => [...(head.nextElementSibling?.querySelectorAll('.title') ?? [])].some(node => node.textContent === name))?.textContent, title);
    assert.deepEqual([await under('Midnight Quiet'), await under('Midnight Ended'), await under('Before Midnight'), await under('Night Before'), await under('Nights Ago')], ['Today', 'Today', 'Yesterday', 'Yesterday', 'Earlier this week']);
    // The sheet of who watched it says the same, with no second day word in front.
    await entry('Midnight Ended').getByRole('button', {name: 'Midnight Ended'}).click(); assert.equal(await owner.locator('dialog.sheet time').textContent(), `Yesterday ${t['m-ended'].from} to ${t['m-ended'].to}`); await owner.locator('dialog.sheet').getByRole('button', {name: 'Close'}).click();
    if (shots) await owner.screenshot({path: `${shots}/batch8-activity-after-midnight.png`});
    await owner.unroute('**/api/activity', late); await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Tiny Tales').first().waitFor();
  }
  // Under Watching now the dots show at once, as that is where someone looks while something is going wrong; the line's ⋯ says what
  // each was (learned:D-AC-8). A play nothing changed in has none.
  {
    const now = Math.floor(Date.now() / 1000), row = (item, title, extra = {}) => ({person: 'ada', item, started: now - 1500, title, detail: 'Movie', position: 1200, duration: 6000, device: 'Strand · iPad', playing: 1, paused: 0, since: now - 1500, updated: now - 20, art: '', place: 'Lagos, NG', net: 'Starlink', parts: '0-1200', pauses: 0, idle: 0, ...extra});
    const stub = route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({now, sittings: [row('n-moved', 'Moved Mid Play', {moments: [{t: 600, at: 600, net: ['Spectranet', 'Starlink'], place: ['Ikeja, NG', 'Lagos, NG']}]}), row('n-same', 'Nothing Changed', {device: 'Odin · TV'})], downloads: []})});
    await owner.route('**/api/activity', stub); await owner.reload(); const moved = owner.locator('ul.now li', {hasText: 'Moved Mid Play'}); await moved.waitFor();
    assert.deepEqual(await moved.locator('.bar .tick').evaluateAll(all => all.map(tick => [Math.round(parseFloat(tick.style.left)), tick.textContent, getComputedStyle(tick).display !== 'none'])), [[10, '2', true]]);
    assert.equal(await owner.locator('ul.now li', {hasText: 'Nothing Changed'}).locator('.bar .tick').count(), 0);
    await moved.getByRole('button', {name: 'Show details'}).click(); await owner.mouse.move(0, 0);
    assert.deepEqual(await moved.locator('.device-more .moment .what').allTextContents(), ['Spectranet → Starlink · Ikeja, NG → Lagos, NG']); assert.equal(await owner.locator('ul.now li', {hasText: 'Nothing Changed'}).locator('.moment').count(), 0);
    if (shots) await owner.screenshot({path: `${shots}/activity-moments-now.png`});
    await owner.unroute('**/api/activity', stub); await owner.reload(); await owner.mouse.move(0, 0); await owner.getByText('Tiny Tales').first().waitFor();
  }
  // A player left paused stays under Watching now, "paused for 4 h", while it was heard in the last 45 minutes: one on a sleeping
  // Mac reports as it wakes, every 16 or 17 minutes, and a missed wake is 33. Then it is under its day, with when it was last
  // heard. Once she plays something else, those the Worker says she has moved on from (`moved`: worker/api.ts, movedOn;
  // learned:D-ON-1) are not on now: here, all three paused, as she began a film since each was last heard. People says the same.
  {
    const now = Math.floor(Date.now() / 1000), row = (item, title, device, updated, extra = {}) => ({person: 'ada', item, started: now - 5 * 3600, title, detail: 'Movie', position: 1200, duration: 6000, device, playing: 1, paused: 1, since: now - 4 * 3600, updated, art: '', place: '', net: '', parts: '0-1200', pauses: 0, idle: 0, ...extra});
    const woke = row('p-woke', 'Woke Twenty Ago', 'Strand · Mac', now - 1200), missed = row('p-missed', 'Missed A Wake', 'Strand · iPad', now - 2040), gone = row('p-gone', 'Fifty Minutes Gone', 'Infuse · TV', now - 3000);
    const left = row('p-left', 'Moved On From', 'Odin · TV', now - 600), next = row('p-next', 'Begun Since', 'Odin · TV', now - 30, {started: now - 300, paused: 0, since: now - 300});
    let rows = [woke, missed, gone];
    const stub = route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({now, sittings: rows, downloads: [], last: {ada: now - 3000}})});
    await owner.route('**/api/activity', stub); await owner.reload(); await owner.getByText('Fifty Minutes Gone').waitFor();
    assert.deepEqual((await owner.locator('ul.now li .title').allTextContents()).sort(), ['Missed A Wake', 'Woke Twenty Ago']);
    // Two of hers at once, each line with its own device and nothing more: no count of her screens (learned:D-AC-5).
    assert.deepEqual((await owner.locator('ul.now li .on-device').allTextContents()).filter(line => /screens/.test(line)), []);
    assert.match(await entry('Woke Twenty Ago').locator('small').first().textContent(), /Movie · paused for 4 h$/); assert.match(await entry('Missed A Wake').locator('small').first().textContent(), /Movie · paused for 4 h$/);
    assert.match(await when('Fifty Minutes Gone'), /, last heard \d/); assert.match(await entry('Fifty Minutes Gone').locator('small').first().textContent(), /paused since/);
    for (const size of SIZES) await looked(owner, '4-activity-paused', ...size);
    rows = [...[woke, missed, gone, left].map(row => ({...row, moved: 1})), next]; await owner.reload(); await owner.getByText('Moved On From').first().waitFor();
    assert.deepEqual(await owner.locator('ul.now li .title').allTextContents(), ['Begun Since']);
    // (The line is left blank until the page has the activity answer, which comes after People is drawn: it is waited for, never
    // read blank. Fifty minutes before is yesterday in a day's first fifty minutes, by the answer's own time.)
    const lately = async () => {await owner.goto(BASE + '/#/'); await owner.reload(); return (await owner.locator('ul.people li', {hasText: 'Ada'}).locator('small').filter({hasText: /\S/}).innerText()).split(' · ')[0];};
    const day = await owner.evaluate(([at, of]) => new Date(at * 1000).toDateString() === new Date(of * 1000).toDateString() ? 'today' : 'yesterday', [now - 3000, now]);
    rows = [woke, missed, gone]; assert.equal(await lately(), 'Paused for 4 h'); rows = [gone]; assert.equal(await lately(), `Watched ${day}`);
    await owner.unroute('**/api/activity', stub); await owner.goto(BASE + '/#/activity'); await owner.reload(); await owner.getByText('Tiny Tales').first().waitFor();
  }
  // While something shown is playing, the page reads its feed again every minute, quietly (owner, 14 Dec: Watching now went stale;
  // learned:D-AC-4): the line moves on without a reload and an open sheet stays open; never while the page is hidden, at once when it
  // is seen again, and no more once only a paused player is left. (A page of its own, on a clock the test moves on.)
  {
    const watch = await owner.context().newPage(), reads = []; watch.on('pageerror', error => errors.push(error.message));
    await watch.clock.install();
    let at = Math.floor(Date.now() / 1000), detail = 'Season 1 · Episode 1', paused = 0;
    const answer = () => ({now: at, sittings: [{person: 'ada', item: 'live-1', started: at - 900, title: 'Moving Along', detail, position: 600, duration: 6000, device: 'Odin · TV', playing: 1, paused, since: paused ? at - 30 : 0, updated: at - 5, art: '', place: '', net: '', parts: '0-600', pauses: 0, idle: 0}], downloads: [], last: {ada: at - 5}});
    await watch.route('**/api/activity', route => {reads.push(1); return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(answer())});});
    const line = text => watch.locator('ul.now li', {hasText: 'Moving Along'}).filter({hasText: text}).waitFor(), on = () => watch.evaluate(() => {delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange'));});
    await watch.goto(BASE + '/#/activity'); await line('Episode 1'); await watch.waitForLoadState('networkidle');
    await watch.locator('ul.now li').getByRole('button', {name: 'Moving Along'}).click(); await watch.locator('dialog.sheet').waitFor();
    let was = reads.length; at += 60; detail = 'Season 1 · Episode 2'; await watch.clock.fastForward(61_000); await line('Episode 2');
    assert.equal(reads.length, was + 1, 'read again after a minute'); assert.equal(await watch.locator('dialog.sheet').count(), 1, 'the open sheet stays open');
    await watch.locator('dialog.sheet').getByRole('button', {name: 'Close'}).click();
    await watch.evaluate(() => Object.defineProperty(document, 'visibilityState', {configurable: true, get: () => 'hidden'}));
    was = reads.length; at += 60; detail = 'Season 1 · Episode 3'; await watch.clock.fastForward(61_000); await watch.waitForTimeout(800);
    assert.equal(reads.length, was, 'nothing read while the page is hidden');
    await on(); await line('Episode 3'); assert.equal(reads.length, was + 1, 'read at once when seen again');
    paused = 1; at += 60; await watch.clock.fastForward(61_000); await watch.waitForFunction(() => /paused/.test(document.querySelector('ul.now li small')?.textContent ?? ''));
    was = reads.length; at += 120; await watch.clock.fastForward(61_000); await watch.clock.fastForward(61_000); await watch.waitForTimeout(800);
    assert.equal(reads.length, was, 'nothing read once only a paused player is left'); await watch.close();
  }
}
await credit(owner, true); assert.equal(await owner.getByText('Test build').count(), 0, 'no test-build banner');
await owner.goto(BASE + '/#/hub/status'); await owner.getByRole('heading', {name: 'Background work'}).waitFor(); await shot(owner, '16c-health-wide');
// Hub's tabs: Status holds how it stands (Needs a look, Today with the daily budget, Servers, Background work, Notifications, Refresh
// address: learned:D-ST-1); General the hub's own settings.
assert.deepEqual(await owner.locator('nav.tabs a').allTextContents(), ['Home', 'Playback', 'Sources', 'Status', 'General']);
// (Status was called Health until 9 Dec: the old address opens it still.)
await owner.goto(BASE + '/#/hub/health'); await owner.getByRole('heading', {name: 'Background work'}).waitFor(); assert.equal(await owner.locator('nav.tabs a[aria-current="page"]').innerText(), 'Status');
assert.deepEqual(await owner.locator('main h2').allTextContents(), ['Today', 'Servers', 'Background work', 'Notifications', 'Refresh address']);
if (shots) {for (const [w, h] of [[1280, 900], [390, 844]]) {await owner.setViewportSize({width: w, height: h}); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/tier-health-${w}.png`, fullPage: true}); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);} await owner.setViewportSize({width: 1280, height: 900});}
await owner.goto(BASE + '/#/hub/general'); await owner.getByRole('heading', {name: 'Backup', level: 2}).waitFor(); await shot(owner, '16c-general-wide');
assert.deepEqual(await owner.locator('main h2').allTextContents(), ['Name', 'Avatar packs', 'Sleeve', 'Backup', 'Advanced']);
// The server name: AIOHub until it is changed, then "Changed · reset" beside it, which stores it empty again, as a hub starts.
{
  const field = owner.getByLabel('Server name'), reset = owner.getByRole('button', {name: 'Reset Server name to default'});
  assert.deepEqual([await field.inputValue(), await reset.count()], ['AIOHub', 0], 'the default name: nothing to reset');
  await field.fill('Our place'); await field.press('Enter'); await toast(owner).filter({hasText: 'Saved. Apps show it the next time they connect.'}).waitFor(); await reset.waitFor();
  for (let tries = 0; (await stateOf(owner)).serverName !== 'Our place'; tries++) {assert.ok(tries < 100, 'saved as Our place'); await owner.waitForTimeout(100);}
  await reset.click(); await toast(owner).filter({hasText: 'Back to the default'}).waitFor(); await reset.waitFor({state: 'detached'});
  await owner.waitForFunction(() => document.querySelector('input[aria-label="Server name"]').value === 'AIOHub');
  for (let tries = 0; (await stateOf(owner)).serverName !== ''; tries++) {assert.ok(tries < 100, 'stored empty again'); await owner.waitForTimeout(100);}
}
// The sleeve (learned:D-TV-3, D-TV-7): AIO Sleeve's switch, on with its version named and its page linked, until it is changed; off saves at once,
// as the app's own look, and shows the address field, where nothing is saved until an address has been fetched; the reset beside the
// heading goes back to AIO Sleeve.
{
  const section = owner.locator('section.sleeve'), reset = section.getByRole('button', {name: 'Reset Sleeve to default'}), aio = section.getByRole('switch', {name: 'AIO Sleeve', exact: true});
  const look = async () => (await stateOf(owner)).sleeve;
  assert.equal(await aio.getAttribute('aria-checked'), 'true'); await section.getByText(/^v\d+\.\d+\.\d+\S* · Tailored to your screen\./).waitFor(); assert.equal(await reset.count(), 0);
  assert.equal(await section.getByRole('link', {name: 'See AIO Sleeve, on its own page'}).getAttribute('href'), 'https://aio-sleeve.miraclx.workers.dev'); assert.equal(await section.getByLabel('Sleeve address').count(), 0);
  await aio.click(); await toast(owner).filter({hasText: 'The sleeve is off'}).waitFor(); await reset.waitFor();
  for (let tries = 0; !(await look()).off; tries++) {assert.ok(tries < 100, 'saved as off'); await owner.waitForTimeout(100);}
  await section.getByLabel('Sleeve address').waitFor(); await section.getByText('A sleeve of your own', {exact: true}).waitFor(); assert.equal(await section.getByRole('link', {name: 'sleeve.json'}).getAttribute('href'), 'https://aio-sleeve.miraclx.workers.dev/#make-your-own'); assert.equal(await section.getByLabel('Sleeve address').getAttribute('placeholder'), 'https://example.com/sleeve.json');
  // (Nothing in the section says what a sleeve sets: its own page does.)
  assert.doesNotMatch(await section.innerText(), /subtitle|banner|poster/i); assert.equal(await section.getByRole('button', {name: 'Remove'}).count(), 0, 'nothing to remove before an address is fetched');
  await reset.click(); await toast(owner).filter({hasText: 'the default'}).waitFor(); await reset.waitFor({state: 'detached'});
  for (let tries = 0; (await look()).off; tries++) {assert.ok(tries < 100, 'back to AIO Sleeve'); await owner.waitForTimeout(100);}
  assert.equal(await aio.getAttribute('aria-checked'), 'true'); await section.getByLabel('Sleeve address').waitFor({state: 'detached'});
}
// Avatar packs (learned:D-PX-2, D-PX-3): each source named as the Picture sheet names it, by its manifest's own name, else its host (no
// name of its own for the default gallery); reordered by the grip, as every list on the site is (here from the keyboard), with no up or
// down buttons; Remove; and back to the default list by the reset beside the heading, there only while the list differs from it.
{
  const GALLERY = 'https://aio-avatars.miraclx.workers.dev/packs.json', manifest = name => JSON.stringify({...(name ? {name} : {}), packs: [{id: `pack-${name}`, name: 'A pack', items: [{name: 'One', url: 'https://example.test/one.png'}]}]});
  const reads = url => url.pathname === '/api/avatars', answer = route => {const url = new URL(route.request().url()).searchParams.get('url') ?? '';
    return route.fulfill({status: 200, contentType: 'application/json', body: manifest(url === GALLERY ? 'AIO Avatars' : url.includes('faces') ? 'Friendly Faces' : '')});};
  await owner.route(reads, answer); await owner.reload();
  const section = owner.locator('section.avatar-packs'), names = () => section.locator('.avatar-sources li h3').allTextContents(), reset = section.getByRole('button', {name: 'Reset Avatar packs to default'});
  const saved = async want => {for (let tries = 0; JSON.stringify((await stateOf(owner)).avatarSources) !== JSON.stringify(want); tries++) {assert.ok(tries < 100, `saved as ${want.join(', ')}`); await owner.waitForTimeout(100);}};
  await section.locator('.avatar-sources h3').filter({hasText: /^AIO Avatars$/}).waitFor(); assert.deepEqual([await reset.count(), await section.locator('.grip').count()], [0, 0], 'the default list: no reset, nothing to order');
  for (const [address, said] of [['https://faces.example.org/packs.json', 'Added Friendly Faces: 1 pack.'], ['https://plain.example.net/packs.json', 'Added plain.example.net: 1 pack.']]) {
    await section.getByRole('button', {name: '+ Add a pack source', exact: true}).click(); const form = section.getByRole('form', {name: 'Add a pack source'});
    await form.getByLabel('Avatar source address').fill(address); await form.getByRole('button', {name: 'Add', exact: true}).click(); await toast(owner).filter({hasText: said}).waitFor(); await form.waitFor({state: 'detached'});
  }
  // One already on the list is said in the form, which stays open; Escape closes it.
  {
    await section.getByRole('button', {name: '+ Add a pack source', exact: true}).click(); const form = section.getByRole('form', {name: 'Add a pack source'});
    await form.getByLabel('Avatar source address').fill('https://faces.example.org/packs.json'); await form.getByRole('button', {name: 'Add', exact: true}).click();
    await form.getByRole('alert').filter({hasText: 'That source is already on the list.'}).waitFor(); await owner.keyboard.press('Escape'); await form.waitFor({state: 'detached'});
    await focusOn(owner, '+ Add a pack source', 'focus back on the button');
  }
  assert.deepEqual(await names(), ['AIO Avatars', 'Friendly Faces', 'plain.example.net']); await reset.waitFor();
  assert.deepEqual([await section.locator('.grip').count(), await section.getByRole('button', {name: /(up|down)$/}).count()], [3, 0], 'a grip each, no up or down');
  await section.getByRole('button', {name: 'Move plain.example.net', exact: true}).focus(); await owner.keyboard.press('Space'); await owner.waitForTimeout(200); await owner.keyboard.press('ArrowUp'); await owner.waitForTimeout(200); await owner.keyboard.press('Space');
  // (Once the drop has played out: while it does, the one moved is drawn twice, where it was taken from and where it goes.)
  await toast(owner).filter({hasText: 'Order saved'}).waitFor(); await owner.waitForFunction(() => document.querySelectorAll('section.avatar-packs .avatar-sources li').length === 3);
  assert.deepEqual(await names(), ['AIO Avatars', 'plain.example.net', 'Friendly Faces']);
  await saved([GALLERY, 'https://plain.example.net/packs.json', 'https://faces.example.org/packs.json']);
  await quietShot(owner, section, 'real-avatar-sources');
  await section.getByRole('button', {name: 'Remove Friendly Faces', exact: true}).click(); await toast(owner).filter({hasText: 'Friendly Faces removed.'}).waitFor(); assert.deepEqual(await names(), ['AIO Avatars', 'plain.example.net']);
  await reset.click(); await toast(owner).filter({hasText: 'Back to the default'}).waitFor(); assert.deepEqual(await names(), ['AIO Avatars']); await reset.waitFor({state: 'detached'});
  await saved([GALLERY]); await owner.unroute(reads, answer);
}
await owner.goto(BASE + '/#/hub/status'); await owner.getByRole('heading', {name: 'Background work'}).waitFor();
// The Servers block: a list for each side, the first in use (the site's usual server here, as the hub names none), with how it is doing,
// from the app calls that passed through (worker/servers.ts; spans put in directly here). Each other row says how ready it is. As Home's
// rows: the grip is the one way to reorder (a pointer, a finger, or the keyboard), and a row opens on a tap, with Remove at its foot. A new
// top is, for Home, asked first; for Streams done at once. Added from the tracker's public list for that side, or by address. No Check now:
// what the hub's own checks found is on each row. Notifications and the refresh address are cards of their own beneath.
// (The refresh address's card, on Status, opened to its fields: Set up, or Change once there is one.)
const openServer = async page => {const card = page.locator('section.refresh'); await card.locator('.status-line').waitFor(); const open = card.getByRole('button', {name: /^(Set up|Change)$/}); if (await open.count()) await open.click(); await card.locator('.server-field').first().scrollIntoViewIfNeeded();};
const serverRows = (page, side) => page.locator(`.server-list.${side} .server-order > li`), statusOf = (page, side, n) => serverRows(page, side).nth(n).locator('.status-line').innerText();
const opened = async (page, side, n) => {await serverRows(page, side).nth(n).getByRole('button', {name: /^About /}).click(); const sheet = page.locator('dialog.sheet[open]'); await sheet.locator('.server-facts').waitFor(); return sheet;};
{
  const card = owner.locator('section.servers'), rows = side => serverRows(owner, side), state = (side, n = 0) => statusOf(owner, side, n);
  const snap = async name => {if (shots) {await owner.locator('.toast').first().waitFor({state: 'detached', timeout: 8000}).catch(() => {}); await card.screenshot({path: `${shots}/${name}.png`});}};
  const shownHub = async () => (await (await owner.request.get(BASE + '/api/state')).json()).hub;
  await rows('home').first().locator('strong').getByText('127.0.0.1', {exact: true}).waitFor(); await rows('streams').first().locator('strong').getByText('127.0.0.1', {exact: true}).waitFor();
  sqlLocal('DELETE FROM server_trouble'); await owner.reload(); await rows('streams').first().waitFor();
  assert.deepEqual([await state('home'), await state('streams')], ['In use · Working', 'In use · Working']); assert.equal(await card.locator('input').count(), 0, 'no field until one is added');
  assert.equal(await rows('home').first().getAttribute('class'), 'first'); assert.equal(await owner.locator('section.refresh').count(), 1, 'the refresh address is on Status, last');
  let text = await card.textContent(); assert.ok(text.includes('Your hub stands on two outside services, each with a list.') && text.includes('Your keys are kept on 127.0.0.1.') && !/—|cloudflare|IN USE/.test(text), text);
  await snap('real-16d-servers-card');
  // Trouble going on now: since when and how much of it, on the row and on top of People. It is the server's, nobody's here.
  const minute = Math.floor(Date.now() / 60_000) * 60, at = s => owner.evaluate(ms => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), s * 1000);
  sqlLocal(`INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) SELECT id, 'aiometadata', ${minute - 1200}, ${minute}, 100, 300, 2 FROM hubs`);
  // (One bad minute alone says nothing, of either server.)
  sqlLocal(`INSERT INTO server_trouble (hub, server, started, ended, failed, total, minutes) SELECT id, 'aiostreams', ${minute - 60}, ${minute}, 12, 12, 1 FROM hubs`);
  await owner.reload(); await rows('home').first().getByText(`Having trouble since ${await at(minute - 1200)}: 1 in 3 app calls failing`, {exact: false}).waitFor(); assert.equal(await state('streams'), 'In use · Working'); await snap('real-16d-servers-trouble');
  // What stood in meanwhile (kept copies): titles opened lately, then Homes too, then nothing again.
  const kept = (stood, opened) => sqlLocal(`INSERT INTO kept_people (hub, person, stood, opened) SELECT id, '', ${stood}, ${opened} FROM hubs WHERE true ON CONFLICT (hub, person) DO UPDATE SET stood = excluded.stood, opened = excluded.opened`);
  for (const [stood, opened, says] of [[0, minute - 600, '. Titles opened lately show their last good copy'], [minute - 300, minute - 600, '. Homes and titles opened lately show their last good copy'], [minute - 300, 0, '. Homes show their last good copy'], [0, minute - 7200, '']]) {
    kept(stood, opened); await owner.reload(); await rows('home').first().waitFor(); assert.equal(await state('home'), `In use · Having trouble since ${await at(minute - 1200)}: 1 in 3 app calls failing${says}`);
  }
  kept(0, 0);
  const line = `AIOMetadata’s server has been having trouble since ${await at(minute - 1200)}.`;
  // (Needs a look is read once the activity answer is in, so a paused player would count too; what it says, if anything, is shown.)
  await owner.goto(BASE + '/#/'); await owner.locator('.server-trouble').getByText(line, {exact: true}).waitFor(); await owner.locator('ul.people li', {hasText: 'Ada'}).locator('small').filter({hasText: /\S/}).waitFor(); assert.deepEqual(await owner.locator('.card.needs').allTextContents(), [], 'nobody here can do anything about it'); for (const size of SIZES) await looked(owner, '16d-people-server-trouble', ...size); await owner.goto(BASE + '/#/hub/status'); await rows('streams').first().waitFor();
  // Over: when it was, for the rest of the day, and nothing on People. (Times said on the page's own clock, held at noon of a day.)
  const noon = await owner.evaluate(() => {const day = new Date(); day.setHours(12, 0, 0, 0); return day.getTime() / 1000;});
  sqlLocal(`UPDATE server_trouble SET started = ${noon - 7200}, ended = ${noon - 3600}`);
  const held = await owner.context().newPage(); await held.setViewportSize({width: 1280, height: 900}); await held.clock.setFixedTime(noon * 1000); await held.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); body.hub.trouble = [{server: 'aiometadata', since: noon - 7200, until: noon - 3600, failed: 100, total: 300}]; await route.fulfill({response: got, json: body});});
  await held.goto(BASE + '/#/hub/status'); const [from, to] = [await at(noon - 7200), await at(noon - 3600)], short = from.replace(/\s*[ap]m$/i, '');
  await serverRows(held, 'home').first().waitFor(); assert.equal(await statusOf(held, 'home', 0), `In use · Had trouble ${/am$/i.test(from) === /am$/i.test(to) ? short : from}–${to}`);
  if (shots) await held.locator('section.servers').screenshot({path: `${shots}/real-16d-servers-had-trouble.png`});
  await held.goto(BASE + '/#/'); await held.locator('ul.people li').first().waitFor(); assert.equal(await held.getByText('having trouble', {exact: false}).count(), 0); await held.close();
  // Ten minutes after its last bad minute it stops being said, on a page left open too.
  const left = await owner.context().newPage(); left.on('pageerror', error => errors.push(error.message)); await left.clock.install({time: noon * 1000}); await left.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); body.hub.trouble = [{server: 'aiometadata', since: noon - 1200, until: noon - 540, failed: 100, total: 300}]; await route.fulfill({response: got, json: body});});
  await left.goto(BASE + '/#/'); await left.getByText('has been having trouble since', {exact: false}).waitFor(); await left.clock.fastForward(91_000); await left.getByText('has been having trouble since', {exact: false}).waitFor({state: 'detached'}); await left.close(); sqlLocal('DELETE FROM server_trouble');
  // A row has nothing on it but its grip, its host and status, and a ›: pressed, it opens. The one in use can't be removed, and says so.
  await owner.reload(); await rows('home').first().locator('.grip').waitFor(); assert.equal(await rows('home').first().getByRole('button').count(), 2, 'the grip and the row itself');
  let sheet = await opened(owner, 'home', 0); text = await sheet.textContent();
  assert.ok(text.includes(`Address${UP}`) && text.includes('StatusIn use · Working') && text.includes('This one is in use, so it can’t be removed. Move another to the top first.') && !/—|cloudflare/i.test(text), text);
  assert.equal(await sheet.getByRole('button', {name: 'Remove'}).count(), 0);
  // Named from its sheet, saved as the field is left (as a circle's name is): the name over its address on the row, the sheet and the keys
  // line named by it (the one stand-in is both lists' server in use, so both say it); cleared, the address again, said once.
  const nameField = sheet.getByLabel('Name of this server'); assert.equal(await nameField.inputValue(), ''); assert.equal(await nameField.getAttribute('placeholder'), '127.0.0.1');
  await sheet.getByText('Leave empty to show the address.', {exact: true}).waitFor();
  await nameField.fill('Harbor'); await nameField.press('Enter'); await toast(owner).filter({hasText: 'Renamed'}).waitFor(); await sheet.getByRole('heading', {name: 'Harbor', exact: true}).waitFor();
  await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'});
  await rows('home').first().locator('strong').getByText('Harbor', {exact: true}).waitFor(); assert.deepEqual([await state('home'), await state('streams')], ['127.0.0.1 · In use · Working', '127.0.0.1 · In use · Working']);
  assert.equal(await card.locator('.keys-line').textContent(), 'Your keys are kept on Harbor.'); assert.deepEqual((await shownHub()).hostNames, {[new URL(UP).host]: 'Harbor'});
  sheet = await opened(owner, 'home', 0); assert.equal(await sheet.getByLabel('Name of this server').inputValue(), 'Harbor');
  await sheet.getByLabel('Name of this server').fill(''); await sheet.getByLabel('Name of this server').press('Enter'); await toast(owner).filter({hasText: 'Back to the address'}).waitFor();
  await sheet.getByRole('heading', {name: '127.0.0.1', exact: true}).waitFor(); await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'});
  assert.equal(await state('home'), 'In use · Working'); assert.equal((await shownHub()).hostNames, undefined);
  // The Streams list: each added is checked first, then says it is getting ready until the hub's setup is made there (worker/native.ts,
  // ready). Add a server offers the tracker's public AIOStreams servers.
  const add = async (side, address) => {
    // (The shared add, opened in place: learned:D-UI-6. It may be open still, after a refusal.)
    const list = card.locator(`.server-list.${side}`), sheet = list.getByRole('form', {name: 'Add a server'});
    if (!await sheet.count()) await list.getByRole('button', {name: '+ Add a server', exact: true}).click();
    await sheet.getByLabel(side === 'home' ? 'Address of a Home server to add' : 'Address of a Stream server to add').fill(address); await sheet.getByRole('button', {name: 'Check and add'}).click(); return sheet;
  };
  const [one, two] = backups;
  // A refusal is said in the form, which stays open, even as focus leaves it (something is typed in it); Escape closes it and gives the
  // button back its focus.
  sheet = await add('streams', UP); await sheet.getByRole('alert').filter({hasText: 'That one is in use already.'}).waitFor();
  assert.deepEqual((await sheet.locator('.public-servers li').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim()), ['Three streams-three.example · 100% up']);
  await card.locator('h2, h3').first().click(); await owner.waitForTimeout(100); assert.equal(await sheet.count(), 1, 'typed in: it stays open');
  await sheet.getByLabel('Address of a Stream server to add').press('Escape');
  await sheet.waitFor({state: 'detached'}); await focusOn(owner, '+ Add a server', 'focus back on the button');
  sheet = await add('streams', one); await toast(owner).filter({hasText: 'Added to the end of the list.'}).waitFor(); await sheet.waitFor({state: 'detached'});
  await rows('streams').nth(1).waitFor(); assert.equal(await state('streams', 1), 'Backup · Getting ready (1 source not offered there)');
  // Made ready there (as the cron does): it says so, with what it does not offer; Background work has a row for it.
  sqlLocal("DELETE FROM rows_cache WHERE kind = 'streams-behind'"); await owner.reload(); await rows('streams').nth(1).waitFor(); assert.equal(await state('streams', 1), 'Backup · Ready (1 source not offered there)');
  await openWork(); await job('Keeping streams ready').getByText('Keeps the stream setup on the backup the same as the one in use, so it can answer when that one fails.', {exact: true}).waitFor(); await job('Keeping streams ready').getByText('after a change', {exact: true}).waitFor();
  await snap('real-16d-servers-also');
  // A second, moved up above the first from its menu, then taken off; the state holds the order the card shows.
  await add('streams', two); await toast(owner).filter({hasText: 'Added to the end of the list.'}).waitFor();
  const order = async () => (await shownHub()).streamsAlso.map(item => item.url);
  await rows('streams').nth(2).waitFor(); assert.deepEqual(await order(), [one, two]);
  // From the keyboard, as any of the site's lists: the grip picked up with Space, moved with the arrows, put down with Space.
  const keyed = async (side, n, key) => {await rows(side).nth(n).locator('.grip').focus(); await owner.keyboard.press('Space'); await owner.waitForTimeout(200); await owner.keyboard.press(key); await owner.waitForTimeout(200); await owner.keyboard.press('Space');};
  await keyed('streams', 2, 'ArrowUp'); await toast(owner).filter({hasText: 'Order saved'}).waitFor(); assert.deepEqual(await order(), [two, one]);
  // Opened, a listed one says what it is and how it stands, and Remove at its foot takes it off.
  sheet = await opened(owner, 'streams', 2); text = await sheet.textContent();
  assert.ok(text.includes('StatusStanding by') && text.includes('Sources3 of 4 sources (Meteor isn’t offered)'), text);
  // Remove asks first, saying what goes; then the server leaves the list.
  await sheet.getByRole('button', {name: 'Remove'}).click(); let asking = owner.getByRole('dialog', {name: /^Remove 127\.0\.0\.1(:\d+)?\?$/});
  assert.equal(await asking.locator('.sheet-lead').textContent(), 'The hub’s setup there is removed, and it stops standing by.');
  await asking.getByRole('button', {name: 'Remove'}).click(); await toast(owner).filter({hasText: 'is leaving the list'}).waitFor(); assert.deepEqual(await order(), [two]);
  // Dragged by its grip, the same: the second back above the first is the order asked; dragged to the top, it is the one in use at once
  // (nothing moves for Streams: each title's versions are asked of it first), said, and the one it was on stands by first.
  // (The pointer follows the list as the page scrolls under it: with the top row near the top of the window, the drag scrolls the page by
  // itself (dnd-kit's AutoScroller, as it should for a person), and a pointer left where it was planned ended above the top row, so nothing
  // was asked. Whether the page sat scrolled there depended on what ran before.)
  const drag = async (side, from, to) => {
    await owner.waitForTimeout(400); const list = owner.locator(`.server-list.${side} .server-order`), top = async () => (await list.boundingBox()).y;
    const grip = rows(side).nth(from).locator('.grip'), target = await rows(side).nth(to).boundingBox(), box = await grip.boundingBox(), was = await top();
    await owner.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await owner.mouse.down();
    const y = target.y + (to < from ? 4 : target.height - 4);
    for (let n = 1; n <= 12; n++) {const moved = await top() - was; await owner.mouse.move(box.x + box.width / 2, moved + box.y + box.height / 2 + (y - box.y - box.height / 2) * n / 12); await owner.waitForTimeout(30);}
    await owner.mouse.up();
  };
  await add('streams', one); await toast(owner).filter({hasText: 'Added to the end of the list.'}).waitFor(); await rows('streams').nth(2).waitFor(); assert.deepEqual(await order(), [two, one]);
  await drag('streams', 2, 1); await toast(owner).filter({hasText: 'Order saved'}).waitFor(); assert.deepEqual(await order(), [one, two]);
  await drag('streams', 2, 1); await toast(owner).filter({hasText: 'Order saved'}).waitFor(); assert.deepEqual(await order(), [two, one]);
  await drag('streams', 1, 0); await toast(owner).filter({hasText: /is in use now$/}).waitFor(); assert.equal(await owner.getByRole('dialog').count(), 0, 'nothing asked');
  let now = await shownHub(); assert.equal(now.hostUrl, two); assert.deepEqual(now.streamsAlso.map(item => item.url), [UP, one]); await rows('streams').nth(2).waitFor(); assert.equal(await state('streams'), 'In use · Working');
  sheet = await opened(owner, 'streams', 2); await sheet.getByRole('button', {name: 'Remove'}).click(); await owner.getByRole('dialog', {name: /^Remove /}).getByRole('button', {name: 'Remove'}).click(); await toast(owner).filter({hasText: 'is leaving the list'}).waitFor(); assert.deepEqual(await order(), [UP]);
  // From the keyboard to the top: the same as the drag.
  sqlLocal("UPDATE hubs SET data = json_set(json_set(data, '$.hostUrl', ''), '$.streamsAlso', json_array(json_object('url', '" + one + "', 'missing', json_array('meteor')))); DELETE FROM rows_cache WHERE kind = 'streams-behind'"); await owner.reload(); await rows('streams').nth(1).waitFor();
  await keyed('streams', 1, 'ArrowUp'); await toast(owner).filter({hasText: /is in use now$/}).waitFor();
  now = await shownHub(); assert.equal(now.hostUrl, one); assert.deepEqual(now.streamsAlso.map(item => item.url), [UP]);
  // On a phone nothing runs off the side, a row opened too.
  await owner.setViewportSize({width: 390, height: 844}); await rows('streams').nth(1).waitFor(); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  sheet = await opened(owner, 'streams', 1); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); if (shots) await owner.screenshot({path: `${shots}/real-16d-servers-opened-phone.png`});
  await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'});
  // As it was: the site's usual server, nothing listed.
  sqlLocal("UPDATE hubs SET data = json_remove(json_set(data, '$.hostUrl', ''), '$.streamsAlso', '$.missing'); DELETE FROM rows_cache WHERE kind = 'streams-behind'"); await owner.setViewportSize({width: 1280, height: 900}); await owner.reload(); await rows('streams').first().waitFor();
  now = await shownHub(); assert.equal(now.hostUrl, ''); assert.equal(now.streamsAlso, undefined); assert.equal(await rows('streams').count(), 1);
  // The Home list: the servers everyone's setup is kept ready on (worker/native.ts, homesReady). Each added is tried first, by doing; each
  // says how many people's setups are ready there.
  const [first, second] = metaBackups;
  sheet = await add('home', UP); await sheet.getByRole('alert').filter({hasText: 'That one is in use already.'}).waitFor();
  // The public ones: the tracker's AIOMetadata servers, each its name then its address and uptime; one that can't be used with the hub (its
  // app side off) behind one line, shown on a press.
  const publicRows = async () => (await sheet.locator('.public-servers li').allInnerTexts()).map(text => text.replace(/\s+/g, ' ').trim());
  assert.deepEqual(await publicRows(), ['Two meta-two.example · 99.97% up', 'One meta-one.example · 98.5% up']);
  await sheet.getByRole('button', {name: '1 more can’t be used with your hub'}).click();
  assert.deepEqual(await publicRows(), ['Two meta-two.example · 99.97% up', 'One meta-one.example · 98.5% up', 'Off meta-off.example · 100% up']);
  assert.equal(await sheet.locator('.public-servers li.unusable button').count(), 0, 'not to be picked');
  await sheet.getByLabel('Address of a Home server to add').press('Escape'); await sheet.waitFor({state: 'detached'});
  await add('home', first); await toast(owner).filter({hasText: 'Added to the end of the list.'}).waitFor();
  let listed = (await shownHub()).homesAlso; assert.equal(listed.length, 1); assert.equal(listed[0].url, first); assert.equal(listed[0].done, 0);
  await rows('home').nth(1).waitFor(); assert.equal(await state('home', 1), listed[0].ready ? 'Backup · Ready' : `Backup · Getting ready: 0 of ${listed[0].of}`);
  await openWork(); await job('Keeping Homes ready').getByText('Keeps everyone’s Home setup on the backup the same as the one in use, so the hub can move everyone there at once.', {exact: true}).waitFor();
  // How it reads while some are getting ready, once all are, one that keeps turning their setups down (worker/native.ts, REFUSED), and its
  // uptime when the tracker knows it (the stand-in's figures, said of this host here).
  const counted = await owner.context().newPage(); await counted.setViewportSize({width: 1280, height: 900});
  // (Named by the tracker, its row says its address first: a name never stands alone.)
  const where = `${new URL(first).hostname} · `;
  for (const [done, line, refused] of [[1, `${where}Backup · Getting ready: 1 of 3 · 98.5% up over 30 days`], [3, `${where}Backup · Ready · 98.5% up over 30 days`], [1, `${where}Backup · Didn’t accept the hub’s setup yet. The hub tries again every few minutes. · 98.5% up over 30 days`, true]]) {
    await counted.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); body.hub.homesAlso = [{url: first, role: 'next', ready: done === 3, done, of: 3, ...(refused ? {refused} : {})}]; await route.fulfill({response: got, json: body});});
    await counted.route('**/api/uptime', route => route.fulfill({json: {servers: [{host: new URL(first).host, name: 'One', d30: 98.5}], from: {name: 'IbbyLabs Uptime Tracker', url: 'https://uptime.example'}}}));
    await counted.goto(BASE + '/#/hub/status'); await counted.reload(); await serverRows(counted, 'home').nth(1).getByText(line, {exact: true}).waitFor(); await counted.unrouteAll();
  }
  await counted.close();
  // A second, moved up above the first, then taken off; the state holds the order the card shows.
  await add('home', second); await toast(owner).filter({hasText: 'Added to the end of the list.'}).waitFor();
  const homeOrder = async () => (await shownHub()).homesAlso.map(item => item.url);
  await rows('home').nth(2).waitFor(); assert.deepEqual(await homeOrder(), [first, second]);
  await keyed('home', 2, 'ArrowUp'); await toast(owner).filter({hasText: 'Order saved'}).waitFor(); assert.deepEqual(await homeOrder(), [second, first]);
  sheet = await opened(owner, 'home', 1); text = await sheet.textContent(); assert.match(text, /People ready there(0 of \d+ (person|people)|Nobody has a Home yet)/); assert.match(text, /StatusBackup · (Ready|Getting ready)/, 'its status as its row says it');
  if (shots) await owner.screenshot({path: `${shots}/real-16d-servers-opened-wide.png`});
  await sheet.getByRole('button', {name: 'Remove'}).click(); asking = owner.getByRole('dialog', {name: /^Remove /});
  assert.equal(await asking.locator('.sheet-lead').textContent(), 'Everyone’s setups there are removed, and it stops standing by.');
  await asking.getByRole('button', {name: 'Remove'}).click(); await toast(owner).filter({hasText: 'is leaving the list'}).waitFor(); assert.deepEqual(await homeOrder(), [first]);
  if (shots) await card.screenshot({path: `${shots}/real-16d-servers-homes.png`});
  assert.equal(await card.getByRole('button', {name: 'Check now'}).count(), 0, 'the hub checks by itself'); assert.equal((await shownHub()).metaUrl, '', 'nothing moved');
  // A new top: for Home the switch, asked first, saying what waits there (nobody's setup is ready on it yet), then the hub is asked to use it,
  // keeping its Streams server as it is. (Answered here: the move itself is the Worker's, tried in tests/aiom.test.mjs.)
  let asked = null; await owner.route('**/api/host', async route => {if (route.request().method() !== 'PUT') return route.fallback(); asked = route.request().postDataJSON(); await route.fulfill({json: {v: 1, missing: []}});});
  // (Dragged to the top it asks the same; called off, the list is as it was, the one in use still on top.)
  const before = await state('home', 1); await drag('home', 1, 0); await owner.getByRole('dialog', {name: 'Move everyone to 127.0.0.1 now?'}).getByRole('button', {name: 'Cancel'}).click();
  await owner.getByRole('dialog').waitFor({state: 'detached'}); assert.deepEqual([await state('home', 0), await state('home', 1)], ['In use · Working', before]); assert.equal((await shownHub()).metaUrl, '', 'nothing moved');
  // From the keyboard, the same: asked first.
  listed = (await shownHub()).homesAlso; await keyed('home', 1, 'ArrowUp'); let sure = owner.getByRole('dialog', {name: 'Move everyone to 127.0.0.1 now?'});
  text = await sure.locator('.sheet-lead').textContent();
  assert.ok(listed[0].ready ? /^Ready for everyone\. History follows within minutes, and 127\.0\.0\.1(:\d+)? stands by next\.$/.test(text) : /^Ready for 0 of (\d+) (person|people)\. 127\.0\.0\.1(:\d+)? stays live for the other \1 until theirs is ready, a few minutes\. History follows within minutes, and 127\.0\.0\.1(:\d+)? stands by next\.$/.test(text), text);
  await sure.getByRole('button', {name: 'Move everyone now'}).click(); await toast(owner).filter({hasText: /is in use now$/}).waitFor(); await owner.unroute('**/api/host');
  assert.deepEqual(asked, {aiostreams: '', aiometadata: first});
  // On a phone, nothing runs off the side.
  await owner.setViewportSize({width: 390, height: 844}); await owner.reload(); await rows('home').nth(1).waitFor(); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  if (shots) {await card.screenshot({path: `${shots}/real-16d-servers-phone.png`}); await owner.setViewportSize({width: 1280, height: 900}); await owner.reload(); await rows('home').nth(1).waitFor(); await card.screenshot({path: `${shots}/real-16d-servers-wide.png`});}
  // As it was: nothing listed.
  await owner.setViewportSize({width: 1280, height: 900}); assert.equal((await owner.request.put(BASE + '/api/host/homes', {data: {list: []}, headers: {origin: BASE}})).status(), 200);
  await owner.reload(); now = await shownHub(); assert.equal(now.homesAlso, undefined); assert.equal(await card.locator('.server-list.home .server-also').count(), 0);
  // Moving by itself (worker/failover.ts), as the card says it from the state: the move under the Home list (while everyone is being switched,
  // how many so far), where streams come from under the Streams list, Needs a look above the lists, and Background work's row while a list
  // is kept. (The moves themselves are the Worker's, tried in tests/aiom.test.mjs.)
  const acted = await owner.context().newPage(); await acted.setViewportSize({width: 1280, height: 900}); acted.on('pageerror', error => errors.push(error.message));
  // (By the page's clock, not this process's: the owner's pages run on the clock installed for the Health page's own test above, which
  // is behind real time by however long the run took since, so "still set up … until" and plain "Standing by" were told apart wrongly once a
  // loaded run had let it fall behind by more than ten minutes.)
  const movedAt = Math.floor(await owner.evaluate(() => Date.now()) / 1000) - 600, NOWHERE = 'No other Home server answered, so everyone is still on midnight.example. Add another one to the list.';
  const shownAs = async shown => {await acted.unrouteAll(); await acted.route('**/api/state', async route => {const got = await route.fetch(), body = await got.json(); const {homesAlso, left, ...failover} = shown; body.hub.failover = failover; body.hub.homesAlso = homesAlso ?? [{url: first, role: 'next', ready: true, done: 3, of: 3}]; if (left) body.hub.leaving = left; await route.fulfill({response: got, json: body});}); await acted.goto(BASE + '/#/hub/status'); await acted.reload();};
  for (const [shown, side, line] of [
    [{moved: {at: movedAt, from: 'midnight.example', to: '127.0.0.1', people: 3, done: 7, of: 11}}, 'home', /^Moving everyone to 127\.0\.0\.1: 7 of 11 people so far\.$/],
    [{streams: {from: 'backup.example', since: movedAt, was: 'streams.example'}}, 'streams', /^Streams have used backup\.example since .+: streams\.example stopped answering\.$/],
  ]) {
    await shownAs(shown); const said = acted.locator(`.server-list.${side} .server-also`).first(); await said.waitFor(); const text = await said.textContent();
    assert.match(text, line); assert.ok(!/—|cloudflare/i.test(text), text); assert.equal(await statusOf(acted, 'home', 1), 'Backup · Ready');
  }
  // What the hub's own checks found, on each row (worker/api.ts, failoverShown: no Check now): the server in use not answering the hub's
  // check, with when it last tried; a listed one failing its hourly check.
  const checkAt = await acted.evaluate(ms => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), movedAt * 1000);
  // After a move by itself, the top row says why for a day, then plain In use.
  await shownAs({moved: {at: movedAt, from: 'midnight.example', to: '127.0.0.1', people: 3}}); await serverRows(acted, 'home').nth(1).waitFor();
  await serverRows(acted, 'home').first().locator('.status-line').getByText(`In use since ${checkAt}: midnight.example stopped answering`, {exact: true}).waitFor(); assert.equal(await acted.locator('.server-list.home .server-also').count(), 0);
  await shownAs({moved: {at: movedAt - 3 * 86_400, from: 'midnight.example', to: '127.0.0.1', people: 3}}); await serverRows(acted, 'home').first().locator('.status-line').getByText('In use · Working', {exact: true}).waitFor();
  // A listed one the site's checks find failing: greyed wherever it sits, since when and why; one further down stands by.
  await shownAs({failing: [{side: 'home', url: UP, at: movedAt}], homesAlso: [{url: first, role: 'standby', ready: false, failing: {since: movedAt, why: 'no answer'}}, {url: second, role: 'next', ready: true, done: 3, of: 3}, {url: 'https://viren.example', role: 'standby', ready: false}]}); await serverRows(acted, 'home').nth(3).locator('.status-line').getByText('Standing by', {exact: true}).waitFor();
  assert.deepEqual([await statusOf(acted, 'home', 0), await statusOf(acted, 'home', 1), await statusOf(acted, 'home', 2), await statusOf(acted, 'home', 3)], [`In use · Didn’t answer the hub’s check at ${checkAt}`, `Not answering since ${checkAt}`, 'Backup · Ready', 'Standing by']);
  assert.match(await serverRows(acted, 'home').nth(1).getAttribute('class'), /\boff\b/); assert.doesNotMatch(await serverRows(acted, 'home').nth(2).getAttribute('class'), /\boff\b/);
  if (shots) await acted.locator('section.servers').screenshot({path: `${shots}/tier-list-greyed-next.png`});
  // One that stopped being the next in line keeps its setups a week (worker/api.ts, keptUntil): its row says until when, and the keys line
  // names where keys are (each server once). Old setups on the live one are said by its name under the list, never on its row as if it
  // were failing.
  const until = movedAt + 6 * 86_400, untilDay = await acted.evaluate(s => new Date(s * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'short'}), until);
  await shownAs({homesAlso: [{url: first, role: 'next', ready: true, done: 3, of: 3}, {url: 'https://viren.example', role: 'standby', ready: false, until, people: 12}], left: [{side: 'home', host: new URL(UP).host, count: 7, gaveUp: 0}]});
  await serverRows(acted, 'home').nth(2).locator('.status-line').getByText(`Standing by · still set up for 12 people until ${untilDay}, then cleared`, {exact: true}).waitFor();
  // A row standing by is as tall as the next in line's: its hollow dot (.dot.off) once took the Home panel's own `.off` margin (owner, 9 Dec).
  const heightOf = async n => (await serverRows(acted, 'home').nth(n).boundingBox()).height;
  assert.ok(Math.abs(await heightOf(2) - await heightOf(1)) < 1, `standing by ${await heightOf(2)} px, next in line ${await heightOf(1)} px`);
  assert.equal(await serverRows(acted, 'home').first().locator('small').count(), 0, 'nothing more on the live row');
  assert.ok((await acted.locator('.server-list.home .server-also').allTextContents()).includes('7 old setups on 127.0.0.1 still to be removed.'));
  assert.equal(await acted.locator('.keys-line').textContent(), `Your keys are kept on 127.0.0.1, and on viren.example until ${untilDay}.`);
  // Past its week, plain Standing by.
  await shownAs({homesAlso: [{url: first, role: 'next', ready: true, done: 3, of: 3}, {url: 'https://viren.example', role: 'standby', ready: false, until: movedAt - 60}]});
  await serverRows(acted, 'home').nth(2).locator('.status-line').getByText('Standing by', {exact: true}).waitFor(); assert.equal(await acted.locator('.keys-line').textContent(), 'Your keys are kept on 127.0.0.1.');
  // Moving everyone to a next in line ready for some: how many, who stays live where until theirs is, and who stands by next (owner's copy).
  await shownAs({homesAlso: [{url: first, role: 'next', ready: false, done: 8, of: 12}]}); await serverRows(acted, 'home').nth(1).locator('.status-line').getByText('Backup · Getting ready: 8 of 12', {exact: true}).waitFor();
  await serverRows(acted, 'home').nth(1).locator('.grip').focus(); await acted.keyboard.press('Space'); await acted.waitForTimeout(200); await acted.keyboard.press('ArrowUp'); await acted.waitForTimeout(200); await acted.keyboard.press('Space');
  const moving = acted.getByRole('dialog', {name: /^Move everyone to .+ now\?$/});
  assert.match(await moving.locator('.sheet-lead').textContent(), /^Ready for 8 of 12 people\. 127\.0\.0\.1(:\d+)? stays live for the other 4 until theirs is ready, a few minutes\. History follows within minutes, and 127\.0\.0\.1(:\d+)? stands by next\.$/);
  await moving.getByRole('button', {name: 'Cancel'}).click(); await moving.waitFor({state: 'detached'});
  // A server taken off its list, while its setups there go: greyed at the bottom, how far, or that history is saved first.
  await shownAs({leaving: [{side: 'home', url: 'https://nova.example', left: 3, of: 12}]}); await acted.locator('.server-list.home li.leaving').getByText('Leaving · removing setups, 9 of 12 done', {exact: true}).waitFor();
  assert.equal(await acted.locator('.server-list.home li.leaving .grip').count(), 0); if (shots) await acted.locator('section.servers').screenshot({path: `${shots}/tier-leaving.png`});
  await shownAs({leaving: [{side: 'home', url: 'https://nova.example', left: 12, of: 12, held: true}]}); await acted.locator('.server-list.home li.leaving').getByText('Leaving · saving history first', {exact: true}).waitFor();
  await shownAs({failing: [{side: 'home', url: UP, at: movedAt}]}); await serverRows(acted, 'home').nth(1).waitFor();
  assert.equal(await serverRows(acted, 'home').first().locator('.dot').getAttribute('class'), 'dot bad'); if (shots) await acted.locator('section.servers').screenshot({path: `${shots}/real-16d-servers-checks.png`});
  await shownAs({needs: [NOWHERE]}); const needs = acted.locator('.card.needs');
  await needs.getByRole('heading', {name: 'Needs a look'}).waitFor(); await needs.getByText(NOWHERE, {exact: true}).waitFor();
  const watching = acted.locator('.job', {has: acted.getByRole('heading', {name: 'Watching servers', exact: true})}); await openWork(acted); await watching.waitFor();
  assert.ok((await watching.textContent()).includes('Moves Home to the backup when the one in use stops answering'), await watching.textContent());
  await acted.setViewportSize({width: 390, height: 844}); await needs.waitFor(); assert.equal(await acted.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await acted.close();
  // With no list, no row for it.
  await openWork(); assert.equal(await job('Watching servers').count(), 0);
  // Notifications: a card of its own, off until set up. ntfy step by step: a topic made here, long and random, with a link to subscribe;
  // Send me a code sends six digits there and nothing else; typed back, it is on. Nothing is kept before. Send a test sends one line.
  // (An extra place they go besides this device's own notifications, src/push.tsx: folded away until asked for.)
  await owner.reload(); const notify = owner.locator('section.notifications'), steps = notify.locator('.guide li'), also = notify.getByRole('button', {name: 'Also send them to ntfy, Discord, Slack or another address'});
  await also.click(); await steps.nth(2).waitFor(); assert.equal(await steps.count(), 3); text = await notify.textContent();
  assert.ok(text.includes('It names servers and people, never what anyone watches.') && text.includes('Nothing is kept, and nothing but the code is sent, until you type it back.') && !/—|cloudflare/i.test(text), text);
  assert.equal(await notify.getByRole('button', {name: 'Send a test'}).count(), 0, 'nothing to send to yet');
  const topic = await steps.nth(1).getByRole('link', {name: /^ntfy\.sh\/aiohub-/}).getAttribute('href'); assert.match(topic, /^https:\/\/ntfy\.sh\/aiohub-[0-9a-f]{24}$/);
  assert.equal(await steps.nth(1).getByRole('link', {name: 'open it in the app'}).getAttribute('href'), topic.replace('https://', 'ntfy://'));
  await owner.reload(); await also.click(); await steps.nth(1).waitFor(); assert.equal(await steps.nth(1).getByRole('link', {name: /^ntfy\.sh\/aiohub-/}).getAttribute('href'), topic, 'the same topic after a reload');
  if (shots) await notify.screenshot({path: `${shots}/real-16g-notify-setup.png`});
  const codeOf = () => /\b(\d{6})\b/.exec(notifications.at(-1)?.body ?? '')?.[1];
  notifications.length = 0; await steps.nth(2).getByRole('button', {name: 'Send me a code'}).click(); await toast(owner).filter({hasText: 'A code went to ntfy.sh. Type it here.'}).waitFor();
  assert.equal(notifications.length, 1); assert.equal(notifications[0].url, `/notify/${topic.replace('https://', '')}`); assert.equal(notifications[0].title, 'AIOHub: Your Code'); const code = codeOf(); assert.ok(code, notifications[0].body);
  assert.equal((await shownHub()).failover?.notify, undefined, 'nothing kept before the code is typed');
  await notify.getByLabel('Code').fill(code === '000000' ? '111111' : '000000'); await notify.getByRole('button', {name: 'Turn on', exact: true}).click(); await toast(owner).filter({hasText: 'That code isn’t right. Check it, or send a new one.'}).waitFor();
  await notify.getByLabel('Code').fill(code); await notify.getByRole('button', {name: 'Turn on', exact: true}).click(); await toast(owner).filter({hasText: 'Notifications go to ntfy.sh too'}).waitFor();
  await notify.getByText(/^Also sent to ntfy\.sh · Nothing sent yet$/).waitFor(); assert.equal(await steps.count(), 0, 'the steps fold away');
  // (Nothing sent yet is not trouble: its dot is fine, and the card is not folded down to it.)
  assert.equal(await notify.locator('.notify-on .status-line .dot').getAttribute('class'), 'dot ok'); assert.equal(await notify.locator('.notify-trouble').count(), 0);
  notifications.length = 0; await notify.getByRole('button', {name: 'Send a test'}).click(); await toast(owner).filter({hasText: 'Sent. It should be there now.'}).waitFor();
  assert.deepEqual(notifications, [{url: `/notify/${topic.replace('https://', '')}`, title: 'AIOHub: A Test', body: 'A test from your hub. Its notifications come here.'}]); await notify.getByText(/^Also sent to ntfy\.sh · Sent /).waitFor();
  // Not folded while this device hasn't them on (learned:D-ST-1, owner 11 Dec): after a reload, this device's part first, then the
  // address's line with its own Send a test, Change and Turn off. (Folded and quiet once this device has them on: below, with pushStub.)
  const notifyActions = () => notify.locator('.notify-on .row-actions button').allTextContents();
  await owner.reload(); await notify.getByText(/^Also sent to ntfy\.sh · Sent /).waitFor(); assert.deepEqual(await notifyActions(), ['Send a test', 'Change', 'Turn off']);
  assert.equal(await notify.locator('.notify-quiet, .notify-trouble').count(), 0); assert.equal(await notify.locator('.push-device').count(), 1, 'this device’s part is there');
  if (shots) await notify.screenshot({path: `${shots}/real-16g-notify-on.png`});
  // Its last line didn't go through: that line with a red dot and Send a test.
  const unsent = async route => {const got = await route.fetch(), body = await got.json(); body.hub.failover.notify.result = 'none'; await route.fulfill({response: got, json: body});};
  await owner.route('**/api/state', unsent); await owner.reload(); await notify.getByText(/^Also sent to ntfy\.sh · No answer · /).waitFor();
  assert.deepEqual(await notifyActions(), ['Send a test', 'Change', 'Turn off']); assert.equal(await notify.locator('.notify-on .status-line .dot').getAttribute('class'), 'dot bad');
  if (shots) await notify.screenshot({path: `${shots}/real-16g-notify-failed.png`});
  await owner.unroute('**/api/state', unsent); await owner.reload(); await notify.getByText(/^Also sent to ntfy\.sh · Sent /).waitFor();
  // Another address: the same way, from the address's Change. Refused unless https; the one kept stays until the new one is proved.
  await notify.getByRole('button', {name: 'Change'}).click(); await notify.locator('.other-address summary').click();
  await notify.getByLabel('Address for notifications').fill('http://hooks.slack.example/in'); await notify.getByRole('button', {name: 'Send a code'}).click(); await toast(owner).filter({hasText: 'The address must start with https://.'}).waitFor();
  notifications.length = 0; await notify.getByLabel('Address for notifications').fill('https://hooks.slack.example/in/browser'); await notify.getByRole('button', {name: 'Send a code'}).click(); await toast(owner).filter({hasText: 'A code went to hooks.slack.example.'}).waitFor();
  assert.equal(notifications[0].url, '/notify/hooks.slack.example/in/browser'); assert.equal((await shownHub()).failover.notify.host, 'ntfy.sh', 'the one kept stays meanwhile');
  await notify.getByLabel('Code').fill(codeOf()); await notify.getByRole('button', {name: 'Turn on', exact: true}).click(); await toast(owner).filter({hasText: 'Notifications go to hooks.slack.example too'}).waitFor(); await notify.getByText(/^Also sent to hooks\.slack\.example · /).waitFor();
  await owner.setViewportSize({width: 390, height: 844}); assert.equal(await owner.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); if (shots) await notify.screenshot({path: `${shots}/real-16g-notify-phone.png`}); await owner.setViewportSize({width: 1280, height: 900});
  // Turned off, after asking: folded away again.
  await notify.getByRole('button', {name: 'Turn off'}).click(); await owner.getByRole('dialog', {name: 'Stop sending them to hooks.slack.example?'}).getByRole('button', {name: 'Turn off'}).click(); await toast(owner).filter({hasText: 'No longer sent to hooks.slack.example'}).waitFor();
  await also.waitFor(); assert.equal(await steps.count(), 0); assert.equal((await shownHub()).failover?.notify, undefined);
  // Notifications on this device (src/push.tsx; worker/push.ts), above the address they also go to. The browser's own parts are stood in
  // for (pushStub, below): what it says when asked, and its subscription, from a device's keys made here. Blocked: where to allow them.
  // An iPhone in Safari: how to add the hub to the Home Screen, no button; from the Home Screen: the button. Refused when asked: said so.
  // Allowed: subscribed with the site's key and the service worker, kept by the hub; a test reaches this device alone; the switch turns it
  // off and lets the subscription go. A new sign-in here takes it up again with nothing asked.
  {
    const ecdh = createECDH('prime256v1'); ecdh.generateKeys();
    const DEVICE = JSON.stringify({endpoint: 'https://fcm.googleapis.com/fcm/send/browser-owner', p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url')});
    await owner.addInitScript(pushStub);
    const setPush = async (mode, extra = {}) => {await owner.evaluate(([mode, extra]) => {for (const key of Object.keys(localStorage)) if (key.startsWith('test-push') || key.startsWith('push-on:')) localStorage.removeItem(key); if (mode) localStorage.setItem('test-push', mode); for (const [key, value] of Object.entries(extra)) localStorage.setItem(key, value);}, [mode, {'test-push-device': DEVICE, ...extra}]); await owner.reload();};
    const card = owner.locator('section.notifications'), device = card.locator('.push-device'), button = device.getByRole('button', {name: 'Turn on notifications'}), held = () => sqlLocal("SELECT count(*) AS n FROM pushes WHERE person = '#hub'")[0].results[0].n;
    await setPush('yes', {'test-push-permission': 'denied'}); await device.getByText('Notifications are blocked for this site. To turn them back on, open the site’s settings from the icon beside the address, allow notifications, then reload this page.', {exact: true}).waitFor(); assert.equal(await button.count(), 0);
    await setPush('ios'); await device.getByText('To get notifications on this iPhone: tap Share, then Add to Home Screen, then open the hub from there.', {exact: true}).waitFor(); assert.equal(await button.count(), 0);
    if (shots) await card.screenshot({path: `${shots}/real-16h-push-iphone.png`});
    await setPush('ios-home'); await button.waitFor();
    // The owner's case (11 Dec): an iPhone, the hub opened from its Home Screen, an address set with nothing sent to it yet, this device not
    // on. Nothing folded behind Change: this device's Turn on first, then the address's line, its dot fine (nothing sent yet is no trouble).
    const withNotify = (result, at = 0) => async route => {const got = await route.fetch(), body = await got.json(); body.hub.failover = {...body.hub.failover, notify: {address: 'https://ntfy.sh/aiohub-browser', host: 'ntfy.sh', at, result}}; await route.fulfill({response: got, json: body});};
    let routed = withNotify(null); await owner.route('**/api/state', routed); await owner.reload(); await button.waitFor(); await card.getByText(/^Also sent to ntfy\.sh · Nothing sent yet$/).waitFor();
    assert.equal(await card.locator('.notify-quiet, .notify-trouble').count(), 0); assert.equal(await card.locator('.notify-on .status-line .dot').getAttribute('class'), 'dot ok');
    assert.ok(await card.evaluate(at => !!(at.querySelector('.push-device').compareDocumentPosition(at.querySelector('.notify-on')) & Node.DOCUMENT_POSITION_FOLLOWING)), 'this device first');
    for (const [theme, width, height] of SIZES) await looked(owner, 'notify-device-off', theme, width, height, card);
    await owner.unroute('**/api/state', routed);
    await setPush('ios-home', {'test-push-permission': 'denied'}); await device.getByText(/^Notifications are off for the hub on this iPhone\. To turn them back on, open Settings, then Notifications, then .+\.$/).waitFor();
    await setPush('yes', {'test-push-answer': 'denied'}); await button.click(); await device.getByText(/^Notifications are blocked for this site\./).waitFor(); assert.equal(held(), 0);
    await setPush('yes'); text = await card.textContent(); assert.ok(text.includes('Get them here, as the device’s own notifications.') && !/—|cloudflare|smart/i.test(text), text);
    if (shots) await card.screenshot({path: `${shots}/real-16h-push-off.png`});
    // Turned on, the hub sends this device one at once ("Notifications are on": worker/push.ts, TURNED_ON), so they see what they look like.
    notifications.length = 0; await button.click(); await toast(owner).filter({hasText: 'Notifications are on for this device'}).waitFor(); await device.getByRole('switch', {name: 'Notifications on this device'}).waitFor();
    const toOwner = () => notifications.filter(one => one.url.endsWith('/browser-owner'));
    for (let i = 0; i < 100 && !toOwner().length; i++) await new Promise(done => setTimeout(done, 50));
    await new Promise(done => setTimeout(done, 300)); assert.equal(toOwner().length, 1, 'one, at once');
    const {key} = await (await owner.request.get(BASE + '/api/push/key')).json(), kept = await owner.evaluate(() => [localStorage.getItem('test-push-key'), localStorage.getItem('test-push-sw')]);
    assert.deepEqual(kept, [key, '/sw.js'], 'subscribed with the site’s key, through the site’s service worker'); assert.equal(held(), 1);
    const {last: sentAt, ...shownPush} = (await shownHub()).push; assert.deepEqual(shownPush, {devices: 1, here: true}); assert.ok(sentAt > 0, 'the one sent at once counts as its last');
    if (shots) await card.screenshot({path: `${shots}/real-16h-push-on.png`});
    notifications.length = 0; await device.getByRole('button', {name: 'Send a test'}).click(); await toast(owner).filter({hasText: 'Sent. It should show up here in a moment.'}).waitFor();
    assert.deepEqual(notifications.map(one => one.url), ['/notify/fcm.googleapis.com/fcm/send/browser-owner']);
    // Quiet when fine: on at a device and its last one went through, one line with Change, which opens the card.
    await owner.reload(); await card.getByText(/^On · this device · Sent /).waitFor(); assert.deepEqual(await card.locator('.row-actions button').allTextContents(), ['Change']);
    // What the hub sent its manager, below the card (src/push.tsx, RecentNotes; learned:D-NT-7): the test, then the one sent as they turned
    // them on (the same second, the later first).
    const sentHere = card.locator('.recent-notes li'); await sentHere.first().getByText('This is how your hub’s notifications look.', {exact: true}).waitFor();
    assert.deepEqual(await sentHere.evaluateAll(items => items.slice(0, 2).map(item => [item.querySelector('strong').textContent, item.querySelector('small').textContent.replace(/ · .*/, '')])), [['A Test', 'A test'], ['Notifications Are On', 'Notifications turned on']]);
    if (shots) await card.locator('.recent-notes').screenshot({path: `${shots}/real-16h-push-recent.png`});
    // With the address too and nothing sent to it yet: still the one line (nothing failed). Its last one refused: folded to that line, a red
    // dot, Send a test and Change, this device's part behind Change.
    routed = withNotify(null); await owner.route('**/api/state', routed); await owner.reload(); await card.getByText(/^On · this device and ntfy\.sh · Sent /).waitFor();
    assert.deepEqual(await card.locator('.row-actions button').allTextContents(), ['Change']); assert.equal(await card.locator('.status-line .dot').getAttribute('class'), 'dot ok'); assert.equal(await device.count(), 0);
    for (const [theme, width, height] of SIZES) await looked(owner, 'notify-quiet', theme, width, height, card);
    await owner.unroute('**/api/state', routed); routed = withNotify('none', Math.floor(Date.now() / 1000) - 60); await owner.route('**/api/state', routed); await owner.reload();
    await card.getByText(/^Also sent to ntfy\.sh · No answer · /).waitFor(); assert.deepEqual(await card.locator('.row-actions button').allTextContents(), ['Send a test', 'Change']);
    assert.equal(await card.locator('.notify-trouble .status-line .dot').getAttribute('class'), 'dot bad'); assert.equal(await device.count(), 0, 'the rest behind Change');
    for (const [theme, width, height] of SIZES) await looked(owner, 'notify-trouble', theme, width, height, card);
    await owner.unroute('**/api/state', routed);
    // A device whose last one didn't go through: still folded, saying so and what to do, with Change; Change shows the rest.
    const failed = async route => {const got = await route.fetch(), body = await got.json(); body.hub.push.failing = 1; await route.fulfill({response: got, json: body});};
    await owner.route('**/api/state', failed); await owner.reload(); await card.getByText('The last notification didn’t reach one of your devices. On that device, open the hub and turn notifications off and on again.', {exact: true}).waitFor();
    assert.equal(await device.count(), 0, 'the rest behind Change'); assert.deepEqual(await card.locator('.row-actions button').allTextContents(), ['Change']);
    await card.getByRole('button', {name: 'Change'}).click(); await device.getByRole('switch', {name: 'Notifications on this device'}).waitFor(); await owner.unroute('**/api/state', failed);
    // A new sign-in on this device (as after one ended): the hub has nothing for it, and the page hands it the subscription by itself.
    // (Taken up again by itself, it is sent nothing: only a tap on Turn on notifications sends one.)
    notifications.length = 0; sqlLocal("DELETE FROM pushes WHERE person = '#hub'"); await owner.reload(); await card.getByText(/^On · this device · Nothing sent yet$/).waitFor({timeout: 10_000}); assert.equal(held(), 1);
    await new Promise(done => setTimeout(done, 500)); assert.equal(toOwner().length, 0, 'taken up again: nothing sent');
    await card.getByRole('button', {name: 'Change'}).click(); await device.getByRole('switch', {name: 'Notifications on this device'}).waitFor();
    await device.getByRole('switch', {name: 'Notifications on this device'}).click(); await toast(owner).filter({hasText: 'Notifications are off for this device'}).waitFor(); await button.waitFor();
    assert.equal(held(), 0); assert.equal(await owner.evaluate(() => localStorage.getItem('test-push-key')), null, 'the browser let it go');
    // The worker that shows them: served from the site, handling nothing but push and a tap.
    const worker = await owner.request.get(BASE + '/sw.js'), source = await worker.text(); assert.match(worker.headers()['content-type'], /javascript/);
    assert.deepEqual([...source.matchAll(/addEventListener\('(\w+)'/g)].map(one => one[1]), ['install', 'activate', 'push', 'notificationclick']);
    assert.equal(await owner.locator('link[rel=manifest]').getAttribute('href'), '/api/manifest');
    await setPush(null);
  }
  // Signed in on (src/push.tsx, SignedInOn), on the manager's account: this device, and each other with its browser and device, when it was
  // last used and whether notifications are on there; Sign out ends one, after asking.
  {
    const account = sqlLocal('SELECT owner FROM hubs')[0].results[0].owner, token = 'sBrowserTestSignIn0123456789abcdef', id = createHash('sha256').update(token).digest('hex'), at = Math.floor(Date.now() / 1000);
    sqlLocal(`INSERT INTO sessions (id, account, expires, started, used, label, app) VALUES ('${id}', '${account}', ${at + 86400}, ${at - 9 * 86400}, ${at - 2 * 86400 - 3600}, 'Safari on iPhone', 1)`);
    await owner.goto(BASE + '/#/account'); const list = owner.locator('section.signins');
    const phone = list.locator('li', {hasText: 'Safari on iPhone · Home Screen app'}); await phone.getByText(/^Last used (2|3) days ago · Notifications off$/).waitFor();
    await list.locator('li', {hasText: 'This device'}).waitFor(); assert.equal(await list.locator('li', {hasText: 'This device'}).getByRole('button').count(), 0, 'this one is signed out from the page’s own button');
    if (shots) await list.screenshot({path: `${shots}/real-16i-signins.png`});
    await phone.getByRole('button', {name: 'Sign out of Safari on iPhone'}).click(); const asked = owner.getByRole('dialog', {name: 'Sign out Safari on iPhone?'});
    assert.equal(await asked.locator('p').textContent(), 'You have to sign in again there to open this page.'); await asked.getByRole('button', {name: 'Sign out', exact: true}).click();
    await toast(owner).filter({hasText: 'Safari on iPhone signed out'}).waitFor(); await phone.waitFor({state: 'detached'}); assert.equal(sqlLocal(`SELECT count(*) AS n FROM sessions WHERE id = '${id}'`)[0].results[0].n, 0);
  }
}
// A backup (src/pages.tsx, BackupCard, BackupSheet): under General, begun with the password again and a passphrase offered as eight words
// (or one of their own, 12 characters or more); offered again before Delete this hub. Made and restored in tests/aiom.test.mjs.
{
  await owner.goto(BASE + '/#/hub/general'); const card = owner.locator('section', {has: owner.getByRole('heading', {name: 'Backup', exact: true})});
  await card.getByText('You haven’t downloaded one yet.').waitFor(); for (const [theme, width, height] of SIZES) await looked(owner, 'b24-backup-card', theme, width, height, card);
  await card.getByRole('button', {name: 'Download'}).click(); const sheet = owner.getByRole('dialog', {name: 'Download a backup'}), phrase = sheet.getByLabel('Passphrase');
  assert.equal((await phrase.inputValue()).split(' ').length, 8); assert.ok(await sheet.getByRole('button', {name: 'Download'}).isDisabled(), 'not without the password');
  await phrase.fill('too short'); await sheet.getByText('Use at least 12 characters.', {exact: false}).waitFor();
  await sheet.getByRole('button', {name: 'New words'}).click(); assert.equal((await phrase.inputValue()).split(' ').length, 8);
  // On a phone the passphrase has the sheet's width, and its buttons go on the line below.
  {const was = owner.viewportSize(); await owner.setViewportSize({width: 390, height: 844}); await owner.waitForTimeout(100); const field = await phrase.boundingBox(), copy = await sheet.getByRole('button', {name: 'Copy'}).boundingBox();
    assert.ok(field.width > 300 && copy.y >= field.y + field.height, `the field whole, the buttons below: ${JSON.stringify([field, copy])}`); await owner.setViewportSize(was);}
  // A password manager never fills or saves the passphrase: it is no login field (its name, autocomplete off, each manager's own mark
  // to leave it alone), it comes after the password, and the login it would save is the hub code (a username out of sight) with the password.
  assert.deepEqual(await phrase.evaluate(field => ['name', 'autocomplete', 'data-1p-ignore', 'data-lpignore', 'data-bwignore', 'type'].map(name => field.getAttribute(name))), ['backup-words', 'off', '', 'true', 'true', null]);
  assert.deepEqual(await sheet.locator('form input').evaluateAll(all => all.map(field => `${field.getAttribute('autocomplete')}:${field.type}`)), ['username:text', 'current-password:password', 'off:text']);
  assert.equal(await sheet.locator('input[autocomplete=username]').inputValue(), hubCode); assert.equal(await sheet.locator('input[autocomplete=username]').evaluate(field => getComputedStyle(field).opacity), '0', 'out of sight');
  // Their own passphrase is fine; the words offered are only a suggestion, to copy.
  await phrase.fill('my own long passphrase'); assert.equal(await phrase.inputValue(), 'my own long passphrase');
  await sheet.getByRole('button', {name: 'Copy'}).click(); await toast(owner).filter({hasText: 'Passphrase copied'}).waitFor();
  await sheet.getByText('To use the file: on a new copy of this site with no hub yet, choose Start from a backup on its first page and give this passphrase.').waitFor();
  for (const [theme, width, height] of SIZES) await looked(owner, 'b24-backup-sheet', theme, width, height);
  await sheet.getByRole('button', {name: 'Close'}).click();
  await owner.goto(BASE + '/#/account'); await owner.getByRole('button', {name: 'Delete', exact: true}).click(); const ending = owner.getByRole('dialog', {name: 'Delete this hub?'});
  await ending.getByRole('button', {name: 'Download a backup first'}).waitFor(); for (const [theme, width, height] of SIZES) await looked(owner, 'b24-delete-sheet', theme, width, height);
  await ending.getByRole('button', {name: 'Download a backup first'}).click(); await owner.getByRole('dialog', {name: 'Download a backup'}).getByLabel('Passphrase').waitFor();
  await owner.getByRole('dialog', {name: 'Download a backup'}).getByRole('button', {name: 'Close'}).click();
  // (Back where the walk-through goes on.)
  await owner.goto(BASE + '/#/hub/status'); await owner.locator('.servers li').first().waitFor();
}
await owner.setViewportSize({width: 390, height: 844});
// The address to call when Home changes (Hub, Status): a plain field holding the saved address, for the manager, changed in place
// like a name: Save shows only while the text differs from what is kept. Refused unless it is https. Emptied and saved, it is
// removed, after asking. Background work says how the last call went, never the address. (.example names exist nowhere; nothing
// is called.)
{
  const item = owner.locator('.server-field', {hasText: 'Call this address when Home changes'}), noticeJob = owner.locator('.jobs li', {hasText: 'Telling apps to refresh'}), field = owner.getByLabel('Address to call when Home changes'), save = item.getByRole('button', {name: 'Save'});
  // Background work, on Status, says how its calls go; never the address. (Its jobs shown first: they fold while all is on time.)
  const jobSays = async text => {await openWork(); await noticeJob.getByText(text, {exact: true}).waitFor(); assert.ok(!(await owner.locator('section.background').textContent()).includes('browser-token'), 'Background work never names it');};
  await owner.goto(BASE + '/#/hub/status'); await openWork(); await noticeJob.getByText('Not set', {exact: true}).waitFor();
  // (How often it runs is said once asked.)
  const often = owner.getByRole('button', {name: 'How often each runs'}); if (await often.count()) await often.click();
  await noticeJob.getByText('Waits for a Home change to reach the apps. A call that didn’t go through is tried once more on the next run.', {exact: true}).waitFor();
  // The card, collapsed: what it is in one line, and Off; Set up opens the fields.
  await owner.goto(BASE + '/#/hub/status'); const refresh = owner.locator('section.refresh');
  await refresh.getByText('Tells a refresher tool to reload people’s apps when Home changes.', {exact: true}).waitFor(); await refresh.locator('.status-line').getByText('Off', {exact: true}).waitFor();
  assert.deepEqual(await refresh.locator('.row-actions button').allTextContents(), ['Set up']); assert.equal(await item.count(), 0, 'collapsed');
  await openServer(owner, 'Refresh address'); await item.getByText('After a Home change has reached the apps, the hub sends an empty request here. Leave empty for nothing.', {exact: true}).waitFor();
  assert.equal(await field.getAttribute('type'), 'text'); assert.equal(await field.inputValue(), ''); assert.equal(await save.count(), 0, 'nothing to save yet'); assert.equal(await item.getByRole('button').count(), 0, 'no Replace or Remove');
  await item.scrollIntoViewIfNeeded(); await shot(owner, '16e-notice-empty-phone'); if (shots) await item.screenshot({path: `${shots}/real-16e-notice-empty-item-phone.png`});
  await field.fill('http://hooks.one.example/in/browser-token'); await save.click(); await toast(owner).filter({hasText: 'The address must start with https://.'}).waitFor(); assert.equal(await field.inputValue(), 'http://hooks.one.example/in/browser-token', 'what was typed stays to be mended');
  await field.fill('https://hooks.one.example/in/browser-token'); await save.click(); await toast(owner).filter({hasText: 'Address saved'}).waitFor();
  // Saved: the field holds the address itself, Save is gone, and it is still there after a reload. The Background work row has none of it.
  await save.waitFor({state: 'detached'}); assert.equal(await field.inputValue(), 'https://hooks.one.example/in/browser-token');
  assert.equal(await item.getByText('is set', {exact: false}).count(), 0); assert.equal(await item.getByRole('button').count(), 0, 'no Replace or Remove');
  // On: its host, and Call it now / Change (open now: Done) / Turn off.
  await refresh.locator('.status-line').getByText('On · hooks.one.example', {exact: true}).waitFor(); assert.deepEqual(await refresh.locator('.row-actions button').allTextContents(), ['Call it now', 'Done', 'Turn off']);
  await jobSays('Nothing sent yet');
  await refresh.getByRole('button', {name: 'Call it now'}).click(); await toast(owner).filter({hasText: 'Called. The refresher will reload apps within a minute.'}).waitFor();
  const status = refresh.locator('.status-line'), dot = async () => (await status.locator('.dot').getAttribute('class')).replace('dot ', ''), actions = () => refresh.locator('.row-actions button').allTextContents();
  await status.getByText(/^On · hooks\.one\.example · Last called \d.*$/).waitFor(); assert.equal(await dot(), 'ok'); await shot(owner, '16e-refresh-card');
  // Right after, it calls again: nothing is spaced out (the refresher makes one run a minute however many come: learned:L-RF-02).
  const callNow = refresh.getByRole('button', {name: 'Call it now'}); assert.equal(await callNow.isEnabled(), true);
  await callNow.click(); await toast(owner).filter({hasText: 'Called. The refresher will reload apps within a minute.'}).nth(0).waitFor();
  // Each result its own line (learned:L-RF-01). The refresher took the call with trouble of its own (its 500 {"wanted":true,"trouble":
  // true}): an amber dot, said as called.
  // Quiet when fine (learned:D-ST-1): on, and its last call went through, the card is that one line with Change, which opens it as
  // before; Call it now is there once it is open.
  await owner.reload(); await status.getByText(/^On · hooks\.one\.example · Last called \d.*$/).waitFor(); assert.deepEqual(await actions(), ['Change']); assert.equal(await refresh.getByRole('button', {name: 'Change'}).getAttribute('aria-expanded'), 'false');
  if (shots) await refresh.screenshot({path: `${shots}/real-16e-refresh-quiet.png`});
  const callAgain = async (code, body) => {refresher.status = code; refresher.body = body; await owner.reload(); await status.waitFor(); if (!await refresh.getByRole('button', {name: 'Call it now'}).count()) await refresh.getByRole('button', {name: 'Change'}).click(); await refresh.getByRole('button', {name: 'Call it now'}).click();};
  await callAgain(500, '{"wanted":true,"trouble":true}'); await toast(owner).filter({hasText: 'Called. The refresher says something needs a look on its own page.'}).waitFor();
  await status.getByText(/^Called at \d.*\. The refresher says something needs a look on its own page\.$/).waitFor(); assert.equal(await dot(), 'warn'); await shot(owner, '16e-refresh-trouble');
  // Not through: tried, and when; Call it now can try again at once.
  await callAgain(503, ''); await toast(owner).filter({hasText: 'Tried, and it didn’t go through.'}).waitFor();
  await status.getByText(/^Tried at \d.* and it didn’t go through\.$/).waitFor(); assert.equal(await dot(), 'bad'); assert.equal(await refresh.getByRole('button', {name: 'Call it now'}).isEnabled(), true); await shot(owner, '16e-refresh-failed');
  // Loaded again, a call that didn't go through stays folded: that line, Call it now and Change (Turn off behind it); the job that made
  // it needs a look, so Background work shows that job under its line.
  await owner.reload(); await status.getByText(/^Tried at \d/).waitFor(); assert.deepEqual(await actions(), ['Call it now', 'Change']);
  assert.deepEqual(await owner.locator('.jobs li.look h3').allTextContents(), ['Telling apps to refresh']);
  // 404: the refresher did not know the address. Calling again cannot help, so Call it now goes and Change is the one thing to do.
  await callAgain(404, ''); await toast(owner).filter({hasText: 'The refresher didn’t recognise this address. Use its ping address (it ends in /ping/…).'}).waitFor();
  await status.getByText('The refresher didn’t recognise this address. Use its ping address (it ends in /ping/…).', {exact: true}).waitFor(); assert.equal(await dot(), 'bad'); await owner.reload(); await refresh.getByRole('button', {name: 'Change'}).waitFor(); assert.deepEqual(await actions(), ['Change']); await shot(owner, '16e-refresh-not-ping');
  await jobSays(/^Refused \(404\) · /);
  refresher.status = 202; refresher.body = '{"wanted":true}'; await owner.goto(BASE + '/#/hub/status');
  await owner.reload(); await openServer(owner, 'Refresh address'); await item.waitFor(); assert.equal(await field.inputValue(), 'https://hooks.one.example/in/browser-token'); assert.equal(await save.count(), 0);
  if (shots) {await item.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/real-16e-notice-set-phone.png`}); await item.screenshot({path: `${shots}/real-16e-notice-set-item-phone.png`});}
  // Changed in place: Save comes with the first difference and goes when the text is back as kept. A long address scrolls inside
  // the field; nothing runs off the side of a phone.
  await field.fill('https://hooks.one.example/in/browser-token-2'); await save.waitFor(); await field.fill('https://hooks.one.example/in/browser-token'); await save.waitFor({state: 'detached'});
  const long = `https://other.two.example/x/browser-token/${'long-part-'.repeat(12)}end`; await field.fill(long); if (shots) await item.screenshot({path: `${shots}/real-16e-notice-replace-item-phone.png`});
  const fits = async () => owner.evaluate(() => {const input = document.querySelector('[aria-label="Address to call when Home changes"]'), item = input.closest('.server-field').getBoundingClientRect(), box = input.getBoundingClientRect(), button = input.parentElement.querySelector('button')?.getBoundingClientRect(); return {inside: box.left >= item.left && (button ?? box).right <= item.right + 0.5, scrolls: input.scrollWidth > input.clientWidth, page: document.documentElement.scrollWidth <= innerWidth};});
  assert.deepEqual(await fits(), {inside: true, scrolls: true, page: true});
  await save.click(); await toast(owner).filter({hasText: 'Address replaced'}).waitFor(); await save.waitFor({state: 'detached'}); assert.equal(await field.inputValue(), long); assert.deepEqual(await fits(), {inside: true, scrolls: true, page: true});
  if (shots) {await item.screenshot({path: `${shots}/real-16e-notice-long-item-phone.png`}); await owner.setViewportSize({width: 1280, height: 900}); await item.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await item.screenshot({path: `${shots}/real-16e-notice-long-item-wide.png`}); await owner.setViewportSize({width: 390, height: 844});}
  // Emptied and saved: asked first. Cancel keeps it; Remove takes it away.
  await field.fill(''); await save.click(); const sure = owner.getByRole('dialog', {name: 'Remove the address?'}); await sure.getByText('The hub stops calling it when Home changes.', {exact: true}).waitFor();
  await sure.getByRole('button', {name: 'Cancel'}).click(); await owner.reload(); await openServer(owner, 'Refresh address'); await item.waitFor(); assert.equal(await field.inputValue(), long, 'still kept');
  await field.fill(''); await save.click(); await sure.getByRole('button', {name: 'Remove', exact: true}).click(); await toast(owner).filter({hasText: 'Address removed'}).waitFor(); await refresh.locator('.status-line').getByText('Off', {exact: true}).waitFor(); assert.equal(await field.inputValue(), ''); assert.equal(await save.count(), 0); await jobSays('Not set');
}

// Beside it, a page people can open to set this up: the same kind of field, under the same rules. On a person's Connect page (their
// own, and the manager's view of it) a device whose app keeps its own copy of the Home rows gets one quiet line, which ends with a
// link to that page once one is set. No line for any other app. (Two devices made here in the local database.)
{
  const item = owner.locator('.server-field', {hasText: 'A page people can open to set this up'}), field = owner.getByLabel('Page people can open to set this up'), save = item.getByRole('button', {name: 'Save'}), PAGE = 'https://pages.three.example/set-up';
  await openServer(owner, 'Refresh address'); await item.getByText('If the address above belongs to something people sign up to themselves, put its page here. It is offered to people whose apps need it.', {exact: true}).waitFor();
  assert.equal(await field.inputValue(), ''); assert.equal(await item.getByRole('button').count(), 0);
  sqlLocal("INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created) SELECT 'made-nv', 'made-nv', id, 'ada', 'made-nv', 'NUVIO', 'Hall TV', unixepoch(), unixepoch() FROM hubs; INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created) SELECT 'made-st', 'made-st', id, 'ada', 'made-st', 'Strand', 'Desk Mac', unixepoch(), unixepoch() FROM hubs");
  const LINE = 'This app only shows new rows after its libraries are refreshed.', device = (page, app) => page.locator('.feed li', {hasText: `${app} ·`}), line = (page, app) => device(page, app).locator('small.keeps-rows');
  const seen = async (page, to, linked) => {
    await page.goto(BASE + to); await page.reload(); await device(page, 'Strand').waitFor(); await line(page, 'NUVIO').waitFor();
    assert.equal(await page.locator('small.keeps-rows').count(), 1, 'only beside the app it is about'); assert.equal(await line(page, 'Strand').count(), 0);
    const link = line(page, 'NUVIO').getByRole('link', {name: 'Set up automatic refresh'});
    if (!linked) {assert.equal(await line(page, 'NUVIO').textContent(), LINE); assert.equal(await link.count(), 0); return;}
    assert.equal(await line(page, 'NUVIO').textContent(), `${LINE} Set up automatic refresh`); assert.deepEqual([await link.getAttribute('href'), await link.getAttribute('target'), await link.getAttribute('rel')], [PAGE, '_blank', 'noopener noreferrer']);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'nothing runs off the side');
  };
  await seen(guest, '/#/me/connect', false); if (shots) {await line(guest, 'NUVIO').scrollIntoViewIfNeeded(); await guest.screenshot({path: `${shots}/real-16f-devices-line-phone.png`});}
  await seen(owner, '/#/person/ada/connect', false);
  await owner.goto(BASE + '/#/hub/status'); await openServer(owner, 'Refresh address'); await item.waitFor();
  await field.fill('http://pages.three.example/set-up'); await save.click(); await toast(owner).filter({hasText: 'The address must start with https://.'}).waitFor();
  await field.fill(PAGE); await save.click(); await toast(owner).filter({hasText: 'Page saved'}).waitFor(); await save.waitFor({state: 'detached'}); assert.equal(await field.inputValue(), PAGE);
  assert.equal(await owner.getByLabel('Address to call when Home changes').inputValue(), '', 'the address is its own');
  if (shots) {await item.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/real-16f-notice-page-phone.png`}); await owner.setViewportSize({width: 1280, height: 900}); await item.scrollIntoViewIfNeeded(); await owner.waitForTimeout(300); await owner.screenshot({path: `${shots}/real-16f-notice-page-wide.png`}); await owner.setViewportSize({width: 390, height: 844});}
  await seen(guest, '/#/me/connect', true); if (shots) {await line(guest, 'NUVIO').scrollIntoViewIfNeeded(); await guest.screenshot({path: `${shots}/real-16f-devices-link-phone.png`}); await guest.setViewportSize({width: 1280, height: 900}); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/real-16f-devices-link-wide.png`}); await guest.setViewportSize({width: 390, height: 844});}
  await seen(owner, '/#/person/ada/connect', true);
  // Replaced, then emptied and saved: asked first, and the line goes back to the sentence alone.
  await owner.goto(BASE + '/#/hub/status'); await openServer(owner, 'Refresh address'); await item.waitFor(); await field.fill(PAGE + '-2'); await save.click(); await toast(owner).filter({hasText: 'Page replaced'}).waitFor(); await save.waitFor({state: 'detached'});
  await field.fill(''); await save.click(); const sure = owner.getByRole('dialog', {name: 'Remove the page?'}); await sure.getByText('People are no longer offered it.', {exact: true}).waitFor();
  await sure.getByRole('button', {name: 'Remove', exact: true}).click(); await toast(owner).filter({hasText: 'Page removed'}).waitFor(); assert.equal(await field.inputValue(), '');
  await seen(guest, '/#/me/connect', false);
  sqlLocal("DELETE FROM devices WHERE id IN ('made-nv', 'made-st')");
}

// Back as the manager: Ada shows as joined, and the playback change stuck.
await owner.goto(BASE + '/#/person/ada/settings'); await owner.reload(); await owner.getByText(/Family · joined/).waitFor();
assert.equal(await owner.getByRole('switch', {name: 'Change playback'}).getAttribute('aria-checked'), 'true');
// Saving says so as soon as the hub has it. The apps catch up beside the page (held here until let go): a second change made
// meanwhile is saved at once and is still there when they are done, and a problem bringing them in step is said plainly.
const can = async () => owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people.find(person => person.id === 'ada').can);
// Whether her saved rows hold five pick places, all on, in a save made after `since` (her version then): her Home holds five from
// the start, so only a later save says the one she removed and showed again was kept.
const adaV = async () => owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people.find(person => person.id === 'ada').v);
const placesSaved = async since => {const ada = (await stateOf(owner)).people.find(person => person.id === 'ada'); return ada.v > since && ada.rows?.filter(row => /^(for-you-|right-now)/.test(row.id) && row.on).length === 5;};
const was = await can(), apps = owner.locator('.toast .apps'), toggle = name => owner.getByRole('switch', {name}).click();
let letGo, answer = {state: 'ok'}, syncs = 0;
await owner.route('**/api/sync', async route => {syncs++; await new Promise(done => {letGo = done;}); await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(answer)});});
// Adding a row changes Home, so Add goes with Arrange: turning Arrange off holds Add off too.
assert.ok(was.arrange && was.add);
await toggle('Add their own rows'); await toast(owner).filter({hasText: 'Saved'}).waitFor(); await apps.filter({hasText: 'Apps catching up…'}).waitFor();
await toggle('Arrange their Home');
for (let i = 0; i < 40 && (await can()).arrange === was.arrange; i++) await owner.waitForTimeout(150);
assert.deepEqual(await can(), {...was, arrange: false, add: false}, 'both changes saved while the apps were still catching up');
assert.equal(syncs, 1, 'one run at a time'); letGo();
// The second change asked for one more run after the first.
for (let i = 0; i < 40 && syncs < 2; i++) await owner.waitForTimeout(100);
assert.equal(syncs, 2); letGo(); await apps.filter({hasText: 'Apps up to date'}).waitFor(); await shot(owner, '17-apps-up-to-date');
assert.equal(await owner.getByRole('switch', {name: 'Arrange their Home'}).getAttribute('aria-checked'), 'false', 'the page kept the second change');
assert.ok(await owner.getByRole('switch', {name: 'Add their own rows'}).isDisabled()); await owner.getByText('Turn on Arrange their Home first.').waitFor();
// On her own page, without the permission to add rows: a quiet line where the button would be, instead of nothing.
await guest.goto(BASE + '/#/me/home'); await guest.reload(); await guest.locator('.rows li').first().waitFor();
assert.equal(await guest.getByRole('button', {name: '+ Add a row'}).count(), 0); assert.equal(await guest.locator('.add-hint').textContent(), 'Adding rows is turned off for you. Your manager can turn it on.');
if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/real-sync-9-add-row-hint-${width < 600 ? 'phone' : 'wide'}.png`});} await guest.setViewportSize({width: 390, height: 844});
// Someone saved with Add on and Arrange off before the two went together (made here in the local database) gets no Add row: the
// hub would refuse what it adds. The line says it is changing Home that is off.
sqlLocal(`UPDATE people SET data = json_set(data, '$.can.add', json('true')) WHERE id = 'ada'`);
await guest.goto(BASE + '/#/me/home'); await guest.reload(); await guest.locator('.rows li').first().waitFor();
assert.equal(await guest.getByRole('button', {name: '+ Add a row'}).count(), 0, 'no Add row without Arrange'); assert.equal(await guest.locator('.add-hint').textContent(), 'Changing Home is turned off for you. Your manager can turn it on.');
// Kinds of pick are part of Home, so they go with Arrange too (learned:D-PE-5): shown as they are, with no drag, switch or reset, and
// the same line.
const lockedKinds = guest.locator('.kinds-card'); await lockedKinds.locator('ol.kinds > li').first().waitFor();
assert.equal(await lockedKinds.locator('.kinds-hint').textContent(), 'Changing Home is turned off for you. Your manager can turn it on.');
assert.deepEqual([await lockedKinds.getByRole('switch').count(), await lockedKinds.locator('.grip').count(), await lockedKinds.locator('button.from').count()], [0, 0, 0], 'Kinds of pick read only without Arrange');
answer = {state: 'error', message: 'AIOStreams did not answer. Your changes are saved here and will be sent on the next try.'};
await toggle('Arrange their Home'); await toast(owner).filter({hasText: 'Saved'}).waitFor();
for (let i = 0; i < 40 && syncs < 3; i++) await owner.waitForTimeout(100);
letGo(); await apps.filter({hasText: 'AIOStreams did not answer'}).waitFor(); await shot(owner, '17b-apps-note');
await owner.unroute('**/api/sync'); await apps.click(); assert.equal(await apps.count(), 0, 'a note goes when tapped');
await toggle('Add their own rows'); for (let i = 0; i < 40 && (await can()).add !== was.add; i++) await owner.waitForTimeout(150);
assert.deepEqual(await can(), was);
// Where you watch (owner, 30 Dec: learned:D-RC-3): automatic shows the country worked out from her plays, until she picks another; Automatic
// takes her back. Her manager picks for her on her Settings. Under a content limit she sees it, with why, and the hub refuses hers.
{
  const hubId = sqlLocal('SELECT id FROM hubs LIMIT 1')[0].results[0].id, limitWas = sqlLocal("SELECT json_extract(data, '$.settings.limit') AS limit_ FROM people WHERE id = 'ada'")[0].results[0].limit_;
  const country = async () => (await stateOf(owner)).people.find(person => person.id === 'ada').country, becomes = async want => {for (let i = 0; i < 40 && await country() !== want; i++) await owner.waitForTimeout(150); assert.equal(await country(), want);};
  const limit = value => sqlLocal(value ? `UPDATE people SET data = json_set(data, '$.settings.limit', '${value}') WHERE id = 'ada'` : "UPDATE people SET data = json_remove(data, '$.settings.limit') WHERE id = 'ada'");
  sqlLocal(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES ('${hubId}', 'ada', 'country', 1, 'NG') ON CONFLICT (hub, person, kind) DO UPDATE SET items = excluded.items`); limit('all');
  await guest.goto(BASE + '/#/me/you'); await guest.reload();
  const mine = guest.getByRole('combobox', {name: 'Where you watch', exact: true}); await mine.waitFor();
  assert.deepEqual([await mine.inputValue(), await mine.locator('option:checked').textContent()], ['', 'Automatic: Nigeria']);
  await guest.getByText(/^Nigeria, from where you watch\. Your Trending rows and your daily Top 10 and New to stream rows follow it\. /).waitFor(); await shot(guest, 'where-you-watch');
  await mine.selectOption({label: 'Ghana'}); await toast(guest).filter({hasText: 'Where you watch: Ghana'}).waitFor(); await becomes('GH');
  await guest.getByText(/Automatic is Nigeria, from where you watch\.$/).waitFor(); assert.equal(await mine.inputValue(), 'GH');
  await mine.selectOption(''); await toast(guest).filter({hasText: 'Where you watch: automatic, Nigeria'}).waitFor(); await becomes(undefined);
  // Her manager, on her Settings, under Watching.
  await owner.goto(BASE + '/#/person/ada/settings'); await owner.reload();
  const theirs = owner.getByRole('combobox', {name: 'Where they watch', exact: true}); await theirs.waitFor(); await owner.getByText(/^Nigeria, from where they watch\. Their Trending rows /).waitFor();
  await theirs.selectOption({label: 'United Kingdom'}); await toast(owner).filter({hasText: 'Where Ada watches: United Kingdom'}).waitFor(); await becomes('GB');
  // Under a content limit: hers to see, with why, and the manager's alone to change.
  limit('kids'); await guest.reload(); await guest.getByText('Set by the manager while you have a content limit: its age ratings go by where you watch, as do your daily Top 10 and New to stream rows.', {exact: true}).waitFor();
  assert.equal(await mine.count(), 0); assert.equal(await guest.locator('.where-value').textContent(), 'United Kingdom'); await shot(guest, 'where-you-watch-limited');
  assert.equal(await guest.evaluate(async () => (await fetch('/api/people/ada/country', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({country: 'GH'})})).status), 403); assert.equal(await country(), 'GB');
  await owner.reload(); await owner.getByText(/Only you can change it while Ada has a content limit\.$/).waitFor();
  await theirs.selectOption(''); await toast(owner).filter({hasText: 'Where Ada watches: automatic, Nigeria'}).waitFor(); await becomes(undefined);
  limit(limitWas); sqlLocal(`DELETE FROM rows_cache WHERE hub = '${hubId}' AND person = 'ada' AND kind = 'country'`);
  await owner.reload(); await owner.getByRole('switch', {name: 'Arrange their Home'}).waitFor(); await guest.goto(BASE + '/#/me/home');
}
// Picked rows: five on every Home. Add row offers another, saying how many are on Home. Someone who arranges but cannot add switches
// one off and on again in its place, as anyone does (learned:D-HM-3).
await guest.reload(); const places = guest.locator('.rows .row[data-place]:not(.off)'); await places.first().waitFor(); assert.equal(await places.count(), 5);
const offered = await adding(guest, '6f-add-row-for-you');
await offered.getByRole('button', {name: /^Another daily row\s*The best of what’s picked for you each day, from what you watch and what’s going on in film\. Empty on a day with nothing good enough · 5 on Home$/}).waitFor();
// It is the first thing in the sheet, above the add by link and every list; at 390 px nothing is wider than the page.
{const mine = await offered.getByRole('button', {name: /^Another daily row/}).boundingBox();
  assert.equal(guest.viewportSize().width, 390);
  for (const below of [offered.getByRole('button', {name: '+ Add a list by link', exact: true}), offered.getByRole('heading', {name: 'Ready-made rows'})]) assert.ok(mine.y + mine.height < (await below.boundingBox()).y, 'above the rest');
  assert.equal(await offered.locator('.quick-rows').evaluate(list => [...list.querySelectorAll('button')].some(button => button.scrollWidth > button.clientWidth) || document.documentElement.scrollWidth > innerWidth), false, 'nothing wider than the page');} await offered.getByRole('button', {name: 'Close'}).click();
await toggle('Add their own rows'); for (let i = 0; i < 40 && (await can()).add; i++) await owner.waitForTimeout(150);
await guest.reload(); await places.first().waitFor(); assert.equal(await guest.getByRole('button', {name: '+ Add a row'}).count(), 0);
// A built-in pick place has no Remove in its sheet: its switch is the way off.
const before = await adaV(), firstPlace = await guest.locator('.rows .row[data-place]').first().getAttribute('data-place'), asleep = guest.locator(`.rows .row[data-place="${firstPlace}"]`);
await asleep.getByRole('button', {name: /^(Edit|About) /}).dispatchEvent('click'); assert.equal(await guest.locator('dialog.sheet').getByRole('button', {name: 'Remove'}).count(), 0); await guest.locator('dialog.sheet').getByRole('button', {name: 'Close'}).click();
await asleep.getByRole('switch').click(); await toast(guest).filter({hasText: 'is off Home'}).waitFor(); assert.equal(await places.count(), 4);
// Off, it stays where it was, greyed, its switch there to put it back.
await guest.locator('.rows .row[data-place].off').waitFor(); assert.equal(await guest.locator('.rows .row[data-place]').first().getAttribute('data-place'), firstPlace, 'in its place');
// (Saved before it is switched on again: the page sends a change a moment after it is made, and one undone within that moment is no
// change at all, with nothing to save.)
for (let i = 0; i < 40 && (await adaV()) <= before; i++) await guest.waitForTimeout(150); assert.ok((await adaV()) > before, 'switching off is saved');
await asleep.scrollIntoViewIfNeeded(); await shot(guest, 'home-9-switched-off-member');
await asleep.getByRole('switch').click(); await toast(guest).filter({hasText: 'is on Home'}).waitFor();
assert.equal(await places.count(), 5); await guest.unroute('**/api/state');
// Saved with all five on. Her saves moved her version on, so the manager's page reads it again before the next change.
for (let i = 0; i < 40 && !(await placesSaved(before)); i++) await owner.waitForTimeout(150);
assert.ok(await placesSaved(before), 'the place shown again is saved'); await owner.reload(); await owner.getByRole('switch', {name: 'Add their own rows'}).waitFor(); await toggle('Add their own rows'); for (let i = 0; i < 40 && !(await can()).add; i++) await owner.waitForTimeout(150);
assert.deepEqual(await can(), was);
// Someone with no account at all who has watched something here (the page is told so): New for you is theirs too, in the list,
// switched off as it starts, saying it comes from what they watched here and how it is put together. Up Next is not offered: their
// app's own Next Up covers what they play here (learned:D-RW-1). With an MDBList
// key, New for you says the watchlist counts too. Services and Genres say what order their titles are in: the lists'
// own, or under a content limit, for a service, the most popular on TMDB.
const plainly = (extra = {}) => async route => {const response = await route.fetch(), body = await response.json(), me = body.hub.people[0];
  Object.assign(me, {history: null, trakt: false, lists: false, listsKept: false, played: true, matching: null, hearts: null, rows: null, picks: {}, home: [], ...extra}); await route.fulfill({response, json: body}).catch(() => {});};
const saidOff = async name => [await offRow(name).locator('.whence').textContent(), await saidIn(name)];
const GENRES_MIXED = 'A tile for each genre or theme, movies and shows in turn. Most start with a public list mixed with TMDB’s most popular and well rated in that genre, the list counting twice, worked out once a day. The rest, and what comes after, is the list in its own order, or TMDB’s most popular first. Some have only movies, or only shows.';
const GENRES_SAY = 'A tile for each genre or theme. Each opens the movies and shows in it, in turn, in the order their source has them: a public list’s, or TMDB’s most popular first. Some have only movies, or only shows.';
const saidIn = async name => {await guest.locator('.rows li', {hasText: name}).first().getByRole('button', {name: 'Edit'}).click(); const text = await guest.locator('dialog.sheet .about-row').textContent(); await closeSheet(); return text;};
await guest.route('**/api/state', plainly()); await guest.goto(BASE + '/#/me/home'); await guest.reload(); await guest.locator('.rows li').first().waitFor();
assert.deepEqual(await saidOff('New for you'), ['From your activity', 'New episodes of shows you watch or download in your apps, newest first, checked once a day. A show leaves once you start the new episode.']);
const noNext = async () => {await offRow('New for you').waitFor(); return guest.locator('.rows .row', {has: guest.locator('h3', {hasText: /^Up Next$/})}).count();};
assert.equal(await noNext(), 0, 'Up Next is not offered without Trakt');
assert.equal(await saidIn('Services'), 'A tile for each streaming service, movies and shows in turn. Most start with what’s on top on it in the US, worked out once a day: its Top 10, its most popular and well rated, what’s new on it and what’s trending. The rest, and what comes after, is a public list in its own order, or TMDB’s most popular first.');
assert.equal(await saidIn('Genres'), GENRES_MIXED);
assert.equal(await saidIn('Mixed Genre Collections'), 'A tile for each theme, each opening a public list of movies and shows on that theme, in that list’s own order.');
if (shots) {await guest.locator('.rows li', {hasText: 'Services'}).first().getByRole('button', {name: 'Edit'}).click(); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/real-21b-by-service-about-phone.png`}); await closeSheet();}
await guest.unroute('**/api/state'); await guest.route('**/api/state', plainly({listsKept: true, settings: {limit: 'teen'}})); await guest.reload(); await guest.locator('.rows li').first().waitFor();
assert.deepEqual(await saidOff('New for you'), ['From your activity', 'New episodes of shows you watch or download in your apps or have on your MDBList, and watchlist movies now out to stream. Newest first, checked once a day. A title leaves once you start it.']);
assert.equal(await noNext(), 0, 'nor with MDBList alone');
assert.equal(await saidIn('Services'), 'A tile for each streaming service. Each opens the movies and shows on that service that fit the content limit, in turn, the most popular on TMDB first.');
assert.equal(await saidIn('Genres'), GENRES_SAY);
await guest.unroute('**/api/state'); await guest.reload(); await guest.locator('.rows li').first().waitFor();
// On her own Home the rows that change on their own say when (times made here, an hour ago, as this hub picks nothing): For you
// places when they change next, or that they are kept; My lists when it was checked; rows always current say nothing.
// Each one's Edit sheet asks the hub for something now, answered here too. Nothing is saved while these made-up rows are shown.
const hourAgo = Math.floor(Date.now() / 1000) - 3600, seen = Math.floor(Date.now() / 1000) - 2 * 86400, shelfRow = {id: 'trakt-lists', title: 'My lists', kind: 'Collection · 2 lists', source: 'Trakt · your lists', origin: 'own', on: true};
// The lists she liked have a row of their own; each row shows its own lists' pictures. New for you is switched on here too.
const likedRow = {id: 'trakt-liked-lists', title: 'Lists I liked', kind: 'Collection · 1 list', source: 'Trakt · lists you liked', origin: 'own', on: true}, shelfTiles = [{id: 'trakt-mine.501', title: 'Heist nights', image: '/art/fusion-starter-kit/apple-tv-d581cf1f.jpg'}, {id: 'trakt-mine.502', title: 'Rainy days', image: '/art/fusion-starter-kit/netflix-d77da5e1.jpg'}, {id: 'trakt-liked.777', title: 'Sunday westerns', image: '/art/fusion-starter-kit/disney-39bd365c.jpg', liked: true}];
// Her picks today, as the hub tells it: each place's pick, what it came from and how it scored, seven other options, two kinds with
// nothing; one place with nothing good enough today.
const forYouDetail = {places: {'for-you-1': {key: 'because:m27205', kind: 'because', name: 'Because you watched Inception', why: {title: 'Inception', seen}, seed: 'm27205', parts: {K: 20, A: 33, T: 0, Q: 5, F: 0}, score: 58},
    'for-you-2': {key: 'series:263', kind: 'series', name: 'More from The Dark Knight', why: {title: 'The Dark Knight', seen, more: 2}, seed: 'm155', keep: true, parts: {K: 24, A: 30, T: 0, Q: 3, F: 0}, score: 57},
    'right-now': {key: 'remember:11', kind: 'remember', name: 'Remembering Ada Vale', why: {title: 'Ada Vale', seen, n: 2}, seed: 'p11', parts: {K: 16, A: 20, T: 26, Q: 5, F: 0}, score: 67}},
  options: [{key: 'because:s1396', kind: 'because', name: 'Because you watched Breaking Bad', why: {title: 'Breaking Bad', seen: seen - 3 * 86400}, seed: 's1396', parts: {A: 28, Q: 5, F: -5}},
    {key: 'ahead:5100', kind: 'ahead', name: 'Before Sand: Part Three', why: {title: 'Sand: Part Three', seen: seen + 20 * 86400, more: 2, out: new Date((seen + 20 * 86400) * 1000).toISOString().slice(0, 10)}, parts: {T: 20, Q: 3}},
    {key: 'because:m550', kind: 'because', name: 'Because you watched Fight Club', why: {title: 'Fight Club', seen: seen - 9 * 86400}, seed: 'm550', parts: {A: 20, Q: 5}},
    {key: 'crew:525', kind: 'crew', name: 'Christopher Nolan, director of Inception', why: {title: 'Inception', seen, who: 'Christopher Nolan'}, seed: 'm27205', parts: {A: 21.5, Q: 4, F: -5}},
    {key: 'top10:movie', kind: 'top10', name: 'Top 10 movies on Netflix in Nigeria', why: {title: 'Nigeria', who: 'Netflix'}, parts: {T: 15, Q: 4.5}},
    {key: 'genres:18', kind: 'genres', name: 'Drama movies for you', why: {title: 'Drama'}, parts: {A: 15, Q: 4}}, {key: 'different:37', kind: 'different', name: 'Something different: Western movies', why: {title: 'Western'}, parts: {A: 15, Q: 5}}],
  none: {pickup: 'none', seasonal: 'off'}, never: [{seed: 'm680', title: 'Pulp Fiction'}]};
// (Her day as told above, by the order as it is after "Less Because you watched" (Because after the series): each kind with what it
// gives today and the rows it is on (three of a kind at most, each named), or why it has none, by the picker's own rules (no row left:
// every row went to a kind above it);
// Best of the year: nothing of hers in its weeks, or back from 15 December out of them, YEAR. Her kept series is Row 3. The release
// has nothing of hers (A 0), so with rows of her own on Home it goes just after the first, her kept series, and the rows above it move
// up one (learned:D-PK-12).)
const KINDS_TODAY = [['Before a big release', 'Sand: Part Three', '', 'Row 4'], ['Remembering someone', 'Ada Vale', '', 'Row 1'], ['More from a movie series', 'The Dark Knight', '', 'Row 3 · kept'],
  ['Because you watched', '', '', 'Row 2 Inception, Row 5 Breaking Bad'], ['Pick back up', '', 'Nothing left partway in the last year', ''], ['Seasonal', '', 'From the next pick', ''], ['Best of the year', '', 'YEAR', ''],
  ['More with an actor', '', 'No actor in two of your latest films or shows with enough left to watch', ''], ['More from a director', 'Christopher Nolan', 'No row left today', ''], ['New to stream', '', 'Too little new out to stream', ''],
  ['Top 10', 'Movies on Netflix in Nigeria', 'No row left today', ''], ['Your genres', 'Drama', 'No row left today', ''], ['Something different', 'Western', 'No row left today', ''], ['Someone in the news', '', 'Off', '']];
// More from a director dragged to the top: Row 1, and every kind after it a row down (the kept series stays at Row 3).
const DRAGGED = {'More from a director': 'Row 1', 'Before a big release': 'Row 2', 'More from a movie series': 'Row 3 · kept', 'Remembering someone': 'Row 4', 'Because you watched': 'Row 5'};
const forYouState = shelf => async route => {const response = await route.fetch(), body = await response.json(), me = body.hub.people[0]; body.hub.forYouHour = 5;
  // (Her two rows of lists, added on her Home, first; New for you switched on there: as her changes, data.ts HomeChange.)
  Object.assign(me, {...(shelf ? {home: [...(me.home ?? []).filter(change => !['trakt-lists', 'trakt-liked-lists', 'new-for-you'].includes(change.id)), {id: 'trakt-lists', added: shelfRow, after: null}, {id: 'trakt-liked-lists', added: likedRow, after: 'trakt-lists'}, {id: 'new-for-you', on: true}], shelfAt: hourAgo, shelfTiles} : {}), pickedAt: hourAgo, forYouDetail, forYou: Object.fromEntries(Object.entries(forYouDetail.places).map(([place, pick]) => [place, pick.name])), forYouKinds: Object.fromEntries(Object.entries(forYouDetail.places).map(([place, pick]) => [place, pick.kind]))});
  await route.fulfill({response, json: body}).catch(() => {});};
await guest.route('**/api/state', forYouState(true));
const askedNow = [];
for (const path of ['**/api/people/ada/foryou/*', '**/api/people/ada/shelf']) await guest.route(path, route => {askedNow.push([new URL(route.request().url()).pathname, route.request().postDataJSON()]); return route.fulfill({status: 200, contentType: 'application/json', body: '{}'});});
// A row by its name (a picked row's is what it holds today).
await guest.reload(); const rowOf = title => guest.locator('.rows .row', {has: guest.locator('h3', {hasText: new RegExp(`^${title}`)})});
// The two rows of her Trakt lists: the pill says they are from her Trakt, so the name need not. Their line says when they were checked.
await rowOf('My lists').getByText(/^Lists checked (yesterday )?at .+ · next check (today|tomorrow)$/).waitFor(); await rowOf('My lists').locator('.whence').getByText('Your Trakt', {exact: true}).waitFor();
await rowOf('Lists I liked').getByText(/^Lists checked /).waitFor(); await rowOf('Lists I liked').locator('.whence').getByText('Your Trakt', {exact: true}).waitFor();
assert.deepEqual([await rowOf('My lists').locator('.covers span').count(), await rowOf('Lists I liked').locator('.covers span').count()], [2, 1], 'each row shows its own lists');
// Each a stack of its lists' pictures, as the apps show them (learned:D-HM-2): one list, a stack of one.
{const [one, two] = await rowOf('My lists').locator('.row-art .covers span').evaluateAll(all => all.map(span => span.getBoundingClientRect())); assert.ok(two.left > one.left && two.top > one.top, 'stacked');}
if (shots) for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await rowOf('My lists').scrollIntoViewIfNeeded(); await guest.waitForTimeout(300); await guest.screenshot({path: `${shots}/row-art-my-lists-${width}.png`});}
if (shots) await guest.setViewportSize({width: 390, height: 844});
await rowOf('New for you').getByText('Movies & shows, newest first', {exact: true}).waitFor(); // (Her Trakt, and whatever else of hers adds to the row: her MDBList, and her watching here while her Trakt sync is off.)
await rowOf('New for you').locator('.whence').getByText('From your activity', {exact: true}).waitFor();
assert.match(await rowOf('Up Next').count() ? await rowOf('Up Next').locator('.whence').textContent() : 'From your activity', /^From your activity$/);
// Trending Movies, with no limit, is named for where she watches (her country's streaming Top 10s, else the world's) and says so
// (learned:D-RC-2); a public row has no pill.
await rowOf('Most watched movies in ').getByText(/^Movies · Streaming Top 10s$/).waitFor(); assert.equal(await rowOf('Most watched movies in ').locator('.whence').count(), 0, 'a public row has no pill');
assert.match(await rowOf('Most watched movies in ').locator('h3').first().textContent(), /^Most watched movies in (the world|[A-Z][\w ]+)/); assert.equal(await rowOf('Trending Movies').count(), 0, 'named for the place, not as the hub names it');
await guest.locator('.rows').scrollIntoViewIfNeeded(); await both(guest, 'unwatch-home-pills', guest.locator('.rows'));
await both(guest, '18f-home-new-rows', rowOf('New for you'));
// A picked row is named by what it holds today; its line says why, and when it picks again, or that it is kept. A place with nothing
// good enough today says so, and is on none of her apps.
await rowOf('Because you watched Inception').getByText(/^You watched Inception on [A-Z][a-z]+day · picks again (at \d.+|tomorrow at \d.+|soon)$/).waitFor();
await rowOf('More from The Dark Knight').getByText('You watched The Dark Knight · 2 more out · kept', {exact: true}).waitFor();
await rowOf('Today’s pick').first().getByText(/^No pick today, picks again (at \d.+|tomorrow at \d.+|soon|each day)$/).waitFor();
// Each daily row says so in a pill before its switch (a switch like any row's), by the number Kinds of pick gives it ("Row 2" there is "Daily · Row 2"
// here), an empty one too: one system. A row named by its pick says "Daily"; one with nothing today is "Today's pick", and its pill
// the number alone, so the day is never said twice.
{const places = await guest.locator('.rows .row[data-place]').evaluateAll(rows => rows.map(row => [row.querySelector('h3').textContent, row.querySelector('.mark.picked').textContent]));
  assert.ok(places.length >= 3); assert.deepEqual(places.map(([name, pill]) => pill), places.map(([name], n) => `${name === 'Today’s pick' ? '' : 'Daily · '}Row ${n + 1}`));
  assert.ok(places.some(([name]) => name === 'Today’s pick') && places.some(([name]) => name !== 'Today’s pick'), 'both kinds of place here');
  assert.deepEqual(await guest.locator('.rows .row[data-place]').evaluateAll(rows => rows.map(row => row.querySelectorAll('[role=switch]').length === 1 && !!(row.querySelector('.mark.picked').compareDocumentPosition(row.querySelector('[role=switch]')) & Node.DOCUMENT_POSITION_FOLLOWING))), places.map(() => true), 'one switch each, after its pill'); assert.equal(await guest.locator('.rows .row:not([data-place]) .mark.picked').count(), 0);
  const rows = places.map(([, pill]) => pill.replace(/^Daily · /, '')), kinds = await guest.locator('.kinds .mark:not(.below)').allTextContents(); assert.ok(kinds.length); for (const mark of kinds) assert.ok(rows.includes(mark.replace(/ · kept$/, '')), mark);}
// What is going on is one of her picks like the rest: its sheet says why, what else she could have, and how to have less of it.
{
  await rowOf('Remembering Ada Vale').getByText(/^You’ve seen 2 of their films · died .+ · picks again /).waitFor();
  await rowOf('Remembering Ada Vale').scrollIntoViewIfNeeded(); await both(guest, '18g-right-now-row', rowOf('Remembering Ada Vale'));
  await rowOf('Remembering Ada Vale').locator('.row-open').click(); const nowSheet = guest.getByRole('dialog', {name: 'Daily row'});
  await nowSheet.getByText(/^Ada Vale died on \w+ \w+\.$/).waitFor(); await nowSheet.getByRole('button', {name: 'Keep “Remembering Ada Vale”'}).waitFor();
  await nowSheet.getByRole('button', {name: 'Not from Ada Vale again'}).waitFor(); await nowSheet.getByRole('button', {name: 'Less “Remembering someone”'}).waitFor();
  await both(guest, '18g-right-now-sheet', nowSheet); await nowSheet.getByRole('button', {name: 'Close'}).click();
}
assert.ok(!/picked|checked|changes/.test(await rowOf('Most watched movies in ').locator('p').first().textContent()), 'a row always current says nothing of times');
await rowOf('My lists').scrollIntoViewIfNeeded(); await shot(guest, '18-home-times');
// A picked row's sheet tells the row's story: one of the day's best recommendations, what it is today and why, when it picks again (keep it,
// and it stays), then the day's other options, the best five, those good enough first, each with why, the kinds with nothing today
// and why, and less like it. The kind's name is said once.
const placeSheet = guest.getByRole('dialog', {name: 'Daily row'}), story = placeSheet.locator('.story');
await rowOf('Because you watched Inception').getByRole('button', {name: 'Edit'}).click();
await story.getByText(/^This row takes one of the day’s best recommendations for you, from what you watch and what’s going on in film\. Today it’s “Because you watched Inception”: you watched Inception on [A-Z][a-z]+day\.$/).waitFor();
await story.getByText(/^You watched it on [A-Z][a-z]+day\.$/).waitFor(); await story.getByText(/^(Tomorrow at .+|At .+|Soon) it picks again, and it could be any kind, or nothing if nothing is good enough\. After you finish something, your daily rows are worked out again, up to three times a day\.$/).waitFor();
assert.equal((await story.locator('p').allTextContents()).join(' ').match(/Because you watched/g).length, 1, await story.textContent());
assert.deepEqual(await placeSheet.locator('.options strong').allTextContents(), ['Because you watched Breaking Bad', 'Before Sand: Part Three', 'Because you watched Fight Club', 'Christopher Nolan, director of Inception', 'Top 10 movies on Netflix in Nigeria'], 'five, good enough first');
await placeSheet.getByRole('button', {name: /^Christopher Nolan, director of Inception\s*More from a director · Christopher Nolan directed Inception, which you watched on [A-Z][a-z]+day$/}).waitFor();
await placeSheet.getByText('Not available today').click(); await placeSheet.locator('.none li', {hasText: 'Pick back up'}).getByText('Nothing left partway in the last year').waitFor(); await placeSheet.locator('.none li', {hasText: 'Seasonal'}).getByText('Switched off').waitFor();
const sheetShots = async name => {if (!shots) return; for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await guest.waitForTimeout(300); const body = guest.locator('.sheet-body');
  await body.evaluate(element => {element.scrollTop = 0;}); await guest.screenshot({path: `${shots}/real-${name}-${width < 600 ? 'phone' : 'wide'}.png`});
  await body.evaluate(element => {element.scrollTop = element.scrollHeight;}); await guest.screenshot({path: `${shots}/real-${name}-${width < 600 ? 'phone' : 'wide'}-end.png`});} await guest.setViewportSize({width: 390, height: 844});};
await story.getByRole('button', {name: 'Keep “Because you watched Inception”'}).waitFor(); await placeSheet.getByRole('button', {name: 'Not from Inception again'}).waitFor(); await placeSheet.getByRole('button', {name: 'Less “Because you watched”'}).waitFor();
await sheetShots('18b-for-you-sheet');
await placeSheet.getByRole('button', {name: /^Top 10 movies on Netflix in Nigeria/}).click(); await toast(guest).filter({hasText: '“Top 10 movies on Netflix in Nigeria” is on this row now. Your apps have it in a few minutes.'}).waitFor();
await rowOf('Because you watched Inception').getByRole('button', {name: 'Edit'}).click(); await placeSheet.getByRole('button', {name: 'Keep “Because you watched Inception”'}).click(); await toast(guest).filter({hasText: 'Kept. It stays until you let it change.'}).waitFor();
// The kept row offers to let it change again; a title left out goes for good.
const keptSheet = guest.getByRole('dialog', {name: 'Daily row'});
await rowOf('More from The Dark Knight').getByRole('button', {name: 'Edit'}).click(); await keptSheet.getByRole('button', {name: 'Let it change again'}).waitFor();
await story.getByText('Kept: it stays “More from The Dark Knight” until you let it change.', {exact: true}).waitFor(); await story.getByText(/^You watched The Dark Knight on [A-Z][a-z]+day\. 2 more films in the series are out\.$/).waitFor();
if (shots) await guest.screenshot({path: `${shots}/real-18d-for-you-kept-phone.png`}); await keptSheet.getByRole('button', {name: 'Not from The Dark Knight again'}).click(); await toast(guest).filter({hasText: 'Nothing more from “The Dark Knight”. Your apps have it in a few minutes.'}).waitFor();
// A pick made before reasons were kept says only what it is and when it picks again, never its kind a second time.
const inception = forYouDetail.places['for-you-1']; forYouDetail.places['for-you-1'] = {key: 'because:s60574', kind: 'because', name: 'Because you watched Peaky Blinders', seed: 's60574'};
await guest.reload(); await rowOf('Because you watched Peaky Blinders').getByRole('button', {name: 'Edit'}).click();
await story.getByText('This row takes one of the day’s best recommendations for you, from what you watch and what’s going on in film. Today it’s “Because you watched Peaky Blinders”.', {exact: true}).waitFor();
assert.equal(await story.locator('p').count(), 2, await story.textContent()); assert.equal((await story.locator('p').allTextContents()).join(' ').match(/Because you watched/g).length, 1, await story.textContent());
if (shots) {await guest.locator('.sheet-body').evaluate(element => {element.scrollTop = 0;}); await guest.screenshot({path: `${shots}/real-18e-for-you-no-reason-phone.png`});}
await placeSheet.getByRole('button', {name: 'Close'}).click(); forYouDetail.places['for-you-1'] = inception; await guest.reload();
await rowOf('My lists').getByRole('button', {name: 'Edit'}).click(); await guest.getByRole('button', {name: 'Check my lists now'}).waitFor(); await shot(guest, '18c-check-lists');
assert.equal(await guest.locator('dialog.sheet .about-row').textContent(), 'Your own Trakt lists, a tile for each. Opening a tile shows that list. Checked once a day.');
// Its lists can be hidden and named too, known by the list (what is sent is caught here).
{const sent = []; await guest.route('**/api/people/ada', route => {if (route.request().method() !== 'PUT') return route.fallback(); sent.push(route.request().postDataJSON()); return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({v: route.request().postDataJSON().v + 1})});});
  const inside = guest.locator('dialog.sheet .folders'); assert.deepEqual(await inside.locator('input').evaluateAll(all => all.map(one => one.value)), ['Heist nights', 'Rainy days']);
  await inside.getByRole('switch', {name: 'Show Rainy days in this row'}).click(); await toast(guest).filter({hasText: '“Rainy days” is hidden'}).waitFor(); // (Before it is sent: the made-up state read again after that has it shown.)
  assert.equal(await rowOf('My lists').locator('.row-art .covers span').count(), 1); await inside.scrollIntoViewIfNeeded(); await shot(guest, 'home-10-my-lists-folders');
  for (let i = 0; i < 40 && !sent.length; i++) await guest.waitForTimeout(150);
  // Only the list switched: one folder of the row changed (data.ts, FolderChange).
  assert.deepEqual(sent.at(-1)?.home.find(change => change.id === 'trakt-lists').folders, [{id: 'trakt-mine.502', hidden: true}]);}
await guest.getByRole('button', {name: 'Check my lists now'}).click(); await toast(guest).filter({hasText: 'Checking your lists. Your apps have them in a few minutes.'}).waitFor();
assert.deepEqual(askedNow, [['/api/people/ada/foryou/for-you-1', {use: 'top10:movie'}], ['/api/people/ada/foryou/for-you-1', {keep: true}], ['/api/people/ada/foryou/for-you-2', {never: true}], ['/api/people/ada/shelf', {}]]);
await guest.unrouteAll({behavior: 'wait'}); await guest.reload(); await guest.locator('.rows li').first().waitFor(); assert.equal(await rowOf('My lists').count(), 1); assert.equal(await rowOf('My lists').locator('.covers span').count(), 0);
// Less of a kind moves it one step down her own order of kinds; under Kinds of pick she drags the kinds into order, switches them,
// lets a title left out count again, and resets all of it to her group's.
await guest.route('**/api/state', forYouState(false)); askedNow.length = 0;
await guest.route('**/api/people/ada/foryou/*', route => {askedNow.push([new URL(route.request().url()).pathname, route.request().postDataJSON()]); return route.fulfill({status: 200, contentType: 'application/json', body: '{}'});});
const adaSettings = () => owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.people.find(person => person.id === 'ada').settings);
const adaGroup = await owner.evaluate(async () => {const hub = (await (await fetch('/api/state')).json()).hub; return hub.groups.find(group => group.id === hub.people.find(person => person.id === 'ada').groupId).name;});
const saved = async (check, what) => {let got; for (let i = 0; i < 40 && !check(got = await adaSettings()); i++) await owner.waitForTimeout(150); assert.ok(check(got), `${what}: ${JSON.stringify(got)}`);};
await guest.reload(); await rowOf('Because you watched Inception').getByRole('button', {name: 'Edit'}).click(); await placeSheet.getByRole('button', {name: 'Less “Because you watched”'}).click();
await toast(guest).filter({hasText: 'Because you watched moves down. Picks change in a few minutes.'}).waitFor();
// (One order of all the kinds, each kind's place her own or her group's: only this one is placed, after the one below it.)
await saved(got => JSON.stringify(got.forYouPlaces) === JSON.stringify([{id: 'because', after: 'series'}]), 'one step down');
// One list under the rows, Kinds of pick, in its order, the order her daily rows go in (learned:D-PK-10): what each kind gives today, the
// rows it is on, or why it has none; the day said once, never a second list in another order.
const kindsSet = guest.locator('.for-you-set'), card = () => kindsSet.locator('.kinds-card');
const lines = () => card().locator('ol.kinds > li').evaluateAll(items => items.map(item => [item.querySelector('strong').textContent, item.querySelector('.kind-open .give')?.textContent.replace(/^ · /, '') ?? '', item.querySelector('.kind-open small')?.textContent ?? '',
  [...item.querySelectorAll('.marks .placed')].map(one => [...one.children].map(part => part.textContent).join(' ')).join(', ')]));
await card().scrollIntoViewIfNeeded();
await card().getByText('Your daily rows go down this list: each kind with something good enough today takes the next row, three at most. A big release that isn’t about you comes after the first row that is. Drag to change the order.', {exact: true}).waitFor();
assert.match(await kindsSet.locator('.kinds-head small').textContent(), /^Picked (yesterday )?at \d/);
const DATE = '(\\d{1,2} [A-Z][a-z]{2}(?: \\d{4})?|[A-Z][a-z]{2} \\d{1,2}(?:, \\d{4})?)', day = text => text.replace(/ on [A-Z][a-z]+day| on \d+ [A-Z][a-z]{2}| on [A-Z][a-z]{2} \d+| yesterday| today/g, ' on DAY').replace(new RegExp(`(out|died) ${DATE}$`), '$1 DATE');
// (Best of the year says why it has nothing by the run's date: in its weeks or out of them, so either line.)
const yearLine = text => /^(Too little of the year’s best left that you haven’t seen|Back from 15 December)$/.test(text) ? 'YEAR' : text;
assert.deepEqual((await lines()).map(line => line[0] === 'Best of the year' ? [line[0], line[1], yearLine(line[2]), line[3]] : line), KINDS_TODAY);
assert.equal(await kindsSet.locator('.today-card, .today-list').count(), 0, 'no second list of the day');
// On a phone, nothing wider than the page.
assert.equal(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, 'no sideways scroll');
await card().scrollIntoViewIfNeeded(); await shot(guest, 'kinds-today');
await guest.locator('.setting', {hasText: 'Left out of your daily rows'}).getByText('Pulp Fiction').waitFor();
// What each kind is, in her words, on a tap; not always on.
assert.equal(await kindsSet.locator('.about').count(), 0);
const about = async (kind, text) => {const open = card().getByRole('button', {name: new RegExp(`^${kind}`)}); await open.click(); assert.equal(await open.getAttribute('aria-expanded'), 'true'); await card().getByText(text, {exact: true}).waitFor(); await open.click(); assert.equal(await kindsSet.locator('.about').count(), 0);};
await about('Pick back up', 'Shows you left partway, last watched between three weeks and a year ago.');
await about('Top 10', 'What’s most watched on a streaming service where you last played or downloaded something, or worldwide. A different service leads each day. Not from your own watching.');
await about('More with an actor', 'Films with an actor among the first four names in two or more of your latest films and shows, less what you’ve seen.');
// Downloads are interest, never watched, and the page says so.
await guest.getByText('Downloads shape your daily rows, but are never marked watched or sent to Trakt or MDBList.', {exact: true}).waitFor();
// Dragged by its handle, More from a director goes to the top, and the rows say so at once (the kept row stays): it takes Row 1, and the
// rest follow in the order.
// (A tall window with the whole list in it, away from its edges: near one, a drag scrolls the page.)
const kinds = card().locator('ol.kinds');
await guest.setViewportSize({width: 390, height: 2400}); await kinds.evaluate(list => window.scrollTo(0, list.getBoundingClientRect().top + window.scrollY - 450));
const grip = kinds.getByRole('button', {name: 'Move More from a director'}), top = kinds.locator('li').first();
await dragTo(guest, grip, top); await guest.setViewportSize({width: 390, height: 844});
await saved(got => JSON.stringify(got.forYouPlaces) === JSON.stringify([{id: 'because', after: 'series'}, {id: 'crew', after: null}]), 'dragged to the top: that kind alone placed');
const marks = async () => Object.fromEntries((await lines()).filter(line => line[3]).map(line => [line[0], line[3]]));
assert.deepEqual(await marks(), DRAGGED);
// Each kind is her own on its own, its switch and its place (learned:D-HM-1): Because you watched switched off is kept as that one switch;
// it and More from a director, placed here, say they were changed here; every other kind says where it is from and follows it.
await kinds.getByRole('switch', {name: 'Because you watched'}).click(); await saved(got => got.forYouKinds?.because === false && Object.keys(got.forYouKinds).length === 1 && !('forYouOff' in got), 'because off');
assert.equal((await marks())['Because you watched'], undefined); assert.deepEqual((await lines()).find(line => line[0] === 'Because you watched')[2], 'Off');
const changedHere = () => kindsSet.locator('ol.kinds button.from.own').evaluateAll(all => all.map(one => one.getAttribute('aria-label')));
assert.deepEqual(await changedHere(), [`Reset More from a director to ${adaGroup}`, `Reset Because you watched to ${adaGroup}`]); assert.equal(await kindsSet.locator('.kinds-head .from').count(), 0, 'no pill for the whole order');
assert.equal(await kindsSet.locator('ol.kinds span.from').count(), 12); await kindsSet.locator('ol.kinds li', {hasText: 'Your genres'}).locator('span.from').getByText('Everyone', {exact: true}).waitFor();
// The hub switches Your genres off: it reaches her, though she changed another kind; hers stays as she set it.
const hubKinds = kinds => owner.evaluate(async kinds => {const hub = (await (await fetch('/api/state')).json()).hub, {forYouKinds: _, ...defaults} = hub.defaults; return (await fetch('/api/hub', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({...hub, defaults: {...defaults, ...(kinds ? {forYouKinds: kinds} : {})}})})).status;}, kinds);
assert.equal(await hubKinds({genres: false}), 200); await guest.reload(); await card().scrollIntoViewIfNeeded();
await card().locator('ol.kinds li', {hasText: 'Your genres'}).getByText('Off', {exact: true}).waitFor();
assert.deepEqual((await lines()).find(line => line[0] === 'Because you watched')[2], 'Off'); assert.deepEqual(await changedHere(), [`Reset More from a director to ${adaGroup}`, `Reset Because you watched to ${adaGroup}`]);
// Its own reset: Because you watched follows again, its switch and its place; More from a director stays where she put it.
await kindsSet.getByRole('button', {name: `Reset Because you watched to ${adaGroup}`}).click(); await toast(guest).filter({hasText: `Because you watched follows ${adaGroup} again`}).waitFor();
await saved(got => !('forYouKinds' in got) && !('forYouOff' in got) && JSON.stringify(got.forYouPlaces) === JSON.stringify([{id: 'crew', after: null}]), 'because follows'); assert.deepEqual(await changedHere(), [`Reset More from a director to ${adaGroup}`]);
assert.equal(await hubKinds(null), 200); await guest.reload(); await card().scrollIntoViewIfNeeded();
await card().getByRole('switch', {name: 'Top 10'}).click(); await saved(got => got.forYouKinds?.top10 === false, 'Top 10 off');
// Where Because you watched looks is no longer a choice: the day's rotation gives older watching its turn.
assert.equal(await kindsSet.getByRole('radio', {name: 'From any time'}).count(), 0);
if (shots) {const hidden = await guest.addStyleTag({content: '.toast { visibility: hidden !important; }'}); for (const [width, height] of [[390, 844], [1280, 900]]) {await guest.setViewportSize({width, height}); await kindsSet.scrollIntoViewIfNeeded(); await guest.waitForTimeout(300); await kindsSet.screenshot({path: `${shots}/real-19-kinds-of-pick-${width < 600 ? 'phone' : 'wide'}.png`});
  await guest.locator('.setting', {hasText: 'Left out of your daily rows'}).screenshot({path: `${shots}/real-19b-not-picked-from-${width < 600 ? 'phone' : 'wide'}.png`});} await hidden.evaluate(element => element.remove()); await guest.setViewportSize({width: 390, height: 844});}
await guest.locator('.setting', {hasText: 'Left out of your daily rows'}).getByRole('button', {name: 'Allow again'}).click(); await toast(guest).filter({hasText: '“Pulp Fiction” can come back in your daily rows'}).waitFor();
assert.deepEqual(askedNow, [['/api/people/ada/foryou/never', {seed: 'm680'}]]);
// Each kind has its own reset, which leaves the others as they are: More from a director follows its group's place again; Top 10 then.
await kindsSet.getByRole('button', {name: `Reset More from a director to ${adaGroup}`}).click(); await saved(got => !got.forYouPlaces?.length && got.forYouKinds?.top10 === false, 'its place follows');
assert.equal(await kindsSet.locator('ol.kinds li').first().locator('strong').textContent(), 'Before a big release', 'back in her group’s order');
await kindsSet.getByRole('button', {name: `Reset Top 10 to ${adaGroup}`}).click(); await saved(got => !('forYouKinds' in got) && !('forYouOff' in got), 'Top 10 reset');
// Without Arrange their Home, the kinds still say her day, as they are, with nothing to drag or switch.
await guest.unrouteAll({behavior: 'wait'});
// (Her day as forYouState gives it, on a person in a state read.)
const withDay = person => Object.assign(person, {pickedAt: hourAgo, forYouDetail, forYou: Object.fromEntries(Object.entries(forYouDetail.places).map(([place, pick]) => [place, pick.name])), forYouKinds: Object.fromEntries(Object.entries(forYouDetail.places).map(([place, pick]) => [place, pick.kind]))});
await guest.route('**/api/state', async route => {const response = await route.fetch(), body = await response.json(), me = withDay(body.hub.people[0]); me.can = {...me.can, arrange: false, add: false}; await route.fulfill({response, json: body}).catch(() => {});});
await guest.reload(); await card().locator('.marks .placed').first().waitFor();
assert.deepEqual([await card().locator('.kinds-hint').count(), await card().locator('.grip').count(), await card().getByRole('switch').count()], [1, 0, 0], 'her day said, the kinds locked');
// What she left out of her daily rows is listed, but allowing one again is arranging too (learned:D-PE-7).
{const left = guest.locator('.setting', {hasText: 'Left out of your daily rows'}); await left.getByText('Pulp Fiction').waitFor(); assert.equal(await left.getByRole('button', {name: 'Allow again'}).count(), 0, 'no Allow again without Arrange their Home');}
// Her manager sees the same day of hers, in their words.
{const manager = await owner.context().newPage();
  await manager.route('**/api/state', async route => {const response = await route.fetch(), body = await response.json(), ada = body.hub.people.find(person => person.id === 'ada'); withDay(ada); await route.fulfill({response, json: body}).catch(() => {});});
  await manager.goto(BASE + '/#/person/ada'); const theirs = manager.locator('.kinds-card'); await theirs.locator('.marks .placed').first().waitFor();
  await theirs.getByText('Their daily rows go down this list', {exact: false}).waitFor();
  // Their year in review holding Row 1 (26 Dec to 10 Jan) is held as a kept row is, said above the kinds; the remembrance it took the
  // place of is placed with the rest.
  const review = {key: 'review:2026', kind: 'review', name: 'Your 2026', seed: 'review:2026', why: {title: 'Your 2026'}}, was = forYouDetail.places['right-now'];
  forYouDetail.places['right-now'] = review; forYouDetail.options.unshift(was);
  try {
    await manager.reload(); await theirs.locator('.kinds-review').waitFor();
    assert.equal(await theirs.locator('.kinds-review').textContent(), 'Row 1 holds their year in review until 10 January.');
    assert.ok((await theirs.locator('ol.kinds li', {hasText: 'Remembering someone'}).locator('.marks .placed').count()) > 0, 'the remembrance in a row still');
  } finally {forYouDetail.places['right-now'] = was; forYouDetail.options.shift();}
  await manager.close();}
await guest.unrouteAll({behavior: 'wait'}); await guest.reload(); await guest.locator('.rows li').first().waitFor();
// The manager's Background work: a Trakt lists row asked for again (0) is under way, never "next run 1 Jan 1970". (Going to the
// page and reloading cancels the first read, whose answer is then left unsent.)
await owner.route('**/api/state', async route => {const response = await route.fetch(), body = await response.json(); Object.assign(body.hub.jobs, {shelfDue: 0, shelves: 1, shelved: hourAgo}); await route.fulfill({response, json: body}).catch(() => {});});
await owner.goto(BASE + '/#/hub/status'); await owner.reload(); await openWork(); const listsJob = owner.locator('.jobs li', {hasText: 'My lists rows'});
await listsJob.getByText('under way').waitFor(); await owner.getByRole('button', {name: 'How often each runs'}).click(); await listsJob.getByText('Waits for a day, a change to someone’s lists, or Check now.', {exact: true}).waitFor();
await owner.locator('.jobs li', {hasText: 'Daily rows'}).getByText(/^Waits for \d.+ each day\. A finished watch works someone’s daily rows out again right away \(3 a day\)\. Through the day, Home is laid out again when something becoming more or less timely changes the order, at most once an hour; a change to someone’s rows, kinds of pick or limit picks all of theirs\. A watchlist change or something new going on waits for the daily rows to be worked out\.$/).waitFor(); await listsJob.scrollIntoViewIfNeeded(); await shot(owner, '16d-background-under-way');
await owner.unroute('**/api/state');
// The theme starts on Match device: dark here, light on a device that asks for light, and dark where it asks for nothing.
assert.equal(await owner.evaluate(() => document.documentElement.dataset.theme), 'auto'); const shade = () => owner.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue('--bg').trim(), document.querySelector('meta[name=theme-color]').content]);
assert.deepEqual(await shade(), ['#0d0e12', '#0d0e12']); await owner.emulateMedia({colorScheme: 'light'}); await owner.waitForTimeout(200); assert.deepEqual(await shade(), ['#f5f4f0', '#f5f4f0']);
await owner.emulateMedia({colorScheme: 'no-preference'}); await owner.waitForTimeout(200); await owner.emulateMedia({colorScheme: 'dark'}); await owner.waitForTimeout(200); assert.deepEqual(await shade(), ['#0d0e12', '#0d0e12']);
// The accent, under Appearance: a swatch for each, the chosen one checked; picking one recolours the page at once and is kept.
await owner.goto(BASE + '/#/account'); const accents = owner.getByRole('radiogroup', {name: 'Accent'});
// Help, on the manager's account page: the docs' home, by its lasting address (pages.tsx, Doc).
assert.equal(await owner.getByRole('link', {name: 'Help', exact: true}).getAttribute('href'), DOCS + 'docs');
assert.equal(await accents.getByRole('radio').count(), 5); assert.equal(await accents.getByRole('radio', {name: 'Violet'}).getAttribute('aria-checked'), 'true');
await accents.getByRole('radio', {name: 'Violet'}).focus(); await owner.keyboard.press('ArrowRight'); assert.equal(await accents.getByRole('radio', {name: 'Amber'}).getAttribute('aria-checked'), 'true', 'the arrow keys move between them'); await owner.locator('.accents small', {hasText: 'Amber'}).waitFor();
await accents.getByRole('radio', {name: 'Amber'}).click(); assert.equal(await owner.evaluate(() => document.documentElement.dataset.accent), 'amber');
assert.equal(await owner.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#ffb454');
await owner.waitForTimeout(1200); await owner.reload(); await owner.getByRole('radiogroup', {name: 'Accent'}).getByRole('radio', {name: 'Amber', checked: true}).waitFor(); await shot(owner, '9-accent');
await owner.getByRole('radiogroup', {name: 'Accent'}).getByRole('radio', {name: 'Violet'}).click(); await owner.waitForTimeout(1200);
// A person's own, under You: theirs alone, for their page only.
await guest.goto(BASE + '/#/me/you'); await guest.getByRole('radiogroup', {name: 'Accent'}).getByRole('radio', {name: 'Teal'}).click(); await guest.getByRole('radiogroup', {name: 'Theme'}).getByRole('radio', {name: 'Light'}).click();
assert.deepEqual(await guest.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.accent]), ['light', 'teal']); await guest.waitForTimeout(1200); await guest.reload();
await guest.getByRole('radiogroup', {name: 'Accent'}).getByRole('radio', {name: 'Teal', checked: true}).waitFor(); assert.deepEqual(await guest.evaluate(() => [document.documentElement.dataset.theme, document.documentElement.dataset.accent]), ['light', 'teal']); await shot(guest, '9-own-look');
await owner.reload(); assert.equal(await owner.evaluate(() => document.documentElement.dataset.accent), 'violet', 'the manager’s own is as it was');
assert.equal(await owner.evaluate(async () => (await fetch('/api/people/ada/look', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({theme: 'dark', accent: 'rose'})})).status), 403, 'not even their manager');
assert.equal(await guest.evaluate(async () => (await fetch('/api/people/ada/look', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({theme: 'dark', accent: 'coral'})})).status), 400);
await guest.getByRole('radiogroup', {name: 'Theme'}).getByRole('radio', {name: 'Dark'}).click(); await guest.getByRole('radiogroup', {name: 'Accent'}).getByRole('radio', {name: 'Violet'}).click(); await guest.waitForTimeout(1200);
await owner.goto(BASE + '/#/account'); await owner.getByRole('button', {name: 'New codes'}).click(); await owner.locator('.codes li').nth(9).waitFor(); await shot(owner, '9-codes');
const state = await owner.evaluate(() => fetch('/api/state').then(answer => answer.text()));
assert.ok(!state.includes(password) && !state.includes('tb-key') && !state.includes('tmdb-key') && !state.includes(link.split('/join/')[1]) && JSON.parse(state).hub.defaults.quality === 'best', 'state leaks or did not save');
// How many are left is said beside them, and New codes asks first while any are: it retires them.
await owner.keyboard.press('Escape'); await owner.locator('.setting', {hasText: 'Recovery codes'}).getByText('10 of 10 left.', {exact: true}).waitFor();
await owner.getByRole('button', {name: 'New codes'}).click(); const renew = owner.getByRole('dialog', {name: 'Make new recovery codes?'}); await renew.getByText('Your 10 codes stop working.', {exact: false}).waitFor(); await renew.getByRole('button', {name: 'Cancel'}).click();
// Sign out, then back in with the hub code and password.
await owner.keyboard.press('Escape'); await owner.getByRole('button', {name: 'Sign out', exact: true}).click(); await owner.getByRole('heading', {name: 'Sign in'}).waitFor();
assert.equal(await owner.getByLabel('Hub code').inputValue(), hubCode, 'sign-in should remember the hub code on this browser');
// The site has its hub, so it takes no new one: said once, with the preview on this site and how to run a copy of your own, no Create a hub.
{
  const closed = owner.locator('p.closed');
  assert.equal(await closed.textContent(), 'This site isn’t taking new hubs. Try the preview, or run your own.'); assert.equal(await owner.getByRole('link', {name: 'Create a hub'}).count(), 0);
  assert.equal(await closed.getByRole('link', {name: 'Try the preview'}).getAttribute('href'), '/?sample');
  const own = closed.getByRole('link', {name: 'run your own'});
  assert.deepEqual([await own.getAttribute('href'), await own.getAttribute('target'), await own.getAttribute('rel')], ['https://aiohub.pages.dev/go/setup', '_blank', 'noreferrer']);
}
await owner.getByLabel('Password').fill('correct horse'); await owner.getByRole('button', {name: 'Sign in'}).click(); await owner.getByText('Add someone to Family').waitFor();
// A message that appears while a sheet is open must sit above the sheet's dimmed, blurred backdrop, and the button must not fire twice.
await owner.goto(BASE + '/#/account'); await owner.getByRole('button', {name: 'Change', exact: true}).click();
await owner.getByLabel('Current password').fill('not the one'); await owner.getByLabel('New password').fill('long enough now');
await owner.getByRole('button', {name: 'Change password'}).click(); await toast(owner).filter({hasText: 'not your current password'}).waitFor();
// (The toast lets clicks through, so it cannot be hit-tested; being open in the browser's top layer after the sheet is what puts it above.)
assert.ok(await owner.evaluate(() => document.querySelector('.toast').matches(':popover-open') && !!document.querySelector('dialog[open]')), 'toast is not raised above the sheet');
if (shots) await owner.screenshot({path: `${shots}/real-10-toast-over-sheet.png`});
// A passkey, made by a stand-in authenticator inside the browser: add it on the account page, sign out, come back in with it alone.
const authenticator = await owner.context().newCDPSession(owner); await authenticator.send('WebAuthn.enable');
await authenticator.send('WebAuthn.addVirtualAuthenticator', {options: {protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true}});
await owner.keyboard.press('Escape'); await owner.goto(BASE + '/#/account'); await owner.getByRole('button', {name: '+ Add a passkey', exact: true}).click();
// (Whatever the browser answered is said: a refusal names itself rather than waiting out the time for 'Passkey added'; seen once, 30 Dec.)
{const said = owner.locator('.toast span:not(.error)').first(); await said.waitFor(); assert.equal(await said.innerText(), 'Passkey added', 'the browser’s answer');} await owner.locator('.accounts li', {hasText: /^.*Added \d{4}-/}).first().waitFor(); if (shots) await owner.screenshot({path: `${shots}/real-11-passkey.png`});
await owner.getByRole('button', {name: 'Sign out', exact: true}).click(); await owner.getByRole('heading', {name: 'Sign in'}).waitFor();
await owner.getByRole('button', {name: 'Use a passkey'}).click(); await owner.getByText('Add someone to Family').waitFor();
// A copy of Ada is someone new: their page never shows Ada's invite link, not even for a moment while the copy is saved.
await owner.goto(BASE + '/#/person/ada/settings'); await owner.locator('.share-text code').first().waitFor();
await owner.locator('.setting', {hasText: 'Make a copy'}).getByRole('button', {name: 'Copy'}).click(); await owner.getByRole('dialog').getByRole('textbox').fill('Ada Two'); await owner.getByRole('dialog').getByRole('textbox').press('Enter');
// The address changes a moment before the page is drawn: the copy's page is the one headed with its name.
await owner.waitForURL(/#\/person\/[a-z2-9]{6}\/settings/); const adaTwo = /#\/person\/([a-z2-9]{6})/.exec(owner.url())[1]; await owner.getByRole('heading', {name: 'Ada Two', exact: true}).waitFor(); for (let i = 0; i < 20; i++) {const shown = await owner.locator('.share-text code').allTextContents(); assert.ok(!shown.includes(link), `the copy shows its own link, never Ada's (at ${owner.url().split('#')[1]}, try ${i}, shown ${JSON.stringify(shown.map(item => item.slice(-12)))}, Ada's ends ${link.slice(-12)})`); await owner.waitForTimeout(150);}
// Passkeys are for everyone. Ada Two, on a browser of her own with a stand-in authenticator of its own: she joins with a password
// (the join form offers nothing else), is offered a passkey once on her page, adds it, and from then on signs in with it alone,
// from the site's front page and from her link. The offer does not come back.
{
  const twoLink = await owner.locator('.share-text code').filter({hasText: '/#/join/i'}).textContent();
  const context = await newContext({viewport: {width: 1280, height: 820}, colorScheme: 'dark'}), two = await context.newPage(); two.on('pageerror', error => errors.push(error.message));
  const keys = await context.newCDPSession(two); await keys.send('WebAuthn.enable');
  await keys.send('WebAuthn.addVirtualAuthenticator', {options: {protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true}});
  const snap = async name => {if (shots) {await two.waitForTimeout(300); await two.screenshot({path: `${shots}/passkeys-${name}.png`});}};
  const mine = two.getByRole('heading', {name: 'Ada Two', exact: true}), usePasskey = two.getByRole('button', {name: 'Use a passkey'});
  await two.goto(twoLink); await two.getByRole('heading', {name: 'Hi Ada Two'}).waitFor(); assert.equal(await usePasskey.count(), 0, 'choosing a password comes first');
  await two.getByLabel('Password').fill('ada twos password'); await two.getByRole('button', {name: 'Continue'}).click(); await mine.waitFor();
  await passkeyLine(two).getByText('Skip the password next time.').waitFor(); await snap('1-offer');
  await passkeyLine(two).getByRole('button', {name: 'Add a passkey'}).click(); await toast(two).filter({hasText: 'Passkey added'}).waitFor(); await passkeyLine(two).waitFor({state: 'detached'});
  // Her own passkeys, on her You tab, with the one line about the site's address.
  await two.goto(BASE + '/#/me/you'); await two.getByRole('heading', {name: 'Passkeys'}).waitFor(); assert.equal(await two.locator('.accounts li', {hasText: /Added \d{4}-/}).count(), 1);
  await two.getByText('A passkey works only at this site’s address.', {exact: false}).waitFor(); await two.locator('.toast span').waitFor({state: 'detached', timeout: 8000}).catch(() => {}); await snap('2-own-passkeys');
  // Her manager is told how many, where the reset is, and no more. Her link in the manager's browser asks for her password (or
  // her passkey); signed in there with the password, that tab is hers like any other: her passkeys show on You by name, and she
  // adds one for that device and removes it again. No offer, as she has a passkey. Sign out there ends only her sign-in.
  await owner.reload(); await owner.locator('.setting', {hasText: 'Forgotten password'}).getByText('Their passkey is removed too.', {exact: false}).waitFor();
  const peek = await owner.context().newPage(); peek.on('pageerror', error => errors.push(error.message)); await peek.setViewportSize({width: 1280, height: 820});
  const peekKeys = await owner.context().newCDPSession(peek); await peekKeys.send('WebAuthn.enable');
  await peekKeys.send('WebAuthn.addVirtualAuthenticator', {options: {protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true}});
  await peek.goto(twoLink); await peek.getByText('Type your password to open your page, or use a passkey.').waitFor(); await peek.getByText('You stay signed in as the manager in your other tabs. This tab opens Ada Two’s page.', {exact: true}).waitFor();
  await peek.getByLabel('Password').fill('ada twos password'); await peek.getByRole('button', {name: 'Continue'}).click(); await peek.getByRole('heading', {name: 'Ada Two', exact: true}).waitFor(); await peek.getByRole('button', {name: 'Back to manager'}).waitFor();
  assert.equal(await passkeyLine(peek).count(), 0);
  await peek.goto(BASE + '/#/me/you'); await peek.getByRole('heading', {name: 'Passkeys'}).waitFor(); const held = peek.locator('.accounts li', {hasText: /Added \d{4}-/}); assert.equal(await held.count(), 1);
  await peek.getByRole('button', {name: '+ Add a passkey', exact: true}).click(); await toast(peek).filter({hasText: 'Passkey added'}).waitFor(); assert.equal(await held.count(), 2);
  await peek.locator('.toast span').waitFor({state: 'detached', timeout: 8000}).catch(() => {}); await credit(peek); if (shots) await peek.screenshot({path: `${shots}/batch8-you-passkeys-beside-manager.png`});
  await held.last().getByRole('button', {name: 'Remove'}).click(); await peek.locator('dialog.sheet').getByRole('button', {name: 'Remove'}).click(); await toast(peek).filter({hasText: 'Passkey removed'}).waitFor(); assert.equal(await held.count(), 1);
  await peek.getByRole('button', {name: 'Sign out', exact: true}).click(); await peek.getByText('Add someone to Family').waitFor(); await owner.reload(); await owner.locator('.setting', {hasText: 'Forgotten password'}).waitFor(); await peek.close();
  // Signed out, the front page's one passkey button opens her own page, with nothing typed.
  await two.getByRole('button', {name: 'Sign out', exact: true}).click(); await two.getByRole('heading', {name: 'Sign in'}).waitFor(); await two.getByText('or use your passkey below', {exact: false}).waitFor(); await snap('4-sign-in');
  await usePasskey.click(); await mine.waitFor(); await two.locator('.person-head h1').waitFor(); assert.equal(await passkeyLine(two).count(), 0, 'the offer does not come back');
  assert.equal(await two.getByRole('link', {name: 'People'}).count(), 0);
  // And so does her link, which now offers it beside the password.
  await two.goto(BASE + '/#/me/you'); await two.getByRole('button', {name: 'Sign out', exact: true}).click(); await two.getByRole('heading', {name: 'Sign in'}).waitFor();
  await two.goto(twoLink); await two.getByText('Type your password to open your page, or use a passkey.').waitFor(); await snap('3-join');
  await usePasskey.click(); await mine.waitFor(); assert.equal(await passkeyLine(two).count(), 0);
  // "Reset" by her manager takes her passkey with her password: the device still offers it, and the site no longer knows it.
  await owner.locator('.setting', {hasText: 'Forgotten password'}).getByRole('button', {name: 'Reset'}).click(); await toast(owner).filter({hasText: 'Send them the new link above. They choose a new password with it.'}).waitFor();
  await two.goto(BASE + '/'); await two.reload(); await two.getByRole('heading', {name: 'Sign in'}).waitFor(); await usePasskey.click(); await toast(two).filter({hasText: 'That passkey is not one this site knows'}).waitFor();
  await context.close();
}
// A TV's Quick Connect link, as a player app shows it (a QR on the TV, say): Jellyfin's web page, with the TV's code after the #. It
// opens the site, which takes the code out of the address, asks who the TV is for, names them on the button and approves nothing
// without a tap.
const tvAsks = async () => (await fetch(`${BASE}/h/${hubCode}/QuickConnect/Initiate`, {method: 'POST', headers: {authorization: 'MediaBrowser Client="Strand", Device="Living room TV", DeviceId="tv-quick"'}})).json();
const tvIn = async tv => (await (await fetch(`${BASE}/h/${hubCode}/QuickConnect/Connect?secret=${tv.Secret}`)).json()).Authenticated;
const tvLink = tv => `${BASE}/h/${hubCode}/web/#/quickconnect?code=${tv.Code}`;
const tvShots = async (page, name) => {if (!shots) return; for (const [width, height] of [[390, 844], [1280, 900]]) {await page.setViewportSize({width, height}); await page.waitForTimeout(250); await page.screenshot({path: `${shots}/real-20${name}-${width < 600 ? 'phone' : 'wide'}.png`, fullPage: true});} await page.setViewportSize({width: 390, height: 844});};
// The manager picks who it is for, from the hub's people: never themselves.
let tv = await tvAsks(); await owner.goto(tvLink(tv));
await owner.getByRole('heading', {name: 'Sign this device in as…'}).waitFor(); assert.match(owner.url(), new RegExp(`/\\?tv=${hubCode}#/quickconnect$`));
await owner.getByText(`A device is asking to sign in with the code ${tv.Code.slice(0, 3)} ${tv.Code.slice(3)}.`, {exact: true}).waitFor();
const tvPeople = owner.getByRole('radiogroup', {name: 'Who the device is for'});
assert.deepEqual(await tvPeople.locator('label > span:last-child').allTextContents(), ['Ada', 'Ada Two']); assert.ok(await owner.getByRole('button', {name: 'Approve', exact: true}).isDisabled());
await tvPeople.getByRole('radio').first().check(); await tvShots(owner, 'a-tv-manager');
await owner.getByRole('button', {name: 'Approve as Ada'}).click(); await owner.getByText('It signs in as Ada in a few seconds.', {exact: true}).waitFor(); assert.equal(await tvIn(tv), true);
// A code that ran out (or that no TV shows) says so plainly.
tv = await tvAsks(); sqlLocal(`UPDATE quick SET expires = 0 WHERE code = '${tv.Code}'`); await owner.goto(tvLink(tv));
await tvPeople.getByRole('radio').first().check(); await owner.getByRole('button', {name: 'Approve as Ada'}).click();
await owner.getByText('No device is showing that code right now. Check the code, or start again on the device.', {exact: true}).waitFor(); await tvShots(owner, 'b-tv-expired'); assert.equal(await tvIn(tv), undefined);
// A person approves it as themselves.
tv = await tvAsks(); await guest.goto(tvLink(tv)); await guest.getByRole('heading', {name: 'Sign this device in as Ada?'}).waitFor(); await tvShots(guest, 'c-tv-person');
// One tap left: Approve has the focus, in view, the code is out of the address, and nothing is approved until it is pressed.
assert.ok(await guest.getByRole('button', {name: 'Approve as Ada'}).evaluate(button => button === document.activeElement && button.getBoundingClientRect().bottom <= innerHeight));
assert.ok(!guest.url().includes(tv.Code)); await guest.waitForTimeout(800); assert.equal(await tvIn(tv), false);
await guest.getByRole('button', {name: 'Approve as Ada'}).click(); await guest.getByText('It signs in as Ada in a few seconds.', {exact: true}).waitFor(); assert.equal(await tvIn(tv), true);
// Or as someone else, with that person's password for this site (Ada Two joins first, choosing hers). No session is made for them.
let twoLink = ''; for (let i = 0; i < 40 && !twoLink; i++) {twoLink = await owner.evaluate(async id => (await (await fetch(`/api/people/${id}/signin`)).json()).link ?? '', adaTwo); if (!twoLink) await owner.waitForTimeout(150);}
assert.equal((await fetch(`${BASE}/api/join`, {method: 'POST', headers: {origin: BASE, 'content-type': 'application/json'}, body: JSON.stringify({token: twoLink.split('/join/')[1], password: 'second password'})})).status, 200);
tv = await tvAsks(); await guest.goto(tvLink(tv)); await guest.getByRole('button', {name: 'Someone else'}).click();
await guest.getByLabel('Name').fill('Ada Two'); await guest.getByLabel('Their password').fill('not hers');
await guest.getByRole('button', {name: 'Approve as Ada Two'}).click(); await guest.getByText('That name or password isn’t right.', {exact: true}).waitFor();
await guest.getByLabel('Their password').fill('second password'); await tvShots(guest, 'd-tv-someone-else');
await guest.getByRole('button', {name: 'Approve as Ada Two'}).click(); await guest.getByText('It signs in as Ada Two in a few seconds.', {exact: true}).waitFor(); assert.equal(await tvIn(tv), true);
await guest.goto(BASE + '/#/me'); await guest.getByRole('heading', {name: 'Ada', exact: true}).waitFor();
// Nobody signed in: whoever it is for, by name and password; or the manager signs in first, then picks. A link without a code asks
// for it.
const nobody = await open(); await nobody.goto(`${BASE}/h/${hubCode}/web/`); await nobody.getByRole('heading', {name: 'Sign in a device'}).waitFor();
tv = await tvAsks(); await nobody.getByLabel('Code from the device').fill(tv.Code); await nobody.getByRole('button', {name: 'Continue'}).click();
await nobody.getByRole('heading', {name: 'Sign this device in', exact: true}).waitFor(); await nobody.getByLabel('Name').waitFor(); await tvShots(nobody, 'e-tv-signed-out');
await nobody.getByRole('button', {name: 'Run this hub? Sign in'}).click(); await nobody.getByLabel('Hub code').fill(hubCode); await nobody.getByLabel('Password').fill('correct horse');
await nobody.getByRole('button', {name: 'Sign in', exact: true}).click(); await nobody.getByRole('heading', {name: 'Sign this device in as…'}).waitFor();
await nobody.getByRole('radiogroup', {name: 'Who the device is for'}).getByRole('radio').nth(1).check(); await nobody.getByRole('button', {name: 'Approve as Ada Two'}).click();
await nobody.getByText('It signs in as Ada Two in a few seconds.', {exact: true}).waitFor(); await tvShots(nobody, 'f-tv-approved'); assert.equal(await tvIn(tv), true);
// Anything but 6 digits after code= is let go without a word: the page asks for the code, and the address keeps none of it.
const stranger = await open();
for (const bad of ['12345', '1234567', '12a456', '']) {
  await stranger.goto(`${BASE}/h/${hubCode}/web/#/quickconnect?code=${bad}`); await stranger.getByRole('heading', {name: 'Sign in a device'}).waitFor();
  assert.equal(await stranger.getByLabel('Code from the device').inputValue(), ''); assert.match(stranger.url(), /#\/quickconnect$/); assert.equal(await stranger.locator('.warn').count(), 0);
}
// The code from a link outlasts a sign-in: signed out, then the manager signs in on the page, and the code is still the one asked.
tv = await tvAsks(); await stranger.goto(tvLink(tv)); await stranger.getByRole('heading', {name: 'Sign this device in', exact: true}).waitFor(); assert.ok(!stranger.url().includes(tv.Code));
await stranger.getByRole('button', {name: 'Run this hub? Sign in'}).click(); await stranger.getByLabel('Hub code').fill(hubCode); await stranger.getByLabel('Password').fill('correct horse');
await stranger.getByRole('button', {name: 'Sign in', exact: true}).click(); await stranger.getByRole('heading', {name: 'Sign this device in as…'}).waitFor();
await stranger.getByText(`A device is asking to sign in with the code ${tv.Code.slice(0, 3)} ${tv.Code.slice(3)}.`, {exact: true}).waitFor(); assert.equal(await tvIn(tv), false);
await stranger.getByRole('radiogroup', {name: 'Who the device is for'}).getByRole('radio').first().check(); await stranger.getByRole('button', {name: 'Approve as Ada'}).click();
await stranger.getByText('It signs in as Ada in a few seconds.', {exact: true}).waitFor(); assert.equal(await tvIn(tv), true);

// Add row's "Another picked row" adds one more place on every Home: the hub's, a group's, a person's as their manager sees it and as
// they see it. Saved with the ones that were there (`right-now` is on a Home that does not hold it: src/data.ts, withNow), and shown,
// again after a reload. (The prod report of 4 Dec: nothing seen after the tap, nothing saved.)
{
  for (const page of [owner, guest]) {await page.unroute('**/api/state'); await page.unroute('**/api/previews*');}
  const savedOf = async (page, of) => (of(await stateOf(page)) ?? []).filter(row => row.on).map(row => row.id);
  const placesOn = page => page.locator('.rows .row[data-place]');
  for (const [page, where, of] of [[owner, '/#/hub', hub => hub.rows], [owner, `/#/group/${familyId}`, hub => hub.groups.find(group => group.id === familyId).rows],
    [owner, '/#/person/ada/home', hub => hub.people.find(person => person.id === 'ada').rows], [guest, '/#/me/home', hub => hub.people[0].rows]]) {
    await page.goto(BASE + where); await page.reload(); await placesOn(page).first().waitFor();
    const was = await placesOn(page).count(), saved = async () => (await savedOf(page, of)).filter(id => /^(right-now|for-you-)/.test(id));
    await page.getByRole('button', {name: '+ Add a row'}).click(); await page.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: /^Another daily row/}).click();
    await toast(page).filter({hasText: 'Added a daily row'}).waitFor(); await page.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: 'Done'}).click(); for (let i = 0; i < 40 && await placesOn(page).count() !== was + 1; i++) await page.waitForTimeout(100);
    assert.equal(await placesOn(page).count(), was + 1, `${where}: one more daily row shown`);
    for (let i = 0; i < 40 && (await saved()).length !== was + 1; i++) await page.waitForTimeout(150);
    assert.equal((await saved()).length, was + 1, `${where}: saved ${JSON.stringify(await saved())}`); assert.ok((await saved()).includes('right-now'), where);
    await page.reload(); await placesOn(page).first().waitFor(); assert.equal(await placesOn(page).count(), was + 1, `${where}: still there after a reload`);
  }
  // A save the hub refuses says why, in the hub's words, and Home is as the hub holds it again. (Forced here: what prod refused on 4 Dec,
  // 400 "Folders are not valid" from a Home kept with pictures from before they were pinned, is taken now: tests/api.test.mjs.)
  {const refuse = route => route.request().method() === 'PUT' ? route.fulfill({status: 400, contentType: 'application/json', body: JSON.stringify({message: 'Folders are not valid'})}) : route.continue();
    await owner.goto(BASE + '/#/person/ada/home'); await owner.reload(); const named = placesOn(owner); await named.first().waitFor(); const was = await named.count();
    await owner.route('**/api/people/ada', refuse); await owner.getByRole('button', {name: '+ Add a row'}).click(); await owner.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: /^Another daily row/}).click();
    const refused = toast(owner).filter({hasText: 'Folders are not valid'}); await refused.waitFor(); await owner.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: 'Done'}).click(); for (let i = 0; i < 40 && await named.count() !== was; i++) await owner.waitForTimeout(100);
    assert.equal(await named.count(), was, 'back as the hub holds it'); await owner.unroute('**/api/people/ada', refuse);
    // It stays until it is closed (a note that something went well fades after 2.6 s), and says it is an error.
    await owner.waitForTimeout(3200);
    assert.equal(await refused.count(), 1, 'a refused save stays'); assert.equal(await refused.getAttribute('role'), 'alert');
    await refused.getByRole('button', {name: 'Close'}).click(); await refused.waitFor({state: 'detached'});}
  // A picked row that holds nothing says why, never nothing. On her own Home: one a change of hers waits on says when it is ready by
  // (the hub says so: `picking`), as Add row's toast does, and fills where it is: the page reads the hub again at that time, with no
  // reload. One her last pick had nothing good enough for says so, on Home and in its sheet. (Her state as the hub tells it, picked an
  // hour ago: her first place holds someone remembered. `at`: her change being picked, ready by then; `fill`: picked, each place she
  // added holding a season of its own.)
  const ago = Math.floor(Date.now() / 1000) - 3600, held = {key: 'remember:11', kind: 'remember', name: 'Remembering Ada Vale', why: {title: 'Ada Vale', seen: ago}, seed: 'p11', parts: {K: 16, A: 0, T: 26, Q: 4, F: 0}, score: 46};
  const told = (options, {at, fill} = {}) => async route => {const response = await route.fetch(), body = await response.json(), me = body.hub.people[0]; body.hub.forYouHour = 5;
    const places = (homeIn(body.hub, me) ?? []).filter(row => row.on && /^(right-now|for-you)/.test(row.id)).map(row => row.id), added = places.filter(id => id !== 'right-now' && !/^for-you-[1-4]$/.test(id)), more = fill ? added.map((id, n) => [id, {key: `seasonal:${n}`, kind: 'seasonal', name: `Christmas movies ${n + 1}`}]) : [];
    Object.assign(me, {pickedAt: ago, forYouDetail: {places: {'right-now': held, ...Object.fromEntries(more)}, options, none: {}, never: []}, forYou: {'right-now': held.name, ...Object.fromEntries(more.map(([id, pick]) => [id, pick.name]))},
      forYouKinds: {'right-now': 'remember', ...Object.fromEntries(more.map(([id]) => [id, 'seasonal']))}, picking: at ? {due: true, at, places: places.filter(id => !added.includes(id))} : {at: Math.floor(Date.now() / 1000) + 600, places}}); await route.fulfill({response, json: body}).catch(() => {});};
  const waiting = guest.locator('.rows .row[data-place]').filter({hasNotText: held.name});
  const soon = Math.floor(Date.now() / 1000) + 25, clock = await guest.evaluate(ms => new Date(ms).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), soon * 1000), going = [{key: 'ahead:1', kind: 'ahead', name: 'Before Sand: Part Three'}];
  await guest.route('**/api/state', told(going, {at: soon})); await guest.reload(); await guest.locator('.rows .row', {hasText: held.name}).waitFor();
  // (While her change is being picked, each place with nothing in it says so.)
  const lines = async () => [...new Set(await waiting.locator('p').allTextContents())].sort();
  assert.deepEqual(await lines(), [`Being picked, ready by ${clock}`]); await shot(guest, 'now-4-own-being-picked');
  await guest.getByRole('button', {name: '+ Add a row'}).click(); await guest.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: /^Another daily row/}).click();
  await toast(guest).filter({hasText: `Added a daily row. Being picked, ready by ${clock}`}).waitFor(); await guest.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: 'Done'}).click(); await guest.waitForTimeout(3000);
  // Her pick made meanwhile: at the time it said, the rows hold it, the page never reloaded.
  await guest.evaluate(() => {window.stayed = true;}); await guest.unroute('**/api/state'); await guest.route('**/api/state', told(going, {fill: true}));
  await guest.locator('.rows .row', {hasText: 'Christmas movies 1'}).waitFor({timeout: 40_000}); assert.ok(Date.now() >= soon * 1000 - 1000, 'read again at the time it said, not before');
  assert.equal(await guest.evaluate(() => window.stayed), true, 'no reload'); assert.equal(await waiting.filter({hasText: 'Being picked'}).count(), 0);
  // (No pick today, as every row with nothing for her now says it: learned:D-RW-4.)
  const EMPTY = /^No pick today, so it’s on none of your apps\. It comes on by itself once something good enough is picked\. It picks again (at \d.+|tomorrow at \d.+|soon|each day)\.$/;
  await guest.unroute('**/api/state'); await guest.route('**/api/state', told([{key: 'crew:1', kind: 'crew', name: 'Christopher Nolan, director of Inception', parts: {A: 10, Q: 4}}])); await guest.reload(); await guest.locator('.rows .row', {hasText: held.name}).waitFor();
  {const said = await lines(); assert.equal(said.length, 1); assert.match(said[0], /^No pick today, picks again (at \d.+|tomorrow at \d.+|soon|each day)$/);} await shot(guest, 'now-5-own-empty');
  assert.ok(await waiting.first().evaluate(row => row.classList.contains('waits')), 'dimmed, as any row with nothing for her now');
  await waiting.first().getByRole('button', {name: 'Edit Today’s pick'}).click(); await guest.getByRole('dialog', {name: 'Daily row'}).getByText(EMPTY).waitFor(); await guest.getByRole('dialog', {name: 'Daily row'}).getByRole('button', {name: 'Close'}).click();
  await guest.unroute('**/api/state');
  // Every row the hub fills says the same when it has nothing (learned:D-RW-4): her Recommended Movies known empty (the hub says so:
  // `empty`), so on none of her apps, stays here in its place and says why, in short on the row and whole in its sheet. Her other rows don't.
  await guest.route('**/api/state', async route => {const response = await route.fetch(), body = await response.json(); body.hub.forYouHour = 5; Object.assign(body.hub.people[0], {played: true, empty: ['recommended-movies']}); await route.fulfill({response, json: body}).catch(() => {});});
  await guest.reload(); const recs = guest.locator('.rows .row', {has: guest.getByRole('heading', {name: 'Recommended Movies', exact: true})});
  await recs.getByText('Nothing in it now', {exact: true}).waitFor(); assert.equal(await guest.locator('.rows .row', {hasText: 'Nothing in it now'}).count(), 1);
  await recs.getByRole('button', {name: /^(Edit|About) Recommended Movies$/}).click(); const sheet = guest.getByRole('dialog', {name: 'Recommended Movies'});
  await sheet.getByText('Nothing in it now, so it’s on none of your apps. It comes on by itself once it has something.', {exact: true}).waitFor(); await sheet.getByRole('button', {name: 'Close'}).click();
  assert.ok(await recs.evaluate(row => row.classList.contains('waits')), 'dimmed');
  await guest.unroute('**/api/state');
  // The same story for a row that can't be filled yet (owner, 25 Dec: one rule, not three). As a member who has only downloaded
  // something (no Trakt or MDBList, nothing played): her Watchlist and Recently Watched stay in their places, dimmed, each saying why
  // and what fills it; the Watchlist's sheet says it whole, with the way to connect. Recommended fills from her download: it doesn't wait.
  const downloaded = page => async route => {const response = await route.fetch(), body = await response.json(), me = body.hub.people.find(person => person.id === 'ada'); body.hub.forYouHour = 5;
    // (Her Recently Watched on, whatever her Home holds by now.)
    Object.assign(me, {played: false, fetched: true, trakt: false, lists: false, listsKept: false, history: null, matching: null, home: [...(me.home ?? []).filter(change => change.id !== 'recently-watched' || change.added), {id: 'recently-watched', on: true}]}); delete me.empty; await route.fulfill({response, json: body}).catch(() => {});};
  await guest.route('**/api/state', downloaded(guest)); await guest.reload();
  const own = (page, name) => page.locator('.rows .row', {has: page.getByRole('heading', {name, exact: true})});
  await own(guest, 'Watchlist').getByText('Needs Trakt or MDBList', {exact: true}).waitFor();
  await own(guest, 'Recently Watched').getByText('Fills once you finish something in your apps', {exact: true}).waitFor();
  for (const name of ['Watchlist', 'Recently Watched']) assert.ok(await own(guest, name).evaluate(row => row.classList.contains('waits')), `${name} dimmed`);
  assert.ok(!await own(guest, 'Recommended Movies').evaluate(row => row.classList.contains('waits')), 'Recommended fills from her download');
  await own(guest, 'Watchlist').getByRole('button', {name: /^(Edit|About) Watchlist$/}).click(); const list = guest.getByRole('dialog', {name: 'Watchlist'});
  await list.getByText('Needs Trakt or MDBList, so it’s on none of your apps. It comes on by itself once you connect one.').waitFor();
  assert.match(await list.getByRole('link', {name: 'Connect Trakt or MDBList, for Watchlist'}).getAttribute('href'), /\/accounts$/); await shot(guest, 'waiting-row-sheet');
  await list.getByRole('button', {name: 'Close'}).click(); await guest.unroute('**/api/state');
  // Her manager sees it the same way, said of her, with its switch and its handle to move it, as any row has. (Moving and switching
  // one is tested where nothing is saved over her: tests/api.test.mjs.)
  await owner.route('**/api/state', downloaded(owner)); await owner.goto(BASE + '/#/person/ada/home'); await owner.reload();
  const theirs = own(owner, 'Recently Watched'); await theirs.getByText('Fills once they finish something in their apps', {exact: true}).waitFor();
  assert.equal(await theirs.getByRole('switch', {name: 'Show Recently Watched on Home'}).isEnabled(), true); assert.equal(await theirs.getByRole('button', {name: 'Move Recently Watched'}).count(), 1);
  await owner.unroute('**/api/state');
  // On the hub's Home, by what is going on that is good enough for anyone: one thing, in the first place; the others are each person's.
  const one = {key: 'ahead:1', kind: 'ahead', name: 'Before Sand: Part Three', why: {title: 'Sand: Part Three', seen: ago + 20 * 86400, more: 2}, parts: {A: 0, T: 25, Q: 3, F: 0}, posters: []};
  await owner.route('**/api/previews*', async route => {const answer = await route.fetch(); await route.fulfill({response: answer, json: {...await answer.json(), now: one, going: [one]}}).catch(() => {});});
  await owner.goto(BASE + '/#/hub'); await owner.reload(); await owner.locator('.rows .row', {hasText: 'Before Sand: Part Three · Unless something of their own is better'}).waitFor();
  const each = owner.locator('.rows .row', {hasText: 'Each person’s best pick of the day, from what they watch and what’s going on in film'}), others = await each.count();
  await owner.getByRole('button', {name: '+ Add a row'}).click(); if (shots) await shot(owner, 'now-6-add-row'); await owner.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: /^Another daily row/}).click();
  await toast(owner).filter({hasText: 'Added a daily row'}).waitFor(); await owner.getByRole('dialog', {name: 'Add a row'}).getByRole('button', {name: 'Done'}).click(); for (let i = 0; i < 40 && await each.count() !== others + 1; i++) await owner.waitForTimeout(100);
  assert.equal(await each.count(), others + 1); assert.equal(await owner.locator('.rows .row', {hasText: 'Before Sand: Part Three'}).count(), 1, 'never on two rows'); await owner.unroute('**/api/previews*');
}

// Leaving the hub (worker/api.ts, leave): Leave this hub, under You on her own page, asks first and says what happens; then her page says
// only that she left, with Sign out. Her manager's view of her has no such button: it says she left, with Bring back. On People she is
// marked Left, and Needs a look names her with Bring back and Remove (Remove asks first, as anywhere); Bring back says her apps sign in
// again. (She is brought back, as she was.)
{
  await guest.goto(BASE + '/#/me/you'); await guest.reload(); await guest.getByRole('button', {name: 'Leave this hub'}).click();
  const asked = guest.getByRole('dialog', {name: 'Leave this hub?'});
  await asked.getByText('Your apps are signed out and nothing plays. Nothing of yours is deleted yet: the manager can bring you back or remove you.', {exact: true}).waitFor();
  if (shots) await shot(guest, 'leave-1-confirm');
  await asked.getByRole('button', {name: 'Leave', exact: true}).click();
  await guest.getByText('You left this hub. The manager can bring you back.', {exact: true}).waitFor(); await guest.getByRole('button', {name: 'Sign out', exact: true}).waitFor();
  assert.equal(await guest.locator('nav.tabs').count(), 0, 'nothing else of her page'); assert.equal(await guest.getByRole('button', {name: 'Leave this hub'}).count(), 0);
  if (shots) await shot(guest, 'leave-2-left');
  // Her manager's view of her: said, with Bring back; never Leave this hub.
  await owner.goto(BASE + '/#/person/ada/settings'); await owner.reload();
  await owner.locator('.notice', {hasText: 'Ada left the hub. Nothing plays or syncs for them, and nothing of theirs is deleted, until you bring them back or remove them.'}).getByRole('button', {name: 'Bring Ada back'}).waitFor();
  assert.equal(await owner.getByRole('button', {name: 'Leave this hub'}).count(), 0);
  // People: marked Left, and the line under Needs a look with both actions.
  await owner.goto(BASE + '/#/'); await owner.locator('ul.people li', {hasText: 'Ada'}).getByText('Left', {exact: true}).waitFor();
  const line = owner.locator('.card.needs li.with-action', {hasText: 'Ada left the hub.'}); await line.waitFor();
  if (shots) await shot(owner, 'leave-3-needs');
  await line.getByRole('button', {name: 'Remove Ada'}).click(); const removing = owner.getByRole('dialog', {name: 'Remove Ada?'}); await removing.waitFor();
  await removing.getByRole('button', {name: 'Cancel'}).click(); await removing.waitFor({state: 'detached'});
  await line.getByRole('button', {name: 'Bring Ada back'}).click();
  await toast(owner).filter({hasText: 'Ada is back. Their apps need to sign in again with the new app password, under Connect.'}).waitFor(); await line.waitFor({state: 'detached'});
  await guest.reload(); await guest.getByRole('button', {name: 'Leave this hub'}).waitFor();
}

// Connect: one tab for a person's own app login, their profile circles, Quick Connect and signed-in apps. Credentials and circle
// management are the member's; the manager sees the same tab for a person and cleans up without credentials; Quick Connect through
// a circle approves a profile in it (no PIN on the site; the site already authenticated the approver).
{
  assert.equal(await owner.evaluate(async () => {const hub = (await (await fetch('/api/state')).json()).hub;
    return (await fetch('/api/people/bo', {method: 'PUT', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: 'Bo', groupId: hub.groups[0].id, rows: null, settings: {}, can: {arrange: true, add: true, playback: true}, trakt: false, lists: false})})).status;}), 200);
  const boLink = await owner.evaluate(async () => (await (await fetch('/api/people/bo/signin')).json()).link), bo = await open();
  await bo.goto(boLink); await bo.getByLabel('Password').fill('bo circle pass'); await bo.getByRole('button', {name: 'Continue'}).click(); await bo.waitForURL(/#\/me/); await bo.locator('.person-head h1').waitFor();
  await guest.goto(BASE + '/#/me/connect'); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
  {const layout = await guest.evaluate(() => {const el = document.querySelector('.connect-page'), box = el?.getBoundingClientRect(); return {display: el && getComputedStyle(el).display, width: box?.width ?? 0, page: document.documentElement.scrollWidth, view: innerWidth};});
    assert.equal(layout.display, 'block', 'Connect is a vertical page, not a horizontal form row'); assert.ok(layout.width <= 720 && layout.page <= layout.view, JSON.stringify(layout));}
  {const edges = await guest.evaluate(() => [...document.querySelectorAll('.connect-page .creds > div')].map(row => {
    const dd = row.querySelector('dd')?.getBoundingClientRect(), buttons = [...row.querySelectorAll('button')], last = buttons.at(-1)?.getBoundingClientRect();
    return dd && last ? Math.round(dd.right - last.right) : 99;
  }));
    assert.ok(edges.every(edge => edge >= 0 && edge <= 2), `sign-in buttons align right on a phone: ${edges.join(', ')}`);}
  // Each Copy copies its own value, at once: the Username's too (its button once built the copy and never ran it).
  // (The login comes with the sign-in details, a moment after the page: read once it is there.)
  await credRow(guest, 'Username').locator('code').filter({hasText: /^[a-z0-9-]+$/}).waitFor();
  await copiedOn(guest); const [username, server] = [await credRow(guest, 'Username').locator('code').textContent(), await credRow(guest, 'Server').locator('code').textContent()];
  await credRow(guest, 'Username').getByRole('button', {name: 'Copy'}).click(); await toast(guest).filter({hasText: /^Copied$/}).waitFor();
  await credRow(guest, 'Server').getByRole('button', {name: 'Copy'}).click();
  assert.match(server, /^http:\/\/[^/]+\/h\/\w+$/); assert.deepEqual(await copied(guest), [username, server], 'Username and Server each copy their own value');
  // The Username is the login the hub keeps, never the name: what is copied is what signs an app in (learned:D-PE-18).
  {const kept = await guest.evaluate(async () => {const state = await (await fetch('/api/state')).json(), me = state.hub.people.find(one => one.id === state.personId); return {name: me.name, login: (await (await fetch(`/api/people/${me.id}/signin`)).json()).username};});
    assert.equal(username, kept.login); assert.match(username, /^[a-z0-9]+(-[a-z0-9]+)*$/); assert.notEqual(username, kept.name, `${kept.name}: the login, not the name`);
    assert.match(await guest.locator('.connect-page .connect-note').first().innerText(), /^Capitals don’t matter\. This password is only for apps/);}
  // The server address, the username and the password once shown are whole at a phone's 375 px, and on a wide screen (where the
  // label sits beside the value), as long as a real hub's address.
  await credRow(guest, 'Password').getByRole('button', {name: 'Show'}).click();
  await guest.setViewportSize({width: 375, height: 812}); await guest.waitForTimeout(250); allShown(await credsShown(guest.locator('.connect-page'), true), 'Connect at 375 px');
  await quietShot(guest, guest.locator('.connect-page .creds'), 'real-signin-375');
  await guest.setViewportSize({width: 1280, height: 900}); await guest.waitForTimeout(250); allShown(await credsShown(guest.locator('.connect-page'), true), 'Connect, wide');
  await guest.setViewportSize({width: 390, height: 844}); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
  const tabs = await guest.locator('nav.tabs a').allTextContents(); assert.ok(tabs.includes('Connect') && !tabs.includes('Devices') && !tabs.includes('Circles'), tabs.join(', '));
  await guest.getByRole('heading', {name: 'Your app login', exact: true}).waitFor(); await guest.locator('.connect-note').getByText('Rotate the password to sign every app out.', {exact: false}).waitFor();
  // Rotate is a link in the note under the login card (each row of the card a label over its value and copy), with the same confirm.
  assert.equal(await guest.locator('.creds button', {hasText: 'Rotate'}).count(), 0); await guest.locator('.connect-note').getByText('Rotate the password to sign every app out.', {exact: false}).waitFor();
  await guest.locator('.connect-note').getByRole('button', {name: 'Rotate the password', exact: true}).click(); const rotateAsk = guest.getByRole('dialog', {name: 'Rotate your app password?'}); await rotateAsk.waitFor();
  await rotateAsk.getByText('Every app signed in as you is signed out, and a circle’s device on you now goes back to its profile picker. The old password stops working, and the username stays the same. Sign in again with the new password.', {exact: true}).waitFor(); await rotateAsk.getByRole('button', {name: 'Cancel'}).click();
  // Three sections, in this order, each headed as a Hub tab's sections are: getting into the apps, her circles, then her sign-ins last
  // (the one list that grows).
  assert.deepEqual(await guest.locator('.connect-page .section-head h2').allTextContents(), ['Getting into the apps', 'Your circles', 'Your sign-ins']);
  // In no circle yet, her PIN is one quiet line (it is asked only on a circle's TVs), and its link opens the PIN to type.
  const pinLine = guest.locator('.connect-page .pin-line'); await pinLine.getByText('A profile PIN keeps your profile closed on shared devices.', {exact: false}).waitFor(); assert.equal(await guest.locator('.card.circles-pin').count(), 0);
  await pinLine.getByRole('button', {name: 'Set a PIN', exact: true}).click(); await guest.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Profile PIN'); assert.equal(await pinLine.count(), 0);
  const pinRow = guest.locator('.card.circles-pin .setting').filter({hasText: 'Profile PIN'});
  await pinRow.getByLabel('Profile PIN').fill('1234'); await pinRow.getByRole('button', {name: 'Set'}).click(); await toast(guest).filter({hasText: 'Profile PIN set'}).waitFor(); await pinRow.getByRole('button', {name: 'Manage', exact: true}).waitFor(); assert.equal(await pinRow.getByLabel('Profile PIN').count(), 0); assert.equal(await pinRow.getByRole('button', {name: 'Remove', exact: true}).count(), 0);
  await pinRow.getByRole('button', {name: 'Manage', exact: true}).click(); await pinRow.getByLabel('Profile PIN').fill('5678'); await pinRow.getByRole('button', {name: 'Save', exact: true}).waitFor(); await pinRow.getByRole('button', {name: 'Remove', exact: true}).waitFor(); assert.equal(await pinRow.getByRole('button', {name: 'Cancel', exact: true}).count(), 0); await pinRow.getByRole('button', {name: 'Save', exact: true}).click(); await toast(guest).filter({hasText: 'Profile PIN changed'}).waitFor(); await pinRow.getByRole('button', {name: 'Manage', exact: true}).waitFor();
  // The personal login has its own Quick Connect block, with no PIN field (PINs are only for circles) and no circle dropdown.
  assert.equal(await guest.getByLabel('Circle on the TV').count(), 0);
  const personal = await tvAsks(); await guest.getByLabel('Quick Connect code').fill(personal.Code); await guest.getByRole('button', {name: 'Approve'}).click();
  await toast(guest).filter({hasText: 'Quick Connect approved'}).waitFor(); assert.equal(await tvIn(personal), true);
  await guest.getByRole('button', {name: '+ New circle', exact: true}).click(); const newSheet = guest.getByRole('dialog', {name: 'New circle'}); await newSheet.getByLabel('Circle name').fill('Family TV'); await newSheet.getByRole('button', {name: 'Make circle'}).click();
  await toast(guest).filter({hasText: 'Family TV made'}).waitFor(); const sheet = guest.getByRole('dialog', {name: 'Family TV'}); await sheet.waitFor();
  await sheet.locator('.creds code').filter({hasText: /^circle-family-tv$/}).waitFor(); await sheet.getByRole('button', {name: 'Show'}).waitFor({state: 'visible'});
  assert.equal(await sheet.locator('.creds code').filter({hasText: /^\d/}).count(), 0, 'the circle password starts hidden');
  await copiedOn(guest); await credRow(sheet, 'Username').getByRole('button', {name: 'Copy'}).click(); await toast(guest).filter({hasText: /^Copied$/}).waitFor();
  assert.deepEqual(await copied(guest), ['circle-family-tv'], 'the circle’s Username copies its username');
  // Whole in the sheet too, at 375 px and wide: the server address as long as a real hub's.
  await guest.setViewportSize({width: 375, height: 812}); await guest.waitForTimeout(250); allShown(await credsShown(sheet, true), 'circle sheet at 375 px');
  await quietShot(guest, sheet.locator('.creds'), 'real-circle-signin-375');
  await guest.setViewportSize({width: 1280, height: 900}); await guest.waitForTimeout(250); allShown(await credsShown(sheet, true), 'circle sheet, wide');
  await guest.setViewportSize({width: 390, height: 844}); await guest.waitForTimeout(250);
  await sheet.getByRole('button', {name: 'Show'}).click(); const shown = sheet.getByLabel('Circle password'), first = await shown.textContent(); assert.match(first, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/);
  assert.equal(await sheet.locator('.creds button', {hasText: 'Rotate'}).count(), 0); await sheet.getByRole('button', {name: 'Rotate the password', exact: true}).click(); const sureRotate = guest.getByRole('dialog', {name: /^Rotate Family TV/}); await sureRotate.getByRole('button', {name: 'Rotate', exact: true}).click();
  await toast(guest).filter({hasText: 'New circle password made.'}).waitFor(); const second = await shown.textContent(); assert.match(second, /^[a-z]+-[a-z]+-[a-z]+-\d\d$/); assert.notEqual(second, first);
  await sheet.getByRole('radio', {name: 'People', exact: true}).click();
  await sheet.locator('.share-text code').filter({hasText: /#\/circle\//}).waitFor(); const link = await sheet.locator('.share-text > code').textContent(), firstCode = await sheet.locator('.join-code-line code').textContent(); assert.match(firstCode, /^\d{6}$/);
  await sheet.getByRole('button', {name: 'New code'}).click();
  await toast(guest).filter({hasText: 'New join code made. The old code no longer works.'}).waitFor();
  await guest.waitForFunction(old => document.querySelector('dialog.sheet .join-code-line code')?.textContent !== old && /^\d{6}$/.test(document.querySelector('dialog.sheet .join-code-line code')?.textContent ?? ''), firstCode);
  const secondCode = await sheet.locator('.join-code-line code').textContent();
  await sheet.getByRole('button', {name: 'New link'}).click();
  await toast(guest).filter({hasText: 'New invite link and code made. The old ones no longer work.'}).waitFor(); await guest.waitForFunction(old => document.querySelector('dialog.sheet .share-text > code')?.textContent !== old && !!document.querySelector('dialog.sheet .share-text > code')?.textContent, link);
  await guest.waitForFunction(old => document.querySelector('dialog.sheet .join-code-line code')?.textContent !== old && /^\d{6}$/.test(document.querySelector('dialog.sheet .join-code-line code')?.textContent ?? ''), secondCode);
  const joinCode = await sheet.locator('.join-code-line code').textContent(); assert.equal(await sheet.getByLabel('Name of someone in the hub').count(), 0, 'owners share a code instead of typing a name');
  assert.equal(await sheet.locator('.join-code-line').evaluate(el => el.scrollWidth <= el.clientWidth), true, 'the join code card stays within the share card');
  if (shots) {await guest.setViewportSize({width: 1280, height: 900}); await guest.waitForTimeout(250); await guest.screenshot({path: `${shots}/circle-sheet-wide.png`}); await guest.setViewportSize({width: 390, height: 844}); await guest.waitForTimeout(250); await guest.screenshot({path: `${shots}/circle-sheet-phone.png`});}
  for (const width of [600, 390]) {
    await guest.setViewportSize({width, height: 844}); await guest.waitForTimeout(120);
    const [content, view] = await sheet.locator('.sheet-body').evaluate(el => [el.scrollWidth, el.clientWidth]);
    assert.ok(content <= view, `circle sheet ${width}px must not scroll sideways: ${content} > ${view}`);
  }
  // Each circle has its own Quick Connect block. It approves a profile in the circle; the site session is the authentication.
  await sheet.getByRole('radio', {name: 'Access', exact: true}).click();
  assert.equal(await sheet.getByLabel('Profile PIN for Quick Connect').count(), 0);
  const tv = await tvAsks(); await sheet.getByLabel('Quick Connect code').fill(tv.Code); await sheet.getByRole('button', {name: 'Approve'}).click();
  await toast(guest).filter({hasText: 'Quick Connect approved'}).waitFor(); assert.equal(await tvIn(tv), true);
  // (This browser part makes no player setups, so the token exchange itself is covered by the API suite: here the approval is
  // recorded for Ada through the circle, which is the site's part.)
  assert.deepEqual(sqlLocal(`SELECT q.person, c.name FROM quick q JOIN circles c ON c.hub = q.hub AND c.id = q.circle WHERE q.code = '${tv.Code}'`)[0].results, [{person: 'ada', name: 'Family TV'}]);
  await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'}); await guest.locator('.accounts li', {hasText: 'Family TV'}).getByText('You manage this', {exact: true}).waitFor();
  await wide(guest, 'connect-own-wide'); await shot(guest, 'connect-own-phone');
  // A TV signed in with the circle's login is listed under it on Connect, apart from her own apps (learned:D-PE-10); Sign out there sends it
  // back to the circle's picker (learned:D-PE-11); a wait on her PIN there is said beside the circle, with Clear it (learned:D-PE-9).
  // (Written in straight: this part makes no player setups, so no TV signs in for real.)
  {
    const {hub: famHub, id: famId} = sqlLocal("SELECT hub, id FROM circles WHERE name = 'Family TV'")[0].results[0], pinKey = `circle-pin:${famHub}:${famId}:ada`;
    sqlLocal(`INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, circle) VALUES ('browser-circle-tv', 'browsertv0000001', '${famHub}', 'ada', 'browser-circle-tv', 'AIOStreams', 'Lounge TV', unixepoch(), unixepoch(), '${famId}');
      INSERT INTO circle_gates (id, hub, circle, device, app, name, expires, created, ref) VALUES ('browser-circle-tv2', '${famHub}', '${famId}', 'browser-circle-tv2', 'AIOStreams', 'Hall TV', unixepoch() + 3600, unixepoch(), 'browsertv0000002');
      INSERT OR REPLACE INTO attempts (key, count, reset, tv) VALUES ('${pinKey}', 7, unixepoch() + 86400, 'Lounge TV')`);
    await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
    // The circle's TVs are on its card (one circle, one place), never among her own sign-ins.
    const famCard = guest.locator('.circle-cards > li', {hasText: 'Family TV'}), lounge = famCard.locator('.card-tvs li', {hasText: 'Lounge TV'}); await lounge.getByText('AIOStreams · On you now', {exact: true}).waitFor();
    await lounge.getByRole('button', {name: 'Switch profile on Lounge TV', exact: true}).waitFor();
    // Set apart from the circles around it: a caption, then compact rows, each its kind's icon (both are TVs), its name in regular weight and its status on one line.
    await famCard.locator('.card-tvs-cap').getByText('Devices signed in with its login', {exact: true}).waitFor(); assert.equal(await famCard.locator('.card-tvs li .device-icon.tv[aria-hidden="true"] svg').count(), 2);
    assert.equal(await lounge.locator('.tv-name').textContent(), 'Lounge TV'); assert.equal(await lounge.locator('.tv-name').evaluate(name => getComputedStyle(name).fontWeight), '400');
    // The icon sits level with the name it belongs to, on a row with Switch profile (taller) as on one without (owner, 27 Dec: it rode high).
    for (const row of [lounge, famCard.locator('.card-tvs li', {hasText: 'Hall TV'})]) {
      const [icon, name] = await Promise.all([row.locator('.device-icon').boundingBox(), row.locator('.tv-name').boundingBox()]);
      assert.ok(Math.abs((icon.y + icon.height / 2) - (name.y + name.height / 2)) <= 2, `icon level with its name: ${JSON.stringify({icon, name})}`);
    }
    // (On one line where there is room: on a phone the status may wrap under the name, beside Switch profile.)
    const wasSize = guest.viewportSize(); await guest.setViewportSize({width: 1280, height: 900}); await guest.waitForTimeout(250);
    assert.equal(await lounge.locator('.tv-line').evaluate(line => {const [name, state] = line.children; return Math.abs(name.getBoundingClientRect().top - state.getBoundingClientRect().top) < 8;}), true, 'name and status on one line');
    await guest.setViewportSize(wasSize); await guest.waitForTimeout(250);
    assert.equal(await guest.locator('.own-devices li', {hasText: 'Lounge TV'}).count(), 0, 'not among her own apps');
    const hall = famCard.locator('.card-tvs li', {hasText: 'Hall TV'}); await hall.getByText('AIOStreams · Not on you yet', {exact: true}).waitFor();
    assert.equal(await guest.locator('.card-tvs .wasnt-you').count(), 0, 'not on a TV on her now, nor on one never on her');
    // Her own Needs a look, at the top of her page (learned:D-NT-8): the same wait, under Your profile, with Clear it after it.
    const own = guest.locator('.card.needs.own-needs'); await own.getByRole('heading', {name: 'Needs a look', exact: true}).waitFor(); await own.locator('strong', {hasText: 'Your profile'}).waitFor();
    const ownLine = own.locator('li.with-action'); await ownLine.getByRole('link', {name: /^Your PIN is waiting [45] minutes on Lounge TV, after 7 wrong tries\.$/}).waitFor(); assert.equal(await ownLine.locator('button.ghost.small', {hasText: 'Clear it'}).count(), 1);
    const waiting = guest.locator('.accounts li', {hasText: 'Family TV'}).locator('.pin-wait'); await waiting.getByText(/^After wrong PINs on your profile here, its devices wait [45] minutes before the next try\./).waitFor();
    await waiting.getByRole('button', {name: 'Clear it', exact: true}).click(); await toast(guest).filter({hasText: 'Wait cleared. Your PIN opens your profile again.'}).waitFor();
    await waiting.waitFor({state: 'detached'}); await ownLine.waitFor({state: 'detached'}); assert.deepEqual(sqlLocal(`SELECT count(*) AS n FROM attempts WHERE key = '${pinKey}'`)[0].results, [{n: 0}]);
    // On her, it offers Switch profile, the one name for taking someone off a shared TV (learned:D-UI-3), never Sign out.
    assert.equal(await lounge.getByRole('button', {name: 'Sign out'}).count(), 0);
    await lounge.getByRole('button', {name: 'Switch profile on Lounge TV', exact: true}).click(); const back = guest.getByRole('dialog', {name: 'Switch profile on Lounge TV?'});
    await back.getByText('It goes to choosing who’s watching.', {exact: true}).waitFor();
    await back.getByRole('button', {name: 'Switch profile'}).click(); await toast(guest).filter({hasText: 'Lounge TV is choosing who’s watching'}).waitFor();
    assert.deepEqual(sqlLocal("SELECT (SELECT count(*) FROM devices WHERE id = 'browser-circle-tv') AS line, (SELECT count(*) FROM circle_gates WHERE id = 'browser-circle-tv' AND ref = 'browsertv0000001') AS gate")[0].results, [{line: 0, gate: 1}]);
    await lounge.getByText('AIOStreams · Last on you just now', {exact: true}).waitFor();
    // Last on her, a quiet way to her PIN, as it stands: Set a PIN with none, Change your PIN with one; it opens the PIN to type.
    const hadPin = sqlLocal("SELECT hub, pin, updated FROM person_pins WHERE person = 'ada'")[0].results;
    const pinFocused = () => guest.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Profile PIN');
    try {
      sqlLocal("DELETE FROM person_pins WHERE person = 'ada'"); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
      await lounge.getByRole('button', {name: 'Wasn’t you? Set a PIN', exact: true}).click(); await pinFocused();
      assert.equal(await hall.getByRole('button').count(), 0);
      sqlLocal(`INSERT INTO person_pins (hub, person, pin, updated) VALUES ('${famHub}', 'ada', 'not-a-real-hash', unixepoch())`); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
      assert.equal(await guest.locator('.card.circles-pin').getByLabel('Profile PIN').count(), 0, 'set: closed until asked');
      await lounge.getByRole('button', {name: 'Wasn’t you? Change your PIN', exact: true}).click(); await pinFocused();
    } finally {
      sqlLocal(`DELETE FROM person_pins WHERE person = 'ada'; ${hadPin.map(row => `INSERT INTO person_pins (hub, person, pin, updated) VALUES ('${row.hub}', 'ada', '${row.pin}', ${row.updated});`).join(' ')}`);
    }
    sqlLocal("DELETE FROM circle_gates WHERE id IN ('browser-circle-tv', 'browser-circle-tv2'); DELETE FROM circle_seen WHERE tv = 'browsertv0000001'"); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
  }
  // Bo joins from Connect by typing the shared code, and sees the circle with its credentials but no owner controls.
  await bo.goto(BASE + '/#/me/connect'); await bo.reload(); await bo.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor(); await bo.getByRole('button', {name: 'Join with a code', exact: true}).click(); await bo.getByLabel('Circle join code').fill(joinCode); await bo.getByRole('button', {name: 'Join', exact: true}).click();
  await toast(bo).filter({hasText: 'Joined Family TV'}).waitFor(); await bo.locator('.accounts li', {hasText: 'Family TV'}).getByRole('button', {name: 'Open Family TV'}).click(); const boSheet = bo.getByRole('dialog', {name: 'Family TV'}); await boSheet.waitFor();
  await boSheet.locator('.creds code').filter({hasText: /^circle-family-tv$/}).waitFor(); assert.equal(await boSheet.getByRole('button', {name: 'Rotate'}).count(), 0); assert.equal(await boSheet.getByRole('heading', {name: 'Share a link or code'}).count(), 0); await boSheet.getByRole('button', {name: 'Leave', exact: true}).waitFor(); await boSheet.getByRole('button', {name: 'Close'}).click();
  // The manager sees the same Connect tab for Ada, and administers her circles fully: login, invites, adding people, order and cleanup.
  await owner.goto(BASE + '/#/person/ada/connect'); await owner.reload(); await owner.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor(); await owner.getByRole('heading', {name: 'Ada’s app login', exact: true}).waitFor();
  const managerPin = owner.locator('.card.circles-pin .setting').filter({hasText: 'Profile PIN'});
  await managerPin.getByText('PIN is set. It is asked before their profile opens inside a circle.', {exact: true}).waitFor();
  assert.equal(await managerPin.getByLabel('Profile PIN').count(), 0);
  await managerPin.getByRole('button', {name: 'Manage', exact: true}).click();
  await managerPin.getByLabel('Profile PIN').fill('2468'); await managerPin.getByRole('button', {name: 'Save', exact: true}).click();
  await toast(owner).filter({hasText: 'Profile PIN changed'}).waitFor(); await managerPin.getByRole('button', {name: 'Manage', exact: true}).waitFor();
  await managerPin.getByRole('button', {name: 'Manage', exact: true}).click(); await managerPin.getByRole('button', {name: 'Remove', exact: true}).click();
  const removePin = owner.getByRole('dialog', {name: 'Remove Ada’s profile PIN?'}); await removePin.getByRole('button', {name: 'Remove PIN'}).click();
  await toast(owner).filter({hasText: 'Profile PIN removed'}).waitFor();
  await managerPin.getByLabel('Profile PIN').fill('1357'); await managerPin.getByRole('button', {name: 'Set', exact: true}).click();
  await toast(owner).filter({hasText: 'Profile PIN set'}).waitFor(); await managerPin.getByRole('button', {name: 'Manage', exact: true}).waitFor();
  // Under her circles, whoever runs the hub has New circle with her and, once there is a circle she isn't in, Add to a circle: the same
  // add as a circle's sheet, its name check included (learned:D-PE-17), refused in the Worker's words and kept picked to try again.
  await owner.getByRole('button', {name: '+ New circle with Ada', exact: true}).waitFor(); assert.equal(await owner.getByRole('button', {name: 'Add to a circle', exact: true}).count(), 0, 'in every circle there is');
  const den = await owner.evaluate(async () => (await (await fetch('/api/circles', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: 'Den', members: ['bo']})})).json()).circle.id);
  sqlLocal("UPDATE people SET data = json_set(data, '$.alias', 'Ada') WHERE id = 'bo'"); await owner.reload(); await owner.getByRole('heading', {name: 'Ada’s circles', exact: true}).waitFor();
  await owner.getByRole('button', {name: 'Add to a circle', exact: true}).click(); const circlePick = owner.getByRole('dialog', {name: 'Circles to add Ada to'});
  assert.deepEqual(await circlePick.getByRole('checkbox').evaluateAll(boxes => boxes.map(box => box.getAttribute('aria-label'))), ['Den, 1 person']);
  await circlePick.getByRole('checkbox', {name: 'Den, 1 person'}).check(); await owner.getByRole('button', {name: 'Add Ada', exact: true}).click();
  await toast(owner).filter({hasText: 'Someone in Den is called Ada already. Pick another name, so the two can be told apart.'}).waitFor(); await owner.locator('.circle-add .show-chip', {hasText: 'Den'}).waitFor();
  sqlLocal("UPDATE people SET data = json_remove(data, '$.alias') WHERE id = 'bo'"); await owner.getByRole('button', {name: 'Add Ada', exact: true}).click(); await toast(owner).filter({hasText: 'Ada added to Den'}).waitFor();
  await owner.locator('.circle-cards > li', {hasText: 'Den'}).waitFor(); await owner.locator('.circle-add').waitFor({state: 'detached'}); assert.equal(await owner.getByRole('button', {name: 'Add to a circle', exact: true}).count(), 0, 'in every circle again');
  assert.equal(await owner.evaluate(async id => (await fetch(`/api/circles/${id}`, {method: 'DELETE'})).status, den), 200); await owner.reload(); await owner.getByRole('heading', {name: 'Ada’s circles', exact: true}).waitFor();
  // A TV of the circle on Bo (written in straight, as above): its card says who it is on now, and Switch profile sends it to
  // choosing who's watching, still signed in to the circle (learned:D-PE-10, D-PE-11).
  const famIds = sqlLocal("SELECT hub, id FROM circles WHERE name = 'Family TV'")[0].results[0];
  sqlLocal(`INSERT INTO devices (id, ref, hub, person, device, app, name, seen, created, circle) VALUES ('browser-circle-tv3', 'browsertv0000003', '${famIds.hub}', 'bo', 'browser-circle-tv3', 'AIOStreams', 'Porch TV', unixepoch(), unixepoch(), '${famIds.id}')`);
  await owner.reload(); await owner.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor();
  assert.equal(await owner.getByLabel('Circle on the TV').count(), 0); await owner.locator('.accounts li', {hasText: 'Family TV'}).getByRole('button', {name: 'Open Family TV'}).click();
  const adminSheet = owner.getByRole('dialog', {name: 'Family TV'}); await adminSheet.waitFor(); await adminSheet.locator('.creds code').filter({hasText: /^circle-family-tv$/}).waitFor(); await adminSheet.getByRole('button', {name: 'Rotate the password', exact: true}).waitFor(); await adminSheet.getByRole('heading', {name: 'Cleanup', exact: true}).waitFor();
  {
    const porch = adminSheet.locator('.circle-tvs li', {hasText: 'Porch TV'}); await porch.getByText(/^AIOStreams · On Bo now · Used /).waitFor(); // (when: the page goes by the run's clock, which may be shifted; unixepoch() above is not)
    await porch.getByRole('button', {name: 'Switch profile on Porch TV', exact: true}).click(); const sure = owner.getByRole('dialog', {name: 'Switch profile on Porch TV?'});
    await sure.getByText('Bo is on it now. It goes to choosing who’s watching.', {exact: true}).waitFor();
    await sure.getByRole('button', {name: 'Switch profile', exact: true}).click(); await toast(owner).filter({hasText: 'Porch TV is choosing who’s watching'}).waitFor();
    await porch.getByText('AIOStreams · At the profile picker', {exact: true}).waitFor(); assert.equal(await porch.getByRole('button', {name: /^Switch profile/}).count(), 0, 'at the picker: no profile to switch');
    assert.deepEqual(sqlLocal("SELECT (SELECT count(*) FROM devices WHERE id = 'browser-circle-tv3') AS line, (SELECT count(*) FROM circle_gates WHERE id = 'browser-circle-tv3' AND ref = 'browsertv0000003') AS gate")[0].results, [{line: 0, gate: 1}]);
    sqlLocal("DELETE FROM circle_gates WHERE id = 'browser-circle-tv3'; DELETE FROM circle_seen WHERE tv = 'browsertv0000003'");
  }
  await adminSheet.getByRole('radio', {name: 'People', exact: true}).click(); await adminSheet.getByRole('heading', {name: 'Share a link or code', exact: true}).waitFor();
  // The add sits under Members, where whoever it adds lands; the link and code come after it (learned:D-UI-6).
  assert.equal(await adminSheet.locator('button.add-row:has(~ h3:text-is("Share a link or code"))').count(), 1, 'the add above the link and code');
  if (shots) {await owner.setViewportSize({width: 1280, height: 900}); await owner.waitForTimeout(250); await owner.screenshot({path: `${shots}/circle-admin-sheet-wide.png`}); await owner.setViewportSize({width: 390, height: 844});}
  await adminSheet.getByRole('button', {name: 'Remove Bo from Family TV'}).click(); const removeAsk = owner.getByRole('dialog', {name: 'Remove Bo from Family TV?'}); await removeAsk.getByRole('button', {name: 'Remove'}).click(); await toast(owner).filter({hasText: 'Bo removed from Family TV'}).waitFor();
  await adminSheet.getByRole('heading', {name: 'Bo', exact: true}).waitFor({state: 'detached'}); await adminSheet.getByRole('button', {name: 'Close'}).click();
  await owner.setViewportSize({width: 390, height: 844}); await wide(owner, 'connect-manager-wide'); await shot(owner, 'connect-manager-phone');
  await owner.goto(BASE + '/#/'); await owner.reload(); await owner.locator('section.circles-admin').getByRole('heading', {name: 'Circles', exact: true}).waitFor(); await owner.locator('section.circles-admin .accounts li', {hasText: 'Family TV'}).waitFor();
  // The manager can make a circle they run, choose people now, and add or remove them directly; its login is theirs too.
  // (Made from the shared add, which opens in a sheet, as people are picked in it: learned:D-UI-6. Its name gets the focus. Made, the sheet
  // closes and the circle opens.)
  await owner.locator('section.circles-admin').getByRole('button', {name: '+ New circle'}).click(); const makeSheet = owner.getByRole('dialog', {name: 'New circle'}), newManaged = makeSheet.getByRole('form', {name: 'New circle'});
  await newManaged.getByLabel('Circle name').waitFor(); assert.equal(await owner.evaluate(() => document.activeElement?.id), 'circle-name'); await newManaged.getByLabel('Circle name').fill('Kids TV');
  await newManaged.getByRole('checkbox', {name: 'Bo', exact: true}).check(); await newManaged.getByRole('button', {name: 'Make circle'}).click(); await toast(owner).filter({hasText: 'Kids TV made'}).waitFor(); await makeSheet.waitFor({state: 'detached'});
  const managedSheet = owner.getByRole('dialog', {name: 'Kids TV'}); await managedSheet.waitFor(); await managedSheet.locator('.creds code').filter({hasText: /^circle-kids-tv$/}).waitFor(); await managedSheet.getByRole('button', {name: 'Show'}).waitFor({state: 'visible'});
  await managedSheet.getByRole('radio', {name: 'People', exact: true}).click(); await managedSheet.getByRole('heading', {name: 'Share a link or code', exact: true}).waitFor(); await managedSheet.getByRole('heading', {name: 'Bo', exact: true}).waitFor();
  assert.equal(await managedSheet.getByRole('heading', {name: 'Add people', exact: true}).count(), 0);
  // Adding or inviting from the hub is the shared add, opened in place inside the sheet (learned:D-UI-6), straight onto the people to
  // pick: no Cancel, and no Add now or Send invite until someone is picked. With nobody picked, Escape or a tap away is the button again.
  const addHub = managedSheet.getByRole('button', {name: '+ Add or invite from the hub', exact: true}), pickForm = managedSheet.getByRole('form', {name: 'Add or invite from the hub'});
  const pickOpen = async () => {await addHub.click(); await pickForm.getByRole('checkbox', {name: 'Ada', exact: true}).waitFor(); assert.equal(await pickForm.getByRole('button', {name: /People to add or invite/}).getAttribute('aria-expanded'), 'true', 'its list open at once');};
  await pickOpen(); assert.equal(await owner.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Search people', 'the search has the focus');
  assert.equal(await pickForm.locator('button').filter({hasText: /^(Cancel|Add now|Send invite)$/}).count(), 0, 'nothing to finish with until someone is picked');
  await owner.keyboard.press('Escape'); await pickForm.waitFor({state: 'detached'}); await focusOn(owner, '+ Add or invite from the hub', 'Escape: the button again, with the focus');
  await pickOpen(); await managedSheet.getByRole('heading', {name: 'Share a link or code', exact: true}).click(); await pickForm.waitFor({state: 'detached'}); await addHub.waitFor();
  await pickOpen();
  // As Safari on a phone does it, in a sheet: the tick box takes no focus, the sheet does, after the finger lifts and before the click.
  // The pick stays open and Ada is ticked; a pick of several.
  await managedSheet.getByRole('checkbox', {name: 'Ada', exact: true}).evaluate(box => {
    const sheet = box.closest('dialog'), at = {bubbles: true, composed: true, pointerType: 'touch', isPrimary: true};
    box.dispatchEvent(new PointerEvent('pointerdown', at)); box.dispatchEvent(new PointerEvent('pointerup', at)); sheet.tabIndex = -1; sheet.focus(); box.click(); sheet.removeAttribute('tabindex');});
  assert.equal(await managedSheet.getByRole('checkbox', {name: 'Ada', exact: true}).isChecked(), true, 'a tap in a sheet, Safari\'s way: ticked and still open');
  // Picked: Send invite and Add now, inside the pick, so pressing one doesn't fold the list under the finger. Unticked again with the list
  // open, they go and the list stays; the last chip taken off with the list closed, it is the button again.
  assert.deepEqual(await pickForm.locator('.add-actions button').evaluateAll(all => all.map(one => [one.textContent, one.disabled])), [['Send invite', false], ['Add now', false]]);
  await managedSheet.getByRole('checkbox', {name: 'Ada', exact: true}).uncheck(); assert.equal(await pickForm.locator('.add-actions').count(), 0, 'nobody picked: nothing to finish with'); await pickForm.getByRole('checkbox', {name: 'Ada', exact: true}).waitFor();
  await managedSheet.getByRole('checkbox', {name: 'Ada', exact: true}).check(); await owner.keyboard.press('Escape'); await pickForm.getByRole('button', {name: 'Remove Ada'}).click(); await pickForm.waitFor({state: 'detached'}); await addHub.waitFor();
  await pickOpen(); await managedSheet.getByRole('checkbox', {name: 'Ada', exact: true}).check(); await pickForm.getByRole('button', {name: 'Add now', exact: true}).click();
  await toast(owner).filter({hasText: 'Ada added to Kids TV'}).waitFor(); await managedSheet.getByRole('heading', {name: 'Ada', exact: true}).waitFor(); await pickForm.waitFor({state: 'detached'});
  await managedSheet.getByRole('button', {name: '+ Add or invite from the hub', exact: true}).waitFor();
  if (shots) {await owner.setViewportSize({width: 1280, height: 900}); await owner.waitForTimeout(250); await owner.screenshot({path: `${shots}/circle-managed-sheet-wide.png`}); await owner.setViewportSize({width: 390, height: 844});}
  await managedSheet.getByRole('button', {name: 'Close'}).click(); await managedSheet.waitFor({state: 'detached'});
  await guest.goto(BASE + '/#/me/connect'); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor(); await guest.locator('.accounts li', {hasText: 'Kids TV'}).getByRole('button', {name: 'Open Kids TV'}).click();
  const memberManaged = guest.getByRole('dialog', {name: 'Kids TV'}); await memberManaged.locator('.creds code').filter({hasText: /^circle-kids-tv$/}).waitFor(); assert.equal(await memberManaged.getByRole('button', {name: 'Rotate'}).count(), 0); assert.equal(await memberManaged.getByRole('heading', {name: 'Add people'}).count(), 0); await memberManaged.getByRole('button', {name: 'Close'}).click();
  await owner.goto(BASE + '/#/'); await owner.reload(); await owner.locator('section.circles-admin .accounts li', {hasText: 'Kids TV'}).waitFor();
  assert.equal(await owner.locator('section.circles-admin .tag', {hasText: 'You manage this'}).count(), 0, 'the hub manages every circle, so the badge is only for a person’s own circles');
  await owner.locator('section.circles-admin .accounts li', {hasText: 'Kids TV'}).getByRole('button', {name: 'Open Kids TV'}).click(); const managedAgain = owner.getByRole('dialog', {name: 'Kids TV'}); await managedAgain.getByRole('heading', {name: 'Cleanup', exact: true}).waitFor();
  // A circle renamed: its app username follows its name, and nothing is said of the old one (learned:D-PE-14).
  await managedAgain.getByLabel('Circle name', {exact: true}).fill('Kids Room'); await managedAgain.getByLabel('Circle name', {exact: true}).blur(); await toast(owner).filter({hasText: 'Circle renamed'}).waitFor();
  const renamedSheet = owner.getByRole('dialog', {name: 'Kids Room'}); await renamedSheet.waitFor(); await renamedSheet.locator('.creds code').filter({hasText: /^circle-kids-room$/}).waitFor();
  assert.equal(await renamedSheet.locator('p', {hasText: 'The old username'}).count(), 0);
  await renamedSheet.getByRole('button', {name: 'Delete', exact: true}).click(); const deleteManaged = owner.getByRole('dialog', {name: 'Delete Kids Room?'}); await deleteManaged.getByRole('button', {name: 'Delete', exact: true}).click(); await toast(owner).filter({hasText: 'Circle deleted'}).waitFor(); await renamedSheet.waitFor({state: 'detached'});
  // The old Devices address still opens Connect; Circles is gone.
  await guest.goto(BASE + '/#/me/devices'); await guest.reload(); await guest.getByRole('heading', {name: 'Getting into the apps', exact: true}).waitFor(); assert.equal(await guest.locator('nav.tabs a.on').textContent(), 'Connect');
  await owner.goto(BASE + '/#/person/ada/circles'); await owner.reload(); assert.equal(await owner.getByRole('heading', {name: 'Getting into the apps', exact: true}).count(), 0);
  // A person's chosen display name shows only to them; the manager sees it beside the name they gave them.
  await guest.goto(BASE + '/#/me/you'); await guest.reload(); await guest.getByRole('heading', {name: 'Signing in', exact: true}).waitFor(); await guest.getByRole('heading', {name: 'Watching', exact: true}).waitFor();
  await guest.locator('.you-profile').getByRole('button', {name: 'Edit display name'}).click();
  const nameInput = guest.locator('.you-profile').getByLabel('Display name', {exact: true});
  await nameInput.fill('Addie'); await nameInput.blur(); await toast(guest).filter({hasText: 'Display name saved'}).waitFor();
  assert.equal(await guest.locator('.person-head h1').textContent(), 'Addie');
  assert.equal(await guest.locator('.you-profile .profile-name-button span').textContent(), 'Addie');
  await owner.goto(BASE + '/#/person/ada'); await owner.reload(); assert.equal(await owner.locator('.person-head h1').textContent(), 'Ada (Addie)');
  await owner.goto(BASE + '/#/'); await owner.reload(); await owner.locator('.person-text strong', {hasText: 'Ada (Addie)'}).waitFor();
  await guest.reload(); await guest.goto(BASE + '/#/me/you'); await guest.reload();
  await guest.locator('.you-profile').getByRole('button', {name: 'Edit display name'}).click();
  const clearInput = guest.locator('.you-profile').getByLabel('Display name', {exact: true});
  await clearInput.fill(''); await clearInput.blur(); await toast(guest).filter({hasText: 'Display name cleared'}).waitFor();
  /* “Use the sleeve’s…” (learned:D-TV-8): on her own You page while the hub's sleeve sets app settings, named for it. The sheet reads her
     apps' settings as it opens (stood in for here: the api tests read them through her setup), lists what differs, and Apply clears
     those with a toast; nothing differing, it says so with Close. Never on a page the manager opens. */
  {
    const row = guest.locator('.setting', {hasText: 'AIO Sleeve’s settings'}), asked = [];
    let differ = [{key: 'heroMode', label: 'Browsing › Home › Hero', yours: 'Rotates through featured titles', sleeves: 'Follows the selected card', was: 'rotate'}, {key: 'subtitleBackgroundOpacity', label: 'Subtitles › Background › Opacity', yours: '60%', sleeves: '70%', was: '60'}];
    const devices = ['Browsing › Posters and grids › Preview the card you rest on'];
    await guest.route('**/api/people/ada/sleeve', async route => {const request = route.request(); asked.push([request.method(), request.postDataJSON?.() ?? null]);
      if (request.method() === 'GET') return route.fulfill({json: {name: 'AIO Sleeve', differ, devices}});
      const cleared = differ.length; differ = []; return route.fulfill({json: {name: 'AIO Sleeve', cleared}});});
    await row.waitFor(); assert.equal(await row.locator('p').textContent(), 'AIO Sleeve starts your apps with a few settings of its own. Where you’ve chosen your own, yours is used.');
    assert.deepEqual(asked, [], 'nothing read until she asks');
    await row.getByRole('button', {name: 'Use the sleeve’s…'}).click(); const sheet = guest.getByRole('dialog', {name: 'AIO Sleeve’s settings'});
    await sheet.locator('.sleeve-diff li').first().waitFor();
    assert.deepEqual(await sheet.locator('.sleeve-diff li').allTextContents(), ['Browsing › Home › Hero: yours Rotates through featured titles → AIO Sleeve’s Follows the selected card', 'Subtitles › Background › Opacity: yours 60% → AIO Sleeve’s 70%']);
    await sheet.getByText('Browsing › Posters and grids › Preview the card you rest on is kept on each device, so it stays as each device has it.').waitFor();
    for (const [theme, width, height] of SIZES) await looked(guest, 'b30-sleeve-preview', theme, width, height);
    await sheet.getByRole('button', {name: 'Apply', exact: true}).click(); await toast(guest).filter({hasText: '2 settings now follow AIO Sleeve. Each app takes them up the next time it starts.'}).waitFor();
    await sheet.waitFor({state: 'detached'}); assert.deepEqual(asked, [['GET', null], ['POST', {shown: {heroMode: 'rotate', subtitleBackgroundOpacity: '60'}}]]);
    await row.getByRole('button', {name: 'Use the sleeve’s…'}).click(); await sheet.getByText('Your apps already use AIO Sleeve’s settings.').waitFor();
    await sheet.locator('.split').getByRole('button', {name: 'Close', exact: true}).click(); await sheet.waitFor({state: 'detached'}); await guest.unroute('**/api/people/ada/sleeve');
    await owner.goto(BASE + '/#/person/ada'); await owner.reload(); await owner.locator('.person-head h1').waitFor(); assert.equal(await owner.getByText('AIO Sleeve’s settings').count(), 0);
  }
  // A picture from a pack shows in the hub and in apps; clearing it goes back to the default.
  const packsData = {packs: [
    {id: 'nuvio', name: 'Nuvio', source: 'Nuvio', items: [{id: 'quinn', name: 'Quinn', category: 'portraits', url: 'https://example.test/quinn.png', file: 'portraits/quinn.png'}]},
    {id: 'brand-nf', name: 'Netflix', source: 'Brand packs', items: [{id: 'nf-1', name: 'One Piece', url: 'https://example.test/one-piece.png', file: 'nf-1.png'}]},
    {id: 'brand-dp', name: 'Disney+', source: 'Brand packs', credit: 'Brand avatars from a community collection.', creditUrl: 'https://example.test/brand', items: [{id: 'dp-1', name: 'Mickey', url: 'https://example.test/mickey.png', file: 'dp-1.png'}]},
  ]};
  // (Each of the hub's sources is read as /api/avatars?url=…; the hub has the default gallery alone, so this answers for it.)
  await guest.route(url => url.pathname === '/api/avatars', route => route.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify(packsData)}));
  const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  await guest.route('https://example.test/**', route => route.fulfill({status: 200, contentType: 'image/png', body: tinyPng}));
  await owner.route('https://example.test/**', route => route.fulfill({status: 200, contentType: 'image/png', body: tinyPng}));
  await guest.getByRole('button', {name: 'Edit picture', exact: true}).click(); const pictures = guest.getByRole('dialog', {name: 'Picture'}); await pictures.waitFor();
  assert.equal(await pictures.getByText('Default', {exact: true}).count(), 1);
  assert.equal(await pictures.getByRole('radio', {name: 'Characters', exact: true}).count(), 0, 'packs only, no bundled character tab');
  await pictures.getByRole('button', {name: 'Brand packs', exact: true}).click();
  assert.deepEqual(await pictures.locator('.pack-card').evaluateAll(cards => cards.map(card => card.getAttribute('aria-label'))), ['Netflix, 1 picture', 'Disney+, 1 picture']);
  // One preview, two ways to fill it (learned:D-PX-3): Choose for me rolls one from what is in view, a tap shows the one tapped, and nothing
  // is saved until Use this picture. The packs stay under it to go on browsing.
  const preview = pictures.getByRole('region', {name: 'Preview'}), shownIn = async () => [await preview.locator('.pack-roll-picture').getAttribute('src'), await preview.locator('.pack-roll-name').innerText(), await preview.locator('.pack-roll-from').innerText()];
  assert.equal(await pictures.locator('.pack-choose-row .muted').innerText(), 'from Brand packs · 2 pictures'); assert.equal(await preview.count(), 0, 'no preview until one is chosen');
  await pictures.getByRole('button', {name: 'Choose for me'}).click(); await preview.waitFor();
  const rolled = await shownIn(), firstRoll = rolled[0]; assert.ok([['https://example.test/one-piece.png', 'One Piece', 'Netflix'], ['https://example.test/mickey.png', 'Mickey', 'Disney+']].some(one => one.join() === rolled.join()), rolled.join());
  assert.equal(await pictures.locator('.pack-card').count(), 2, 'the packs stay under the preview');
  await pictures.getByRole('button', {name: 'Choose for me'}).click(); assert.notEqual((await shownIn())[0], firstRoll, 'Choose for me again fills it with another');
  await preview.getByRole('button', {name: 'Cancel'}).click(); await preview.waitFor({state: 'detached'}); await pictures.getByRole('button', {name: 'Choose for me'}).waitFor();
  await pictures.getByRole('button', {name: /^Netflix,/}).click(); await pictures.getByRole('button', {name: 'One Piece', exact: true}).click(); assert.deepEqual(await shownIn(), ['https://example.test/one-piece.png', 'One Piece', 'Netflix']);
  assert.equal(await pictures.getByRole('button', {name: 'One Piece', exact: true}).getAttribute('aria-pressed'), 'true', 'the picture in the preview is the one marked');
  await pictures.getByRole('button', {name: 'Back to packs'}).click(); await pictures.getByRole('button', {name: /^Disney\+/}).click();
  assert.deepEqual(await shownIn(), ['https://example.test/one-piece.png', 'One Piece', 'Netflix'], 'the preview stays while they browse on');
  assert.deepEqual(await pictures.locator('.pack-credit a').evaluateAll(links => links.map(link => [link.textContent, link.getAttribute('href'), link.getAttribute('target')])), [['Source', 'https://example.test/brand', '_blank']]);
  assert.equal(await pictures.locator('.pack-choose-row .muted').innerText(), 'from Disney+ · 1 picture');
  await pictures.getByRole('button', {name: 'Choose for me'}).click(); assert.deepEqual(await shownIn(), ['https://example.test/mickey.png', 'Mickey', 'Disney+']);
  await preview.getByRole('button', {name: 'Cancel'}).click(); await preview.waitFor({state: 'detached'});
  await pictures.getByRole('button', {name: 'Mickey', exact: true}).click(); assert.deepEqual(await shownIn(), ['https://example.test/mickey.png', 'Mickey', 'Disney+']);
  assert.equal(await pictures.getByText('Default', {exact: true}).count(), 1, 'a tap saves nothing'); assert.equal(await toast(guest).filter({hasText: 'Picture saved'}).count(), 0);
  await quietShot(guest, pictures, 'real-picture-preview');
  await preview.getByRole('button', {name: 'Use this picture'}).click(); await toast(guest).filter({hasText: 'Picture saved'}).waitFor(); await pictures.waitFor({state: 'detached'});
  assert.equal(await guest.locator('.you-id img.avatar').getAttribute('src'), 'https://example.test/mickey.png');
  await owner.goto(BASE + '/#/person/ada'); await owner.reload(); assert.equal(await owner.locator('.person-head img.avatar').getAttribute('src'), 'https://example.test/mickey.png');
  await guest.goto(BASE + '/#/me/you'); await guest.reload(); await guest.getByRole('button', {name: 'Edit picture', exact: true}).click();
  const clearPicture = guest.getByRole('dialog', {name: 'Picture'}); assert.equal(await clearPicture.getByText('Custom', {exact: true}).count(), 1); await clearPicture.getByRole('button', {name: 'Remove picture', exact: true}).click(); await toast(guest).filter({hasText: 'Picture cleared'}).waitFor();
  // With no chosen picture, the site draws the same generated PNG the hub serves apps for that person.
  await guest.locator('.you-id img.avatar').waitFor();
  const {code: adaCode, jf: adaJf} = sqlLocal("SELECT h.code, p.jf FROM people p JOIN hubs h ON h.id = p.hub WHERE p.id = 'ada'")[0].results[0];
  const appPng = Buffer.from(await (await fetch(`${BASE}/h/${adaCode}/Users/${adaJf}/Images/Primary`)).arrayBuffer()).toString('base64');
  const sitePng = (await guest.locator('.you-id img.avatar').getAttribute('src')).replace(/^data:image\/png;base64,/, '');
  assert.equal(sitePng, appPng);
  assert.deepEqual(await guest.locator('.you-id img.avatar').evaluate(img => img.decode().then(() => [img.naturalWidth, img.naturalHeight])), [256, 256]);
  // Browse packs: source, pack and item chips set another remote picture URL.
  await guest.getByRole('button', {name: 'Edit picture', exact: true}).click(); const packs = guest.getByRole('dialog', {name: 'Picture'}); await packs.waitFor();
  assert.equal(await packs.getByText('Default', {exact: true}).count(), 1);
  await packs.getByRole('button', {name: 'Nuvio', exact: true}).click(); await packs.getByRole('button', {name: 'Quinn', exact: true}).click(); await packs.getByRole('button', {name: 'Use this picture'}).click(); await toast(guest).filter({hasText: 'Picture saved'}).waitFor(); await packs.waitFor({state: 'detached'});
  assert.equal(await guest.locator('.you-id img.avatar').getAttribute('src'), 'https://example.test/quinn.png');
  await guest.getByRole('button', {name: 'Edit picture', exact: true}).click(); const packsClear = guest.getByRole('dialog', {name: 'Picture'}); await packsClear.getByRole('button', {name: 'Remove picture', exact: true}).click(); await toast(guest).filter({hasText: 'Picture cleared'}).waitFor();
  const circleId = await owner.evaluate(async () => (await (await fetch('/api/state')).json()).hub.circles?.find(one => one.name === 'Family TV')?.id ?? '');
  if (circleId) await owner.evaluate(async id => {await fetch(`/api/circles/${id}`, {method: 'DELETE'});}, circleId);
  await owner.evaluate(async () => {await fetch('/api/people/bo', {method: 'DELETE'});}); await guest.evaluate(async () => {await fetch('/api/people/ada/pin', {method: 'DELETE'});}); await bo.close();
}

// ---------- the preview (/?sample): this same site, with a pretend hub in the browser behind it ----------
// Nothing it does reaches the hub: every request it makes is looked at, and none is to the hub or to another site but the posters.
// Its only pictures are the folders' art, from the site's own files (public/art), and the titles' real posters (src/sample/fake.ts):
// Better Posters by IMDb id, as a hub's setups show them, or TMDB's with Plain; here each is answered by a stand-in picture, so the
// run asks neither. What it has no answer for it says on the console, and that is counted too.
{
  const context = await newContext({viewport: {width: 1280, height: 820}, colorScheme: 'dark'}), sample = await context.newPage(), asked = [], unanswered = [], pictures = new Set();
  const POSTERS = /^https:\/\/(btttr\.cc\/poster\/imdb\/poster-default\/tt\d+\.jpg|image\.tmdb\.org\/t\/p\/w342\/\w+\.jpg)$/;
  await context.route(/^https:\/\/(btttr\.cc|image\.tmdb\.org)\//, route => route.fulfill({status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="3"/>'}));
  // Mid-afternoon, whenever this runs: the recorded evening then falls on one day, as it does for most visitors. (Just after
  // midnight a play that began before it is worded differently, on a real hub too.)
  const noon = new Date(); noon.setHours(15, 0, 0, 0); await context.clock.install({time: noon});
  sample.on('pageerror', error => errors.push(`preview: ${error.message}`)); sample.on('console', message => {if (/^sample:/.test(message.text())) unanswered.push(message.text());});
  sample.on('request', request => {const url = new URL(request.url()); if (request.resourceType() === 'image') pictures.add(request.url()); if (/^\/(api|h)\//.test(url.pathname) || (url.origin !== new URL(BASE).origin && !POSTERS.test(request.url()))) asked.push(request.url());});
  const at = async hash => {await sample.goto(`${BASE}/?sample#${hash}`); await sample.locator('.preview-bar').waitFor();}, snap = async name => {if (shots) await sample.screenshot({path: `${shots}/preview-${name}.png`});};
  const said = text => toast(sample).filter({hasText: text}).waitFor(), rowSwitch = name => sample.getByRole('switch', {name: `Show ${name} on Home`});
  await at('/'); await sample.getByText('Add someone to Family').waitFor();
  // The bar says what this is and offers Reset, and nothing else (the posters are credited in the site's footer).
  assert.equal((await sample.locator('.preview-bar').innerText()).replace(/\s+/g, ' ').trim(), 'Preview with sample data. Nothing here is saved or sent anywhere. Reset');
  assert.equal(await sample.locator('.preview-bar a').count(), 0, 'no links in the bar');
  // The preview shows the manager's view, so the Sponsor link is there as a manager sees it.
  await credit(sample, true);
  // A person's own page, reached the way a visitor finds it: the person, their Settings, "Open link" on the Invite card. The link
  // asks for the page's password as on a real hub; the preview takes any, and none, so Continue alone opens it.
  const ANY = 'Preview: any password works. You can leave it empty.', throughGate = async name => {await sample.getByRole('heading', {name: `Hi ${name}`}).waitFor(); await sample.getByText(ANY, {exact: true}).waitFor(); await sample.getByRole('button', {name: 'Continue'}).click(); await sample.locator('.person-head h1').waitFor();};
  const into = async (id, name) => {await at(`/person/${id}/settings`); await sample.getByRole('link', {name: 'Open link'}).click(); await throughGate(name);};
  // Two groups, four people, all joined. Under each name, when they last watched, from the same Activity the real
  // page asks for: Nora and Jonah (paused a few minutes ago, so still on, as Activity counts it) are watching now, and only they
  // have the green dot; Priya watched earlier (today, or yesterday when the run is near midnight). Theo is past today's limit
  // (scripts/record-sample.mjs), which his line says instead.
  assert.deepEqual(await sample.locator('.group-head h2').allTextContents(), ['Family', 'Friends', 'Circles']); assert.deepEqual(await sample.locator('.people .person-text strong').allTextContents(), ['Jonah', 'Nora', 'Theo', 'Priya']);
  const lineOf = name => sample.locator('.people li', {hasText: name}).locator('.person-text small');
  await lineOf('Nora').filter({hasText: /^Watching now · \d+ (min|h) this week( · personalized)?$/}).waitFor(); await lineOf('Jonah').filter({hasText: /^Watching now · \d+ (min|h) this week( · personalized)?$/}).waitFor();
  assert.match(await lineOf('Priya').innerText(), /^Watched (today|yesterday) · \d+ (min|h) this week( · personalized)?$/); assert.equal(await lineOf('Theo').innerText(), 'Past today’s limit');
  // Needs a look, the landing's picture of it (scripts/shots.mjs, needs-a-look): a line each for Jonah and Theo, the way to put each
  // right, and nothing of the hub's own (a backup was downloaded two days before).
  const needs = sample.locator('.card.needs'); await needs.waitFor();
  assert.deepEqual(await needs.locator(':scope > ul > li').evaluateAll(items => items.map(item => [item.querySelector('strong')?.textContent, [...item.querySelectorAll('li a')].map(link => [link.textContent, link.getAttribute('href')])])),
    [['Jonah', [['Trakt needs them to sign in again.', '#/person/jonah/accounts']]], ['Theo', [['Reached today’s limit.', '#/person/theo/settings']]]]);
  await needs.getByRole('button', {name: 'Add 10% today for Theo'}).waitFor();
  // The dot says the same at a glance: green while watching, grey for anyone who watched today, none before that.
  const dotted = kind => sample.locator('.people li').evaluateAll((items, kind) => items.filter(item => item.querySelector(`.dot.${kind}`)).map(item => item.querySelector('strong').textContent), kind);
  assert.deepEqual(await dotted('ok'), ['Jonah', 'Nora']);
  const today = []; if (/^Watched today/.test(await lineOf('Priya').innerText())) today.push('Priya');
  assert.deepEqual((await dotted('today')).filter(name => name !== 'Theo'), today); await snap('people');
  await sample.waitForFunction(() => [...document.querySelectorAll('.people li a .avatar')].every(el => el.tagName === 'IMG' && el.src.startsWith('data:image/png;base64,')));
  const colours = Object.fromEntries(await sample.locator('.people li a').evaluateAll(items => items.map(item => [item.querySelector('strong').textContent, item.querySelector('img.avatar').src])));
  // Every list that grows ends in the same add (learned:D-UI-6): the wide dashed "+ …" button (src/ui.tsx, AddRow), which opens its form
  // named as the button is, with no Cancel: one thing to type, in place, or a form with choices (New group, New circle, Connect a debrid
  // account), in a sheet of that name, the button staying put. A sheet closes by its ×; a form in place by Escape, or by leaving it while
  // it is empty. Each list is named here with its button and where its form opens, so a new list is added here too; and no page makes a
  // dashed add button of its own (only AddRow draws `ghost wide`). Some are in a sheet: Add a row's, and a circle's (its People).
  const sheets = {'Add a list by link': () => sample.getByRole('button', {name: '+ Add a row'}).click(),
    'Add or invite from the hub': async () => {await sample.locator('section.circles-admin').getByRole('button', {name: 'Open Den'}).click(); await sample.getByRole('dialog', {name: 'Den'}).getByRole('radio', {name: 'People', exact: true}).click();}};
  for (const [hash, within, label, opens = 'here'] of [['/', 'main', 'New group', 'sheet'], ['/', 'section.circles-admin', 'New circle', 'sheet'], ['/', 'dialog.sheet[open]', 'Add or invite from the hub'],
    ['/hub/general', 'section.avatar-packs', 'Add a pack source'], ['/hub/status', '.server-list.home', 'Add a server'], ['/hub/status', '.server-list.streams', 'Add a server'],
    ['/hub/sources', 'main', 'Connect a debrid account', 'sheet'], ['/hub/sources', 'main', 'Add a source by link'], ['/hub/home', 'dialog.sheet[open]', 'Add a list by link']]) {
    await at(hash); await sheets[label]?.();
    const part = sample.locator(within), button = part.getByRole('button', {name: `+ ${label}`, exact: true}); await button.waitFor();
    assert.deepEqual(await button.evaluate(node => [node.className, getComputedStyle(node).borderTopStyle, node.getAttribute('aria-expanded'), node.getAttribute('aria-haspopup')]),
      ['ghost wide add-row', 'dashed', ...opens === 'sheet' ? [null, 'dialog'] : ['false', null]], label);
    await button.click();
    const form = sample.getByRole('form', {name: label}); await form.waitFor(); assert.equal(await form.getByRole('button', {name: 'Cancel'}).count(), 0, `${label}: no Cancel`);
    if (opens === 'sheet') {
      const sheet = sample.getByRole('dialog', {name: label}); assert.equal(await sheet.getByRole('form', {name: label}).count(), 1, `${label}: in its sheet`);
      await sheet.getByRole('button', {name: 'Close'}).click(); await sheet.waitFor({state: 'detached'}); assert.equal(await part.getByRole('form', {name: label}).count(), 0, 'not in place');
    } else {
      // Empty, leaving it closes it: a Tab to what comes next (focus stays there), or a tap away (focus back on the button). A circle's
      // opens on its list of people, its search first; that closes by the list's own rules (its Escape), checked with the circle.
      if (label !== 'Add or invite from the hub') {
        await part.getByRole('form', {name: label}).waitFor(); await sample.keyboard.press('Tab'); for (let tabs = 0; await form.count() && tabs < 12; tabs++) await sample.keyboard.press('Tab');
        assert.equal(await form.count(), 0, `${label}: empty, Tabbed out of, it closes`); assert.notEqual(await sample.evaluate(() => document.activeElement?.textContent), `+ ${label}`, `${label}: focus stays where it went`);
        await button.click(); await form.waitFor(); await (within.startsWith('dialog') ? part.locator('header h2') : sample.locator('main').locator('h1, h2').first()).click(); await form.waitFor({state: 'detached'});
        await focusOn(sample, `+ ${label}`, `${label}: tapped away, focus back on the button`);
        await button.click(); await form.waitFor();
      }
      await sample.keyboard.press('Escape'); await form.waitFor({state: 'detached'});
    }
    await button.waitFor(); await focusOn(sample, `+ ${label}`, `${label}: focus back on the button`);
    if (within.startsWith('dialog')) {await sample.keyboard.press('Escape'); await part.waitFor({state: 'detached'});}
  }
  // Three adds open no AddRow form, so they are its button alone (AddButton), drawn the same: + Add someone to a group, whose form is its
  // own sheet; Home's + Add a row, above its rows where a new row lands, whose sheet is a list to pick from; and + Add a passkey,
  // which asks the browser at once. A sheet closed puts focus back on the button it came from.
  for (const [hash, label, popup] of [['/', 'Add someone to Family', 'dialog'], ['/hub/home', 'Add a row', 'dialog'], ['/account', 'Add a passkey', null]]) {
    await at(hash); const button = sample.getByRole('button', {name: `+ ${label}`, exact: true}); await button.waitFor();
    assert.deepEqual(await button.evaluate(node => [node.className, getComputedStyle(node).borderTopStyle, node.getAttribute('aria-expanded'), node.getAttribute('aria-haspopup')]), ['ghost wide add-row', 'dashed', null, popup], label);
  }
  for (const [hash, label, sheet] of [['/', 'Add someone to Friends', 'Add someone'], ['/hub/home', 'Add a row', 'Add a row']]) {
    await at(hash); await sample.getByRole('button', {name: `+ ${label}`, exact: true}).click(); await sample.getByRole('dialog', {name: sheet}).waitFor(); await sample.keyboard.press('Escape');
    await sample.getByRole('dialog', {name: sheet}).waitFor({state: 'detached'}); await focusOn(sample, `+ ${label}`, `${label}: focus back on the button`);
  }
  assert.equal(await sample.locator('button.add-row:has(~ ol.rows)').textContent(), '+ Add a row', 'above the rows, where a new row lands');
  for (const file of readdirSync(new URL('../src/', import.meta.url)).filter(name => name.endsWith('.tsx') && name !== 'ui.tsx')) assert.ok(!readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8').includes('ghost wide'), `${file} draws AddRow's button itself`);
  // (a) Activity draws the parts played, and pointing at one names its times; (f) a downloaded entry and a title marked unwatched are there too.
  await at('/activity'); await sample.getByRole('heading', {name: 'Watching now'}).waitFor();
  const part = sample.locator('.now .bar .part[data-time]').first(); assert.ok(await sample.locator('.bar .part[data-time]').count() > 5); assert.equal(await sample.locator('.now .bar .part[data-time]').count() >= 2, true, 'the title playing now was skipped through once, so it has two parts');
  await part.hover(); assert.match(await part.evaluate(node => getComputedStyle(node, '::after').content), /\d:\d\d–\d+:\d\d/, 'pointing at a part played shows its times'); await snap('activity');
  await sample.locator('.plays li', {hasText: 'started a download'}).first().waitFor(); await sample.locator('.plays li', {hasText: 'marked unwatched'}).waitFor();
  // (i) Whose line it is, at a glance: the person's initial on the poster's corner, in their own colour (the same as their avatar
  // on People), and their name leading the line in the text colour. Plays, downloads, watchlist lines and Watching now have
  // it; sign-ins (their picture is the person already) do not, though their names lead in bold as a play's does. Anchored on who did what in the recorded hub, then every line.
  const nameOfSource = src => Object.keys(colours).find(name => colours[name] === src) ?? '';
  const badgeOf = async line => nameOfSource(await line.locator('.whose-badge img.avatar').getAttribute('src')).slice(0, 1);
  for (const [line, who] of [[sample.locator('ul.now li', {hasText: 'Percy Jackson and the Olympians'}), 'N'], [sample.locator('ul.now li', {hasText: 'Arrival'}), 'J'], [sample.locator('.plays li', {hasText: 'Spirited Away'}).filter({hasText: 'finished'}), 'T'],
    [sample.locator('.plays li', {hasText: 'Spirited Away'}).filter({hasText: 'download'}), 'N'], [sample.locator('.plays li', {hasText: 'Klaus'}).filter({hasText: 'added to watchlist'}), 'N'], [sample.locator('.plays li', {hasText: 'Home Alone'}).filter({hasText: 'took off watchlist'}), 'T']]) assert.equal(await badgeOf(line), who);
  await sample.waitForFunction(() => [...document.querySelectorAll('ul.now .whose-badge .avatar, .plays .whose-badge .avatar')].every(el => el.tagName === 'IMG'));
  const badges = await sample.locator('ul.now li, .plays li').evaluateAll((items, colours) => items.map(item => {
    const badge = item.querySelector('.whose-badge img.avatar'), whose = item.querySelector('small .whose');
    const box = badge && item.querySelector('.thumb, .now-thumb').querySelector('.posters span').getBoundingClientRect(), at = badge?.getBoundingClientRect();
    return {signin: /^Signed in/.test(item.querySelector('.title').textContent), badge: badge?.src, whose: whose?.textContent, colour: badge && badge.src === colours[whose?.textContent], white: whose && getComputedStyle(whose).color === getComputedStyle(item.querySelector('.title')).color,
      size: at && Math.round(at.width), corner: !!at && at.right > box.right && at.bottom > box.bottom && at.left < box.right && at.top < box.bottom};
  }), colours);
  for (const line of badges) if (line.signin) assert.deepEqual([line.badge, !!line.whose, line.white], [undefined, true, true], 'no badge on a sign-in, its names in bold'); else assert.ok(line.badge?.startsWith('data:image/png;base64,') && line.colour && line.white && line.size === 16 && line.corner, JSON.stringify(line));
  const rings = await sample.locator('ul.now .whose-badge:not(.stacked), .plays .whose-badge:not(.stacked)').evaluateAll(elements => elements.map(element => {const box = element.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)];}));
  assert.ok(rings.length > 0 && rings.every(([width, height]) => width === 16 && height === 16), JSON.stringify(rings));
  assert.ok(new Set(badges.map(line => line.badge).filter(Boolean)).size >= 4, 'each person their own initial'); assert.ok(badges.some(line => line.signin));
  if (shots) {await sample.setViewportSize({width: 390, height: 844}); await sample.waitForTimeout(300); await sample.screenshot({path: `${shots}/preview-activity-badges-phone.png`, fullPage: true}); await sample.setViewportSize({width: 1280, height: 820}); await sample.waitForTimeout(300); await sample.screenshot({path: `${shots}/preview-activity-badges-wide.png`, fullPage: true});}
  // A name opens that person's own Activity, each of several's their own, and so does the picture beside it, which a keyboard and a screen
  // reader pass over; pointing at one moves nothing.
  {const line = sample.locator('.plays li', {hasText: 'Spirited Away'}).filter({hasText: 'finished'}), name = line.locator('a.whose'), feed = () => sample.locator('.plays').evaluateAll(all => all.map(one => [one.offsetTop, one.offsetHeight]).join());
    assert.deepEqual([await name.getAttribute('href'), await name.getAttribute('aria-label')], ['#/person/theo/activity', 'Theo’s activity']); assert.deepEqual(await line.locator('a.face').evaluateAll(all => all.map(one => [one.getAttribute('href'), one.tabIndex, one.getAttribute('aria-hidden')])), [['#/person/theo/activity', -1, 'true']]);
    const still = await feed(); await name.hover(); await snap('activity-name-hover'); assert.equal(await feed(), still);
    assert.deepEqual(await sample.locator('.plays li', {hasText: 'Nora, Theo, Jonah and Priya'}).locator('a.whose').evaluateAll(all => all.map(one => one.getAttribute('href'))), ['#/person/nora/activity', '#/person/theo/activity', '#/person/jonah/activity', '#/person/priya/activity']);
    await name.focus(); await sample.keyboard.press('Enter'); await sample.waitForURL(/#\/person\/theo\/activity$/); await sample.locator('h1', {hasText: 'Theo'}).waitFor(); await at('/activity'); await sample.locator('ul.now li', {hasText: 'Percy Jackson and the Olympians'}).locator('a.face').click(); await sample.waitForURL(/#\/person\/nora\/activity$/);}
  // Filtered to one person, every line is theirs: neither the badge nor the name.
  await at('/person/nora/activity'); await sample.locator('.plays li').first().waitFor(); assert.equal(await sample.locator('.whose-badge, .whose, .face').count(), 0);
  await at('/activity');
  // (g) A title added to a watchlist in an app, and one taken off, are lines of their own, with the device.
  // (Nora's own iPhone, said in short without their name: learned:D-AC-3.)
  await sample.locator('.plays li', {hasText: 'added to watchlist'}).filter({hasText: 'Streamyfin · iPhone'}).first().waitFor(); assert.equal(await sample.locator('.plays .on-device').evaluateAll(lines => lines.filter(line => [...line.querySelectorAll('.unseen')].reduce((text, node) => text.replace(node.textContent, ''), line.innerText).includes('Nora’s')).length), 0, 'their possessive dropped'); await sample.locator('.plays li', {hasText: 'took off watchlist'}).waitFor();
  // (h) Everyone (four people) signed in to one app within two minutes is one line: "Signed in", who (every name, up to four), then
  // the app and platform and where, as a play's lines go, at a day and time; each other app is a line of its own. Its picture slot
  // is a title's, so the words line up, and no line has a dot on its own.
  const shared = sample.locator('.plays li', {hasText: 'Signed in'}).filter({hasText: 'Nora, Theo, Jonah and Priya'});
  await shared.waitFor(); assert.equal(await shared.locator('small').first().textContent(), 'Nora, Theo, Jonah and Priya'); assert.match(await shared.locator('.on-device').textContent(), /^Jellyfin Web · Firefox/);
  assert.match(await shared.locator('time').textContent(), /^[A-Z][a-z]+day, \d{1,2}:\d\d/); assert.ok(await sample.locator('.plays li', {hasText: 'Signed in'}).count() > 1, 'other apps keep lines of their own');
  const slots = await sample.locator('.plays .thumb').evaluateAll(thumbs => thumbs.map(thumb => {const box = (thumb.querySelector('.avatar, .posters span') ?? thumb).getBoundingClientRect(); return `${Math.round(box.width)}x${Math.round(box.height)}`;}));
  assert.equal(new Set(slots.map(slot => slot.split('x')[0])).size, 1, slots.join(' '));
  assert.ok(slots.every(slot => slot === '30x30' || slot === '30x45'), slots.join(' '));
  assert.deepEqual(await shared.locator('.thumb .avatar').evaluate(el => {const box = el.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height), el.classList.contains('tile')];}), [30, 30, false], 'sign-in rows use a circular avatar, not a stretched 2:3 tile');
  if (shots) {await shared.scrollIntoViewIfNeeded(); await sample.screenshot({path: `${shots}/preview-activity-signins.png`});}
  assert.deepEqual(await sample.locator('.plays .on-device').evaluateAll(lines => lines.filter(line => !line.innerText.replace('⋯', '').trim() || line.innerText.trim().startsWith('⋯')).length), 0, 'no ⋯ on its own');
  for (const words of [/· paused for \d+ min/, /, last heard \d/, /· marked as watched/, /Runs longer than listed \(100 min\)/, /Watched \d+ of \d+ min · skipped \d+ min/, /· stopped at \d+%/, /\d{1,2}:\d\d [AP]M to \d{1,2}:\d\d [AP]M/]) await sample.locator('main').getByText(words).first().waitFor();
  await sample.getByText('A title saved to a device to watch later shows as downloaded once the whole file was read', {exact: false}).waitFor(); const drawn = await sample.locator('.plays li').evaluateAll(lines => lines.map(line => [line.querySelector('.title')?.textContent ?? '', line.querySelector('.posters span')?.style.backgroundImage ?? '']).filter(([, art]) => art));
  assert.ok(drawn.length > 5 && drawn.every(([, art]) => /^url\("https:\/\/btttr\.cc\/poster\/imdb\/poster-default\/tt\d+\.jpg"\)$/.test(art)), 'each title has its real poster, Better Posters’ as the hub’s default');
  // Two titles, two posters; the same title (a series' episodes), the same one.
  const byTitle = new Map(); for (const [title, art] of drawn) {assert.ok(!byTitle.has(title) || byTitle.get(title) === art, title); byTitle.set(title, art);}
  assert.ok(byTitle.size > 1 && new Set(byTitle.values()).size === byTitle.size, [...byTitle.keys()].join(', '));
  // Filtered to a group, the shared sign-in names only its people.
  await at('/group/friends/activity'); await sample.locator('.plays li', {hasText: 'Signed in'}).filter({hasText: 'Firefox'}).filter({hasText: 'Priya'}).waitFor(); assert.equal(await sample.locator('.plays').getByText(/Nora|Theo|Jonah/).count(), 0);
  // A group of several says whose each line is (Family: Jonah, Nora and Theo).
  await at('/group/family/activity'); await sample.locator('.plays li').first().waitFor();
  assert.ok(await sample.locator('.plays .whose-badge').count() > 0 && await sample.locator('.plays .whose').count() > 0);
  // (c) Hub, Status has the sections the real page has, in the same order, the Refresh address among them; General holds Advanced.
  await at('/hub/status'); await sample.getByRole('heading', {name: 'Background work'}).waitFor(); assert.deepEqual(await generalHeads(sample), realGeneral); await snap('hub-health');
  await openWork(sample); await sample.locator('.job', {hasText: 'Daily rows'}).getByText(/4 of 4 picked today/).waitFor(); await at('/hub/status'); await openServer(sample, 'Refresh address'); assert.equal(await sample.getByLabel('Address to call when Home changes').inputValue(), 'https://refresher.example.com/ping/our-place');
  await at('/hub/general'); const doors = sample.locator('section', {has: sample.getByRole('heading', {name: 'Advanced'})}); await doors.getByRole('button', {name: 'Show'}).click(); await doors.getByLabel('Your password').fill('anything'); await doors.getByRole('button', {name: 'Show'}).click(); await doors.getByRole('heading', {name: 'People'}).waitFor();
  // A link to a made-up address says so instead of opening it.
  await doors.getByRole('link', {name: 'Open AIOStreams'}).click(); await said('Preview: this opens another site on a real hub'); assert.equal(context.pages().length, 1);
  // Hub, Home's Catalogs say whose the hub's MDBList key is.
  await at('/hub'); await sample.locator('.accounts.catalogs li', {hasText: 'MDBList'}).getByText('Account: ourplace', {exact: true}).waitFor();
  // A long name wraps within its row on a phone: its buttons stay in the row, and nothing is wider than the page.
  {const was = sample.viewportSize(), row = sample.locator('.accounts.catalogs li', {hasText: 'MDBList'}); await sample.setViewportSize({width: 390, height: 844});
    await row.evaluate(item => {item.querySelector('.who strong').textContent = 'a_rather_long_mdblist_username_1234567890';});
    const fits = await row.evaluate(item => {const edge = item.getBoundingClientRect().right; return [...item.querySelectorAll('.who, button')].every(one => one.getBoundingClientRect().right <= edge + 0.5) && document.documentElement.scrollWidth <= innerWidth;});
    assert.ok(fits, 'a long account name wraps'); await sample.setViewportSize(was); await sample.reload();}
  await at('/hub/sources'); await sample.getByText('Real-Debrid').first().waitFor(); assert.deepEqual(await sample.locator('.accounts').first().locator('li > div > h3').allTextContents(), ['TorBox', 'Real-Debrid', 'AllDebrid']);
  // (b) A person's Settings tab is the real one: no Advanced section. (e) Their devices are named by the apps that signed in.
  await at('/person/nora/settings'); await sample.getByRole('heading', {name: 'Profile'}).waitFor(); assert.equal(await sample.getByRole('heading', {name: 'Advanced'}).count(), 0); assert.equal(await sample.getByText('Open in AIOMetadata').count(), 0);
  await sample.locator('.share-text code').filter({hasText: '/?sample#/join/'}).waitFor();
  // Nora's sign-ins (scripts/record-sample.mjs, NORA_MORE): the week's eight, the most recent first (the shared laptop everyone signed in
  // on among them), and the other six folded under one row that opens in place, by last use.
  await at('/person/nora/connect'); await sample.locator('.own-devices li').first().waitFor(); const apps = () => sample.locator('.own-devices li:not(.fold-row) small:first-of-type').evaluateAll(lines => lines.map(line => line.textContent.split(' · ')[0]));
  assert.deepEqual(await apps(), ['Strand', 'Streamyfin', 'Jellyfin Web', 'Streamyfin', 'Jellyfin Web', 'Jellyfin Web', 'Swiftfin', 'Jellyfin Android TV']);
  const fold = sample.locator('.own-devices .fold-row').getByRole('button'); assert.equal(await fold.textContent(), '6 more, not used this week'); assert.equal(await fold.getAttribute('aria-expanded'), 'false');
  await fold.click(); assert.equal((await apps()).length, 14); assert.deepEqual(await sample.locator('.own-devices li:not(.fold-row) .quiet-name input').evaluateAll(inputs => inputs.slice(8).map(input => input.value)), ['Fire TV Stick', 'Holiday flat TV', 'Nora’s old iPhone', 'Steam Deck', 'Roku Express', 'Chrome']);
  assert.equal(await fold.textContent(), 'Hide the 6 not used this week'); await fold.click(); assert.equal((await apps()).length, 8); await sample.getByRole('button', {name: 'Show'}).click(); await sample.getByLabel('Password', {exact: true}).filter({hasText: /^[a-z]+-[a-z]+-[a-z]+-\d\d$/}).waitFor(); await snap('person-devices');
  await at('/person/theo/connect'); await sample.getByText('This app only shows new rows after its libraries are refreshed.').waitFor();
  // The preview's circle, Living room (scripts/record-sample.mjs, circle): on Theo's Connect, the three sections in order, and the circle's
  // TVs on its own card: the one on Theo offers Switch profile, never Sign out (learned:D-UI-3), and it goes to choosing who's watching,
  // as the circle's sheet then shows. With all his sign-ins used this week, nothing is folded.
  assert.deepEqual(await sample.locator('.connect-page .section-head h2').allTextContents(), ['Getting into the apps', 'Theo’s circles', 'Theo’s sign-ins']);
  assert.equal(await sample.locator('.own-devices .fold-row').count(), 0); assert.equal(await sample.locator('.own-devices li', {hasText: 'Living room TV'}).count(), 0);
  const roomCard = sample.locator('.circle-cards > li', {hasText: 'Living room'});
  const tvRoom = roomCard.locator('.card-tvs li', {hasText: 'Living room TV'}); await tvRoom.getByText('AIOStreams · On Theo now', {exact: true}).waitFor(); await roomCard.locator('.card-tvs li', {hasText: 'Bedroom TV'}).getByText('AIOStreams · Not on Theo yet', {exact: true}).waitFor();
  assert.equal(await tvRoom.getByRole('button', {name: 'Sign out'}).count(), 0); await tvRoom.getByRole('button', {name: 'Switch profile on Living room TV', exact: true}).click();
  const switching = sample.getByRole('dialog', {name: 'Switch profile on Living room TV?'}); await switching.getByText('Theo is on it now. It goes to choosing who’s watching.', {exact: true}).waitFor();
  await switching.getByRole('button', {name: 'Switch profile', exact: true}).click(); await said('Living room TV is choosing who’s watching'); await tvRoom.getByText('AIOStreams · Last on Theo just now', {exact: true}).waitFor();
  await sample.getByRole('button', {name: 'Open Living room'}).click(); const livingRoom = sample.getByRole('dialog', {name: 'Living room'});
  await livingRoom.locator('.circle-tvs li', {hasText: 'Living room TV'}).getByText('AIOStreams · At the profile picker', {exact: true}).waitFor(); await livingRoom.getByRole('radio', {name: 'People', exact: true}).click();
  for (const name of ['Nora', 'Theo', 'Jonah']) await livingRoom.getByRole('heading', {name, exact: true}).waitFor();
  assert.equal(await livingRoom.getByRole('heading', {name: 'Priya', exact: true}).count(), 0); await livingRoom.getByRole('button', {name: 'Close'}).click();
  // The preview's second circle, Den, Priya's: Add to a circle on Theo's page puts him in it, and then there is none left to add him to.
  await sample.getByRole('button', {name: 'Add to a circle', exact: true}).click(); await sample.getByRole('dialog', {name: 'Circles to add Theo to'}).getByRole('checkbox', {name: 'Den, 2 people'}).check();
  await sample.getByRole('button', {name: 'Add Theo', exact: true}).click(); await said('Theo added to Den'); await sample.locator('.circle-cards > li', {hasText: 'Den'}).getByText('3 people: Priya, Jonah, Theo', {exact: true}).waitFor();
  assert.equal(await sample.getByRole('button', {name: 'Add to a circle', exact: true}).count(), 0); await sample.getByRole('button', {name: '+ New circle with Theo', exact: true}).waitFor();
  // Jonah is in both circles and has a PIN: it is a card of its own, beside their circles (with no circle it is one quiet line: above).
  await at('/person/jonah/connect'); await sample.locator('.circle-cards > li', {hasText: 'Den'}).waitFor(); assert.equal(await sample.locator('.circle-cards > li', {hasText: 'Living room'}).count(), 1);
  assert.equal(await sample.locator('.card.circles-pin').count(), 1); assert.equal(await sample.locator('.connect-page .pin-line').count(), 0);
  // A TV approved by its code, a device renamed and one signed out: each shows after the page's own reload.
  await at('/person/jonah/connect'); await sample.getByLabel('Quick Connect code').fill('123456'); await sample.getByRole('button', {name: 'Approve'}).click(); await said('Quick Connect approved'); assert.equal(await sample.locator('.own-devices li').count(), 4); // (the shared laptop's too)
  await sample.getByLabel('Name of Apple TV').fill('Den TV'); await sample.getByLabel('Name of Apple TV').press('Enter'); await said('Renamed'); await sample.getByLabel('Name of Den TV').waitFor();
  await sample.locator('.own-devices li', {has: sample.getByLabel('Name of Jonah’s laptop')}).getByRole('button', {name: 'Sign out', exact: true}).click(); await sample.getByRole('dialog').getByRole('button', {name: 'Sign out', exact: true}).click(); await said('Jonah’s laptop signed out'); assert.equal(await sample.locator('.own-devices li').count(), 3);
  // The accounts each person has, as their manager sees them; someone who has not joined can have theirs connected with them.
  await at('/person/nora/accounts'); await sample.getByText('Nora manages their own accounts and sync.').waitFor(); await sample.locator('.who', {hasText: 'nora_watches'}).waitFor(); assert.equal(await sample.getByRole('switch', {name: 'Trakt sync'}).getAttribute('aria-checked'), 'true');
  // Jonah's Trakt was taken back by Trakt (scripts/record-sample.mjs): said on their Accounts, its sync off until they sign in again.
  await at('/person/jonah/accounts'); await sample.locator('.who', {hasText: 'jonah_lists'}).waitFor(); assert.equal(await sample.getByRole('switch', {name: 'MDBList sync'}).getAttribute('aria-checked'), 'true');
  await sample.getByText('Trakt needs Jonah to sign in again.', {exact: true}).waitFor(); assert.deepEqual([await sample.getByRole('switch', {name: 'Trakt sync'}).getAttribute('aria-checked'), await sample.getByRole('switch', {name: 'Trakt sync'}).isDisabled()], ['false', true]);
  await at('/person/priya/accounts'); assert.equal(await sample.locator('.who', {hasText: 'Not connected'}).count(), 2); assert.equal(await sample.locator('.sync-card').count(), 0);
  // (d) A person's own view, opened through their link (into, above). A row Theo turns off there is off on their manager's
  // view of him, still off after the page is loaded again, and back on after Reset.
  // The house watches in Nigeria (the sample's plays; Priya, in London, in the United Kingdom): Nora's Trending Movies is named for it, from the streaming Top 10s there;
  // Theo's, under the Kids limit, stays Trending Movies, picked for it (learned:D-RC-2).
  await at('/person/nora'); await sample.locator('.rows .row', {has: sample.locator('h3', {hasText: /^Most watched movies in Nigeria/})}).getByText(/^Movies · Streaming Top 10s$/).waitFor();
  const THEO_TRENDING = 'Trending Movies';
  await at('/person/theo'); await rowSwitch(THEO_TRENDING).waitFor(); assert.equal(await rowSwitch(THEO_TRENDING).getAttribute('aria-checked'), 'true');
  await into('theo', 'Theo'); await sample.getByRole('button', {name: 'Back to manager'}).waitFor(); await credit(sample); await snap('person-home');
  // Picks say why they were picked, and the title playing shows on their own Activity only.
  await sample.getByText(/ · (picks again|kept)/).first().waitFor(); assert.equal(await sample.locator('.preview-bar a').count(), 0, await sample.locator('.preview-bar').innerHTML());
  await rowSwitch(THEO_TRENDING).click(); await said(THEO_TRENDING); const offNow = async name => {await sample.locator('.rows .row.off', {has: sample.locator('h3', {hasText: new RegExp(`^${name}$`)})}).waitFor(); assert.equal(await rowSwitch(name).getAttribute('aria-checked'), 'false');};
  // Theo may not add rows: what is off stays in their list, greyed, its switch off, as for anyone.
  await offNow(THEO_TRENDING); assert.equal(await sample.getByRole('button', {name: '+ Add a row'}).count(), 0); await sample.waitForTimeout(700);
  await sample.goto(`${BASE}/?sample#/me/activity`); await sample.getByText('Spirited Away').first().waitFor(); assert.equal(await sample.getByText('Percy Jackson and the Olympians').count(), 1, 'only their own watching'); assert.equal(await sample.getByRole('heading', {name: 'This week', exact: true}).count(), 1); assert.equal(await sample.locator('.feed.week li').count(), 1, 'their own week alone');
  // Connecting Trakt goes through the real page's steps, with Trakt itself pretended: connected, then asked about sync.
  await sample.goto(`${BASE}/?sample#/me/accounts`); await sample.locator('li', {has: sample.getByRole('heading', {name: 'Trakt Free'})}).getByRole('button', {name: 'Connect'}).click(); await said('Trakt connected as theo_watches');
  await sample.locator('.sync-card').getByText('Recommended').waitFor(); await sample.getByRole('switch', {name: 'Trakt sync'}).click(); await said('Trakt sync is on'); await sample.locator('.sync-card').getByText(/^Last checked /).waitFor();
  // Bring your history (src/bring.tsx): from the card, a Letterboxd file, a look at what will come over, then brought over; the card
  // says what came, with Bring more. The preview takes any file as a short diary.
  await sample.getByRole('heading', {name: 'Bring your history'}).waitFor(); await sample.locator('.bring-card').getByRole('link', {name: 'Choose'}).click();
  await sample.getByRole('heading', {name: 'Where are you coming from?'}).waitFor(); await sample.getByRole('button', {name: /^Letterboxd/}).click();
  await sample.getByRole('heading', {name: 'Get your file from Letterboxd'}).waitFor(); await sample.locator('.drop input[type=file]').setInputFiles({name: 'letterboxd.zip', mimeType: 'application/zip', buffer: Buffer.from('PK')});
  await sample.getByRole('heading', {name: 'Here’s what will come over'}).waitFor(); await sample.getByText('212 films and episodes, 240 viewings with their dates').waitFor();
  await sample.getByRole('button', {name: 'See why'}).click(); await sample.getByText('Not found under this name and year').waitFor(); await sample.getByRole('button', {name: '‹ What will come over'}).click();
  await sample.getByRole('button', {name: 'Bring it over'}).click(); await sample.getByRole('heading', {name: 'Your history is here'}).waitFor({timeout: 10_000}); await snap('bring-done');
  await sample.getByRole('button', {name: 'Done'}).click(); await sample.locator('.bring-card').getByText(/^From Letterboxd on .+: 212 films and episodes, 31 on your watchlist, 148 ratings\.$/).waitFor();
  await sample.locator('.bring-card').getByRole('link', {name: 'Bring more'}).waitFor();
  await sample.getByRole('button', {name: 'Back to manager'}).click(); await sample.getByText('Add someone to Family').waitFor();
  await at('/person/theo'); await sample.locator('.rows .row').first().waitFor(); await offNow(THEO_TRENDING);
  await sample.reload(); await offNow(THEO_TRENDING); await at('/person/theo/accounts'); await sample.locator('.who', {hasText: 'theo_watches'}).waitFor();
  // Theo has joined: their manager is told only that they bring their own.
  await sample.getByText('Theo brings their own history from other apps, from their page.').waitFor(); assert.equal(await sample.locator('.bring-card').count(), 0);
  // The other way round: what the manager changes shows on the person's own page. Theo's name, and Priya allowed to change playback.
  await at('/person/theo/settings'); await sample.getByLabel('Name', {exact: true}).fill('Theodore'); await sample.getByLabel('Name', {exact: true}).press('Enter'); await said('Renamed'); await sample.waitForTimeout(700);
  await sample.goto(`${BASE}/?sample#/join/sample-theo`); await throughGate('Theodore'); await sample.getByRole('heading', {name: 'Theodore', exact: true}).waitFor(); await sample.getByRole('button', {name: 'Back to manager'}).click(); await sample.getByText('Add someone to Family').waitFor();
  // People and groups added, moved and removed. Someone added has not joined: their link asks whoever opens it to choose the password,
  // as on a real hub. Here any will do: they are in, as joined as anyone, with their own Passkeys to add to (listed as if this device
  // had made one).
  await at('/'); await sample.getByRole('button', {name: '+ Add someone to Friends', exact: true}).click(); await sample.getByLabel('Their name').fill('Femi'); await sample.getByRole('button', {name: 'Add and get link'}).click(); await sample.getByRole('heading', {name: 'Femi', exact: true}).waitFor(); await sample.locator('.share-text code').filter({hasText: '#/join/sample-'}).waitFor(); const femiAt = new URL(sample.url()).hash.slice(1); assert.match(femiAt, /^\/person\/[a-z2-9]{6}\/settings$/, 'her page is at her id, a short code');
  const femiLink = /#\/join\/sample-[\w-]+/.exec(await sample.locator('.share-text code').filter({hasText: '#/join/sample-'}).textContent())[0];
  await sample.goto(`${BASE}/?sample${femiLink}`); await sample.getByText('Nobody has used this link yet. Choose a password for Femi’s page.', {exact: false}).waitFor(); await throughGate('Femi');
  await sample.goto(`${BASE}/?sample#/me/you`); await sample.getByRole('heading', {name: 'Passkeys'}).waitFor(); await sample.getByRole('button', {name: '+ Add a passkey', exact: true}).click(); await said('Passkey added'); assert.equal(await sample.locator('.accounts li', {hasText: /Added \d{4}-/}).count(), 1);
  await sample.waitForTimeout(400); await sample.getByRole('button', {name: 'Back to manager'}).click(); await sample.getByText('Add someone to Family').waitFor(); assert.equal(await sample.locator('.people li', {hasText: 'Femi'}).getByText('Hasn’t joined yet').count(), 0);
  await sample.locator('.people li', {hasText: 'Femi'}).locator('.person-text small').filter({hasText: /^Joined · no app yet$/}).waitFor();
  await at(femiAt);
  await sample.getByLabel('Group', {exact: true}).selectOption('family'); await said('Moved'); await sample.waitForTimeout(700); await at('/'); assert.deepEqual(await sample.locator('.group').first().locator('.person-text strong').allTextContents(), ['Femi', 'Jonah', 'Nora', 'Theodore'], 'moved in, she takes her place A to Z (learned:D-PE-6)');
  await at(femiAt); await sample.getByRole('button', {name: 'Remove Femi'}).click(); await sample.getByRole('dialog').getByRole('button', {name: 'Remove'}).click(); await said('Femi removed'); await sample.waitForTimeout(700);
  // The manager's account: a passkey added as if this device had made one, recovery codes, the hub's address to call changed.
  await at('/account'); await sample.getByRole('button', {name: '+ Add a passkey', exact: true}).click(); await said('Passkey added'); assert.equal(await sample.locator('.accounts li', {hasText: /Added \d{4}-/}).count(), 2);
  await sample.getByRole('button', {name: 'New codes'}).click(); await sample.locator('.codes li').first().waitFor(); assert.equal(await sample.locator('.codes li').count(), 10); await sample.keyboard.press('Escape');
  await at('/hub/status'); await openServer(sample, 'Refresh address'); const address = sample.getByLabel('Address to call when Home changes'); await address.fill('https://refresher.example.com/ping/another'); await address.press('Enter'); await said('Address replaced'); await sample.locator('section.refresh .status-line').getByText(/^On · refresher\.example\.com/).waitFor(); await at('/hub/status'); await openWork(sample); await sample.locator('.job', {hasText: 'Telling apps to refresh'}).getByText('Nothing sent yet').waitFor();
  // Signing out really signs out, here; any password signs back in to the same hub.
  await at('/account'); await sample.getByRole('button', {name: 'Sign out', exact: true}).click(); await sample.getByRole('heading', {name: 'Sign in'}).waitFor(); await sample.locator('.preview-bar').waitFor();
  await sample.getByLabel('Hub code').fill('k7m2x9'); await sample.getByLabel('Password').fill('anything'); await sample.getByRole('button', {name: 'Sign in', exact: true}).click(); await sample.getByText('Add someone to Family').waitFor();
  assert.deepEqual(await sample.locator('.group').first().locator('.person-text strong').allTextContents(), ['Jonah', 'Nora', 'Theodore']);
  // Passkeys in the preview, where no device can be asked: with one already there nothing is offered; with none, signing in with
  // a password offers one, adding it lists one as if this device had made it, and "Use a passkey" signs in.
  assert.equal(await sample.locator('.notice.offer').count(), 0); await at('/account');
  for (let left = 2; left > 0; left--) {await sample.locator('.accounts li', {hasText: /Added \d{4}-/}).first().getByRole('button', {name: 'Remove'}).click(); await sample.getByRole('dialog').getByRole('button', {name: 'Remove'}).click(); await said('Passkey removed'); await sample.waitForTimeout(300);}
  assert.equal(await sample.locator('.accounts li', {hasText: /Added \d{4}-/}).count(), 0);
  const again = async how => {await at('/account'); await sample.getByRole('button', {name: 'Sign out', exact: true}).click(); await sample.getByRole('heading', {name: 'Sign in'}).waitFor();
    if (how === 'passkey') await sample.getByRole('button', {name: 'Use a passkey'}).click(); else {await sample.getByLabel('Hub code').fill('k7m2x9'); await sample.getByLabel('Password').fill('anything'); await sample.getByRole('button', {name: 'Sign in', exact: true}).click();}
    await sample.getByText('Add someone to Family').waitFor();};
  // (Adding one on the account page, above, answered the offer on this browser for good: asked afresh here, as on a new device.)
  await sample.evaluate(() => {for (const key of Object.keys(localStorage)) if (key.startsWith('sample-passkey-offer:')) localStorage.removeItem(key);});
  await again('password'); await sample.locator('.notice.offer').getByText('Skip the password next time.').waitFor(); await snap('passkey-offer');
  await sample.locator('.notice.offer').getByRole('button', {name: 'Add a passkey'}).click(); await said('Passkey added'); await sample.locator('.notice.offer').waitFor({state: 'detached'});
  await at('/account'); assert.equal(await sample.locator('.accounts li', {hasText: /Added \d{4}-/}).count(), 1);
  await again('passkey'); assert.equal(await sample.locator('.notice.offer').count(), 0); await sample.waitForTimeout(2700);
  // As Priya, who has nothing connected: MDBList with any key and its sync, a list added to Home by its link,
  // and a pick kept. Each is the real page saving to the pretend hub.
  await into('priya', 'Priya'); await sample.goto(`${BASE}/?sample#/me/accounts`);
  await sample.locator('li', {has: sample.getByRole('heading', {name: 'MDBList Free'})}).getByRole('button', {name: 'Connect'}).click(); await sample.getByLabel('MDBList API key').fill('any key'); await sample.getByRole('button', {name: 'Save'}).click(); await said('MDBList connected as priya_lists');
  await sample.getByRole('switch', {name: 'MDBList sync'}).click(); await said('MDBList sync is on'); assert.equal(await sample.getByRole('switch', {name: 'MDBList sync'}).getAttribute('aria-checked'), 'true');
  await sample.goto(`${BASE}/?sample#/me/home`); await sample.getByRole('button', {name: '+ Add a row'}).click(); await sample.getByRole('button', {name: '+ Add a list by link', exact: true}).click(); await sample.getByLabel('Link to a list').fill('https://mdblist.com/lists/someone/cosy-mysteries'); await sample.getByRole('button', {name: 'Add', exact: true}).click();
  await sample.locator('.rows .row h3', {hasText: 'Cosy mysteries'}).waitFor();
  // Added by link, the field closes back to its button with the sheet still open for another (learned:D-HM-6); Escape closes the sheet.
  {const addSheet = sample.getByRole('dialog', {name: 'Add a row'}); await addSheet.getByRole('button', {name: 'Done'}).waitFor(); assert.equal(await addSheet.getByLabel('Link to a list').count(), 0, 'the field closed');
    assert.equal(await sample.evaluate(() => document.activeElement?.textContent), '+ Add a list by link'); await sample.keyboard.press('Escape'); await addSheet.waitFor({state: 'detached'});
    assert.equal(await sample.evaluate(() => document.activeElement?.textContent), '+ Add a row');}
  // A list the apps read straight from MDBList: AIOMetadata shuffles it, a page each time it is asked for, and the line says so (data.ts, shuffleSaid).
  await sample.locator('.rows .row', {has: sample.locator('h3', {hasText: /^Cosy mysteries$/})}).getByRole('button', {name: /^Edit/}).click();
  const cosy = sample.getByRole('dialog', {name: 'Cosy mysteries'}); await cosy.locator('.show-row', {has: sample.getByRole('switch', {name: 'Shuffle Cosy mysteries'})}).getByText('A new order each time it opens.', {exact: true}).waitFor();
  assert.equal(await cosy.locator('.order-fixed').count(), 0); assert.equal(await sample.getByRole('radiogroup', {name: /^Order of /}).count(), 0);
  // A row added by its link shows the link (learned:D-RW-5): Open goes to the list's page, Copy link puts it on the clipboard.
  const cosyLink = 'https://mdblist.com/lists/someone/cosy-mysteries';
  assert.equal(await cosy.getByRole('link', {name: 'Open Cosy mysteries on MDBList'}).getAttribute('href'), cosyLink); assert.equal(await cosy.getByRole('link', {name: 'Open Cosy mysteries on MDBList'}).getAttribute('target'), '_blank');
  await copiedOn(sample); await cosy.getByRole('button', {name: 'Copy link'}).click(); await said('Link copied'); assert.deepEqual(await copied(sample), [cosyLink]);
  await shot(sample, 'link-row-sheet'); await sample.keyboard.press('Escape');
  await sample.locator('.rows .row[data-place]', {hasText: / · (picks again|kept)/}).first().getByRole('button', {name: /^Edit /}).click(); await sample.getByRole('button', {name: /^Keep “/}).click(); await said('Kept. It stays until you let it change.');
  await sample.waitForTimeout(700); await sample.getByRole('button', {name: 'Back to manager'}).click(); await sample.getByText('Add someone to Family').waitFor();
  await at('/person/priya'); await sample.locator('.rows .row h3', {hasText: 'Cosy mysteries'}).waitFor();
  // Whoever sees the row sees its link: the manager, on her Home.
  await sample.locator('.rows .row', {has: sample.locator('h3', {hasText: /^Cosy mysteries$/})}).locator('.row-open').click();
  assert.equal(await sample.getByRole('dialog', {name: 'Cosy mysteries'}).getByRole('link', {name: 'Open Cosy mysteries on MDBList'}).getAttribute('href'), cosyLink); await sample.keyboard.press('Escape');
  await at('/person/priya/accounts'); await sample.locator('.who', {hasText: 'priya_lists'}).waitFor();
  // Deleting the hub leaves a new one to make: first-time setup, step by step, on the same pages a new manager gets.
  await at('/account'); await sample.getByRole('button', {name: 'Delete', exact: true}).click(); await sample.getByRole('dialog').getByLabel('Password').fill('anything'); await sample.getByRole('button', {name: 'Delete everything'}).click(); await sample.getByRole('heading', {name: 'Sign in'}).waitFor();
  await sample.getByRole('link', {name: 'Create a hub'}).click(); await sample.getByRole('heading', {name: 'Create your hub'}).waitFor(); assert.equal(await sample.getByLabel('Setup code').count(), 0); await sample.getByLabel('Password').fill('long enough'); await sample.getByRole('button', {name: 'Continue'}).click();
  // The servers step in the preview: the recorded site's two, chosen in advance; a typed address is kept and the walk goes on.
  const sampleUp = sample.locator('#setup-aiostreams');
  await sample.getByRole('heading', {name: 'Choose your servers'}).waitFor(); assert.equal(await sampleUp.inputValue(), 'https://aiostreams.lighthouse.example.net'); assert.equal(await sample.locator('#setup-aiometadata').inputValue(), 'https://aiometadata.lighthouse.example.net');
  await sampleUp.fill('https://aiostreams.example.com/'); await sample.getByRole('button', {name: 'Check and continue'}).click();
  await sample.getByRole('heading', {name: /Which account/}).waitFor(); await sample.getByRole('button', {name: 'Back'}).click(); assert.equal(await sampleUp.inputValue(), 'https://aiostreams.example.com'); await sample.getByRole('button', {name: 'Use these'}).click();
  await sample.getByRole('heading', {name: /Which account/}).waitFor(); await sample.getByLabel('TorBox API key').fill('any key'); await sample.getByRole('button', {name: 'Continue'}).click(); await sample.getByRole('heading', {name: 'What fills Home?'}).waitFor();
  await sample.getByLabel('TMDB API key').fill('any key'); await sample.getByRole('button', {name: 'Continue'}).click(); await sample.getByRole('heading', {name: /How should it pick/}).waitFor(); await sample.getByRole('button', {name: 'Continue'}).click();
  await sample.getByLabel('Name').fill('Zed'); await sample.getByRole('button', {name: 'Finish'}).click(); await sample.getByRole('heading', {name: 'Zed', exact: true}).waitFor(); await sample.locator('.share-text code').filter({hasText: '#/join/sample-'}).waitFor();
  await at('/'); assert.deepEqual(await sample.locator('.people .person-text strong').allTextContents(), ['Zed']); await at('/activity'); await sample.getByText('Nothing watched yet.').waitFor();
  // Reset: the hub as it was recorded.
  await sample.locator('.preview-bar').getByRole('button', {name: 'Reset'}).click(); await sample.locator('.people .person-text strong', {hasText: /^Theo$/}).waitFor(); assert.equal(await sample.locator('.people .person-text strong', {hasText: 'Theodore'}).count(), 0);
  await at('/person/theo'); assert.equal(await rowSwitch(THEO_TRENDING).getAttribute('aria-checked'), 'true'); await at('/person/theo/accounts'); await sample.locator('.who', {hasText: 'Not connected'}).first().waitFor();
  // Every page a visitor can reach opens, as the manager and as a person, with nothing left unanswered.
  for (const hash of ['/hub', '/hub/playback', '/group/family', '/group/friends/playback', '/group/friends/sources', '/group/friends/activity', '/group/friends/settings', ...['nora', 'theo', 'jonah', 'priya'].flatMap(id => ['', '/playback', '/sources', '/activity', '/connect', '/accounts', '/settings'].map(tab => `/person/${id}${tab}`))]) {await at(hash); await sample.locator('main h1').first().waitFor(); await sample.waitForTimeout(120);}
  for (const [id, name] of [['nora', 'Nora'], ['jonah', 'Jonah'], ['priya', 'Priya']]) {await sample.goto(`${BASE}/?sample#/join/sample-${id}`); await throughGate(name); for (const tab of ['playback', 'connect', 'accounts', 'activity', 'you', 'home']) {await sample.goto(`${BASE}/?sample#/me/${tab}`); await sample.locator('.tabs').waitFor(); await sample.waitForTimeout(250);}
    // Their own Home points to Playback only if they can see it (Priya cannot).
    await sample.locator('.for-you-set .kinds-head', {hasText: /^Kinds of pick/}).waitFor(); assert.deepEqual(await sample.locator('.home-hint a').evaluateAll(links => links.map(link => link.getAttribute('href'))), id === 'priya' ? [] : ['#/me/playback'], id);
    await sample.getByRole('button', {name: 'Back to manager'}).click(); await sample.getByText('Add someone to Family').waitFor();}
  assert.equal((await sample.locator('.toast span').allTextContents()).join(''), '', 'no page says something went wrong just for being opened');
  assert.deepEqual(unanswered, [], 'the preview answers everything the pages ask'); assert.deepEqual(asked, [], 'the preview asks the network for nothing but the site’s own files');
  assert.ok(pictures.size > 0, 'the folders’ art is shown'); assert.deepEqual([...pictures].filter(url => !url.startsWith(`${BASE}/art/`) && !url.startsWith('data:') && !POSTERS.test(url) && url !== `${BASE}/favicon.svg`), [], 'its pictures: the folders’ art from public/art, and the titles’ posters');
  // The pretend hub is its own file, fetched only for the preview: the real site never loads it.
  const real = await open(), files = []; real.on('request', request => files.push(new URL(request.url()).pathname)); await real.goto(BASE + '/'); await real.getByRole('heading', {name: 'Sign in'}).waitFor(); assert.ok(files.includes('/app.js') && !files.some(file => file.startsWith('/sample-')), JSON.stringify(files)); await real.close();
  await context.close();
}
// Every query the walk-through had the Worker run, read by an index (tests/plans.mjs).
const unindexed = await indexed().then(() => null, error => error);
if (unindexed) {await browser.close(); throw unindexed;}
console.log('browser flow ok; page errors:', JSON.stringify(errors)); await browser.close(); process.exit(errors.length ? 1 : 0);
