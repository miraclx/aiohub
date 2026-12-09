/* Search that understands what was typed. AIOMetadata's own search finds titles by their names; people also type a theme ("zombie
   films", "korean thrillers", "90s", "like Arrival"), a person, a company or a name misspelt. The hub works out what the words
   mean from TMDB, with the hub's own key, lists the titles that fit, and has the person's own AIOMetadata answer for those titles
   (Items?Ids=), so what an app shows is their server's own items: their posters, their watched ticks, their ids.
   Measured in the search study of 4 Dec 2026 (306 queries, frozen before any system ran; a blind judge): on held-out titles the
   hub was never worse than AIOMetadata's own search and better on misspellings, a title with its year, names in other words and
   themes. This file is that study's algorithm, as frozen and followed up (keyword titles that name the word first; a person by
   their credits; genres said in the plural).
   - Who answers is decided by the words, never by which answer comes first: the hub's when what TMDB said for them has titles
     within the person's settings, else their server's own search, asked only then (front.ts). What TMDB says is the same in any
     running copy, so the same words get the same list from one ask to the next, their later pages and their suggestions too.
     Only a search slower than HEDGE has their server asked as well, and whichever answer comes first is sent.
   - What runs it: a search from an app signed in with their own AIOMetadata (front.ts, VIA), for films and shows only, SHORT
     letters or more, with no other filter (a library, favourites, a genre...): anything else goes to their server as before.
   - Calls: TMDB, at most CALLS a search (and Wikipedia's suggestions, counted with them, only when TMDB found nothing at all and
     the device has not searched again for IDLE: understood). A search a newer one from the same device (every device waiting
     for it) has replaced asks nothing more, is not kept, and its titles are not asked of their server. What TMDB said is kept
     ten minutes in this running copy's memory alone, by hub, person and words, so a search typed letter by letter, or asked
     twice by an app, asks once; the same request asked twice at once asks their server once (kept.ts, together). The words
     typed are never kept anywhere else, written to the database or logged by the hub, and what is kept in memory goes once it
     is ten minutes old.
   - What TMDB's words are (genres, languages, countries, its US services and TV networks) is kept for the whole site, a week, in
     the database (WORDS), read once by each running copy (a search waits for that one read): nothing in it is anybody's.
     Demonyms are demonyms.json, from Wikidata.
   - Under a content limit a title is listed only when the US rating the hub keeps for that person lets it through, as on their
     rows (limit.ts, ratedBy: one read, nothing looked up or noted from a search): no rating known, not listed. With "Hide
     unreleased titles" on, a show not on the air yet is not listed, nor a film dated in the future, nor one of the last
     UNRELEASED days unless the day it came out to watch at home that the hub keeps (ahead.ts, home) has come; a title named
     just as the words are is listed all the same (it is what was asked for). Both leave out titles before a page is cut, from
     MORE found. Nothing adult is asked for.
   - Pages: by the same rule, so every page of the same words is the hub's; a page past its end is empty, with its count. */
import {defaultSettings} from '../src/data';
import type {Settings} from '../src/data';
import type {Env} from './util';
import {borrowed, getSecret, now, sha} from './util';
import {packed} from './here';
import {TMDB_OWNER, askFor, peekAnswer, readAhead} from './foryou';
import {ratedBy, ratingsOf} from './limit';
import {HOME_OF} from './ahead';
import {together} from './kept';
import demonyms from './demonyms.json';

// CALLS: a search's outside calls at most. MOST: the titles a search lists. KEEP: how long a search's TMDB part is kept (ms).
// MORE: the titles a search keeps, so a content limit or "Hide unreleased titles" still leaves enough to list.
// HEDGE: how long the hub's answer is waited for before their server's own search is asked as well (front.ts), whichever comes
// first then sent: their own search's p90 in the study (2,029 ms). Lower, it fires on more first asks (at least 3 of 14 planned
// words took over 1.2 s on TEST, 4 Dec) and which side answers depends on the clock again. HYDRATE: their server's answer for
// the titles. SHORT: fewer letters than this read no better than titles do (the study's three and four letters), so they are
// AIOMetadata's at once. IDLE: how long a device must not have searched again before Wikipedia is asked for its words, so
// words still being typed are not sent there (226 of 258 keystrokes that reached it before, at phone speed).
// GUARD: a theme named by one keyword word would stand only when at least GUARD of its first ten titles by votes say that word in
// their name or overview (TMDB's keyword tags are incidental on big titles: "kidnapping" lists Inception), else AIOMetadata's
// answer. Off (0): tuned on the study's tuning set it chose 4, but on a third set of 40 keywords (4 Dec, blind judge, top 10) the
// 18 searches it handed to AIOMetadata were worse there (75 fit, 9 did not, of 142 shown) than the hub's (117, 26, of 180), and
// "friends" and "community" lost their title's first place.
export const CALLS = 16, HEDGE = 2000, IDLE = 800;
const LEFT = 6, SHORT = 5, MOST = 60, MORE = 200, KEEP = 600_000, HYDRATE = 2500, ASK = 4000, WEEK = 7 * 86400, UNRELEASED = 120, GUARD = 0;
const SITE = '#site', WORDS = 'search:words';
const e = encodeURIComponent;

/* ---------- words ---------- */
export const fold = (text: unknown) => String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const sq = (text: unknown) => fold(text).replace(/ /g, '');
/* What a run of words names in TMDB's own vocabulary. */
type Ent = {k: 'genre'; m: number[]; t: number[]; n: string} | {k: 'country'; c: string; n: string} | {k: 'lang'; l: string; n: string} | {k: 'prov'; p: number; n: string} | {k: 'company'; id: number} | {k: 'net'; id: number[]};
interface Named {id: number; name: string}
/* TMDB's words as kept for the site: its genres, languages, countries, US services and TV networks (name, ids). */
export interface Words {at: number; gm: Named[]; gt: Named[]; langs: {iso_639_1: string; english_name: string}[]; countries: {iso_3166_1: string; english_name: string}[]; providers: {provider_id: number; provider_name: string}[]; networks: [string, number[]][]}
interface Vocabulary {V: Map<string, Ent>; NET: Map<string, number[]>}
/* The vocabulary, as the study built it: the first name in wins; a language's name before a people's ("korean" is the language). */
export function vocabularyOf(words: Words | null): Vocabulary {
  const V = new Map<string, Ent>(), put = (name: string, ent: Ent) => {const n = fold(name); if (n && !V.has(n)) V.set(n, ent);};
  if (!words) return {V, NET: new Map()};
  const parts = (name: string) => {const f = fold(name); return [f, ...f.split(' and ')];};
  const genre = (n: string): Ent => ({k: 'genre', m: words.gm.filter(g => parts(g.name).includes(n)).map(g => g.id), t: words.gt.filter(g => parts(g.name).includes(n)).map(g => g.id), n});
  for (const g of [...words.gm, ...words.gt]) for (const p of parts(g.name)) put(p, genre(p));
  // The same thing under two names on TMDB: its films' name and its shows' ("Science Fiction", "Sci-Fi & Fantasy").
  const a = V.get('science fiction'), b = V.get('sci fi');
  if (a?.k === 'genre' && b?.k === 'genre') {a.t = b.t; b.m = a.m;}
  for (const c of words.countries) put(c.english_name, {k: 'country', c: c.iso_3166_1, n: fold(c.english_name)});
  for (const l of words.langs) if (l.iso_639_1 !== 'xx' && fold(l.english_name) !== 'no language') for (const p of l.english_name.split(/[;,]/)) put(p, {k: 'lang', l: l.iso_639_1, n: fold(p)});
  for (const [n, c] of Object.entries(demonyms as Record<string, string>)) put(n, {k: 'country', c, n});
  for (const p of words.providers) put(p.provider_name, {k: 'prov', p: p.provider_id, n: fold(p.provider_name)});
  // A genre said in the plural, the commonest way to name one ("thrillers", "comedies", "westerns"), where nothing else has that
  // name: 6 of 6 read as genre, no top 10 of the study's 306 searches changed (4 Dec).
  for (const [n, ent] of [...V]) if (ent.k === 'genre') {const last = n.split(' ').pop()!, many = n.slice(0, n.length - last.length) + (/y$/.test(last) ? `${last.slice(0, -1)}ies` : /(s|x|ch|sh)$/.test(last) ? `${last}es` : `${last}s`); if (!V.has(many)) V.set(many, ent);}
  return {V, NET: new Map(words.networks)};
}

/* The sentence: what is closed-class is taken off (kind words, a decade or year, "like X"); the rest is names. */
interface Read {r: string; kind: 'movie' | 'tv' | null; from: number; to: number; like?: string}
export function read(q: string): Read {
  let r = fold(q.replace(/'s\b/g, 's')), from = 0, to = 0, m: RegExpExecArray | null, z: RegExpExecArray | null;
  const lk = /^(?:(?:tv )?(?:movies?|films?|shows?|series|something|titles?) )?(?:like|similar to) (.+)$/.exec(r);
  if (lk) return {r: '', kind: null, from: 0, to: 0, like: lk[1]};
  if ((m = /\b(?:(19|20)?(\d0)s)\b/.exec(r))) {const d = +m[2], c = m[1] ? +m[1] : d >= 30 ? 19 : 20; from = c * 100 + d; to = from + 9; r = r.replace(m[0], ' ');}
  else if ((m = /\b(19[1-9]\d|20[0-4]\d)\b/.exec(r))) {from = to = +m[1]; r = r.replace(m[0], ' ');}
  const ks: string[] = [], K = 'tv shows?|tv series|tv|movies?|films?|shows?|series|cinema';
  r = r.replace(/\s+/g, ' ').trim();
  while ((z = new RegExp(`^(.*?)(?:^| )(${K})$`).exec(r))) {ks.push(z[2]); r = z[1].trim();}
  if ((z = new RegExp(`^(${K})(?: and (?:${K}))? (?:about|with|on|from|by|of|in|set in) (.+)$`).exec(r))) {ks.push(z[1]); r = z[2];}
  let kind: Read['kind'] = null;
  if (ks.length) {const mv = ks.some(k => /movie|film|cinema/.test(k)), tv = ks.some(k => /show|series|tv/.test(k)); kind = mv === tv ? null : mv ? 'movie' : 'tv';}
  return {r: r.replace(/\s+/g, ' ').trim(), kind, from, to};
}
/* Names found in the kept vocabulary, the longest first; the words left over. */
function local(voc: Vocabulary, r: string) {
  const w = r.split(' ').filter(Boolean), ents: Ent[] = [], left: string[] = [];
  let i = 0;
  while (i < w.length) {
    let hit = false;
    for (let n = Math.min(4, w.length - i); n > 0; n--) {const x = voc.V.get(w.slice(i, i + n).join(' ')); if (x) {ents.push(x); i += n; hit = true; break;}}
    if (!hit) left.push(w[i++]);
  }
  return {ents, rest: left.join(' ')};
}

/* ---------- titles ---------- */
/* A film or show as TMDB lists it. `d`: its date (a film's release, a show's first airing). `g`: how its name fits the words. */
export interface Title {key: string; k: 'movie' | 'tv'; id: number; t: string; o: string; ov: string; y: number; d: string; v: number; p: number; g?: number}
type Raw = Record<string, unknown> & {id?: number; adult?: boolean; media_type?: string};
const results = (body: unknown): Raw[] => ((body as {results?: Raw[]} | null)?.results ?? []).filter(x => x && !x.adult);
const one = (x: Raw, k: 'movie' | 'tv'): Title => {const d = String(x.release_date ?? x.first_air_date ?? ''); return {key: k + x.id, k, id: Number(x.id), t: String(x.title ?? x.name ?? ''), o: String(x.original_title ?? x.original_name ?? ''), ov: String(x.overview ?? ''), y: +d.slice(0, 4) || 0, d, v: Number(x.vote_count) || 0, p: Number(x.popularity) || 0};};
const zip = <T>(A: T[], B: T[]) => {const o: T[] = []; for (let i = 0; i < Math.max(A.length, B.length); i++) {if (A[i]) o.push(A[i]); if (B[i]) o.push(B[i]);} return o;};
const strip = (f: string) => f.replace(/^(the|a|an) /, '');
/* 3: the name is the words; 2: it starts with them; 1: it holds each word (the last as a word's start); 0: none of that. */
function grade(x: Title, f: string) {
  const s = [fold(x.t), fold(x.o)].flatMap(t => [t, strip(t)]), g = strip(f);
  if (s.some(t => t === f || t === g)) return 3;
  if (s.some(t => t.startsWith(f) || t.startsWith(g))) return 2;
  const w = f.split(' ');
  return s.some(t => w.every((y, i) => i < w.length - 1 ? ` ${t} `.includes(` ${y} `) : ` ${t}`.includes(` ${y}`))) ? 1 : 0;
}
const order = (list: Title[], f: string, year = 0) => list.map((x, i) => ({x, g: grade(x, f) + (year && Math.abs(x.y - year) <= 1 ? .5 : 0), s: Math.log10(x.v + 1) + Math.log10(x.p + 1) - i * 0.02}))
  .sort((a, b) => b.g * 1.2 + b.s - (a.g * 1.2 + a.s)).map(z => ({...z.x, g: z.g}));
const uniq = (l: Title[]) => [...new Map(l.map(x => [x.key, x])).values()];

/* One search's asking: TMDB by path (each path once), Wikipedia's suggestions, CALLS between them at most. */
interface Asker {tmdb: (path: string) => Promise<unknown>; wiki: (q: string) => Promise<string[] | null>; voc: Vocabulary; within: (most: number) => Asker}
/* `within`: the same, sharing its count, that stops at `most` (what Wikipedia's suggestions lead to keeps its calls). */
export function askerOf(fetcher: (url: string) => Promise<unknown>, base: string, key: string, wikiBase: string, voc: Vocabulary, counted = {calls: 0}, most = CALLS, asked = new Map<string, Promise<unknown>>()): Asker {
  const once = (id: string, url: () => string) => {
    let got = asked.get(id);
    if (!got) {got = counted.calls < most ? (counted.calls++, fetcher(url()).catch(() => null)) : Promise.resolve(null); asked.set(id, got);}
    return got;
  };
  return {
    voc, within: less => askerOf(fetcher, base, key, wikiBase, voc, counted, Math.min(most, less), asked),
    tmdb: path => once(path, () => `${base}/${path}${path.includes('?') ? '&' : '?'}api_key=${e(key)}`),
    wiki: async q => {const got = await once(`wiki:${q}`, () => `${wikiBase}/w/api.php?action=opensearch&profile=fuzzy&limit=3&redirects=resolve&format=json&search=${e(q)}`) as unknown[] | null; return Array.isArray(got?.[1]) ? (got![1] as unknown[]).map(String) : null;},
  };
}

async function titles(s: Asker, q: string, how: 'two' | 'multi' = 'two') {
  if (how === 'multi') {const r = results(await s.tmdb(`search/multi?query=${e(q)}`)); return {list: r.filter(x => x.media_type === 'movie' || x.media_type === 'tv').map(x => one(x, x.media_type as 'movie' | 'tv')), people: r.filter(x => x.media_type === 'person')};}
  // (The study asked search/person here too, as the meaning's own ask: its answer was never used.)
  const [a, b] = await Promise.all([s.tmdb(`search/movie?query=${e(q)}`), s.tmdb(`search/tv?query=${e(q)}`)]);
  return {list: zip(results(a).map(x => one(x, 'movie')), results(b).map(x => one(x, 'tv'))), people: [] as Raw[]};
}
type Leg = Title[] & {total?: number};
/* TMDB's discover, for one kind, by the vocabulary's names, keywords and the years said. */
async function disc(s: Asker, k: 'movie' | 'tv', ents: Ent[], kw: number[], o: Read, sort: string, minv: number): Promise<Leg> {
  const p = new URLSearchParams({include_adult: 'false', sort_by: sort}), kws = [...kw];
  const genres = ents.filter(x => x.k === 'genre') as Extract<Ent, {k: 'genre'}>[];
  // A genre one kind has not (a show's "Soap" for films): the keyword of that name, else nothing of that kind.
  for (const g of genres) if (!g[k === 'movie' ? 'm' : 't'].length) {const hit = results(await s.tmdb(`search/keyword?query=${e(g.n)}`)).find(x => fold(x.name) === g.n); if (hit) kws.push(Number(hit.id)); else return [];}
  const gs = genres.map(g => g[k === 'movie' ? 'm' : 't'].join('|')).filter(Boolean);
  if (gs.length) p.set('with_genres', gs.join(','));
  if (kws.length) p.set('with_keywords', kws.join(','));
  const by = <K extends Ent['k']>(n: K) => ents.filter(x => x.k === n) as Extract<Ent, {k: K}>[];
  if (by('country').length) p.set('with_origin_country', by('country').map(x => x.c).join('|'));
  if (by('lang').length) p.set('with_original_language', by('lang').map(x => x.l).join('|'));
  if (by('prov').length) {p.set('with_watch_providers', by('prov').map(x => x.p).join('|')); p.set('watch_region', 'US'); p.set('with_watch_monetization_types', 'flatrate');}
  if (by('company').length) p.set('with_companies', by('company').map(x => x.id).join('|'));
  if (by('net').length) {if (k === 'movie') return []; p.set('with_networks', by('net').flatMap(x => x.id).join('|'));}
  if (o.from) {p.set(k === 'movie' ? 'primary_release_date.gte' : 'first_air_date.gte', `${o.from}-01-01`); p.set(k === 'movie' ? 'primary_release_date.lte' : 'first_air_date.lte', `${o.to}-12-31`);}
  if (minv) p.set('vote_count.gte', String(minv));
  const r = await s.tmdb(`discover/${k}?${p}`), L: Leg = results(r).map(x => one(x, k));
  L.total = Number((r as {total_results?: number} | null)?.total_results) || 0;
  return L;
}

/* What the words mean. null: nothing it is sure of. */
interface Meaning {why: string; o: Read; ents: Ent[]; K?: Raw; C?: Raw[]; N?: number[] | null; person?: Raw | null; list?: Title[]; like?: string; leg?: string; n?: number}
const WORKED = ['Director', 'Creator', 'Screenplay', 'Writer'], TALK = [10767, 10763];
const own = (x: Raw) => !x.adult && !((x.genre_ids as number[] | undefined) ?? []).some(g => TALK.includes(g)) && !/\b(self|himself|herself)\b/i.test(String(x.character ?? ''));
/* A person, when the words are their full name: the best known of those so named, if their own work holds three titles of 100
   votes or more (as cast, director, writer or creator). */
async function personOf(s: Asker, people: Raw[], word: string) {
  if (!word.includes(' ')) return null;
  const top = [...people].sort((a, b) => Number(b.popularity) - Number(a.popularity))[0];
  if (!top) return null;
  const c = await s.tmdb(`person/${top.id}/combined_credits`) as {cast?: Raw[]; crew?: Raw[]} | null, seen = new Set<string>();
  const credited = [...(c?.cast ?? []), ...(c?.crew ?? []).filter(x => ['Directing', 'Writing', 'Creator'].includes(String(x.department)) || WORKED.includes(String(x.job)))].filter(x => !seen.has(`${x.media_type}${x.id}`) && !!seen.add(`${x.media_type}${x.id}`) && own(x));
  return credited.filter(x => Number(x.vote_count) >= 100).length >= 3 ? top : null;
}
async function meaning(s: Asker, q: string): Promise<Meaning | null> {
  const o = read(q), {V, NET} = s.voc;
  if (o.like) {
    const b = order((await titles(s, o.like, 'multi')).list, fold(o.like))[0];
    if (!b || b.g! < 2) return null;
    return {why: 'like', o, ents: [], like: b.key, list: [b, ...results(await s.tmdb(`${b.k}/${b.id}/recommendations`)).map(x => one(x, b.k))]};
  }
  const full = fold(q), all = V.get(full);
  if (all) return {why: all.k, o: {r: full, kind: null, from: 0, to: 0}, ents: [all]};
  const f = o.r;
  if (!f) return o.from ? {why: 'when', o, ents: []} : null;
  const whole = V.get(f);
  if (whole) return {why: whole.k, o, ents: [whole]};
  const lo = local(s.voc, f), word = lo.ents.length ? lo.rest : f;
  if (!word) return {why: lo.ents.map(x => x.k).join('+'), o, ents: lo.ents};
  const [k, kf, c, p] = await Promise.all([s.tmdb(`search/keyword?query=${e(word)}`), lo.ents.length ? s.tmdb(`search/keyword?query=${e(f)}`) : null, lo.ents.length ? null : s.tmdb(`search/company?query=${e(o.from ? word : full)}`), lo.ents.length ? null : s.tmdb(`search/person?query=${e(word)}`)]);
  const KF = results(kf).find(x => sq(x.name) === sq(f));
  if (KF) return {why: 'kw', o, ents: [], K: KF, C: [], N: null, person: null};
  const ex = (r: unknown) => results(r).filter(x => sq(x.name) === sq(word));
  const P = await personOf(s, ex(p), word), K = ex(k)[0], C = results(c).filter(x => [sq(word), sq(full)].includes(sq(x.name))), N = lo.ents.length ? null : NET.get(word) ?? null;
  if (P) return {why: 'person', o, ents: [], person: P};
  if (K || C.length || N) return {why: [...lo.ents.map(x => x.k), K ? 'kw' : '', C.length ? 'co' : '', N ? 'net' : ''].filter(Boolean).join('+'), o, ents: lo.ents, K, C, N, person: null};
  return null;
}
/* The stems of a keyword's words: a title "mentions" it when its name or overview holds each at a word's start. */
const mentions = (K: Raw) => {const st = fold(K.name).split(' ').map(w => w.slice(0, Math.max(4, w.length - 3))); return (x: Title) => {const t = ' ' + fold(`${x.t} ${x.o} ${x.ov}`); return st.every(w => t.includes(' ' + w));};};
async function answer(s: Asker, q: string): Promise<Meaning | null> {
  const m = await meaning(s, q);
  if (!m || m.list) return m;
  const svc = m.ents.some(x => x.k === 'prov'), sort = svc ? 'popularity.desc' : 'vote_count.desc', mv = svc ? 300 : 0, tv = svc ? 100 : 0;
  if (m.person) {
    const c = await s.tmdb(`person/${m.person.id}/combined_credits`) as {cast?: Raw[]; crew?: Raw[]} | null, seen = new Set<string>(), act = m.person.known_for_department === 'Acting';
    const L = [...(act ? c?.cast ?? [] : []), ...(c?.crew ?? []).filter(x => WORKED.includes(String(x.job))), ...(act ? [] : c?.cast ?? [])]
      .filter(x => (x.media_type === 'movie' || x.media_type === 'tv') && !seen.has(`${x.media_type}${x.id}`) && !!seen.add(`${x.media_type}${x.id}`) && own(x)).map(x => one(x, x.media_type as 'movie' | 'tv'));
    return {...m, list: L.sort((a, b) => b.v - a.v)};
  }
  const run = async (w: string, ents: Ent[], kw: number[]) => {const [a, b] = await Promise.all([m.o.kind === 'tv' ? [] as Leg : disc(s, 'movie', ents, kw, m.o, sort, mv), m.o.kind === 'movie' ? [] as Leg : disc(s, 'tv', ents, kw, m.o, sort, tv)]); return {w, a, b, n: (a.total ?? 0) + (b.total ?? 0)};};
  const legs = await Promise.all([
    ...(m.K ? [run('kw', m.ents, [Number(m.K.id)])] : []),
    ...(m.C?.length ? [run('co', [...m.ents, ...m.C.slice(0, 5).map(c => ({k: 'company', id: Number(c.id)}) as Ent)], [])] : []),
    ...(m.N ? [run('net', [...m.ents, {k: 'net', id: m.N}], [])] : []),
    ...(!m.K && !m.C?.length && !m.N ? [run('disc', m.ents, [])] : []),
  ]);
  const g = legs.sort((x, y) => y.n - x.n)[0];
  let Z = zip(g.a, g.b);
  // A keyword's titles that name it first, by votes; then the rest by votes.
  if (g.w === 'kw') {const has = mentions(m.K!), L = [...g.a, ...g.b].sort((a, b) => b.v - a.v); Z = [...L.filter(has), ...L.filter(x => !has(x))];}
  return {...m, list: [...Z.filter(x => x.v >= 10), ...Z.filter(x => x.v < 10)], leg: g.w, n: g.n};
}

const LOCAL = /^(genre|lang|country|prov|when)(\+(genre|lang|country|prov))*$/;
async function combo(s: Asker, q: string) {
  const f = fold(q), o = read(q), [a, m] = await Promise.all([titles(s, q), answer(s, q)]);
  let tl: Title[] = order(a.list, f);
  // A year said beside a title.
  if (o.from && o.from === o.to && o.r && !tl.some(x => x.g! >= 2)) {const l = order((await titles(s, o.r)).list, o.r, o.from).filter(x => x.g! >= 2); tl = [...l.filter(x => Math.abs(x.y - o.from) <= 1), ...l.filter(x => Math.abs(x.y - o.from) > 1), ...tl];}
  let how = 'titles', out: Title[] = tl;
  const n = m ? (m.person || m.like ? m.list!.length : m.n ?? m.list?.length ?? 0) : 0, strong = !!m && (!!m.person || !!m.like || (LOCAL.test(m.why) && !m.ents.some(x => x.k === 'lang' && n < 30)));
  const ex = tl.filter(x => x.g! >= 3 && x.v >= 10).slice(0, 3), famous = ex.some(x => x.v >= 200);
  if (m && m.list?.length && n >= 10) {
    how = m.why;
    const pre = tl.filter(x => x.g! >= 2 && x.g! < 3 && x.v >= 1000).slice(0, 2), rest = tl.filter(x => x.g! >= 1);
    if (!strong && famous && n < 200) {out = [...ex, ...rest.slice(0, 8), ...m.list, ...tl]; how += ' (after)';}
    else if (strong) out = [...ex.filter(x => x.v >= 200), ...pre, ...m.list.slice(0, 6), ...ex, ...m.list, ...tl];
    else {const R = rest.filter(x => x.v >= 100 && !ex.includes(x) && !pre.includes(x)); out = [...ex, ...pre, ...zip(m.list, R), ...tl];}
  }
  return {list: uniq(out), how, n, m};
}
/* Nothing found, or nothing sure: the words one by one, as keywords. */
async function loose(s: Asker, q: string) {
  const o = read(q), lo = local(s.voc, o.r), ws = lo.rest.split(' ').filter(Boolean).slice(0, 5);
  if (ws.length < 2 && !lo.ents.length) return null;
  const cand = ([...ws.slice(0, -1).map((w, i) => [`${w} ${ws[i + 1]}`, i, 2]), ...ws.map((w, i) => [w, i, 1])] as [string, number, number][]).filter(x => x[0].length > 3).slice(0, 7);
  const hit = (await Promise.all(cand.map(async ([w, i, n]) => {const k = results(await s.tmdb(`search/keyword?query=${e(w)}`)).find(x => sq(x.name) === sq(w)); return k ? {id: Number(k.id), name: String(k.name), i, n} : null;}))).filter(x => !!x);
  const ks: typeof hit = [], took = new Set<number>();
  for (const h of hit) if (![...Array(h.n).keys()].some(j => took.has(h.i + j))) {ks.push(h); for (let j = 0; j < h.n; j++) took.add(h.i + j);}
  if (!ks.length || (took.size + lo.ents.length) * 2 < ws.length + lo.ents.length) return null;
  const go = async (kw: number[]) => {const [a, b] = await Promise.all([o.kind === 'tv' ? [] : disc(s, 'movie', lo.ents, kw, o, 'vote_count.desc', 0), o.kind === 'movie' ? [] : disc(s, 'tv', lo.ents, kw, o, 'vote_count.desc', 0)]); const Z = zip<Title>(a, b).filter(x => x.v >= 10); return {list: Z, n: Z.length};};
  let r = await go(ks.map(k => k.id));
  if (r.n < 5 && ks.length > 1) r = (await Promise.all(ks.filter(k => k.n * 2 + lo.ents.length * 2 >= ws.length + lo.ents.length).map(k => go([k.id])))).sort((a, b) => b.n - a.n)[0] ?? r;
  return r.n >= 5 ? {...r, how: 'loose'} : null;
}
/* The titles for what was typed, best first, MORE at most. null: AIOMetadata's answer is the better one (nothing found, or a
   theme of one keyword word whose titles do not say it: GUARD). `how` says which way it went, never the words. */
export async function understood(s: Asker, q: string): Promise<{list: Title[]; how: string} | null> {
  const c = await combo(s, q), f = fold(q), sure = c.n >= 10, found = c.list.some(x => x.g! >= 1 && x.v >= 20), fine = found || sure;
  let list = c.list, how = c.how;
  // Wikipedia only when TMDB found nothing at all: asked also for a small theme with no well-known title of its name, it changed
  // no top 10 of the study's 306 searches (4 Dec) and held "pixar" up behind it for seconds.
  if (f.length >= 4 && !fine) {
    // The words one by one go alongside, short of the last LEFT calls, which what Wikipedia suggests may need.
    const [w, l] = await Promise.all([s.wiki(q), loose(s.within(CALLS - LEFT), q)]);
    let out: Title[] | null = null;
    for (const t of [...new Set((w ?? []).map(t => t.replace(/ \(.*/, '')))].slice(0, 3)) {
      if (fold(t) === f) continue;
      const m = await answer(s, t);
      if (m?.list?.length && (LOCAL.test(m.why) || m.person)) {out = [...m.list]; how = 'wiki'; break;}
      const tt = order((await titles(s, t, 'multi')).list, fold(t)).filter(x => x.g! >= 2 && x.v >= 20);
      if (tt.length) {out = tt; how = 'wiki'; break;}
    }
    // A title in another language that TMDB found by its own other names stays first.
    const xt = c.list.filter(x => x.g! >= 3).slice(0, 2);
    if (out) list = uniq(xt.concat(c.list.length && !sure ? [...(c.list[0].v >= 100 ? c.list.slice(0, 2) : []), ...out, ...c.list] : [...out, ...c.list]));
    else if (l) {list = uniq([...xt, ...(c.list[0]?.v >= 100 ? c.list.slice(0, 2) : []), ...l.list, ...c.list]); how = l.how;}
  }
  const K = c.m?.K;
  if (GUARD && K && c.m!.leg === 'kw' && !fold(K.name).includes(' ') && how !== 'titles' && how !== 'wiki' && how !== 'loose') {
    const has = mentions(K);
    if ([...c.m!.list!].sort((a, b) => b.v - a.v).slice(0, 10).filter(has).length < GUARD) return null;
  }
  return list.length ? {list: list.slice(0, MORE), how} : null;
}

/* ---------- the site's vocabulary ---------- */
const tmdbBase = (env: Env) => env.TMDB_API ?? 'https://api.themoviedb.org/3';
const getJson = async (url: string) => {const got = await fetch(url, {headers: {accept: 'application/json', 'user-agent': AGENT}, signal: AbortSignal.timeout(ASK)}).catch(() => null); return got?.ok ? got.json().catch(() => null) : null;};
// Wikipedia asks to be told who calls it.
const AGENT = 'AIOHub/1.0 (search suggestions for a self-hosted media hub; https://github.com/miraclx/aiohub)';
/* TMDB's TV networks, from its daily export file (the newest of the last three days). */
async function networksOf(env: Env): Promise<[string, number[]][] | null> {
  for (let back = 0; back < 3; back++) {
    const day = new Date(Date.now() - back * 86400_000), name = `${String(day.getUTCMonth() + 1).padStart(2, '0')}_${String(day.getUTCDate()).padStart(2, '0')}_${day.getUTCFullYear()}`;
    const got = await fetch(`${env.TMDB_FILES ?? 'https://files.tmdb.org'}/p/exports/tv_network_ids_${name}.json.gz`, {headers: {'user-agent': AGENT}, signal: AbortSignal.timeout(8000)}).catch(() => null);
    if (!got?.ok || !got.body) {await got?.body?.cancel(); continue;}
    const bytes = new Uint8Array(await got.arrayBuffer()), text = bytes[0] === 0x1f && bytes[1] === 0x8b ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text().catch(() => '') : new TextDecoder().decode(bytes);
    const NET = new Map<string, number[]>();
    for (const line of text.split('\n')) {try {const x = JSON.parse(line) as Named, n = fold(x.name); if (n && Number(x.id) > 0) {const ids = NET.get(n) ?? []; if (ids.length < 4) NET.set(n, [...ids, Number(x.id)]);}} catch {/* a line that is not one */}}
    if (NET.size) return [...NET];
  }
  return null;
}
/* TMDB's words asked for anew: null when any part did not answer (the kept ones stand). */
async function wordsFresh(env: Env, key: string): Promise<Words | null> {
  const ask = (path: string) => getJson(`${tmdbBase(env)}/${path}${path.includes('?') ? '&' : '?'}api_key=${e(key)}`);
  const [gm, gt, langs, countries, providers, networks] = await Promise.all([ask('genre/movie/list'), ask('genre/tv/list'), ask('configuration/languages'), ask('configuration/countries'), ask('watch/providers/movie?watch_region=US'), networksOf(env)]) as [{genres?: Named[]} | null, {genres?: Named[]} | null, Words['langs'] | null, Words['countries'] | null, {results?: Words['providers']} | null, Words['networks'] | null];
  if (!gm?.genres || !gt?.genres || !Array.isArray(langs) || !Array.isArray(countries) || !providers?.results || !networks) return null;
  return {at: now(), gm: gm.genres.map(({id, name}) => ({id, name})), gt: gt.genres.map(({id, name}) => ({id, name})), langs: langs.map(({iso_639_1, english_name}) => ({iso_639_1, english_name})), countries: countries.map(({iso_3166_1, english_name}) => ({iso_3166_1, english_name})), providers: providers.results.map(({provider_id, provider_name}) => ({provider_id, provider_name})), networks};
}
/* The vocabulary, read by each running copy behind its first request from a person's app (warm); a search that comes before it
   is read waits for that one read (shared), not for TMDB. Older than a week, or never made: made anew behind, with the hub's own
   TMDB key (a search meanwhile with none at all is AIOMetadata's). A try that did not end with one is made again in ten minutes,
   an old one renewed in an hour. What is kept between requests is the vocabulary once read; the read under way another request began
   is waited for READING from its start at most (borrowed, util.ts: that request may have been cut off, learned:L-CF-03), then this
   request reads for itself; and `warming` (when a renewal began) holds others off WARMING at most, should it never end. */
const READING = 5000, WARMING = 60_000;
let vocabulary: {voc: Vocabulary; at: number} | null = null, warming = 0, again = 0, reading: {at: number; read: Promise<void>} | null = null;
async function wordsKept(env: Env) {
  const under = reading, time = Date.now();
  if (under && time - under.at < READING && await borrowed(under.read, under.at + READING - time)) return;
  if (vocabulary) return;
  const read: Promise<void> = (async () => {
    const row = await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(SITE, TMDB_OWNER, WORDS).first<{items: string}>();
    let kept: Words | null = null; try {kept = row ? JSON.parse(row.items) as Words : null;} catch {kept = null;}
    if (kept?.gm && !vocabulary) vocabulary = {voc: vocabularyOf(kept), at: kept.at};
  })().catch(() => undefined).finally(() => {if (reading?.read === read) reading = null;});
  reading = {at: time, read};
  await read;
}
export function warm(env: Env, ctx: ExecutionContext, hub: string) {
  if (Date.now() - warming < WARMING || Date.now() < again || (vocabulary && now() - vocabulary.at <= WEEK)) return;
  warming = Date.now();
  ctx.waitUntil((async () => {
    if (!vocabulary) await wordsKept(env);
    if (vocabulary && now() - vocabulary.at <= WEEK) return;
    const key = await keyOf(env, hub), words = key ? await wordsFresh(env, key) : null;
    if (!words) return;
    await env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?, ?, ?, ?, ?) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(SITE, TMDB_OWNER, WORDS, words.at, JSON.stringify(words)).run();
    vocabulary = {voc: vocabularyOf(words), at: words.at};
  })().catch(() => null).finally(() => {warming = 0; again = Date.now() + (vocabulary ? 3600_000 : 600_000);}));
}

/* ---------- a search from an app ---------- */
// What an app may ask for besides films and shows and still be answered: collections and videos are none of AIOMetadata's
// search; Strand asks for music videos alongside.
const KINDS = new Set(['movie', 'series', 'boxset', 'video', 'musicvideo']);
// A search narrowed by any of these goes to their server as asked.
const NARROWED = ['parentid', 'ids', 'personids', 'person', 'persontypes', 'genres', 'genreids', 'studios', 'studioids', 'years', 'filters', 'isfavorite', 'isplayed', 'excludeitemids', 'officialratings', 'tags', 'minpremieredate', 'maxpremieredate', 'hasimdbid', 'hastmdbid', 'namestartswith', 'namestartswithorgreater', 'namelessthan'];
// The app's own wishes for how titles come back, passed on when their server is asked for the titles.
const SHOWN = ['fields', 'enableimages', 'enableimagetypes', 'imagetypelimit', 'enableuserdata'];
export interface Asked {term: string; kinds: ('movie' | 'tv')[]; start: number; limit: number; hints: boolean; shown: [string, string][]}
/* Whether a request is a search the hub answers, and how: null for anything else. */
export function askedOf(url: URL, lower: string): Asked | null {
  const hints = lower === '/search/hints';
  if (!hints && !/^\/(users\/[^/]+\/)?items$/.test(lower)) return null;
  const of = new Map([...url.searchParams].map(([key, value]) => [key.toLowerCase(), value])), term = (of.get('searchterm') ?? '').trim();
  if (fold(term).length < 2 || NARROWED.some(name => of.has(name))) return null;
  const types = (of.get('includeitemtypes') ?? '').split(',').map(kind => kind.trim().toLowerCase()).filter(Boolean);
  if (types.some(kind => !KINDS.has(kind))) return null;
  const kinds = types.length ? [...(types.includes('movie') ? ['movie' as const] : []), ...(types.includes('series') ? ['tv' as const] : [])] : ['movie' as const, 'tv' as const];
  if (!kinds.length) return null;
  const start = Math.max(0, Math.floor(Number(of.get('startindex'))) || 0), limit = Math.min(MOST, Math.max(1, Math.floor(Number(of.get('limit'))) || (hints ? 20 : MOST)));
  return {term, kinds, start, limit, hints, shown: SHOWN.filter(name => of.has(name)).map(name => [name, of.get(name)!])};
}

/* What a person's settings say for a search, as they stand: their content limit and "Hide unreleased titles", and under a limit
   the ratings kept for them (limit.ts). Read at each search, beside TMDB's part, so a change counts at the next search. */
async function wishesOf(env: Env, hub: string, person: string) {
  const who = await env.DB.prepare('SELECT p.data AS mine, g.data AS theirs, h.data AS top FROM people p JOIN groups g ON g.hub = p.hub AND g.id = p.grp JOIN hubs h ON h.id = p.hub WHERE p.hub = ? AND p.id = ?').bind(hub, person).first<{mine: string; theirs: string; top: string}>();
  if (!who) return null;
  const of = (text: string, at: string) => (JSON.parse(text) as Record<string, Partial<Settings>>)[at] ?? {};
  const settings: Settings = {...defaultSettings(), ...of(who.top, 'defaults'), ...of(who.theirs, 'settings'), ...of(who.mine, 'settings')};
  const ratings = settings.limit !== 'all' ? (await ratingsOf(env, hub, person).all<{kind: string; items: string}>()).results : [];
  return {limit: settings.limit, unreleased: settings.unreleased !== false, ratings};
}
/* The hub's TMDB key, read ten minutes per running copy: the key once read, never the read (learned:L-CF-03). (One that could not be
   read is read again next time.) */
const keys = new Map<string, {at: number; key: string}>();
async function keyOf(env: Env, hub: string) {
  const known = keys.get(hub);
  if (known && Date.now() - known.at < KEEP) return known.key;
  const key = (await getSecret<string>(env, hub, '#hub', 'key:tmdb')) ?? '';
  if (keys.size > 500) keys.clear();
  keys.set(hub, {at: Date.now(), key}); return key;
}

/* What TMDB said for a search, kept KEEP per running copy by hub, person and words (hashed): a search typed letter by letter, or
   asked by an app twice at once (Nuvio asks for films and shows apart, each twice), asks once. `waiting`: the devices that asked
   for it (their `newest` key); once none of them wants it any more it is let go (`gone`): it asks nothing more and is not kept.
   A plan another request made is waited for PLANNING from its start at most (borrowed, util.ts: that request may have been cut
   off, learned:L-CF-03); one that fails or does not come so is let go, this search is their server's, and the next makes its own. */
interface Plan {at: number; plan: Promise<{list: Title[]; how: string} | null>; waiting: Set<string>; gone: boolean}
const plans = new Map<string, Plan>(), PLANNING = 15_000;
// The newest words searched from each device (suggestions and searches apart), in the order the requests came (`n`): a search
// still going for older words is let go (the app has moved on). Put back at the end when it changes, so the oldest come first and
// go once KEEP old, at every search.
const newest = new Map<string, {id: string; n: number; at: number}>();
let asks = 0;
const renewed = <T>(map: Map<string, T>, key: string, value: T) => {map.delete(key); map.set(key, value);};
/* (The tests' look at what is kept in memory, and their way to a running copy that has none of it: front.ts, x-test-cold.) */
export const searchMemory = () => ({plans: plans.size, newest: newest.size});
export const forgetSearch = () => {vocabulary = null; again = 0; plans.clear(); newest.clear();};
const pause = (ms: number) => new Promise<void>(done => setTimeout(done, Math.max(0, ms)));

export interface Searcher {hub: string; person: string; device: string; ask: (path: string, signal: AbortSignal) => Promise<Response | null>}
/* The hub's answer to a search, as their server would send it (its ids, its addresses), in the shape the app asked for; null for
   their server's own search instead: fewer than SHORT letters, nothing found, nothing left within the person's settings, a step
   that failed or timed out, or a newer search from the same device. Decided by the words alone, so every page of them, and their
   suggestions, are the same side's. */
export async function searchFor(env: Env, ctx: ExecutionContext, who: Searcher, asked: Asked, user: string): Promise<{text: string; how: string} | null> {
  const n = ++asks, time = Date.now(), words = fold(asked.term);
  // The hub's key read from the first request on (a few letters too), so the first search to need it does not wait for it.
  warm(env, ctx, who.hub); const keyed = keyOf(env, who.hub).catch(() => '');
  const id = await sha(`${who.hub}\n${who.person}\n${words}`), asking = `${who.hub}/${who.person}/${who.device}/${asked.hints ? 'h' : 'i'}`;
  for (const map of [plans, newest] as Map<string, {at: number}>[]) for (const [at, one] of map) {if (time - one.at <= KEEP) break; map.delete(at);}
  if ((newest.get(asking)?.n ?? 0) < n) renewed(newest, asking, {id, n, at: time});
  if (newest.size > 5000) newest.clear();
  // (A few letters are a newer search too, so they let an older one go.)
  if (words.replace(/ /g, '').length < SHORT) return null;
  const wanted = (plan: Plan) => [...plan.waiting].some(at => newest.get(at)?.id === id), wishing = wishesOf(env, who.hub, who.person).catch(() => null);
  const key = await keyed;
  if (!key) return null;
  // A running copy that has not read TMDB's words yet reads them now (one read of the database), rather than give up.
  if (!vocabulary) await wordsKept(env);
  if (!vocabulary) return null;
  // (Nothing waited for between looking for a plan and keeping one, so requests that come together share one.)
  let kept = plans.get(id), own = false;
  if (!kept || kept.gone || time - kept.at > KEEP) {
    own = true;
    const made: Plan = kept = {at: time, waiting: new Set([asking]), gone: false, plan: Promise.resolve(null)}, wiki = env.WIKIPEDIA ?? 'https://en.wikipedia.org';
    // Asked for only while a device that asked still wants it; Wikipedia only once none of them has searched again for IDLE.
    const fetcher = async (url: string) => {
      if (url.startsWith(wiki)) await pause(made.at + IDLE - Date.now());
      if (made.gone || !wanted(made)) {made.gone = true; return null;}
      return getJson(url);
    };
    made.plan = understood(askerOf(fetcher, tmdbBase(env), key, wiki, vocabulary.voc), asked.term).then(got => made.gone ? null : got).catch(() => null);
    // Kept going after this request (an app that stopped waiting, or their server's answer sent first), so the next search of
    // these words has it; one let go is not kept.
    ctx.waitUntil(made.plan.then(() => {if (made.gone && plans.get(id) === made) plans.delete(id);}));
    if (plans.size > 500) plans.clear();
    renewed(plans, id, made);
  } else kept.waiting.add(asking);
  const shared = kept, [plan, wish] = await Promise.all([own ? shared.plan : borrowed(shared.plan, shared.at + PLANNING - time).then(got => {if (got) return got.value; if (plans.get(id) === shared) plans.delete(id); return null;}), wishing]);
  if (!plan || !wish) return null;
  // Not out yet, with "Hide unreleased titles" on: a film of the last UNRELEASED days counts as out once the day it came out to
  // watch at home has come, as the hub keeps it (ahead.ts; read for those alone, never asked for here).
  const day = new Date(time).toISOString().slice(0, 10), soon = new Date(time - UNRELEASED * 86400_000).toISOString().slice(0, 10), ask = askFor(env, who.hub, '', 0);
  const mine = plan.list.filter(x => asked.kinds.includes(x.k)), named = (x: Title) => grade(x, words) >= 3;
  const recent = wish.unreleased ? mine.filter(x => x.k === 'movie' && x.d > soon && x.d <= day && !named(x)) : [];
  if (recent.length) await readAhead(ask, recent.map(x => HOME_OF(x.id)));
  const home = (x: Title) => {const at = peekAnswer<{out?: string}>(ask, ...HOME_OF(x.id))?.out; return !!at && at <= day;};
  const out = (x: Title) => x.k === 'movie' ? x.d <= soon || (x.d <= day && home(x)) : x.d <= day;
  // Under a content limit, as on their rows: the rating kept for them lets it through. A title named just as the words are is
  // listed even if not out yet (it is what was asked for), never past a content limit.
  const rated = wish.limit !== 'all' ? ratedBy(wish.ratings, wish.limit) : null, fits = (x: Title) => !rated || rated.pass({id: `tmdb:${x.id}`, type: x.k === 'movie' ? 'movie' : 'series', tmdb: x.id}) === true;
  const list = mine.filter(x => (!wish.unreleased || named(x) || out(x)) && fits(x)).slice(0, MOST);
  if (!list.length) return null;
  // A newer search from this device since: the app has moved on, and their server is not asked for these titles.
  if (newest.get(asking)?.id !== id) return null;
  const page = list.slice(asked.start, asked.start + asked.limit), answer = (items: Item[]) => ({text: JSON.stringify({Items: items, TotalRecordCount: list.length, StartIndex: asked.start}), how: plan.how});
  // A page past the end: empty, the hub's, with its count (their server's would be another list's).
  if (!page.length) return answer([]);
  const items = await hydrated(ctx, who, user, page, asked, list[asked.start + asked.limit]);
  return items && answer(items);
}
type Item = Record<string, unknown> & {Id?: string; Type?: string; ProviderIds?: Record<string, string>};
/* A page's ids in PART-sized parts, PARTS at most, asked of their server at once: AIOMetadata (4.2.3, itemsForIds) makes one
   request's titles four at a time (JELLYFIN_SHELF_META_CONCURRENCY), so a page of titles it has not made lately takes a turn
   for each four (a second page of 20 took 815 ms on TEST, 4 Dec; Nuvio asks for 30 a kind). In parts each takes about one
   turn; the titles made are the same. Never one id alone in a part (their server reads that as a lookup). */
const PART = 4, PARTS = 8;
export function partsOf(ids: string[]) {
  const count = Math.max(1, Math.min(PARTS, Math.ceil(ids.length / PART), Math.floor(ids.length / 2))), out: string[][] = [];
  for (let at = 0, n = 0; n < count; n++) {const size = Math.floor(ids.length / count) + (n < ids.length % count ? 1 : 0); out.push(ids.slice(at, at += size));}
  return out;
}
/* Their server's own items for a page of titles, in its order, each under the id their server's own search gives it (the IMDb one
   where there is one, so a title is the same item whichever way it was found). Never one id alone: asked for with the next title,
   or one that does not exist, beside it. Asked in parts at once (partsOf). The same asked again while it is on its way (Nuvio
   sends each search twice) is one call a part, shared (kept.ts, together). null when their server did not answer in time. */
async function hydrated(ctx: ExecutionContext, who: Searcher, user: string, page: Title[], asked: Asked, next?: Title): Promise<Item[] | null> {
  const kind = (x: Title) => x.k === 'movie' ? 'movie' as const : 'series' as const;
  const ids = page.map(x => packed(kind(x), {tmdb: x.id})!);
  const extra = page.length === 1 ? [next ? packed(kind(next), {tmdb: next.id})! : packed('movie', {tmdb: 999999999})!] : [];
  const fields = new Set([...(asked.shown.find(([name]) => name === 'fields')?.[1] ?? '').split(',').map(field => field.trim()).filter(Boolean), 'ProviderIds']);
  const all = [...ids, ...extra], parts = partsOf(all);
  const asking = async (part: string[]) => {
    const path = `/Users/${user}/Items?${new URLSearchParams([['Ids', part.join(',')], ...asked.shown.filter(([name]) => name !== 'fields'), ['Fields', [...fields].join(',')]])}`;
    const got = await together({hub: who.hub, person: who.person, setup: user, id: `search:${path}`}, async () => ({live: null, upstream: await who.ask(path, AbortSignal.timeout(HYDRATE)) ?? new Response(null, {status: 504})}), work => ctx.waitUntil(work)).reaching.then(got => got.upstream, () => null);
    const body = got?.ok ? await got.json().catch(() => null) as {Items?: Item[]} | null : (await got?.body?.cancel(), null);
    return body && Array.isArray(body.Items) ? body.Items : null;
  };
  // Every part or none: a page with titles missing would be neither side's list.
  const got = await Promise.all(parts.map(asking));
  if (got.some(items => !items)) return null;
  const by = new Map(got.flat().filter(item => typeof item?.Id === 'string').map(item => [item!.Id!.toLowerCase().replace(/-/g, ''), item!]));
  const out: Item[] = [], had = new Set<string>();
  for (const [at, x] of page.entries()) {
    const item = by.get(ids[at].replace(/-/g, ''));
    if (!item) continue;
    const imdb = /^tt\d+$/.test(item.ProviderIds?.Imdb ?? '') ? packed(kind(x), {imdb: item.ProviderIds!.Imdb}) : null, was = item.Id!;
    const as = imdb ? JSON.parse(JSON.stringify(item).split(was).join(imdb).split(was.replace(/-/g, '')).join(imdb.replace(/-/g, ''))) as Item : item;
    if (had.has(as.Id!)) continue;
    had.add(as.Id!); out.push(as);
  }
  return out;
}
