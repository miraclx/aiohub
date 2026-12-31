// Does the TV look still fit the AIOStreams app? The look (worker/tv.css) is rules aimed at the app's own hooks: data-ui, data-name and
// data-page values, its other data-* attributes, its UI-<Component>__<part> classes, the few utility classes named, and the app's CSS
// variables. When a release renames or drops one, the rules that aim at it quietly stop matching. This lists each hook the sheet uses
// and looks for it in a release's source, read as text and never run: the web app (packages/web) and the UI kit it is built from
// (packages/ui, where the UI-* classes are made). A few hooks come from libraries the app bundles (the message stack's, Radix's
// data-state); those count as there while a package.json still lists the library.
//   node scripts/tv-look-check.mjs <release folder> [--sheet worker/tv.css] [--tag v2.39.4] [--issue <folder>]
// It prints what it found. With --issue and something missing it writes title.txt and body.md there, for the daily workflow
// (.github/workflows/tv-look-check.yml) to open an issue with. Exits 0 either way; 2 on bad input.
import {existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// Hooks from libraries: present while a package.json in the release lists the library.
const LIBRARY = [
  [/^data-sonner-/, 'sonner'], [/^--offset-(top|bottom|left|right)$/, 'sonner'],
  [/^data-state$/, '@radix-ui/'],
];
// The sheet's own variables start with --tv-; every other variable it sets or reads is the app's.
const OWN_VAR = /^--tv-/;
// Where in a release the app's source is, and which files are text worth reading.
const PLACES = ['packages/web', 'packages/ui'], TEXT = /\.(tsx?|jsx?|mjs|css|html|json)$/;

/* The sheet as rules: each with its selector, the line the selector starts on, its declarations, and the comment that explains it: the
   one just above, which goes on explaining the rules under it up to a blank line or the end of its block. A section's header names
   only the section. */
export function rules(sheet) {
  const out = [];
  let at = 0, line = 1, prelude = '', preludeLine = 0, note = '', section = '';
  const outer = []; // The notes outside each at-rule block we are in.
  const advance = to => {for (; at < to; at++) if (sheet[at] === '\n') line++;};
  while (at < sheet.length) {
    if (sheet.startsWith('/*', at)) {
      const end = sheet.indexOf('*/', at + 2), text = sheet.slice(at + 2, end < 0 ? sheet.length : end).replace(/\s+/g, ' ').trim();
      const header = /^-{3,}\s*(.*?)\s*-{3,}$/.exec(text);
      // The file's opening comment is about the whole sheet, so it explains no one rule.
      if (header) {section = header[1]; note = '';} else if (!prelude.trim() && sheet.slice(0, at).trim()) note = text;
      if (!prelude.trim()) prelude = '';
      advance(end < 0 ? sheet.length : end + 2);
      continue;
    }
    const char = sheet[at];
    if (char === '{') {
      const head = prelude.trim();
      prelude = '';
      if (head.startsWith('@')) {outer.push(note); advance(at + 1); continue;} // An at-rule's block holds rules of its own.
      let depth = 1, end = at + 1;
      for (; end < sheet.length && depth; end++) if (sheet[end] === '{') depth++; else if (sheet[end] === '}') depth--;
      out.push({selector: head.replace(/\s+/g, ' '), line: preludeLine, body: sheet.slice(at + 1, end - 1), note, section});
      advance(end);
      continue;
    }
    if (char === '}') {prelude = ''; note = outer.pop() ?? ''; advance(at + 1); continue;}
    if (!prelude.trim() && /\S/.test(char)) preludeLine = line;
    if (char === '\n' && !prelude.trim() && prelude.includes('\n')) note = ''; // A blank line ends what the comment above explains.
    prelude += char;
    advance(at + 1);
  }
  return out;
}

// What a rule does, in the sheet's own words.
const said = rule => rule.note || (rule.section ? `Part of the look’s ${rule.section.toLowerCase()}.` : 'A rule with no comment.');

/* Every hook the sheet relies on, each with the rules that use it: their line, selector and what they do. */
export function hooks(sheet) {
  const found = new Map(), add = (hook, rule, note = said(rule)) => {const list = found.get(hook) ?? found.set(hook, []).get(hook); if (!list.some(use => use.line === rule.line)) list.push({line: rule.line, selector: rule.selector, note});};
  const ruleList = rules(sheet), defined = new Set(), read = new Set();
  for (const rule of ruleList) {
    const selector = rule.selector.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, quoted => quoted.replace(/\./g, ' '));
    for (const [, name, , value] of rule.selector.matchAll(/\[(data-[\w-]+)\s*(?:[~|^$*]?=\s*(["']?)([^"'\]]*)\2\s*)?\]/g)) {
      if (['data-ui', 'data-name', 'data-page'].includes(name) && value) add(`${name}="${value}"`, rule);
      else add(name, rule);
    }
    for (const [, name] of selector.replace(/\[[^\]]*\]/g, ' ').matchAll(/\.(-?[A-Za-z_][\w-]*)/g)) add(`.${name}`, rule);
    // A variable it sets is explained by the comment just above the line, when there is one.
    for (const [, comment, name] of rule.body.matchAll(/(?:\/\*([\s\S]*?)\*\/\s*)?(--[\w-]+)\s*:/g)) {defined.add(name); if (!OWN_VAR.test(name)) add(name, rule, comment ? comment.replace(/\s+/g, ' ').trim() : undefined);}
    for (const [, name] of rule.body.matchAll(/var\(\s*(--[\w-]+)/g)) {read.add(name); if (!OWN_VAR.test(name)) add(name, rule);}
  }
  // A variable it reads and never sets, whatever its name, is the app's too.
  for (const name of read) if (!defined.has(name)) for (const rule of ruleList) if (new RegExp(`var\\(\\s*${name}(?![\\w-])`).test(rule.body)) add(name, rule);
  return found;
}

function walk(path) {
  if (!existsSync(path)) return [];
  if (!statSync(path).isDirectory()) return TEXT.test(path) ? [path] : [];
  return readdirSync(path).flatMap(name => name === 'node_modules' || name.startsWith('.') ? [] : walk(join(path, name)));
}

/* The app's source in a release folder, as one text, and the libraries its package.json files list. */
export function source(release) {
  const files = PLACES.flatMap(place => walk(join(release, place)));
  const libraries = files.filter(file => file.endsWith('package.json')).flatMap(file => {
    try {const pkg = JSON.parse(readFileSync(file, 'utf8')); return Object.keys({...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies});} catch {return [];}
  });
  return {files: files.length, text: files.map(file => readFileSync(file, 'utf8')).join('\n'), libraries};
}

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const camel = name => name.replace(/^data-/, '').replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

/* Whether a hook is in the app's source: a value as a string or a selector's value, a class or variable as a whole word, an attribute
   as itself or as its dataset name. */
export function present(hook, app) {
  const library = LIBRARY.find(([pattern]) => pattern.test(hook.replace(/=.*/, '')));
  if (library) return app.libraries.some(name => name === library[1] || (library[1].endsWith('/') && name.startsWith(library[1])));
  const value = /^data-[\w-]+="(.*)"$/.exec(hook);
  if (value) return new RegExp(`['"\`=]${escape(value[1])}['"\`\\]]`).test(app.text);
  const word = hook.startsWith('.') ? hook.slice(1) : hook;
  if (new RegExp(`(?<![\\w-])${escape(word)}(?![\\w-])`).test(app.text)) return true;
  return hook.startsWith('data-') && new RegExp(`dataset(?:\\.${camel(hook)}\\b|\\[['"]${camel(hook)}['"]\\])`).test(app.text);
}

/* What the sheet would lose under this release: each missing hook with the rules that use it, and whether most rules do. */
export function check(sheet, app) {
  const total = rules(sheet).length;
  return [...hooks(sheet)].filter(([hook]) => !present(hook, app)).map(([hook, used]) => ({hook, used, everywhere: used.length > total / 2}));
}

/* The issue for a release that lost parts of the look. Kept under GitHub's 65,536 characters: hooks past that are named only. */
export function issue(missing, tag, sheetPath = 'worker/tv.css') {
  const title = `AIOStreams ${tag}: the TV look lost ${missing.length} part(s)`;
  const head = `AIOStreams ${tag} no longer has ${missing.length === 1 ? 'one hook' : `${missing.length} hooks`} that the TV look (\`${sheetPath}\`) aims at. The rules below stop matching on TVs until the sheet follows the change.\n\n`;
  const foot = 'Found by the daily TV look check (`scripts/tv-look-check.mjs`). Search the release’s `packages/web/src` and `packages/ui` for what replaced each hook, update the sheet, and close this.\n';
  const sections = missing.map(({hook, used, everywhere}) => {
    const lines = [`### \`${hook}\``, ''];
    if (everywhere) lines.push(`On a TV, people lose the whole look: ${used.length} of its rules start with it.`, '');
    // A hook many rules use would list them all: the first few say enough, the rest by line.
    for (const use of used.slice(0, 6)) lines.push(`- Line ${use.line}: \`${use.selector.length > 160 ? `${use.selector.slice(0, 157)}...` : use.selector}\`  `, `  On a TV, people lose this: ${use.note}`);
    if (used.length > 6) lines.push(`- And ${used.length - 6} more rule(s), at lines ${used.slice(6).map(use => use.line).join(', ')}.`);
    return `${lines.join('\n')}\n\n`;
  });
  let body = head, shown = 0;
  for (const section of sections) {if (body.length + section.length + foot.length > 60000) break; body += section; shown++;}
  if (shown < missing.length) body += `And ${missing.length - shown} more: ${missing.slice(shown).map(({hook}) => `\`${hook}\``).join(', ')}.\n\n`;
  return {title, body: body + foot};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), option = name => {const at = args.indexOf(name); return at < 0 ? undefined : args.splice(at, 2)[1];};
  const here = join(fileURLToPath(new URL('.', import.meta.url)), '..');
  const sheetPath = option('--sheet') ?? join(here, 'worker', 'tv.css'), tag = option('--tag') ?? 'release', out = option('--issue'), [release] = args;
  const wrong = !release ? 'no release folder given' : !existsSync(join(release, 'packages', 'web', 'src')) ? `${release} holds no packages/web/src`
    : !existsSync(sheetPath) ? `${sheetPath} is not there` : '';
  if (wrong) {
    console.error(`${wrong}.\nUsage: node scripts/tv-look-check.mjs <release folder> [--sheet worker/tv.css] [--tag <tag>] [--issue <folder>]`);
    process.exit(2);
  }
  const sheet = readFileSync(sheetPath, 'utf8'), app = source(release), all = hooks(sheet), missing = check(sheet, app);
  console.log(`${sheetPath}: ${all.size} hooks in ${rules(sheet).length} rules; looked in ${app.files} files of ${tag}.`);
  for (const {hook, used} of missing) console.log(`missing ${hook}: line ${used.map(use => use.line).join(', ')}`);
  console.log(missing.length ? `${missing.length} missing.` : 'All found.');
  if (out && missing.length) {
    const {title, body} = issue(missing, tag);
    mkdirSync(out, {recursive: true}); writeFileSync(join(out, 'title.txt'), title); writeFileSync(join(out, 'body.md'), body);
  }
}
