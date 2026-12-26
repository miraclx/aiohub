/* Moving ids made from names to short codes, once (learned:D-PE-15). Ids identify and never describe: a person's, a circle's or a
   group's id made from the name it was added under says that name in every table, in sealed values' bindings and in what goes out to
   AIOStreams.
   Each is moved to a code (keys.ts, newKey) in a short maintenance window, by whoever runs the hub (api.ts, /api/hub/ids; run with
   scripts/move-ids.mjs). Only the Worker holds the vault key, so the move runs here: every value sealed under an old id is opened with
   the old binding and sealed again with the new one, and opened again with the new one before anything is written.

   The window (DOWN): the hub's `down` (migrations/0119), read with the hub row each request already reads. While it is on, player apps
   are answered 503 with Retry-After (front.ts), the site shows "back in a minute" (api.ts), the background work does not start (index.ts:
   its lease is not taken while any hub is down) and the minutely failover leaves the hub alone (failover.ts). It lapses DOWN_FOR after
   the last step by itself. Before the first move the work already under way is let finish (DRAIN), and the background work's lease is
   taken for the move, so no run of it is half-way through anyone.

   Each id moves in one batch, which the database runs as one transaction: every row and every reference rewritten, sealed values put
   back sealed under the new id, the move marked done, and last a check that fails the whole batch if any reference to the old id is
   left (ASSERT: the planned row inserted again, a key clash). So each one is either moved whole or untouched; a step cut short
   leaves nothing half-done, and the next step takes the same id again (id_moves.moved is 0 until its batch went through). Both kinds of
   id work during the window, so a hub with some moved and some not is a working hub.

   After it, an old id is retired and forgotten: nothing finds anyone by it, nothing says what it became, and the hub keeps none (id_moves,
   the run's plan, is emptied at the finish; the runner's report and the backup taken before the run are the record). A passkey made
   before still signs its person in: it is found by its own id, never by the handle the phone filed it under. Ids of the hub's own
   ('#hub', '#site', '#sync') are never moved; a group's '#g:<group>' moves with the group. */
import type {Env} from './util';
import {CODE_SHAPE, TESTING, newKey, now, sealBytes, unsealBytes, unb64, b64, enc, dec} from './util';
import {slug} from '../src/data';

export type Kind = 'person' | 'circle' | 'group';
/* Every statement of a move starts so: each reads its own few rows, but some by columns no index serves (a circle invite by who sent
   it, a together session by its starter), which is fine once ever and nowhere else (tests/plans.mjs, ALLOWED). */
export const ONCE = '/* idmove */ ';
/* How long the hub stays down after the last step, by itself; how long the work under way is let finish before the first move; what a
   player app or the site is told to wait before asking again (seconds). */
export const DOWN_FOR = 600, DRAIN = 75, RETRY_AFTER = 30;
/* The drain as this copy waits it: two seconds in the local test run (TESTING), so a test of it does not wait the whole of it. */
export const drainOf = (env: Env) => TESTING(env) ? 2 : DRAIN;
/* Whether a hub's `down` holds now. */
export const isDown = (down: number | null | undefined, at = now()) => (down ?? 0) > at;
/* What is answered while it does: 503 with Retry-After. `player`: a player app's answer, in the shape it reads errors in. */
export const DOWN_SAID = 'The hub is updating. Back in a minute.';
export const downAnswer = (player: boolean) => new Response(JSON.stringify(player ? {Message: DOWN_SAID} : {message: DOWN_SAID, down: true}),
  {status: 503, headers: {'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': String(RETRY_AFTER), 'x-hub-down': '1', ...(player ? {'access-control-allow-origin': '*'} : {})}});

/* ---------- the inventory ---------- */
/* Every column that holds a person's id whole, by table. Each of these tables has a `hub` column. The sealed ones (secrets.owner,
   pushes.person, server_history.person, rows_cache.person where its items are sealed) move with their values sealed again (below). */
export const PERSON_COLUMNS: [string, string][] = [
  ['people', 'id'], ['sessions', 'person'], ['devices', 'person'], ['plays', 'person'], ['quick', 'person'], ['starts', 'person'], ['rows_keys', 'person'],
  ['trakt_outbox', 'person'], ['rows_cache', 'person'], ['drift', 'person'], ['foryou', 'person'], ['sittings', 'person'], ['sync', 'person'], ['sent', 'person'],
  ['fetches', 'person'], ['favs', 'person'], ['hearts', 'person'], ['person_passkeys', 'person'], ['level', 'person'], ['requests_people', 'person'],
  ['watchlist_taps', 'person'], ['drops', 'person'], ['shared_lists', 'person'], ['subtitles', 'person'], ['kept', 'person'], ['kept_people', 'person'],
  ['server_history', 'person'], ['pick_days', 'person'], ['shown_lists', 'person'], ['shown', 'person'], ['opens', 'person'], ['credits', 'person'], ['row_days', 'person'],
  ['pushes', 'person'], ['together', 'starter'], ['together', 'lead_person'], ['together_people', 'person'],
  ['together_plays', 'person'], ['together_plays', 'lead'], ['clips', 'person'], ['years', 'person'], ['circles', 'owner'], ['circle_members', 'person'],
  ['circle_invites', 'person'], ['circle_invites', 'by'], ['circle_seen', 'person'], ['person_pins', 'person'], ['circle_managers', 'person'], ['notes_sent', 'person'],
  ['blocked', 'person'], ['versions', 'person'], ['passkey_challenges', 'owner'], ['secrets', 'owner'],
];
/* Every column that holds a circle's id whole. (secrets.owner holds it as '#circle:<id>', below.) */
export const CIRCLE_COLUMNS: [string, string][] = [
  ['circles', 'id'], ['circle_members', 'circle'], ['circle_managers', 'circle'], ['circle_invites', 'circle'], ['circle_links', 'circle'], ['circle_gates', 'circle'],
  ['circle_seen', 'circle'], ['devices', 'circle'], ['quick', 'circle'],
];
/* Every column that holds a group's id whole. (secrets.owner and rows_cache.person hold it as '#g:<id>', and hubs.data $.order lists
   it among the groups in their order, below.) */
export const GROUP_COLUMNS: [string, string][] = [['groups', 'id'], ['people', 'grp']];
const columnsOf = (kind: Kind) => kind === 'person' ? PERSON_COLUMNS : kind === 'circle' ? CIRCLE_COLUMNS : GROUP_COLUMNS;
/* How the hub's own keys name one, as an owner of secrets (and, for a group, of kept rows). */
const ownerOf = (kind: Kind, id: string) => kind === 'person' ? id : kind === 'circle' ? `#circle:${id}` : `#g:${id}`;
/* Where an id sits inside a value, moved apart (move, below): attempts.key ('mint:', 'quick:', 'circle-code:' and 'circle-pin:' brakes,
   by hub and id), answers.id (a person's kept answers start '<id>/', source.ts), ops.target ('<id>' or '<id>@<host>', native.ts),
   notes_sent.key (a notification's key, words apart: 'circle-in <circle> <person>', '<person> <need>'), together.said (its first line is
   whose play it says, together.ts), years.facts ($.together[].id, year.ts), rows_cache items of the hub's notifications kept
   ('#hub', 'needs': keys '<person> <need>', needs.ts and members.ts), secrets.owner '#circle:<id>' and '#g:<id>', rows_cache.person
   '#g:<id>' (a group's previews, native.ts) and hubs.data $.order (the groups' order). The sealed values: secrets.value
   (`${hub}/${owner}/${kind}`), pushes.value (`${hub}/${person}/push/${session}`), server_history.body (`${hub}/${person}/history`),
   rows_cache.items where sealed (`${hub}/${person}/${kind}`, front.ts: a title's streams), circles.shown (`circle-pass:${hub}/${id}`);
   a group's secrets are sealed under `${hub}/#g:<id>/${kind}`. */
export const INSIDE = ['attempts.key', 'answers.id', 'ops.target', 'notes_sent.key', 'together.said', 'years.facts', 'rows_cache.items', 'secrets.owner', 'secrets.value', 'pushes.value', 'server_history.body', 'circles.shown', 'hubs.data'];
/* Columns named as an id would be that never hold a person's, a circle's or a group's, each with what it holds. A column of such a name that none of
   these lists knows (one a later migration adds) stops the move before anything is written (schemaGaps): it is added to one of them first. */
export const NOT_THEIRS: Record<string, string> = {
  'hubs.owner': 'the manager’s account', 'sessions.account': 'the manager’s account', 'passkeys.account': 'the manager’s account',
  'shared_lists.sharer': 'a share’s own handle', 'circle_gates.ref': 'a TV’s sign-in handle', 'devices.ref': 'a device’s sign-in handle', 'pushes.ref': 'a device’s handle',
  'circles.login': 'a username', 'people.login': 'a username', 'server_people.mark': 'a stamp nobody can read back',
};
const ID_LIKE = /^(person|people|owner|circle|by|starter|lead|lead_person|sharer|member|members|manager|managers|account|target|who|grp|group|ref|mark|login)$/;
/* The schema as the database has it: each table's columns. */
export async function schemaOf(env: Env): Promise<Map<string, Set<string>>> {
  const rows = (await env.DB.prepare("SELECT m.name AS t, p.name AS c FROM sqlite_master m JOIN pragma_table_info(m.name) p WHERE m.type = 'table' AND m.name NOT LIKE '\\_cf\\_%' ESCAPE '\\' AND m.name NOT LIKE 'sqlite\\_%' ESCAPE '\\'").all<{t: string; c: string}>()).results;
  const out = new Map<string, Set<string>>(); for (const row of rows) {if (!out.has(row.t)) out.set(row.t, new Set()); out.get(row.t)!.add(row.c);} return out;
}
/* Columns named as an id would be that the inventory does not know: none, or the move stops. */
export function schemaGaps(schema: Map<string, Set<string>>): string[] {
  const known = new Set([...PERSON_COLUMNS, ...CIRCLE_COLUMNS, ...GROUP_COLUMNS].map(([t, c]) => `${t}.${c}`)), out: string[] = [];
  for (const [t, cols] of schema) for (const c of cols) if (ID_LIKE.test(c) && !known.has(`${t}.${c}`) && !INSIDE.includes(`${t}.${c}`) && !NOT_THEIRS[`${t}.${c}`]) out.push(`${t}.${c}`);
  return out.sort();
}
const present = (schema: Map<string, Set<string>>, columns: [string, string][]) => columns.filter(([t, c]) => schema.get(t)?.has(c));

/* ---------- what moves ---------- */
/* An id that says something: anything not of the code's shape, or of its shape but their name's slug (a name of six such letters).
   Never one of the hub's own ('#...'). */
const describes = (id: string, name: string) => !id.startsWith('#') && (!CODE_SHAPE.test(id) || id === slug(name));
export interface Planned {kind: Kind; old: string; new: string; moved: number; counts?: Record<string, [number, number]>}
/* The people, groups and circles to move (not yet planned), and the ones planned with their new ids and how far each got. */
export async function planOf(env: Env, hub: string) {
  const [people, circles, groups, moves] = await env.DB.batch([
    env.DB.prepare('SELECT id, name FROM people WHERE hub = ? ORDER BY created, id').bind(hub), env.DB.prepare('SELECT id, name FROM circles WHERE hub = ? ORDER BY created, id').bind(hub),
    env.DB.prepare('SELECT id, name FROM groups WHERE hub = ? ORDER BY created, id').bind(hub), env.DB.prepare('SELECT kind, old, new, moved, counts FROM id_moves WHERE hub = ? ORDER BY kind DESC, planned, old').bind(hub)]);
  const planned = (moves.results as {kind: Kind; old: string; new: string; moved: number; counts: string}[]).map(row => ({kind: row.kind, old: row.old, new: row.new, moved: row.moved, counts: JSON.parse(row.counts || '{}')}));
  const done = new Set(planned.map(row => `${row.kind}/${row.old}`)), ids = new Set(planned.map(row => row.new));
  const due = (kind: Kind, rows: unknown[]) => (rows as {id: string; name: string}[]).filter(row => describes(row.id, row.name) && !done.has(`${kind}/${row.id}`) && !ids.has(row.id)).map(row => ({kind, old: row.id, name: row.name}));
  const toMove = [...due('person', people.results), ...due('group', groups.results), ...due('circle', circles.results)];
  const taken = new Set([...(people.results as {id: string}[]), ...(circles.results as {id: string}[]), ...(groups.results as {id: string}[])].map(row => row.id));
  for (const row of planned) {taken.add(row.old); taken.add(row.new);}
  return {toMove, planned, taken};
}
/* Each id to move given its new one, kept for the run (id_moves), so a step cut short and taken again moves it to the same one. Unique in the hub
   among people, circles, groups and every id moved before, old or new. */
export async function planIds(env: Env, hub: string) {
  const {toMove, taken} = await planOf(env, hub), at = now();
  const rows = toMove.map(one => {const id = newKey(key => taken.has(key)); taken.add(id); return {...one, new: id};});
  if (rows.length) await env.DB.batch(rows.map(row => env.DB.prepare('INSERT OR IGNORE INTO id_moves (hub, kind, old, new, planned) VALUES (?, ?, ?, ?, ?)').bind(hub, row.kind, row.old, row.new, at)));
  return rows;
}

/* ---------- sealed values ---------- */
type Sealed = {text: string} | {bytes: Uint8Array};
const bytesOf = (raw: unknown): Uint8Array | null => raw instanceof ArrayBuffer ? new Uint8Array(raw) : Array.isArray(raw) ? Uint8Array.from(raw as number[]) : raw instanceof Uint8Array ? raw : null;
/* What a sealed value holds, opened with its binding: null when it does not open (sealed under another binding or key, or not sealed). */
async function opened(env: Env, where: string, value: Sealed): Promise<Uint8Array | null> {
  if ('text' in value) {if (!value.text.startsWith('v1.')) return null; try {return await unsealBytes(env, where, unb64(value.text.slice(3)));} catch {return null;}}
  return unsealBytes(env, where, value.bytes);
}
const sealedAs = async (env: Env, where: string, plain: Uint8Array, like: Sealed): Promise<Sealed> => 'text' in like ? {text: 'v1.' + b64(await sealBytes(env, where, plain))} : {bytes: await sealBytes(env, where, plain)};
const same = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, n) => byte === b[n]);
/* The value sealed again under `to`, after opening under `from`, and checked: it opens under `to` to exactly what it held. `change`: what
   it holds, changed on the way (a person's streams, below). Unreadable under `from` (`carry`): moved as it is, as unreadable as before;
   otherwise null, and the id is not moved. */
async function resealed(env: Env, from: string, to: string, value: Sealed, carry: boolean, change?: (plain: Uint8Array) => Uint8Array): Promise<{value: Sealed; carried: boolean} | null> {
  const plain = await opened(env, from, value);
  if (!plain) return carry ? {value, carried: true} : null;
  const want = change ? change(plain) : plain, next = await sealedAs(env, to, want, value), back = await opened(env, to, next);
  if (!back || !same(back, want)) throw new Error('A value sealed again did not open to what it held');
  return {value: next, carried: false};
}
/* A person's streams (streams.ts, Streamed): their stream address goes through their variant on AIOStreams, named by their id
   (`hub-c-<id>`, variantOf). Moved, it is sent through the hub's own setup until the next sync has given AIOStreams the variant under the
   new id and said so again (native.ts): so no address names a variant the server does not hold. */
const offVariant = (plain: Uint8Array) => {try {const held = JSON.parse(dec.decode(plain)) as {variant?: boolean}; if (!held?.variant) return plain; return enc.encode(JSON.stringify({...held, variant: false}));} catch {return plain;}};

/* ---------- one move ---------- */
const json = (text: string) => {try {return JSON.parse(text) as unknown;} catch {return undefined;}};
/* A notification's key with the id among its words changed (notes_sent.key, needs keys). */
const wordsMoved = (text: string, old: string, to: string) => text.split(' ').map(word => word === old ? to : word).join(' ');
/* The hub's notifications kept ('#hub' 'needs'): each key '<person> <need>' of theirs renamed, at every depth. */
function keysMoved(value: unknown, old: string, to: string): unknown {
  if (Array.isArray(value)) return value.map(item => keysMoved(item, old, to));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.startsWith(`${old} `) || key === old ? wordsMoved(key, old, to) : key, keysMoved(item, old, to)]));
}
/* SQL that is true when anything of `?2` (an old id of this kind) is left in hub `?1`: the check that fails a move's batch (ASSERT). */
function leftSql(kind: Kind, schema: Map<string, Set<string>>) {
  const whole = present(schema, columnsOf(kind)).map(([t, c]) => `EXISTS (SELECT 1 FROM ${t} WHERE hub = ?1 AND ${c} = ?2)`);
  const inside = kind === 'person' ? [
    "EXISTS (SELECT 1 FROM attempts WHERE key IN ('mint:' || ?1 || ':' || ?2, 'quick:' || ?1 || ':' || ?2, 'circle-code:' || ?1 || ':' || ?2) OR (key >= 'circle-pin:' || ?1 || ':' AND key < 'circle-pin:' || ?1 || ';' AND substr(key, -length(?2) - 1) = ':' || ?2))",
    "EXISTS (SELECT 1 FROM answers WHERE hub = ?1 AND id >= ?2 || '/' AND id < ?2 || '0')",
    "EXISTS (SELECT 1 FROM ops WHERE hub = ?1 AND (target = ?2 OR substr(target, 1, length(?2) + 1) = ?2 || '@'))",
    "EXISTS (SELECT 1 FROM notes_sent WHERE hub = ?1 AND instr(' ' || key || ' ', ' ' || ?2 || ' ') > 0)",
    "EXISTS (SELECT 1 FROM together WHERE hub = ?1 AND substr(said, 1, length(?2) + 1) = ?2 || char(10))",
    "EXISTS (SELECT 1 FROM years y, json_each(CASE WHEN json_valid(y.facts) THEN y.facts ELSE '{}' END, '$.together') j WHERE y.hub = ?1 AND json_extract(j.value, '$.id') = ?2)",
    "EXISTS (SELECT 1 FROM rows_cache r, json_tree(CASE WHEN json_valid(r.items) THEN r.items ELSE '{}' END) j WHERE r.hub = ?1 AND r.person = '#hub' AND r.kind = 'needs' AND (j.key = ?2 OR substr(j.key, 1, length(?2) + 1) = ?2 || ' '))",
  ] : kind === 'group' ? [
    "EXISTS (SELECT 1 FROM secrets WHERE hub = ?1 AND owner = '#g:' || ?2)",
    "EXISTS (SELECT 1 FROM rows_cache WHERE hub = ?1 AND person = '#g:' || ?2)",
    "EXISTS (SELECT 1 FROM hubs h, json_each(CASE WHEN json_valid(h.data) AND json_type(h.data, '$.order') = 'array' THEN json_extract(h.data, '$.order') ELSE '[]' END) j WHERE h.id = ?1 AND j.value = ?2)",
  ] : [
    "EXISTS (SELECT 1 FROM secrets WHERE hub = ?1 AND owner = '#circle:' || ?2)",
    "EXISTS (SELECT 1 FROM attempts WHERE substr(key, 1, length('circle-pin:' || ?1 || ':' || ?2 || ':')) = 'circle-pin:' || ?1 || ':' || ?2 || ':')",
    "EXISTS (SELECT 1 FROM notes_sent WHERE hub = ?1 AND instr(' ' || key || ' ', ' ' || ?2 || ' ') > 0)",
  ];
  return [...whole, ...inside].join(' OR ');
}
/* How many rows each column holds of `?2` in hub `?1`, as one JSON object (one statement, not one a table). */
const countSql = (kind: Kind, schema: Map<string, Set<string>>) => `${ONCE}SELECT json_object(${present(schema, columnsOf(kind))
  .map(([t, c]) => `'${t}.${c}', (SELECT count(*) FROM ${t} WHERE hub = ?1 AND ${c} = ?2)`).join(', ')}${kind === 'circle' ? ", 'secrets.owner', (SELECT count(*) FROM secrets WHERE hub = ?1 AND owner = '#circle:' || ?2)" : ''}${kind === 'group'
  ? ", 'secrets.owner', (SELECT count(*) FROM secrets WHERE hub = ?1 AND owner = '#g:' || ?2), 'rows_cache.person', (SELECT count(*) FROM rows_cache WHERE hub = ?1 AND person = '#g:' || ?2)" : ''}) AS n`;
/* What one move did. `stopped`: sealed values that did not open under the old id (none moved: `carry` moves them as they are). */
export interface Moved {kind: Kind; old: string; new: string; counts: Record<string, [number, number]>; resealed: number; carried: number; stopped?: string[]}
/* One person, group or circle moved, in one batch (above). `sweep`: again, after every one moved, for anything written under an old id
   meanwhile by work already under way: a row that cannot take the new id because the new one has it already is dropped (a moment of
   counts or progress), never a person, a group or a circle, and the batch is not checked (what is left is said by leftovers, below). */
export async function move(env: Env, hub: string, kind: Kind, old: string, to: string, {carry = false, sweep = false}: {carry?: boolean; sweep?: boolean} = {}, known?: Map<string, Set<string>>): Promise<Moved> {
  const schema = known ?? await schemaOf(env), person = kind === 'person', group = kind === 'group', ownerOld = ownerOf(kind, old), ownerNew = ownerOf(kind, to);
  const has = (t: string) => schema.has(t);
  const reads = await env.DB.batch([
    env.DB.prepare('/* idmove */ SELECT kind, value FROM secrets WHERE hub = ? AND owner = ?').bind(hub, ownerOld),
    person ? env.DB.prepare('/* idmove */ SELECT body FROM server_history WHERE hub = ? AND person = ? AND body IS NOT NULL').bind(hub, old) : group ? env.DB.prepare('/* idmove */ SELECT 1 WHERE 0') : env.DB.prepare('/* idmove */ SELECT shown AS body FROM circles WHERE hub = ? AND id = ? AND substr(shown, 1, 3) = \'v1.\'').bind(hub, old),
    person ? env.DB.prepare('/* idmove */ SELECT session, value FROM pushes WHERE hub = ? AND person = ?').bind(hub, old) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
    person || group ? env.DB.prepare("/* idmove */ SELECT kind, items FROM rows_cache WHERE hub = ? AND person = ? AND substr(items, 1, 3) = 'v1.'").bind(hub, ownerOld) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
    person ? env.DB.prepare('/* idmove */ SELECT id, said FROM together WHERE hub = ?1 AND substr(said, 1, length(?2) + 1) = ?2 || char(10)').bind(hub, old) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
    person ? env.DB.prepare(`/* idmove */ SELECT person, year, facts FROM years WHERE hub = ?1 AND instr(facts, '"' || ?2 || '"') > 0`).bind(hub, old) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
    has('notes_sent') && !group ? env.DB.prepare("/* idmove */ SELECT rowid AS n, key FROM notes_sent WHERE hub = ?1 AND instr(' ' || key || ' ', ' ' || ?2 || ' ') > 0").bind(hub, old) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
    person ? env.DB.prepare("/* idmove */ SELECT items FROM rows_cache WHERE hub = ?1 AND person = '#hub' AND kind = 'needs' AND instr(items, '\"' || ?2 || ' ') > 0").bind(hub, old) : env.DB.prepare('/* idmove */ SELECT 1 WHERE 0'),
  ]);
  const out: D1PreparedStatement[] = [], stopped: string[] = [];
  let resealedN = 0, carried = 0;
  const reseal = async (from: string, toWhere: string, value: Sealed, label: string, change?: (plain: Uint8Array) => Uint8Array) => {
    const got = await resealed(env, from, toWhere, value, carry, change);
    if (!got) {stopped.push(label); return null;}
    if (got.carried) carried++; else resealedN++;
    return got.value;
  };
  // Values with the id inside, rewritten first, each found by the row it is in as it is now (before its own id column moves).
  for (const row of reads[4].results as {id: string; said: string}[]) out.push(env.DB.prepare('/* idmove */ UPDATE together SET said = ?3 WHERE hub = ?1 AND id = ?2 AND said = ?4').bind(hub, row.id, [to, ...row.said.split('\n').slice(1)].join('\n'), row.said));
  for (const row of reads[5].results as {person: string; year: number; facts: string}[]) {
    const facts = json(row.facts) as {together?: {id?: string}[]} | undefined; if (!facts || !Array.isArray(facts.together) || !facts.together.some(one => one?.id === old)) continue;
    out.push(env.DB.prepare('/* idmove */ UPDATE years SET facts = ?4 WHERE hub = ?1 AND person = ?2 AND year = ?3 AND facts = ?5').bind(hub, row.person, row.year, JSON.stringify({...facts, together: facts.together.map(one => one?.id === old ? {...one, id: to} : one)}), row.facts));
  }
  for (const row of reads[6].results as {n: number; key: string}[]) out.push(env.DB.prepare('/* idmove */ UPDATE notes_sent SET key = ?3 WHERE hub = ?1 AND rowid = ?2 AND key = ?4').bind(hub, row.n, wordsMoved(row.key, old, to), row.key));
  for (const row of reads[7].results as {items: string}[]) {const items = json(row.items); if (items !== undefined) out.push(env.DB.prepare("/* idmove */ UPDATE rows_cache SET items = ?2 WHERE hub = ?1 AND person = '#hub' AND kind = 'needs' AND items = ?3").bind(hub, JSON.stringify(keysMoved(items, old, to)), row.items));}
  if (person) {
    out.push(...['mint', 'quick', 'circle-code'].map(brake => env.DB.prepare('/* idmove */ UPDATE OR REPLACE attempts SET key = ?2 WHERE key = ?1').bind(`${brake}:${hub}:${old}`, `${brake}:${hub}:${to}`)),
      env.DB.prepare("/* idmove */ UPDATE OR REPLACE attempts SET key = substr(key, 1, length(key) - length(?2)) || ?3 WHERE key >= 'circle-pin:' || ?1 || ':' AND key < 'circle-pin:' || ?1 || ';' AND substr(key, -length(?2) - 1) = ':' || ?2").bind(hub, old, to),
      env.DB.prepare("/* idmove */ UPDATE OR REPLACE answers SET id = ?3 || substr(id, length(?2) + 1) WHERE hub = ?1 AND id >= ?2 || '/' AND id < ?2 || '0'").bind(hub, old, to),
      env.DB.prepare("/* idmove */ UPDATE OR REPLACE ops SET target = ?3 || substr(target, length(?2) + 1) WHERE hub = ?1 AND (target = ?2 OR substr(target, 1, length(?2) + 1) = ?2 || '@')").bind(hub, old, to));
  } else if (group) {
    // The groups' order, with this one in its place under the new id; and the group's kept previews, as their owner key.
    out.push(env.DB.prepare("/* idmove */ UPDATE hubs SET data = json_set(data, '$.order', (SELECT json_group_array(CASE WHEN j.value = ?2 THEN ?3 ELSE j.value END) FROM json_each(hubs.data, '$.order') j)) WHERE id = ?1 AND json_valid(data) AND json_type(data, '$.order') = 'array'").bind(hub, old, to));
  } else out.push(env.DB.prepare("/* idmove */ UPDATE OR REPLACE attempts SET key = ?2 || substr(key, length(?1) + 1) WHERE substr(key, 1, length(?1)) = ?1").bind(`circle-pin:${hub}:${old}:`, `circle-pin:${hub}:${to}:`));
  // Sealed values: opened with the old binding, sealed with the new, checked.
  for (const row of reads[0].results as {kind: string; value: string}[]) {
    const value = await reseal(`${hub}/${ownerOld}/${row.kind}`, `${hub}/${ownerNew}/${row.kind}`, {text: row.value}, `secrets ${row.kind}`, person && row.kind === 'streams' ? offVariant : undefined);
    if (value) out.push(env.DB.prepare('/* idmove */ UPDATE secrets SET owner = ?3, value = ?4 WHERE hub = ?1 AND owner = ?2 AND kind = ?5').bind(hub, ownerOld, ownerNew, (value as {text: string}).text, row.kind));
  }
  for (const row of reads[1].results as {body: unknown}[]) {
    if (person) {
      const bytes = bytesOf(row.body); if (!bytes) continue;
      const value = await reseal(`${hub}/${old}/history`, `${hub}/${to}/history`, {bytes}, 'server_history');
      if (value) out.push(env.DB.prepare('/* idmove */ UPDATE server_history SET person = ?3, body = ?4 WHERE hub = ?1 AND person = ?2').bind(hub, old, to, (value as {bytes: Uint8Array}).bytes));
    } else {
      const value = await reseal(`circle-pass:${hub}/${old}`, `circle-pass:${hub}/${to}`, {text: String(row.body)}, 'circles shown');
      if (value) out.push(env.DB.prepare('/* idmove */ UPDATE circles SET id = ?3, shown = ?4 WHERE hub = ?1 AND id = ?2').bind(hub, old, to, (value as {text: string}).text));
    }
  }
  for (const row of reads[2].results as {session: string; value: string}[]) {
    const value = await reseal(`${hub}/${old}/push/${row.session}`, `${hub}/${to}/push/${row.session}`, {text: row.value}, 'pushes');
    if (value) out.push(env.DB.prepare('/* idmove */ UPDATE pushes SET person = ?3, value = ?4 WHERE hub = ?1 AND person = ?2 AND session = ?5').bind(hub, old, to, (value as {text: string}).text, row.session));
  }
  for (const row of reads[3].results as {kind: string; items: string}[]) {
    const value = await reseal(`${hub}/${ownerOld}/${row.kind}`, `${hub}/${ownerNew}/${row.kind}`, {text: row.items}, `rows_cache ${row.kind.split(':')[0]}`);
    if (value) out.push(env.DB.prepare('/* idmove */ UPDATE rows_cache SET person = ?3, items = ?4 WHERE hub = ?1 AND person = ?2 AND kind = ?5').bind(hub, ownerOld, ownerNew, (value as {text: string}).text, row.kind));
  }
  if (stopped.length) return {kind, old, new: to, counts: {}, resealed: 0, carried: 0, stopped};
  // A group's kept rows not sealed (its previews), by their owner key; a sealed one written since the read is left, and the check fails the batch.
  if (group) out.push(sweep ? env.DB.prepare("/* idmove */ UPDATE OR IGNORE rows_cache SET person = ?3 WHERE hub = ?1 AND person = ?2 AND substr(items, 1, 3) <> 'v1.'").bind(hub, ownerOld, ownerNew)
    : env.DB.prepare("/* idmove */ UPDATE rows_cache SET person = ?3 WHERE hub = ?1 AND person = ?2 AND substr(items, 1, 3) <> 'v1.'").bind(hub, ownerOld, ownerNew));
  // Every column holding the id whole. What is sealed moved above; a sealed row written since the read is left, and the check fails the batch.
  const keep: Record<string, string> = {secrets: ' AND 0', pushes: ' AND 0', server_history: ' AND body IS NULL', rows_cache: " AND substr(items, 1, 3) <> 'v1.'", circles: kind === 'circle' ? " AND substr(shown, 1, 3) <> 'v1.'" : ''};
  for (const [t, c] of present(schema, columnsOf(kind))) {
    const sealedHere = (t === 'secrets' || t === 'pushes' || t === 'server_history' || t === 'rows_cache') && person || (t === 'circles' && c === 'id');
    const extra = sealedHere ? keep[t] ?? '' : '';
    if (sweep && t !== 'people' && t !== 'circles' && t !== 'groups' && !sealedHere) out.push(env.DB.prepare(`${ONCE}UPDATE OR IGNORE ${t} SET ${c} = ?3 WHERE hub = ?1 AND ${c} = ?2`).bind(hub, old, to), env.DB.prepare(`${ONCE}DELETE FROM ${t} WHERE hub = ?1 AND ${c} = ?2`).bind(hub, old));
    else out.push(env.DB.prepare(`${ONCE}UPDATE ${t} SET ${c} = ?3 WHERE hub = ?1 AND ${c} = ?2${extra}`).bind(hub, old, to));
  }
  const count = countSql(kind, schema), before = env.DB.prepare(count).bind(hub, old), after = env.DB.prepare(count).bind(hub, to);
  const done = [before, ...out,
    // The check (ASSERT): with anything of the old id left, the planned row goes in again, and the key clash undoes the whole batch.
    ...sweep ? [] : [env.DB.prepare(`${ONCE}INSERT INTO id_moves (hub, kind, old, new, planned) SELECT hub, kind, old, new, planned FROM id_moves WHERE hub = ?1 AND kind = ?3 AND old = ?2 AND (${leftSql(kind, schema)})`).bind(hub, old, kind)],
    env.DB.prepare('/* idmove */ UPDATE id_moves SET moved = CASE WHEN moved = 0 THEN ?4 ELSE moved END WHERE hub = ?1 AND old = ?2 AND kind = ?3').bind(hub, old, kind, now()), after];
  const results = await env.DB.batch(done);
  const was = JSON.parse((results[0].results[0] as {n: string}).n) as Record<string, number>, is = JSON.parse((results[results.length - 1].results[0] as {n: string}).n) as Record<string, number>;
  const counts = Object.fromEntries(Object.keys(is).map(key => [key, [was[key] ?? 0, is[key] ?? 0] as [number, number]]).filter(([, [a, b]]) => a || b));
  if (!sweep) await env.DB.prepare('/* idmove */ UPDATE id_moves SET counts = ?4 WHERE hub = ?1 AND old = ?2 AND kind = ?3').bind(hub, old, kind, JSON.stringify(counts)).run();
  return {kind, old, new: to, counts, resealed: resealedN, carried};
}
/* Anything still under an old id in the hub, by where: none once every move and the sweep are done. One statement for every id moved. */
export async function leftovers(env: Env, hub: string, known?: Map<string, Set<string>>): Promise<{kind: Kind; old: string}[]> {
  const schema = known ?? await schemaOf(env), moves = (await env.DB.prepare('SELECT kind, old FROM id_moves WHERE hub = ? AND moved > 0').bind(hub).all<{kind: Kind; old: string}>()).results;
  if (!moves.length) return [];
  // (Five ids a statement, all in one batch: D1 takes five parts of a compound SELECT at most, and all in one would pass its 100 KB for
  // a statement's SQL.)
  const chunks = Array.from({length: Math.ceil(moves.length / 5)}, (_, n) => moves.slice(n * 5, n * 5 + 5));
  const got = await env.DB.batch(chunks.map(chunk => env.DB.prepare(chunk.map((one, n) => `${n ? '' : ONCE}SELECT ${n} AS n WHERE ${leftSql(one.kind, schema).replaceAll('?2', `?${n + 2}`)}`).join(' UNION ALL ')).bind(hub, ...chunk.map(one => one.old))));
  return got.flatMap((result, at) => (result.results as {n: number}[]).map(row => chunks[at][row.n]));
}

/* ---------- the window ---------- */
const JOB = (hub: string) => `idmove:${hub}`;
/* The hub down until DOWN_FOR from now. `fresh`: the window starts now, and the drain with it (runs, JOB: `since`). */
export const downFor = (env: Env, hub: string, fresh = false) => [env.DB.prepare('UPDATE hubs SET down = ? WHERE id = ?').bind(now() + DOWN_FOR, hub),
  ...fresh ? [env.DB.prepare("INSERT INTO runs (job, at, count, since) VALUES (?1, ?2, 0, ?2) ON CONFLICT (job) DO UPDATE SET at = excluded.at, since = excluded.since").bind(JOB(hub), now())] : []];
/* The hub up again, and the background work's lease let go if the move held it. */
export const upAgain = (env: Env, hub: string) => [env.DB.prepare('UPDATE hubs SET down = 0 WHERE id = ?').bind(hub),
  env.DB.prepare("UPDATE runs SET until = 0 WHERE job = 'cron' AND token = ?").bind(JOB(hub)), env.DB.prepare('DELETE FROM runs WHERE job = ?').bind(JOB(hub))];
/* Whether the move may begin: the drain is over and the background work's lease is the move's (taken when free, held while the hub is
   down). Seconds still to wait, 0 when it may. */
export async function ready(env: Env, hub: string): Promise<number> {
  const at = now(), [job, down] = await env.DB.batch([env.DB.prepare('SELECT since FROM runs WHERE job = ?').bind(JOB(hub)), env.DB.prepare('SELECT down FROM hubs WHERE id = ?').bind(hub)]);
  const since = (job.results[0] as {since: number | null} | undefined)?.since ?? 0, until = (down.results[0] as {down: number} | undefined)?.down ?? 0;
  if (!isDown(until, at) || !since) return -1;
  const drain = drainOf(env);
  if (at < since + drain) return since + drain - at;
  const took = await env.DB.batch([env.DB.prepare("INSERT INTO runs (job, at, count, since, until, token) VALUES ('cron', ?1, 0, NULL, ?2, ?3) ON CONFLICT (job) DO UPDATE SET until = excluded.until, token = excluded.token WHERE runs.until < ?1 OR runs.token = ?3").bind(at, until, JOB(hub)),
    env.DB.prepare("SELECT token FROM runs WHERE job = 'cron'")]);
  return (took[1].results[0] as {token: string} | undefined)?.token === JOB(hub) ? 0 : 15;
}
