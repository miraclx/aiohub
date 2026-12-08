/* Lists shared with the hub. A person (anyone in the hub, its manager among them when they are a person in it too) can share any
   of their own Trakt lists, and any list they liked on Trakt, with everyone in their hub, one list at a time, from the Trakt card
   on their own Accounts page (a switch per list). Never with picked people, and never for someone else.
   - What is kept (shared_lists, migration 0051): the hub, the sharer, the list as their lists rows know it (trakt-mine.<id> or
     trakt-liked.<id>), its name as their Trakt last gave it, a random id it is served under (`id`), and a random id for the
     sharer (`sharer`), the same for each of their lists. Both mean something only in their own hub: every read here goes by hub
     and id together, so a list shared in one hub is never seen or served in another, whatever id is asked for.
   - What everyone else in the hub gets: offered in Add row, on no Home until added (by them, or by their manager on their Home, the
     hub's Home or a group's, where it reaches everyone who follows that Home, as any row there does): ONE row per sharer, "Shared
     by <name>" (data.ts, sharesFor: shared-by.<sharer id>), or any of the lists as a row of its own (shared.<list's served id>, the
     same catalog its tile opens). The one row is a collection with a wide tile for each list they shared (native.ts, homeOf),
     pictured like their own lists rows (shelf.ts: the cron works out the sharer's lists and pictures ahead, for anyone who shares
     as for anyone with a lists row on). A list shared later is a new tile by itself, one unshared goes, and with nothing shared the
     row goes, from every Home that had it (data.ts: rowsOf for a person's, sharesOn for the hub's and a group's).
   - The sharer is never offered their own. One that reaches them from the hub's or their group's Home (and stays, when they make
     that Home their own) shows each list once: a list their My lists or Lists I liked row there shows already is left out of it
     (data.ts, onceOn), and with nothing left it is not sent, their page saying why. So nobody sees a list of theirs twice, and the
     manager can still put a sharer's lists before everyone. Only the Worker and the sharer know which list each is, so the
     manager's view of the sharer's Home shows the row whole (learned:D-SH-1).
   - What anyone is told: the row's id, the sharer's name, each list's served id, name and picture, whichever Home it is on. Not the
     sharer's id (only the manager and the sharer get that), not which Trakt list it is (only the sharer), never their login.
   - How a tile is served: by the hub, reading the list as the sharer's own (rows.ts, fill: list_shared_<id>), with their login,
     so it works for someone without Trakt and for a private list of theirs. It is read and kept once per hub, sharer and list
     (the sharer's own copy, `list_mine_<id>` or `list_liked_<id>` in rows_cache), whoever asks. Each person's content limit
     still applies to what they are handed (limit.ts), whichever Home the row came from. The hub's and the groups' own setups,
     which no app reads, never hold one (homeOf sends it only to a person's setup).
   - When a list goes: the sharer stops sharing it, disconnects Trakt (trakt.ts, forgetTrakt), it is deleted or made private on
     Trakt (seen when their own lists are read: api.ts, ownLists; or when Trakt says it is not there: rows.ts), or they leave the
     hub (the same forgetTrakt, with the hub's other tables). A share whose sharer has no Trakt connection is never listed or
     served even before it is removed. The hub's setups are then due to be brought in step (foryou.ts, flag), so the apps follow
     within minutes.
   No outside call is made here. */
import type {Shared} from '../src/data';
import type {Env} from './util';
import {newId, now} from './util';
import {LINK} from './trakt';

// The most lists one person can share in a hub.
export const MOST_SHARED = 20;
/* A list that can be shared: one of their own on Trakt, or one they liked there, as their lists rows know it. */
export const SHAREABLE = /^trakt-(mine|liked)\.(\d{1,12})$/;
/* Every list shared in a hub whose sharer is still in it with Trakt connected, oldest shared first, with the sharer's lists as
   their lists rows keep them (shelf.ts), for the pictures: one statement, for a batch. */
export const sharesQuery = (env: Env, hub: string) => env.DB.prepare(`SELECT s.id, s.sharer, s.person, s.list, s.name, p.name AS who, c.items AS shelf FROM shared_lists s
  JOIN people p ON p.hub = s.hub AND p.id = s.person LEFT JOIN rows_cache c ON c.hub = s.hub AND c.person = s.person AND c.kind = 'shelf'
  WHERE s.hub = ? AND ? AND EXISTS (SELECT 1 FROM secrets k WHERE k.hub = s.hub AND k.owner = s.person AND k.kind = ?) ORDER BY s.at, s.rowid`).bind(hub, env.TRAKT_CLIENT_ID ? 1 : 0, LINK);
type ShareRow = {id: string; sharer: string; person: string; list: string; name: string; who: string; shelf: string | null};
/* What that statement gave, a sharer at a time, in the order they first shared: everything, for the Worker. */
export function sharesFrom(rows: unknown[]): Shared[] {
  const out: Shared[] = [];
  for (const row of rows as ShareRow[]) {
    let cover = '';
    try {cover = (JSON.parse(row.shelf ?? '[]') as {id: string; cover?: string}[]).find(list => list.id === row.list)?.cover ?? '';} catch {cover = '';}
    let share = out.find(item => item.by === row.person);
    if (!share) out.push(share = {id: `shared-by.${row.sharer}`, from: row.who, by: row.person, lists: []});
    share.lists.push({id: `shared.${row.id}`, title: row.name, cover, list: row.list});
  }
  return out;
}
/* The same as a page is told it: to a person, whose each is only for their own, and which list each is only of their own; to the
   manager (`viewer` null), whose each is, never which list. */
export const sharesShown = (shares: Shared[], viewer: string | null): Shared[] => shares.map(share => share.by === viewer ? share
  : {id: share.id, from: share.from, ...(viewer ? {} : {by: share.by}), lists: share.lists.map(({list: _, ...rest}) => rest)});
/* One shared list by its served id in this hub: whose it is and which list. null when there is none here. */
export const shareOf = (env: Env, hub: string, id: string) => env.DB.prepare(`SELECT s.person, s.list FROM shared_lists s WHERE s.hub = ? AND s.id = ? AND ?
  AND EXISTS (SELECT 1 FROM people p WHERE p.hub = s.hub AND p.id = s.person) AND EXISTS (SELECT 1 FROM secrets k WHERE k.hub = s.hub AND k.owner = s.person AND k.kind = ?)`).bind(hub, id, env.TRAKT_CLIENT_ID ? 1 : 0, LINK).first<{person: string; list: string}>();
/* Sharing one of their lists (as SHAREABLE has it) under its name, or naming it anew: the same ids as before when it was shared
   already, and the sharer's id their other lists have, else a new one. */
export const share = (env: Env, hub: string, person: string, list: string, name: string) => env.DB.prepare(`INSERT INTO shared_lists (hub, person, list, id, sharer, name, at)
  VALUES (?1, ?2, ?3, ?4, coalesce((SELECT sharer FROM shared_lists WHERE hub = ?1 AND person = ?2 LIMIT 1), ?5), ?6, ?7) ON CONFLICT (hub, person, list) DO UPDATE SET name = excluded.name`)
  .bind(hub, person, list, newId().slice(0, 12), newId().slice(0, 12), name.slice(0, 80), now());
/* Not shared any more: one list of theirs (unshare), or every one of theirs not among `lists` (unshareGone: gone from their Trakt). */
export const unshare = (env: Env, hub: string, person: string, list: string) => env.DB.prepare('DELETE FROM shared_lists WHERE hub = ? AND person = ? AND list = ?').bind(hub, person, list);
export const unshareGone = (env: Env, hub: string, person: string, lists: string[]) => env.DB.prepare('DELETE FROM shared_lists WHERE hub = ? AND person = ? AND list NOT IN (SELECT value FROM json_each(?))').bind(hub, person, JSON.stringify(lists));
/* Their shared lists' names as their Trakt has them now (a list renamed there is renamed for everyone), in one statement. */
export const renamed = (env: Env, hub: string, person: string, lists: {list: string; name: string}[]) => env.DB.prepare(`UPDATE shared_lists SET name = (SELECT substr(json_extract(value, '$.name'), 1, 80) FROM json_each(?3) WHERE json_extract(value, '$.list') = shared_lists.list)
  WHERE hub = ?1 AND person = ?2 AND list IN (SELECT json_extract(value, '$.list') FROM json_each(?3))`).bind(hub, person, JSON.stringify(lists));
