// Brings in one released version of the sleeve from aio-sleeve (github.com/miraclx/aio-sleeve), three files from one tag, so they
// can't part (learned:D-TV-3, D-TV-7):
//   worker/sleeve-settings.json   its settings.json: what any sleeve may set, in the app's own words (the map)
//   worker/sleeve.json            its sleeve.json: AIO Sleeve's name, version, sheet and settings
//   worker/sleeve.css             the sheet that file names, under one first line naming the version, which worker/sleeve.ts reads
//                                 for the tag the sheet goes out with
// Nothing else writes the three: a change to the sleeve is made in aio-sleeve, released there, and pulled here.
//   npm run sleeve:pull v1.1.0
//   npm run sleeve:pull v1.1.0-rc.1 -- --from ../aio-sleeve     (a version to try first, from a working copy: learned:D-TV-5)
// Then run the tests and ship. Without --from it reads raw.githubusercontent.com, so it works only for a tag pushed to aio-sleeve.
// Refused, with nothing written: a tag with no sleeve.json or no settings.json; a map the hub's reading refuses (worker/sleevefile.ts:
// a setting with no place, name or kind, or one that is never a sleeve's to set); a sleeve.json whose version is another's than the
// tag's, that the hub's reading refuses (the same reading a manager's address gets, against that tag's map), or that sets anything
// off the map; a sheet that is no sleeve. Exits 0 when it wrote all three, 1 when a fetch failed or something was refused, 2 on a
// bad tag.
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// A release tag: v, then major.minor.patch, then an optional pre-release or build part.
export const TAG = /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;
export const source = (tag, path = 'sleeve.json') => `https://raw.githubusercontent.com/miraclx/aio-sleeve/${tag}/${path}`;

// The sheet's first line, which says which version the copy is (worker/sleeve.ts, VERSION, reads it).
export const header = (tag, sheet = 'sleeve.css') => `/* aio-sleeve ${tag}: ${sheet} from github.com/miraclx/aio-sleeve, pinned. Changed only by scripts/sleeve-pull.mjs (npm run sleeve:pull <tag>). */\n`;

/* The hub's one reading of a sleeve.json (worker/sleevefile.ts), as the Worker has it: the file's types stripped, nothing else. */
export async function reading() {
  const esbuild = await import('esbuild'), path = fileURLToPath(new URL('../worker/sleevefile.ts', import.meta.url));
  const {code} = await esbuild.transform(readFileSync(path, 'utf8'), {loader: 'ts', format: 'esm'});
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

/* The pinned copy of a version's sheet, or why that text is no sleeve: a sheet's rules all start with the app's TV root, so one
   without it, or a page in its place, is refused. */
export function pinned(tag, css, sheet = 'sleeve.css') {
  if (!TAG.test(tag)) return {error: `${tag} is no release tag (v1.2.3)`};
  const text = css.replace(/^\uFEFF/, '');
  if (/^\s*</.test(text) || !text.includes('html[data-tv]')) return {error: `${source(tag, sheet)} holds no sleeve`};
  return {text: header(tag, sheet) + text.trimEnd() + '\n'};
}

/* The pinned copy of a version's settings.json, the map, as it came (one line end at its end), with what it says, or why the hub's
   reading refuses it. `read`: the hub's reading (reading(), above). */
export function pinnedMap(tag, json, read) {
  if (!TAG.test(tag)) return {error: `${tag} is no release tag (v1.2.3)`};
  const map = read.sleeveMap(json);
  if (map.error) return {error: map.error};
  return {text: json.replace(/^\uFEFF/, '').trimEnd() + '\n', map: map.settings};
}

/* The pinned copy of a version's sleeve.json, as it came (one line end at its end), with what it says, or why it is refused: not a
   sleeve's file, a version that is another's than the tag's (v1.1.0 and v1.1.0-rc.2 both hold "1.1.0"), or a setting off that
   version's map (`map`: pinnedMap's). `read`: the hub's reading. */
export function pinnedFile(tag, json, read, map) {
  if (!TAG.test(tag)) return {error: `${tag} is no release tag (v1.2.3)`};
  const file = read.sleeveFile(json, map);
  if (file.error) return {error: `sleeve.json: ${file.error}`};
  const version = /^v(\d+\.\d+\.\d+)/.exec(tag)[1];
  if (file.version !== version) return {error: `sleeve.json says version ${file.version}, and the tag is ${tag}`};
  if (file.left.length) return {error: `sleeve.json sets what a sleeve can’t: ${file.left.join(', ')}`};
  return {text: json.replace(/^\uFEFF/, '').trimEnd() + '\n', file};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), at = args.indexOf('--from'), from = at < 0 ? '' : args.splice(at, 2)[1], [tag] = args;
  const out = name => fileURLToPath(new URL(`../worker/${name}`, import.meta.url)), stop = (line, code = 1) => {console.error(line); process.exit(code);};
  if (!tag || !TAG.test(tag) || (at >= 0 && !from)) stop(`${!tag ? 'No tag given' : !TAG.test(tag) ? `${tag} is no release tag` : '--from takes a folder'}.\nUsage: npm run sleeve:pull <tag> [-- --from <a working copy of aio-sleeve>], as v1.1.0`, 2);
  // One file of the version: from the working copy, or from the tag.
  const take = async path => {
    if (from) {try {return readFileSync(join(from, path), 'utf8');} catch {return stop(`${join(from, path)} is not there.`);}}
    const answer = await fetch(source(tag, path)).catch(error => ({ok: false, status: error.message}));
    if (!answer.ok) stop(`${source(tag, path)}: ${answer.status}. ${path.endsWith('.json') ? `Is ${tag} pushed to aio-sleeve? A version before 1.1.0 has no sleeve.json or settings.json, and is not pinned.` : ''}`);
    return answer.text();
  };
  const read = await reading(), map = pinnedMap(tag, await take('settings.json'), read);
  if (map.error) stop(map.error);
  const kept = pinnedFile(tag, await take('sleeve.json'), read, map.map);
  if (kept.error) stop(kept.error);
  const made = pinned(tag, await take(kept.file.sheet), kept.file.sheet);
  if (made.error) stop(made.error);
  const before = /^\/\*\s*aio-sleeve (\S+):/.exec(readFileSync(out('sleeve.css'), 'utf8'))?.[1] ?? 'none';
  writeFileSync(out('sleeve-settings.json'), map.text); writeFileSync(out('sleeve.json'), kept.text); writeFileSync(out('sleeve.css'), made.text);
  console.log(`worker/sleeve.css, worker/sleeve.json and worker/sleeve-settings.json: aio-sleeve ${tag} (was ${before}), ${made.text.length} characters, ${Object.keys(kept.file.settings).length} settings of the ${Object.keys(map.map).length} a sleeve may set. Run the tests, then ship.`);
}
