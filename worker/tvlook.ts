/* The TV look: the stylesheet a hub hands every AIOStreams app as its server's CSS, so a TV wears it with nobody doing anything
   (learned:L-TV-01, D-TV-1). Each hub chooses it under Hub, General (learned:D-TV-3): AIO TV, the default and what a hub that never
   chose has; Off; or a stylesheet from an address of the manager's.

   AIO TV is aio-tv's sheet (github.com/miraclx/aio-tv), worker/tv.css: a pinned copy of one released version, whose first line names
   it, brought in by scripts/tv-pull.mjs. It goes out minified, led by that version and a tag made from its content (TAG), so the tag
   changes whenever the sheet does. A sheet from an address is fetched when the manager saves it, or presses Fetch again, and never
   as an app asks (every five minutes, each ask counting toward limits): kept for that hub alone, as it came, led by `hub-css` and its
   own tag (sheetOf). The app reads it from `aiostreams.css` in /System/Info/Public, before and after sign-in, and applies it under
   the person's own Custom CSS while their "Use this server's CSS" is on (the default).

   It is added as each answer leaves (front.ts), never kept with one: the last good public answer the hub keeps to stand in for a
   silent server (front.ts, keepPublic) holds none, so a change goes out at once, kept answers too, and apps take it up at their
   next look (about 5 minutes). */
import sheet from './tv.css';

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

// FNV-1a over a sheet, 8 hex digits: a tag that follows its content.
export const tagOf = (text: string) => {let hash = 0x811c9dc5; for (let n = 0; n < text.length; n++) {hash ^= text.charCodeAt(n); hash = Math.imul(hash, 0x01000193);} return (hash >>> 0).toString(16).padStart(8, '0');};
const SHEET = minified(sheet);
export const TAG = tagOf(SHEET);
// The aio-tv version the pinned copy's first line names ("/* aio-tv v1.0.0: ..."); "local" for a sheet that names none.
export const VERSION = /^\/\*\s*aio-tv (v[\w.+-]+):/.exec(sheet)?.[1] ?? 'local';
// What goes out: the version and tag first, so an answer, an app's copy or a TV's page says which sheet it has.
export const TV_SHEET = SHEET ? `/*aio-tv ${VERSION} ${TAG}*/${SHEET}` : '';

/* The two answers that carry server info. */
export const INFO = /^\/system\/info(?:\/public)?$/;

/* A hub's choice as kept in its data (`tvLook`, worker/api.ts, setTvLook); none kept is AIO TV. `off`: none handed out. `url`: a
   stylesheet from there, its copy kept for the hub in rows_cache (SHEET_KIND), fetched `at` (unix seconds), `size` bytes, `tag` its
   content's; `failed`: the last Fetch again did not get a new copy, and why, while the copy before it goes on. */
export interface TvLookKept {off?: true; url?: string; at?: number; size?: number; tag?: string; failed?: {at: number; message: string}}
// Where a hub's fetched sheet is kept: rows_cache, by hub, person '#hub'.
export const SHEET_KIND = 'tv-css';
// The most a sheet from an address may be, in bytes: one goes out in every server info answer, to every app, every five minutes.
export const SHEET_MAX = 100 * 1024;
/* What a hub hands out, with its tag (the answer's `x-hub-tv-look` says it), or null for none: AIO TV for a hub that never chose, none
   when it is off, and its kept copy, led by `hub-css` and its tag, for an address (none while no copy is kept). */
export function sheetOf(kept: TvLookKept | undefined, copy: string | null): {css: string; tag: string} | null {
  if (!kept || (!kept.off && !kept.url)) return TV_SHEET ? {css: TV_SHEET, tag: TAG} : null;
  if (kept.off || !copy) return null;
  const tag = kept.tag ?? tagOf(copy);
  return {css: `/*hub-css ${tag}*/${copy}`, tag};
}

/* A server info answer (JSON text) with the hub's sheet as its `aiostreams.css`; null to leave it as it is: no sheet, not JSON, or a
   server with no `aiostreams` object of its own. That object is what tells the app the server is AIOStreams' (it plays a stock
   Jellyfin server's files another way), so it is never made up here: every AIOStreams and AIOMetadata server sends one.
   A sheet the server sends of its own (its manager's app CSS) is kept, and ours follows it, so where both style the same thing on a
   TV ours wins and everything else of theirs stays as it was. */
export function dressed(sheet: {css: string} | null, text: string): string | null {
  if (!sheet) return null;
  let info: unknown;
  try {info = JSON.parse(text);} catch {return null;}
  if (!info || typeof info !== 'object' || Array.isArray(info)) return null;
  const own = (info as {aiostreams?: unknown}).aiostreams;
  if (!own || typeof own !== 'object' || Array.isArray(own)) return null;
  const theirs = (own as {css?: unknown}).css, kept = typeof theirs === 'string' ? theirs.replace(/\/\*(?:aio-tv \S+|hub-css) [0-9a-f]{8}\*\/[\s\S]*$/, '').trim() : '';
  (own as {css?: string}).css = kept ? `${kept}\n${sheet.css}` : sheet.css;
  return JSON.stringify(info);
}
