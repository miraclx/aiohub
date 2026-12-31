/* Four settings every AIOStreams app starts with on a hub (owner, 31 Dec 2026: learned:D-PL-2), each person's own choice over them:
     heroMode 'follow'     Settings, Browsing, Home, Hero: the big picture at the top of Home follows the selected card (the app's own
                           default rotates through the row).
     autoPlayFirst '1'     Auto-play the first version: Play starts the first version at once; holding OK, or a card menu's Choose a
                           version, still opens the list.
   Two more are device settings, kept on each device rather than with the person, so their default for everyone sits under `d:` and
   is JSON (false as "false"); a value the device has stored wins over it (store.ts, device(): read):
     d:aiostreams-web-interface-trailer-sound 'false'
                           Trailer sound: trailers play silent until one is opened whole with Up (the app's own default is on on a TV).
     d:aiostreams-web-interface-card-previews 'false'
                           Card previews: resting on a poster no longer grows it into a wide preview playing its trailer (the app's
                           own default is on).
   How the app reads defaults for everyone (AIOStreams web 2.39.4: lib/jellyfin/session.tsx, SessionProvider; lib/settings/store.ts,
   syncPreferences): the signed-in user says `aiostreams.everyone`, an id; the app then reads, beside the person's own
   GET /DisplayPreferences/aiostreams-web?client=aiostreams-web&userId=<their id>, the same document for that id, takes its CustomPrefs
   (synced keys as they are, a device setting's default under `d:<key>`) and lays the person's own over them. A flag is "1" or "0", a
   choice its option ("follow"); a value the person never set is not in their document, so everyone's shows through.
   - The id: the hub's own, one a hub (everyoneOf: hashed from the hub's id, so neither it nor any upstream id is shown), in every
     user an app reads (signing in, /Users/Me, /Users/{id}, /Users, a circle's picker and switch: front.ts).
   - The document for it is answered by the hub, never asked of the person's own setup: AIOMetadata keeps preferences by setup and
     reads no userId, so it would answer (and store) the person's own. On AIOStreams' own server (someone not yet on a setup of their
     own), which keeps an everyone document of its own under its own id (the hub's sign-in says it: Seat.everyone), that one is read
     and laid over the hub's four, so what a server's manager set there wins (everyoneDoc).
   - Read only: a write naming the hub's id is refused, 403, as AIOStreams refuses anyone but its owner, and nothing is stored; the
     app offers everyone's settings only to an owner, which nobody is here (the hub's users say owner false; on AIOStreams' server
     each person is a profile, never its owner), and its save ignores a failure. */
import {sha} from './util';

export const APP_DEFAULTS: Readonly<Record<string, string>> = {
  heroMode: 'follow', autoPlayFirst: '1', 'd:aiostreams-web-interface-trailer-sound': 'false', 'd:aiostreams-web-interface-card-previews': 'false',
};
/* The document and client the AIOStreams app keeps its settings under. */
export const PREFS_ID = 'aiostreams-web';
const ids = new Map<string, string>();
/* The hub's everyone id: 32 hex, as a Jellyfin user id is, the same for every app on the hub. */
export async function everyoneOf(hub: string): Promise<string> {
  const known = ids.get(hub); if (known) return known;
  const id = (await sha(`aiostreams-everyone:${hub}`)).slice(0, 32);
  if (ids.size > 5000) ids.clear(); ids.set(hub, id); return id;
}
/* A user an app reads, saying the hub's everyone id (anything else of its `aiostreams` as it came). */
export function withEveryone(user: unknown, id: string) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) return;
  const said = (user as {aiostreams?: unknown}).aiostreams;
  (user as {aiostreams: object}).aiostreams = {...(said && typeof said === 'object' && !Array.isArray(said) ? said : {}), everyone: id};
}
/* Whether a request is for a document of the hub's everyone id: /DisplayPreferences/{id} with userId (any case of the name, any
   dashes or case in the id) the hub's. */
export function everyoneAsked(url: URL, lower: string, id: string) {
  if (!lower.startsWith('/displaypreferences/')) return false;
  for (const [name, value] of url.searchParams) if (name.toLowerCase() === 'userid' && value.replace(/-/g, '').toLowerCase() === id) return true;
  return false;
}
/* The document an app reads for the hub's everyone id: the hub's four for the app's settings, under what a server's own everyone
   document says (`kept`: its answer, or null), in the shape a server answers it (AIOStreams' DisplayPreferences, AIOMetadata's). */
export function everyoneDoc(prefsId: string, client: string, kept: unknown) {
  const theirs = kept && typeof kept === 'object' && !Array.isArray(kept) ? kept as Record<string, unknown> : {};
  const custom = theirs.CustomPrefs && typeof theirs.CustomPrefs === 'object' && !Array.isArray(theirs.CustomPrefs) ? theirs.CustomPrefs as Record<string, unknown> : {};
  return {
    SortBy: 'SortName', SortOrder: 'Ascending', RememberIndexing: false, RememberSorting: false, PrimaryImageHeight: 250, PrimaryImageWidth: 250,
    ScrollDirection: 'Horizontal', ShowBackdrop: true, ShowSidebar: false, ...theirs, Id: prefsId, Client: client || 'emby',
    CustomPrefs: {...(prefsId === PREFS_ID ? APP_DEFAULTS : {}), ...custom},
  };
}
