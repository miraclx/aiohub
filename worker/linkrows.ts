/* Rows added by a list's link keep that list's page (src/data.ts, Row.link; learned:D-RW-5), so the row's sheet can open and copy it.
   A row added since 30 Dec 2026 is kept with it (api.ts, findList). Each one added before, at every level (the hub's Home, a group's, a
   person's), is given its link here, once (LINKS_KEPT in `runs`, from the hourly look in forget.ts), in place, nothing else of it moved:
   - Trakt and TMDB: the list's page by its id (trakt.tv/lists/<id>, themoviedb.org/list/<id>).
   - Letterboxd: its short link (boxd.it/<id>) followed to the list's page (boxdPage); where Letterboxd doesn't say, the short link itself,
     which opens the same list.
   - MDBList: asked of MDBList (/lists/<id>, its user and name) with the hub's MDBList key, or on a person's Home their own, as the list
     was looked up when it was added. No key, or a list MDBList no longer has: no link, and the row stays as it is.
   These include the four lists that were ready-made rows for Nigeria until 30 Dec 2026 (owner: "Turn the copies already on Homes into
   ordinary link rows, so nothing breaks"): stored as any row added by link is (the same id, title, kind and source), they already are
   such rows, and get their link here like the rest.
   Each Home is written only while it is as it was read (`AND data = ?`), so a save meanwhile is never undone; a save from a page opened
   before keeps the link (api.ts, cleanRows). The marker is written once every Home that can have its link has it: MDBList not answering,
   or a Home saved meanwhile, leaves it for the next hour, and only the rows still without a link are looked at again. Run again, it
   finds none. Migrations only add, so this is done here and not in one. */
import type {Env} from './util';
import {getSecret, now} from './util';
import {keyOf, mdblist, type HubKey} from './mdblist';
import {HUB_OWNER} from './native';
import {byLink, listLink} from '../src/data';
import type {HomeChange} from '../src/data';

export const LINKS_KEPT = 'once:link-rows';
/* A Letterboxd list's page from its short link (boxd.it/<id>, which Letterboxd's own Share gives), or null where Letterboxd doesn't say. */
export async function boxdPage(env: Env, code: string): Promise<string | null> {
  if (!/^[\w-]{1,60}$/.test(code)) return null;
  const got = await fetch(`${env.LETTERBOXD_SHORT ?? 'https://boxd.it'}/${code}`, {redirect: 'manual', headers: {'user-agent': 'AIOHub/1.0'}, signal: AbortSignal.timeout(10_000)}).catch(() => null);
  const page = /^https:\/\/letterboxd\.com\/[\w.-]{1,80}\/list\/[\w.-]{1,160}\/?$/.exec(got?.headers.get('location') ?? '')?.[0];
  return page ? page.replace(/\/?$/, '/') : null;
}
// A level's Home as kept: who it is (for its write) and its data.
interface Level {table: 'hubs' | 'groups' | 'people'; hub: string; id: string; data: string}
const LINKLESS = `EXISTS (SELECT 1 FROM json_each(data, '$.home') j WHERE json_type(j.value, '$.added') = 'object' AND json_type(j.value, '$.added.link') IS NULL
  AND (json_extract(j.value, '$.id') LIKE 'mdblist.%' OR json_extract(j.value, '$.id') LIKE 'trakt.list.%' OR json_extract(j.value, '$.id') LIKE 'tmdb.list.%' OR json_extract(j.value, '$.id') LIKE 'letterboxd.%'))`;
/* One pass. True when it wrote any link. */
export async function keepLinks(env: Env, at = now()): Promise<boolean> {
  const [hubs, groups, people] = await env.DB.batch([env.DB.prepare(`SELECT 'hubs' AS tbl, id AS hub, id, data FROM hubs WHERE ${LINKLESS}`),
    env.DB.prepare(`SELECT 'groups' AS tbl, hub, id, data FROM groups WHERE ${LINKLESS}`), env.DB.prepare(`SELECT 'people' AS tbl, hub, id, data FROM people WHERE ${LINKLESS}`)]);
  const levels = [...hubs.results, ...groups.results, ...people.results].map(row => {const {tbl, hub, id, data} = row as {tbl: Level['table']; hub: string; id: string; data: string}; return {table: tbl, hub, id, data};});
  let wrote = 0, left = false;
  const keys = new Map<string, string | null>(), keyFor = async (hub: string, person: string | null) => {
    const where = `${hub}\n${person ?? ''}`;
    if (!keys.has(where)) keys.set(where, keyOf(await getSecret<HubKey>(env, hub, HUB_OWNER, 'key:mdblist')) ?? (person ? (await getSecret<{key: string}>(env, hub, person, 'mdblist'))?.key ?? null : null));
    return keys.get(where)!;
  };
  for (const level of levels) {
    const kept = JSON.parse(level.data) as {home?: HomeChange[]} & Record<string, unknown>;
    let changed = false;
    for (const change of kept.home ?? []) {
      const row = change.added;
      if (!row || row.link || !byLink({id: change.id, source: row.source})) continue;
      let link: string | undefined;
      const trakt = /^trakt\.list\.(\d{1,12})$/.exec(change.id), tmdb = /^tmdb\.list\.(\d{1,12})$/.exec(change.id), boxd = /^letterboxd\.([\w-]{1,60})$/.exec(change.id), mdb = /^mdblist\.(\d{1,12})\./.exec(change.id);
      if (trakt) link = `https://trakt.tv/lists/${trakt[1]}`;
      else if (tmdb) link = `https://www.themoviedb.org/list/${tmdb[1]}`;
      else if (boxd) link = await boxdPage(env, boxd[1]) ?? `https://boxd.it/${boxd[1]}`;
      else if (mdb) {
        const key = await keyFor(level.hub, level.table === 'people' ? level.id : null);
        if (!key) continue;
        const got = await mdblist(env, key)(`/lists/${mdb[1]}`), list = (Array.isArray(got.body) ? got.body[0] : got.body) as {user_name?: string; slug?: string} | null | undefined;
        if (got.status === 404 || got.status === 403) continue;
        if (got.status !== 200) {left = true; continue;}
        link = list?.user_name && list.slug ? `https://mdblist.com/lists/${list.user_name}/${list.slug}` : undefined;
      }
      const page = listLink(change.id, link);
      if (page) {change.added = {...row, link: page}; changed = true;}
    }
    if (!changed) continue;
    const done = await env.DB.prepare(`UPDATE ${level.table} SET data = ? WHERE ${level.table === 'hubs' ? 'id = ?' : 'hub = ? AND id = ?'} AND data = ?`)
      .bind(...[JSON.stringify(kept), ...(level.table === 'hubs' ? [level.id] : [level.hub, level.id]), level.data]).run();
    if (done.meta.changes === 1) wrote++; else left = true;
  }
  if (!left) await env.DB.prepare('INSERT INTO runs (job, at, count) VALUES (?1, ?2, 1) ON CONFLICT (job) DO UPDATE SET at = excluded.at, count = runs.count + 1').bind(LINKS_KEPT, at).run();
  console.log(JSON.stringify({linkRows: {levels: levels.length, wrote, left}}));
  return wrote > 0;
}
