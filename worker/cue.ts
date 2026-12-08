/* SubSource's add-on's own cue, taken out of its subtitle files (learned:D-SS-1). Its add-on server (subsource.strem.top, "SubSource
   Subtitles", closed source) starts each file with a cue of its own: its name and version and its latest supporter's note ("• SubSource
   Subtitles v1.4.2 •", "David Sols ($250) – 17 days ago", their message; seen 8 Dec). That is the add-on operator's, not the
   translator's work; the hub presents, it does not hand files on, so the cue is taken out and every line of the translator's is kept.
   Where: an app fetches a subtitle file of a subtitle source by the address AIOMetadata gave it in PlaybackInfo, a relative
   /Videos/<id>/<version>/Subtitles/<index>/<start>/Stream.<format>, so from the hub, which passes it to AIOMetadata; AIOMetadata
   fetches the add-on's file, converts it to the format asked (SRT, WebVTT, ASS or Jellyfin's JSON) and answers (4.2.3,
   jellyfin/index.ts: attachExternalSubtitles, subtitleHandler; jellyfin/subtitles.ts: subtitleBody, convertSubtitle). front.ts hands
   the answer here on its way back. Nothing is asked of anyone more and nothing kept.
   Which cues: only among the file's first CUE_FIRST, only when one of them says the add-on's name with "Subtitles v<version>" (SIGN):
   that one, any of them carrying a supporter's note as its configure page writes one (NOTE: an amount in brackets, a dash, a time "ago"),
   and any timed exactly as the named one (the same block, split). The exact shape of the file was not seen (the add-on needs a key to
   answer and its source is not public); these match the parts the owner saw. Anything else, a file without the name in its first
   cues, one not in UTF-8, or one that would be left with no cue at all, is passed on byte for byte. A cue's numbering is left as it was (players read
   the time, not the number). Nothing of a file is logged or kept. */
const SIGN = /SubSource\s+Subtitles\s+v\d+(?:\.\d+){0,3}\b/i;
const NOTE = /\(\s*\D{0,4}\s?\d[\d.,]*\s?\D{0,4}\)\s*[-–—]\s*(?:a few seconds|an? (?:minute|hour|day|month|year)|\d+ (?:seconds|minutes|hours|days|months|years)) ago\b/i;
export const CUE_FIRST = 3;
// Looked for only in a file's first HEAD bytes; the rest of the file is never read.
const HEAD = 65_536;
interface Cue {from: number; to: number; time: string; text: string}
// What a cue says, its styling taken off: HTML-like tags (<i>), ASS overrides ({\an8}) and ASS line breaks.
const plain = (text: string) => text.replace(/<[^>]*>|\{[^}]*\}/g, '').replace(/\\[Nnh]/g, ' ');
// The two times of a timing line, as written.
const timing = (line: string) => {const got = /^\s*(\S+)\s*-->\s*(\S+)/.exec(line); return got ? `${got[1]} ${got[2]}` : line.trim();};
// Lines with where they start and end (their line break included).
function* lines(text: string, from: number) {
  const each = /([^\r\n]*)(\r\n|\r|\n|$)/y;
  for (let at = from; at < text.length;) {each.lastIndex = at; const got = each.exec(text)!; const end = at + got[0].length; yield {at, end, line: got[1]}; if (end === at) return; at = end;}
}
// SRT and WebVTT: blocks parted by blank lines; a cue is a block with a timing line, its text the lines after it, and it runs to the
// next block (its blank lines with it). WebVTT's header, NOTE, STYLE and REGION blocks are not cues.
function textCues(text: string, from: number, most: number): Cue[] {
  const blocks: {from: number; lines: string[]}[] = [];
  let open = false;
  for (const {at, line} of lines(text, from)) {
    if (!line.trim()) {open = false; continue;}
    if (!open) {if (blocks.filter(block => block.lines.some(one => one.includes('-->'))).length > most) break; blocks.push({from: at, lines: []}); open = true;}
    blocks[blocks.length - 1].lines.push(line);
  }
  const cues: Cue[] = [];
  blocks.forEach((block, n) => {
    const arrow = block.lines.findIndex(one => one.includes('-->'));
    if (arrow < 0 || /^(WEBVTT|NOTE|STYLE|REGION)\b/.test(block.lines[0])) return;
    cues.push({from: block.from, to: blocks[n + 1]?.from ?? text.length, time: timing(block.lines[arrow]), text: block.lines.slice(arrow + 1).join('\n')});
  });
  return cues.slice(0, most + 1);
}
// ASS and SSA: each Dialogue line a cue (its line break with it), its text from the field the Format line names (else the tenth).
function assCues(text: string, from: number, most: number): Cue[] {
  const cues: Cue[] = [];
  let field = 9;
  for (const {at, end, line} of lines(text, from)) {
    const format = /^\s*Format:\s*(.*)$/i.exec(line);
    if (format) {const found = format[1].split(',').map(one => one.trim().toLowerCase()).indexOf('text'); if (found >= 0) field = found; continue;}
    const dialogue = /^\s*Dialogue:\s*(.*)$/i.exec(line);
    if (!dialogue) continue;
    const parts = dialogue[1].split(',');
    if (parts.length <= field) continue;
    cues.push({from: at, to: end, time: `${parts[1].trim()} ${parts[2].trim()}`, text: parts.slice(field).join(',')});
    if (cues.length > most) break;
  }
  return cues;
}
// Which of the first cues are the add-on's (above): none unless one says its name; none when nothing would be left.
function theirs<T extends {time: string; text: string}>(cues: T[]): T[] {
  const first = cues.slice(0, CUE_FIRST), named = first.filter(cue => SIGN.test(plain(cue.text)));
  if (!named.length) return [];
  const out = first.filter(cue => named.includes(cue) || NOTE.test(plain(cue.text)) || named.some(one => one.time === cue.time));
  return out.length === cues.length ? [] : out;
}
/* A subtitle file as an app fetched it, without the add-on's cue; null when it is not there (pass the file on as it came). */
export function uncued(bytes: ArrayBuffer): Uint8Array | null {
  // (Read strictly: a byte that is not UTF-8 would put the cuts below in the wrong place, so such a file is passed on as it came.)
  const all = new Uint8Array(bytes);
  let head: string; try {head = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(all.subarray(0, HEAD), {stream: all.byteLength > HEAD});} catch {return null;}
  if (!SIGN.test(head)) return null;
  const bom = head.startsWith('\uFEFF') ? 1 : 0, start = head.slice(bom, bom + 4096).trimStart();
  // Jellyfin's own JSON (Stream.js): read whole, as AIOMetadata wrote it (JSON.stringify), and written so again.
  if (start.startsWith('{')) {
    let answer: {TrackEvents?: {Text?: unknown; StartPositionTicks?: unknown; EndPositionTicks?: unknown}[]};
    try {answer = JSON.parse(new TextDecoder().decode(all));} catch {return null;}
    if (!Array.isArray(answer?.TrackEvents)) return null;
    const events = answer.TrackEvents.map(one => ({one, time: `${one?.StartPositionTicks} ${one?.EndPositionTicks}`, text: typeof one?.Text === 'string' ? one.Text : ''}));
    const gone = theirs(events.slice(0, CUE_FIRST + 1));
    return gone.length ? new TextEncoder().encode(JSON.stringify({...answer, TrackEvents: events.filter(event => !gone.includes(event)).map(event => event.one)})) : null;
  }
  const ass = /^\[Script Info\]/i.test(start) || /^\[V4\+? Styles\]/im.test(head);
  const gone = theirs(ass ? assCues(head, bom, CUE_FIRST) : textCues(head, bom, CUE_FIRST));
  if (!gone.length) return null;
  // Cut by bytes, so all but the cues taken out is the file's own, byte for byte.
  const encoder = new TextEncoder(), byteAt = (at: number) => encoder.encode(head.slice(0, at)).length, kept: Uint8Array[] = [];
  let at = 0;
  for (const cue of gone) {kept.push(all.subarray(at, byteAt(cue.from))); at = byteAt(cue.to);}
  kept.push(all.subarray(at));
  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let to = 0; for (const part of kept) {out.set(part, to); to += part.length;}
  return out;
}
