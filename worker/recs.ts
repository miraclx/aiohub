/* Recommended Movies and Recommended Shows: the hub's own list, with Trakt's own recommendations mixed in when Trakt is connected.
   The hub's list is worked out here the way For you's "because you watched" is: TMDB's recommendations for the last SEEDS titles
   the person watched or downloaded (their Trakt, their MDBList, what they finished here and what they downloaded here, as one
   list: interestOf in rows.ts) that may seed it (foryou.ts, seeding: a show once three of its episodes were finished, or all of a
   shorter one), less anything they watched, downloaded or have on a watchlist. A title more of those seeds suggest comes first;
   titles suggested as often take turns, a title from each seed in turn, the newest watched first (mix.ts, blended). It names none
   of them. Nothing watched or downloaded: nothing listed. A download is interest only: it is never counted as watched.
   With Trakt connected the row is both lists as one, by one rule with or without a content limit (mix.ts, mixed): the titles both
   suggest first, in Trakt's order, then one from Trakt and one from the hub's list in turn, each title once. Trakt's list has
   what the hub knows they watched, downloaded or have on a watchlist taken out first: the set the step below kept, and what they
   finished here since, read as the row is (one read of their plays, no outside call). With their Trakt sync off Trakt never
   hears what they watch here, so its own list alone would drift from what they really watch; the hub's list keeps up with it.
   Without Trakt the row is the hub's list alone.
   Under a content limit a title is listed only once TMDB says it carries a US rating the limit lets through (CERTS in data.ts);
   one with no rating, or one not looked up yet, is left out, and so is anything TMDB marks adult, whatever the limit. That goes
   for Trakt's own recommendations too. This is the hub's own check, made where every row the hub serves is checked (limit.ts,
   fitting), after the two lists are one, with the ratings kept here and there. AIOMetadata has the person's limit as well, but
   nothing here shows that it applies it to a row the hub serves.
   All of it takes more calls than a row may make when it is asked for, so a cron step (the last of a run, index.ts) works it out
   ahead, one person a run and once a day each (with Trakt connected or not), from dayHour (UTC) like the day's other work, and keeps
   it by hub and person (rows_cache, RECS): the two lists, what they watched, downloaded or listed as the step saw it (`seen`),
   the limit they were made under, and each rating looked up, so a rating is asked for once. TMDB is asked with that hub's own
   key only, and its answers are kept a day per hub with For you's (they are not personal). A run makes at most CALLS calls;
   under a limit what is left to look up is done on the next runs. */
import {rowsOf} from '../src/data';
import type {Limit, Row, Settings} from '../src/data';
import type {Env} from './util';
import {DAILY_HOUR, getSecret, now, plain} from './util';
import {INTEREST, downloadRule, downloadsOf, interestOf, keysOf, listedOf, playsHere, watchedHere, watchedOf} from './rows';
import type {Download, Interest} from './rows';
import type {Item} from './rows';
import {TMDB_OWNER, recommended, seeding, seenSet, tagOf, unseen, withTmdb} from './foryou';
import {RECS, certOf} from './limit';
import {LINK} from './trakt';
import type {Ask} from './foryou';
import {blended, mixed} from './mix';

export {RECS};
export const AHEAD = 'ahead';
// Tried again this long after a run with nothing watched to go on (or no TMDB key yet), and after one with ratings still to look up.
// A run reads their watching and watchlist first (a page of each), so it asks TMDB less than a For you run does.
// SEEN_KEPT: how many ids of what they watched, downloaded or listed are kept for leaving out of Trakt's list (the newest).
const CALLS = 16, DAY = 86400, SEEDS = 10, MOST = 60, CERTS_KEPT = 800, SEEN_KEPT = 3000, RETRY = 6 * 3600, SOON = 600, HUB = '#hub';
// `ran`: when it was last worked out (its row's own time says when it is due again). `seen`: every id of what they watched,
// downloaded or have on a watchlist, as the step saw it (rows.ts, keysOf).
interface Built {limit: Limit; movie: Item[]; series: Item[]; certs: Record<string, string>; seen: string[]; ran?: number}
const read = (text: string | null | undefined): Built => {
  try {const kept = JSON.parse(text ?? '') as Partial<Built>; return {limit: kept.limit ?? 'all', movie: kept.movie ?? [], series: kept.series ?? [], certs: kept.certs ?? {}, seen: Array.isArray(kept.seen) ? kept.seen : []};} catch {return {limit: 'all', movie: [], series: [], certs: {}, seen: []};}
};
/* Trakt's own recommendations less what the hub knows they watched, downloaded or have on a watchlist (`seen`). */
const fresh = (theirs: Item[], seen: Set<string>) => theirs.filter(item => !keysOf(item).some(key => seen.has(key)));
/* ---------- serving the two rows (rows.ts) ---------- */
/* `theirs`: Trakt's own recommendations of this type, when it is connected and has given any. Without them the row is what was
   worked out; with them, both as one (mix.ts, mixed), Trakt's less what was watched, downloaded or listed: what the step kept of
   that, and what they finished here since (their plays, read in the same trip). The same with or without a content limit, which
   is applied where it is for every row (limit.ts, fitting, as the row is handed over), from the ratings the step below looked up. */
export async function recommendedOf(env: Env, hub: string, person: string, type: 'movie' | 'series', theirs: Item[]): Promise<Item[]> {
  const ask = env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, RECS);
  if (!theirs.length) return read((await ask.first<{items: string}>())?.items)[type];
  const [kept, plays] = await env.DB.batch([ask, playsHere(env, hub, person)]), built = read((kept.results[0] as {items: string} | undefined)?.items);
  return mixed(fresh(theirs, new Set([...built.seen, ...seenSet(watchedHere(plays.results))])), built[type]);
}

/* ---------- the cron step ---------- */
/* Everyone, with their hub's and group's Home and settings, and what the day's two steps kept for each (this one, and ahead.ts):
   read once a run for both. `kept` goes by hub, person and kind; `linked`, whose Trakt is connected to the hub, by hub and person. */
export interface Scan {
  tops: Map<string, {rows: Row[]; defaults: Settings}>; groups: {hub: string; id: string; data: string}[]; people: {hub: string; id: string; grp: string; data: string}[];
  kept: Map<string, {hub: string; person: string; kind: string; at: number; made: string | null}>; linked: Set<string>;
  // By hub and person: who keeps an MDBList key of their own, whose Trakt sync is on, and who downloaded something here in the
  // last half year (rows.ts, downloadRule; ahead.ts: a show downloaded is followed in New for you).
  keyed: Set<string>; synced: Set<string>; fetched: Set<string>;
}
export async function scan(env: Env): Promise<Scan> {
  const [hubs, groups, people, had, links, syncs, fetched] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs'), env.DB.prepare('SELECT hub, id, data FROM groups'), env.DB.prepare('SELECT hub, id, grp, data FROM people ORDER BY hub, created, id'),
    env.DB.prepare("SELECT hub, person, kind, at, json_extract(items, '$.limit') AS made FROM rows_cache WHERE kind IN (?, ?)").bind(RECS, AHEAD), env.DB.prepare("SELECT hub, owner, kind FROM secrets WHERE kind IN (?, 'mdblist')").bind(LINK), env.DB.prepare('SELECT hub, person FROM sync WHERE matching = 1'),
    env.DB.prepare(`SELECT DISTINCT f.hub, f.person FROM fetches f WHERE f.at > ?1 AND f.title IS NOT NULL AND ${downloadRule('?2')}`).bind(now() - INTEREST, now() - 120)]);
  const secrets = links.results as {hub: string; owner: string; kind: string}[];
  return {tops: new Map((hubs.results as {id: string; data: string}[]).map(row => [row.id, JSON.parse(row.data) as {rows: Row[]; defaults: Settings}])), groups: groups.results as Scan['groups'], people: people.results as Scan['people'],
    kept: new Map((had.results as {hub: string; person: string; kind: string; at: number; made: string | null}[]).map(row => [`${row.hub}/${row.person}/${row.kind}`, row])),
    linked: new Set(env.TRAKT_CLIENT_ID ? secrets.filter(row => row.kind === LINK).map(row => `${row.hub}/${row.owner}`) : []), keyed: new Set(secrets.filter(row => row.kind === 'mdblist').map(row => `${row.hub}/${row.owner}`)),
    synced: new Set((syncs.results as {hub: string; person: string}[]).map(row => `${row.hub}/${row.person}`)), fetched: new Set((fetched.results as {hub: string; person: string}[]).map(row => `${row.hub}/${row.person}`))};
}
/* The UTC hour from which the day's two steps run (RECS_HOUR, else DAILY_HOUR). */
export const dayHour = (env: Env) => Number(env.RECS_HOUR ?? DAILY_HOUR);
/* One step, from dayHour: the next person whose Recommended rows are on a Home of theirs and were not worked out
   in the last day (or under the limit they have now) has them worked out and kept. `when` is when the run was due. True when
   there was one, or when rows kept for Homes that no longer have them were let go (so the run does nothing more). */
export async function recommend(env: Env, when: number, all?: Scan): Promise<boolean> {
  if (new Date(when).getUTCHours() < dayHour(env)) return false;
  const {tops, groups, people, kept} = all ?? await scan(env), time = now();
  let next: {hub: string; person: string; limit: Limit} | undefined;
  const off: D1PreparedStatement[] = [];
  for (const row of people) {
    const top = tops.get(row.hub), group = groups.find(item => item.hub === row.hub && item.id === row.grp);
    if (!top || !group) continue;
    const theirs = JSON.parse(group.data) as {rows: Row[] | null; settings: Partial<Settings>}, own = JSON.parse(row.data) as {rows: Row[] | null; picks?: Record<string, boolean>; settings: Partial<Settings>};
    const limit = {...top.defaults, ...theirs.settings, ...own.settings}.limit ?? 'all', before = kept.get(`${row.hub}/${row.id}/${RECS}`);
    // Whether either row is on their Home, whatever accounts they have: without anything watched there is simply nothing to keep.
    const on = rowsOf(own.rows, theirs.rows ?? top.rows, {trakt: true, lists: true, watched: true}, own.picks).some(item => item.on && (item.id === 'recommended-movies' || item.id === 'recommended-series'));
    if (on && (!before || time - before.at >= DAY || (before.made ?? 'all') !== limit)) {next = {hub: row.hub, person: row.id, limit}; break;}
    // Both rows taken off their Home: what was kept for them goes, and is not worked out again.
    if (!on && before) off.push(env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(row.hub, row.id, RECS));
  }
  if (off.length) await env.DB.batch(off.slice(0, 20));
  if (!next) return off.length > 0;
  const {hub, person, limit} = next, key = await getSecret<string>(env, hub, HUB, 'key:tmdb');
  const [cache, mine, downs] = await env.DB.batch([env.DB.prepare('SELECT kind, at, items AS body FROM rows_cache WHERE hub = ? AND person = ? AND at > ?').bind(hub, TMDB_OWNER, time - 3 * DAY),
    // What was kept for them before (its ratings stay), and Trakt's own recommendations as last read, to rate under a limit.
    env.DB.prepare("SELECT kind, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (?, 'movies', 'shows')").bind(hub, person, RECS),
    // What they downloaded (rows.ts, downloadsOf), in the same batch.
    downloadsOf(env, hub, person, time)]);
  const of = (kind: string) => (mine.results as {kind: string; items: string}[]).find(row => row.kind === kind)?.items, before = read(of(RECS));
  const ask: Ask = {env, hub, key: key ?? '', held: new Map((cache.results as {kind: string; at: number; body: string}[]).map(row => [row.kind, row])), calls: {left: key ? CALLS : 0}, writes: []};
  // What they watched (rows.ts, watchedOf). An account of theirs that has never answered: what is here is not all of it, so
  // nothing is worked out from it (what was kept stays) and it is tried again sooner. With it, what they downloaded.
  const theirs = await watchedOf(env, hub, person, undefined, undefined, ask.calls).catch(error => {console.error('recs', plain(error)); return null;});
  // A long MDBList list never read whole yet: the next runs read on (rows.ts, fromMdblist), and theirs are worked out once it is.
  if (theirs?.unfinished) return true;
  const watched: Item[] = theirs?.known ? theirs.items : [];
  const interest: Interest[] = theirs?.known ? interestOf(watched, downs.results as Download[]) : [];
  // A title known only by its IMDb id has its TMDB id looked up (foryou.ts, withTmdb); one left for want of calls, on the next run.
  // The seeds are those of them that may seed (foryou.ts, seeding), as For you's Because you watched has them.
  const looked = await withTmdb(ask, interest.slice(0, SEEDS * 3), SEEDS), seeds = (await seeding(ask, looked.items)).slice(0, SEEDS), short = looked.short;
  // Left out: what they watched or downloaded, and what is on their watchlist already.
  // (A seed known here only by its IMDb id counts by the TMDB id just found for it too.)
  const seen = seenSet([...watched, ...interest, ...looked.items, ...(seeds.length ? await listedOf(env, hub, person).catch(() => [] as Item[]) : [])]);
  const lists: Record<'movie' | 'series', Item[][]> = {movie: [], series: []};
  for (const seed of seeds) lists[seed.type].push(unseen(await recommended(ask, seed.type, seed.tmdb!) ?? [], seed.type, seen).map(title => ({id: `tmdb:${title.id}`, type: seed.type, name: title.t, tmdb: title.id})));
  // A title more seeds suggest first; as often, a title from each in turn (the newest watched or downloaded first), each once.
  // What was left out is kept too, for Trakt's list as the rows are read (recommendedOf).
  const built: Built = !theirs?.known ? {...before, limit, ran: time} : {limit, movie: blended(lists.movie, MOST), series: blended(lists.series, MOST), certs: before.certs, seen: [...seen].slice(0, SEEN_KEPT), ran: time};
  let more = short;
  if (limit !== 'all') {
    // Ratings, in the order the rows list them (Trakt's own as last read mixed in, as recommendedOf does), a movie and a show in
    // turn so neither row waits for the other.
    const left = new Set(built.seen), trakt = (kind: string, type: 'movie' | 'series') => {try {return fresh((JSON.parse(of(kind) ?? '[]') as Item[]).map(item => ({...item, type})), left);} catch {return [] as Item[];}};
    const films = mixed(trakt('movies', 'movie'), built.movie).filter(item => item.tmdb), shows = mixed(trakt('shows', 'series'), built.series).filter(item => item.tmdb);
    for (let n = 0; n < Math.max(films.length, shows.length) && !more; n++) for (const item of [films[n], shows[n]]) {
      const tag = item ? tagOf({type: item.type, tmdb: item.tmdb}) : '';
      if (!item || built.certs[tag] !== undefined) continue;
      // Out of calls: the rest on the next runs. One TMDB did not answer for is left for tomorrow, and left out until then.
      if (ask.calls.left <= 0) {more = true; break;}
      const cert = await certOf(ask, item.type, item.tmdb!);
      if (cert !== null) built.certs = {...built.certs, [tag]: cert};
    }
    // The newest looked up are kept when there are too many.
    built.certs = Object.fromEntries(Object.entries(built.certs).slice(-CERTS_KEPT));
  }
  // Nothing to go on yet is looked at again sooner than a day; ratings left to look up, on the next runs.
  const at = more ? time - DAY + SOON : seeds.length && key ? time : time - DAY + RETRY;
  await env.DB.batch([...ask.writes, env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND at < ?').bind(hub, TMDB_OWNER, time - 3 * DAY), env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, person, RECS, at, JSON.stringify(built))]);
  return true;
}
