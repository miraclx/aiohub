// Brings in one released version of the TV look from aio-tv (github.com/miraclx/aio-tv) as worker/tv.css, the hub's pinned copy
// (learned:D-TV-3). The copy is aio-tv's tv.css as that tag has it, under one first line naming the version, which worker/tvlook.ts
// reads for the tag the sheet goes out with. Nothing else writes worker/tv.css: a change to the look is made in aio-tv, released
// there, and pulled here.
//   npm run tv:pull v1.0.0
// Then run the tests and ship. It reads raw.githubusercontent.com, so it works only for a tag pushed to aio-tv. Exits 0 when it wrote
// the copy, 1 when the fetch failed or the file is no TV look, 2 on a bad tag.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// A release tag: v, then major.minor.patch, then an optional pre-release or build part.
export const TAG = /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
export const source = tag => `https://raw.githubusercontent.com/miraclx/aio-tv/${tag}/tv.css`;

// The first line, which says which version the copy is (worker/tvlook.ts, VERSION, reads it).
export const header = tag => `/* aio-tv ${tag}: tv.css from github.com/miraclx/aio-tv, pinned. Changed only by scripts/tv-pull.mjs (npm run tv:pull <tag>). */\n`;

/* The pinned copy of a version's sheet, or why that text is no TV look: a sheet's rules all start with the app's TV root, so one
   without it, or a page in its place, is refused. */
export function pinned(tag, css) {
  if (!TAG.test(tag)) return {error: `${tag} is no release tag (v1.2.3)`};
  const text = css.replace(/^\uFEFF/, '');
  if (/^\s*</.test(text) || !text.includes('html[data-tv]')) return {error: `${source(tag)} holds no TV look`};
  return {text: header(tag) + text.trimEnd() + '\n'};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [tag] = process.argv.slice(2), out = fileURLToPath(new URL('../worker/tv.css', import.meta.url));
  if (!tag || !TAG.test(tag)) {console.error(`${tag ? `${tag} is no release tag` : 'No tag given'}.\nUsage: npm run tv:pull <tag>, as v1.0.0`); process.exit(2);}
  const answer = await fetch(source(tag)).catch(error => ({ok: false, status: error.message}));
  if (!answer.ok) {console.error(`${source(tag)}: ${answer.status}. Is ${tag} pushed to aio-tv?`); process.exit(1);}
  const made = pinned(tag, await answer.text());
  if (made.error) {console.error(made.error); process.exit(1);}
  const before = /^\/\*\s*aio-tv (\S+):/.exec(readFileSync(out, 'utf8'))?.[1] ?? 'none';
  writeFileSync(out, made.text);
  console.log(`worker/tv.css: aio-tv ${tag} (was ${before}), ${made.text.length} characters. Run the tests, then ship.`);
}
