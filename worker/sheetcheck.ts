/* What a sleeve may hold (learned:D-TV-4): nothing that loads from outside the sheet. A hub's sheet styles the app's sign-in screen
   too, so one that loads from elsewhere could tell another server what people type there (an attribute selector per keystroke, each
   with its own url()), who opens the app, and when, or bring in more CSS than the manager saw. So a sheet may use only what is inside
   it: `data:` addresses. Refused: any @import; a url() to anything but data:, quoted or not; a string in image-set(),
   -webkit-image-set(), image() or src() that isn't data: (each loads a string as an address). @font-face's src loads through url(),
   so it is held to the same.

   The sheet is read as a browser reads it: comments skipped, quoted text whole, escapes in names and addresses decoded (`u\72l(` is
   url(), `@\69mport` is @import). It is read a second time with every comment taken out as if it were never there, so text a
   comment splits (`u`, a comment, then `rl(`) counts as joined, and a comment can't hide what follows it either way. Either reading
   finding one refuses the sheet. Read by the Worker when a sheet is fetched from an address (worker/api.ts, sheetFetched), and by the tests for
   the built-in AIO Sleeve sheet (worker/sleeve.css). */

// Functions that load a quoted string as an address, as url() does.
const LOADS_STRINGS = new Set(['image-set', '-webkit-image-set', 'image', 'src']);
const isData = (value: string) => /^[\s\u0000-\u0020]*data:/i.test(value);
const isBreak = (char: string | undefined) => char === '\n' || char === '\r' || char === '\f';
const isSpace = (char: string | undefined) => char === ' ' || char === '\t' || isBreak(char);
const isHex = (char: string | undefined) => !!char && /^[0-9a-f]$/i.test(char);
const isNameChar = (char: string | undefined) => !!char && (/^[\w-]$/.test(char) || char > '\u007f');

/* Where in `css` the first thing that loads from outside starts, or -1 for none. */
function outsideAt(css: string): number {
  const end = css.length, frames: string[] = [];
  const isEscape = (at: number) => css[at] === '\\' && at + 1 < end && !isBreak(css[at + 1]);
  // An escape at `at` (a backslash): the character it stands for, and where reading goes on.
  const escape = (at: number): [string, number] => {
    let next = at + 1;
    if (!isHex(css[next])) return next < end ? [css[next], next + 1] : ['\ufffd', next];
    while (next < end && next - at <= 6 && isHex(css[next])) next++;
    const code = parseInt(css.slice(at + 1, next), 16);
    if (css[next] === '\r' && css[next + 1] === '\n') next += 2; else if (isSpace(css[next])) next++;
    return [code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? '\ufffd' : String.fromCodePoint(code), next];
  };
  const name = (at: number): [string, number] => {
    let out = '';
    while (at < end) {
      if (isNameChar(css[at])) out += css[at++];
      else if (isEscape(at)) {const [char, next] = escape(at); out += char; at = next;}
      else break;
    }
    return [out, at];
  };
  // Quoted text from its quote at `at`: what it says, and where reading goes on. A line break unescaped ends it, as a browser has it.
  const quoted = (at: number): [string, number] => {
    const quote = css[at++];
    let out = '';
    while (at < end) {
      const char = css[at];
      if (char === quote) return [out, at + 1];
      if (isBreak(char)) return [out, at];
      if (char !== '\\') {out += char; at++; continue;}
      if (at + 1 >= end) {at++; continue;}
      if (isBreak(css[at + 1])) {at += css[at + 1] === '\r' && css[at + 2] === '\n' ? 3 : 2; continue;}
      const [decoded, next] = escape(at); out += decoded; at = next;
    }
    return [out, at];
  };
  let at = 0;
  while (at < end) {
    const char = css[at];
    if (char === '/' && css[at + 1] === '*') {const close = css.indexOf('*/', at + 2); at = close < 0 ? end : close + 2; continue;}
    if (char === '"' || char === "'") {
      const start = at, [value, next] = quoted(at);
      if (frames.some(frame => LOADS_STRINGS.has(frame)) && frames[frames.length - 1] !== 'type' && !isData(value)) return start;
      at = next; continue;
    }
    if (char === '@') {
      const [word, next] = name(at + 1);
      if (word.toLowerCase() === 'import') return at;
      at = Math.max(next, at + 1); continue;
    }
    if (isNameChar(char) || isEscape(at)) {
      const start = at, [word, next] = name(at);
      at = next;
      if (css[at] !== '(') continue;
      const fn = word.toLowerCase();
      at++;
      if (fn !== 'url') {frames.push(fn); continue;}
      let from = at;
      while (isSpace(css[from])) from++;
      if (css[from] === '"' || css[from] === "'") {
        const [value, after] = quoted(from);
        if (!isData(value)) return start;
        frames.push(fn); at = after; continue;
      }
      // An address with no quotes: to the closing bracket, escapes decoded.
      let value = '';
      while (from < end && css[from] !== ')') {
        if (isEscape(from)) {const [decoded, after] = escape(from); value += decoded; from = after;}
        else value += css[from++];
      }
      if (!isData(value)) return start;
      at = from + 1; continue;
    }
    if (char === '(') frames.push(''); else if (char === ')') frames.pop();
    at++;
  }
  return -1;
}

const lineOf = (css: string, at: number) => (css.slice(0, at).match(/\r\n|\r|\n|\f/g) ?? []).length + 1;

/* The line (from 1) of the first thing in a stylesheet that loads from outside it, or null when it loads nothing. */
export function outsideLine(css: string): number | null {
  // Every comment taken out, its line breaks kept so lines still count as the manager's file has them.
  const joined = css.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, comment => comment.replace(/[^\r\n\f]/g, ''));
  const lines = [css, joined].flatMap(text => {const at = outsideAt(text); return at < 0 ? [] : [lineOf(text, at)];});
  return lines.length ? Math.min(...lines) : null;
}
