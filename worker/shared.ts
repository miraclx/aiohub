/* Lists shared with the hub. A person (anyone in the hub, its manager among them when they are a person in it too) can share one of
   their own Trakt lists with everyone in their hub, from their own page: never with picked people, and never anyone else's list.
   - What is kept (shared_lists, migration 0051): the hub, the sharer, the list's Trakt id, its name as their Trakt last gave it,
     and a random id (`id`) the others' Homes know it by (data.ts, SHARED: `shared.<id>`). The random id says nothing of whose it
     is or which list, and it means something only in its own hub: every read here goes by hub and id together, so a list shared
     in one hub is never seen or served in another, whatever id is asked for.
   - Who sees it: everyone else in the same hub, among the rows they can add to their Home, named "<list> · from <sharer>", off
     until they (or their manager, on their Home) switch it on (data.ts, rowsOf). They are told its id, its name and the sharer's
     name, nothing more: not the sharer's id, not the list's Trakt id, never their login.
   - How it is served: by the hub, reading the list with the SHARER's own Trakt login (rows.ts, fill), so it works for someone
     without Trakt and for a private list. It is read and kept once per hub, sharer and list (the sharer's own copy of the list,
     `list_mine_<id>` in rows_cache), whoever asks. Each person's content limit still applies to what they are handed (limit.ts).
   - When it goes: the sharer stops sharing it, disconnects Trakt (trakt.ts, forgetTrakt), deletes the list on Trakt (seen when
     their own lists are read: api.ts, ownLists, or when Trakt says the list is not there: rows.ts), or leaves the hub (the same
     forgetTrakt, with the hub's other tables). A share whose sharer has no Trakt connection is never listed or served even
     before it is removed. Its row leaves everyone's Home at once, and their setups at the next sync like any row taken away; a
     sync of the hub is asked for (foryou.ts, flag) so that comes within minutes.
   No outside call is made here. */
import type {Shared} from '../src/data';
import type {Env} from './util';
import {newId, now} from './util';
import {LINK} from './trakt';

// The most lists one person can share in a hub.
export const MOST_SHARED = 20;
/* Every list shared in a hub whose sharer is still in it with Trakt connected, oldest shared first: one statement, for a batch. */
export const sharesQuery = (env: Env, hub: string) => env.DB.prepare(`SELECT s.id, s.person, s.list, s.name, p.name AS sharer FROM shared_lists s JOIN people p ON p.hub = s.hub AND p.id = s.person
  WHERE s.hub = ? AND ? AND EXISTS (SELECT 1 FROM secrets k WHERE k.hub = s.hub AND k.owner = s.person AND k.kind = ?) ORDER BY s.at, s.id`).bind(hub, env.TRAKT_CLIENT_ID ? 1 : 0, LINK);
type ShareRow = {id: string; person: string; list: string; name: string; sharer: string};
/* What that statement gave, as the site is told it (data.ts, Shared): `by` and `list` only where `whose` says (the sharer
   themselves, or the manager for `by`). */
export const sharesFrom = (rows: unknown[], whose: (person: string) => {by?: boolean; list?: boolean} = () => ({by: true, list: true})): Shared[] =>
  (rows as ShareRow[]).map(row => {const shown = whose(row.person); return {id: `shared.${row.id}`, title: row.name, from: row.sharer, ...(shown.by ? {by: row.person} : {}), ...(shown.list ? {list: `trakt-mine.${row.list}`} : {})};});
/* One shared list by its id in this hub, for serving it: whose it is and its Trakt id. null when there is none here. */
export const shareOf = (env: Env, hub: string, id: string) => env.DB.prepare(`SELECT s.person, s.list FROM shared_lists s WHERE s.hub = ? AND s.id = ? AND ?
  AND EXISTS (SELECT 1 FROM people p WHERE p.hub = s.hub AND p.id = s.person) AND EXISTS (SELECT 1 FROM secrets k WHERE k.hub = s.hub AND k.owner = s.person AND k.kind = ?)`).bind(hub, id, env.TRAKT_CLIENT_ID ? 1 : 0, LINK).first<{person: string; list: string}>();
/* Sharing one of their own lists (its Trakt id and name), or naming it anew: the same id as before when it was shared already. */
export const share = (env: Env, hub: string, person: string, list: string, name: string) => env.DB.prepare(`INSERT INTO shared_lists (hub, person, list, id, name, at) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (hub, person, list) DO UPDATE SET name = excluded.name`).bind(hub, person, list, newId().slice(0, 12), name.slice(0, 80), now());
/* Not shared any more: one list of theirs (unshare), or every one of theirs not among `lists` (unshareGone: deleted on Trakt). */
export const unshare = (env: Env, hub: string, person: string, list: string) => env.DB.prepare('DELETE FROM shared_lists WHERE hub = ? AND person = ? AND list = ?').bind(hub, person, list);
export const unshareGone = (env: Env, hub: string, person: string, lists: string[]) => env.DB.prepare('DELETE FROM shared_lists WHERE hub = ? AND person = ? AND list NOT IN (SELECT value FROM json_each(?))').bind(hub, person, JSON.stringify(lists));
/* Their shared lists' names as their Trakt has them now (a list renamed there is renamed for everyone), in one statement. */
export const renamed = (env: Env, hub: string, person: string, lists: {list: string; name: string}[]) => env.DB.prepare(`UPDATE shared_lists SET name = (SELECT substr(json_extract(value, '$.name'), 1, 80) FROM json_each(?3) WHERE json_extract(value, '$.list') = shared_lists.list)
  WHERE hub = ?1 AND person = ?2 AND list IN (SELECT json_extract(value, '$.list') FROM json_each(?3))`).bind(hub, person, JSON.stringify(lists));
