/* What is going on in film, for Right now's events (data.ts, FOR_YOU_KINDS): a big release, someone remembered, someone in the news.
   Worked out once a day per hub from public data alone, never from what anyone here watches, and kept in rows_cache (hub, '#hub',
   'moments'); each person's daily pick (foryou.ts) then takes from it, so it costs them no calls.
   Three kinds:
   - ahead: a film from a series, out in the next two weeks or the last three: "Before Dune: Part Three", the series' earlier films.
     (Reading about the earlier films of nine such series rose two weeks before, was 9 to 25 times the usual in the week of the
     release, and still 2 to 8 times it three weeks after: Wikipedia's counts, read on 2026-12-03.)
   - remember: an actor who died in the last week (reading about ten who died was under a tenth of its peak within four days): "Remembering Michael Caine", the
     films they are among the first four billed in, best first. Someone in the news (below) who dies is remembered at once: their
     readers have counted already, so TMDB's date and Wikidata's alone decide.
   - talked: an actor being looked up far more than usual, with a film out in the last four months or the next: "Robert Pattinson, in
     the news", their newest films, then their best. A jump can be for a bad reason, so this kind is off until a manager turns it on
     (data.ts, FOR_YOU_KINDS `ask`); remember is on from the start.
   TMDB's own popularity says who to look at: the forty most popular people, those who jumped
   (someone new among them is looked at for three days: Wikipedia's counts come a day or two later). Its head also has names nobody is
   talking about, so a jump counts only once Wikipedia's page views agree: eight times the page's usual day and at least 50,000 (500,000 for a death). Of a
   death, TMDB's date and Wikidata's must be the same day.
   Two runs a day per hub (Workers Free allows about fifty outside calls and database queries a run): the films, 1 + FILMS + FILMS
   + AHEAD calls at most; the people, 2 + CHECK + 1 + CHECK + 4 x TAKEN at most, and 4 for those still on. Asked: TMDB with the hub's key; Wikidata and Wikipedia's page
   views with no key and nothing but a public person's id or page name. */
import type {Env} from './util';
import {getSecret, now} from './util';
import {NODES, hourOf} from '../src/graph';
import type {Ask, Pick} from './foryou';
import {CREDITS_OF, SERIES_OF, askFor, creditsOf, peekAnswer, readAhead, series, starring, tmdb} from './foryou';
import {HOME_OF, homeOf} from './ahead';

const HUB = '#hub', KIND = 'moments', DAY = 86400;
const FILMS = 12, SOON = 14, JUST = 21, AHEAD = 3, SEEN = 2000, LATE = 28;
// JUST: how long a big release is on for the hub after its day (days): after the last day it comes out in cinemas somewhere (LATE days
// after TMDB's own date at most). Each person's Before row is over sooner, once it is no longer timely where they watch (day 17 after
// its day there: foryou.ts, goingFrom; data.ts, TIMELY).
const CHECK = 8, TAKEN = 2, POPULAR = 10, JUMP = 1.8, LOWS = 14, AGAIN = 3, MOURN = 7, AROUND = 120, TIMES = 8, VIEWS = 50_000, MOURNED = 500_000, KNOWN = 6;
// How long someone stays in the news (days).
export const NEWS = 14;
/* One thing going on: a pick as a person's are, with how long it holds (unix seconds). `days`: a big release's first day in cinemas by
   country (two-letter code, lower case: 'ng'), for how near it is to each person (foryou.ts, goingFrom). */
export type Moment = Pick & {until: number; days?: Record<string, string>};
/* What a hub keeps: when its next run is due and which half it is, what is going on, and the lowest each popular person was lately
   (their popularity and the day), which a jump is from. */
// A person's lowest popularity lately, the day it was, and the day they were first seen.
type Low = [number, number, number];
interface Kept {next?: number; half?: 'films' | 'people'; films?: Moment[]; people?: Moment[]; low?: Record<string, Low>}
const keptOf = (text: string | null | undefined): Kept => {try {return (JSON.parse(text ?? '') as Kept) ?? {};} catch {return {};}};
export const momentsOf = (text: string | null | undefined): Moment[] => {const kept = keptOf(text); return [...kept.people ?? [], ...kept.films ?? []].filter(item => item.until > now());};
export const MOMENTS = KIND;

const iso = (at: number) => new Date(at * 1000).toISOString().slice(0, 10), unix = (day: string) => Math.floor(Date.parse(`${day}T12:00:00Z`) / 1000);
interface Found {id: number; t: string; d: string}
const results = (body: unknown): Found[] => ((body as {results?: {id?: number; title?: string; release_date?: string}[]}).results ?? []).filter(item => Number(item.id) > 0).map(item => ({id: Number(item.id), t: String(item.title ?? '').slice(0, 120), d: String(item.release_date ?? '')}));
const discover = (ask: Ask, params: Record<string, string>) => tmdb(ask, 'coming', `discover/movie?${new URLSearchParams(params)}`, results);
const IN_SERIES_OF = (id: number) => ['inSeries', `movie/${id}`] as const, POPULAR_OF = (first: string) => ['popular', first] as const, PERSON_OF = (id: number) => ['person', `person/${id}?append_to_response=external_ids`] as const;

/* The films of a series coming up or just out, the most popular first. Which films goes by TMDB's own date for each (its release date
   with no country); each keeps its first day in cinemas in each country it has one for (`days`, from its release dates: ahead.ts,
   homeOf; AHEAD calls at most), so a person's pick goes by theirs (foryou.ts, goingFrom), and is on until JUST days after the last of
   those days, LATE days after its own at most: a country where it comes out two weeks after TMDB's date has its week after it too. One
   kept from before (`before`) that TMDB's dates no longer bring up is kept as it was while it is on, with no call (learned:L-PK-05). */
const onUntil = (seen: number, days: Record<string, string>) => Math.max(seen, ...Object.values(days).map(unix).filter(day => day <= seen + LATE * DAY)) + JUST * DAY;
async function ahead(ask: Ask, at: number, before: Moment[] = []): Promise<Moment[] | null> {
  const coming = await discover(ask, {sort_by: 'popularity.desc', 'primary_release_date.gte': iso(at - JUST * DAY), 'primary_release_date.lte': iso(at + SOON * DAY)});
  if (!coming) return null;
  const out: Moment[] = [], had = new Set<number>();
  // What is kept of them, by key in one wave (never all that is kept: source.ts).
  await readAhead(ask, coming.slice(0, FILMS).map(item => IN_SERIES_OF(item.id)));
  await readAhead(ask, coming.slice(0, FILMS).flatMap(item => {const of = peekAnswer<{c: number}>(ask, ...IN_SERIES_OF(item.id)); return of?.c ? [SERIES_OF(of.c)] : [];}));
  for (const item of coming.slice(0, FILMS)) {
    if (out.length >= AHEAD) break;
    const of = await tmdb(ask, ...IN_SERIES_OF(item.id), body => {const b = body as {belongs_to_collection?: {id?: number} | null}; return {c: Number(b.belongs_to_collection?.id) || 0};});
    if (!of?.c || had.has(of.c)) continue;
    had.add(of.c);
    // Two of the earlier ones widely seen, so it is big for more than one country.
    // (The answer the row itself is listed from, so it is kept for it: foryou.ts, goingOn.)
    const earlier = (await series(ask, of.c))?.parts.filter(part => part.d && part.d < item.d && part.d <= iso(at)) ?? [];
    if (earlier.filter(part => (part.n ?? 0) >= SEEN).length < 2) continue;
    out.push({kind: 'ahead', key: `ahead:${of.c}`, name: `Before ${item.t}`, type: 'movie', serve: `foryou_before_upnext_${of.c}_${item.id}`, why: {title: item.t, seen: unix(item.d), more: earlier.length}, until: unix(item.d) + JUST * DAY});
  }
  await readAhead(ask, out.map(item => HOME_OF(Number(item.serve!.split('_').at(-1)))));
  for (const item of out) {const days = (await homeOf(ask, Number(item.serve!.split('_').at(-1))))?.r; if (days && Object.keys(days).length) {item.days = days; item.until = onUntil(item.why!.seen!, days);}}
  for (const item of before) if (item.kind === 'ahead' && item.until > at && !out.some(one => one.key === item.key)) out.push(item);
  return out;
}

const WIKIDATA = (env: Env) => env.WIKIDATA ?? 'https://www.wikidata.org', VIEWS_AT = (env: Env) => env.PAGEVIEWS ?? 'https://wikimedia.org';
async function open<T>(url: string): Promise<T | null> {
  const got = await fetch(url, {headers: {accept: 'application/json', 'user-agent': 'AIOHub/1.0'}}).catch(() => null);
  return got?.status === 200 ? await got.json().catch(() => null) as T | null : null;
}
/* How many times the page's usual day its busiest of the last five days was, or 0 when that is nothing out of the ordinary. The last
   day or two are not counted yet when asked. */
export function timesOf(views: number[], least = VIEWS): number {
  if (views.length < 15) return 0;
  const usual = [...views.slice(0, -5)].sort((a, b) => a - b), base = Math.max(1, usual[Math.floor(usual.length / 2)]), peak = Math.max(...views.slice(-5)), times = peak / base;
  return peak >= least && times >= TIMES ? Math.round(times) : 0;
}
/* Who is going through something: those of the most popular people who jumped, as far as Wikipedia agrees. `before` stays while it
   holds. null when TMDB did not answer. */
async function people(ask: Ask, at: number, kept: Kept): Promise<{people: Moment[]; low: Record<string, Low>} | null> {
  const day = Math.floor(at / DAY), top: {id: number; n: string; p: number}[] = [];
  // The forty most popular, on purpose: not a list to read to its end.
  const firsts = ['person/popular?page=1', 'person/popular?page=2'];
  await readAhead(ask, firsts.map(POPULAR_OF));
  for (const first of firsts) {
    const got = await tmdb(ask, ...POPULAR_OF(first), body => ((body as {results?: {id?: number; name?: string; popularity?: number; known_for_department?: string; adult?: boolean}[]}).results ?? [])
      .filter(item => Number(item.id) > 0 && !item.adult && item.known_for_department === 'Acting').map(item => ({id: Number(item.id), n: String(item.name ?? '').slice(0, 80), p: Number(item.popularity) || 0})));
    if (!got) return null;
    top.push(...got);
  }
  const low: Record<string, Low> = Object.fromEntries(Object.entries(kept.low ?? {}).filter(([, [, on]]) => day - on < LOWS)), still = (kept.people ?? []).filter(item => item.until > at);
  // Those in the news are looked at again each day, first: one who has died is in the news no more.
  const talked = still.filter(item => item.kind === 'talked' && item.seed).map(item => ({id: Number(item.seed!.slice(1)), n: item.why?.title ?? '', p: 0}));
  const jumped = top.filter(item => item.p >= POPULAR && !still.some(had => had.seed === `p${item.id}`) && (!low[item.id] || day - low[item.id][2] < AGAIN || item.p >= JUMP * low[item.id][0]));
  for (const item of top) if (!low[item.id] || item.p <= low[item.id][0]) low[item.id] = [Math.round(item.p * 10) / 10, day, low[item.id]?.[2] ?? day];
  const about: {id: number; n: string; died: string; wiki: string; known: boolean}[] = [];
  await readAhead(ask, [...[...talked, ...jumped].slice(0, CHECK).map(item => PERSON_OF(item.id)), ...still.map(item => CREDITS_OF(Number(item.seed!.slice(1))))]);
  for (const item of [...talked, ...jumped].slice(0, CHECK)) {
    const got = await tmdb(ask, ...PERSON_OF(item.id), body => {const b = body as {deathday?: string | null; external_ids?: {wikidata_id?: string | null}}; return {died: String(b.deathday ?? ''), wiki: String(b.external_ids?.wikidata_id ?? '')};});
    const before = still.find(had => had.kind === 'talked' && had.seed === `p${item.id}`);
    if (before && got?.died) still.splice(still.indexOf(before), 1); else if (before) continue;
    // Someone who died longer ago than that is not in the news for it, and no row is made of it.
    if (got && /^Q\d+$/.test(got.wiki) && (!got.died || at - unix(got.died) < MOURN * DAY)) about.push({id: item.id, n: item.n, known: !!before, ...got});
  }
  const pages = about.length ? await open<{entities?: Record<string, {sitelinks?: {enwiki?: {title?: string}}}>}>(`${WIKIDATA(ask.env)}/w/api.php?action=wbgetentities&format=json&props=sitelinks&sitefilter=enwiki&ids=${about.map(item => item.wiki).join('%7C')}`) : null;
  // Wikidata did not answer: tried again in an hour, with nothing noted of who jumped.
  if (about.length && !pages) return null;
  const out: Moment[] = [];
  for (const item of about) {
    if (out.length >= TAKEN) break;
    const page = pages?.entities?.[item.wiki]?.sitelinks?.enwiki?.title;
    if (!page && !item.known) continue;
    const stamp = (when: number) => `${iso(when).replace(/-/g, '')}00`;
    const views = item.known ? null : await open<{items?: {views?: number}[]}>(`${VIEWS_AT(ask.env)}/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(page!.replace(/ /g, '_'))}/daily/${stamp(at - 40 * DAY)}/${stamp(at)}`);
    const times = item.known ? 1 : timesOf((views?.items ?? []).map(one => Number(one.views) || 0), item.died ? MOURNED : VIEWS);
    if (!times) continue;
    const films = starring(await creditsOf(ask, item.id) ?? [], 'best', at);
    if (films.length < KNOWN) continue;
    const base = {name: '', type: 'movie' as const, serve: `foryou_person_${item.died ? 'best' : 'new'}_upnext_${item.id}`, seed: `p${item.id}`};
    if (item.died) {
      const said = await open<{claims?: {P570?: {mainsnak?: {datavalue?: {value?: {time?: string}}}}[]}}>(`${WIKIDATA(ask.env)}/w/api.php?action=wbgetclaims&format=json&property=P570&entity=${item.wiki}`);
      if (!said?.claims?.P570?.some(claim => claim.mainsnak?.datavalue?.value?.time?.slice(1, 11) === item.died)) continue;
      out.push({...base, kind: 'remember', key: `remember:${item.id}`, name: `Remembering ${item.n}`, why: {title: item.n, seen: unix(item.died)}, until: unix(item.died) + MOURN * DAY});
    } else {
      const around = await discover(ask, {with_cast: String(item.id), sort_by: 'popularity.desc', 'primary_release_date.gte': iso(at - AROUND * DAY), 'primary_release_date.lte': iso(at + AROUND * DAY)});
      if (!around?.length) continue;
      out.push({...base, kind: 'talked', key: `talked:${item.id}`, name: `${item.n}, in the news`, why: {title: item.n, more: times, who: around[0].t}, until: at + NEWS * DAY});
    }
  }
  // Those still on: what their row is listed from is kept up to date with it.
  for (const item of still) await creditsOf(ask, Number(item.seed!.slice(1)));
  return {people: [...out, ...still].slice(0, 4), low};
}

/* One hub's next half, from the cron. True when it took the run. A half TMDB did not answer is tried again in an hour, with what was
   kept meanwhile. `hub`: that hub's alone, ahead of a pick after a change there (foryou.ts, pickChanged). */
export async function moments(env: Env, hub = ''): Promise<boolean> {
  const at = now(), due = await env.DB.prepare(`SELECT h.id, c.items FROM hubs h LEFT JOIN rows_cache c ON c.hub = h.id AND c.person = ?1 AND c.kind = ?2
    WHERE coalesce(json_extract(nullif(c.items, ''), '$.next'), ?4) <= ?3 AND (?5 = '' OR h.id = ?5) ORDER BY coalesce(c.at, 0), h.created, h.id LIMIT 1`).bind(HUB, KIND, at, env.MOMENTS === 'off' ? at + 1 : 0, hub).first<{id: string; items: string | null}>();
  if (!due) return false;
  const kept = keptOf(due.items), key = await getSecret<string>(env, due.id, HUB, 'key:tmdb'), half = kept.half ?? 'films';
  // Tomorrow, at its clock (src/graph.ts: an hour before the day's picking), so it is there before it.
  const hour = hourOf('moments', env), day = Math.floor(at / DAY) * DAY, tomorrow = day + hour * 3600 > at ? day + hour * 3600 : day + DAY + hour * 3600;
  const ask = askFor(env, due.id, key, NODES.moments.calls);
  let next: Kept = {...kept, next: key ? at + 3600 : tomorrow};
  if (key && half === 'films') {const films = await ahead(ask, at, kept.films); if (films) next = {...kept, films, half: 'people', next: at};}
  else if (key) {const got = await people(ask, at, kept); if (got) next = {...kept, ...got, half: 'films', next: tomorrow};}
  await env.DB.batch([...ask.writes, env.DB.prepare('INSERT INTO rows_cache (hub, person, kind, at, items) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items').bind(due.id, HUB, KIND, at, JSON.stringify(next))]);
  return true;
}
