/* Whether a person's Trakt and their own MDBList agree on what they watched in the last two weeks. Looked at once a day for
   everyone with both syncs on (Trakt sync, sync.ts; MDBList sync, with their own key). A play one has and the other lacks is
   copied across by itself, a few each run (`fix`), and never shown: only adds, each play once (the `sent` ledger), so one they
   deleted on either side stays deleted. With Trakt sync off nobody is looked at and nothing is copied: nothing of theirs moves
   between the two. Looking never changes either side.
   The look is skipped on a day nothing moved: Trakt's last-activity stamps are as they were
   at the last look (sync.ts keeps them), and MDBList lists nothing watched since.
   The two note a finish at slightly different moments, so plays of the same title within twelve hours are the same viewing.
   Workers Free allows about fifty outside calls and database queries per run, so the reading is spread over a few cron runs and
   kept here in between (the drift table). */
import type {Env} from './util';
import {FIVE_MINUTES, getSecret, now, runEvery} from './util';
import {DAILY_HOUR} from '../src/graph';
import {LINK, deliver, readPages} from './trakt';
import {NO_ANSWER, before, ledger, mdblistFailed, remember, rememberAll, sendingSince, unmarks} from './carry';
import {mdblist, watchedPage} from './mdblist';
import type {Mdb} from './mdblist';
import {levelling} from './level';
import type {Link} from './trakt';

const DAY = 86400, SPAN = 14 * DAY;
export const SAME = 12 * 3600;
// The last hour is left out: a play may still be on its way to one of them. The day's look starts with the first cron run after
// DAILY_HOUR (UTC). SEND: the reads a run that copies what was found makes at most. Each run makes up to STEP outside calls, and a look that keeps failing is let go after TRIES runs
// of five minutes (an hour): more runs when they come every minute (util.ts, runEvery), so it is the same hour.
const FRESH = 3600, STEP = 6, TRIES = 12, PAGES = 10, LISTED = 10, KEPT = 200, AUTO = 5, SEND = 12, AGAIN = 1800;

type Kind = 'movie' | 'show';
interface Title {kind: Kind; tmdb: number; imdb?: string; name: string}
interface Play {t: string; s?: number; e?: number; at: number}
// oldest: how far back Trakt's plays were read, when that was not all of the window (PAGES).
// cursor, pages: where MDBList's list of what was watched lately has been read to.
interface Work {cursor?: string; pages?: number; oldest?: number; since: number; until: number; page: number; listed: boolean; tries: number; titles: Record<string, Title>; todo: string[]; skipped: string[]; trakt: Play[]; mdblist: Play[]}
export interface Miss {kind: Kind; tmdb: number; imdb?: string; name: string; season?: number; episode?: number; at: number}
export interface Found {since: number; trakt: number; mdblist: number; toMdblist: Miss[]; toTrakt: Miss[]}
interface Media {title?: string; ids?: {tmdb?: number | null; imdb?: string | null}}
interface Entry {watched_at?: string; type?: string; movie?: Media; show?: Media; episode?: {season?: number; number?: number}}

const iso = (at: number) => new Date(at * 1000).toISOString();
const keyOf = (play: {t: string; s?: number; e?: number}) => play.s == null ? play.t : `${play.t}:${play.s}:${play.e}`;
const missKey = (miss: Miss) => keyOf({t: `${miss.kind}/${miss.tmdb}`, s: miss.season, e: miss.episode});
const seconds = (text?: string) => Math.floor(Date.parse(text ?? '') / 1000) || 0;
function titleOf(titles: Record<string, Title>, kind: Kind, media?: Media) {
  const tmdb = Number(media?.ids?.tmdb), imdb = media?.ids?.imdb;
  if (!(tmdb > 0)) return '';
  const t = `${kind}/${tmdb}`;
  titles[t] ??= {kind, tmdb, ...(imdb && /^tt\d+$/.test(imdb) ? {imdb} : {}), name: String(media?.title ?? '').slice(0, 200)};
  return t;
}
/* A Trakt history entry as a play, or null for one without a TMDB id (it cannot be looked up on MDBList). */
function fromTrakt(entry: Entry, titles: Record<string, Title>): Play | null {
  const movie = entry.type === 'movie', t = titleOf(titles, movie ? 'movie' : 'show', movie ? entry.movie : entry.show), at = seconds(entry.watched_at);
  if (!t || !at) return null;
  if (movie) return {t, at};
  const {season, number} = entry.episode ?? {};
  return season == null || number == null ? null : {t, s: season, e: number, at};
}
/* Trakt's history between two moments, newest first: `pages` hundreds of it, from page `page`. null when Trakt did not answer.
   `oldest`: how far back what was read reaches (all the way, `from`, unless there is more): nothing older can be said to be missing. */
export async function traktPlays(env: Env, hub: string, person: string, from: number, to: number, titles: Record<string, Title>, {pages = 1, page = 1}: {pages?: number; page?: number} = {}) {
  const got = await readPages<Entry>(env, hub, person, `/sync/history?start_at=${iso(from)}&end_at=${iso(to)}`, {limit: 100, pages, from: page});
  if (!got) return null;
  return {plays: got.items.map(entry => fromTrakt(entry, titles)).filter((play): play is Play => !!play), more: got.more, failed: !!got.failed, read: got.read,
    oldest: got.more ? Math.min(to, ...got.items.map(entry => seconds(entry.watched_at)).filter(at => at > 0)) : from};
}
/* One title's plays on MDBList. null when MDBList did not answer; 'long' when it says it left some out. */
export async function mdblistPlays(ask: Mdb, title: Title, t: string) {
  const got = await ask(`/sync/history/${title.kind}/tmdb/${title.tmdb}`);
  if (got.status === 404) return [];
  const body = got.body as {plays?: {watched_at?: string; season_num?: number | null; episode_num?: number | null}[]; truncated?: boolean} | null;
  if (got.status !== 200 || !body || Array.isArray(body)) return null;
  if (body.truncated) return 'long' as const;
  return (body.plays ?? []).map(play => ({t, ...(title.kind === 'show' ? {s: play.season_num ?? undefined, e: play.episode_num ?? undefined} : {}), at: seconds(play.watched_at)}))
    .filter(play => play.at && (title.kind === 'movie' || (play.s != null && play.e != null)));
}
/* Plays of each title paired up across the two within twelve hours; what is left over on either side, in the window. */
function compare(work: Work): Found & {both: {key: string; at: number}[]} {
  // Every play read is paired, but only those inside the window are reported: one just before or after it can still be a pair.
  // Nor one so old that Trakt's side of it was not read (a window of more than PAGES pages): its pair may be there.
  const skip = new Set(work.skipped), since = Math.max(work.since, (work.oldest ?? -Infinity) + SAME), inside = (at: number) => at >= since && at <= work.until;
  const group = (plays: Play[]) => {const out = new Map<string, number[]>(); for (const play of plays.filter(item => !skip.has(item.t))) out.set(keyOf(play), [...(out.get(keyOf(play)) ?? []), play.at]); return out;};
  const trakt = group(work.trakt), lists = group(work.mdblist), toMdblist: Miss[] = [], toTrakt: Miss[] = [], both: {key: string; at: number}[] = [];
  const miss = (key: string, at: number): Miss => {
    const [t, s, e] = key.split(':'), title = work.titles[t];
    return {kind: title.kind, tmdb: title.tmdb, ...(title.imdb ? {imdb: title.imdb} : {}), name: title.name, ...(s ? {season: Number(s), episode: Number(e)} : {}), at};
  };
  for (const key of new Set([...trakt.keys(), ...lists.keys()])) {
    const one = (trakt.get(key) ?? []).sort((a, b) => a - b), other = (lists.get(key) ?? []).sort((a, b) => a - b), used = new Set<number>();
    for (const at of one) {
      const match = other.findIndex((them, n) => !used.has(n) && Math.abs(them - at) <= SAME);
      if (match >= 0) {used.add(match); both.push({key, at: Math.max(at, other[match])});} else if (inside(at)) toMdblist.push(miss(key, at));
    }
    other.forEach((at, n) => {if (!used.has(n) && inside(at)) toTrakt.push(miss(key, at));});
  }
  const count = (plays: Play[]) => plays.filter(play => !skip.has(play.t) && inside(play.at)).length, newest = (a: Miss, b: Miss) => b.at - a.at;
  return {since: work.since, trakt: count(work.trakt), mdblist: count(work.mdblist), toMdblist: toMdblist.sort(newest).slice(0, KEPT), toTrakt: toTrakt.sort(newest).slice(0, KEPT), both};
}
/* Plays this look saw in both places, noted for each (s:, by title or episode, dated by the play): one missing later from either
   was deleted there, and is not put back. One watched again since is a later play, which this says nothing of. */
const seenBoth = (env: Env, hub: string, person: string, both: {key: string; at: number}[]) => env.DB.prepare(`INSERT INTO sent (hub, person, place, play, at)
  SELECT ?1, ?2, p.place, 's:' || json_extract(e.value, '$.key'), max(json_extract(e.value, '$.at')) FROM json_each(?3) e, (SELECT 'trakt' AS place UNION ALL SELECT 'mdblist') p WHERE true GROUP BY p.place, json_extract(e.value, '$.key')
  ON CONFLICT (hub, person, place, play) DO UPDATE SET at = max(sent.at, excluded.at)`).bind(hub, person, JSON.stringify(both));

/* One step of the day's look, from the cron. `time` is when the cron run was due. True when it asked Trakt or MDBList anything. */
export async function drift(env: Env, time: number): Promise<boolean> {
  const date = new Date(time), day = date.toISOString().slice(0, 10);
  if (!env.TRAKT_CLIENT_ID || date.getUTCHours() < DAILY_HOUR) return false;
  // One person a run: whoever is part way through, else whoever has not had today's look (the one whose last look is oldest first,
  // never first), else someone whose look found plays to copy across (not tried again within half an hour; the one whose copy was
  // last tried longest ago first).
  // Not someone with a play still waiting to reach Trakt, which would look missing there: their look waits for the outbox, and the others go on.
  // Only someone with Trakt sync on (the join: with it off they are never picked, so nothing of theirs is read or copied), and
  // with MDBList sync on: a key kept while it is off is not compared. Not while their places are being brought level (level.ts).
  const who = await env.DB.prepare(`SELECT s.hub, s.owner AS person, d.day, d.work, y.stamps, y.daily FROM secrets s JOIN secrets m ON m.hub = s.hub AND m.owner = s.owner AND m.kind = 'mdblist'
    JOIN people p ON p.hub = s.hub AND p.id = s.owner AND p.left_at = 0 AND json_extract(p.data, '$.lists') = 1
    JOIN sync y ON y.hub = s.hub AND y.person = s.owner AND y.matching = 1 LEFT JOIN drift d ON d.hub = s.hub AND d.person = s.owner
    WHERE s.kind = ?1 AND NOT ${levelling('s.hub', 's.owner')} AND NOT EXISTS (SELECT 1 FROM trakt_outbox o WHERE o.hub = s.hub AND o.person = s.owner) AND (d.day IS NULL OR d.day < ?2 OR d.work IS NOT NULL OR (d.result IS NOT NULL AND json_array_length(d.result, '$.toTrakt') + json_array_length(d.result, '$.toMdblist') > 0 AND coalesce(d.fixed, 0) < ?3))
    ORDER BY d.work IS NULL, d.day = ?2, coalesce(d.day, ''), coalesce(d.fixed, 0) LIMIT 1`)
    .bind(LINK, day, now() - AGAIN).first<{hub: string; person: string; day: string | null; work: string | null; stamps: string | null; daily: string | null}>();
  if (!who) return false;
  const {hub, person} = who;
  const lists = await getSecret<{key: string}>(env, hub, person, 'mdblist');
  // A key that cannot be read: nothing to compare with today, and nobody else waits for it.
  if (!lists?.key) {
    await env.DB.prepare('INSERT INTO drift (hub, person, day, fixed) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (hub, person) DO UPDATE SET day = excluded.day, work = NULL, fixed = excluded.fixed').bind(hub, person, day, now()).run();
    return false;
  }
  // Today's look is done: what it found is copied across, a few titles a run.
  if (who.day === day && !who.work) {
    await env.DB.prepare('UPDATE drift SET fixed = ? WHERE hub = ? AND person = ?').bind(now(), hub, person).run();
    const got = await fix(env, hub, person);
    if ('error' in got) console.error('drift fix', got.error);
    await stale(env, hub, person, 'error' in got ? got.error : null).run();
    return true;
  }
  const start = now(), ask = mdblist(env, lists.key);
  // Nothing moved since the last look: Trakt's stamps as they were then, and MDBList lists nothing
  // watched since (one read). The day counts as looked at.
  const daily = who.daily ? JSON.parse(who.daily) as {w: number; p: number; at: number} : null, stamps = who.stamps ? JSON.parse(who.stamps) as {w: number; p: number} : null;
  const noted = () => env.DB.prepare('UPDATE sync SET daily = ? WHERE hub = ? AND person = ?').bind(JSON.stringify({...stamps, at: start}), hub, person);
  if (!who.work && daily && stamps && daily.w === stamps.w && daily.p === stamps.p) {
    const got = await watchedPage(ask, {since: iso(daily.at - SAME), limit: 1});
    if (got && !got.movies.length && !got.episodes.length && !got.marks && !got.next) {
      await env.DB.batch([env.DB.prepare("INSERT INTO drift (hub, person, day) VALUES (?1, ?2, ?3) ON CONFLICT (hub, person) DO UPDATE SET day = excluded.day").bind(hub, person, day), noted()]);
      return false;
    }
  }
  const work: Work = who.work && who.day === day ? JSON.parse(who.work) as Work
    : {since: start - SPAN, until: start - FRESH, page: 1, listed: false, tries: 0, titles: {}, todo: [], skipped: [], trakt: [], mdblist: []};
  const keep = (next: Work | null, found: Found | null) => env.DB.prepare(`INSERT INTO drift (hub, person, day, work, result, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT (hub, person) DO UPDATE SET
    day = excluded.day, work = excluded.work, result = coalesce(excluded.result, drift.result), at = CASE WHEN excluded.result IS NULL THEN drift.at ELSE excluded.at END`)
    .bind(hub, person, day, next ? JSON.stringify(next) : null, found ? JSON.stringify(found) : null, now()).run();
  let calls = STEP, failed = false, why: string = NO_ANSWER.mdblist.error;
  while (calls-- > 0 && !failed) {
    if (work.page) {
      // Trakt from twelve hours either side of the window, so a play just inside it can still find its pair.
      const got = await traktPlays(env, hub, person, work.since - SAME, work.until + SAME, work.titles, {page: work.page});
      if (!got) {failed = true; why = NO_ANSWER.trakt.error; break;}
      work.trakt.push(...got.plays); if (got.more && work.page >= PAGES) work.oldest = got.oldest;
      work.page = got.more && work.page < PAGES ? work.page + 1 : 0;
    } else if (!work.listed) {
      // What MDBList has had watched lately, so titles only it knows about are looked at too.
      // (Every page of it, each one of the run's calls, up to LISTED of them: a long catch-up changes many entries at once.)
      const body = await watchedPage<{last_watched_at?: string; movie?: Media}, {last_watched_at?: string; episode?: {show?: Media}}>(ask, {since: iso(work.since - SAME)}, work.cursor);
      if (!body) {failed = true; break;}
      // MDBList's `since` is when an entry last changed; only what was watched in the window is looked at.
      const lately = (item: {last_watched_at?: string}) => !item.last_watched_at || seconds(item.last_watched_at) >= work.since - SAME;
      for (const item of (body.movies ?? []).filter(lately)) titleOf(work.titles, 'movie', item.movie);
      for (const item of (body.episodes ?? []).filter(lately)) titleOf(work.titles, 'show', item.episode?.show);
      work.cursor = body.next; work.pages = (work.pages ?? 0) + 1;
      work.listed = !body.next || work.pages >= LISTED; if (work.listed) work.todo = Object.keys(work.titles);
    } else if (work.todo.length) {
      const t = work.todo[0], plays = await mdblistPlays(ask, work.titles[t], t);
      if (!plays) {failed = true; break;}
      // MDBList left some of this title's plays out: it is not compared, rather than shown as missing.
      if (plays === 'long') work.skipped.push(t); else work.mdblist.push(...plays.filter(play => play.at >= work.since - SAME));
      work.todo.shift();
    } else break;
  }
  // (MDBList's own failing, by its last answer: a key it refused, or no answer.)
  if (failed && why !== NO_ANSWER.trakt.error) why = mdblistFailed(ask).error;
  if (failed) {await keep(++work.tries >= TRIES * FIVE_MINUTES / runEvery(env) ? null : work, null); await stale(env, hub, person, why).run(); return true;}
  if (work.page || !work.listed || work.todo.length) {await keep(work, null); return true;}
  const {both, ...found} = compare(work);
  await keep(null, found);
  await env.DB.batch([stale(env, hub, person, null), ...(stamps ? [noted()] : []), ...(both.length ? [seenBoth(env, hub, person, both)] : [])]);
  return true;
}
/* The daily look failing (since when it first did, and why), or working again: shown on their page only after three days. */
const stale = (env: Env, hub: string, person: string, why: string | null) => why
  ? env.DB.prepare('UPDATE drift SET failing = coalesce(failing, ?), why = ? WHERE hub = ? AND person = ?').bind(now(), why, hub, person)
  : env.DB.prepare('UPDATE drift SET failing = NULL, why = NULL WHERE hub = ? AND person = ?').bind(hub, person);

/* A play by title, episode and time: what a person skips is kept by this, so it stays skipped through later looks. */
const playKey = (miss: Miss) => `${missKey(miss)}@${miss.at}`;
/* The differences found, less what the person skipped, if any are left. Each comes with its key. */
export function differing(result: string | null, skipped: string | null = null) {
  const found = result ? JSON.parse(result) as Found : null, skip = new Set<string>(skipped ? JSON.parse(skipped) as string[] : []);
  if (!found) return null;
  const keep = (list: Miss[]) => list.filter(miss => !skip.has(playKey(miss))).map(miss => ({...miss, key: playKey(miss)}));
  const left = {...found, toMdblist: keep(found.toMdblist), toTrakt: keep(found.toTrakt)};
  return left.toMdblist.length || left.toTrakt.length ? left : null;
}
/* Plays the person left out: never shown or copied again. Kept for someone with only MDBList too (their row starts empty). */
export async function skip(env: Env, hub: string, person: string, keys: string[]) {
  if (!keys.length) return;
  await env.DB.prepare("INSERT INTO drift (hub, person, day) VALUES (?, ?, '') ON CONFLICT (hub, person) DO NOTHING").bind(hub, person).run();
  const row = await env.DB.prepare('SELECT skipped FROM drift WHERE hub = ? AND person = ?').bind(hub, person).first<{skipped: string | null}>();
  const kept = row?.skipped ? JSON.parse(row.skipped) as string[] : [];
  await env.DB.prepare('UPDATE drift SET skipped = ? WHERE hub = ? AND person = ?').bind(JSON.stringify([...new Set([...keys, ...kept])].slice(0, 1000)), hub, person).run();
}
export const skippedOf = async (env: Env, hub: string, person: string) => new Set(JSON.parse((await env.DB.prepare('SELECT skipped FROM drift WHERE hub = ? AND person = ?').bind(hub, person).first<{skipped: string | null}>())?.skipped ?? '[]') as string[]);
const ids = (miss: Miss) => ({tmdb: miss.tmdb, ...(miss.imdb ? {imdb: miss.imdb} : {})});
/* Plays as Trakt and MDBList both take them: films on their own, episodes under their show and season, each with its date. */
function body(list: Miss[]) {
  const movies = list.filter(miss => miss.kind === 'movie').map(miss => ({ids: ids(miss), watched_at: iso(miss.at)})), shows = new Map<number, {ids: ReturnType<typeof ids>; seasons: Map<number, {number: number; watched_at: string}[]>}>();
  for (const miss of list.filter(item => item.kind === 'show')) {
    const show = shows.get(miss.tmdb) ?? {ids: ids(miss), seasons: new Map()}; shows.set(miss.tmdb, show);
    show.seasons.set(miss.season!, [...(show.seasons.get(miss.season!) ?? []), {number: miss.episode!, watched_at: iso(miss.at)}]);
  }
  return {...(movies.length ? {movies} : {}), ...(shows.size ? {shows: [...shows.values()].map(show => ({ids: show.ids, seasons: [...show.seasons].map(([number, episodes]) => ({number, episodes}))}))} : {})};
}
/* MDBList is sent each episode once per call, oldest plays first. */
function rounds(list: Miss[]) {
  const out: Miss[][] = [];
  for (const miss of [...list].sort((a, b) => a.at - b.at)) {
    const free = out.find(round => !round.some(item => missKey(item) === missKey(miss)));
    if (free) free.push(miss); else out.push([miss]);
  }
  return out;
}
/* When each title or episode was last sent to a place by the passes that note it by title or episode alone: w: (carry.ts, level.ts,
   and this) and i: (sync.ts, match; level.ts); and the last of its plays a look saw in both places, s: (seenBoth). A play from before such a send went with it, or is that play: it is not sent
   again, so one they deleted there stays deleted. A play from after it (watched again since) is new. */
async function sentAt(env: Env, hub: string, person: string, place: 'trakt' | 'mdblist') {
  const rows = (await env.DB.prepare("SELECT play, at FROM sent WHERE hub = ? AND person = ? AND place = ? AND (play LIKE 'w:%' OR play LIKE 'i:%' OR play LIKE 's:%')").bind(hub, person, place).all<{play: string; at: number}>()).results;
  const out = new Map<string, number>();
  for (const row of rows) out.set(row.play.slice(2), Math.max(out.get(row.play.slice(2)) ?? 0, row.at));
  return out;
}
/* What Trakt was told of as it was played or ticked here (front.ts, through the outbox): no pass sent it, only its play says so. One
   of these that Trakt lacks was deleted there. By the same hours as any two sides of a viewing (SAME). */
async function toldLive(env: Env, hub: string, person: string, since: number): Promise<(miss: Miss) => boolean> {
  const rows = (await env.DB.prepare("SELECT ids, scrobbled_at AS at FROM plays WHERE hub = ? AND person = ? AND scrobbled = 'watched' AND scrobbled_at >= ? AND ids IS NOT NULL").bind(hub, person, since - SAME).all<{ids: string; at: number}>()).results;
  type Told = {movie?: Media; show?: Media; episode?: {season?: number; number?: number}};
  const told = rows.flatMap(row => {let target: Told; try {target = JSON.parse(row.ids) as Told;} catch {return [];}
    const kind = target.movie ? 'movie' as const : 'show' as const, ids = (target.movie ?? target.show)?.ids; return ids ? [{kind, ids, s: target.episode?.season, e: target.episode?.number, at: row.at}] : [];});
  return miss => told.some(one => one.kind === miss.kind && ((Number(one.ids.tmdb) || 0) === miss.tmdb || (!!miss.imdb && one.ids.imdb === miss.imdb))
    && (miss.kind === 'movie' || (one.s === miss.season && one.e === miss.episode)) && Math.abs(one.at - miss.at) <= SAME);
}
const sentBefore = (sent: Map<string, number>, miss: Miss) => (sent.get(missKey(miss)) ?? -Infinity) >= miss.at;
const near = (plays: Play[], miss: Miss) => plays.some(play => keyOf(play) === missKey(miss) && Math.abs(play.at - miss.at) <= SAME);

/* Copies across the plays the day's look found missing, by itself (the cron, above), and only while their Trakt sync is on. First
   each side is asked again for those titles, so
   nothing that arrived since is sent twice; then the plays are taken off the list, and only then sent. Only adds: nothing on
   either side is changed or removed. (A play MDBList gets that is older than the newest it has for an episode is kept as history
   only, which is what it is.) */
async function fix(env: Env, hub: string, person: string): Promise<{trakt: number; mdblist: number} | {error: string}> {
  const row = await env.DB.prepare('SELECT result, skipped FROM drift WHERE hub = ? AND person = ?').bind(hub, person).first<{result: string | null; skipped: string | null}>(), listed = differing(row?.result ?? null, row?.skipped ?? null);
  const lists = await getSecret<{key: string}>(env, hub, person, 'mdblist'), link = await getSecret<Link>(env, hub, person, LINK);
  if (!listed || !lists?.key || !link) return {trakt: 0, mdblist: 0};
  const sync = await env.DB.prepare('SELECT matching, earlier FROM sync WHERE hub = ? AND person = ?').bind(hub, person).first<{matching: number; earlier: number}>();
  if (!sync?.matching) return {trakt: 0, mdblist: 0};
  // Sent once before: never again, so a play deleted on either side since stays deleted. That is this look's own (by the play and
  // its time), what the other passes sent there by title or episode, what a look saw in both (sentAt), and what Trakt was told of live. A play from before sync was turned on
  // goes to Trakt only if they said so (sync.ts, `earlier`); it is taken off the list either way.
  // Nor a play from before they marked the title unwatched in an app (carry.ts, unmarks): after that Trakt lacks it on purpose,
  // and MDBList may still list it, or the other way about. Neither side gets it back from the other.
  const [onTrakt, onLists, gone, byTrakt, byLists] = [await ledger(env, hub, person, 'trakt'), await ledger(env, hub, person, 'mdblist'), await unmarks(env, hub, person), await sentAt(env, hub, person, 'trakt'), await sentAt(env, hub, person, 'mdblist')];
  const live = listed.toTrakt.length ? await toldLive(env, hub, person, Math.min(...listed.toTrakt.map(miss => miss.at))) : () => false;
  const from = sync.earlier ? 0 : sendingSince(link), kept = (miss: Miss) => !before(gone, missKey(miss), miss.at);
  const found = {...listed, toTrakt: listed.toTrakt.filter(miss => !onTrakt.has(playKey(miss)) && !sentBefore(byTrakt, miss) && !live(miss) && miss.at >= from && kept(miss)),
    toMdblist: listed.toMdblist.filter(miss => !onLists.has(playKey(miss)) && !sentBefore(byLists, miss) && kept(miss))};
  const titles: Record<string, Title> = {}, ask = mdblist(env, lists.key);
  let toTrakt = found.toTrakt, reads = 0;
  if (toTrakt.length) {
    const from = Math.min(...toTrakt.map(miss => miss.at)) - SAME, to = Math.max(...toTrakt.map(miss => miss.at)) + SAME, have: Play[] = [];
    // As far back as the look itself reads (PAGES). One older than what was read may be there already: it is not sent, and leaves
    // the list; the next day's look finds it again if it is still missing.
    const got = await traktPlays(env, hub, person, from, to, titles, {pages: PAGES});
    if (!got || got.failed) return {error: 'Trakt isn’t answering just now. Try again in a few minutes.'};
    have.push(...got.plays); reads = got.read;
    toTrakt = toTrakt.filter(miss => !near(have, miss) && (!got.more || miss.at - SAME >= got.oldest));
  }
  // MDBList is asked title by title, so a long list goes over a few clicks; the rest stays listed.
  const checked = [...new Set(found.toMdblist.map(miss => `${miss.kind}/${miss.tmdb}`))].slice(0, Math.min(AUTO, SEND - reads)), have: Play[] = [];
  for (const t of checked) {
    const miss = found.toMdblist.find(item => `${item.kind}/${item.tmdb}` === t)!, plays = await mdblistPlays(ask, {kind: miss.kind, tmdb: miss.tmdb, name: miss.name}, t);
    if (!plays) return {error: 'MDBList isn’t answering just now. Try again in a few minutes.'};
    if (plays !== 'long') have.push(...plays);
  }
  const toMdblist = found.toMdblist.filter(miss => checked.includes(`${miss.kind}/${miss.tmdb}`) && !near(have, miss));
  const later = found.toMdblist.filter(miss => !checked.includes(`${miss.kind}/${miss.tmdb}`));
  // Taken off the list first, against exactly what was read, so a second click at the same moment sends nothing.
  const put = (next: Found) => env.DB.prepare('UPDATE drift SET result = ? WHERE hub = ? AND person = ? AND result = ?').bind(JSON.stringify(next), hub, person, row!.result);
  const left: Found = {...found, toTrakt: [], toMdblist: later};
  if (!(await put(left).run()).meta.changes) return {trakt: 0, mdblist: 0};
  const back: Miss[][] = [[], []];
  // Trakt's share goes through the outbox, so a moment when Trakt turns calls away only delays it.
  if (toTrakt.length && await deliver(env, hub, person, 'drift', {kind: 'mark', path: '/sync/history', body: body(toTrakt)}) === 'off') back[0] = toTrakt;
  let sent = 0;
  const done: Miss[] = [];
  for (const round of rounds(toMdblist)) {
    if ((await ask('/sync/watched', body(round))).status === 200) {sent += round.length; done.push(...round);} else back[1].push(...round);
  }
  const said = (miss: Miss) => ({key: playKey(miss), title: miss.name || 'Untitled', detail: miss.season != null ? `Season ${miss.season} · Episode ${miss.episode}` : 'Movie'});
  // Noted by the play (listed on their page) and by title or episode alone, under the keys the other passes read: w: for each
  // place (carry.ts, level.ts), and i: for MDBList (sync.ts, match). None of them sends it there again.
  const toTraktDone = back[0].length ? [] : toTrakt, alone = (list: Miss[], as: string[]) => [...new Set(list.flatMap(miss => as.map(prefix => `${prefix}:${missKey(miss)}`)))];
  const noted = [...remember(env, hub, person, 'trakt', toTraktDone.map(said)), ...remember(env, hub, person, 'mdblist', done.map(said)),
    ...(toTraktDone.length ? [rememberAll(env, hub, person, 'trakt', alone(toTraktDone, ['w']))] : []), ...(done.length ? [rememberAll(env, hub, person, 'mdblist', alone(done, ['w', 'i']))] : [])];
  if (noted.length) await env.DB.batch(noted);
  // What did not go through goes back on the list, for another try.
  if (back[0].length || back[1].length) await env.DB.prepare('UPDATE drift SET result = ? WHERE hub = ? AND person = ?').bind(JSON.stringify({...left, toTrakt: back[0], toMdblist: [...back[1], ...later]}), hub, person).run();
  if (back[0].length || back[1].length) return {error: `${[back[0].length && 'Trakt', back[1].length && 'MDBList'].filter(Boolean).join(' and ')} didn’t take them just now. They’re still listed; try again in a few minutes.`};
  return {trakt: toTrakt.length, mdblist: sent};
}
