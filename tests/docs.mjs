// The docs, checked offline (the docs plan of 15 Dec, Keeping it current; round 2, the same day): every relative link and #anchor in
// the Markdown resolves, and so does every docs/….md path the code names; every picture a page uses is there, and every picture in
// docs/images is used; every product page under docs/ is linked from the docs home, so anything is two clicks from the README; the
// product pages have no em dash, no straight apostrophe, and never say "Smart"; the hosting company is named only where a setup step or
// a legal statement needs it; the pages a member reads never speak of a person being paused (a player left paused, or a paused spot,
// is fine: learned:D-NT-2), and Pause playing is named only on the manager's own page; and Privacy's "Who sees what" says exactly what
// the Who sees what page does. Every docs page people read is in the site's sidebar (site/docs-map.mjs), and a page that moved (a
// stub at its old path, for old links on GitHub) is linked from no page but the developers'. A page rewritten to the docs plan of 27 Dec (REWRITTEN) is held to more: bold labels the UI has, its
// messages too, retired words only quoted, and alt text. Anchors are scripts/anchors.mjs's, as the public site's are. Run alone
// (`node tests/docs.mjs`) or from the api part (tests/api.test.mjs), as tests/learned.mjs is. Reads files only.
//
// Every page and every picture a page uses must be there (pictures: node scripts/shots.mjs).
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {dirname, join, normalize, relative, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {anchorsOf, headingsOf, prose} from '../scripts/anchors.mjs';
import {GO, MAP, movedTo} from '../site/docs-map.mjs';

// The pictures scripts/shots.mjs makes (the plan's table): <name>.png, and <name>-light.png for those with a light one.
// What a member reads: never a word of them being paused. The front doors and Look it up are read by both, so they are held as a
// member's. A page not there yet (another change writes it) is skipped.
const MEMBER = ['docs/what-it-is.md', 'docs/why.md', 'docs/first-day.md', 'docs/shared-screen.md', 'docs/your-home.md', 'docs/playing.md', 'docs/watching-together.md',
  'docs/trakt-and-mdblist.md', 'docs/apps.md', 'docs/who-sees-what.md', 'docs/good-to-know.md', 'docs/words.md', 'docs/README.md', 'PRIVACY.md'];
// The one product page that may name Pause playing: the manager's Limits (and What's new, which records when it came).
const PAUSE_PAGE = 'docs/limits.md';
// Where the hosting company may be named: whole pages, and sections of others (a setup step, a legal statement, or the README's line
// that it runs on Cloudflare's free plan, which the owner chose to name it in, 27 Dec).
const HOSTED = new Set(['docs/setup.md', 'docs/configuration.md']), HOSTED_IN = {'PRIVACY.md': ['Where it lives'], 'docs/keep-it-running.md': ['Updating'], 'docs/what-it-is.md': ['What you need and what it costs'], 'README.md': ['Free, one click', 'What you need', 'Run your own', 'Good to know']};
const HOST = /cloudflare/i;
// Where code may name a docs page.
const CODE = ['worker', 'src', 'tests', 'scripts'], CODE_TEXT = /\.(ts|tsx|mjs|js|css|sh|json)$/;

// The pages written to the docs plan of 27 Dec (its §4, How each page is written). The rules after this hold for these pages alone, so
// a page not yet rewritten never fails them; a page joins the list in the change that rewrites it. A page not there yet is skipped.
export const REWRITTEN = ['docs/README.md', 'docs/what-it-is.md', 'docs/why.md',
  'docs/first-day.md', 'docs/shared-screen.md', 'docs/your-home.md', 'docs/playing.md', 'docs/watching-together.md', 'docs/trakt-and-mdblist.md', 'docs/apps.md', 'docs/who-sees-what.md',
  'docs/setup.md', 'docs/people.md', 'docs/shape-home.md', 'docs/sources.md', 'docs/limits.md', 'docs/keep-it-running.md', 'docs/configuration.md',
  'docs/features.md', 'docs/good-to-know.md', 'docs/words.md'];
// Bold means a UI label, nothing else: every bold span on a rewritten page is a string the site or the Worker shows (src/, worker/),
// and a path of labels (**Connect → Your circles**) is checked label by label. These are the labels made from a template, whose
// words change with the person, the row, the kind, the title or the day, and one message that names the app (worker/members.ts, silent).
const TEMPLATED = [/^Your \d{4}$/, /^Because you watched .+$/, /^(?:Keep|Less|Don’t pick) “.+”$/, /^Remove [A-Z][a-z]+$/, /^Add \d+% today$/, /^Approve as [A-Z][a-z]+$/,
  /^Looks like you’re watching on [A-Z][\w ]*, but it isn’t sending your progress\. Check it’s up to date\.$/];
// Words retired from what people read, allowed only inside bold or quotation marks, where they quote a label as it is ("Kinds of
// pick" stays, while the prose says recommendations). Picks the noun is retired, after a word that makes it one ("your picks", "the
// day's best picks"); picks the verb stays ("Theo picks Theo"). Players means apps here: the player, one, is the video screen, so a player
// named as an app (a player app, a Jellyfin player, each or every or a signed-in player) is retired too; In the player is a label.
const RETIRED = [/\b(?:the|a|your|their|his|her|our|my|its|these|those|new|best|daily|top|more|of|day’s|today’s|week’s)\s+picks\b/gi, /\bversions?\b/gi, /\bplayers\b/gi, /\bplayer apps?\b/gi, /\b(?:Jellyfin|each|every|signed-in) player\b/gi, /\bstreaming servers?\b/gi, /\bprofile circles?\b/gi, /\bNetflix\b/gi, /\bevery source\b/gi];
// Where the UI's strings are, and the files read for them.
const UI = ['src', 'worker'], UI_TEXT = /\.(ts|tsx|json)$/;

function walk(root, dir, keep) {
  const at = join(root, dir);
  if (!existsSync(at)) return [];
  return readdirSync(at).flatMap(name => {
    if (name === 'node_modules' || name.startsWith('.')) return [];
    const path = join(dir, name);
    return statSync(join(root, path)).isDirectory() ? walk(root, path, keep) : keep.test(name) ? [path.split(sep).join('/')] : [];
  });
}
// Every link and picture a page names: Markdown links and pictures, and HTML href, src and srcset.
function targetsOf(text) {
  const plain = prose(text), found = [];
  for (const [, target] of plain.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) found.push(target);
  for (const [, target] of plain.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)) found.push(...target.split(',').map(part => part.trim().split(/\s+/)[0]));
  return found.filter(target => target && !/^[a-z][\w+.-]*:/i.test(target));
}
// A page's `## <name>` section, to the next heading of that level or above.
function sectionOf(text, name) {
  const at = text.search(new RegExp(`^## ${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm'));
  if (at < 0) return null;
  const rest = text.slice(at).split('\n').slice(1).join('\n'), end = rest.search(/^#{1,2} /m);
  return end < 0 ? rest : rest.slice(0, end);
}
// A person being paused, said outright.
const PAUSED_PERSON = [/\bpause playing\b/i, /\bpaused by\b/i, /\bpaus(?:e|es|ed|ing)\s+(?:you|them|him|her|someone|anyone|people|members?|a person)\b/i,
  /\b(?:you|they|he|she|someone|anyone|people|members?|a person|nora|theo|keji|jonah|priya|sam)(?:’re|'re| is| are| was| were| be| being| gets?| got)\s+paused\b/i];
// A word of pausing is about a player, a play or a spot in it: one of these before it in the same clause, "a pause", "where they
// paused", or "a paused spot" or "player" after it.
const ABOUT_PLAY = /\b(?:players?|apps?|plays?|playing|films?|titles?|episodes?|videos?|it|that)\b[^.;:!?]{0,30}$/i, A_PAUSE = /\b(?:a|the|each|its|this|your|their)\s+$/i, WHERE = /\bwhere (?:you|they)\s+$/i;
function pausedPeople(text) {
  const plain = prose(text).replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s*\n\s*/g, ' '), said = [], told = [];
  for (const rule of PAUSED_PERSON) for (const match of plain.matchAll(new RegExp(rule.source, 'gi'))) {said.push(match[0]); told.push([match.index, match.index + match[0].length]);}
  for (const match of plain.matchAll(/\bpaus(?:e|es|ed|ing)\b/gi)) {
    if (told.some(([from, to]) => match.index >= from && match.index < to)) continue;
    const before = plain.slice(Math.max(0, match.index - 80), match.index), after = plain.slice(match.index + match[0].length, match.index + match[0].length + 20);
    if (/^\s+(?:spots?|players?)\b/i.test(after) || A_PAUSE.test(before) || WHERE.test(before) || ABOUT_PLAY.test(before)) continue;
    said.push(`${before.split(/[.;:!?]/).pop().trim()} ${match[0]}`);
  }
  return [...new Set(said)];
}
// The words of a "Who sees what": its paragraphs, but for any that only link onwards and the rule above a page's Next: line. Privacy's
// is a section of it; the docs' is a page of its own (WHO_SEES), its words after the title.
const WHO_SEES = 'docs/who-sees-what.md';
const paragraphs = part => part.split(/\n\s*\n/).map(one => one.trim().replace(/\s+/g, ' ')).filter(one => one && one !== '---' && !/\]\(/.test(one)).join('\n');
const whoSees = text => {const part = sectionOf(text, 'Who sees what'); return part === null ? null : paragraphs(part);};

// Every word the site and the Worker show, in one text: their files with comments taken out and all space as one, so a label found in
// it is one the code has, not one a comment speaks of. (`//` counts as a comment only after a space or at a line's start, not in
// https://.)
function uiText(root) {
  return UI.flatMap(dir => walk(root, dir, UI_TEXT)).map(file => readFileSync(join(root, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/[^\n]*/g, '$1')).join('\n').replace(/\s+/g, ' ');
}
// Text with the given spans blanked to spaces, so what is left keeps its line numbers.
const blank = (text, rule) => text.replace(rule, span => span.replace(/[^\n]/g, ' '));
const lineAt = (text, at) => text.slice(0, at).split('\n').length;
// The rules for a rewritten page: each bold label is the UI's, each heading under What a message means is a message the UI has, retired
// words only inside bold or quotes, and every picture has its alt text.
// The retired words, outside bold, quotation marks, links' addresses and tags: on the rewritten pages, and on the README and Privacy,
// which are read as much and keep the same words.
const WORDED = ['README.md', 'PRIVACY.md'];
function retiredProblems(page, text) {
  const problems = [];
  let open = blank(prose(text).replace(/<!--[\s\S]*?-->/g, span => span.replace(/[^\n]/g, ' ')), /\*\*[^*]+?\*\*/g);
  open = blank(open, /“[^”]*”/g); open = blank(open, /"[^"\n]*"/g);
  open = blank(open, /\]\([^)]*\)/g); open = blank(open, /<[^>]+>/g);
  for (const rule of RETIRED) for (const match of open.matchAll(rule)) problems.push(`${page}:${lineAt(text, match.index)} says “${match[0]}”, a retired word, outside bold or quotes`);
  return problems;
}
function rewrittenProblems(page, text, ui) {
  const problems = [], plain = prose(text).replace(/<!--[\s\S]*?-->/g, span => span.replace(/[^\n]/g, ' '));
  const shown = label => ui.includes(label) || ui.includes(label.replace(/^\+ /, '')) || TEMPLATED.some(rule => rule.test(label));
  for (const match of plain.matchAll(/\*\*([^*]+?)\*\*/g)) {
    const words = match[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
    for (const label of words.split(' → ').map(one => one.trim())) if (!shown(label)) problems.push(`${page}:${lineAt(text, match.index)} has **${label}** in bold, which no screen shows (src/, worker/)`);
  }
  const headings = headingsOf(text);
  const messages = headings.findIndex(heading => heading.depth === 2 && heading.words === 'What a message means');
  if (messages >= 0) for (const heading of headings.slice(messages + 1)) {
    if (heading.depth <= 2) break;
    const message = heading.words.replace(/^[“"]|[”"]$/g, '').replace(/<[^>]+>/g, '').trim();
    if (!shown(message)) problems.push(`${page}: the message “${message}” is shown nowhere (src/, worker/)`);
  }
  problems.push(...retiredProblems(page, text));
  for (const match of plain.matchAll(/!\[([^\]]*)\]\(([^)\s]+)/g)) if (!match[1].trim()) problems.push(`${page}:${lineAt(text, match.index)} has a picture with no alt text (${match[2]})`);
  for (const match of plain.matchAll(/<img\b[^>]*>/g)) if (!/\balt="[^"]*\S[^"]*"/.test(match[0])) problems.push(`${page}:${lineAt(text, match.index)} has a picture with no alt text (${match[0].match(/\bsrc="([^"]+)"/)?.[1] ?? 'no src'})`);
  return problems;
}

/* What is wrong with the docs under `root`, one line each; none when they hold. `rewritten`: the pages held to the plan's rules
   (REWRITTEN, unless a test names its own). */
export function check(root, {rewritten = REWRITTEN} = {}) {
  const problems = [], read = path => readFileSync(join(root, path), 'utf8');
  const pages = [...readdirSync(root).filter(name => name.endsWith('.md')), ...walk(root, 'docs', /\.md$/)];
  const has = path => existsSync(join(root, path)), anchors = new Map(), anchorsAt = path => {if (!anchors.has(path)) anchors.set(path, anchorsOf(read(path))); return anchors.get(path);};
  const used = new Set();
  for (const page of pages) {
    const text = read(page);
    for (const target of targetsOf(text)) {
      const [file, anchor] = target.split('#'), path = file ? normalize(join(dirname(page), decodeURIComponent(file))).split(sep).join('/') : page;
      if (/^docs\/images\//.test(path)) {used.add(path); if (!has(path)) problems.push(`${page}: the picture ${target} is not there`); continue;}
      if (path.startsWith('..')) {problems.push(`${page}: ${target} points outside the repo`); continue;}
      if (!has(path)) {problems.push(`${page}: ${target} is not there`); continue;}
      if (anchor && path.endsWith('.md') && !anchorsAt(path).has(anchor)) problems.push(`${page}: ${target} has no such heading`);
    }
  }
  // The landing (site/index.html) uses docs pictures too: the light Home beside the dark one, which no docs page shows.
  if (has('site/index.html')) for (const [, path] of read('site/index.html').matchAll(/["(]\.\.\/(docs\/images\/[^"')\s]+)/g)) used.add(path);
  for (const picture of walk(root, join('docs', 'images'), /\.(png|jpe?g|gif|svg|webp)$/i)) if (!used.has(picture)) problems.push(`${picture} is used by no page`);
  // A docs page the code names is there (or still to come).
  for (const file of CODE.flatMap(dir => walk(root, dir, CODE_TEXT))) {
    read(file).split('\n').forEach((line, n) => {
      for (const [path] of line.matchAll(/\bdocs\/[\w/.-]*?\.md\b/g)) if (!has(path)) problems.push(`${file}:${n + 1} names ${path}, which is not there`);
    });
  }
  // A lasting address the hub links to (aiohub.pages.dev/go/<key>) has a page: its key is in site/docs-map.mjs's GO, which the site's
  // _redirects are written from (scripts/site.mjs).
  for (const file of ['src', 'worker'].flatMap(dir => walk(root, dir, CODE_TEXT))) {
    read(file).split('\n').forEach((line, n) => {
      for (const [, key] of line.matchAll(/\baiohub\.pages\.dev\/go\/([\w-]+)/g)) if (!Object.hasOwn(GO, key)) problems.push(`${file}:${n + 1} links /go/${key}, which site/docs-map.mjs has no page for`);
    });
  }
  // The product pages: everything but the developers' (docs/dev/, held to none of the product rules). By path, never by a file's name:
  // dev/limits.md and the manager's limits.md share one.
  const product = pages.filter(page => !page.startsWith('docs/dev/'));
  // Pages that moved (site/docs-map.mjs, movedTo): a stub each at its old path, which only the developers' pages (a log of what was) may
  // still link to.
  const moved = new Set(product.filter(page => movedTo(read(page))));
  for (const page of product.filter(page => !moved.has(page))) for (const target of targetsOf(read(page))) {
    const path = normalize(join(dirname(page), decodeURIComponent(target.split('#')[0]))).split(sep).join('/');
    if (moved.has(path)) problems.push(`${page}: ${target} is a page that moved; link where it went`);
  }
  // Each product page under docs/ is one click from the docs home (and so two from the README).
  if (has('docs/README.md')) {
    const linked = new Set(targetsOf(read('docs/README.md')).map(target => normalize(join('docs', decodeURIComponent(target.split('#')[0]))).split(sep).join('/')));
    for (const page of product) if (page.startsWith('docs/') && page !== 'docs/README.md' && !moved.has(page) && !linked.has(page)) problems.push(`docs/README.md: ${page} is not linked from the docs home`);
  }
  // And in the site's sidebar, where the repo has the site (vision.md stays on GitHub, scripts/site.mjs).
  if (has('site/docs-map.mjs')) {
    const listed = new Set(MAP.flatMap(({pages}) => pages.map(([file]) => normalize(join('docs', file)).split(sep).join('/'))));
    for (const page of product) if (page.startsWith('docs/') && page !== 'docs/README.md' && page !== 'docs/vision.md' && !moved.has(page) && !listed.has(page)) problems.push(`site/docs-map.mjs: ${page} is in no section of the sidebar`);
  }
  for (const page of product) {
    const lines = read(page).split('\n'), plain = prose(read(page)).split('\n');
    lines.forEach((line, n) => {
      if (line.includes('—')) problems.push(`${page}:${n + 1} has an em dash`);
      if (/\bSmart\b/.test(prose(line))) problems.push(`${page}:${n + 1} says Smart`);
      if (page !== 'CHANGELOG.md' && /\w'\w/.test(plain[n])) problems.push(`${page}:${n + 1} has a straight apostrophe`);
      if (page !== PAUSE_PAGE && page !== 'CHANGELOG.md' && /\bPause playing\b/i.test(plain[n])) problems.push(`${page}:${n + 1} names Pause playing`);
    });
    if (page === 'CHANGELOG.md' || HOSTED.has(page) || (page === 'README.md' && !has('docs/README.md'))) continue;
    const text = read(page), allowed = (HOSTED_IN[page] ?? []).map(name => sectionOf(text, name) ?? '').join('\n');
    lines.forEach((line, n) => {if (HOST.test(line) && !allowed.includes(line)) problems.push(`${page}:${n + 1} names the hosting company`);});
  }
  for (const page of MEMBER.filter(has)) for (const said of pausedPeople(read(page))) problems.push(`${page}: speaks of a person being paused: “${said}”`);
  // Privacy's "Who sees what" is the Who sees what page, word for word.
  if (has('PRIVACY.md')) {
    const theirs = has(WHO_SEES) ? paragraphs(read(WHO_SEES).replace(/^# .*\n/, '')) : null, ours = whoSees(read('PRIVACY.md'));
    if (theirs === null || ours === null) problems.push(`${theirs === null ? WHO_SEES : 'PRIVACY.md'} has no Who sees what`);
    else if (theirs !== ours) problems.push(`PRIVACY.md: Who sees what differs from ${WHO_SEES}`);
  }
  const ours = rewritten.filter(has);
  if (ours.length) {const ui = uiText(root); for (const page of ours) problems.push(...rewrittenProblems(page, read(page), ui));}
  for (const page of WORDED.filter(has)) problems.push(...retiredProblems(page, read(page)));
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
  for (const line of problems) console.error(line);
  process.exit(problems.length ? 1 : 0);
}
