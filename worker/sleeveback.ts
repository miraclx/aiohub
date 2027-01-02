/* "Use the sleeve’s…" (learned:D-TV-8): a person's own app settings that differ from the ones their hub's sleeve sets, shown to them
   on their own page, and cleared on their word, so their apps follow the sleeve there again.

   Where it stands: the AIOStreams app keeps a person's settings in their own document (appdefaults.ts, PREFS_ID) and lays it over
   everyone's, which carries the sleeve's (appdefaults.ts, everyoneDoc). A key in their own document wins; a key taken out of it
   follows everyone's again (AIOStreams web 2.39.5, lib/settings/store.ts: synced, read). The app stores only what differs from
   everyone's as the person chose it, and `~` where they chose the app's own value over everyone's (BUILT_IN). So the preview is a
   comparison of raw values, as the app keeps them: any key the sleeve sets, whoever made the sleeve. Only its words come from the map.

   The preview reads their document once, as them (front.ts, prefsAs), when they press the button. Apply reads it again and writes it
   back with the listed keys taken out, only where each still holds the value the preview showed: a choice made in an app in between
   is newer than the preview, and stays. Two requests for Apply, where writing the document the preview read would be one: that
   document can be minutes old, and writing it back would undo anything the person changed in an app meanwhile, every key of it.

   The stale-save guard: an app re-reads settings only as it starts or a profile is picked, and saves its whole set of the person's
   own keys whenever anything changes (store.ts, push). An app already running would save the old values back. So Apply keeps, in the
   person's data, the values it cleared and the person's AIOStreams devices at that moment (`sleeveBack`). Until a device reads the
   settings again, a save from it has those keys taken out where they still hold the old value: a new choice, any other value, goes
   through. A device's read takes it off the list; the record ends when the list is empty, or BACK_KEEP after the press, whichever
   comes first. It is read with the seat, in the statement that reads it anyway (front.ts, seatOf), so no request costs a read. */
import {SLEEVE_MAP} from './sleeve';
import {onDevice, placeOf, wordOf} from './sleevefile';
import type {Env} from './util';

/* The record in a person's data: `at` (unix seconds) when they pressed Apply, `was` each cleared key's value then, `devices` the refs
   (devices.ref) of their AIOStreams apps that have not read their settings since. */
export interface Back {at: number; was: Record<string, string>; devices: string[]}
export const BACK_KEY = 'sleeveBack';
/* How long the record holds at most: a month. An app left open (a TV on standby) can run for weeks without starting again, and the
   guard is for exactly that app; one that has not been seen in a month is a device put away, which starts fresh when it comes back. */
export const BACK_KEEP = 30 * 86400;

/* A setting's place as a person reads it ("Subtitles › Background › Opacity"), and a value as they read it ("70%"): the app's own
   words, from the map the hub pins with AIO Sleeve (sleevefile.ts, placeOf and wordOf; worker/sleeve-settings.json). The one place
   the preview's words come from. A setting off the map (none reaches a sleeve's settings) says its key. */
export const labelOf = (key: string) => placeOf(SLEEVE_MAP, key) ?? key.replace(/^d:/, '');
export const valueOf = (key: string, raw: string) => wordOf(SLEEVE_MAP, key, raw);
/* A setting kept on each device, never in the person's document (sleevefile.ts, onDevice). */
export const keptOnDevice = (key: string) => onDevice(SLEEVE_MAP, key);

/* The CustomPrefs of a document, or none. */
export function prefsIn(doc: unknown): Record<string, unknown> {
  const custom = doc && typeof doc === 'object' && !Array.isArray(doc) ? (doc as {CustomPrefs?: unknown}).CustomPrefs : null;
  return custom && typeof custom === 'object' && !Array.isArray(custom) ? custom as Record<string, unknown> : {};
}
/* The person's own values that differ from the sleeve's, in the sleeve's order: each key, with theirs and the sleeve's as the app
   keeps them. A key they never set follows the sleeve already; one holding the sleeve's own value is the same. */
export function differing(doc: unknown, sleeve: Readonly<Record<string, string>>) {
  const own = prefsIn(doc), out: {key: string; yours: string; sleeves: string}[] = [];
  for (const [key, sleeves] of Object.entries(sleeve)) {
    if (keptOnDevice(key)) continue;
    const yours = own[key];
    if (typeof yours === 'string' && yours && yours !== sleeves) out.push({key, yours, sleeves});
  }
  return out;
}
/* Their document with each key the preview showed taken out, where it still holds what it showed (`shown`, key to value); and the
   keys taken. The rest of it as it came. */
export function cleared(doc: Record<string, unknown>, shown: Record<string, string>) {
  const own = {...prefsIn(doc)}, keys: string[] = [];
  for (const [key, value] of Object.entries(shown)) if (own[key] === value) {delete own[key]; keys.push(key);}
  return {doc: {...doc, CustomPrefs: own}, keys};
}

/* The record as kept, or none: also none once it is past BACK_KEEP. */
export function backOf(text: string | null | undefined, at: number): Back | undefined {
  if (!text) return;
  try {
    const back = JSON.parse(text) as Partial<Back>;
    if (typeof back.at !== 'number' || at - back.at > BACK_KEEP || !back.was || typeof back.was !== 'object' || !Array.isArray(back.devices)) return;
    return {at: back.at, was: back.was as Record<string, string>, devices: back.devices.filter((one): one is string => typeof one === 'string')};
  } catch {return;}
}
/* A save of the person's own settings (its body, as the app sent it) from a device on the record's list: each cleared key taken out
   where it still holds the old value. null: nothing to take out, the body goes on as it came. */
export function guarded(body: string, back: Back, device: string): string | null {
  if (!back.devices.includes(device)) return null;
  try {
    const doc = JSON.parse(body) as unknown, own = prefsIn(doc);
    const stale = Object.keys(back.was).filter(key => own[key] === back.was[key]);
    if (!stale.length) return null;
    for (const key of stale) delete own[key];
    return JSON.stringify(doc);
  } catch {return null;}
}
/* Apply's record, written once their document is: the values cleared now, over any an earlier press cleared that still holds, and every
   AIOStreams app of theirs. None kept with no such app. Written as a path inside their data, never the whole of it, so a page save
   beside it keeps it (api.ts, savePerson writes what it read). */
export function keepBack(env: Env, hub: string, person: string, was: Record<string, string>, before: Back | undefined, at: number) {
  return env.DB.prepare(`UPDATE people SET data = CASE WHEN EXISTS (SELECT 1 FROM devices WHERE hub = ?1 AND person = ?2 AND app LIKE 'AIOStreams%') THEN json_set(data, '$.${BACK_KEY}',
      json_object('at', ?3, 'was', json(?4), 'devices', (SELECT json_group_array(ref) FROM devices WHERE hub = ?1 AND person = ?2 AND app LIKE 'AIOStreams%'))) ELSE json_remove(data, '$.${BACK_KEY}') END WHERE hub = ?1 AND id = ?2`)
    .bind(hub, person, at, JSON.stringify({...(before?.was ?? {}), ...was}));
}
/* A device of theirs read their settings: off the list, and the record gone once the list is empty or it is past BACK_KEEP. */
export function readBy(env: Env, hub: string, person: string, device: string, at: number) {
  return env.DB.prepare(`UPDATE people SET data = CASE WHEN json_extract(data, '$.${BACK_KEY}.at') < ?4 OR NOT EXISTS (SELECT 1 FROM json_each(data, '$.${BACK_KEY}.devices') WHERE value <> ?3)
      THEN json_remove(data, '$.${BACK_KEY}') ELSE json_set(data, '$.${BACK_KEY}.devices', (SELECT json_group_array(value) FROM json_each(data, '$.${BACK_KEY}.devices') WHERE value <> ?3)) END
    WHERE hub = ?1 AND id = ?2 AND json_type(data, '$.${BACK_KEY}') IS NOT NULL`).bind(hub, person, device, at - BACK_KEEP);
}
