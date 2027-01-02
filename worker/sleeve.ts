/* The sleeve: the stylesheet a hub hands every AIOStreams app as its server's CSS, so a TV wears it with nobody doing anything
   (learned:L-TV-01, D-TV-1). Each hub chooses it under Hub, General (learned:D-TV-3): AIO Sleeve, the default and what a hub that never
   chose has; Off; or a stylesheet from an address of the manager's.

   AIO Sleeve is aio-sleeve's sheet (github.com/miraclx/aio-sleeve), worker/sleeve.css: a pinned copy of one released version, whose
   first line names it, brought in by scripts/sleeve-pull.mjs. It goes out minified, led by that version and a tag made from its content (TAG), so the tag
   changes whenever the sheet does. A sheet from an address is fetched when the manager saves it, or presses Fetch again, and never
   as an app asks (every five minutes, each ask counting toward limits): kept for that hub alone, as it came, led by `hub-css` and its
   own tag (sheetOf). The app reads it from `aiostreams.css` in /System/Info/Public, before and after sign-in, and applies it under
   the person's own Custom CSS while their "Use this server's CSS" is on (the default).

   A sleeve is its sheet plus the few app settings that finish the look where a sheet can't reach (learned:D-TV-7): AIO Sleeve's are
   worker/sleeve.json, aio-sleeve's sleeve.json from the same tag as the sheet, and a sleeve from an address brings its own, read
   when it is saved (sleevefile.ts). What any sleeve may set is the map, worker/sleeve-settings.json: aio-sleeve's settings.json from
   that same tag, in the app's own words (SLEEVE_MAP). They go out in the hub's everyone document (appdefaults.ts, everyoneDoc), with the sleeve: Off
   has none, and neither has a bare stylesheet (settingsOf).

   It is added as each answer leaves (front.ts), never kept with one: the last good public answer the hub keeps to stand in for a
   silent server (front.ts, keepPublic) holds none, so a change goes out at once, kept answers too, and apps take it up at their
   next look (about 5 minutes). */
import sheet from './sleeve.css';
import file from './sleeve.json';
import mapFile from './sleeve-settings.json';
import {sleeveFile, sleeveMap, type SleeveMap} from './sleevefile';
import type {Env} from './util';
import {now} from './util';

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
// The aio-sleeve version the pinned copy's first line names ("/* aio-sleeve v1.0.0: ..."); "local" for a sheet that names none.
export const VERSION = /^\/\*\s*aio-sleeve (v[\w.+-]+):/.exec(sheet)?.[1] ?? 'local';
// What goes out: the version and tag first, so an answer, an app's copy or a TV's page says which sheet it has.
export const SLEEVE_SHEET = SHEET ? `/*aio-sleeve ${VERSION} ${TAG}*/${SHEET}` : '';

/* What a sleeve may set on this hub: the pinned map (a test holds it to one that reads whole). */
const MAP = sleeveMap(JSON.stringify(mapFile));
export const SLEEVE_MAP: SleeveMap = 'error' in MAP ? {} : MAP.settings;
/* AIO Sleeve's settings, as the app keeps them: worker/sleeve.json read as any sleeve's file is (a test holds it to one that reads
   whole, with nothing left out, at the sheet's version). */
const READ = sleeveFile(JSON.stringify(file), SLEEVE_MAP);
export const SLEEVE_SETTINGS_PINNED: Readonly<Record<string, string>> = 'error' in READ ? {} : READ.settings;

/* The two answers that carry server info. */
export const INFO = /^\/system\/info(?:\/public)?$/;

/* A hub's choice as kept in its data (`sleeve`, worker/api.ts, setSleeve); none kept is AIO Sleeve. `off`: none handed out. `url`: a
   sleeve from there, a sleeve.json's address or a stylesheet's: the sheet's copy kept for the hub in rows_cache (SHEET_KIND), fetched
   `at` (unix seconds), `size` bytes, `tag` its content's; from a sleeve.json also its `name`, its `version` and its `settings` as
   the app keeps them (sleevefile.ts), none of the three for a bare stylesheet, which a hub that saved one before keeps as it is;
   `failed`: the last Fetch again did not get a new copy, and why, while the copy before it goes on. */
export interface SleeveKept {off?: true; url?: string; at?: number; size?: number; tag?: string; name?: string; version?: string; settings?: Record<string, string>; failed?: {at: number; message: string}}
// Where a hub's fetched sheet is kept: rows_cache, by hub, person '#hub'.
export const SHEET_KIND = 'sleeve-css';
/* Each hub's choice moved to `sleeve` in its data from `tvLook`, and a fetched copy's kind to SHEET_KIND from 'tv-css', once (SLEEVE_KEPT
   in `runs`, from the hourly look in forget.ts), so no hub loses its choice when AIO TV became AIO Sleeve (owner, 1 Jan 2027:
   learned:D-TV-6). A hub that chose again in the meantime keeps its new choice, and its new copy. Until this has run (an hour at
   most) a hub that chose Off or an address hands out AIO Sleeve. In one batch with its marker, so it never runs again; run again, it
   would find none. Migrations only add, so this is done here and not in one. */
export const SLEEVE_KEPT = 'once:sleeve';
export async function keepSleeve(env: Env, at = now()) {
  const [hubs, copies] = await env.DB.batch([
    env.DB.prepare("UPDATE hubs SET data = CASE WHEN json_type(data, '$.sleeve') IS NULL THEN json_set(json_remove(data, '$.tvLook'), '$.sleeve', json(json_extract(data, '$.tvLook'))) ELSE json_remove(data, '$.tvLook') END, version = version + 1 WHERE json_type(data, '$.tvLook') IS NOT NULL"),
    env.DB.prepare("UPDATE OR IGNORE rows_cache SET kind = ?1 WHERE kind = 'tv-css' AND person = '#hub'").bind(SHEET_KIND),
    // (A copy whose hub fetched a new one in the meantime: the new one stays, and this one goes.)
    env.DB.prepare("DELETE FROM rows_cache WHERE kind = 'tv-css' AND person = '#hub'"),
    env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(SLEEVE_KEPT, at)]);
  console.log(JSON.stringify({sleeve: {hubs: hubs.meta.changes, copies: copies.meta.changes}}));
  return hubs.meta.changes + copies.meta.changes;
}
// The most a sheet from an address may be, in bytes: one goes out in every server info answer, to every app, every five minutes.
export const SHEET_MAX = 100 * 1024;
/* What a hub hands out, with its tag (the answer's `x-hub-sleeve` says it), or null for none: AIO Sleeve for a hub that never chose, none
   when it is off, and its kept copy, led by `hub-css` and its tag, for an address (none while no copy is kept). */
export function sheetOf(kept: SleeveKept | undefined, copy: string | null): {css: string; tag: string} | null {
  if (!kept || (!kept.off && !kept.url)) return SLEEVE_SHEET ? {css: SLEEVE_SHEET, tag: TAG} : null;
  if (kept.off || !copy) return null;
  const tag = kept.tag ?? tagOf(copy);
  return {css: `/*hub-css ${tag}*/${copy}`, tag};
}

/* The app settings a hub's sleeve sets, as the app keeps them (learned:D-TV-7): AIO Sleeve's for a hub that never chose, none when
   it is off, and for an address what its sleeve.json said when it was read (none for a bare stylesheet), less any setting the
   map has dropped since: a hub updated to a map without it stops sending it. */
export function settingsOf(kept: SleeveKept | undefined, map: SleeveMap = SLEEVE_MAP): Readonly<Record<string, string>> {
  if (!kept || (!kept.off && !kept.url)) return SLEEVE_SETTINGS_PINNED;
  if (kept.off || !kept.settings) return {};
  return Object.fromEntries(Object.entries(kept.settings).filter(([key]) => Object.hasOwn(map, key.replace(/^d:/, ''))));
}
/* The name of the sleeve whose settings those are (its sleeve.json's), for a person's own page (learned:D-TV-8); '' with none. */
export function sleeveNameOf(kept: SleeveKept | undefined): string {
  if (!Object.keys(settingsOf(kept)).length) return '';
  return !kept || (!kept.off && !kept.url) ? 'error' in READ ? '' : READ.name : kept.name ?? '';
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
  const theirs = (own as {css?: unknown}).css, kept = typeof theirs === 'string' ? theirs.replace(/\/\*(?:aio-sleeve \S+|hub-css) [0-9a-f]{8}\*\/[\s\S]*$/, '').trim() : '';
  (own as {css?: string}).css = kept ? `${kept}\n${sheet.css}` : sheet.css;
  return JSON.stringify(info);
}
