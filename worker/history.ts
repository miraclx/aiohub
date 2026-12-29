/* A copy of each person's history on their own server, kept here (docs/dev/flows.md, 14), for everyone with a setup of their own, MDBList sync
   or not: their AIOMetadata setup is the only place their saves, drops, ratings and paused spots all are (MDBList sync brings back their
   watched marks, level.ts, and nothing else), and a setup made again (a move to another server, or one its server lost: native.ts,
   moveHome) would start with none of them.
   - Read as their own page reads it (AIOMetadata 4.2.3, ownPage.ts and historyTransfer.ts): a session opened with the setup's password,
     then the whole history as one file. Two calls. Put back the same way: a session there, the file sent as a job (202), and its state
     asked until it is done. The import only adds: the newer state of a title wins, a viewing is never added twice, and nothing is sent to
     a tracker (proved on the server itself, 4 Dec: six kinds of mark, all back, a second import adding nothing; and in its source, which
     writes the marks straight to its own tables and says "Nothing is sent to the trackers now").
   - Kept: one row a person (server_history), the file compressed and locked with this copy's own key for this hub and person, with how
     many of each kind it holds (`counts`, as an import takes them in: countsOf), replaced when it changed (`hash`, of the file without the
     moment it was made), never added to. One too big to keep is not kept: the copy from before stays, and Background work says so (`big`).
   - Never thinner: a file with fewer of some kind than the copy (a server that answers with part of it, or a mark taken off) does not
     replace it. The two are put together (merged: each title's newer state, every viewing), so the copy still gains what is new there.
   - When: a first copy for anyone without one, at once (no change needed); then after something of theirs changed (kept_people.changed:
     watched, ticked, saved, dropped, rated, from an app or by the hub; never a save of their setup) and settled for SETTLE; and WEEK after
     the last one regardless. A few people a run (PEOPLE, within CALLS and BYTES), in a run nothing else needed, and every half hour ahead
     of the day's picks (index.ts), so a hub too busy for idle runs still gets its copies. A file that holds what the copy holds is not
     written again: only the copy's date moves on.
   - Used only to make their setup again, when the old one cannot be read; never shown, never sent anywhere else. Goes with the person and
     the hub.
   - Owed (`owed`): from every switch to a setup made again (native.ts, moveHome: a move, or one its server lost) until their history is
     seen there (verify): their new setup holds at least as many of each kind as the copy (countsOf). Until then the setup they left is
     kept (native.ts, leaving: `hold`), never let go before it is read once into the copy (or 30 days on, if its server never answers
     again; and 30 days on, the new one is let be even if still short, the copy keeping what it lacks), and the copy is sent to the new one again, an hour
     apart, then after three tries a day's rest, then two, four, up to a week. Each person's outcome is kept (switchedTo: `switched`,
     `carried`, `verified`), and the Servers card counts them. Owed over a day: said on their page. */
import type {Env} from './util';
import {dec, enc, hex, hosted, inTurn, putSecret, sealBytes, unseal, unsealBytes} from './util';
import {NODES} from '../src/graph';

const HEADERS = {'content-type': 'application/json', accept: 'application/json', 'user-agent': 'AIOHub/1.0'};
/* Times in milliseconds. most: the most bytes a copy may take, sealed (HISTORY_KB, else 1,800 KB: a row of the database holds 2 MB): a history
   of 3,000 titles is 1.4 MB as exported and 185 KB sealed (measured, 4 and 6 Dec). AGAIN: after a try that got no answer. RETRY, TRIES: an
   owed copy sent again.
   SETTLE: how long after their last change a copy is made. Long enough for a sitting's marks to be in (a season ticked at once, a rating
   after the credits) and for their server to have taken in a tracker's change (up to half a minute: kept.ts, SETTLE); short enough that
   an evening's watching is copied the same evening, before the evening failures their servers have had (most evenings 18:00 to 21:00
   UTC, 29 Nov to 5 Dec): with a film or an episode an hour or less, a copy comes within half an hour of each one ending. A copy is two
   calls, so one an episode costs little; waiting for the whole evening to end would leave it to the hours a server is likeliest down.
   WEEK: a copy at least this often, whatever changed (a change made where the hub does not see it, on their server's own page).
   PEOPLE, CALLS, BYTES: a run's share. Workers Free allows about fifty calls a run, and the steps before this one may have used a few; each
   copy is two calls and an owed one five. BYTES bounds the processor time: compressing, sealing and counting 1.4 MB takes about 10 ms. */
const WAIT = 10_000, DAY = 86_400_000, WEEK = NODES.history.age! * 1000, SETTLE = NODES.history.edges.find(edge => edge.on === 'played')!.after! * 1000, AGAIN = 6 * 3_600_000, RETRY = 3_600_000, TRIES = 3;
const PEOPLE = 6, CALLS = NODES.history.calls, BYTES = 2_000_000;
const most = (env: Env) => (Number(env.HISTORY_KB) > 0 ? Number(env.HISTORY_KB) : 1800) * 1000;
const KINDS = ['playstate', 'watches', 'ratings', 'watchlist', 'dropped'] as const;
type Kind = typeof KINDS[number];
type Row = Record<string, unknown>;
type File = Record<string, unknown> & Partial<Record<Kind, Row[]>>;
export type Counts = Record<Kind, number>;
const parsed = (bytes: Uint8Array): File | null => {
  try {const file = JSON.parse(dec.decode(bytes)) as unknown; return file && typeof file === 'object' && !Array.isArray(file) ? file as File : null;} catch {return null;}
};
const rowsOf = (file: File, kind: Kind) => (Array.isArray(file[kind]) ? file[kind]! : []);
/* How many of each kind a file holds, as an import takes them in (AIOMetadata 4.2.3, historyTransfer.ts): every row, but of the watchlist only
   what is on it. A title taken off it (`listed` false) is written to a setup only over one that holds it listed, so a setup that never had it
   does not take it in, and counting it would leave a new setup one short for good. */
export const countsOf = (file: File): Counts => Object.fromEntries(KINDS.map(kind => [kind, rowsOf(file, kind).filter(row => kind !== 'watchlist' || row.listed !== false).length])) as Counts;
export const atLeast = (a: Counts, b: Counts) => KINDS.every(kind => (a[kind] ?? 0) >= (b[kind] ?? 0));
const countsIn = (text: string | null | undefined): Counts | null => {try {return text ? JSON.parse(text) as Counts : null;} catch {return null;}};
/* Two files of one person's history put together, as an import into a setup that held the first would leave it: each title's newer state
   (playstate by title, ratings, watchlist and drops by title, as 4.2.3 keys them), and every viewing (by title and moment). The rest (its
   profiles, matches, playlists) is the newer file's. */
const KEY: Record<Kind, (row: Row) => string> = {
  playstate: row => `${row.profile}\u0000${row.videoId}`, watches: row => `${row.profile}\u0000${row.videoId}\u0000${row.watchedAt}`,
  ratings: row => `${row.profile}\u0000${row.metaId}`, watchlist: row => `${row.profile}\u0000${row.metaId}`, dropped: row => `${row.profile}\u0000${row.metaId}`,
};
const when = (row: Row) => Date.parse(String(row.updatedAt ?? '')) || 0;
function merged(kept: File, got: File): File {
  const out: File = {...got};
  for (const kind of KINDS) {
    const by = new Map<string, Row>();
    // (The newer file's rows come second, so of two as new its own is kept.)
    for (const row of [...rowsOf(kept, kind), ...rowsOf(got, kind)]) {const key = KEY[kind](row), had = by.get(key); if (!had || when(row) >= when(had)) by.set(key, row);}
    out[kind] = [...by.values()];
  }
  return out;
}
type Setup = {uuid: string; password: string};
// No answer, or too busy for now (429, 503): asked again later. Anything else that is not what was asked: it will not be.
const later = (got: Response | null) => !got || got.status === 429 || got.status >= 500;
/* A session on their own page there: its token, 'off' (refused: pages off there, or the setup unknown) or 'later'. One call. */
export async function session(origin: string, setup: Setup, wait = WAIT): Promise<string> {
  const got = await fetch(`${origin}/api/own-page/${setup.uuid}/session`, {method: 'POST', headers: HEADERS, body: JSON.stringify({password: setup.password}), signal: AbortSignal.timeout(wait)}).catch(() => null);
  if (later(got)) {await got?.body?.cancel(); return 'later';}
  return (got!.status === 200 ? ((await got!.json().catch(() => null)) as {token?: string} | null)?.token : await got!.body?.cancel().then(() => '')) || 'off';
}
/* Their whole history as their server exports it: the file, or 'off' or 'later'. Two calls; one with a session already open there
   (`page`: brought.ts, which has one from the import it follows). */
export async function exported(origin: string, setup: Setup, wait = WAIT, page = ''): Promise<Uint8Array | 'off' | 'later'> {
  const token = page || await session(origin, setup, wait);
  if (token === 'off' || token === 'later') return token;
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/export`, {headers: {...HEADERS, 'x-own-page': token}, signal: AbortSignal.timeout(WAIT * 3)}).catch(() => null);
  if (later(got) || got!.status !== 200) {const why = later(got) ? 'later' : 'off'; await got?.body?.cancel(); return why;}
  const bytes = new Uint8Array(await got!.arrayBuffer().catch(() => new ArrayBuffer(0)));
  return /^\{"format":"aiometadata-history"/.test(dec.decode(bytes.subarray(0, 40))) ? bytes : 'off';
}
/* Their history sent to a setup, as a job there: the session it was sent with (its state is asked with it), 'refused' or 'later'. Two
   calls. A job already running there (409) is one a pass before sent. */
export async function sent(origin: string, setup: Setup, file: Uint8Array): Promise<{page: string} | 'refused' | 'later'> {
  const page = await session(origin, setup);
  if (page === 'off' || page === 'later') return page === 'off' ? 'refused' : page;
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/import?apply=1`, {method: 'POST', headers: {...HEADERS, 'content-type': 'application/octet-stream', 'x-own-page': page}, body: file, signal: AbortSignal.timeout(WAIT * 3)}).catch(() => null);
  await got?.body?.cancel();
  return later(got) ? 'later' : got!.status === 202 || got!.status === 409 ? {page} : 'refused';
}
/* How a job sent there is going: 'done', 'running', 'later' (no answer), or 'failed' (failed, broken off, or not there). One call. */
export async function sentState(origin: string, setup: Setup, page: string): Promise<'done' | 'running' | 'later' | 'failed'> {
  const got = await fetch(`${origin}/api/dashboard/jellyfin/${setup.uuid}/import`, {headers: {...HEADERS, 'x-own-page': page}, signal: AbortSignal.timeout(WAIT)}).catch(() => null);
  if (later(got)) {await got?.body?.cancel(); return 'later';}
  const status = got!.status === 200 ? ((await got!.json().catch(() => null)) as {job?: {status?: string} | null} | null)?.job?.status : await got!.body?.cancel();
  return status === 'done' || status === 'running' ? status : 'failed';
}

const through = async (bytes: Uint8Array, stream: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const where = (hub: string, person: string) => `${hub}/${person}/history`;
/* What a file holds, without the moment it was made (the only part that differs between two exports of the same history: seen, 4 Dec). */
async function hashOf(bytes: Uint8Array) {
  const head = dec.decode(bytes.subarray(0, 200)), made = /"exportedAt":"[^"]*",?/.exec(head);
  const from = made ? enc.encode(head.slice(0, made.index)).length : 0, to = made ? from + enc.encode(made[0]).length : 0, rest = new Uint8Array(bytes.length - (to - from));
  rest.set(bytes.subarray(0, from)); rest.set(bytes.subarray(to), from);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', rest)));
}
/* What the copy is now, as the write below needs it: read with the people due (copies), so it costs no query of its own there. */
export interface Had {hash: string; counts: string | null; kept: number}
const hadOf = (env: Env, hub: string, person: string) => env.DB.prepare('SELECT hash, counts, body IS NOT NULL AS kept FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<Had>();
/* The write that keeps a file asked for at `asked` as their copy; one that holds what the kept one holds only moves its date on, and so
   does one too big to keep (the copy from before stays, `big` says it). One with fewer of some kind than the copy is put together with it
   (merged), never written over it. Only for someone still here. With it, what the copy holds once written (`bytes`, `counts`: the copy
   as it was when nothing is written).
   `from` 'old': a file from a setup they were moved away from (native.ts, moveHome; verify, below), always put together with the copy
   (what their new setup gained since stays), and the copy's `hash` (of what their own setup last gave) left as it was. */
export async function keeping(env: Env, hub: string, person: string, file: Uint8Array, asked: number, had?: Had | null, from: 'theirs' | 'old' = 'theirs'): Promise<{write: D1PreparedStatement; bytes: Uint8Array; counts: Counts | null}> {
  had = had === undefined ? await hadOf(env, hub, person) : had;
  const hash = await hashOf(file), got = parsed(file), old = from === 'old';
  if (!old && had?.hash === hash && had.counts) return {write: env.DB.prepare('UPDATE server_history SET at = max(at, ?3), tried = 0 WHERE hub = ?1 AND person = ?2').bind(hub, person, asked), bytes: file, counts: countsIn(had.counts)};
  // Not a history after all: as if it had not answered.
  if (!got) return {write: env.DB.prepare(`UPDATE server_history SET ${old ? 'tried = tried' : 'tried = ?3'} WHERE hub = ?1 AND person = ?2`).bind(hub, person, asked), bytes: new Uint8Array(0), counts: countsIn(had?.counts)};
  let keep = got, counts = countsOf(got);
  const before = countsIn(had?.counts);
  if (had?.kept && (old || !(before && atLeast(counts, before)))) {
    const kept = await keptFile(env, hub, person), was = kept && parsed(kept);
    if (was && (old || !atLeast(counts, countsOf(was)))) {keep = merged(was, got); counts = countsOf(keep);}
  }
  const bytes = keep === got ? file : enc.encode(JSON.stringify(keep)), sealed = await sealBytes(env, where(hub, person), await through(bytes, new CompressionStream('gzip')));
  if (sealed.length > most(env)) return {write: env.DB.prepare(`INSERT INTO server_history (hub, person, at, big) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = ?1 AND p.id = ?2)
    ON CONFLICT (hub, person) DO UPDATE SET at = excluded.at, big = excluded.big, tried = 0`).bind(hub, person, asked, bytes.length), bytes, counts: before};
  return {write: env.DB.prepare(`INSERT INTO server_history (hub, person, at, hash, size, body, tried, counts) SELECT ?1, ?2, ?3, ?4, ?5, ?6, 0, ?7 WHERE EXISTS (SELECT 1 FROM people p WHERE p.hub = ?1 AND p.id = ?2)
    ON CONFLICT (hub, person) DO UPDATE SET at = excluded.at, hash = ${old ? 'server_history.hash' : 'excluded.hash'}, size = excluded.size, body = excluded.body, tried = 0, big = 0, counts = excluded.counts`).bind(hub, person, asked, old && had?.kept ? '' : hash, bytes.length, sealed, JSON.stringify(counts)), bytes, counts};
}
export const storing = async (env: Env, hub: string, person: string, file: Uint8Array, asked: number, had?: Had | null) => (await keeping(env, hub, person, file, asked, had)).write;
/* Their kept copy, as the file it was: null when there is none (or it is another's: it opens only for this hub and person). */
export async function keptFile(env: Env, hub: string, person: string): Promise<Uint8Array | null> {
  const row = await env.DB.prepare('SELECT body FROM server_history WHERE hub = ? AND person = ?').bind(hub, person).first<{body: ArrayBuffer | number[] | null}>();
  // (D1 hands a BLOB back as a list of numbers.)
  const raw = row?.body instanceof ArrayBuffer ? new Uint8Array(row.body) : Array.isArray(row?.body) ? Uint8Array.from(row.body) : null, opened = raw && await unsealBytes(env, where(hub, person), raw);
  return opened ? await through(opened, new DecompressionStream('gzip')).catch(() => null) : null;
}
/* The setups they were moved away from that wait for their history to be seen on the new one (left:, `hold`: native.ts, moveHome and
   leaving), oldest first; and one kept ready on another listed Home server whose history was not read when they left it (`unread`, since
   when: native.ts, setAside), as one not yet read. One query. */
type Left = {uuid: string; password: string; at: string; kind: string; since: number; next: number; tries: number; gaveUp?: number; hold?: boolean; read?: boolean};
// (As native.ts has them: it imports from here.)
const LEFT = 'left:', PLAYER = 'aiom', READY = 'aiom@', LEAVE_FOR = 30 * 86_400;
type Ready = {uuid: string; password: string; at: string; unread?: boolean; since?: number};
async function heldFor(env: Env, hub: string, person: string) {
  const rows = (await env.DB.prepare('SELECT kind, value FROM secrets WHERE hub = ? AND owner = ? AND ((kind >= ? AND kind < ?) OR (kind >= ? AND kind < ?))').bind(hub, person, LEFT, `${LEFT.slice(0, -1)};`, READY, `${READY}~`).all<{kind: string; value: string}>()).results;
  const out: {kind: string; left: Left; ready?: Ready}[] = [];
  for (const row of rows) {
    if (row.kind.startsWith(READY)) {const ready = await unseal<Ready>(env, `${hub}/${person}/${row.kind}`, row.value); if (ready?.unread && ready.uuid) out.push({kind: row.kind, left: {uuid: ready.uuid, password: ready.password, at: ready.at, kind: PLAYER, since: ready.since ?? 0, next: 0, tries: 0, hold: true}, ready}); continue;}
    const left = await unseal<Left>(env, `${hub}/${person}/${row.kind}`, row.value); if (left?.hold && left.kind === PLAYER && left.uuid) out.push({kind: row.kind, left});
  }
  return out.sort((a, b) => a.left.since - b.left.since);
}
/* What is written back for one of them: one kept ready keeps its own fields, less what made it wait (`unread`, `since`). */
const heldAs = (one: {left: Left; ready?: Ready}, left: Left) => {if (!one.ready) return left; const {unread: _, since: __, ...ready} = one.ready; return ready;};
/* A try that did not get their history there: an hour on, and after TRIES of them a rest, a day the first time, then two, four, up to a
   week, so a setup that stays short (a title the server cannot take in) is not sent the same file every hour for good. */
const later_ = (tries: number) => tries % TRIES ? RETRY : Math.min(DAY * 2 ** (tries / TRIES - 1), WEEK);
/* Their setup made again (a move, or one its server lost: native.ts, moveHome), its history not yet seen there (`owed`, since when). One
   try, seven calls at most:
   - their setup's history read (two calls);
   - a setup they were moved away from and that waits (left:, `hold`), not read since, read too (two calls), the oldest first, and put
     together with the copy (keeping, 'old'): so the copy holds whatever that one had and the copy lacked. Once read it is not read again.
   - their setup's history put into the copy (never thinner), every try.
   - verified when their setup holds at least as many of each kind as the copy, and every setup they were moved away from has been read
     (or its server has not answered for LEAVE_FOR since the switch); or, short still, once owed for LEAVE_FOR, the copy keeping the rest: the copy is made of it, those setups are let go, their thirty days
     to be removed counting from now (native.ts, leaving), and `verified` says when. One not read yet: tried again later (later_). With
     neither a copy nor a setup left behind, there is nothing to bring over.
   - short: what their setup holds is put together with the copy (never thinner), and the copy is sent there (two calls) and its job
     asked once (one call); taken in, it is checked again the next run. Otherwise tried again later (later_).
   Nothing is ever taken away from their setup: the import only adds. */
async function verify(env: Env, row: Due, origin: string, setup: Setup, spent: Spent) {
  const {hub, person} = row, asked = Date.now(), now_ = await exported(origin, setup), held = await heldFor(env, hub, person);
  const retry = (tries: number, soon?: number) => env.DB.prepare('UPDATE server_history SET tries = ?3, retry = ?4 WHERE hub = ?1 AND person = ?2').bind(hub, person, tries, asked + (soon !== undefined && tries % TRIES ? soon : later_(tries)));
  const unread = held.find(one => !one.left.read);
  let had: Had | null = row.hash === null ? null : row, counts = countsIn(had?.counts);
  if (unread) {
    const old = await exported(unread.left.at, unread.left, WAIT / 2);
    if (old instanceof Uint8Array) {
      spent.bytes += old.length;
      const kept = await keeping(env, hub, person, old, asked, had, 'old'), read = {...unread.left, read: true};
      await env.DB.batch([kept.write, await putSecret(env, hub, person, unread.kind, heldAs(unread, read))]);
      unread.left = read; counts = kept.counts; had = {hash: had?.hash ?? '', counts: counts && JSON.stringify(counts), kept: 1};
    }
  }
  if (!(now_ instanceof Uint8Array)) return void await retry((row.tries ?? 0) + 1).run();
  spent.bytes += now_.length;
  const theirs = parsed(now_);
  if (!theirs) return void await retry((row.tries ?? 0) + 1).run();
  // (A copy kept before counts were kept beside it: counted once now.)
  if (!counts && had?.kept) {const kept = await keptFile(env, hub, person), was = kept && parsed(kept); counts = was ? countsOf(was) : null;}
  // What their setup holds goes into the copy every try (never thinner), so someone waiting on an old setup still has a copy of what is
  // on the new one. A setup they left that has not been read yet (its server silent, or saying 401 or 404 for now) is waited for: it may
  // hold what the copy lacks, so nothing is let go before it is read, or until LEAVE_FOR from the switch (native.ts, as a setup left
  // behind is given up on), an hour apart, then after three tries a day's rest, and so on (later_).
  // And one owed for LEAVE_FOR (since the switch) is let be: whatever their new setup still lacks then (a title its server cannot take
  // in) stays in the copy, which is never made thinner, and nothing more is gained by holding the old setup or sending it again.
  const mine = await keeping(env, hub, person, now_, asked, had), waiting = held.some(one => !one.left.read && asked / 1000 - one.left.since < LEAVE_FOR);
  if (!counts || atLeast(countsOf(theirs), counts) || (row.owed && asked - row.owed >= LEAVE_FOR * 1000)) {
    if (waiting) return void await env.DB.batch([mine.write, retry((row.tries ?? 0) + 1)]);
    await env.DB.batch([mine.write, env.DB.prepare('UPDATE server_history SET owed = 0, tries = 0, retry = 0, verified = ?3 WHERE hub = ?1 AND person = ?2').bind(hub, person, asked),
      // (A setup left behind keeps its times in seconds: native.ts, Left.)
      ...await Promise.all(held.map(async one => {const {hold: _, ...free} = one.left, at = Math.floor(asked / 1000); return putSecret(env, hub, person, one.kind, heldAs(one, {...free, since: at, next: at}));}))]);
    return;
  }
  await mine.write.run();
  const file = await keptFile(env, hub, person), went = file ? await sent(origin, setup, file) : 'refused', state = typeof went === 'object' ? await sentState(origin, setup, went.page) : 'failed';
  // Each send is a try. Taken in: checked again the next run; still going: in ten minutes; either way, after TRIES of them a rest
  // (later_), so a setup that takes it in and stays short (a title its server cannot take) is not sent it every run for good.
  const tries = (row.tries ?? 0) + 1;
  await retry(tries, state === 'done' ? 0 : state === 'running' ? 10 * 60_000 : undefined).run();
}
type Spent = {calls: number; bytes: number};
type Due = {hub: string; person: string; value: string; data: string; tries?: number; owed?: number} & Had;
/* A step of the run (index.ts): a few people's owed copies sent again, then a few people's copies made, whoever's are due, within the run's
   share (PEOPLE, CALLS, BYTES). Answers whether it called anyone. */
export async function copies(env: Env, time = Date.now()): Promise<boolean> {
  const theirs = `JOIN hubs h ON h.id = p.hub JOIN secrets s ON s.hub = p.hub AND s.owner = p.id AND s.kind = 'aiom'`, mid = "NOT EXISTS (SELECT 1 FROM secrets n WHERE n.hub = p.hub AND n.owner = p.id AND n.kind = 'aiom-new')";
  const [owed, due] = await env.DB.batch([
    // (Not while a move of theirs is under way: it is sent with that.)
    env.DB.prepare(`SELECT p.hub, p.id AS person, s.value, h.data, c.tries, c.owed, c.hash, c.counts, c.body IS NOT NULL AS kept FROM server_history c JOIN people p ON p.hub = c.hub AND p.id = c.person ${theirs}
      WHERE c.owed > 0 AND c.retry <= ?1 AND ${mid} AND p.left_at = 0 ORDER BY c.retry LIMIT ${PEOPLE}`).bind(time),
    // Due: none yet; something of theirs changed and settled since the last; or a week since it. (Not while their server did not answer
    // lately: AGAIN.) The oldest first, so someone without one goes before a week's.
    env.DB.prepare(`SELECT p.hub, p.id AS person, s.value, h.data, c.hash, c.counts, c.body IS NOT NULL AS kept FROM people p ${theirs}
      LEFT JOIN server_history c ON c.hub = p.hub AND c.person = p.id LEFT JOIN kept_people m ON m.hub = p.hub AND m.person = p.id
      WHERE coalesce(c.owed, 0) = 0 AND coalesce(c.tried, 0) <= ?1 - ${AGAIN} AND ${mid} AND p.left_at = 0
        AND (coalesce(c.at, 0) = 0 OR c.at <= ?1 - ${WEEK} OR (m.changed > c.at AND m.changed <= ?1 - ${SETTLE}))
      ORDER BY coalesce(c.at, 0), m.changed LIMIT ${PEOPLE}`).bind(time),
  ]);
  const rows = [...owed.results, ...due.results].slice(0, PEOPLE) as Due[], spent: Spent = {calls: 0, bytes: 0};
  // Two at a time; each takes its calls from the run's share before it starts, and none starts once the share is spent.
  const done = await inTurn(rows.map(row => async () => {
    const need = row.tries !== undefined ? 7 : 2;
    if (spent.calls + need > CALLS || spent.bytes >= BYTES) return false;
    spent.calls += need;
    const setup = await unseal<Setup & {at?: string}>(env, `${row.hub}/${row.person}/aiom`, row.value);
    if (!setup?.uuid) return false;
    const origin = setup.at || hosted(env, JSON.parse(row.data) as {metaUrl?: string}).AIOM_ORIGIN!;
    if (row.tries !== undefined) {await verify(env, row, origin, setup, spent); return true;}
    const asked = Date.now(), file = await exported(origin, setup);
    if (file instanceof Uint8Array) spent.bytes += file.length;
    // No answer, or pages off there: asked again AGAIN later.
    await (file instanceof Uint8Array ? await storing(env, row.hub, row.person, file, asked, row.hash === null ? null : row) : env.DB.prepare(`INSERT INTO server_history (hub, person, tried) SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM people WHERE hub = ?1 AND id = ?2)
      ON CONFLICT (hub, person) DO UPDATE SET tried = excluded.tried`).bind(row.hub, row.person, asked)).run();
    return true;
  }), 2);
  return done.some(Boolean);
}
/* At the switch of a move or a setup made again (native.ts, moveHome): their history is owed to the new setup until it is seen there
   (verify, above), whether or not it was taken in at the switch, so the setup they leave is kept until then (native.ts, leaving). Kept by
   hub and person, with a row of its own when there is no copy yet: `switched`, when; `carried`, what the new setup took in at the switch
   ('old': the old setup's history; 'copy': the copy kept here; 'none': nothing, refused, or not done in time). Owed already: since then. */
export const switchedTo = (env: Env, hub: string, person: string, carried: 'old' | 'copy' | 'none', time = Date.now()) => switchedAll(env, hub, [person], carried, time);
/* The same for several people of one hub at once (native.ts, a switch to setups kept ready): one statement. */
export const switchedAll = (env: Env, hub: string, people: string[], carried: 'old' | 'copy' | 'none', time = Date.now()) =>
  env.DB.prepare(`INSERT INTO server_history (hub, person, owed, switched, carried, verified, tries, retry) SELECT ?1, p.id, ?3, ?3, ?4, 0, 0, 0 FROM people p WHERE p.hub = ?1 AND p.id IN (SELECT value FROM json_each(?2))
    ON CONFLICT (hub, person) DO UPDATE SET owed = CASE WHEN server_history.owed > 0 THEN server_history.owed ELSE excluded.owed END, switched = excluded.switched, carried = excluded.carried, verified = 0, tries = 0, retry = 0`).bind(hub, JSON.stringify(people), time, carried);
