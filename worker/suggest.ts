/* "Because you watched or saved": which suggested rows (SUGGESTED in data.ts) a person's own watching points to. Only ever for that one
   person, on their own page, from one query over their own plays here and their own Trakt watchlist and history as the hub last
   read them (rows_cache). Never pooled across people.
   Which titles a row holds is learnt from the row's own sources, the ones it is served from, so every title counts and new ones come
   in by themselves (a hand-kept list of famous titles missed most of them): TMDB collections and discover queries, asked with the
   hub's TMDB key, and MDBList lists, read from their public export by name with no key. Once a week for each hub (`titles`, from
   the cron, one hub a run), kept in rows_cache (hub, '#hub', 'titles') by key. Keys are IMDb ids, and TMDB ids as
   m:<movie> or s:<show> (TMDB numbers movies and shows separately). At most 23 calls a week per hub. */
import type {Env} from './util';
import {getSecret, now} from './util';
import {NODES} from '../src/graph';
import {publicList} from './mdblist';
import {KIDS_IDS, SUGGESTED} from '../src/data';
import type {Part} from '../src/data';
import {SERIES_OF, askFor, readAhead, series, tmdb} from './foryou';
import type {Ask} from './foryou';

const HUB = '#hub', KIND = 'titles', WEEK = 7 * 86400, AGAIN = 6 * 3600, PAGES = 5, CALLS = NODES.titles.calls;
// The worlds and studios, not the kids' channels and animation studios (whole networks and companies, there for children: KIDS_IDS).
const pointed = (item: {id: string; section: string}) => (item.section === 'worlds' || item.section === 'studios') && !KIDS_IDS.has(item.id);
// AIOMetadata works out its date tokens each day; here a query is asked as of today.
const dated = (params: Record<string, string>) => Object.fromEntries(Object.entries(params).map(([name, value]) => [name, value.startsWith('__tmdb_date__') ? new Date().toISOString().slice(0, 10) : value]));
const LEARNT_OF = (part: Extract<Part, {discover: string}>, page: number) => ['learnt', `discover/${part.type === 'movie' ? 'movie' : 'tv'}?${new URLSearchParams({...dated(part.params), page: String(page)})}`] as const;
async function keysOf(ask: Ask, part: Part): Promise<string[] | null> {
  // Letterboxd rows are curated lists, not learnt for "Because you watched" (only worlds and studios are).
  if ('letterboxd' in part) return null;
  // For you's reading of a film series, as it keeps it under the same key (foryou.ts, SHAPES).
  if ('collection' in part) return (await series(ask, part.collection))?.parts.map(item => `m:${item.id}`) ?? null;
  if ('discover' in part) {
    const out: string[] = [], letter = part.type === 'movie' ? 'm' : 's';
    for (let page = 1; page <= PAGES; page++) {
      const got = await tmdb(ask, ...LEARNT_OF(part, page), body => ({ids: ((body as {results?: {id?: number}[]}).results ?? []).map(item => item.id), pages: Number((body as {total_pages?: number}).total_pages) || 1}));
      if (!got) return null;
      out.push(...got.ids.map(id => `${letter}:${id}`)); if (page >= got.pages) break;
      // Past 100 titles the rest are left out, and said, so the limit is raised rather than met quietly.
      if (page === PAGES) console.error('titles', part.discover, `${got.pages} pages, ${PAGES} read`);
    }
    // Nothing at all is taken for no answer (below).
    return out.length ? out : null;
  }
  if (!part.slug) return [];
  // An empty list is taken for no answer: what the row was learnt to hold stays, rather than being wiped by one bad read (a list gone
  // or emptied for good is named under Background work: listcheck.ts).
  const got = await publicList(ask.env, part.slug);
  if (!got?.items.length) return null;
  if (got.more) console.error('titles', part.slug, `${got.items.length} titles, more not read`);
  return got.items.flatMap(item => [...(item.id ? [`${item.mediatype === 'show' ? 's' : 'm'}:${item.id}`] : []), ...(item.imdb_id ? [item.imdb_id] : [])]);
}
/* One hub whose titles are due has them learnt again: a week after the last time, or six hours after one that could not read
   everything. What a source that did not answer gave before stays meanwhile. Kept as {next, rows}. True when it took the run. */
interface Learnt {next?: number; rows?: Record<string, string>}
const learntOf = (items: string | undefined): Learnt => {try {return JSON.parse(items || '{}') as Learnt;} catch {return {};}};
export async function titles(env: Env): Promise<boolean> {
  const at = now(), due = await env.DB.prepare(`SELECT h.id, c.items FROM hubs h LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ?1 AND c.kind = ?2
    WHERE coalesce(json_extract(nullif(c.items, ''), '$.next'), 0) <= ?3 ORDER BY coalesce(c.at, 0), h.id LIMIT 1`).bind(HUB, KIND, at).first<{id: string; items: string | null}>();
  if (!due) return false;
  const key = await getSecret<string>(env, due.id, HUB, 'key:tmdb'), before = learntOf(due.items ?? undefined).rows ?? {};
  const ask = askFor(env, due.id, key, CALLS), rows: Record<string, string> = {};
  let short = false;
  // What is kept of TMDB's answers for them (each series, a search's first page), by key in one wave (never all that is kept: source.ts).
  await readAhead(ask, key ? SUGGESTED.filter(pointed).flatMap(item => item.parts.flatMap(({part}) => 'collection' in part ? [SERIES_OF(part.collection)] : 'discover' in part ? [LEARNT_OF(part, 1)] : [])) : []);
  for (const item of SUGGESTED.filter(pointed)) for (const {part} of item.parts) {
    const keys = key || 'mdblist' in part ? await keysOf(ask, part) : null;
    if (!keys) short = true; else for (const one of keys) rows[one] ??= item.id;
  }
  const kept: Learnt = {next: at + (short ? AGAIN : WEEK), rows: short ? {...before, ...rows} : rows};
  await env.DB.batch([...ask.writes, env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(due.id, HUB, KIND, at, JSON.stringify(kept))]);
  return true;
}
const knownOf = async (env: Env, hub: string) => learntOf((await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, HUB, KIND).first<{items: string}>())?.items).rows ?? {};

/* Suggestion id -> the title that points to it, newest first. One query: their plays here (what Trakt knows each by), then their
   Trakt history and watchlist pages kept by the hub. */
export async function because(env: Env, hub: string, person: string): Promise<Record<string, string>> {
  const known = await knownOf(env, hub);
  const rows = (await env.DB.prepare(`SELECT ids AS what, title FROM (SELECT ids, title FROM plays WHERE hub = ?1 AND person = ?2 AND ids IS NOT NULL AND ids != '' AND unwatched = 0 ORDER BY updated DESC LIMIT 300)
    UNION ALL SELECT items AS what, '' AS title FROM (SELECT items FROM rows_cache WHERE hub = ?1 AND person = ?2 AND (kind = 'history' OR kind LIKE 'history.%' OR kind = 'mdb_history' OR kind = 'watchlist' OR kind LIKE 'watchlist.%') ORDER BY kind)`)
    .bind(hub, person).all<{what: string; title: string}>()).results;
  const out: Record<string, string> = {};
  const note = (key: string, title: string) => {const row = known[key]; if (row && !out[row] && title) out[row] = title.slice(0, 120);};
  for (const row of rows) {
    let parsed: unknown; try {parsed = JSON.parse(row.what);} catch {continue;}
    if (Array.isArray(parsed)) {
      // A kept Trakt page: {id: 'tt…' | 'tmdb:N', type, name}.
      for (const item of parsed as {id?: string; type?: string; name?: string}[]) {
        const id = String(item.id ?? ''), tmdb = /^tmdb:(\d+)$/.exec(id);
        note(tmdb ? `${item.type === 'series' ? 's' : 'm'}:${tmdb[1]}` : id, String(item.name ?? ''));
      }
    } else if (parsed && typeof parsed === 'object') {
      // A play here, as Trakt knows it: {movie: {ids}} or {show: {ids}, episode}.
      const target = parsed as {movie?: {ids?: {tmdb?: number; imdb?: string}}; show?: {ids?: {tmdb?: number; imdb?: string}}}, ids = (target.movie ?? target.show)?.ids, title = row.title.split(' · ')[0];
      if (ids?.imdb) note(ids.imdb, title);
      if (ids?.tmdb) note(`${target.movie ? 'm' : 's'}:${ids.tmdb}`, title);
    }
  }
  return out;
}
