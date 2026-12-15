// The learned-behaviour corpus (docs/dev/learned.md), checked offline: every `learned:<id>` cited in the code, the tests or the docs is an
// entry there, and every path an entry's Code line names exists. So a citation never dangles and an entry never points at code that
// moved. Run alone (`node tests/learned.mjs`) or from the api part (tests/api.test.mjs). Reads files only.
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

// Where citations are looked for: these folders, and the Markdown files at the top.
const FOLDERS = ['worker', 'src', 'docs', 'tests', 'scripts'], TEXT = /\.(ts|tsx|mjs|js|md|css|sh)$/;
// An id: L- for something learned, D- for a decision; then the area and its number (L-DL-04, D-DL-A).
const ID = '[LD]-[A-Z]{2}-[0-9A-Z]{1,3}', CITED = new RegExp(`learned:(${ID})\\b`, 'g'), ENTRY = new RegExp(`^### (${ID}) `, 'gm');

function files(root, dir) {
  const at = join(root, dir);
  if (!existsSync(at)) return [];
  return readdirSync(at).flatMap(name => {
    const path = join(at, name);
    if (name === 'node_modules' || name.startsWith('.')) return [];
    return statSync(path).isDirectory() ? files(root, relative(root, path)) : TEXT.test(name) ? [path] : [];
  });
}

/* What is wrong with the corpus under `root`, one line each; none when it holds. */
export function check(root) {
  const ledger = join(root, 'docs', 'dev', 'learned.md');
  if (!existsSync(ledger)) return ['docs/dev/learned.md is missing'];
  const text = readFileSync(ledger, 'utf8'), problems = [], ids = new Set();
  // Each entry once, and each path its Code line names (in backticks) there.
  for (const [, id] of text.matchAll(ENTRY)) {if (ids.has(id)) problems.push(`docs/dev/learned.md: ${id} is there twice`); ids.add(id);}
  for (const block of text.split(/^(?=### )/m).filter(part => part.startsWith('### '))) {
    const id = block.slice(4).split(' ')[0], code = /^- Code: (.*)$/m.exec(block)?.[1] ?? '';
    for (const [, path] of code.matchAll(/`([\w./-]+\.(?:ts|tsx|mjs|md|sql|json|sh))`/g)) if (!existsSync(join(root, path))) problems.push(`docs/dev/learned.md: ${id} names ${path}, which is not there`);
    // What it supersedes or is superseded by is an entry too.
    for (const [, other] of (/^- (?:Supersedes|Superseded by): (.*)$/m.exec(block)?.[1] ?? '').matchAll(new RegExp(`(${ID})`, 'g'))) if (!text.includes(`### ${other} `)) problems.push(`docs/dev/learned.md: ${id} points at ${other}, which has no entry`);
  }
  const top = readdirSync(root).filter(name => name.endsWith('.md')).map(name => join(root, name));
  for (const path of [...top, ...FOLDERS.flatMap(dir => files(root, dir))]) {
    const lines = readFileSync(path, 'utf8').split('\n');
    lines.forEach((line, n) => {for (const [, id] of line.matchAll(CITED)) if (!ids.has(id)) problems.push(`${relative(root, path)}:${n + 1} cites learned:${id}, which docs/dev/learned.md has no entry for`);});
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = check(join(fileURLToPath(new URL('.', import.meta.url)), '..'));
  for (const line of problems) console.error(line);
  process.exit(problems.length ? 1 : 0);
}
