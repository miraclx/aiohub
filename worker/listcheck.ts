/* Whether the MDBList lists the ready-made folders and rows rest on (collections.json; SUGGESTED in data.ts) are still there and still
   hold something: a list its curator deleted or made private, or emptied, would otherwise leave a folder empty with nothing said, as
   AIOMetadata reads most of them and the hub never sees the answer. Once a week for each hub with an MDBList key, read with that key
   (/lists/<id>: its name and how many titles it holds), EACH lists a run with a cursor (`todo`) until all are done, one hub a run,
   from the cron after the ready-made rows' titles (index.ts). Kept in rows_cache (hub, '#hub', 'lists'): the lists still to read,
   what this round found so far, and what the last whole round found (`bad`), which Background work names. Public lists only, the
   same for everyone: nothing about anyone is read, sent or kept.
   A 404 or 403 is a list gone; under NEAR titles, nearly empty (Star Wars' films, a whole series at 12, stay clear of it). No answer,
   a fault on MDBList's side or anything else says nothing of the list: it is not named, only counted (`unknown`), so the round is not
   said to have found them all there. Too many calls (429) ends the run there, and the rest is read an hour later (BACK). */
import type {Env} from './util';
import {getSecret, now} from './util';
import {keyOf, mdblist, type HubKey} from './mdblist';
import {SUGGESTED} from '../src/data';
import shipped from './collections.json';

const HUB = '#hub', KIND = 'lists', WEEK = 7 * 86400, BACK = 3600, EACH = 25, NEAR = 10;
/* Every list by its MDBList id, with what it is called where it shows ("Genres: Anime"), each id once. */
export const CURATED: Map<number, string> = (() => {
  const out = new Map<number, string>(), add = (id: number, name: string) => {if (id > 0 && !out.has(id)) out.set(id, name);};
  for (const row of shipped as unknown as {title: string; folders: {title: string; parts: {catalog?: {id?: string}}[]}[]}[]) for (const folder of row.folders) for (const part of folder.parts) add(Number(/^mdblist\.(\d+)$/.exec(part.catalog?.id ?? '')?.[1]), `${row.title}: ${folder.title}`);
  for (const item of SUGGESTED) for (const {title, part} of item.parts) if ('mdblist' in part) add(part.mdblist, item.parts.length > 1 ? `${item.title}: ${title}` : item.title);
  return out;
})();
/* `todo`: ids still to read this round; `found`, `missing`: what it found so far, and how many did not answer; `bad`, `unknown`: the
   same of the last whole round, `checked` when it ended; `ran`: the last run. */
interface Round {next?: number; todo?: number[]; found?: string[]; missing?: number; bad?: string[]; unknown?: number; checked?: number; ran?: number}
const read = (text: string | null | undefined): Round => {try {return JSON.parse(text ?? '') as Round ?? {};} catch {return {};}};
/* One hub's next part of its round. True when it took the run. */
export async function listcheck(env: Env): Promise<boolean> {
  const at = now(), due = await env.DB.prepare(`SELECT h.id, c.items FROM hubs h JOIN secrets s ON s.hub = h.id AND s.owner = ?1 AND s.kind = 'key:mdblist' LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ?1 AND c.kind = ?2
    WHERE coalesce(json_extract(CASE WHEN json_valid(c.items) THEN c.items END, '$.next'), 0) <= ?3 ORDER BY coalesce(c.at, 0), h.id LIMIT 1`).bind(HUB, KIND, at).first<{id: string; items: string | null}>();
  if (!due) return false;
  const round = read(due.items), key = keyOf(await getSecret<HubKey>(env, due.id, HUB, 'key:mdblist'));
  if (!round.todo?.length) Object.assign(round, {todo: [...CURATED.keys()], found: [], missing: 0});
  const ask = mdblist(env, key ?? ''), todo = round.todo!, found = round.found ??= [];
  let busy = false;
  for (let n = 0; n < EACH && todo.length && key; n++) {
    const id = todo[0], got = await ask(`/lists/${id}`);
    if ((busy = got.status === 429)) break;
    todo.shift();
    const list = Array.isArray(got.body) ? got.body[0] as {items?: unknown} | undefined : got.body as {items?: unknown} | null, name = CURATED.get(id)!;
    if (got.status === 404 || got.status === 403) found.push(`${name} (gone)`);
    else if (got.status === 200 && typeof list?.items === 'number' && list.items < NEAR) found.push(`${name} (${list.items === 1 ? '1 title' : `${list.items} titles`})`);
    else if (got.status !== 200 || typeof list?.items !== 'number') round.missing = (round.missing ?? 0) + 1;
  }
  const done = !todo.length || !key;
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(due.id, HUB, KIND, at, JSON.stringify(done ? {next: at + WEEK, ...(key ? {bad: found, unknown: round.missing ?? 0, checked: at} : {bad: round.bad, unknown: round.unknown, checked: round.checked}), ran: at} : {...round, next: busy ? at + BACK : at, ran: at})).run();
  return !!key;
}
