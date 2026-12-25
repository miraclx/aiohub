/* Recommended Movies and Recommended Shows: the hub's own list, with Trakt's own recommendations mixed in when Trakt is connected.
   The hub's list is worked out here the way For you's "because you watched" is: TMDB's recommendations for the last SEEDS titles
   the person watched or downloaded (their Trakt, their MDBList, what they finished here and what they downloaded here, as one
   list: interestOf in rows.ts) that may seed it (foryou.ts, seeding: a show once three of its episodes were finished, or all of a
   shorter one; never one they dropped or hid on Trakt, or said not to pick from), less anything they have seen (seen.ts) or have on a
   watchlist. A title more of those seeds suggest comes first;
   titles suggested as often take turns, a title from each seed in turn, the newest watched first (mix.ts, blended). It names none
   of them. Nothing watched or downloaded: nothing listed. A download is interest only: it is never counted as watched.
   TMDB recommends only shows for a show, so when those films come to fewer than a first page (FEW), the shows among the same seeds
   fill Recommended Movies after them (learned:D-PK-16): for each, the films of its country and language in all its genres films
   share, the most voted first (kin.ts), less the same, blended across the shows the same way.
   With Trakt connected the row is both lists as one, by one rule with or without a content limit (mix.ts, mixed): the titles both
   suggest first, in Trakt's order, then one from Trakt and one from the hub's list in turn, each title once. Trakt's list has
   what was on a watchlist as the step below ran taken out first (Trakt leaves out its own; this is MDBList's too).
   Without Trakt the row is the hub's list alone.
   As the row is read (one trip to the database, no outside call), both lists leave out what they have seen by then, the shows they
   dropped or hid on Trakt, and the titles they said not to pick from: a title watched a moment ago is gone at once.
   Under a content limit a title is listed only once its ratings are known and the first along the chain passes (limit.ts, passes:
   the person's country, the US, where it is from; rated nowhere, Teens only); one not looked up yet is left out, and so is anything
   TMDB marks adult, whatever the limit. That goes for Trakt's own recommendations too. This is the hub's own check, made where every row the hub serves is checked (limit.ts,
   fitting), after the two lists are one, with the ratings kept here and there. AIOMetadata has the person's limit as well, but
   nothing here shows that it applies it to a row the hub serves.
   All of it takes more calls than a row may make when it is asked for, so a cron step (the last of a run, index.ts) works it out
   ahead, one person a run and once a day each (with Trakt connected or not), from dayHour (UTC) like the day's other work (before
   it too for someone a save left with another content limit or Watched titles: learned:D-GR-1), and keeps
   it by hub and person (rows_cache, RECS): the two lists, what was on a watchlist as the step saw it (`listed`),
   the limit they were made under, and each title's ratings looked up (limit.ts, recordOf, for the country they were made for, `cc`),
   so a rating is asked for once, and again only for a record made before the chain or for another country. TMDB is asked with that hub's own
   key only, and its answers are kept per hub with For you's (source.ts; they are not personal). A run makes at most CALLS calls;
   under a limit what is left to look up is done on the next runs. */
import {rowsOf, watchedTitles} from '../src/data';
import type {Kept, Limit, Row, Settings} from '../src/data';
import {aboves} from './homes';
import type {Level} from './homes';
import type {Env} from './util';
import {dueSince, getSecret, now, oldestFirst, plain} from './util';
import {NODES, hourOf} from '../src/graph';
import {INTEREST, downloadsOf, hiddenIn, hiddenKept, hiddenShows, interestOf, interestRule, keysOf, listedOf, watchedOf} from './rows';
import type {Download, Interest} from './rows';
import type {Item} from './rows';
import {FIND_OF, KIN_OF, RECS_OF, SHOW_OF, TMDB_OWNER, akin, askFor, readAhead, recommended, seeding, show, tagOf, undropped, unseen, withTmdb} from './foryou';
import {isSeen, seenAsk, seenFrom, seenKeys, seenOf, seenTurn, watchedAsk, watchedIn} from './seen';
import {CERT_OF, RECS, certOf, countryIn, countryOf, current, ratingsHeld, recordOf} from './limit';
import {LINK} from './trakt';
import type {Ask, Title} from './foryou';
import {blended, mixed} from './mix';
import {kinPath} from './kin';

export {RECS};
export const AHEAD = 'ahead';
// Tried again this long after a run with nothing watched to go on (or no TMDB key yet), and after one with ratings still to look up.
// A run reads their watching and watchlist first (a page of each), so it asks TMDB less than a For you run does.
// FEW: films from the films they watched fewer than this, a first page (rows.ts, PAGE; turn.ts, FULL), and the shows they watch fill
// the row (learned:D-PK-16).
const CALLS = NODES.recs.calls, DAY = 86400, SEEDS = 10, MOST = 60, FEW = 20, CERTS_KEPT = 800, RETRY = 6 * 3600, SOON = 600, HUB = '#hub';
// `ran`: when it was last worked out (its row's own time says when it is due again). `listed`: every id of what was on a watchlist,
// as the step saw it (seen.ts, seenKeys; `seen`, in a row kept from before, held what they watched too). `shown`: worked out with
// Watched titles Shown everywhere, so what they have seen is kept too, after the rest (worked out again when that changes).
// `known`: worked out whole, so a list with nothing in it is known to have nothing (learned:D-RW-4): what they watched read whole, the
// hub's TMDB key there, every title it goes on looked up and TMDB answering for each. Without it (never worked out, worked out short,
// or kept before 25 Dec 2026) an empty list is not known empty, and the row keeps its place in the apps (rows.ts, EMPTY).
interface Built {limit: Limit; movie: Item[]; series: Item[]; certs: Record<string, string>; listed: string[]; ran?: number; shown?: boolean; cc?: string; known?: boolean}
const read = (text: string | null | undefined): Built => {
  try {const kept = JSON.parse(text ?? '') as Partial<Built> & {seen?: string[]}, listed = kept.listed ?? kept.seen; return {limit: kept.limit ?? 'all', movie: kept.movie ?? [], series: kept.series ?? [], certs: kept.certs ?? {}, listed: Array.isArray(listed) ? listed : [], ...(kept.shown ? {shown: true} : {}), ...(typeof kept.cc === 'string' ? {cc: kept.cc} : {}), ...(kept.known ? {known: true} : {})};} catch {return {limit: 'all', movie: [], series: [], certs: {}, listed: []};}
};
/* ---------- serving the two rows (rows.ts) ---------- */
/* `theirs`: Trakt's own recommendations of this type, when it is connected and has given any. Without them the row is what was
   worked out; with them, both as one (mix.ts, mixed), Trakt's less what was on a watchlist. Both less what they have seen by now
   (seen.ts; with Watched titles Shown everywhere, what they have seen after the rest, each part mixed so), the shows they dropped or
   hid on Trakt (as last read), and the titles they said not to pick from (foryou.ts), all read in one trip with it, with their
   Watched titles as it is now. The same with or without a content limit, which is applied where it is for every row (limit.ts,
   fitting, as the row is handed over), from the ratings the step below looked up.
   `told.short`: what was kept is not known whole (`known`, above), so an empty answer is not taken for an empty row (rows.ts, EMPTY;
   learned:D-RW-4). Trakt's part says its own, as it is read (rows.ts, itemsOf). */
export async function recommendedOf(env: Env, hub: string, person: string, type: 'movie' | 'series', theirs: Item[], told?: {short?: boolean}): Promise<Item[]> {
  const [kept, hid, left, choice, ...has] = await env.DB.batch([env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, RECS), hiddenKept(env, hub, person), neverOf(env, hub, person), watchedAsk(env, hub, person), ...seenAsk(env, hub, person)]);
  const built = read((kept.results[0] as {items: string} | undefined)?.items), {keys} = await seenFrom(env, hub, person, has), hidden = hiddenIn((hid.results[0] as {items: string} | undefined)?.items), never = neverIn(left.results[0]), listed = new Set(built.listed);
  if (told && !built.known) told.short = true;
  const open = (item: Item) => !keysOf(item).some(key => hidden.has(key)) && !(item.tmdb && never.has(tagOf(item))), seen = (item: Item) => isSeen(keys, item);
  const trakt = theirs.filter(item => open(item) && !isSeen(listed, item)), ours = built[type].filter(open), fresh = mixed(trakt.filter(item => !seen(item)), ours.filter(item => !seen(item)));
  return watchedIn(choice) === 'shown' ? [...fresh, ...mixed(trakt.filter(seen), ours.filter(seen))] : fresh;
}
/* The titles they left out of For you for good (foryou.ts, placeAsked), by tag: nothing is recommended from one either, nor one itself. */
const neverOf = (env: Env, hub: string, person: string) => env.DB.prepare('SELECT never FROM foryou WHERE hub = ? AND person = ?').bind(hub, person);
const neverIn = (row: unknown): Set<string> => {try {return new Set((JSON.parse((row as {never?: string} | undefined)?.never ?? '[]') as {seed: string}[]).map(item => item.seed));} catch {return new Set();}};

/* ---------- the cron step ---------- */
/* Everyone, with their hub's and group's Home and settings, and what the day's two steps kept for each (this one, and ahead.ts):
   read once a run for both. `kept` goes by hub, person and kind; `linked`, whose Trakt is connected to the hub, by hub and person. */
export interface Scan {
  tops: Map<string, {rows: Row[]; defaults: Settings}>; groups: {hub: string; id: string; data: string}[]; people: {hub: string; id: string; grp: string; data: string}[];
  kept: Map<string, {hub: string; person: string; kind: string; at: number; made: string | null; shown?: number | null}>; linked: Set<string>;
  // By hub and person: who keeps an MDBList key of their own, whose Trakt sync is on, and of those (the only ones ahead.ts asks it
  // of) who downloaded something here in the last half year or played with no report (rows.ts, interestRule; ahead.ts: a show
  // downloaded is followed in New for you). Each synced person's fetches are read until the first that is interest, not the whole
  // table's every run.
  keyed: Set<string>; synced: Set<string>; fetched: Set<string>;
}
export async function scan(env: Env): Promise<Scan> {
  const [hubs, groups, people, had, links, syncs, fetched] = await env.DB.batch([env.DB.prepare('SELECT id, data FROM hubs'), env.DB.prepare('SELECT hub, id, data FROM groups'), env.DB.prepare('SELECT hub, id, grp, data FROM people WHERE left_at = 0 ORDER BY hub, created, id'),
    env.DB.prepare("SELECT hub, person, kind, at, json_extract(items, '$.limit') AS made, json_extract(items, '$.shown') AS shown FROM rows_cache WHERE kind IN (?, ?)").bind(RECS, AHEAD), env.DB.prepare("SELECT hub, owner, kind FROM secrets WHERE kind IN (?, 'mdblist')").bind(LINK), env.DB.prepare('SELECT hub, person FROM sync WHERE matching = 1'),
    env.DB.prepare(`SELECT y.hub, y.person FROM sync y WHERE y.matching = 1 AND EXISTS (SELECT 1 FROM fetches f WHERE f.hub = y.hub AND f.person = y.person AND f.at > ?1 AND f.title IS NOT NULL AND ${interestRule('?2')})`).bind(now() - INTEREST, now() - 120)]);
  const secrets = links.results as {hub: string; owner: string; kind: string}[];
  return {tops: new Map((hubs.results as {id: string; data: string}[]).map(row => [row.id, JSON.parse(row.data) as {rows: Row[]; defaults: Settings}])), groups: groups.results as Scan['groups'], people: people.results as Scan['people'],
    kept: new Map((had.results as {hub: string; person: string; kind: string; at: number; made: string | null}[]).map(row => [`${row.hub}/${row.person}/${row.kind}`, row])),
    linked: new Set(env.TRAKT_CLIENT_ID ? secrets.filter(row => row.kind === LINK).map(row => `${row.hub}/${row.owner}`) : []), keyed: new Set(secrets.filter(row => row.kind === 'mdblist').map(row => `${row.hub}/${row.owner}`)),
    synced: new Set((syncs.results as {hub: string; person: string}[]).map(row => `${row.hub}/${row.person}`)), fetched: new Set((fetched.results as {hub: string; person: string}[]).map(row => `${row.hub}/${row.person}`))};
}
/* The UTC hour from which the day's two steps run: Recommended's clock (src/graph.ts; RECS_HOUR moves it, else DAILY_HOUR). */
export const dayHour = (env: Env) => hourOf('recs', env);
/* Before that hour the two steps take only whoever a change marked (their row kept at 0: limitsMoved, below; ahead.ts, watchedMore),
   so a finish or another content limit does not wait for it (learned:D-GR-1). One look by kind (rows_cache_kind) tells whether there
   is anyone: someone still in the hub (a row of someone gone or away is never taken, so it never counts). A mark the step cannot take
   (their hub's or group's Home not found) is let go (unmarked), so no run before the hour reads everyone for it again. */
export const marked = async (env: Env) => !!await env.DB.prepare('SELECT 1 FROM rows_cache c JOIN people p ON p.hub = c.hub AND p.id = c.person AND p.left_at = 0 WHERE c.kind IN (?, ?) AND c.at = 0 LIMIT 1').bind(RECS, AHEAD).first();
/* A mark let go: due as any row a day old (at 1), at the day's hour, never before it. */
export const unmarked = (env: Env, hub: string, person: string, kind: string) => env.DB.prepare('UPDATE rows_cache SET at = 1 WHERE hub = ? AND person = ? AND kind = ? AND at = 0').bind(hub, person, kind);
/* What a person's Recommended rows are made under: their content limit and whether Watched titles is Shown everywhere, from the
   hub's, their group's and their own settings. */
const madeUnder = (defaults: Settings, theirs: Partial<Settings> | undefined, own: Partial<Settings> | undefined) => {
  const settings = {...defaults, ...theirs, ...own};
  return {limit: (settings.limit ?? 'all') as Limit, shown: watchedTitles(settings) === 'shown'};
};
/* After a save to a hub's Homes or settings (a `rows` change: worker/graph.ts, which marks them with recsDue): whoever's Recommended
   rows were kept under another content limit or Watched titles than they have now. Read for that hub alone, one batch. */
export async function limitsMoved(env: Env, hub: string): Promise<string[]> {
  const [top, groups, people, kept] = await env.DB.batch([env.DB.prepare('SELECT data FROM hubs WHERE id = ?').bind(hub), env.DB.prepare('SELECT id, data FROM groups WHERE hub = ?').bind(hub), env.DB.prepare('SELECT id, grp, data FROM people WHERE hub = ? AND left_at = 0').bind(hub),
    env.DB.prepare("SELECT person, at, json_extract(items, '$.limit') AS made, json_extract(items, '$.shown') AS shown FROM rows_cache WHERE kind = ? AND hub = ?").bind(RECS, hub)]);
  const data = top.results[0] as {data: string} | undefined;
  if (!data) return [];
  const defaults = (JSON.parse(data.data) as {defaults: Settings}).defaults, rows = new Map((kept.results as {person: string; at: number; made: string | null; shown: number | null}[]).map(row => [row.person, row]));
  return (people.results as {id: string; grp: string; data: string}[]).filter(row => {
    const before = rows.get(row.id), group = (groups.results as {id: string; data: string}[]).find(item => item.id === row.grp);
    if (!before || !before.at || !group) return false;
    const under = madeUnder(defaults, (JSON.parse(group.data) as {settings?: Partial<Settings>}).settings, (JSON.parse(row.data) as {settings?: Partial<Settings>}).settings);
    return (before.made ?? 'all') !== under.limit || !!before.shown !== under.shown;
  }).map(row => row.id);
}
/* Their Recommended rows due on the next run, before the day's hour too (written from worker/graph.ts alone). */
export const recsDue = (env: Env, hub: string, person: string) => env.DB.prepare('UPDATE rows_cache SET at = 0 WHERE hub = ? AND person = ? AND kind = ? AND at > 0').bind(hub, person, RECS);
/* One step, from dayHour: the next person whose Recommended rows are on a Home of theirs and were not worked out
   in the last day (or under the limit, or Watched titles Shown everywhere or not, they have now) has them worked out and kept: of
   those, whoever's were worked out longest ago (never: first), whatever their hub (util.ts, oldestFirst). `when` is when the run was
   due. True when there was one, or when rows kept for Homes that no longer have them were let go (so the run does nothing more).
   `early`: before dayHour, only someone marked (their row at 0) is looked at. */
export async function recommend(env: Env, when: number, all?: Scan, early = false): Promise<boolean | number> {
  if (!early && new Date(when).getUTCHours() < dayHour(env)) return false;
  const {tops, groups, people, kept} = all ?? await scan(env), time = now(), above = aboves();
  const due: {hub: string; person: string; limit: Limit; shown: boolean; at: number; since: number}[] = [];
  const off: D1PreparedStatement[] = [];
  for (const row of people) {
    const top = tops.get(row.hub), group = groups.find(item => item.hub === row.hub && item.id === row.grp), before = kept.get(`${row.hub}/${row.id}/${RECS}`);
    if (!top || !group) {if (before?.at === 0) off.push(unmarked(env, row.hub, row.id, RECS)); continue;}
    const theirs = JSON.parse(group.data) as Level & {settings: Partial<Settings>}, own = JSON.parse(row.data) as Kept & {settings: Partial<Settings>};
    const {limit, shown} = madeUnder(top.defaults, theirs.settings, own.settings);
    if (early && before?.at !== 0) continue;
    // Whether either row is on their Home, whatever accounts they have: without anything watched there is simply nothing to keep.
    const on = rowsOf(own, above(`${row.hub}/${row.grp}`, top, theirs), {trakt: true, lists: true, watched: true}).some(item => item.on && (item.id === 'recommended-movies' || item.id === 'recommended-series'));
    if (on && (!before || time - before.at >= DAY || (before.made ?? 'all') !== limit || !!before.shown !== shown)) due.push({hub: row.hub, person: row.id, limit, shown, at: before?.at ?? 0, since: before && before.at > 1 && (before.made ?? 'all') === limit && !!before.shown === shown ? before.at + DAY : 0});
    // Both rows taken off their Home: what was kept for them goes, and is not worked out again.
    if (!on && before) off.push(env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(row.hub, row.id, RECS));
  }
  if (off.length) await env.DB.batch(off.slice(0, 20));
  const [next] = oldestFirst(due, item => item.at);
  if (!next) return off.length > 0;
  // When their rows came due, for how long they waited for a run (util.ts, dueSince): a day after they were last worked out, from the
  // day's hour; marked by a change, or under another limit, not known (true).
  const {hub, person, limit, shown} = next, took = dueSince(next.since, dayHour(env), time);
  // What they have seen is brought up to date first, once a day (seen.ts): a run that asked anyone for it leaves the rows to the next.
  if (await seenTurn(env, hub, person)) return took;
  const key = await getSecret<string>(env, hub, HUB, 'key:tmdb');
  const [mine, downs, left, where] = await env.DB.batch([
    // What was kept for them before (its ratings stay), and Trakt's own recommendations as last read, to rate under a limit.
    env.DB.prepare("SELECT kind, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (?, 'movies', 'shows')").bind(hub, person, RECS),
    // What they downloaded (rows.ts, downloadsOf), in the same batch.
    downloadsOf(env, hub, person, time), neverOf(env, hub, person),
    // Where they are, for the ratings (limit.ts, countryOf).
    countryOf(env, hub, person)]);
  const of = (kind: string) => (mine.results as {kind: string; items: string}[]).find(row => row.kind === kind)?.items, before = read(of(RECS));
  const ask = askFor(env, hub, key, CALLS);
  // What they watched (rows.ts, watchedOf). An account of theirs that has never answered: what is here is not all of it, so
  // nothing is worked out from it (what was kept stays) and it is tried again sooner. With it, what they downloaded.
  const theirs = await watchedOf(env, hub, person, undefined, undefined, ask.calls).catch(error => {console.error('recs', plain(error)); return null;});
  // A long MDBList list never read whole yet: the next runs read on (rows.ts, fromMdblist), and theirs are worked out once it is.
  if (theirs?.unfinished) return took;
  const watched: Item[] = theirs?.known ? theirs.items : [];
  const interest: Interest[] = theirs?.known ? interestOf(watched, downs.results as Download[]) : [];
  // A title known only by its IMDb id has its TMDB id looked up (foryou.ts, withTmdb); one left for want of calls, on the next run.
  // The seeds are those of them that may seed (foryou.ts, seeding), as For you's Because you watched has them.
  // None is a show they dropped or hid on Trakt (but one they had finished: foryou.ts, undropped), or a title they said not
  // to pick from, as there.
  const hidden = theirs?.known && theirs.trakt ? await hiddenShows(env, hub, person, ask.calls).catch(() => null) ?? undefined : undefined, never = neverIn(left.results[0]);
  // TMDB's answers for the newest titles, read by key in one wave (never all that is kept: source.ts).
  await readAhead(ask, [...interest.slice(0, SEEDS * 2).flatMap(item => item.tmdb ? [RECS_OF(item.type, item.tmdb), ...(item.type === 'series' ? [SHOW_OF(item.tmdb)] : [])] : []),
    ...interest.slice(0, SEEDS * 3).filter(item => !item.tmdb && /^tt\d+$/.test(item.id)).slice(0, SEEDS).map(item => FIND_OF(item.id))]);
  const looked = await withTmdb(ask, interest.slice(0, SEEDS * 3), SEEDS), seeds = (await seeding(ask, await undropped(ask, looked.items.filter(item => !never.has(tagOf(item))), hidden))).slice(0, SEEDS), short = looked.short;
  // Left out: what they have seen, and what is on their watchlist already.
  // (A seed known here only by its IMDb id counts by the TMDB id just found for it too.)
  const listed = new Set((seeds.length ? await listedOf(env, hub, person).catch(() => [] as Item[]) : []).flatMap(seenKeys)), seen = new Set([...(seeds.length ? (await seenOf(env, hub, person)).keys : []), ...looked.items.flatMap(seenKeys), ...listed]);
  // With Watched titles Shown everywhere, what they have seen is kept too (not what is on a watchlist), after the rest.
  const lists: Record<'movie' | 'series', Item[][]> = {movie: [], series: []}, again: Record<'movie' | 'series', Item[][]> = {movie: [], series: []};
  await readAhead(ask, seeds.map(seed => RECS_OF(seed.type, seed.tmdb!)));
  // `unanswered`: a seed TMDB gave nothing for (not answering, and nothing kept), so what was worked out is not known whole.
  let unanswered = false;
  for (const seed of seeds) {
    const got = await recommended(ask, seed.type, seed.tmdb!); if (!got) unanswered = true;
    const titles = got ?? [], items = (some: Title[]) => some.map(title => ({id: `tmdb:${title.id}`, type: seed.type, name: title.t, tmdb: title.id}));
    lists[seed.type].push(items(unseen(titles, seed.type, seen)));
    if (shown) again[seed.type].push(items(titles.filter(title => seen.has(`${seed.type}:${title.id}`) && !listed.has(`${seed.type}:${title.id}`))));
  }
  // Films from the shows they watch (learned:D-PK-16), only when the films they watched give fewer than a first page (FEW): for each
  // show that seeds, newest first, the films akin to it (kin.ts: its country, language and genres, the most voted first), less what
  // they have seen or have on a watchlist, blended across the shows as the rest is, after every film from a film. One ask a show,
  // kept per hub a week, read in one wave; one left for want of calls is asked on the next run (`kinShort`), ten minutes on (with no
  // TMDB key there are no calls to want: tried again as any run with none is).
  const films = blended(lists.movie, MOST), kin: Item[][] = [], kinAgain: Item[][] = [];
  let kinShort = false;
  if (films.length < FEW) {
    const shows = seeds.filter(seed => seed.type === 'series'), paths: string[] = [];
    await readAhead(ask, shows.map(seed => SHOW_OF(seed.tmdb!)));
    // (A show's answer kept from before it had its country and language asks nothing until it is asked again: a day at most.)
    for (const seed of shows) {
      const left = ask.calls.left, about = await show(ask, seed.tmdb!), path = about ? kinPath(about) : '';
      if (!about && left <= 0 && key) kinShort = true;
      if (path) paths.push(path);
    }
    await readAhead(ask, paths.map(KIN_OF));
    for (const path of paths) {
      const left = ask.calls.left, titles = await akin(ask, path), items = (some: Title[]) => some.map(title => ({id: `tmdb:${title.id}`, type: 'movie' as const, name: title.t, tmdb: title.id}));
      if (!titles && left <= 0 && key) kinShort = true;
      kin.push(items(unseen(titles ?? [], 'movie', seen)));
      if (shown) kinAgain.push(items((titles ?? []).filter(title => seen.has(`movie:${title.id}`) && !listed.has(`movie:${title.id}`))));
    }
  }
  // A title more seeds suggest first; as often, a title from each in turn (the newest watched or downloaded first), each once.
  // What was on a watchlist is kept too, for Trakt's list as the rows are read (recommendedOf).
  // (What they have seen comes after the MOST that are new, never in their place; films from shows after those from films.)
  const after = (first: Item[], then: Item[]) => {const had = new Set(first.map(item => item.id)); return [...first, ...then.filter(item => !had.has(item.id))].slice(0, MOST);};
  const made = (type: 'movie' | 'series') => type === 'movie' ? [...after(films, blended(kin, MOST)), ...after(blended(again.movie, MOST), blended(kinAgain, MOST))] : [...blended(lists[type], MOST), ...blended(again[type], MOST)];
  const cc = countryIn(where.results[0]);
  // Known whole (`known`): what they watched read whole, with the hub's key, every title it goes on looked up and each seed answered
  // for. So a member who has only watched shows has Recommended Movies known empty, and it is on none of their apps (learned:D-RW-4);
  // one not known whole keeps what it knew before, and so whether that was known.
  const built: Built = !theirs?.known ? {...before, limit, ran: time, shown: shown || undefined} : {limit, movie: made('movie'), series: made('series'), certs: before.certs, listed: [...listed], ran: time, shown: shown || undefined, ...(key && !short && !unanswered ? {known: true} : {})};
  let more = short;
  if (limit !== 'all') {
    // Ratings, in the order the rows list them (Trakt's own as last read mixed in, as recommendedOf does), a movie and a show in
    // turn so neither row waits for the other.
    const trakt = (kind: string, type: 'movie' | 'series') => {try {return (JSON.parse(of(kind) ?? '[]') as Item[]).map(item => ({...item, type})).filter(item => !isSeen(seen, item));} catch {return [] as Item[];}};
    const films = mixed(trakt('movies', 'movie'), built.movie).filter(item => item.tmdb), shows = mixed(trakt('shows', 'series'), built.series).filter(item => item.tmdb);
    // A record made for their country by the chain is kept; one made before it, or for another country, is made again.
    const due = (item: Item) => !current(built.certs[tagOf({type: item.type, tmdb: item.tmdb})], cc);
    await readAhead(ask, [...films.slice(0, CALLS * 2), ...shows.slice(0, CALLS * 2)].filter(due).slice(0, CALLS * 2).map(item => CERT_OF(item.type, item.tmdb!)));
    for (let n = 0; n < Math.max(films.length, shows.length) && !more; n++) for (const item of [films[n], shows[n]]) {
      const tag = item ? tagOf({type: item.type, tmdb: item.tmdb}) : '';
      if (!item || !due(item)) continue;
      // Out of calls: the rest on the next runs (ratings held for the hub already cost none). One TMDB did not answer for is left
      // for tomorrow, and left out (or judged by the record it had) until then.
      if (ask.calls.left <= 0 && !ratingsHeld(ask, item.type, item.tmdb!)) {more = true; break;}
      const ratings = await certOf(ask, item.type, item.tmdb!);
      if (ratings !== null) built.certs = {...built.certs, [tag]: recordOf(ratings, cc)};
    }
    built.cc = cc;
    // The newest looked up are kept when there are too many.
    built.certs = Object.fromEntries(Object.entries(built.certs).slice(-CERTS_KEPT));
  }
  // Nothing to go on yet is looked at again sooner than a day; ratings left to look up, on the next runs.
  const at = more || kinShort ? time - DAY + SOON : seeds.length && key ? time : time - DAY + RETRY;
  await env.DB.batch([...ask.writes, env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND at < ?').bind(hub, TMDB_OWNER, time - 3 * DAY), env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(hub, person, RECS, at, JSON.stringify(built))]);
  return took;
}
