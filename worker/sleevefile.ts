/* A sleeve's own file, sleeve.json (learned:D-TV-7): its name, its version, its sheet, and the few app settings that finish the look
   where a sheet can't reach.
     {"name": "AIO Sleeve", "version": "1.1.0", "sheet": "sleeve.css",
      "settings": {"heroMode": "follow", "aiostreams-web-interface-card-previews": false, "subtitleBackgroundOpacity": 70}}
   `sheet` is a path from the file, on the same host. `settings` go by the app's own names (no `d:`), with plain values: true or
   false for a switch, an option's name for a choice, a number for a percentage. The file holds no words for them.

   What a sleeve may set is the map (owner, 2 Jan 2027): aio-sleeve's settings.json, pinned here as worker/sleeve-settings.json
   from the same tag as the sheet (scripts/sleeve-pull.mjs). The hub keeps no list of its own. For each setting, by the app's own
   name, the map gives where it sits in the app's Settings (`in`), its name there (`name`), what it holds (`switch`, `options`
   with each option's name, or `percent` with its step), whether it is kept on each device (`device`), and the app's own value
   where that is the same on every device (`default`):
     "subtitleOutline": {"in": ["Subtitles", "Outline and shadow"], "name": "Width",
                         "options": {"none": "None", "thin": "Thin", "normal": "Normal", "thick": "Thick"}, "default": "normal"}
   All its words are the app's own on-screen English, and aio-sleeve's daily check holds each to the app's catalogue, so the hub
   says a setting as the app's screen does and no sleeve's author writes a word.

   This is the one reading of both files, used where a version is pinned and where a manager saves an address (api.ts, setSleeve).
   A sleeve sets how the app looks, never what it does: a setting off the map is left out and named; one on it with a value the
   app would not take refuses the file. What comes out is each setting as the app keeps it in everyone's document
   (appdefaults.ts), by one fixed rule: a switch "1" or "0", a choice its option, a percentage its digits, and a setting kept on
   each device under `d:<key>` as JSON.

   No imports, and only types that strip away, so the pull script reads this file as it is. */

/* One setting on the map. */
export interface SleeveSetting {in: string[]; name: string; switch?: true; options?: Record<string, string>; percent?: number; device?: true; default?: boolean | string | number}
export type SleeveMap = Readonly<Record<string, SleeveSetting>>;

/* Settings no map may hold, whatever aio-sleeve releases: the hub's own two (appdefaults.ts, APP_DEFAULTS; a test holds these to
   it), the person's CSS, the TV layout's switch, and preloadVersions, which costs requests. A pin whose map holds one is refused.
   Mine: this short guard stays in the hub; the owner's word was that the list of what a sleeve may set lives with the sleeve. */
export const NEVER: readonly string[] = ['autoPlayFirst', 'aiostreams-web-interface-trailer-sound', 'customCss', 'cssItems', 'serverCss', 'tvLayout', 'preloadVersions'];
// The most a sleeve.json may be, in bytes.
export const FILE_MAX = 10 * 1024;

/* What a sleeve.json says, read: `settings` as the app keeps them, `left` the names of settings it held that a sleeve can't set. */
export interface SleeveFile {name: string; version: string; sheet: string; settings: Record<string, string>; left: string[]}

const shown = (value: unknown) => {const text = JSON.stringify(value) ?? String(value); return text.length > 40 ? `${text.slice(0, 37)}…` : text;};
const words = (value: unknown): value is string => typeof value === 'string' && !!value.trim() && value.length <= 80;
/* Whether a value is one a map's setting takes: true or false for a switch, one of its options, a percentage on its steps. */
const takes = (rule: SleeveSetting, value: unknown) => rule.switch ? typeof value === 'boolean'
  : rule.options ? typeof value === 'string' && Object.hasOwn(rule.options, value)
  : typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 && value % rule.percent! === 0;

/* A settings.json's text, read: the map; or `error`, why it is no map. Each setting has its place, its name and one kind of
   value; none is one of NEVER or named with the `d:` the app stores a device's default under. */
export function sleeveMap(text: string): {settings: SleeveMap} | {error: string} {
  let file: unknown;
  try {file = JSON.parse(text.replace(/^\uFEFF/, ''));} catch {return {error: 'settings.json isn’t JSON.'};}
  const held = file && typeof file === 'object' && !Array.isArray(file) ? (file as {settings?: unknown}).settings : null;
  if (!held || typeof held !== 'object' || Array.isArray(held)) return {error: 'settings.json holds “settings”: each setting a sleeve may set, by the app’s name for it.'};
  const out: Record<string, SleeveSetting> = {};
  for (const [key, entry] of Object.entries(held as Record<string, Partial<SleeveSetting> | null>)) {
    if (!/^[A-Za-z0-9-]{1,80}$/.test(key) || key.startsWith('d:')) return {error: `settings.json: ${shown(key)} is no setting’s name.`};
    if (NEVER.includes(key)) return {error: `settings.json: ${key} is never a sleeve’s to set.`};
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return {error: `settings.json: ${key} says nothing.`};
    if (!Array.isArray(entry.in) || !entry.in.length || entry.in.length > 4 || !entry.in.every(words) || !words(entry.name)) return {error: `settings.json: ${key} needs where it sits in the app’s Settings (“in”) and its name there.`};
    const options = entry.options && typeof entry.options === 'object' && !Array.isArray(entry.options) ? entry.options : undefined;
    const kinds = [entry.switch === true, !!options, Number.isInteger(entry.percent) && entry.percent! > 0 && entry.percent! <= 100].filter(Boolean).length;
    if (kinds !== 1 || (options && (Object.keys(options).length < 2 || !Object.values(options).every(words)))) return {error: `settings.json: ${key} is one of a switch, options with their names, or a percentage with its step.`};
    const rule: SleeveSetting = {in: [...entry.in], name: entry.name!, ...(entry.switch === true ? {switch: true} : options ? {options: {...options}} : {percent: entry.percent}), ...(entry.device === true ? {device: true} : {})};
    if ('default' in entry) {
      if (!takes(rule, entry.default)) return {error: `settings.json: ${key} says the app’s own value is ${shown(entry.default)}, which it doesn’t take.`};
      rule.default = entry.default;
    }
    out[key] = rule;
  }
  return {settings: out};
}

/* One setting's value as the app keeps it, or why the app would not take it, said for a manager. */
function kept(name: string, rule: SleeveSetting, value: unknown): {key: string; value: string} | {error: string} {
  if (!takes(rule, value)) {
    return {error: rule.switch ? `${name} is a switch, so it’s true or false. The file says ${shown(value)}.`
      : rule.options ? `${name} is one of ${Object.keys(rule.options).join(', ')}. The file says ${shown(value)}.`
      : `${name} is a percentage from 0 to 100, in steps of ${rule.percent}. The file says ${shown(value)}.`};
  }
  if (rule.device) return {key: `d:${name}`, value: JSON.stringify(value)};
  return {key: name, value: typeof value === 'boolean' ? (value ? '1' : '0') : String(value)};
}

/* The words for a setting and a value, for anything that says one to a person (the per-person "Use the sleeve's" preview). `key` is
   the setting as the app keeps it, with or without `d:`.
   - placeOf: where it is, in the app's own words: "Subtitles › Background › Opacity". None for a setting off the map.
   - wordOf: a value as the app keeps it, as its screen says it: "70%", "On", "None". `~` is the person choosing the app's own value
     over everyone's (store.ts, BUILT_IN): the app's own value where the map gives one, else "the app’s own" (it differs by device).
     On and Off, the percent sign and "the app’s own" are the hub's only words here.
   - onDevice: whether the setting is kept on each device, so it is no part of a person's document. */
export function placeOf(map: SleeveMap, key: string): string | undefined {
  const rule = Object.hasOwn(map, key.replace(/^d:/, '')) ? map[key.replace(/^d:/, '')] : undefined;
  return rule && [...rule.in, rule.name].join(' › ');
}
export function wordOf(map: SleeveMap, key: string, raw: string): string {
  const name = key.replace(/^d:/, ''), rule = Object.hasOwn(map, name) ? map[name] : undefined;
  if (!rule) return raw;
  const said = (value: unknown) => typeof value === 'boolean' ? (value ? 'On' : 'Off') : typeof value === 'number' ? `${value}%` : rule.options && Object.hasOwn(rule.options, String(value)) ? rule.options[String(value)] : String(value);
  if (raw === '~') return 'default' in rule ? said(rule.default) : 'the app’s own';
  let value: unknown = raw;
  if (key.startsWith('d:')) {try {value = JSON.parse(raw);} catch {return raw;}}
  else if (rule.switch) value = raw === '1' ? true : raw === '0' ? false : raw;
  else if (rule.percent) value = /^\d{1,3}$/.test(raw) ? Number(raw) : raw;
  return said(value);
}
export const onDevice = (map: SleeveMap, key: string) => key.startsWith('d:') || !!(Object.hasOwn(map, key) && map[key].device);

/* A sleeve.json's text, read against the map; or `error`, why it is no sleeve's file, said for a manager. */
export function sleeveFile(text: string, map: SleeveMap): SleeveFile | {error: string} {
  let file: unknown;
  try {file = JSON.parse(text.replace(/^\uFEFF/, ''));} catch {return {error: 'That file isn’t JSON, so it can’t be read as a sleeve.json.'};}
  if (!file || typeof file !== 'object' || Array.isArray(file)) return {error: 'A sleeve.json holds a name, a version and a sheet. This file holds something else.'};
  const {name, version, sheet, settings} = file as Record<string, unknown>;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 60) return {error: 'A sleeve.json says its name: a few words, 60 characters at most.'};
  if (typeof version !== 'string' || !/^[0-9A-Za-z][0-9A-Za-z.+-]{0,29}$/.test(version)) return {error: 'A sleeve.json says its version, as "1.0.0".'};
  // A path from the file, on its own host: names and folders alone, so it can't point anywhere else.
  if (typeof sheet !== 'string' || sheet.length > 200 || !/^(?:\.\/)?[\w.-]+(?:\/[\w.-]+)*$/.test(sheet) || sheet.replace(/^\.\//, '').split('/').some(part => /^\.+$/.test(part))) {
    return {error: 'A sleeve.json says where its sheet is, as a path beside it: "sleeve.css".'};
  }
  if (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings))) return {error: 'The settings in a sleeve.json are a list of names and values.'};
  const out: Record<string, string> = {}, left: string[] = [];
  for (const [key, value] of Object.entries((settings ?? {}) as Record<string, unknown>)) {
    if (!Object.hasOwn(map, key)) {left.push(key.length > 60 ? `${key.slice(0, 57)}…` : key); continue;}
    const made = kept(key, map[key], value);
    if ('error' in made) return made;
    out[made.key] = made.value;
  }
  return {name: name.trim(), version, sheet: sheet.replace(/^\.\//, ''), settings: out, left: left.slice(0, 20)};
}
