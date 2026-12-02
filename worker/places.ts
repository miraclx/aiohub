/* Two of a person's places side by side: where their progress is kept (Here, their own server; or their MDBList) and Trakt, or,
   while MDBList's Sync switch moves where progress is kept, the old place and the new one. Each line is a play one of the two
   lacks; a pass copies it across. Nothing is ever removed anywhere by a pass. The page uses the two moves (here-mdblist, mdblist-here);
   the pairs with Trakt are answered only while their Trakt sync is on (api.ts), which does the same by itself (sync.ts).
   Pairs, by what is looked at:
   - here-trakt: plays here that never reached Trakt go to Trakt (carry.ts); plays on Trakt in the last two weeks that Here lacks
     ("watched elsewhere") are ticked Here.
   - here-mdblist: what Here has that MDBList lacks (carry.ts): the move to MDBList, or what is left of it.
   - mdblist-here: what MDBList has that Here lacks, ticked Here: the move back.
   - mdblist-trakt: paused points (part-watched titles) one of MDBList and Trakt has and the other lacks. Their finished plays are
     compared by the daily look (drift.ts).
   Part-watched titles travel as paused points under 80%: Trakt and MDBList date one when it is sent; Here keeps the position,
   dated when it was left in the other place, and a later spot from there takes the place of an earlier one Here (lacking).
   Ticking Here never reaches a tracker: it goes straight to the person's own server, and only while that server passes nothing on
   (playbackReporting off: someone on Here, or someone moving back from MDBList, whose setup is switched first). */
import type {Env} from './util';
import {getSecret, now, putSecret} from './util';
import {LINK} from './trakt';
import type {Link} from './trakt';
import {traktPlays} from './drift';
import {NO_ANSWER, NO_SETUP, before, carry, ledger, mdblist, pauseOf, plan, pointKey, remember, traktPoints, unmarks} from './carry';
import type {Failed, Noted, TraktPoint} from './carry';
import {deliver} from './trakt';
import {fitting} from './limit';
import {limitOf} from './foryou';
import type {Item as Title} from './rows';
import type {Cell} from './carry';
import {packed, server, unpacked} from './here';
import type {Ids, Item, Server, Via} from './here';

export type Pair = 'here-trakt' | 'here-mdblist' | 'mdblist-here' | 'mdblist-trakt';
export const PAIRS: Pair[] = ['here-trakt', 'here-mdblist', 'mdblist-here', 'mdblist-trakt'];
export interface Line {key: string; title: string; detail: string; at: string; pct?: number; here: Cell; trakt: Cell; lists: Cell; elsewhere?: boolean}
export interface Look {lines: Line[]; more: boolean; unmatched: number; already: number; checked?: number}
/* A play another place has that Here lacks, with the id Here knows it by. `over`: a spot that takes the place of an earlier one
   Here holds. */
export interface Incoming {key: string; kind: 'movie' | 'show'; ids: Ids; title: string; season?: number; episode?: number; at: string; pct?: number; id: string; runtime?: number; over?: boolean}

// Trakt plays from this far back are offered to Here; MDBList is read whole when moving back, the newest this many at a time.
// A pass ticks Here until its own calls reach BUDGET, leaving room in the Worker's ~50 for the rest of the pass.
// NEAR: a spot here stays when the other side's is from no more than this much later (a send can take that long to land).
export const SPAN = 14 * 86400, CHECK = 300, BUDGET = 22, NEAR = 600;
export const detail = (season?: number, episode?: number) => season != null ? `Season ${season} · Episode ${episode}` : 'Movie';
const same = (a: string, b: string) => a.replace(/-/g, '').toLowerCase() === b.replace(/-/g, '').toLowerCase();
export const where = (kind: string, tmdb: number | undefined, season?: number, episode?: number) => `${kind}/${tmdb}${season != null ? `:${season}:${episode}` : ''}`;

/* How a play brought here is noted as sent (carry.ts, ledger): a finished one by title or episode; a spot with when it was left
   there too, so a later spot from the same place can still come. A spot that took the place of an earlier one (`over`) is kept
   as ir: rather than ip:, so their page can say it was updated; the ledger reads it as that spot sent either way. */
export const sentKey = (play: {key: string; at: string; pct?: number; over?: boolean}) => play.pct != null ? `${play.over && play.key.startsWith('ip:') ? `ir:${play.key.slice(3)}` : play.key}@${play.at}` : play.key;
/* What Here holds of these plays: each one Here lacks (with its id there), how many it has, how many it does not know.
   Watched beats part-watched: a title Here has as watched never gets a spot. A spot here gives way to another place's only when
   that one is later (by its date last played Here) by more than a send can take, NEAR (Trakt and MDBList date a spot when it
   reaches them, so the hub's own would otherwise look newer), and more than 1% of the running time from where Here already is
   (`over`). One read for all of them: the titles by id, a hundred a call, which is where Here's spot and its date come from. */
export async function lacking(own: Server, plays: Omit<Incoming, 'id'>[]) {
  const withId = plays.map(play => ({...play, id: packed(play.kind === 'movie' ? 'movie' : 'episode', play.ids, play.season, play.episode) ?? ''})).filter(play => play.id);
  const found = await own.items(withId.map(play => play.id)), out: Incoming[] = [];
  let has = 0, unknown = plays.length - withId.length;
  for (const play of withId) {
    const item = found.find(held => same(held.Id, play.id));
    if (!item) {unknown++; continue;}
    if (item.UserData?.Played) {has++; continue;}
    const ticks = Number(item.UserData?.PlaybackPositionTicks) || 0, last = Date.parse(item.UserData?.LastPlayedDate ?? '') || 0;
    // With no date for Here's spot there is no telling which is later: Here's stays.
    if (play.pct != null && ticks > 0 && (!last || Date.parse(play.at) <= last + NEAR * 1000 || (item.RunTimeTicks && Math.abs(ticks / item.RunTimeTicks * 100 - play.pct) <= 1))) {has++; continue;}
    out.push({...play, runtime: item.RunTimeTicks, ...(play.pct != null && ticks > 0 ? {over: true} : {})});
  }
  return {out, has, unknown};
}
/* Plays on Trakt in the last two weeks (or since `from`), newest first, one per title or episode. null when Trakt did not answer. */
async function fromTrakt(env: Env, hub: string, person: string, from = now() - SPAN) {
  const titles: Record<string, {kind: 'movie' | 'show'; tmdb: number; imdb?: string; name: string}> = {}, plays: Omit<Incoming, 'id'>[] = [], seen = new Set<string>();
  let more = false;
  // Where Trakt holds a part-watched title: brought Here as a position, where Here has none.
  // Not known just now: only the finished plays are looked at this time.
  const points = await traktPoints(env, hub, person) ?? [];
  for (const point of points) {const play = fromPoint(point); if (play && !seen.has(play.key)) {seen.add(play.key); plays.push(play);}}
  for (let page = 1; page <= 3; page++) {
    const got = await traktPlays(env, hub, person, from, now(), page, titles);
    if (!got) return null;
    for (const play of got.plays) {
      const title = titles[play.t], key = `i:${where(title.kind, title.tmdb, play.s, play.e)}`;
      if (seen.has(key)) continue; seen.add(key);
      plays.push({key, kind: title.kind, ids: {tmdb: title.tmdb, ...(title.imdb ? {imdb: title.imdb} : {})}, title: title.name || 'Untitled', ...(play.s != null ? {season: play.s, episode: play.e} : {}), at: new Date(play.at * 1000).toISOString()});
    }
    if (!got.more) break;
    more = page === 3;
  }
  return {plays, more};
}
interface Media {title?: string; ids?: {tmdb?: number | null; imdb?: string | null}}
const idsOf = (media?: Media): Ids => ({tmdb: Number(media?.ids?.tmdb) || undefined, ...(/^tt\d+$/.test(media?.ids?.imdb ?? '') ? {imdb: media!.ids!.imdb!} : {})});
/* A paused point (Trakt's or MDBList's) as a part-watched play, or null for one that is finished or has nothing to go by. */
export function fromPoint(point: TraktPoint): Omit<Incoming, 'id'> | null {
  const pct = Math.round(Number(point.progress)), movie = point.type === 'movie', media = movie ? point.movie : point.show, key = pointKey(point);
  if (!key || !(pct >= 1 && pct < 80) || (!movie && (point.episode?.season == null || point.episode.number == null))) return null;
  return {key: `ip:${key}`, kind: movie ? 'movie' : 'show', ids: idsOf(media), title: String(media?.title ?? 'Untitled').slice(0, 200), ...(movie ? {} : {season: point.episode!.season, episode: point.episode!.number}), at: point.paused_at ?? new Date().toISOString(), pct};
}
/* Everything MDBList has as watched, and what it holds partway, newest first. null when MDBList did not answer. */
async function fromMdblist(env: Env, key: string) {
  const ask = mdblist(env, key), watched = await ask('/sync/watched?limit=1000'), paused = await ask('/sync/playback');
  const body = watched.body as {movies?: {last_watched_at?: string; movie?: Media}[]; episodes?: {last_watched_at?: string; episode?: {season?: number; number?: number; show?: Media}}[]} | null;
  if (watched.status !== 200 || !body || Array.isArray(body) || paused.status !== 200) return null;
  const plays: Omit<Incoming, 'id'>[] = [], ids = idsOf;
  for (const item of body.movies ?? []) if (item.movie) plays.push({key: `i:${where('movie', ids(item.movie).tmdb)}`, kind: 'movie', ids: ids(item.movie), title: String(item.movie.title ?? 'Untitled').slice(0, 200), at: item.last_watched_at ?? new Date().toISOString()});
  for (const item of body.episodes ?? []) if (item.episode?.show && item.episode.season != null && item.episode.number != null) plays.push({key: `i:${where('show', ids(item.episode.show).tmdb, item.episode.season, item.episode.number)}`, kind: 'show', ids: ids(item.episode.show), title: String(item.episode.show.title ?? 'Untitled').slice(0, 200), season: item.episode.season, episode: item.episode.number, at: item.last_watched_at ?? new Date().toISOString()});
  for (const point of (Array.isArray(paused.body) ? paused.body : []) as TraktPoint[]) {const play = fromPoint(point); if (play) plays.push(play);}
  return plays.filter(play => play.ids.tmdb || play.ids.imdb).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
const incomingLine = (play: Incoming, from: 'trakt' | 'lists'): Line => ({key: play.key, title: play.title, detail: detail(play.season, play.episode), at: play.at, ...(play.pct != null ? {pct: play.pct} : {}), here: 'add', trakt: from === 'trakt' ? 'has' : 'none', lists: from === 'lists' ? 'has' : 'none', ...(from === 'trakt' ? {elsewhere: true} : {})});

/* Paused points MDBList has and Trakt lacks, and the other way: one read of each. */
async function pointsBoth(env: Env, hub: string, person: string): Promise<{lines: Line[]; points: (Omit<Incoming, 'id'> & {to: 'trakt' | 'lists'})[]; same: number} | Failed> {
  const lists = await getSecret<{key: string}>(env, hub, person, 'mdblist');
  if (!lists?.key) return {error: 'Connect MDBList first.'};
  const theirs = await mdblist(env, lists.key)('/sync/playback'), trakt = await traktPoints(env, hub, person);
  if (theirs.status !== 200 || !Array.isArray(theirs.body)) return NO_ANSWER.mdblist;
  if (!Array.isArray(trakt)) return NO_ANSWER.trakt;
  const onLists = new Map((theirs.body as TraktPoint[]).map(point => [pointKey(point), point])), onTrakt = new Map(trakt.map(point => [pointKey(point), point]));
  const points: (Omit<Incoming, 'id'> & {to: 'trakt' | 'lists'})[] = [];
  // A spot already sent to Trakt is not offered again: Trakt's list is kept a few minutes, and its copy goes through the outbox.
  const sentTrakt = await ledger(env, hub, person, 'trakt');
  let same = 0;
  for (const [key, point] of onLists) {if (!key) continue; if (onTrakt.has(key)) {same++; continue;} const play = fromPoint(point); if (play && sentTrakt.has(`pm:${key}@${play.at}`)) same++; else if (play) points.push({...play, key: `pm:${key}`, to: 'trakt'});}
  for (const [key, point] of onTrakt) {if (!key || onLists.has(key)) continue; const play = fromPoint(point); if (play) points.push({...play, key: `pt:${key}`, to: 'lists'});}
  return {points, same, lines: points.map(point => ({key: point.key, title: point.title, detail: detail(point.season, point.episode), at: point.at, pct: point.pct, here: 'none', trakt: point.to === 'trakt' ? 'add' : 'has', lists: point.to === 'lists' ? 'add' : 'has'}))};
}
/* What a pair has to copy, as the card shows it. */
export async function look(env: Env, hub: string, person: string, pair: Pair, skip: Set<string>, outgoing = true): Promise<Look & {incoming: Incoming[]} | Failed> {
  const lines: Line[] = [];
  let more = false, unmatched = 0, already = 0, incoming: Incoming[] = [];
  if (pair === 'mdblist-trakt') {
    const got = await pointsBoth(env, hub, person);
    if ('error' in got) return got;
    return {lines: got.lines.filter(line => !skip.has(line.key)), more: false, unmatched: 0, already: got.same, incoming: []};
  }
  if (outgoing && (pair === 'here-trakt' || pair === 'here-mdblist')) {
    const out = await plan(env, hub, person, skip, pair === 'here-trakt' ? {trakt: true} : {lists: true});
    if ('error' in out) return out;
    for (const entry of [...out.watched, ...out.partway]) lines.push({key: entry.key, title: entry.title, detail: entry.detail, at: entry.at, ...(entry.pct != null ? {pct: entry.pct} : {}), here: 'has', trakt: entry.trakt, lists: entry.lists});
    more = out.more; unmatched = out.unknown; already = out.already;
  }
  if (pair === 'here-trakt' || pair === 'mdblist-here') {
    let plays: Omit<Incoming, 'id'>[];
    if (pair === 'here-trakt') {
      const got = await fromTrakt(env, hub, person);
      if (!got) return NO_ANSWER.trakt;
      plays = got.plays; more ||= got.more;
    } else {
      const lists = await getSecret<{key: string}>(env, hub, person, 'mdblist');
      if (!lists?.key) return {error: 'Connect MDBList first.'};
      const got = await fromMdblist(env, lists.key);
      if (!got) return NO_ANSWER.mdblist;
      plays = got;
    }
    // What the hub ticked here before is never ticked again, so one unticked since stays that way.
    // Nor is one they marked unwatched in an app since the other side's date for it (carry.ts, unmarks).
    const done = await ledger(env, hub, person, 'here'), gone = await unmarks(env, hub, person);
    plays = plays.filter(play => !skip.has(play.key) && !done.has(sentKey(play)) && !before(gone, play.key.slice(play.pct != null ? 3 : 2), Math.floor(Date.parse(play.at) / 1000) || 0));
    if (plays.length > CHECK) {more = true; plays = plays.slice(0, CHECK);}
    // Nothing the other side has to bring here: no need of their server.
    if (!plays.length) return {lines: lines.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), more, unmatched, already, incoming};
    const via = await getSecret<Via>(env, hub, person, 'upstream-aiom');
    if (!via) return NO_SETUP;
    const own = await server(via);
    if (!own) return NO_ANSWER.server;
    try {
      const got = await lacking(own, plays);
      incoming = got.out; already += got.has; unmatched += got.unknown;
      lines.push(...incoming.map(play => incomingLine(play, pair === 'here-trakt' ? 'trakt' : 'lists')));
    } catch {return NO_ANSWER.server;}
    finally {await own.done();}
  }
  return {lines: lines.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)), more, unmatched, already, incoming};
}

/* A person's own setup as AIOMetadata holds it right now, or null when it has none or AIOMetadata did not answer. */
export async function setupOf(env: Env, hub: string, person: string) {
  const made = await getSecret<{uuid: string; password: string; at?: string}>(env, hub, person, 'aiom');
  if (!made) return null;
  const read = await fetch(`${made.at ?? env.AIOM_ORIGIN}/api/config/load/${made.uuid}`, {method: 'POST', headers: {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'}, body: JSON.stringify({password: made.password})}).catch(() => null);
  return read?.status === 200 ? ((await read.json().catch(() => null)) as {config?: Record<string, unknown>} | null)?.config ?? null : null;
}
/* The person's own server passes nothing on to a tracker right now: ticking Here cannot echo anywhere. */
export async function quiet(env: Env, hub: string, person: string) {
  const config = await setupOf(env, hub, person);
  return !!config && config.playbackReporting !== true && config.mdblistWatchTracking !== true;
}
/* Ticks plays Here, as many as fit in one pass. Episodes go by the show's own numbering on this server: one it does not have under
   that season and number is left out (counted as not matched), never guessed. */
export async function tickHere(own: Server, plays: Incoming[], budget = BUDGET) {
  let added = 0, unmatched = 0, left = 0;
  // Which were ticked, and which this server numbers differently (never guessed again): by each play's key. One the server did not
  // answer about is neither, and is tried again later.
  const done: Noted[] = [], missed: string[] = [];
  const shows = new Map<string, Map<string, string> | null>();
  for (const play of plays) {
    if (own.counter.calls > budget) {left++; continue;}
    let id = play.id;
    if (play.kind === 'show') {
      const series = packed('series', play.ids) ?? '';
      if (!shows.has(series)) shows.set(series, series ? await own.episodes(series) : null);
      const numbered = shows.get(series);
      id = numbered?.get(`${play.season}:${play.episode}`) ?? '';
      if (!id) {unmatched++; if (numbered) missed.push(sentKey(play)); continue;}
    }
    // A spot goes with when it was left there, so Continue Watching (newest first) orders it truthfully.
    const taken = play.pct != null ? (play.runtime ? await own.position(id, play.runtime * play.pct / 100, play.at) : false) : await own.mark(id, play.at);
    if (taken) {added++; done.push({key: sentKey(play), title: play.title, detail: detail(play.season, play.episode)});} else unmatched++;
  }
  return {added, unmatched, left, done, missed};
}

/* Their saves (the heart, Favorite or Save in the apps), when MDBList's Sync moves where they live: their server reads them from
   itself or from their MDBList watchlist, never both (native.ts, jellyfinWatchlistServices), so what only the old place has would
   leave the apps. Copied across before the switch, a pass at a time like the plays. Only adds; a title both have is left alone.
   To MDBList, in one go: MDBList leaves a title it lists as it is. To their server, a heart at a time, only while the setup keeps
   hearts there (so nothing echoes to MDBList), and only what their content limit lets through, as for any heart the hub makes. */
const SAVES = 400, LISTED_PAGE = 100;
export async function saves(env: Env, hub: string, person: string, to: 'mdblist' | 'here'): Promise<{added: number; left: number} | Failed> {
  const lists = await getSecret<{key: string}>(env, hub, person, 'mdblist'), via = await getSecret<Via>(env, hub, person, 'upstream-aiom');
  if (!lists?.key || !via) return {added: 0, left: 0};
  const ask = mdblist(env, lists.key), config = await setupOf(env, hub, person), services = config?.jellyfinWatchlistServices;
  if (!config) return NO_ANSWER.server;
  const kept = Array.isArray(services) && services.length === 1 && services[0] === 'server';
  // Their server already reads them from MDBList: nothing of its own to bring across.
  if (!kept) return to === 'mdblist' ? {added: 0, left: 0} : {error: 'Your setup is still switching over. Try again in a moment.'};
  const listed: Title[] = [];
  for (let page = 0; to === 'here' && page < SAVES / LISTED_PAGE; page++) {
    const got = await ask(`/watchlist/items?unified=true&sort=added&order=desc&limit=${LISTED_PAGE}&offset=${page * LISTED_PAGE}`);
    if (got.status !== 200 || !got.body) return NO_ANSWER.mdblist;
    type Row = {id?: number; mediatype?: string; imdb_id?: string | null; title?: string; ids?: {imdb?: string | null; tmdb?: number | null}};
    const rows = (Array.isArray(got.body) ? got.body : Object.values(got.body).filter(Array.isArray).flat()) as Row[];
    for (const row of rows) {
      const imdb = row.ids?.imdb ?? row.imdb_id ?? '', tmdb = Number(row.ids?.tmdb ?? row.id) || undefined, id = /^tt\d+$/.test(imdb) ? imdb : tmdb ? `tmdb:${tmdb}` : '';
      if (id) listed.push({id, type: row.mediatype === 'movie' ? 'movie' : 'series', name: row.title ?? '', ...(tmdb ? {tmdb} : {})});
    }
    if (rows.length < LISTED_PAGE) break;
  }
  if (to === 'here' && !listed.length) return {added: 0, left: 0};
  const own = await server(via);
  if (!own) return NO_ANSWER.server;
  try {
    if (to === 'mdblist') {
      const held = await own.favourites(SAVES);
      if (!held) return NO_ANSWER.server;
      const movies: Ids[] = [], shows: Ids[] = [];
      for (const item of held) {
        const known = unpacked(item.Id), imdb = /^tt\d+$/.test(item.ProviderIds?.Imdb ?? '') ? item.ProviderIds!.Imdb : known && /^tt\d+$/.test(known.id) ? known.id : undefined, tmdb = Number(item.ProviderIds?.Tmdb) || Number(/^tmdb:(\d+)$/.exec(known?.id ?? '')?.[1]) || undefined;
        if (!item.UserData?.IsFavorite || (!imdb && !tmdb)) continue;
        (item.Type === 'Movie' ? movies : shows).push(imdb ? {imdb} : {tmdb});
      }
      if (!movies.length && !shows.length) return {added: 0, left: 0};
      const got = await ask('/watchlist/items/add', {movies, shows});
      if (got.status !== 200 && got.status !== 201) return NO_ANSWER.mdblist;
      const said = (got.body as {added?: {movies?: number; shows?: number}} | null)?.added;
      return {added: (said?.movies ?? 0) + (said?.shows ?? 0), left: 0};
    }
    const fits = await fitting(env, hub, person, await limitOf(env, hub, person) ?? 'all', listed);
    const ids = fits.flatMap(title => packed(title.type, {...(/^tt\d+$/.test(title.id) ? {imdb: title.id} : {}), ...(title.tmdb ? {tmdb: title.tmdb} : {})}) ?? []);
    const lacking = (await own.items(ids)).filter(item => !item.UserData?.IsFavorite);
    let added = 0, tried = 0;
    for (const item of lacking) {
      if (own.counter.calls > BUDGET) break;
      const got = await own.heart(item.Id, true);
      if (got === 'down') return NO_ANSWER.server;
      tried++; if (got === 'done') added++;
    }
    // One their server will not take would be asked again each pass: a pass that added none is the last.
    return {added, left: added ? lacking.length - tried : 0};
  } catch {return NO_ANSWER.server;}
  finally {await own.done();}
}

/* One pass of Add (or Move) for a pair. `leave`: what the person tapped out, kept out for good. */
export async function copy(env: Env, hub: string, person: string, pair: Pair, skip: Set<string>, want: {before?: boolean} = {}): Promise<{added: number; unmatched: number; more: boolean; left: number} | Failed> {
  let added = 0, unmatched = 0, more = false, left = 0;
  if (pair === 'mdblist-trakt') {
    const got = await pointsBoth(env, hub, person);
    if ('error' in got) return got;
    const lists = (await getSecret<{key: string}>(env, hub, person, 'mdblist'))!, ask = mdblist(env, lists.key), todo = got.points.filter(point => !skip.has(point.key));
    // A spot is sent once (by where it is and when it was left there): a later one is a new spot.
    const toTrakt: Noted[] = [], toLists: Noted[] = [], said = (point: typeof todo[number]): Noted => ({key: `${point.key}@${point.at}`, title: point.title, detail: detail(point.season, point.episode)});
    for (const point of todo.slice(0, 10)) {
      if (point.to === 'trakt') {if (await deliver(env, hub, person, `carry:${point.key.slice(3)}`, {kind: 'pause', path: '/scrobble/pause', body: pauseOf(point)}) === 'off') return {error: 'Trakt needs connecting again.'}; added++; toTrakt.push(said(point));}
      else {const answer = await ask('/scrobble/pause', listsPause(point)); if (answer.status === 200 || answer.status === 201) {added++; toLists.push(said(point));} else unmatched++;}
    }
    if (toTrakt.length || toLists.length) await env.DB.batch([...remember(env, hub, person, 'trakt', toTrakt), ...remember(env, hub, person, 'mdblist', toLists)]);
    return {added, unmatched, more: todo.length > 10, left: Math.max(0, todo.length - 10)};
  }
  // Out of Here first (to Trakt or MDBList), through carry.ts, which keeps one pass per person at a time.
  if (pair !== 'mdblist-here') {
    const got = await carry(env, hub, person, skip, pair === 'here-trakt' ? {trakt: true, before: want.before} : {lists: true});
    if ('error' in got) return got;
    added += got.watched + got.partway + got.trakt; more ||= got.more; unmatched += got.missed; left += got.left ?? 0;
    if (pair === 'here-mdblist') return {added, unmatched, more, left};
  }
  const found = await look(env, hub, person, pair, skip, false);
  if ('error' in found) return found;
  if (!found.incoming.length) return {added, unmatched, more: more || found.more, left};
  // Ticking here only while their server passes nothing on to a tracker, or it would echo there.
  if (!await quiet(env, hub, person)) return {error: 'Your setup is still switching over. Try again in a moment.'};
  const via = (await getSecret<Via>(env, hub, person, 'upstream-aiom'))!, own = await server(via);
  if (!own) return NO_ANSWER.server;
  try {
    const got = await tickHere(own, found.incoming);
    // Each ticked once: one the person unticks later stays unticked. One this server could not take is not tried again either.
    const noted = [...got.done, ...got.missed];
    if (noted.length) await env.DB.batch(remember(env, hub, person, 'here', noted));
    return {added: added + got.added, unmatched: unmatched + got.unmatched, more: more || found.more || got.left > 0, left: left + got.left};
  } finally {await own.done();}
}

/* A paused spot as MDBList takes it: an episode under its show, by season; kept under 80%, where it would count as watched. */
export const listsPause = (point: {kind: 'movie' | 'show'; ids: Ids; season?: number; episode?: number; pct?: number}) => {
  const progress = Math.min(79.99, Math.max(1, point.pct!));
  return point.kind === 'movie' ? {movie: {ids: point.ids}, progress} : {show: {ids: point.ids, season: {number: point.season, episode: {number: point.episode}}}, progress};
};
/* What the card shows, worked out when it opens and kept for six hours per person and pair: MDBList allows a person 1,000 calls a
   day, and Trakt turns away busy callers. Checking again (`fresh`) looks anew unless the last look is under two minutes old. */
const KEPT = 6 * 3600, AGAIN = 120;
export async function shown(env: Env, hub: string, person: string, pair: Pair, skip: Set<string>, fresh = false): Promise<Look | Failed> {
  const row = await env.DB.prepare('SELECT here FROM drift WHERE hub = ? AND person = ?').bind(hub, person).first<{here: string | null}>();
  let kept: Record<string, {at: number; look: Look}> = {};
  try {kept = row?.here ? JSON.parse(row.here) : {};} catch {kept = {};}
  if (kept[pair] && now() - kept[pair].at < (fresh ? AGAIN : KEPT)) return {...kept[pair].look, checked: kept[pair].at};
  const got = await look(env, hub, person, pair, skip);
  if ('error' in got) return got;
  const {incoming: _, ...look_} = got;
  await env.DB.batch([env.DB.prepare("INSERT INTO drift (hub, person, day) VALUES (?, ?, '') ON CONFLICT (hub, person) DO NOTHING").bind(hub, person), env.DB.prepare('UPDATE drift SET here = ?, here_at = ? WHERE hub = ? AND person = ?').bind(JSON.stringify({...kept, [pair]: {at: now(), look: look_}}), now(), hub, person)]);
  return {...look_, checked: now()};
}
export const forgetShown = (env: Env, hub: string, person: string) => env.DB.prepare('UPDATE drift SET here = NULL, here_at = NULL WHERE hub = ? AND person = ?').bind(hub, person);

/* Whether a person's Trakt is connected to the hub and usable. */
export const traktOn = async (env: Env, hub: string, person: string) => !!env.TRAKT_CLIENT_ID && !((await getSecret<Link>(env, hub, person, LINK)) ?? {again: true}).again;
/* Marks the MDBList key as being moved to or from. */
export async function moving(env: Env, hub: string, person: string, to: 'mdblist' | 'here' | null) {
  const kept = await getSecret<{key: string; username?: string; moving?: string}>(env, hub, person, 'mdblist');
  if (!kept) return false;
  const {moving: _, ...rest} = kept;
  await (await putSecret(env, hub, person, 'mdblist', to ? {...rest, moving: to} : rest)).run();
  return true;
}
export type {Item};
