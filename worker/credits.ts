/* What each start of something new is owed to, worked out once a day for every hub (learned:D-RC-1): the record any comparison of
   rows, and the next ranker, learn from. One hub every ten minutes, the day before's, once.

   - A start of something new: a sitting begun that day (sittings_hub_started) of a title they had never sat down to before (their own
     sittings of it, by the first nine bytes of its id: an episode of a show they had begun is not new), by its tag (shown.ts, tagOf).
   - How they got to it (`how`), by what listed it last before the start, that day or the one before (shown.ts): `row`, a Home row
     (`row`, its library id; `position`, its place in the row's first titles); `search`, the app's own search; `continue`, Continue
     Watching or Next Up; `similar`, a title's More like this; `person`, a person's page; `browse`, a genre's or a studio's; `unknown`,
     nothing the hub heard listed it (a link, another app, a search the hub never saw). A search that found it in the half hour before
     comes first, whatever was listed after. Only the hub's own hearing: nothing guessed.
     A row's own pages past its first (a library opened whole) are the row's. Only a start by `row`, `similar` or `unknown` is one a
     recommender could have offered: a search is found on purpose and a continuation carried on with, so neither counts for or
     against a row (`scored`).
   - Its page (`rule`): `opened`, opened in the half hour before; else `listed`, listed by something above; else `none`. Every row and
     way that listed it is kept with it (`candidates`), so a later look can weigh them.
   - Its row's kind (`family`): a daily pick's place (`daily.<kind>`, while the picks kept are still that day's), one of the rows the
     hub serves them (rows.ts, SERVED: `watchlist`, `recently-watched`, `recommended-movies` and the rest), one of the rows named in
     data.ts (native.ts, rowCatalogs: `trending-movies`, `top-series`, `popular-movies` and the rest), else `other` (a list of their
     own, a collection's folder); for another way, the way; `none` when nothing listed it.
   - `others`: how many other people in the hub had sat down to the same title in the 14 days before it was started. A title
     spreading from one person to the next is started from no row at all; this is how that shows.
   - Each row's day for each person (row_days): its loads, the opens of its titles, the starts owed to it.
   - The hub's day (start_days; learned:D-RC-2): how many new titles were started, and how many from a Home row, Continue Watching or
     Next Up, a search, another way in an app, or a way unheard. Counts only. The share from Home against search, over the last 7 days,
     is the headline of how good Home is: it should rise.
   - Each person's Home order for the day (home_days, written by the setups sync: native.ts, homeOrder): a day with none is given the
     latest before it, so every day of everyone still in the hub has one.
   - Where each person watches is worked out again (where.ts), for the rows and picks that go by it.
   Noted done for the hub in rows_cache ('#hub', 'credits': the day, when, how many starts, how many by a row, a search and a
   continuation, and how many others had started first; the last 7 days' starts, from Home and searched; how many people's country
   changed), which Hub, General, Background work shows. What is past its keep goes with the rest of what the hub forgets (forget.ts).
   Nothing here goes outside; it is all the person's, by hub and person, and goes with them (worker/api.ts, the removal). */
import type {Env} from './util';
import {dayOf, now, oldestFirst} from './util';
import type {Pick} from './foryou';
import {limitOf} from './foryou';
import {HUB_OWNER, placeCatalog, rowCatalogs} from './native';
import {SERVED, customId} from './rows';
import {viewId} from './kept';
import {WAYS, tagOf} from './shown';
import {whereTheyWatch} from './where';

export const CREDITS = 'credits';
const DAY = 86400, OPENED = 1800, SPREAD = 14 * DAY;
const read = <T>(text: string | null | undefined, or: T): T => {try {return (JSON.parse(text ?? '') as T) ?? or;} catch {return or;}};
const bare = (id: string) => id.replace(/-/g, '').toLowerCase();

/* One hub whose day before is not yet worked out (from midnight UTC, so before that day's picks are replaced), beside a run's own
   work (steps.ts). True when one was. */
export async function creditsStep(env: Env, time: number): Promise<boolean> {
  const day = dayOf(time / 1000 - DAY);
  const hubs = (await env.DB.prepare('SELECT h.id, c.items AS done FROM hubs h LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ? AND c.kind = ?').bind(HUB_OWNER, CREDITS).all<{id: string; done: string | null}>()).results;
  const due = oldestFirst(hubs.filter(hub => read<{day?: string}>(hub.done, {}).day !== day), hub => read<{at?: number}>(hub.done, {}).at ?? 0);
  if (!due.length) return false;
  await creditDay(env, due[0].id, day);
  return true;
}

interface Sat {person: string; item: string; started: number}
interface Start extends Sat {tag: string}
interface Listed {person: string; day: string; row: string; list: string; first: number; last: number; loads: number}
/* The names of the rows a library id may be (above), the same for every person but their daily picks. */
let named: Promise<Map<string, string>> | undefined;
const namedRows = () => named ??= (async () => {
  const out = new Map<string, string>();
  for (const one of rowCatalogs()) out.set(bare(await viewId(one.type, one.id)), one.row);
  for (const [row, served] of Object.entries(SERVED)) out.set(bare(await viewId(served.type, customId(served))), row);
  return out;
})();
/* The day's credits and row-days for one hub (above). */
export async function creditDay(env: Env, hub: string, day: string) {
  const from = Date.parse(`${day}T00:00:00Z`) / 1000, to = from + DAY, before = dayOf(from - DAY);
  const [sat, shownRows, lists, openRows, picks] = await env.DB.batch([
    env.DB.prepare('SELECT person, item, started FROM sittings WHERE hub = ? AND started >= ? AND started < ? ORDER BY started').bind(hub, from - SPREAD, to),
    env.DB.prepare('SELECT person, day, row, list, first, last, loads FROM shown WHERE hub = ? AND day >= ? AND day <= ?').bind(hub, before, day),
    env.DB.prepare('SELECT person, list, titles FROM shown_lists WHERE hub = ? AND day >= ? AND day <= ?').bind(hub, before, day),
    env.DB.prepare('SELECT person, title, at FROM opens WHERE hub = ? AND at >= ? AND at < ?').bind(hub, from - OPENED, to),
    env.DB.prepare('SELECT person, picks, day FROM foryou WHERE hub = ?').bind(hub)]);
  // The starts of something new: each person's first sitting of a title that day, and none of it before.
  const sittings = (sat.results as Sat[]).map(row => ({...row, tag: tagOf(row.item)})).filter(row => row.tag), firsts = new Map<string, Start>();
  for (const row of sittings) {const key = `${row.person}/${row.tag}`; if (row.started >= from && !firsts.has(key)) firsts.set(key, row);}
  const starts = [...firsts.values()], prefix = (item: string) => bare(item).slice(0, 18);
  const earlier = starts.length ? await env.DB.batch(starts.map(one => env.DB.prepare("SELECT 1 FROM sittings WHERE hub = ? AND person = ? AND CAST(replace(lower(item), '-', '') AS TEXT) >= ? AND CAST(replace(lower(item), '-', '') AS TEXT) < ? AND started < ? LIMIT 1")
    .bind(hub, one.person, prefix(one.item), `${prefix(one.item)}g`, from))) : [];
  const fresh = starts.filter((_, n) => !earlier[n].results.length);
  // The kinds of the rows listed, by library id (above).
  const family = new Map(await namedRows());
  for (const row of picks.results as {person: string; picks: string; day: string}[]) {
    const limit = row.day === day ? await limitOf(env, hub, row.person) : null, mine = read<Record<string, Pick>>(row.picks, {});
    if (!limit) continue;
    for (const [place, pick] of Object.entries(mine)) {const made = placeCatalog(place, mine, limit); if (made) family.set(bare(await viewId(made.type, made.id)), `daily.${pick.kind}`);}
  }
  const titlesOf = new Map((lists.results as {person: string; list: string; titles: string}[]).map(row => [`${row.person}/${row.list}`, read<string[]>(row.titles, [])]));
  const shown = shownRows.results as Listed[], opens = openRows.results as {person: string; title: string; at: number}[];
  // Each start, owed as above, with how many others had started it in the fortnight before. What listed it last before the start
  // leads: its last write if that came before, else its first (what came between was only counted). A search that found it in the
  // half hour before leads whatever came after it: a Home listed again on the way back is not how they found it.
  const ways = new Set<string>(WAYS), seenAt = (row: Listed, at: number) => (row.last <= at ? row.last : row.first) + (row.row === 'search' && at - (row.last <= at ? row.last : row.first) <= OPENED ? DAY : 0);
  const credits = fresh.map(one => {
    const listedBy = shown.filter(row => row.person === one.person && row.first <= one.started && (titlesOf.get(`${row.person}/${row.list}`) ?? []).includes(one.tag)).sort((a, b) => seenAt(b, one.started) - seenAt(a, one.started));
    const opened = opens.some(open => open.person === one.person && open.title === one.tag && open.at <= one.started && open.at >= one.started - OPENED);
    const lead = listedBy[0], how = !lead ? 'unknown' : ways.has(lead.row) ? lead.row : 'row', byRow = how === 'row';
    const position = lead ? (titlesOf.get(`${lead.person}/${lead.list}`) ?? []).indexOf(one.tag) : 0;
    const others = new Set(sittings.filter(row => row.person !== one.person && row.tag === one.tag && row.started < one.started && row.started >= one.started - SPREAD).map(row => row.person)).size;
    return {...one, how, scored: how !== 'search' && how !== 'continue', row: byRow ? lead.row : '', family: !lead ? 'none' : byRow ? family.get(lead.row) ?? 'other' : how, position,
      candidates: [...new Set(listedBy.map(row => row.row))], rule: opened ? 'opened' : lead ? 'listed' : 'none', others};
  });
  // Each row's day for each person.
  const rowDays = new Map<string, {person: string; row: string; loads: number; opens: number; starts: number; titles: Set<string>}>();
  for (const row of shown.filter(item => item.day === day && !ways.has(item.row))) {
    const key = `${row.person}/${row.row}`, had = rowDays.get(key) ?? {person: row.person, row: row.row, loads: 0, opens: 0, starts: 0, titles: new Set<string>()};
    had.loads += row.loads; for (const tag of titlesOf.get(`${row.person}/${row.list}`) ?? []) had.titles.add(tag); rowDays.set(key, had);
  }
  for (const had of rowDays.values()) had.opens = new Set(opens.filter(open => open.person === had.person && open.at >= from && had.titles.has(open.title)).map(open => open.title)).size;
  for (const credit of credits) if (credit.row) {const had = rowDays.get(`${credit.person}/${credit.row}`); if (had) had.starts++;}
  const writes = [
    ...credits.map(one => env.DB.prepare('INSERT OR REPLACE INTO credits (hub, person, title, event, at, day, how, scored, row, family, position, candidates, rule, others) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(hub, one.person, one.tag, String(one.started), one.started, day, one.how, one.scored ? 1 : 0, one.row, one.family, one.position, JSON.stringify(one.candidates), one.rule, one.others)),
    ...[...rowDays.values()].map(one => env.DB.prepare('INSERT OR REPLACE INTO row_days (hub, person, day, row, family, loads, opens, starts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(hub, one.person, day, one.row, family.get(one.row) ?? 'other', one.loads, one.opens, one.starts))];
  for (let n = 0; n < writes.length; n += 50) await env.DB.batch(writes.slice(n, n + 50));
  // The hub's day, by how each new title was found (above), and each Home's order carried to the day where no sync noted one.
  const count = (...hows: string[]) => credits.filter(one => hows.includes(one.how)).length;
  const [, , week] = await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO start_days (hub, day, starts, home, continued, searched, elsewhere, unknown) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(hub, day, credits.length, count('row'), count('continue'), count('search'), count('similar', 'person', 'browse'), count('unknown')),
    env.DB.prepare(`INSERT INTO home_days (hub, person, day, rows, count, at) SELECT hub, person, ?2, rows, count, at FROM (SELECT p.hub AS hub, p.id AS person,
      ${['rows', 'count', 'at'].map(col => `(SELECT h.${col} FROM home_days h WHERE h.hub = p.hub AND h.person = p.id AND h.day < ?2 ORDER BY h.day DESC LIMIT 1) AS ${col}`).join(', ')}
      FROM people p WHERE p.hub = ?1 AND p.left_at = 0) WHERE rows IS NOT NULL ON CONFLICT (hub, person, day) DO NOTHING`).bind(hub, day),
    env.DB.prepare('SELECT coalesce(sum(starts), 0) AS starts, coalesce(sum(home), 0) AS home, coalesce(sum(searched), 0) AS searched FROM start_days WHERE hub = ? AND day >= ? AND day <= ?').bind(hub, dayOf(from - 6 * DAY), day)]);
  const where = await whereTheyWatch(env, hub, from + DAY);
  await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items')
    .bind(hub, HUB_OWNER, CREDITS, now(), JSON.stringify({day, at: now(), starts: credits.length, owed: credits.filter(one => one.row).length, searched: credits.filter(one => one.how === 'search').length,
      continued: credits.filter(one => one.how === 'continue').length, spread: credits.filter(one => one.others).length, rows: rowDays.size, week: week.results[0], moved: where.changed})).run();
}
