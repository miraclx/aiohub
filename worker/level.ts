/* Bringing a person's places level: "Bringing in your history" on their page. One rule: when a sync is turned on, everything
   connected is brought level once; after that the regular steps keep it level (sync.ts, match: Trakt to their home every twenty
   minutes over two weeks; drift.ts: Trakt and MDBList daily; sync.ts, leftovers: here to MDBList daily).
   It starts (start, below) when their Trakt sync is turned on or they agree to send what they watched here before (api.ts,
   'matching'), when their MDBList sync is turned on (api.ts, 'mdblist' and 'compare'), when their own setup is made again on
   another AIOMetadata server (native.ts, syncHome), and when their MDBList sync goes off while Trakt sync stays on.
   Their places, worked out again each run from how things stand then (never kept from the start, so connecting MDBList midway
   takes over the rest):
   - their home: their MDBList while MDBList sync is on (their server reads it there, and a tick on their server would be passed
     on to it), else their own server;
   - Trakt, only while their Trakt sync is on. With it off Trakt is neither read nor written.
   What they watched anywhere, as one set, by whether a film or an episode is watched at all (never play by play, so nothing is
   ever doubled on Trakt): what was finished or ticked here (the `plays` kept here, and what the hub ticked on their server, the
   `here` ledger), their Trakt (/sync/watched/movies and /sync/watched/shows: one entry for each film and episode however often it
   was watched, two reads where their history page by page would be one read for every few hundred plays; an answer over MOST
   bytes, one Trakt splits into pages, or shows without their seasons (as Trakt now gives them) is not used, and their history is read instead, a few pages a run, up to the moment it started, so the pages do not
   move under it), and their MDBList (/sync/watched, while MDBList sync is on).
   Each place then gets what it lacks, and only that: add-only, never anything removed or unwatched. Left out as everywhere else:
   what they marked unwatched in an app since (carry.ts, unmarks), what they left out on their page (drift.ts, skip), what was sent
   to that place before (the `sent` ledger, under the keys every pass writes, watchedIn: so one they deleted there stays deleted;
   read again just before each batch goes, since the plan is made on an earlier run and the other passes go on meanwhile), and,
   for Trakt, what was told to Trakt as it played and, unless they agreed to send what they watched before turning sync on
   (`earlier`), anything from before that (or with no date): that is offered to them instead (the offer, below), and goes only once
   they say yes. Each goes with the date its place has for it.
   - Trakt: a batch a run through the outbox (TRAKT_BATCH), so a refusal only delays it.
   - MDBList: a few batches a run (LISTS_BATCH).
   - Their own server: one tick and a read-back each. A season whose every episode their server lists still unwatched is one tick
     on the season (it ticks them all, with one date) and one read of the season back; anything else, an episode at a time. Films
     a hundred to a read. Episodes go by the show's own numbering there: one it lists under no such season and number is left out,
     never guessed. Only while their server passes nothing on (places.ts, quiet).
   Workers Free allows about fifty outside calls per run, shared with the steps before it (index.ts), so a run makes CALLS at
   most, one person a run, round in turn. One pass at a time per person (carry.ts, claim): never beside a page's own pass. */
import type {Env} from './util';
import {FINISHED} from './finished';
import {getSecret, now} from './util';
import {EARLIER, LINK, deliver, outboxBehind, read, readPages, traktPause} from './trakt';
import type {Link} from './trakt';
import {NO_ANSWER, before, claim, ledger, letGo, moves, rememberAll, sendingSince, unmarks} from './carry';
import {mdblist, watchedPage} from './mdblist';
import type {Noted} from './carry';
import {skippedOf} from './drift';
import {detail, quiet} from './places';
import {packed, server, unpacked} from './here';
import type {Ids, Item, Via} from './here';

export type Why = 'trakt' | 'mdblist' | 'mdblist-off' | 'move';
// Where a title or episode is known watched: here (finished or ticked here), Trakt, MDBList.
// PLAYED: played or ticked here (a play kept here), not only ticked here by the hub from elsewhere (the `here` ledger, which keeps no
// date of the watch itself: such a one goes to Trakt only once they agreed to send what they watched before).
const HERE = 1, TRAKT = 2, LISTS = 4, PLAYED = 8;
const DAY = 86400, WAIT = 1800, AGAIN = 300;
// CALLS: outside calls a run makes at most. READS: Trakt or MDBList reads a run while reading. MOST and PAGE_MOST: the longest
// answer parsed (a Worker on the Free plan has about ten milliseconds of processor time a run). PAGE: Trakt history entries a page.
const CALLS = 30, READS = 4, MOST = 1_000_000, PAGE = 250, PAGE_MOST = 600_000, LISTS_PAGES = 40;
const TRAKT_BATCH = 250, LISTS_BATCH = 500, LISTS_CALLS = 2, FILMS = 100;
/* With more than this many still to go to their own server, their page suggests MDBList: quicker, and kept through a move. */
export const SUGGEST = 300;

interface Title {tmdb?: number; imdb?: string; name: string}
interface Work {
  // read: `reads` still to do; write: `todo` for each place.
  step?: 'read' | 'write';
  reads?: string[];
  // Their setup was made again on another server: what was watched here is on it no more.
  moved?: boolean;
  // When it began: Trakt's history is read up to then, and a mark with no date is dated a little over two weeks before it, so the
  // steps that look two weeks back never take it for something new.
  began?: number;
  titles?: Record<string, Title>;
  alias?: Record<string, string>;
  // Each title or episode watched anywhere: [when, where].
  seen?: Record<string, [number, number]>;
  // An episode's own ids, where a place gave them (Trakt's history, MDBList), as `tvdb:1 imdb:tt2 tmdb:3`: the same episode under two
  // numberings (plan, below).
  eids?: Record<string, string>;
  todo?: {trakt: string[]; lists: string[]; here: string[]};
}

/* Starts (or starts again) bringing their places level, by hub and person. A move noted before still counts until it is done. */
export const start = (env: Env, hub: string, person: string, why: Why) => startAll(env, hub, [person], why);
/* The same for several people of one hub at once (native.ts, a switch to setups kept ready): one statement. */
export const startAll = (env: Env, hub: string, people: string[], why: Why) => env.DB.prepare(`INSERT INTO level (hub, person, why, work, total, done, home, at, next, started, finished, failing, fault)
  SELECT ?1, value, ?3, ?4, 0, 0, 0, ?5, 0, ?5, NULL, NULL, NULL FROM json_each(?2) WHERE true ON CONFLICT (hub, person) DO UPDATE SET why = excluded.why,
  work = CASE WHEN level.work IS NOT NULL AND json_extract(level.work, '$.moved') THEN json_set(excluded.work, '$.moved', json('true')) ELSE excluded.work END,
  total = 0, done = 0, home = 0, at = excluded.at, next = 0, started = excluded.started, finished = NULL, failing = NULL, fault = NULL`)
  .bind(hub, JSON.stringify(people), why, JSON.stringify(why === 'move' ? {moved: true} : {}), now());

/* While this is under way for someone, the daily steps that copy between their places wait (drift.ts; sync.ts, leftovers): this
   copies everything, and those would only go over the same ground first. One that has kept failing for over a day holds them no
   longer. For their pickers' SQL, by the columns that hold the hub and the person. */
export const levelling = (hub: string, person: string) => `EXISTS (SELECT 1 FROM level l WHERE l.hub = ${hub} AND l.person = ${person} AND l.work IS NOT NULL AND (l.failing IS NULL OR l.failing > unixepoch() - 86400))`;

const iso = (at: number) => new Date(at * 1000).toISOString();
const secs = (text?: string | null) => Math.floor(Date.parse(text ?? '') / 1000) || 0;
const KEY = /^(movie|show)\/(\d+|tt\d+)(?::(\d+):(\d+))?$/;
const parts = (key: string) => {const got = KEY.exec(key); return got ? {kind: got[1] as 'movie' | 'show', t: `${got[1]}/${got[2]}`, ...(got[3] != null ? {season: Number(got[3]), episode: Number(got[4])} : {})} : null;};
interface Media {title?: string; ids?: {tmdb?: number | null; imdb?: string | null}}

/* A film or show by its ids, kept once: by TMDB's id where known (as every other pass keys them), else by its IMDb id, joined to
   the TMDB one as soon as any source names both. '' when it has neither. */
function titleOf(work: Required<Pick<Work, 'titles' | 'alias'>>, kind: 'movie' | 'show', ids: Ids | Media['ids'] | undefined, name = ''): string {
  const tmdb = Number(ids?.tmdb) > 0 ? Number(ids!.tmdb) : 0, imdb = /^tt\d+$/.test(ids?.imdb ?? '') ? ids!.imdb! : '';
  if (!tmdb && !imdb) return '';
  const t = tmdb ? `${kind}/${tmdb}` : work.alias[`${kind}/${imdb}`] ?? `${kind}/${imdb}`;
  if (tmdb && imdb) work.alias[`${kind}/${imdb}`] = t;
  const had = work.titles[t];
  work.titles[t] = {...(tmdb || had?.tmdb ? {tmdb: tmdb || had!.tmdb} : {}), ...(imdb || had?.imdb ? {imdb: imdb || had!.imdb} : {}), name: had?.name || String(name).slice(0, 200)};
  return t;
}
function saw(work: Work, key: string, at: number, mask: number) {
  const had = work.seen![key];
  work.seen![key] = had ? [Math.max(had[0], at), had[1] | mask] : [at, mask];
}
/* The titles and episodes a ledger (or the plays left out on their page) holds as watched, under the keys every pass writes: w:
   (carry.ts, and this), i: (sync.ts, match; and this) and the title or episode with the time of the play (drift.ts). A paused spot
   (p:, ip:, pt:, and the like) is not a watch. */
export function watchedIn(keys: Set<string>) {
  const out = new Set<string>();
  for (const key of keys) {
    // s: a play the daily look saw in both places (drift.ts): one missing from either since was deleted there.
    if (key.startsWith('w:') || key.startsWith('i:') || key.startsWith('s:')) out.add(key.slice(2));
    else {const at = /^((?:movie|show)\/[^@]+)@\d+$/.exec(key); if (at) out.add(at[1]);}
  }
  return out;
}
const episodeKey = (t: string, season?: number | null, episode?: number | null) => Number.isInteger(season) && Number.isInteger(episode) && season! >= 0 && episode! >= 0 ? `${t}:${season}:${episode}` : '';

/* ---------- reading ---------- */
/* What was finished or ticked here: the plays kept here, and what the hub ticked on their server (the `here` ledger; not after a
   move, which let those go: native.ts). `told`: played here and told to Trakt as it played, under this connection: Trakt has it. */
async function fromHere(env: Env, hub: string, person: string, work: Work, link: Link | null) {
  const [plays, ticked] = await env.DB.batch([
    env.DB.prepare(`SELECT item, ids, title, detail, updated, scrobbled FROM plays WHERE hub = ?1 AND person = ?2 AND unwatched = 0 AND (${FINISHED} OR EXISTS (SELECT 1 FROM sittings s WHERE s.hub = plays.hub AND s.person = plays.person AND s.item = plays.item AND s.parts LIKE '%marked%'))`).bind(hub, person),
    env.DB.prepare("SELECT play, title, at FROM sent WHERE hub = ? AND person = ? AND place = 'here' AND play LIKE 'i:%'").bind(hub, person)]);
  const w = work as Required<Work>;
  for (const row of plays.results as {item: string; ids: string | null; title: string; detail: string; updated: number; scrobbled: string | null}[]) {
    let target: {movie?: {ids?: Ids}; show?: {ids?: Ids}; episode?: {season?: number; number?: number}} | null = null;
    try {target = row.ids ? JSON.parse(row.ids) : null;} catch {target = null;}
    const known = unpacked(row.item), said = /Season (\d+) · Episode (\d+)/.exec(row.detail), own: Ids | undefined = known ? (/^tmdb:\d+$/.test(known.id) ? {tmdb: Number(known.id.slice(5))} : {imdb: known.id}) : undefined;
    const kind = target?.movie || known?.type === 'movie' ? 'movie' : 'show', t = titleOf(w, kind, target?.movie?.ids ?? target?.show?.ids ?? own, row.title);
    const key = !t ? '' : kind === 'movie' ? t : episodeKey(t, target?.episode?.season ?? (said ? Number(said[1]) : null), target?.episode?.number ?? (said ? Number(said[2]) : null));
    if (!key) continue;
    const told = !!link && !!row.scrobbled && row.scrobbled !== 'held' && (!link.since || row.updated >= link.since);
    saw(work, key, row.updated, HERE | PLAYED | (told ? TRAKT : 0));
  }
  for (const row of ticked.results as {play: string; title: string | null; at: number}[]) {
    const got = parts(row.play.slice(2)); if (!got) continue;
    const id = got.t.slice(got.kind.length + 1), t = titleOf(w, got.kind, id.startsWith('tt') ? {imdb: id} : {tmdb: Number(id)}, row.title ?? '');
    const key = got.season != null ? episodeKey(t, got.season, got.episode) : t;
    if (key) saw(work, key, row.at, HERE);
  }
}
type Watched = {last_watched_at?: string; movie?: Media; show?: Media; seasons?: {number?: number; episodes?: {number?: number; last_watched_at?: string}[]}[]};
type Played = {watched_at?: string; type?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number; ids?: EpisodeIds}};
type EpisodeIds = {tvdb?: unknown; imdb?: unknown; tmdb?: unknown};
/* An episode's own ids noted under its key (`eids`), as tokens: tvdb, imdb and tmdb, each only when it is one. */
function episodeIds(work: Work, key: string, ids: EpisodeIds | undefined) {
  const tokens = [Number(ids?.tvdb) > 0 ? `tvdb:${Number(ids!.tvdb)}` : '', /^tt\d+$/.test(String(ids?.imdb ?? '')) ? `imdb:${ids!.imdb}` : '', Number(ids?.tmdb) > 0 ? `tmdb:${Number(ids!.tmdb)}` : ''].filter(Boolean);
  if (!tokens.length) return;
  const had = (work.eids ??= {})[key]?.split(' ') ?? [];
  work.eids[key] = [...new Set([...had, ...tokens])].join(' ');
}
/* One read of Trakt or MDBList, by what is left to read. */
async function readOne(env: Env, hub: string, person: string, work: Work, what: string, key: string): Promise<{fault?: string; over?: boolean}> {
  const w = work as Required<Work>;
  if (what === 'trakt:movies' || what === 'trakt:shows') {
    const paging: {pages: number; most: number; over?: boolean} = {pages: 0, most: MOST}, got = await read<Watched[]>(env, hub, person, `/sync/watched/${what.slice(6)}`, paging);
    if (paging.over) return {over: true};
    if (!Array.isArray(got)) return {fault: NO_ANSWER.trakt.error};
    // Trakt answers these a hundred at a time now, and its shows without their seasons (learned:L-TR-01, whatever was asked):
    // a list like that is not what was watched, so their history is read instead, as for one too long.
    if (paging.pages > 1 || (what === 'trakt:shows' && got.some(entry => !Array.isArray(entry.seasons)))) return {over: true};
    for (const entry of got) {
      if (what === 'trakt:movies') {const t = titleOf(w, 'movie', entry.movie?.ids, entry.movie?.title); if (t) saw(work, t, secs(entry.last_watched_at), TRAKT); continue;}
      const t = titleOf(w, 'show', entry.show?.ids, entry.show?.title);
      if (t) for (const season of entry.seasons ?? []) for (const episode of season.episodes ?? []) {const k = episodeKey(t, season.number, episode.number); if (k) saw(work, k, secs(episode.last_watched_at) || secs(entry.last_watched_at), TRAKT);}
    }
    return {};
  }
  if (what.startsWith('trakt:history:')) {
    const page = Number(what.slice(14)), got = await readPages<Played>(env, hub, person, `/sync/history?end_at=${encodeURIComponent(iso(work.began!))}`, {limit: PAGE, pages: 1, from: page, most: PAGE_MOST});
    if (!got) return {fault: NO_ANSWER.trakt.error};
    for (const entry of got.items) {
      const movie = entry.type === 'movie', t = titleOf(w, movie ? 'movie' : 'show', (movie ? entry.movie : entry.show)?.ids, (movie ? entry.movie : entry.show)?.title);
      const k = !t ? '' : movie ? t : episodeKey(t, entry.episode?.season, entry.episode?.number);
      if (k) {saw(work, k, secs(entry.watched_at), TRAKT); if (!movie) episodeIds(work, k, entry.episode?.ids);}
    }
    if (got.more) work.reads!.unshift(`trakt:history:${page + 1}`);
    return {};
  }
  // MDBList: what it holds as watched, a page a read (mdblist.ts, watchedPage), the next page's cursor kept in the read's name
  // (`lists:<page>:<cursor>`). A further read is made while MDBList says there is more and the page brought something new, and
  // never more than LISTS_PAGES (about 20,000 entries; what is past that is not brought in).
  const [, number, cursor = ''] = what.split(':'), page = Number(number);
  const body = await watchedPage<{last_watched_at?: string; movie?: Media}, {last_watched_at?: string; episode?: {season?: number; number?: number; show?: Media; ids?: EpisodeIds}}>(mdblist(env, key), {}, cursor);
  if (!body) return {fault: NO_ANSWER.mdblist.error};
  // A mark with no date is kept with none (0): it is never taken for one from after Trakt sync was turned on, so it goes to Trakt only
  // once they said yes to what they watched before, and wherever it goes it is dated a little over two weeks back (entryOf), but an
  // episode going to Trakt, which goes as released (bodyOf).
  const held = () => Object.values(work.seen!).filter(([, mask]) => mask & LISTS).length, was = held();
  for (const item of body.movies ?? []) {const t = titleOf(w, 'movie', item.movie?.ids, item.movie?.title); if (t) saw(work, t, secs(item.last_watched_at), LISTS);}
  for (const item of body.episodes ?? []) {const t = titleOf(w, 'show', item.episode?.show?.ids, item.episode?.show?.title), k = t && episodeKey(t, item.episode?.season, item.episode?.number); if (k) {saw(work, k, secs(item.last_watched_at), LISTS); episodeIds(work, k, item.episode?.ids);}}
  if (body.next && held() > was && page < LISTS_PAGES) work.reads!.unshift(`lists:${page + 1}:${body.next}`);
  return {};
}

/* ---------- working out what each place lacks ---------- */
interface Places {trakt: boolean; traktHeld: boolean; lists: boolean; key: string; here: boolean; link: Link | null; earlier: boolean}
async function placesOf(env: Env, hub: string, person: string, lists: boolean): Promise<Places> {
  const link = env.TRAKT_CLIENT_ID ? await getSecret<Link>(env, hub, person, LINK) : null, sync = link ? await env.DB.prepare('SELECT matching, earlier FROM sync WHERE hub = ? AND person = ?').bind(hub, person).first<{matching: number; earlier: number}>() : null;
  const kept = await getSecret<{key?: string; moving?: string}>(env, hub, person, 'mdblist'), keyed = !!kept?.key && !kept.moving;
  const on = !!sync?.matching;
  return {trakt: on && !!link && !link.again, traktHeld: on && !!link?.again, lists: lists && keyed, key: kept?.key ?? '', here: !lists, link, earlier: !!sync?.earlier};
}
async function plan(env: Env, hub: string, person: string, work: Work, places: Places) {
  // A title first known by its IMDb id alone that a later source named both ways is joined to its TMDB id.
  for (const key of Object.keys(work.seen!)) {
    const got = parts(key), to = got && work.alias![got.t];
    if (!got || !to || to === got.t) continue;
    const moved = got.season != null ? `${to}:${got.season}:${got.episode}` : to, [at, mask] = work.seen![key];
    delete work.seen![key]; saw(work, moved, at, mask);
    if (work.eids?.[key]) {const ids = work.eids[key]; delete work.eids[key]; work.eids[moved] = [...new Set([...(work.eids[moved]?.split(' ') ?? []), ...ids.split(' ')])].join(' ');}
  }
  // One episode under two numberings (Cunk on Earth: its own show's season 1 at TMDB and MDBList, season 2 of "Cunk on..." at Trakt):
  // the same by any id both places give it, so what one place holds under its numbering counts as held under the other's too, and is
  // neither offered nor sent there again (Add them would have written them twice). Only an episode whose own ids a place gave; their own
  // server's plays carry none (front.ts, idsOf), so theirs go by the numbers, as before.
  const shared = new Map<string, number>();
  for (const [key, ids] of Object.entries(work.eids ?? {})) for (const id of ids.split(' ')) shared.set(id, (shared.get(id) ?? 0) | (work.seen![key]?.[1] ?? 0));
  const held = (key: string, mask: number) => (work.eids?.[key]?.split(' ') ?? []).reduce((all, id) => all | (shared.get(id) ?? 0), mask);
  const [skip, gone, toTrakt, toLists, toHere] = [watchedIn(await skippedOf(env, hub, person)), await unmarks(env, hub, person), places.trakt || places.traktHeld ? watchedIn(await ledger(env, hub, person, 'trakt')) : new Set<string>(),
    places.lists ? watchedIn(await ledger(env, hub, person, 'mdblist')) : new Set<string>(), places.here ? await ledger(env, hub, person, 'here') : new Set<string>()];
  const from = places.earlier || !places.link ? 0 : sendingSince(places.link);
  const todo = {trakt: [] as string[], lists: [] as string[], here: [] as string[]}, offer: string[] = [];
  // Newest first, so a long history brings the most recent across first.
  for (const [key, [at, own]] of Object.entries(work.seen!).sort((a, b) => b[1][0] - a[1][0])) {
    const mask = held(key, own);
    // (One with no date (0) is left out only when it was marked unwatched at all.)
    if ((gone.has(key) && before(gone, key, at)) || skip.has(key)) continue;
    // Trakt lacks it. It goes now if they said yes to what they watched before, or it is from after sync was turned on; otherwise
    // it is offered (`offer`: "Add them" on their page says yes, and this sends it).
    if ((places.trakt || places.traktHeld) && !(mask & TRAKT) && !toTrakt.has(key)) {
      if (places.earlier || (at >= from && mask & (PLAYED | LISTS))) todo.trakt.push(key);
      else offer.push(key);
    }
    if (places.lists && !(mask & LISTS) && !toLists.has(key)) todo.lists.push(key);
    // Their own server has what was finished or ticked here, unless it is a new one after a move.
    if (places.here && (!(mask & HERE) || work.moved) && !toHere.has(`i:${key}`)) todo.here.push(key);
  }
  // Their server takes a show at a time.
  const order = new Map<string, number>();
  for (const key of todo.here) {const t = parts(key)!.t; if (!order.has(t)) order.set(t, order.size);}
  todo.here.sort((a, b) => order.get(parts(a)!.t)! - order.get(parts(b)!.t)!);
  return {todo, offer};
}

/* ---------- the offer ---------- */
/* What their home has that Trakt lacks and that goes there only once they say yes ("N things you've watched aren't on Trakt", with
   Add them and Not now on their page): worked out by `plan` on each pass, kept by hub and person (rows_cache, EARLIER) with each
   one's date and its title's name, and only while their Trakt sync is on and they have not said yes. Their home is their MDBList
   while MDBList sync is on (everything played here reaches it), else what was played, ticked or ticked for them here. Add them sets
   `earlier` and starts this again (api.ts, 'matching'), so what it sends is worked out the same way, and only by this. */
interface Offer {keys: [string, number][]; names: Record<string, string>}
const offerOf = (work: Work, keys: string[]): Offer => {
  const names: Record<string, string> = {};
  for (const key of keys) {const t = parts(key)!.t; names[t] ??= work.titles![t]?.name ?? '';}
  return {keys: keys.map(key => [key, work.seen![key]?.[0] ?? 0]), names};
};
/* The offer as their page asks for it: how many, and the newest hundred (what each is called, its line, and when, if known). What
   happened since it was worked out counts: one sent to Trakt by another pass, marked unwatched in an app, or left out on their page
   is no longer offered. Nothing with Trakt sync off, or before this has worked it out. */
async function offerLeft(env: Env, hub: string, person: string): Promise<{offer: Offer | null; left: [string, number][]}> {
  const kept = await env.DB.prepare('SELECT items FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, EARLIER).first<{items: string}>();
  let offer: Offer | null = null;
  try {offer = kept ? JSON.parse(kept.items) as Offer : null;} catch {offer = null;}
  if (!offer?.keys?.length) return {offer: null, left: []};
  const [skip, gone, sent] = [watchedIn(await skippedOf(env, hub, person)), await unmarks(env, hub, person), watchedIn(await ledger(env, hub, person, 'trakt'))];
  return {offer, left: offer.keys.filter(([key, at]) => !skip.has(key) && !(gone.has(key) && before(gone, key, at)) && !sent.has(key))};
}
/* Every play the offer still holds, by key: "Leave these off" leaves them all out for good (api.ts, 'matching/leave'). */
export const offeredKeys = async (env: Env, hub: string, person: string) => (await offerLeft(env, hub, person)).left.map(([key]) => key);
export async function offered(env: Env, hub: string, person: string): Promise<{earlier: number; plays: {key: string; title: string; detail: string; at: number}[]}> {
  const {offer, left} = await offerLeft(env, hub, person);
  if (!offer) return {earlier: 0, plays: []};
  // Each with its key, so one unticked on their page can be left out for good (api.ts, 'matching': `leave`).
  return {earlier: left.length, plays: left.slice(0, 100).map(([key, at]) => {const got = parts(key)!; return {key, title: offer!.names[got.t] || 'Untitled', detail: detail(got.season, got.episode), at};})};
}

/* ---------- writing ---------- */
const entryOf = (work: Work, key: string) => {
  const got = parts(key)!, title = work.titles![got.t] ?? {name: ''}, at = work.seen![key]?.[0] || work.began! - 15 * DAY;
  return {kind: got.kind, ids: {...(title.tmdb ? {tmdb: title.tmdb} : {}), ...(title.imdb ? {imdb: title.imdb} : {})} as Ids, ...(got.season != null ? {season: got.season, episode: got.episode} : {}), at: iso(at), name: title.name || 'Untitled'};
};
/* Films on their own, episodes under their show and season, each with its date: as Trakt and MDBList both take them. `released`, for
   Trakt: an episode with no date of its own goes as "released", which Trakt's /sync/history takes for the episode's first airing
   plus its runtime (its docs, watched_at: "Set to `released` to automatically use the initial release date + runtime (episodes
   only)"), rather than a made-up date. A film with no date still goes a little over two weeks before this began (entryOf): the
   docs say episodes only. MDBList is given no such word. */
function bodyOf(work: Work, keys: string[], released = false) {
  const movies: {ids: Ids; watched_at: string}[] = [], shows = new Map<string, {ids: Ids; seasons: Map<number, {number: number; watched_at: string}[]>}>();
  for (const key of keys) {
    const entry = entryOf(work, key), t = parts(key)!.t;
    if (entry.kind === 'movie') {movies.push({ids: entry.ids, watched_at: entry.at}); continue;}
    if (released && !work.seen![key]?.[0]) entry.at = 'released';
    const show = shows.get(t) ?? shows.set(t, {ids: entry.ids, seasons: new Map()}).get(t)!, season = show.seasons.get(entry.season!) ?? show.seasons.set(entry.season!, []).get(entry.season!)!;
    season.push({number: entry.episode!, watched_at: entry.at});
  }
  return {...(movies.length ? {movies} : {}), ...(shows.size ? {shows: [...shows.values()].map(show => ({ids: show.ids, seasons: [...show.seasons].map(([number, episodes]) => ({number, episodes}))}))} : {})};
}
const said = (work: Work, key: string, as: string): Noted => {const entry = entryOf(work, key); return {key: `${as}:${key}`, title: entry.name, detail: detail(entry.season, entry.episode)};};
/* Ticks on their own server, until the run's calls reach `budget`. `done`: settled (ticked, or found already there, or numbered
   there under no such season and episode, never to be tried again). */
async function intoServer(env: Env, hub: string, person: string, work: Work, budget: number): Promise<{calls: number; settled: string[]; noted: Noted[]; fault?: string; wait?: boolean}> {
  const via = await getSecret<Via>(env, hub, person, 'upstream-aiom');
  // Their setup is still being made (a move): tried again on a later run.
  if (!via) return {calls: 0, settled: [], noted: [], wait: true};
  if (!await quiet(env, hub, person)) return {calls: 1, settled: [], noted: [], wait: true};
  const own = await server(via);
  if (!own) return {calls: 2, settled: [], noted: [], fault: NO_ANSWER.server.error};
  const settled: string[] = [], noted: Noted[] = [], todo = work.todo!.here, left = () => budget - own.counter.calls - 1;
  // One tick, noted as sent only once their server holds it. Refused, it is left out of this pass, and never noted: a later pass may
  // try it. Not answered, it waits with the rest.
  const tick = async (key: string, id: string) => {
    const how = await own.ticked(id, entryOf(work, key).at);
    if (how === 'down') throw new Error('server');
    if (how === 'done') noted.push(said(work, key, 'i'));
    settled.push(key);
  };
  try {
    while (todo.length > settled.length && left() >= 2) {
      const open = todo.filter(key => !settled.includes(key)), first = parts(open[0])!;
      if (first.kind === 'movie') {
        // Films, a hundred to a read, then a tick and a read-back each for the ones it lacks.
        const films = open.filter(key => parts(key)!.kind === 'movie').slice(0, FILMS), ids = new Map(films.map(key => [key, packed('movie', entryOf(work, key).ids) ?? '']));
        const found = await own.items([...new Set([...ids.values()].filter(Boolean))]), held = new Map(found.map(item => [item.Id.replace(/-/g, '').toLowerCase(), item]));
        for (const key of films) {
          const id = ids.get(key)!, item = id ? held.get(id.replace(/-/g, '').toLowerCase()) : undefined;
          if (!item) {settled.push(key); noted.push(`i:${key}`); continue;}
          if (item.UserData?.Played) {settled.push(key); noted.push(`i:${key}`); continue;}
          if (left() < 2) break;
          await tick(key, item.Id);
        }
        continue;
      }
      // A show: its episodes as their server lists them, once.
      const series = packed('series', entryOf(work, open[0]).ids), mine = open.filter(key => parts(key)!.t === first.t);
      const list = series ? await own.listing(series) : [];
      if (list === null) throw new Error('server');
      const at = new Map(list.filter(item => item.ParentIndexNumber != null && item.IndexNumber != null).map(item => [`${item.ParentIndexNumber}:${item.IndexNumber}`, item]));
      const seasons = [...new Set(mine.map(key => parts(key)!.season!))];
      for (const season of seasons) {
        const keys = mine.filter(key => parts(key)!.season === season), lack: [string, Item][] = [];
        for (const key of keys) {
          const item = at.get(`${season}:${parts(key)!.episode}`);
          // Numbered apart there: never guessed, never tried again.
          if (!item) {settled.push(key); noted.push(`i:${key}`); continue;}
          if (item.UserData?.Played) {settled.push(key); noted.push(`i:${key}`); continue;}
          lack.push([key, item]);
        }
        if (!lack.length) continue;
        const listed = list.filter(item => item.ParentIndexNumber === season), still = listed.filter(item => !item.UserData?.Played), seasonId = listed.find(item => item.SeasonId)?.SeasonId;
        const ticked = new Set<string>();
        // The whole season at once: every episode it lists still unwatched is one to tick (never a special: season 0).
        if (season > 0 && seasonId && lack.length > 1 && still.length === lack.length && left() >= 2) {
          const latest = Math.max(...lack.map(([key]) => work.seen![key]?.[0] ?? 0));
          if (await own.tick(seasonId, latest ? iso(latest) : entryOf(work, lack[0][0]).at)) {
            const back = await own.listing(series!, seasonId);
            if (back === null) throw new Error('server');
            for (const item of back) if (item.UserData?.Played) ticked.add(item.Id);
          }
        }
        for (const [key, item] of lack) {
          if (ticked.has(item.Id)) {settled.push(key); noted.push(said(work, key, 'i')); continue;}
          if (left() < 2) break;
          await tick(key, item.Id);
        }
        if (left() < 2) break;
      }
      // A show with nothing listed under it there: none of it can be ticked.
      if (!list.length) for (const key of mine) if (!settled.includes(key)) {settled.push(key); noted.push(`i:${key}`);}
    }
    return {calls: own.counter.calls + 1, settled, noted};
  } catch {return {calls: own.counter.calls + 1, settled, noted, fault: NO_ANSWER.server.error};}
  finally {await own.done();}
}

/* ---------- the cron step ---------- */
/* One step of it (index.ts): one person a run, the one that has waited longest. True when it asked anyone anything. */
export async function level(env: Env): Promise<boolean> {
  const at = now(), who = await env.DB.prepare(`SELECT l.hub, l.person, l.work, l.total, l.done, coalesce(json_extract(p.data, '$.lists'), 0) AS lists FROM level l JOIN people p ON p.hub = l.hub AND p.id = l.person AND p.left_at = 0
    WHERE l.work IS NOT NULL AND l.next <= ?1 ORDER BY l.at LIMIT 1`).bind(at).first<{hub: string; person: string; work: string; total: number; done: number; lists: number}>();
  if (!who) return false;
  const {hub, person} = who, work = JSON.parse(who.work) as Work;
  const keep = (sets: string, ...values: unknown[]) => env.DB.prepare(`UPDATE level SET ${sets} WHERE hub = ? AND person = ?`).bind(...values, hub, person);
  // Another pass of theirs is under way (their open page): their turn comes again shortly.
  if (!await claim(env, hub, person)) {await keep('at = ?, next = ?', at, at + 60).run(); return false;}
  try {return await step(env, hub, person, work, who, keep);}
  finally {await letGo(env, hub, person);}
}
async function step(env: Env, hub: string, person: string, work: Work, row: {total: number; done: number; lists: number}, keep: (sets: string, ...values: unknown[]) => D1PreparedStatement): Promise<boolean> {
  const at = now(), places = await placesOf(env, hub, person, !!row.lists);
  // A call of theirs still waiting for Trakt: Trakt would look behind, and a batch would only queue behind it. Next run.
  if ((places.trakt || places.traktHeld) && await env.DB.prepare(`SELECT ${outboxBehind('?1', '?2')} AS behind`).bind(hub, person).first<{behind: number}>().then(row => !!row?.behind)) {await keep('at = ?, next = ?', at, at + AGAIN).run(); return false;}
  work.titles ??= {}; work.alias ??= {}; work.seen ??= {}; work.began ??= at;
  let calls = 0, done = row.done, total = row.total, fault: string | null = null, until = 0, planned = false;
  if (!work.step) {
    work.step = 'read';
    work.reads = ['here', ...(places.trakt ? ['trakt:movies', 'trakt:shows'] : []), ...(places.lists ? ['lists:1'] : [])];
    // Everything watched here up to now goes to their MDBList from this, so the daily send of what MDBList missed (sync.ts,
    // leftovers, which waits while this is under way) takes only what is played from now on, never their whole history again.
    if (places.lists) await env.DB.prepare("INSERT INTO drift (hub, person, day, lists_at) VALUES (?1, ?2, '', ?3) ON CONFLICT (hub, person) DO UPDATE SET lists_at = excluded.lists_at").bind(hub, person, at).run();
  }
  if (work.step === 'read') {
    while (work.reads!.length && calls < READS && !fault) {
      const what = work.reads![0];
      if (what === 'here') {await fromHere(env, hub, person, work, places.link); work.reads!.shift(); continue;}
      // Trakt or MDBList went off meanwhile: not read.
      if ((what.startsWith('trakt') && !places.trakt) || (what.startsWith('lists') && !places.lists)) {
        if (what.startsWith('trakt') && places.traktHeld) {fault = 'Trakt needs you to sign in again.'; break;}
        work.reads!.shift(); continue;
      }
      calls++;
      const got = await readOne(env, hub, person, work, what, places.key);
      if (got.fault) {fault = got.fault; if (what.startsWith('trakt')) until = await traktPause(env); break;}
      // (A further page it found to read was put first: this one is taken off wherever it now is.)
      work.reads!.splice(work.reads!.indexOf(what), 1);
      // Too long to read in one go: their history instead, a page at a time, once.
      if (got.over && !work.reads!.some(item => item.startsWith('trakt:history:'))) work.reads!.push('trakt:history:1');
    }
    // Worked out, and kept: the writing starts on their next turn, so no run both reads it all and writes.
    if (!fault && !work.reads!.length) {
      const got = await plan(env, hub, person, work, places); work.todo = got.todo; work.step = 'write'; planned = true;
      total = work.todo.trakt.length + work.todo.lists.length + work.todo.here.length; done = 0;
      // The offer, kept only while their Trakt sync is on and they have not said yes (read again in the same write); gone once they
      // have, or with sync off. Left as it was while Trakt waits for them to sign in again.
      if (places.trakt && !places.earlier) await env.DB.prepare(`INSERT INTO rows_cache (hub, person, kind, at, items) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM sync WHERE hub = ?1 AND person = ?2 AND matching = 1 AND earlier = 0)
        ON CONFLICT (hub, person, kind) DO UPDATE SET at = excluded.at, items = excluded.items`).bind(hub, person, EARLIER, at, JSON.stringify(offerOf(work, got.offer))).run();
      else if (!places.traktHeld) await env.DB.prepare('DELETE FROM rows_cache WHERE hub = ? AND person = ? AND kind = ?').bind(hub, person, EARLIER).run();
    }
  }
  if (work.step === 'write' && !fault && !planned) {
    const todo = work.todo!, writes: D1PreparedStatement[] = [];
    // What was just sent, noted at once with how far it has got, so a run cut short after it never sends it again.
    const sentNow = (place: 'trakt' | 'mdblist', plays: Noted[]) => env.DB.batch([rememberAll(env, hub, person, place, plays), ...moves(env, hub, person, place),
      keep('work = ?, total = ?, done = ?, home = ?, at = ?', JSON.stringify(work), Math.max(total, done), done, todo.here.length, at)]);
    // A place that went away meanwhile gets nothing more (Trakt sync off, MDBList sync off: not theirs to write to now). MDBList
    // sync turned on starts this again (start), so the rest goes there.
    if (!places.trakt && !places.traktHeld) {total -= todo.trakt.length; todo.trakt = [];}
    if (!places.lists) {total -= todo.lists.length; todo.lists = [];}
    if (!places.here) {total -= todo.here.length; todo.here = [];}
    // The plan was made on an earlier run. What another pass sent to Trakt or MDBList since (the look at Trakt, the daily look at
    // Trakt and MDBList, the daily sends of what never got there) is in the ledger now: counted as done, never sent again.
    const meanwhile = async (place: 'trakt' | 'mdblist', keys: string[]) => {
      const sent = watchedIn(await ledger(env, hub, person, place)), left = keys.filter(key => !sent.has(key));
      done += keys.length - left.length; return left;
    };
    if (todo.trakt.length && places.trakt) todo.trakt = await meanwhile('trakt', todo.trakt);
    if (todo.lists.length) todo.lists = await meanwhile('mdblist', todo.lists);
    if (todo.trakt.length && places.trakt) {
      const batch = todo.trakt.slice(0, TRAKT_BATCH), how = await deliver(env, hub, person, 'level', {kind: 'mark', path: '/sync/history', body: bodyOf(work, batch, true)}); calls += 2;
      if (how === 'off') {total -= todo.trakt.length; todo.trakt = [];}
      else {todo.trakt = todo.trakt.slice(batch.length); done += batch.length; await sentNow('trakt', batch.map(key => said(work, key, 'w')));}
    } else if (todo.trakt.length && places.traktHeld && !todo.lists.length && !todo.here.length) fault = 'Trakt needs you to sign in again.';
    for (let n = 0; n < LISTS_CALLS && todo.lists.length && !fault; n++) {
      const batch = todo.lists.slice(0, LISTS_BATCH), answer = await mdblist(env, places.key)('/sync/watched', bodyOf(work, batch)); calls++;
      if (answer.status !== 200) {fault = NO_ANSWER.mdblist.error; break;}
      todo.lists = todo.lists.slice(batch.length); done += batch.length; await sentNow('mdblist', batch.map(key => said(work, key, 'i')));
    }
    if (todo.here.length && !fault && CALLS - calls > 4) {
      const got = await intoServer(env, hub, person, work, CALLS - calls); calls += got.calls;
      if (got.settled.length) {const settled = new Set(got.settled); todo.here = todo.here.filter(key => !settled.has(key)); done += got.settled.length;}
      if (got.noted.length) writes.push(rememberAll(env, hub, person, 'here', got.noted), ...moves(env, hub, person, 'here'));
      if (got.fault) fault = got.fault;
      else if (got.wait && !todo.trakt.length && !todo.lists.length) until = at + AGAIN;
    }
    if (writes.length) await env.DB.batch(writes);
  }
  const finished = work.step === 'write' && !work.todo!.trakt.length && !work.todo!.lists.length && !work.todo!.here.length;
  const next = fault ? Math.max(until, at + WAIT) : until;
  if (finished) await keep('work = NULL, total = ?, done = ?, home = 0, at = ?, next = 0, finished = ?, failing = NULL, fault = NULL', Math.max(total, done), Math.max(total, done), at, at).run();
  else await keep(`work = ?, total = ?, done = ?, home = ?, at = ?, next = ?, ${fault ? 'failing = coalesce(failing, ?), fault = ?' : 'failing = NULL, fault = NULL'}`,
    JSON.stringify(work), Math.max(total, done), done, work.todo?.here.length ?? 0, at, next, ...(fault ? [at, fault] : [])).run();
  return calls > 0;
}
