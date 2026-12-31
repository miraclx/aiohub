/* The TV look: one stylesheet (worker/tv.css) the hub hands every AIOStreams app as its server's CSS, so a TV wears it with nobody
   doing anything (learned:L-TV-01, D-TV-1). The sheet is aio-tv's (github.com/miraclx/aio-tv): a pinned copy of one released
   version, whose first line names it, brought in by scripts/tv-pull.mjs (learned:D-TV-3). The app reads it from `aiostreams.css` in
   /System/Info/Public, before and after sign-in, and applies it under the person's own Custom CSS while their "Use this server's
   CSS" is on (the default). Every rule in the sheet starts with the app's TV root, so phones, tablets and computers are untouched.

   It goes out minified, led by the aio-tv version its first line names and a tag made from its content (TAG), so the tag changes
   whenever the sheet does. It is added as each answer leaves (front.ts), never kept with one: the last good public answer the hub
   keeps to stand in for a silent server (front.ts, keepPublic) holds none, so a deploy's new sheet goes out at once, kept answers
   too. TV_LOOK set to 'off' (worker/util.ts, Env) hands out none, and the apps drop it at their next look (about 5 minutes). */
import sheet from './tv.css';
import type {Env} from './util';

/* CSS with its comments taken out and its spaces down to the ones it needs: quoted text is left as it is; a run of spaces and
   line ends becomes one space, and none at all beside { } ; , > or after a colon, or at either end. */
export function minified(css: string) {
  let out = '', at = 0;
  while (at < css.length) {
    const char = css[at];
    if (char === '/' && css[at + 1] === '*') {const end = css.indexOf('*/', at + 2); at = end < 0 ? css.length : end + 2; out += ' '; continue;}
    if (char === '"' || char === "'") {
      let end = at + 1;
      while (end < css.length && css[end] !== char) end += css[end] === '\\' ? 2 : 1;
      out += css.slice(at, end + 1); at = end + 1; continue;
    }
    if (/\s/.test(char)) {out += ' '; at++; while (at < css.length && /\s/.test(css[at])) at++; continue;}
    out += char; at++;
  }
  // The spaces left, and a block's last semicolon, outside quoted text (a `content:` or an [attr="a b"]), which is kept whole by
  // splitting on it.
  return out.split(/("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/).map((part, n) => n % 2 ? part : part.replace(/ {2,}/g, ' ').replace(/ ?([{};,>]) ?/g, '$1').replace(/: /g, ':').replace(/;}/g, '}')).join('').trim();
}

// FNV-1a over the minified sheet, 8 hex digits: a tag that follows its content.
const tagOf = (text: string) => {let hash = 0x811c9dc5; for (let n = 0; n < text.length; n++) {hash ^= text.charCodeAt(n); hash = Math.imul(hash, 0x01000193);} return (hash >>> 0).toString(16).padStart(8, '0');};
const SHEET = minified(sheet);
export const TAG = tagOf(SHEET);
// The aio-tv version the pinned copy's first line names ("/* aio-tv v1.0.0: ..."); "local" for a sheet that names none.
export const VERSION = /^\/\*\s*aio-tv (v[\w.+-]+):/.exec(sheet)?.[1] ?? 'local';
// What goes out: the version and tag first, so an answer, an app's copy or a TV's page says which sheet it has.
export const TV_SHEET = SHEET ? `/*aio-tv ${VERSION} ${TAG}*/${SHEET}` : '';

/* The two answers that carry server info. */
export const INFO = /^\/system\/info(?:\/public)?$/;
export const tvLookOn = (env: Pick<Env, 'TV_LOOK'>) => !!TV_SHEET && (env.TV_LOOK ?? '').trim().toLowerCase() !== 'off';

/* A server info answer (JSON text) with the sheet as its `aiostreams.css`; null to leave it as it is: the TV look off, not JSON, or a
   server with no `aiostreams` object of its own. That object is what tells the app the server is AIOStreams' (it plays a stock
   Jellyfin server's files another way), so it is never made up here: every AIOStreams and AIOMetadata server sends one.
   A sheet the server sends of its own (its manager's app CSS) is kept, and ours follows it, so where both style the same thing on a
   TV ours wins and everything else of theirs stays as it was. */
export function dressed(env: Pick<Env, 'TV_LOOK'>, text: string): string | null {
  if (!tvLookOn(env)) return null;
  let info: unknown;
  try {info = JSON.parse(text);} catch {return null;}
  if (!info || typeof info !== 'object' || Array.isArray(info)) return null;
  const own = (info as {aiostreams?: unknown}).aiostreams;
  if (!own || typeof own !== 'object' || Array.isArray(own)) return null;
  const theirs = (own as {css?: unknown}).css, kept = typeof theirs === 'string' ? theirs.replace(/\/\*aio-tv \S+ [0-9a-f]{8}\*\/[\s\S]*$/, '').trim() : '';
  (own as {css?: string}).css = kept ? `${kept}\n${TV_SHEET}` : TV_SHEET;
  return JSON.stringify(info);
}
