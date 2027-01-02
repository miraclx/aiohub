/* SubSource's add-on's own cue, taken out of its subtitle files (learned:D-SS-1). Its add-on server (subsource.strem.top, "SubSource
   Subtitles", closed source) starts each file with a cue of its own: its name and version and its latest supporter's note ("• SubSource
   Subtitles v1.4.2 •", "David Sols ($250) – 17 days ago", their message; seen 8 Dec). That is the add-on operator's, not the
   translator's work; the hub presents, it does not hand files on, so the cue is taken out and every line of the translator's is kept.
   Where: an app fetches a subtitle file of a subtitle source by the address AIOMetadata gave it in PlaybackInfo, a relative
   /Videos/<id>/<version>/Subtitles/<index>/<start>/Stream.<format>, so from the hub, which passes it to AIOMetadata; AIOMetadata
   fetches the add-on's file, converts it to the format asked (SRT, WebVTT, ASS or Jellyfin's JSON) and answers (4.2.3,
   jellyfin/index.ts: attachExternalSubtitles, subtitleHandler; jellyfin/subtitles.ts: subtitleBody, convertSubtitle). front.ts hands
   the answer here on its way back. Nothing is asked of anyone more and nothing kept.
   Which cues: any cue anywhere in the file that says the add-on's name with "Subtitles v<version>" (SIGN) — the add-on put one at the
   start when first seen (8 Dec), but v1.4.2 also drops one at the credits and a "keep this add-on running" one mid-file (owner saw both,
   20 Dec), each carrying the SIGN line, so the whole file is read, not only its head (learned:D-SS-1, amended 20 Dec 2026). With a SIGN cue
   present, also taken out: a cue timed exactly as a named one (the same block, split), and a cue right beside a named one carrying a
   supporter's note as its configure page writes one (NOTE: an amount in brackets, a dash, a time "ago"). The exact shape of the file was
   not seen (the add-on needs a key to answer and its source is not public); these match the parts the owner saw. Anything else, a file
   without the name at all, one not in UTF-8, or one that would be left with no cue at all, is passed on byte for byte. A cue's numbering is
   left as it was (players read the time, not the number). Nothing of a file is logged or kept. */
const SIGN = /SubSource\s+Subtitles\s+v\d+(?:\.\d+){0,3}\b/i;
const NOTE = /\(\s*\D{0,4}\s?\d[\d.,]*\s?\D{0,4}\)\s*[-–—]\s*(?:a few seconds|an? (?:minute|hour|day|month|year)|\d+ (?:seconds|minutes|hours|days|months|years)) ago\b/i;
// Every cue of the file is read: AIOMetadata sends at most 5 MB, and the add-on's cues are no longer only at the start.
const ALL = Number.MAX_SAFE_INTEGER;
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
// Which cues are the add-on's (above): none unless one anywhere says its name; a named one, a cue timed exactly as a named one (the same
// block, split), and a cue right beside a named one that carries a supporter's note; none when that would be the whole file.
function theirs<T extends {time: string; text: string}>(cues: T[]): T[] {
  const named = cues.filter(cue => SIGN.test(plain(cue.text)));
  if (!named.length) return [];
  const times = new Set(named.map(cue => cue.time)), nameIdx = cues.flatMap((cue, at) => named.includes(cue) ? [at] : []);
  const out = cues.filter((cue, at) => named.includes(cue) || times.has(cue.time) || (NOTE.test(plain(cue.text)) && nameIdx.some(near => Math.abs(near - at) <= 1)));
  return out.length === cues.length ? [] : out;
}
/* A subtitle file as an app fetched it, without the add-on's cue; null when it is not there (pass the file on as it came). */
export function uncued(bytes: ArrayBuffer): Uint8Array | null {
  // (Read strictly: a byte that is not UTF-8 would put the cuts below in the wrong place, so such a file is passed on as it came.)
  const all = new Uint8Array(bytes);
  let head: string; try {head = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(all);} catch {return null;}
  if (!SIGN.test(head)) return null;
  const bom = head.startsWith('\uFEFF') ? 1 : 0, start = head.slice(bom, bom + 4096).trimStart();
  // Jellyfin's own JSON (Stream.js): read whole, as AIOMetadata wrote it (JSON.stringify), and written so again.
  if (start.startsWith('{')) {
    let answer: {TrackEvents?: {Text?: unknown; StartPositionTicks?: unknown; EndPositionTicks?: unknown}[]};
    try {answer = JSON.parse(new TextDecoder().decode(all));} catch {return null;}
    if (!Array.isArray(answer?.TrackEvents)) return null;
    const events = answer.TrackEvents.map(one => ({one, time: `${one?.StartPositionTicks} ${one?.EndPositionTicks}`, text: typeof one?.Text === 'string' ? one.Text : ''}));
    const gone = theirs(events);
    return gone.length ? new TextEncoder().encode(JSON.stringify({...answer, TrackEvents: events.filter(event => !gone.includes(event)).map(event => event.one)})) : null;
  }
  const ass = /^\[Script Info\]/i.test(start) || /^\[V4\+? Styles\]/im.test(head);
  const gone = theirs(ass ? assCues(head, bom, ALL) : textCues(head, bom, ALL));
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

/* Vector drawings taken out of the subtitle files converted to plain text (learned:L-PL-08). An ASS sign is often drawn: a Dialogue
   event in drawing mode ({\p1} to {\p4}) whose text is a shape's commands and points ("m -217.5 -319.5 l -217.5 -319.5 l ..."), a box
   or a mask behind the sign's words. libass draws it; a plain-text format can't. AIOMetadata converts a subtitle source's ASS file when
   an app asks for it as SRT, WebVTT or Jellyfin's JSON (4.2.3, jellyfin/subtitles.ts: parseAssCues takes the {...} blocks out and keeps
   the rest, the drawing's commands with it), and Strand asks those as SRT or WebVTT: the app prints the commands over the picture. So,
   in every subtitle file passed on from AIOMetadata (front.ts, beside uncued):
   - SRT and WebVTT: a cue line that is only drawing commands is taken out, and a cue left with no line is taken out whole (its timing
     line and the blank lines after it);
   - Jellyfin's JSON: the same, by its events' Text;
   - ASS and SSA: passed on as they came. An app that asks for ASS draws the shapes as the release meant them.
   Drawing commands: m, n, l, b, s, p and c with their numbers; a line counts only when it starts with m and holds at least four numbers
   (a move and one point more), so no words are ever mistaken for one. Everything else is the file's own, byte for byte: a cue's
   numbering is left as it was (players read the time), and a line that mixes a drawing and words stays. A file not in UTF-8, or with
   no drawing, is passed on as it came (null). The whole file is read (AIOMetadata sends at most 5 MB). Nothing of a file is logged. */
const COMMAND = /^[mnlbspc]$/, NUMBER = /^-?\d+(?:\.\d+)?$/;
export function drawingOnly(text: string): boolean {
  const words = text.replace(/<[^>]*>/g, ' ').trim().split(/\s+/);
  return words[0] === 'm' && words.every(word => COMMAND.test(word) || NUMBER.test(word)) && words.filter(word => NUMBER.test(word)).length >= 4;
}
const lineBreak = /\r\n|\r|\n/;
function undrawnText(text: string): string | null {
  // ASS and SSA: the app draws them (above).
  if (/^\uFEFF?\s*\[Script Info\]/i.test(text) || /^\[V4\+? Styles\]/im.test(text)) return null;
  // SRT and WebVTT: blocks parted by blank lines; in a cue (a block with a timing line), the lines after its timing.
  let gone = false, out = '', block: {at: number; end: number; line: string}[] = [];
  const flush = (blank: string) => {
    if (!block.length) {out += blank; return;}
    const arrow = block.findIndex(one => one.line.includes('-->')), cue = arrow >= 0 && !/^(WEBVTT|NOTE|STYLE|REGION)\b/.test(block[0].line);
    const kept = cue ? block.filter((one, n) => n <= arrow || !drawingOnly(one.line)) : block;
    if (kept.length < block.length) gone = true;
    // A cue left with no line of its own goes whole, the blank lines after it with it.
    if (cue && kept.length === arrow + 1) {block = []; return;}
    out += kept.map(one => text.slice(one.at, one.end)).join('') + blank; block = [];
  };
  let blank = '';
  for (const one of lines(text, 0)) {
    if (!one.line.trim()) {blank += text.slice(one.at, one.end); continue;}
    if (blank || !block.length) {flush(blank); blank = '';}
    block.push(one);
  }
  flush(blank);
  return gone ? out : null;
}
/* A subtitle file as an app fetched it, without its drawings (above); null when it has none (pass the file on as it came). */
export function undrawn(bytes: ArrayBuffer | Uint8Array): Uint8Array | null {
  const all = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text: string; try {text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(all);} catch {return null;}
  // (No "m" and a number anywhere, as every drawing starts: nothing to look at.)
  if (!/m\s+-?\d/.test(text)) return null;
  const start = text.replace(/^\uFEFF/, '').trimStart();
  if (start.startsWith('{')) {
    let answer: {TrackEvents?: {Text?: unknown}[]};
    try {answer = JSON.parse(text.replace(/^\uFEFF/, ''));} catch {return null;}
    if (!Array.isArray(answer?.TrackEvents)) return null;
    let gone = false;
    const events = answer.TrackEvents.flatMap(event => {
      if (typeof event?.Text !== 'string') return [event];
      const said = event.Text.split(lineBreak), kept = said.filter(line => !drawingOnly(line));
      if (kept.length === said.length) return [event];
      gone = true;
      return kept.some(line => line.trim()) ? [{...event, Text: kept.join('\n')}] : [];
    });
    return gone ? new TextEncoder().encode(JSON.stringify({...answer, TrackEvents: events})) : null;
  }
  const out = undrawnText(text);
  return out === null ? null : new TextEncoder().encode(out);
}

/* A subtitle its source couldn't give, answered as a failure (learned:D-SS-2). When OpenSubtitles won't hand the add-on a subtitle
   (its download address answered status 469 with an error page, probed 2 Jan 2027), the OpenSubtitles v3+ add-on answers 200 with a
   subtitle file all the same: WebVTT, one cue named "header", from 00:00:01 to 02:00:00, saying its stamp and its error
   (">>OpenSubtitles v3+ v0.0.4<<", "error getting sub, Sub ID:8521473"; the owner saw it on screen, 2 Jan; two such files fetched from
   the add-on the same day, each 120 bytes or so). AIOMetadata converts it as it would any file (above: uncued), so an app showed the
   error as if it were dialogue. A Jellyfin server has no such file: a subtitle it can't get is an error answer, and the app shows no
   subtitle. So, as the file passes through (front.ts, SUBTITLE_FILE), one that holds no line of a subtitle is not passed on; front.ts
   answers 404 in its place and counts it, a failure the person saw.
   By the file's shape, never by what the error says, so the add-on rewording it changes nothing. A file holds no line when it has a
   cue, at most MOST_CUES of them, and every one is either
   - on screen LONG or more: no line of a film is shown that long (in 16 of the add-on's files fetched 2 Jan, 700 to 1,800 cues each
     but one of ten, the longest cue was 31 s; its error cue is 2 hours), or
   - the add-on's own stamp, which it puts first in every file it sends, a real one too (">>OpenSubtitles v3+ v0.0.4<<" and the file's
     name, 00:00:01 to 00:00:06): its name between ">>" and "<<" starting the cue, styling, line breaks and HTML entities read.
   A real file has lines beside those, so it passes on byte for byte, the stamp kept as it came. Read in each format AIOMetadata
   answers with (SRT, WebVTT, ASS and Jellyfin's JSON), by the same cues as above; a file not in UTF-8, or with more cues than
   MOST_CUES, is not read further. Nothing of a file is logged or kept. */
const MOST_CUES = 20, LONG = 600;
const STAMP = /^>>\s*OpenSubtitles\b[^<>\n]{0,60}<</i;
const entities = (text: string) => text.replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ');
// What a cue says, on one line: line breaks (<br>, \N and real ones) as spaces, tags and overrides taken off, entities read. (The
// stamp's "<<" is kept out of the tags taken off: "<<" and a later ">" would read as one.)
const said = (text: string) => entities(plain(entities(text).replace(/<br\s*\/?>/gi, ' ').replace(/(?<=>>[^<>]{0,60})<</g, '\u0000'))).replace(/\u0000/g, '<<').replace(/\s+/g, ' ').trim();
// A time as a subtitle writes it, in seconds: 01:02:03,456 (SRT), 01:02:03.456 or 02:03.456 (WebVTT), 1:02:03.45 (ASS); NaN if not one.
const seconds = (time: string) => {
  const got = /^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d+))?$/.exec(time.trim());
  return got ? +(got[1] ?? 0) * 3600 + +got[2] * 60 + +got[3] + (got[4] ? +`0.${got[4]}` : 0) : NaN;
};
/* Whether a subtitle file as AIOMetadata answered it holds no line of a subtitle (above). */
export function refused(bytes: ArrayBuffer | Uint8Array): boolean {
  const all = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let text: string; try {text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(all);} catch {return false;}
  const bom = text.startsWith('\uFEFF') ? 1 : 0, start = text.slice(bom).trimStart();
  let cues: {long: boolean; text: string}[];
  if (start.startsWith('{')) {
    let answer: {TrackEvents?: {Text?: unknown; StartPositionTicks?: unknown; EndPositionTicks?: unknown}[]};
    try {answer = JSON.parse(text.slice(bom));} catch {return false;}
    if (!Array.isArray(answer?.TrackEvents) || answer.TrackEvents.length > MOST_CUES) return false;
    cues = answer.TrackEvents.map(event => ({long: Number(event?.EndPositionTicks) - Number(event?.StartPositionTicks) >= LONG * 10_000_000, text: typeof event?.Text === 'string' ? event.Text : ''}));
  } else {
    const read = /^\[Script Info\]/i.test(start) || /^\[V4\+? Styles\]/im.test(text) ? assCues(text, bom, MOST_CUES) : textCues(text, bom, MOST_CUES);
    if (read.length > MOST_CUES) return false;
    cues = read.map(cue => {const [from, to] = cue.time.split(' '); return {long: seconds(to ?? '') - seconds(from ?? '') >= LONG, text: cue.text};});
  }
  return cues.length > 0 && cues.every(cue => cue.long || STAMP.test(said(cue.text)));
}
