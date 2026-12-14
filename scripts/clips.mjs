// The gate's clips (public/gate.mp4, limit.mp4, together.mp4: what a title plays while the gate holds it; worker/front.ts, gateFor),
// made from worker/clips.json, which holds each clip's two lines, its length and the one design all three share. The Worker reads
// its words from the same file, so a version's name and its clip say the same.
//
// Usage: node scripts/clips.mjs [chrome path]   (default: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome)
// One-time setup: Google Chrome; Helvetica Neue, which macOS ships (the script stops if Chrome drew with any other font, as it does
// silently when a font is missing); ffmpeg and ffprobe on PATH, built with libx264 (brew install ffmpeg; no drawtext needed); and
// npm install, for playwright-core.
//
// For each clip: one frame drawn by Chrome (the hub's dark theme, its icon from public/favicon.svg, the first line bold, the second
// quieter), then one ffmpeg line, the same for all three: H.264 Main 3.1, yuv420p, 25 fps, a key frame every 2 s, CRF 26 under a
// 400k VBV, and a silent stereo AAC track (apps may expect audio). Nothing else goes in the file: no tags or names (-map_metadata -1,
// bitexact) and no x264 settings note (its SEI is taken out), so a file says nothing but what is drawn. Single-threaded and bitexact,
// two runs with the same ffmpeg and Chrome give the same bytes; another version may not, so the test checks the files kept here, not
// that they can be made again byte for byte. Each clip's entry gets `made` (a hash of its words, its length, the design and the
// icon), its file's size and sha256, and ffprobe's bit rates (the version the Worker offers says them). The test (check, below; run
// from tests/api.test.mjs) fails when the words or the design changed since the clips were made, or a file is not the one made:
// change clips.json (bump design.version for a change to the drawing below), then run this.
import {readFileSync, writeFileSync, mkdtempSync, rmSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), MANIFEST = join(ROOT, 'worker', 'clips.json');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

/* What a clip was made from, as one hash: its words and length, the design, and the icon drawn. */
export function made(design, clip, icon) {
  return sha256(JSON.stringify({design, lines: clip.lines, seconds: clip.seconds, icon: sha256(icon)}));
}

/* What is wrong with the clips under `root`, one line each; none when each file is the one made from the words clips.json holds. */
export function check(root) {
  const {design, clips} = JSON.parse(readFileSync(join(root, 'worker', 'clips.json'), 'utf8')), icon = readFileSync(join(root, 'public', 'favicon.svg'));
  const problems = [], again = 'run node scripts/clips.mjs';
  for (const [name, clip] of Object.entries(clips)) {
    // Nothing a person's device is given says what stopped it (owner, 14 Dec): not the file's name, nor its words.
    if (/paus|manag/i.test(`${name} ${clip.lines.join(' ')}`)) problems.push(`worker/clips.json: ${name} names a pause or a manager`);
    if (clip.made !== made(design, clip, icon)) problems.push(`worker/clips.json: ${name}'s words, length or design changed since its clip was made: ${again}`);
    let file;
    try {file = readFileSync(join(root, 'public', `${name}.mp4`));} catch {problems.push(`public/${name}.mp4 is missing: ${again}`); continue;}
    if (sha256(file) !== clip.sha256 || file.length !== clip.bytes) problems.push(`public/${name}.mp4 is not the clip worker/clips.json says was made: ${again}`);
    if (/paus|manag|lavf|x264/i.test(file.toString('latin1'))) problems.push(`public/${name}.mp4 carries a name or a note: ${again}`);
  }
  for (const file of readdirSync(join(root, 'public')).filter(file => file.endsWith('.mp4'))) if (!clips[file.slice(0, -4)]) problems.push(`public/${file} is not in worker/clips.json`);
  return problems;
}

const esc = text => text.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]);
const page = (design, lines, icon) => {
  const {width, height, font, background, headline: a, next: b} = design;
  return `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}
body{background:${background};font-family:'${font}';display:flex;align-items:center;justify-content:center;text-align:center}
main{max-width:960px}.icon svg{width:${design.icon}px;height:${design.icon}px;display:block;margin:0 auto 40px}
h1{font-weight:${a.weight};font-size:${a.size}px;line-height:${a.lineHeight};color:${a.color};margin:0 0 22px;text-wrap:balance}
p{font-weight:${b.weight};font-size:${b.size}px;line-height:${b.lineHeight};color:${b.color};margin:0}
</style><main><div class="icon">${icon}</div><h1 id="a">${esc(lines[0])}</h1><p id="b">${esc(lines[1])}</p></main>`;
};
// The one encoding, for every clip: `png` held for `seconds`, with silence.
const encode = (design, png, seconds, mp4) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-framerate', String(design.fps), '-i', png,
  '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000', '-t', String(seconds), '-map', '0:v', '-map', '1:a',
  '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'stillimage', '-profile:v', 'main', '-level', '3.1', '-pix_fmt', 'yuv420p', '-r', String(design.fps),
  '-g', String(design.fps * 2), '-keyint_min', String(design.fps * 2), '-sc_threshold', '0', '-crf', '26', '-maxrate', '400k', '-bufsize', '800k', '-threads', '1',
  '-bsf:v', 'filter_units=remove_types=6', '-c:a', 'aac', '-b:a', '48k', '-ac', '2', '-ar', '48000',
  '-map_metadata', '-1', '-map_chapters', '-1', '-metadata:s:v', 'encoder=', '-metadata:s:a', 'encoder=', '-movflags', '+faststart', '-fflags', '+bitexact', '-flags:v', '+bitexact', '-flags:a', '+bitexact', mp4]);

async function main(chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome') {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')), {design, clips} = manifest, icon = readFileSync(join(ROOT, 'public', 'favicon.svg'));
  const {chromium} = await import('playwright-core'), work = mkdtempSync(join(tmpdir(), 'aiohub-clips-'));
  const browser = await chromium.launch({executablePath: chrome});
  try {
    const tab = await browser.newPage({viewport: {width: design.width, height: design.height}, deviceScaleFactor: 1});
    const cdp = await tab.context().newCDPSession(tab);
    for (const [name, clip] of Object.entries(clips)) {
      await tab.setContent(page(design, clip.lines, icon.toString('utf8'))); await tab.evaluate(() => document.fonts.ready);
      // The font Chrome drew each line with, not the one asked for: a missing face falls back without a word (Times, or a synthetic bold).
      await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
      const {root} = await cdp.send('DOM.getDocument');
      for (const [selector, face] of [['#a', design.headline.face], ['#b', design.next.face]]) {
        const {nodeId} = await cdp.send('DOM.querySelector', {nodeId: root.nodeId, selector});
        const {fonts} = await cdp.send('CSS.getPlatformFontsForNode', {nodeId});
        if (!fonts.length || fonts.some(one => one.familyName !== design.font || one.postScriptName !== face))
          throw new Error(`${name} ${selector}: drawn in ${fonts.map(one => `${one.familyName} (${one.postScriptName})`).join(', ')}, not ${face}`);
      }
      const png = join(work, `${name}.png`), mp4 = join(ROOT, 'public', `${name}.mp4`);
      await tab.screenshot({path: png});
      encode(design, png, clip.seconds, mp4);
      const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=size,bit_rate:stream=codec_type,bit_rate', '-of', 'json', mp4]));
      const rate = type => Number(probe.streams.find(stream => stream.codec_type === type).bit_rate), file = readFileSync(mp4);
      clips[name] = {lines: clip.lines, seconds: clip.seconds, made: made(design, clip, icon), bytes: file.length, sha256: sha256(file),
        video: rate('video'), audio: rate('audio'), whole: Number(probe.format.bit_rate)};
    }
    manifest.tools = `${execFileSync('ffmpeg', ['-version']).toString().split('\n')[0].split(' Copyright')[0]}, ${browser.version() ? `Chrome ${browser.version()}` : 'Chrome'}`;
  } finally {
    await browser.close(); rmSync(work, {recursive: true, force: true});
  }
  // One clip a line, the rest as it was.
  const {tools, ...rest} = manifest, design2 = JSON.stringify(rest.design, null, 2).replace(/\n/g, '\n  ');
  writeFileSync(MANIFEST, `{\n  "design": ${design2},\n  "tools": ${JSON.stringify(tools)},\n  "clips": {\n${Object.entries(clips).map(([name, clip]) => `    ${JSON.stringify(name)}: ${JSON.stringify(clip)}`).join(',\n')}\n  }\n}\n`);
  for (const [name, clip] of Object.entries(clips)) console.log(`public/${name}.mp4: ${clip.bytes} bytes, ${clip.seconds} s, ${clip.sha256.slice(0, 12)}`);
  const problems = check(ROOT);
  if (problems.length) throw new Error(problems.join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
