/* The content limit on every list the hub hands to a person's apps: one rule, in one place.
   AIOMetadata applies a person's limit to the rows it builds itself. A row the hub makes (rows.ts: the Watchlist, Recently
   Watched, Recommended, Up Next, New for you, one of their Trakt lists, a For you row the hub fills) is handed over as a
   finished list, so the hub checks it: every such list leaves through `fitting`, below, as it is asked for (rows.ts, rows).
   A row added later is filtered too, because there is no other way out.
   - The limit is the person's as it stands at that moment (foryou.ts, limitOf: their own, else their group's, else the hub's),
     so a change by the manager counts the next time a row is read. Nothing kept is filtered: the lists stay whole.
   - A title is judged by the first rating along a chain (learned:D-LM-1; `passes`): the person's own country (where they
     watch: `countryOf`, as their picks go by it, the one chosen for them when one is; learned:D-RC-2, D-RC-3), then the US, then the
     country the title is from (TMDB's origin_country, else its production countries; two at most). What a country's rating means
     for each limit is the table in data.ts (RATINGS_BY, beside CERTS); a rating it does not have is none from that country. Rated
     nowhere along the chain: Teens lets it in, Kids leaves it out (UNRATED). Anything TMDB marks adult is left out under either.
     A title whose rating has not been looked up yet is left out under either limit.
   - Ratings are kept by hub and person (rows_cache, RATINGS): for each title, by TMDB id, only the countries the chain needs, as
     a record (`recordOf`: "US:PG-13;GB:12A;@JP", the person's country there even when it has none, and after @ where the title is
     from), and the TMDB id of a title known only by its IMDb id. The country the records were made for is kept with them (`cc`).
     The ratings the Recommended rows looked up (recs.ts) count as well.
   - A record made before the chain (the US rating alone, as "PG-13" or '') is judged as it was then, by the US alone, and so is
     one made for another country than theirs now by what it has; either is looked up again, as wanted, below. So ratings fill
     over the cron step's runs, never all at once (docs/dev/features.md, Content limits, says how long).
   - A film one of everybody's rows found by asking TMDB for this limit's ratings (everyone.ts, `fits`; learned:D-AM-1) passes until its own rating
     is known, as it did when their setup asked TMDB itself; its own rating is looked up like any other, and decides once known.
   - Reading a row looks nothing up. A title it has no rating for is noted as wanted (one write, and only when there is a new
     one), and a cron step (`rate`, the last of a run, and ahead of the day's picks one run in six: index.ts) looks up the wanted titles of one person a run, CALLS calls at
     most, with that hub's own TMDB key, through the answers kept per hub (foryou.ts, tmdb). So a row is short, or empty,
     until its titles are rated, and fills in over the next runs.
   - The one TMDB answer for a title gives every country at once, and where it is from: a film's details with its release dates
     (ahead.ts, homeOf: the same answer a release's days come from), a show's with its content ratings (`showRatings`). Kept per
     hub, every country the table has, so a person in another country is judged from it with no call.
   Nothing here changes what anyone watched or has on a list: only what a row lists. */
import {CERTS, UNRATED, fitsLimit, ratedFor, ratesIn} from '../src/data';
import type {Limit} from '../src/data';
import type {Env} from './util';
import {getSecret, now, stayed} from './util';
import {NODES} from '../src/graph';
import {FIND_OF, TMDB_OWNER, askFor, peekAnswer, readAhead, found, limitOf, tagOf, tmdb} from './foryou';
export {found};
import type {Ask} from './foryou';
import {HOME_OF, homeOf} from './ahead';

// RECS: what the Recommended rows keep (recs.ts), whose ratings count here too.
export const RATINGS = 'certs', RECS = 'recs';
// CALLS: the TMDB calls one run makes at most (a title known by its TMDB id takes one, one known only by its IMDb id two).
// WANT: the titles that may wait for one person. KEPT: the ratings kept for one person, the newest. A title TMDB did not
// answer for is not asked about again for a day.
const CALLS = NODES.ratings.calls, WANT = 300, KEPT = 3000, DAY = 86400, RETRY = 6 * 3600, HUB = '#hub';
// `fits`: the limit a TMDB search that found it asked to be rated for (everyone.ts): it passes that limit until its own rating is known.
export interface Rated {id: string; type: 'movie' | 'series'; tmdb?: number; fits?: Limit}
/* `certs`: each title's record (recordOf) by tag (foryou.ts, tagOf). `ids`: the TMDB id of a title known only by its IMDb id (0: TMDB
   has none). `want`: the titles to look up, the latest asked for first. `miss`: when TMDB last did not answer for one. `ran`: the
   last look. `cc`: the person's country the records were last made for ('' for none known). */
interface Kept {certs: Record<string, string>; ids: Record<string, number>; want: Rated[]; miss: Record<string, number>; ran?: number; cc?: string}
const read = (text: string | null | undefined): Kept => {
  try {const kept = JSON.parse(text ?? '') as Partial<Kept>; return {certs: kept.certs ?? {}, ids: kept.ids ?? {}, want: Array.isArray(kept.want) ? kept.want : [], miss: kept.miss ?? {}, ...(typeof kept.cc === 'string' ? {cc: kept.cc} : {})};} catch {return {certs: {}, ids: {}, want: [], miss: {}};}
};
const keyOf = (item: Rated) => `${item.type}:${item.id}`;
/* A title's TMDB id: its own, or the one found for its IMDb id. 0 when TMDB has none; undefined while that is not known. */
const idOf = (kept: Kept, item: Rated): number | undefined => item.tmdb || Number(/^tmdb:(\d+)$/.exec(item.id)?.[1]) || kept.ids[keyOf(item)];

/* ---------- a title's ratings ---------- */
/* What TMDB's one answer for a title gives the chain: `c`, the ratings of every country the table has (data.ts, RATINGS_BY), as
   "PG|PG-13" (a film can carry one for each release); `o`, where it is from (two at most); `x`, 1 when TMDB marks it adult. */
export interface Ratings {c: Record<string, string>; o: string[]; x?: number}
// A rating as kept: none of the characters a record is written with.
const clean = (cert: unknown) => String(cert ?? '').replace(/[;:|@!]/g, '').trim();
export function ratingsIn(body: unknown, type: 'movie' | 'series'): Ratings {
  const b = body as {adult?: boolean; origin_country?: string[]; production_countries?: {iso_3166_1?: string}[]; release_dates?: {results?: {iso_3166_1?: string; release_dates?: {certification?: string}[]}[]}; content_ratings?: {results?: {iso_3166_1?: string; rating?: string}[]}};
  const c: Record<string, string> = {}, add = (country: unknown, cert: unknown) => {
    const cc = String(country ?? ''), one = clean(cert);
    if (one && ratesIn(cc) && !(c[cc] ?? '').split('|').includes(one)) c[cc] = c[cc] ? `${c[cc]}|${one}` : one;
  };
  if (type === 'movie') for (const place of b.release_dates?.results ?? []) for (const item of place.release_dates ?? []) add(place.iso_3166_1, item.certification);
  else for (const place of b.content_ratings?.results ?? []) add(place.iso_3166_1, place.rating);
  const from = Array.isArray(b.origin_country) && b.origin_country.length ? b.origin_country : (b.production_countries ?? []).map(item => item.iso_3166_1);
  return {c, o: [...new Set(from.map(String).filter(cc => /^[A-Z]{2}$/.test(cc)))].slice(0, 2), ...(b.adult ? {x: 1} : {})};
}
/* A show's details with its content ratings: one answer, kept per hub (foryou.ts, the showCert shape). */
const SHOW_RATINGS_OF = (id: number) => ['showCert', `tv/${id}?append_to_response=content_ratings`] as const;
const showRatings = (ask: Ask, id: number) => tmdb<Ratings>(ask, ...SHOW_RATINGS_OF(id), body => ratingsIn(body, 'series'));
/* The answer a title's ratings come from, for a reader that reads it ahead (source.ts, read). */
export const CERT_OF = (type: 'movie' | 'series', id: number): readonly [string, string] => type === 'movie' ? HOME_OF(id) : SHOW_RATINGS_OF(id);
/* A title's ratings as held already, whatever their age (a rating all but never changes): no call. undefined when none are held. */
const heldRatings = (ask: Ask, type: 'movie' | 'series', id: number): Ratings | undefined => {
  const held = peekAnswer<Partial<Ratings>>(ask, ...CERT_OF(type, id));
  return held?.c ? {c: held.c, o: held.o ?? [], ...(held.x ? {x: 1} : {})} : undefined;
};
/* A title's ratings: as held, else asked for (one call). null when TMDB did not answer. */
export async function certOf(ask: Ask, type: 'movie' | 'series', id: number): Promise<Ratings | null> {
  const held = heldRatings(ask, type, id);
  if (held) return held;
  const got = type === 'movie' ? await homeOf(ask, id) : await showRatings(ask, id);
  return got?.c ? {c: got.c, o: got.o ?? [], ...(got.x ? {x: 1} : {})} : null;
}
/* Whether a title's ratings are held, so a look-up costs no call. */
export const ratingsHeld = (ask: Ask, type: 'movie' | 'series', id: number) => !!heldRatings(ask, type, id);

/* A title's record, as kept for a person whose country is `cc` ('' for none known): the ratings of the countries the chain asks, each
   "CC:certs", the US's and theirs even when empty (so a record says which country it was made for), then the countries it is from
   after @. "!" first when TMDB marks it adult. A title TMDB has no entry for: rated nowhere ("US:;@"). */
export function recordOf(ratings: Ratings | null, cc: string): string {
  const c = ratings?.c ?? {}, from = ratings?.o ?? [], out = [`US:${c.US ?? ''}`];
  if (cc && cc !== 'US') out.push(`${cc}:${c[cc] ?? ''}`);
  for (const one of from) if (one !== 'US' && one !== cc && c[one]) out.push(`${one}:${c[one]}`);
  return `${ratings?.x ? '!;' : ''}${out.join(';')};@${from.join(',')}`;
}
/* A record made before the chain: the US rating alone ("PG", "PG|PG-13", '' for none). */
const before = (record: string) => !record.includes('@');
/* Whether a record is as the chain needs it for someone whose country is `cc`: made by the chain, and for their country. */
export const current = (record: string | undefined, cc: string) => record !== undefined && !before(record) && (!cc || record.split(';').some(part => part.startsWith(`${cc}:`)));
/* Whether a title's record passes a limit, for someone whose country is `cc`: the first country along the chain (theirs, the US,
   where it is from) whose ratings the table knows decides, every one of them it knows having to pass (a film's cuts); rated nowhere
   along it, UNRATED. Adult: never. A record made before the chain, by its US rating alone, as then (CERTS). None known: no. */
export const passes = (type: 'movie' | 'series', record: string | undefined, limit: Limit, cc = '') => {
  if (!CERTS[limit]) return true;
  if (record === undefined) return false;
  if (before(record)) {
    const let_ = CERTS[limit][type].split('|'), had = record.split('|').filter(Boolean);
    return had.length > 0 && had.every(rating => let_.includes(rating));
  }
  const parts = record.split(';');
  if (parts[0] === '!') return false;
  const by = new Map(parts.filter(part => part.includes(':')).map(part => [part.slice(0, part.indexOf(':')), part.slice(part.indexOf(':') + 1)]));
  const from = parts.find(part => part.startsWith('@'))?.slice(1).split(',').filter(Boolean) ?? [];
  for (const country of new Set([cc, 'US', ...from].filter(Boolean))) {
    const rated = (by.get(country) ?? '').split('|').filter(Boolean).map(cert => ratedFor(country, cert)).filter(level => level !== undefined);
    if (rated.length) return rated.every(level => fitsLimit(level, limit));
  }
  return UNRATED[limit] ?? false;
};

/* ---------- where a person is ---------- */
/* Where a person watches, one meaning for everything that goes by it (learned:D-RC-2, D-RC-3): their ratings here, their Top 10 and
   New to stream picks, Before a big release's day in cinemas (foryou.ts, gathered) and the world's Trending rows (everyone.ts,
   placeOf). The country chosen for them, when one is (D-RC-3: "Where you watch" on their page, theirs or the manager's to choose,
   the manager's alone under a content limit; kept with the rest of theirs, people.data `country`, the two-letter code: api.ts,
   setCountry). Else automatic (`autoSql`): the country worked out for them each night (where.ts: where most of their plays and
   downloads came from over the last 30 days, else their devices', changing only when that majority does), kept by hub and person
   (rows_cache, WHERE: the two-letter code); until one is first worked out for them, where they last played something here, else
   where they last downloaded something, else none (each of their latest few, by their own index, so a hub's setups read a few rows
   a person: SEEN_LAST). A statement for one person binds ?1 hub, ?2 person; one for a hub's people names p.hub, p.id. */
export const WHERE = 'country';
const SEEN_LAST = 10, lastPlaced = (table: string, at: string, hub: string, person: string) =>
  `(SELECT place FROM (SELECT place FROM ${table} WHERE hub = ${hub} AND person = ${person} ORDER BY ${at} DESC LIMIT ${SEEN_LAST}) WHERE place LIKE '%, __' LIMIT 1)`;
const chosenSql = (hub: string, person: string) => `(SELECT nullif(json_extract(data, '$.country'), '') FROM people WHERE hub = ${hub} AND id = ${person})`;
const autoSql = (hub: string, person: string) => `(SELECT items FROM rows_cache WHERE hub = ${hub} AND person = ${person} AND kind = '${WHERE}'),
  ${lastPlaced('plays', 'updated', hub, person)}, ${lastPlaced('fetches', 'at', hub, person)}`;
export const whereSql = (hub: string, person: string) => `coalesce(${chosenSql(hub, person)}, ${autoSql(hub, person)})`;
/* One statement, for a batch; read with `countryIn`. */
export const countryOf = (env: Env, hub: string, person: string) => env.DB.prepare(`SELECT ${whereSql('?1', '?2')} AS place`).bind(hub, person);
/* The same for each person in a hub ({person, place}; each read with `countryIn`), for the world's Trending rows as the setups are
   sent (native.ts) and named on the site (api.ts): so from the first minute they go by the country their picks do. With it, `found`:
   the automatic one alone, what their page offers as Automatic (learned:D-RC-3). */
export const countriesOf = (env: Env, hub: string) => env.DB.prepare(`SELECT p.id AS person, ${whereSql('p.hub', 'p.id')} AS place, coalesce(${autoSql('p.hub', 'p.id')}) AS found FROM people p WHERE p.hub = ?`).bind(hub);
/* The two-letter code a place ends with ("Lagos, NG"), or is ("NG", as kept); '' for none. */
export const codeIn = (place: string | null | undefined) => /(?:^|, )([A-Z]{2})$/.exec(place ?? '')?.[1] ?? '';
export const countryIn = (row: unknown) => codeIn((row as {place?: string | null} | undefined)?.place);

/* What is kept of someone's ratings, as one statement (so a reader can put it in a batch it makes anyway): read with `ratedBy`. */
export const ratingsOf = (env: Env, hub: string, person: string) => env.DB.prepare('SELECT kind, items FROM rows_cache WHERE hub = ? AND person = ? AND kind IN (?, ?)').bind(hub, person, RATINGS, RECS);
/* The records of both (a record made by the chain wins over one made before it; else this step's wins over the Recommended rows'),
   and the country they go by now (as this step last saw it, else as the Recommended rows' did). */
export const keptFrom = (rows: {kind: string; items: string}[]) => {
  const kept = read(rows.find(row => row.kind === RATINGS)?.items), recs = read(rows.find(row => row.kind === RECS)?.items), certs = {...recs.certs};
  for (const [tag, record] of Object.entries(kept.certs)) if (!(before(record) && certs[tag] !== undefined && !before(certs[tag]))) certs[tag] = record;
  return {kept, certs, cc: kept.cc ?? recs.cc ?? ''};
};
const keptOf = async (env: Env, hub: string, person: string) => {
  const [rows, where] = await env.DB.batch([ratingsOf(env, hub, person), countryOf(env, hub, person)]);
  return {...keptFrom(rows.results as {kind: string; items: string}[]), now: countryIn(where.results[0])};
};
/* Whether a limit lets a title through, from what is kept (ratingsOf): true or false once its rating is known, undefined while it
   is not. `want` gathers the titles not known yet that may be looked up (not waiting already, not missed in the last day), for
   `wanting`, and those whose record was made before the chain or for another country (judged meanwhile by what it has). */
export function ratedBy(rows: {kind: string; items: string}[], limit: Limit, time = now()) {
  const {kept, certs, cc} = keptFrom(rows), waiting = new Set(kept.want.map(keyOf)), want: Rated[] = [];
  const note = (item: Rated, id: number | undefined) => {
    const key = keyOf(item);
    if (!waiting.has(key) && !((kept.miss[key] ?? 0) > time - DAY)) {waiting.add(key); want.push({id: item.id, type: item.type, ...(id ? {tmdb: id} : {})});}
  };
  const pass = (item: Rated): boolean | undefined => {
    const id = idOf(kept, item), record = id ? certs[tagOf({type: item.type, tmdb: id})] : id === 0 ? recordOf(null, cc) : undefined;
    if (record !== undefined) {if (id && !current(record, cc)) note(item, id); return passes(item.type, record, limit, cc);}
    note(item, id);
    // A film a search rated for this limit found: let through, and looked up like any other, so its own rating decides once known.
    return item.fits === limit ? true : undefined;
  };
  return {pass, want, cc};
}
/* The titles to look up added to what waits for the cron step (`rate`), in one statement, so rows read at the same moment (a Home
   opening) never lose each other's, and a title two of them list waits once. null when there are none. */
export const wanting = (env: Env, hub: string, person: string, want: Rated[]) => !want.length ? null : env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, 0, json_object('certs', json('{}'), 'ids', json('{}'), 'miss', json('{}'), 'want', json(?4)))
    ON CONFLICT (hub, person, kind) DO UPDATE SET items = json_set(rows_cache.items, '$.want', (SELECT json_group_array(json(value)) FROM (SELECT value FROM json_each(?4) UNION ALL SELECT value FROM json_each(rows_cache.items, '$.want') WHERE value NOT IN (SELECT value FROM json_each(?4)) LIMIT ?5)))`)
  .bind(hub, person, RATINGS, JSON.stringify(want.slice(0, WANT)), WANT);

/* ---------- the one filter ---------- */
/* The titles of a list that a person's limit lets through, in the list's own order. No limit: the list as it is, and nothing is
   read. A title with no rating kept is left out and noted as wanted, for the cron step to look up. `told`, when given, hears
   how many were left out only because their rating is not known yet. */
export async function fitting<T extends Rated>(env: Env, hub: string, person: string, limit: Limit, items: T[], told?: {unknown: number}): Promise<T[]> {
  if (!CERTS[limit] || !items.length) return items;
  const {pass, want} = ratedBy((await ratingsOf(env, hub, person).all<{kind: string; items: string}>()).results, limit);
  const out = items.filter(item => {const fits = pass(item); if (fits === undefined && told) told.unknown++; return !!fits;});
  await wanting(env, hub, person, want)?.run();
  return out;
}

/* ---------- the cron step ---------- */
/* One step: the person whose wanted titles have waited longest has some looked up and kept. True when there was one. */
export async function rate(env: Env): Promise<boolean> {
  const time = now(), next = await env.DB.prepare(`SELECT r.hub, r.person FROM rows_cache r WHERE r.kind = ? AND r.at <= ? AND json_array_length(r.items, '$.want') > 0 AND ${stayed('r.hub', 'r.person')} ORDER BY r.at LIMIT 1`).bind(RATINGS, time).first<{hub: string; person: string}>();
  if (!next) return false;
  const {hub, person} = next, limit = await limitOf(env, hub, person);
  const set = (fields: string, ...values: unknown[]) => env.DB.prepare(`UPDATE rows_cache SET ${fields} WHERE hub = ? AND person = ? AND kind = ?`).bind(...values, hub, person, RATINGS);
  // No limit now (or gone): nothing of theirs waits. The ratings kept stay, for the day a limit is set again.
  if (!limit || !CERTS[limit]) {await set("at = ?, items = json_set(items, '$.want', json('[]'))", time).run(); return true;}
  const key = await getSecret<string>(env, hub, HUB, 'key:tmdb');
  // No TMDB key yet: looked at again later.
  if (!key) {await set('at = ?', time + RETRY).run(); return true;}
  // Their country as it is now: the records made in this run are for it, and it is kept with them for the rows read meanwhile.
  const {kept, certs, now: cc} = await keptOf(env, hub, person), had = new Set<string>(), want = kept.want.filter(item => item && typeof item.id === 'string' && (item.type === 'movie' || item.type === 'series') && !had.has(keyOf(item)) && !!had.add(keyOf(item)));
  const due = (type: 'movie' | 'series', id: number) => !current(certs[tagOf({type, tmdb: id})], cc);
  // Only the answers this run may read, of what is kept for the hub, by key in one wave (source.ts).
  const ask = askFor(env, hub, key, CALLS), done: string[] = [], wants = (item: Rated) => {const id = idOf(kept, item); return id ? (due(item.type, id) ? [CERT_OF(item.type, id)] : []) : id === undefined && /^tt\d+$/.test(item.id) ? [FIND_OF(item.id)] : [];};
  await readAhead(ask, want.slice(0, CALLS * 2).flatMap(wants).slice(0, 80));
  for (const item of want) {
    const name = keyOf(item);
    let id = idOf(kept, item);
    if (id === undefined) {
      // Known by neither id: never rated, so never listed under a limit. Not asked about again today.
      if (!/^tt\d+$/.test(item.id)) {kept.miss[name] = time; done.push(name); continue;}
      if (ask.calls.left < 2) break;
      const got = await found(ask, item.id);
      if (!got) {kept.miss[name] = time; done.push(name); continue;}
      id = kept.ids[name] = item.type === 'movie' ? got.m : got.s;
    }
    const tag = tagOf({type: item.type, tmdb: id});
    if (id && due(item.type, id)) {
      // Ratings held for the hub already (asked for someone else, or for a release's days) cost no call.
      if (ask.calls.left < 1 && !ratingsHeld(ask, item.type, id)) break;
      const ratings = await certOf(ask, item.type, id);
      // One TMDB did not answer for is left out (or judged by the record it had), and asked about again tomorrow if a row still lists it.
      if (ratings === null) kept.miss[name] = time; else kept.certs[tag] = certs[tag] = recordOf(ratings, cc);
    }
    done.push(name);
  }
  const lately = Object.fromEntries(Object.entries(kept.miss).filter(([, at]) => at > time - DAY));
  // What was looked up is kept, and what was dealt with leaves what waits, as it is in the database now: a row read meanwhile
  // may have added to it.
  await env.DB.batch([...ask.writes, env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND at < ?').bind(hub, TMDB_OWNER, time - 3 * DAY),
    set(`at = ?, items = json_object('ran', ?, 'cc', ?, 'certs', json(?), 'ids', json(?), 'miss', json(?), 'want', (SELECT json_group_array(json(w.value)) FROM json_each(rows_cache.items, '$.want') w
      WHERE (json_extract(w.value, '$.type') || ':' || json_extract(w.value, '$.id')) NOT IN (SELECT value FROM json_each(?))))`, time, time, cc, JSON.stringify(Object.fromEntries(Object.entries(kept.certs).slice(-KEPT))), JSON.stringify(Object.fromEntries(Object.entries(kept.ids).slice(-KEPT))), JSON.stringify(lately), JSON.stringify(done))]);
  return true;
}
