// The docs' pictures (docs/images), every one made here from the preview (/?sample): its people and its hub
// are made up (src/sample), its titles and their posters real (src/sample/titles.json), so no picture shows a real person. Never point
// this at a hub of anyone's.
//
// Usage: node scripts/shots.mjs [--only <name>[,<name>…]] [chrome path]   (default: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome)
// One-time setup: Google Chrome, and npm install (vite, playwright-core). macOS: the site draws with the system font (SF), and the script
// stops if Chrome drew with any other, as it does silently when a font is missing.
//
// For each shot in SHOTS (below): the site built (vite build) and served from dist/ to the browser by the browser itself, at the address
// the preview lives at (HUB), so the links on the page read as a hub's and no port is opened; the posters (Better Posters, TMDB) fetched
// once and kept on this machine (POSTERS), so a run shows the same ones; a fresh browser context, so nothing the preview kept
// from before is there; the clock fixed at the recording's own time (src/sample/fake.ts moves every time by now minus the recording, so this
// pins every time on the page and every "5 minutes ago"), in a time zone where that is evening; reduced motion, the preview's bar and the
// toasts hidden; the shot's steps; then once the fonts and pictures are in and the page has stopped changing, the font checked and the
// shot's element written with some room around it, at 2x: desktop 1280 wide, phone 390. Dark is <name>.png, light <name>-light.png.
// On one machine with one Chrome a run makes the same files every time. The script fails if a file is over 500 KB or the set over 8 MB,
// and removes any other picture in docs/images.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync} from 'node:fs';
import {extname, join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), DIST = join(ROOT, 'dist'), OUT = join(ROOT, 'docs', 'images');
const HUB = 'https://hub.example.com', POSTERS = join(tmpdir(), 'aiohub-shot-posters'), POSTER_HOSTS = new Set(['btttr.cc', 'image.tmdb.org']), FILE_MOST = 500_000, ALL_MOST = 8_000_000, FONT = '.SF NS';
// Also allowed: Menlo, the site's monospace face on a Mac (src/styles.css, code), and the faces macOS itself draws a glyph SF lacks with, as
// on every Mac: ⋯ (Activity's details) from PingFang's UI face, ✕ (a sheet's Close) from Zapf Dingbats.
const ALSO = new Set(['Menlo', '.蘋方 UI-簡', 'Zapf Dingbats']);
// (`tall`: a phone with room for a whole sheet, which a phone's height cuts short.)
const SIZES = {desktop: {width: 1280, height: 900}, phone: {width: 390, height: 844}, tall: {width: 390, height: 1500}};
const recorded = JSON.parse(readFileSync(join(ROOT, 'src', 'sample', 'recorded.json'), 'utf8'));
// Where the pictures are: one zone, two hours ahead of UTC (Etc/GMT-2), so a day's picks (FORYOU_HOUR, 5 UTC unset) read 7:00 AM in every
// picture, and the recording, made at 19:xx UTC (tests/run.sh sample), reads about 9 PM.
const AHEAD = 2, ZONE = 'Etc/GMT-2';
// A daily row's sheet down to its first other option, unless that one names Netflix (a word the pages keep out): then to Keep.
const notNetflix = async page => {const first = page.locator('dialog[open] ul.options > li').first();
  return /Netflix/.test(await first.innerText()) ? page.locator('dialog[open] button', {hasText: /^Keep “/}).first() : first;};
// Seconds to move the clock by so that a moment of the recording (a Unix time) reads `hour`:`minute` on the page: the nearest such move,
// whichever minute of the hour the recording happened to be made in.
const readsAt = (stamp, hour, minute) => {const day = 86_400, off = ((hour * 3600 + minute * 60 + 30 - (stamp + AHEAD * 3600)) % day + day) % day; return off > day / 2 ? off - day : off;};
const MOVED_AT_848 = readsAt(recorded.answers.owner['GET /api/state'].hub.failover.moved.at, 20, 48);

/* ---------- the steps shots are made of ---------- */
const at = async (page, hash, search = '') => {await page.goto(`${HUB}/?sample${search}#${hash}`); await page.locator('header.top').waitFor();};
const open = hash => page => at(page, hash);
// A person's own page, reached as on the site: their link, which asks for their password (the preview takes any), then a tab of theirs.
// The offers a first visit makes (a passkey, notifications here) are put away, as anyone does once, and on Home the first-day step
// Bring what you've watched (src/bring.tsx, BringStep), which comes once their history has been asked for.
const as = (id, tab = 'home') => async page => {
  await at(page, `/join/sample-${id}`); await page.getByRole('button', {name: 'Continue'}).click(); await page.locator('.person-head h1').waitFor();
  if (tab !== 'home') {await page.goto(`${HUB}/?sample#/me/${tab}`); await page.locator('.tabs').waitFor();}
  for (let left = await page.locator('.notice.offer').count(); left; left--) {await page.locator('.notice.offer').first().getByRole('button', {name: 'Not now'}).click(); await page.waitForFunction(n => document.querySelectorAll('.notice.offer').length < n, left);}
  if (tab === 'home' && await page.locator('.bring-step').waitFor({timeout: 3000}).then(() => true, () => false)) {
    await page.locator('.bring-step').getByRole('button', {name: 'Not now'}).click(); await page.locator('.bring-step').waitFor({state: 'detached'});}
};
const then = (first, more) => async page => {await first(page); await more(page);};
// The preview as a site with no hub yet: the account deleted, then Create a hub.
const fromScratch = async page => {
  await at(page, '/account'); await page.getByRole('button', {name: 'Delete', exact: true}).click(); await page.getByRole('dialog').getByLabel('Password').fill('anything');
  await page.getByRole('button', {name: 'Delete everything'}).click(); await page.getByRole('heading', {name: 'Sign in'}).waitFor();
  await page.getByRole('link', {name: 'Create a hub'}).click(); await page.getByRole('heading', {name: 'Create your hub'}).waitFor();
};
const click = (name, where = 'body') => page => page.locator(where).getByRole('button', {name, exact: true}).first().click();
// A section by its heading.
const headed = text => page => page.locator('section, .section-head', {has: page.locator('h2', {hasText: text})}).first();

/* The pictures, each: its name, the page and the steps to the state it shows, what to wait for (`ready`), the element it shows (`crop`,
   whose sides it has) from its top or `from`'s to its bottom or `to`'s, each a selector or a function of the page giving one; its themes
   (dark, else both) and its size. Desktop pictures are of the page's own column, the top bar included. */
export const SHOTS = [
  {name: 'member-home', steps: as('nora', 'home'), ready: '.rows .row .posters span', crop: '.app', from: 'header.top', to: '.rows .row:nth-child(5)', cut: true, member: true, themes: ['dark', 'light'], size: 'phone'},
  // A daily row opened, down to Keep and the first two other options.
  {name: 'daily-row', steps: then(as('nora', 'home'), page => page.locator('.rows .row[data-place]').first().locator('.row-open').click()), ready: 'dialog[open]', crop: 'dialog[open] .sheet-body', to: notNetflix, above: 0, below: 6, member: true, size: 'tall'},
  {name: 'activity', steps: open('/activity'), ready: 'ul.now li', crop: '.app', from: page => page.locator('main h2', {hasText: 'Watching now'}), to: 'ul.now', size: 'desktop'},
  // After the hub moved Home by itself: the Home server card alone.
  // The Home server's move, read 8:48 PM as in the story's Wednesday (docs/dev/story.md), here and on the landing.
  {name: 'failover', steps: open('/hub/status'), crop: '.card.server-list.home', above: 12, below: 12, later: MOVED_AT_848, themes: ['dark', 'light'], size: 'desktop'},
  {name: 'servers', steps: open('/hub/status'), crop: 'section.servers', above: 16, later: MOVED_AT_848, size: 'desktop'},
  // The manager's Home editor for Theo (docs/shape-home.md): the heading down to the fifth row, Top Rated Movies among them, moved up
  // on Family's Home and switched off on Theo's, with Changed · reset.
  {name: 'home-editor', steps: open('/person/theo'), ready: '.rows .row .posters span', crop: '.app', from: page => page.locator('main h2', {hasText: /^Home$/}).first(), to: '.rows .row:nth-child(6)', cut: true, size: 'desktop'},
  {name: 'people', steps: open('/'), ready: '.people .dot', crop: '.app', from: '.group', to: '.group:last-of-type', above: 16, size: 'desktop'},
  // One group on a phone, its people and where each stands (docs/people.md's first picture).
  {name: 'people-family', steps: open('/'), ready: '.people .dot', crop: '.group', above: 12, below: 12, size: 'phone'},
  {name: 'playback', steps: open('/hub/playback'), crop: page => page.locator('main .card.settings').first(), from: page => page.locator('main h3', {hasText: 'Picking a stream'}), above: 12, size: 'desktop'},
  {name: 'limits', steps: open('/group/family/settings'), crop: page => page.locator('main .setting', {has: page.locator('h3', {hasText: 'Daily limit'})}).first(), above: 0, below: 0, size: 'desktop'},
  {name: 'today', steps: then(open('/hub/status'), click('Show everyone, apps and the budget')), crop: '.card.today', to: page => page.locator('.card.today h4', {hasText: 'By person'}).locator('xpath=following-sibling::ul[1]'), above: 12, below: 12, size: 'desktop'},
  {name: 'needs-a-look', steps: open('/'), ready: '.card.needs', crop: '.card.needs', above: 12, below: 12, size: 'phone'},
  {name: 'notifications', steps: then(open('/hub/status'), click('Change', 'section.notifications')), crop: 'section.notifications', to: page => page.locator('section.notifications [role=switch]').last(), above: 12, below: 8, size: 'phone'},
  {name: 'invite', steps: open('/person/priya/settings'), ready: '.qr canvas, .qr svg', crop: page => page.locator('.card', {has: page.locator('.qr')}).first(), from: page => page.locator('main :is(h2, h3)', {hasText: /^Invite$/}).first(), above: 12, size: 'phone'},
  {name: 'setup', steps: fromScratch, crop: 'main', size: 'desktop'},
  // Creating a hub, its third step: a debrid account, or Skip for now.
  {name: 'setup-debrid', steps: then(fromScratch, async page => {
    await page.getByLabel('Password').fill('sample password'); await page.getByRole('button', {name: 'Continue'}).click(); await page.getByRole('heading', {name: 'Choose your servers'}).waitFor();
    await page.getByRole('button', {name: 'Pick for me'}).click(); await page.locator('.notice.picked').waitFor(); await page.locator('form.stack button.primary').click();
    await page.getByRole('heading', {name: 'Which account do your streams come from?'}).waitFor();
  }), crop: 'form.stack', below: 6, size: 'tall'},
  // Approving a TV's code on a phone.
  {name: 'tv', steps: then(as('nora'), page => at(page, '/quickconnect?code=482913', `&tv=${recorded.answers.owner['GET /api/state'].hub.code}`)), ready: 'main h1', crop: 'main', member: true, size: 'phone'},
  {name: 'accounts', steps: as('nora', 'accounts'), crop: page => page.locator('ul.accounts > li', {has: page.locator('h3', {hasText: /^Trakt/})}).first(), above: 8, below: 8, member: true, size: 'phone'},
  {name: 'quick-connect', steps: then(as('nora', 'connect'), page => page.locator('main form.card.quick').first().getByLabel('Quick Connect code').fill('482913')), crop: 'main form.card.quick', above: 12, below: 12, member: true, size: 'phone'},
  {name: 'circle-access', steps: then(as('nora', 'connect'), page => page.getByRole('button', {name: 'Open Living room'}).click()), ready: 'dialog[open]', crop: 'dialog[open] .sheet-body', to: 'dialog[open] form.card.quick', above: 0, below: 6, member: true, size: 'tall'},
  {name: 'together', steps: as('nora', 'you'), crop: '.together-card', above: 12, below: 12, member: true, size: 'phone'},
  // Nora's + Add a row sheet, down to the first of the ready-made rows.
  {name: 'add-row', steps: then(as('nora', 'home'), click('+ Add a row')), ready: 'dialog[open]', crop: 'dialog[open] .sheet-body', to: page => page.locator('dialog[open] li', {hasText: 'Star Wars'}).first(), above: 0, below: 6, member: true, size: 'tall'},
  // Bring your history, its third step: what will come over from a Letterboxd file (the preview takes any file as a short diary).
  {name: 'bring', steps: then(as('nora', 'accounts'), async page => {
    await page.locator('.bring-card').getByRole('link', {name: 'Choose'}).click(); await page.getByRole('button', {name: /^Letterboxd/}).click();
    await page.locator('.drop input[type=file]').setInputFiles({name: 'letterboxd.zip', mimeType: 'application/zip', buffer: Buffer.from('PK')});
    await page.getByRole('heading', {name: 'Here’s what will come over'}).waitFor();
  }), crop: 'main', from: page => page.locator('main h1', {hasText: 'Here’s what will come over'}), member: true, size: 'tall'},
  // docs-people (the people's pages: Your Home, Press play, Your apps).
  // Kinds of pick under Nora's rows: the heading and its line, down to the seventh kind.
  {name: 'kinds-of-pick', steps: as('nora', 'home'), ready: 'ol.kinds li', crop: '.for-you-set', to: 'ol.kinds > li:nth-child(7)', above: 0, cut: true, member: true, size: 'phone'},
  // Playback's In the player: Audio, Subtitles and Subtitle languages.
  {name: 'playback-player', steps: as('nora', 'playback'), crop: page => page.locator('main h3.sub', {hasText: 'In the player'}).locator('xpath=following-sibling::div[1]'), from: page => page.locator('main h3.sub', {hasText: 'In the player'}), above: 12, member: true, size: 'phone'},
  // Nora's Activity: this week, what's on now, and today's first entries.
  {name: 'activity-member', steps: as('nora', 'activity'), ready: 'ul.now li', crop: 'main section', from: 'main section h2.sub.first', to: 'ul.feed.plays > li:nth-child(1)', below: 12, member: true, size: 'phone'},
  // Connect's Your app login: the three lines to copy, and the line under them.
  {name: 'app-login', steps: as('nora', 'connect'), crop: 'section.connect-apps', from: page => page.locator('main h3', {hasText: 'Your app login'}), to: 'p.connect-note', above: 12, member: true, size: 'phone'},
  // (end docs-people)
  // docs-manager: the manager's pages (people.md, sources.md).
  {name: 'can-change', steps: open('/person/theo/settings'), crop: page => page.locator('main h3.sub', {hasText: 'What they can change'}).locator('xpath=following-sibling::div[1]'), from: page => page.locator('main h3.sub', {hasText: 'What they can change'}), above: 12, size: 'desktop'},
  // Hub, General's Sleeve: AIO Sleeve on, at the version this hub hands out (worker/sleeve.css).
  {name: 'sleeve', steps: open('/hub/general'), crop: 'section.sleeve', above: 12, size: 'phone'},
  {name: 'sources', steps: open('/hub/sources'), ready: '.plays-bar', crop: page => page.locator('main .card.settings', {has: page.locator('ul.addons')}).first(), from: page => page.locator('main h3.sub', {hasText: 'Stream sources'}), above: 12, size: 'desktop'},
  // (end docs-manager)
  // ---------- landing6: the landing's chapters (site/index.html), each a phone's width ----------
  // A Home of your own: a daily row opened, down to Keep.
  {name: 'landing-daily-row', steps: then(as('nora', 'home'), page => page.locator('.rows .row[data-place]').first().locator('.row-open').click()), ready: 'dialog[open]', crop: 'dialog[open] .sheet-body', to: page => page.locator('dialog[open] button', {hasText: /^Keep “/}).first(), above: 0, below: 16, member: true, size: 'tall'},
  // One TV, everyone's own: Theo's circles, the living-room TV on Theo now with Switch profile, and the PIN under them.
  {name: 'landing-circles', steps: as('theo', 'connect'), ready: 'section.connect-circles .card-tvs', crop: 'section.connect-circles', to: '.circles-pin', above: 12, member: true, size: 'tall'},
  // Press play, it plays: the audio and the subtitles, as everyone starts with them.
  {name: 'landing-player', steps: open('/hub/playback'), crop: page => page.locator('main h3', {hasText: 'In the player'}).locator('xpath=following-sibling::div[1]'), from: page => page.locator('main h3', {hasText: 'In the player'}), to: page => page.locator('main .setting', {has: page.locator('h3', {hasText: /^Subtitles/})}).first(), above: 12, below: 0, size: 'phone'},
  // It never goes down: the Home server card after the hub moved everyone, the clock moved so the move reads 8:48 PM as in the story's
  // Wednesday (docs/dev/story.md).
  {name: 'landing-failover', steps: open('/hub/status'), crop: '.card.server-list.home', above: 12, below: 12, later: MOVED_AT_848, size: 'phone'},
  // Watched means watched: yesterday's plays, each from another app, in one history.
  {name: 'landing-history', steps: open('/activity'), ready: 'ul.feed.plays li', crop: page => page.locator('main h2.sub', {hasText: /^Yesterday$/}).locator('xpath=..'), to: page => page.locator('main h2.sub', {hasText: /^Yesterday$/}).locator('xpath=following-sibling::ul[1]/li[3]'), cut: true, above: 12, size: 'phone'},
  // Easy to run: Watching now.
  {name: 'landing-watching', steps: open('/activity'), ready: 'ul.now li', crop: '.app', from: page => page.locator('main h2', {hasText: 'Watching now'}), to: 'ul.now', above: 12, size: 'phone'},
  // ---------- end landing6 ----------
];

/* Pictures made elsewhere, kept by a whole run: the hub's rows in the AIOStreams app itself (the landing's, from a test hub), and AIO
   TV's own, copied from public/shots of the release worker/sleeve.css pins (github.com/miraclx/aio-sleeve: 0-profiles-with.jpg and
   1-home-with.jpg), so copy them again with each npm run sleeve:pull. */
const ELSEWHERE = ['landing-app-home.png', 'landing-app-picker.png', 'aio-sleeve-profiles.jpg', 'aio-sleeve-home.jpg'];

/* ---------- making one ---------- */
// Drawn by the processor alone, in sRGB, every tile at once: the graphics card's drawing of a gradient (an avatar, a poster) can differ by
// a shade from one run to the next.
const STEADY = ['--force-color-profile=srgb', '--disable-gpu', '--disable-gpu-compositing', '--disable-gpu-rasterization', '--disable-partial-raster', '--disable-threaded-animation'];
const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.mp4': 'video/mp4'};
/* A poster, from this machine once it has been fetched. */
async function poster(url) {
  const file = join(POSTERS, createHash('sha256').update(url).digest('hex').slice(0, 24));
  if (existsSync(file)) return readFileSync(file);
  const got = await fetch(url, {signal: AbortSignal.timeout(20_000)}); if (!got.ok) throw new Error(`poster ${url}: ${got.status}`);
  const bytes = Buffer.from(await got.arrayBuffer()); mkdirSync(POSTERS, {recursive: true}); writeFileSync(file, bytes); return bytes;
}
/* The site's files from dist/, to the browser at HUB, and the posters; anything else it asks for is refused (the preview asks nothing else outside). */
async function serve(context) {
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (POSTER_HOSTS.has(url.hostname)) return route.fulfill({status: 200, contentType: url.hostname === 'btttr.cc' ? 'image/webp' : 'image/jpeg', body: await poster(url.href)});
    if (url.origin !== HUB) return route.abort();
    let file = join(DIST, decodeURIComponent(url.pathname));
    try {if (!statSync(file).isFile()) throw new Error();} catch {file = join(DIST, 'index.html');}
    return route.fulfill({status: 200, contentType: TYPES[extname(file)] ?? 'application/octet-stream', body: readFileSync(file)});
  });
}
// Hidden in every picture: the preview's own bar, the toasts, and the site's footer.
const HIDDEN = '.preview-bar, .toast, footer.credit {display: none !important} * {caret-color: transparent !important}';
// And in a member's own view (`member`), Back to manager: the preview opens their page beside the manager's, which a member never sees.
const MEMBER = ' header.top > button.link {display: none !important}';
/* Waits until the page has stopped changing: fonts loaded, every picture decoded, and nothing in the page changed for half a second. */
async function settled(page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every(image => image.complete));
  // And every poster, which is a background (home.tsx, ui.tsx): each loaded and decoded.
  await page.evaluate(() => Promise.all([...new Set([...document.querySelectorAll('.posters span')].map(one => /url\("(.+)"\)/.exec(getComputedStyle(one).backgroundImage)?.[1]).filter(Boolean))]
    .map(url => new Promise(done => {const image = new Image(); image.onload = image.onerror = () => done(); image.src = url;}).then(() => undefined))));
  await page.evaluate(() => new Promise(done => {let timer = setTimeout(stop, 500); const seen = new MutationObserver(() => {clearTimeout(timer); timer = setTimeout(stop, 500);}); function stop() {seen.disconnect(); done();} seen.observe(document.body, {subtree: true, childList: true, attributes: true, characterData: true});}));
}
/* The font Chrome drew each piece of text in the picture with, not the one asked for: a missing face falls back without a word. Every
   element that shows within `clip`. */
async function drawnIn(page, clip) {
  await page.evaluate(({x, y, width, height}) => {for (const one of document.querySelectorAll('body *')) {const box = one.getBoundingClientRect(); if (box.width && box.height && box.right > x && box.left < x + width && box.bottom > y && box.top < y + height && getComputedStyle(one).visibility !== 'hidden') one.setAttribute('data-shown', '');}}, clip);
  const cdp = await page.context().newCDPSession(page); await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const {root} = await cdp.send('DOM.getDocument', {depth: -1}), {nodeIds} = await cdp.send('DOM.querySelectorAll', {nodeId: root.nodeId, selector: '[data-shown]'});
  const faces = new Set();
  for (const nodeId of nodeIds) for (const one of (await cdp.send('CSS.getPlatformFontsForNode', {nodeId})).fonts) faces.add(one.familyName);
  await page.evaluate(() => {for (const one of document.querySelectorAll('[data-shown]')) one.removeAttribute('data-shown');});
  await cdp.detach();
  return [...faces];
}
async function shoot(browser, shot, theme) {
  const size = SIZES[shot.size], context = await browser.newContext({viewport: size, deviceScaleFactor: 2, colorScheme: theme, reducedMotion: 'reduce', locale: 'en-US', timezoneId: ZONE});
  try {
    // (`later`: seconds past the recording, for a picture whose clock has to read a given time: every time on the page moves with it.)
    await serve(context); await context.clock.setFixedTime(new Date((recorded.at + (shot.later ?? 0)) * 1000));
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message)); page.on('console', message => {if (/^sample:/.test(message.text())) errors.push(message.text());});
    await page.addInitScript(css => {addEventListener('DOMContentLoaded', () => {const style = document.createElement('style'); style.textContent = css; document.head.append(style);});}, HIDDEN + (shot.member ? MEMBER : ''));
    await shot.steps(page);
    if (shot.ready) await page.locator(shot.ready).first().waitFor();
    // Nothing pointed at or focused: the pointer off the page, as the steps' last click left it somewhere.
    await page.mouse.move(0, 0); await page.evaluate(() => document.activeElement?.blur?.());
    await settled(page);
    if (errors.length) throw new Error(`${shot.name}: ${errors.join('; ')}`);
    // The element, from its top or `from`'s to its bottom or `to`'s, with room around it as the page has it, never wider than the page.
    const found = which => typeof which === 'function' ? which(page) : page.locator(which).first(), boxOf = async which => {
      const box = await (await found(which)).boundingBox(); if (!box) throw new Error(`${shot.name}: ${String(which)} is not on the page`); return box;};
    // (Measured from the top of the page, as the picture is taken: a step may have scrolled it.) `above`: less room on top, where the
    // element above comes close (`below`, the same under it); `cut`: none below, the picture ending on a line of a list that goes on.
    await page.evaluate(() => window.scrollTo(0, 0));
    const box = await boxOf(shot.crop), top = shot.from ? (await boxOf(shot.from)).y : box.y, end = shot.to ? await boxOf(shot.to) : box, room = shot.size === 'desktop' ? 28 : 16;
    const x = Math.max(0, box.x - room), y = Math.max(0, top - (shot.above ?? room)), clip = {x, y, width: Math.min(size.width, box.x + box.width + room) - x, height: end.y + end.height + (shot.cut ? 0 : shot.below ?? room) - y};
    // What it shows is drawn in the site's own font, the system's.
    const faces = await drawnIn(page, clip);
    if (!faces.includes(FONT) || faces.some(face => face !== FONT && !ALSO.has(face))) throw new Error(`${shot.name} (${theme}): drawn in ${faces.join(', ') || 'nothing'}, not ${FONT}`);
    const file = join(OUT, `${shot.name}${theme === 'light' ? '-light' : ''}.png`);
    writeFileSync(file, await page.screenshot({clip, fullPage: true, animations: 'disabled', scale: 'device'}));
    return file;
  } finally {await context.close();}
}

async function main(args) {
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1].split(',') : null, chrome = args.filter((arg, n) => !arg.startsWith('--') && args[n - 1] !== '--only')[0] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const shots = SHOTS.filter(shot => !only || only.includes(shot.name));
  if (only && shots.length !== only.length) throw new Error(`No shot called ${only.filter(name => !SHOTS.some(shot => shot.name === name)).join(', ')}`);
  execFileSync(join(ROOT, 'node_modules', '.bin', 'vite'), ['build', '--logLevel', 'error'], {cwd: ROOT, stdio: 'inherit'});
  const {chromium} = await import('playwright-core'), browser = await chromium.launch({executablePath: chrome, args: STEADY}), made = [];
  try {
    for (const shot of shots) for (const theme of shot.themes ?? ['dark']) {const file = await shoot(browser, shot, theme); made.push(file); console.log(`${file.slice(ROOT.length)}: ${statSync(file).size} bytes`);}
  } finally {await browser.close();}
  // Every picture there is one made here, or one made elsewhere (ELSEWHERE): any other goes (a whole run only).
  const wanted = new Set([...ELSEWHERE, ...SHOTS.flatMap(shot => (shot.themes ?? ['dark']).map(theme => `${shot.name}${theme === 'light' ? '-light' : ''}.png`))]);
  if (!only) for (const file of readdirSync(OUT)) if (!wanted.has(file)) {rmSync(join(OUT, file)); console.log(`removed docs/images/${file}`);}
  const sizes = readdirSync(OUT).map(file => [file, statSync(join(OUT, file)).size]), over = sizes.filter(([, bytes]) => bytes > FILE_MOST), all = sizes.reduce((sum, [, bytes]) => sum + bytes, 0);
  if (over.length) throw new Error(`over ${FILE_MOST / 1000} KB: ${over.map(([file, bytes]) => `${file} (${bytes})`).join(', ')}`);
  if (all > ALL_MOST) throw new Error(`docs/images is ${all} bytes, over ${ALL_MOST / 1e6} MB`);
  console.log(`${made.length} pictures made in ${ZONE}; docs/images holds ${sizes.length} files, ${all} bytes`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main(process.argv.slice(2));
