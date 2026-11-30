/* Counting the Worker's own requests: so a hub's manager hears about a busy day before an allowance runs out, and so a daily limit
   set under Playback (for a person, a group or the whole hub) can hold.
   The site's allowance is whatever its plan answers in a day, every hub on this copy together, said by whoever runs it
   (DAILY_REQUESTS, util.ts; Cloudflare's Free plan: 100,000, starting again at 00:00 UTC). Unset, it is unlimited and nothing about
   requests is shown. The Worker cannot read its plan or its own count (docs/limits.md), so it keeps its own estimate:
   - Per app: one request in twenty, picked at random, adds twenty to a row for the UTC day, the hub and the app that asked
     (migrations/0042_requests.sql). The day's total for the copy is measured against the allowance.
   - Per person (migrations/0044_requests_people.sql): a request from a signed-in person's app adds to their row for the day too.
     While the limit that applies to them is small (under EXACT_UNDER) and not yet reached, every request is written, as one, so a
     limit of a few hundred holds to the request; otherwise their row is estimated with the same one in twenty. A group's or the
     hub's total is the sum of its people's rows.
   The writes go after the answer (waitUntil), and nothing about them can slow or fail one. Counts only: never what was asked for or
   anything watched. At 11% of the Free plan's allowance that is about 550 sampled writes a day, at 60% about 3,000; a small limit
   adds at most its own size a day for each person it covers. */
import type {Env} from './util';
import {TESTING, allowance} from './util';

export const WARN_FROM = 0.6, EXACT_UNDER = 2000;
/* One request in EVERY is counted, as EVERY. The test run counts every one, as one, unless a test says otherwise: x-test-every for
   how many, and x-test-toss for the coin (0 to 1; under 1/every is counted), so a test can count exactly. */
const EVERY = 20;
const every = (env: Env, request: Request) => TESTING(env) ? Number(request.headers.get('x-test-every')) || 1 : EVERY;
const toss = (env: Env, request: Request) => TESTING(env) && request.headers.has('x-test-toss') ? Number(request.headers.get('x-test-toss')) : Math.random();

/* A person's daily limit as it applies to them: the nearest level that set one (their own, else their group's, else the hub's), and
   that level's number. 0 is no limit, set on purpose (a person or group with 0 is not covered by the level above). Each level is
   measured against its own total (`used`, `pastOf`): a person's against their own requests, a group's against everyone's in the
   group, the hub's against everyone's in the hub. */
export type Scope = 'own' | 'group' | 'hub';
export interface Limit {limit: number; scope: Scope}
const number = (value: unknown) => value === null || value === undefined || value === '' ? null : Number(value) || 0;
export function limitOf(own: unknown, group: unknown, hub: unknown): Limit {
  const mine = number(own), theirs = number(group), all = number(hub);
  return mine !== null ? {limit: mine, scope: 'own'} : theirs !== null ? {limit: theirs, scope: 'group'} : {limit: all ?? 0, scope: 'hub'};
}
/* Who a request is charged to, for their limit: the hub, the person and their group, and whether it is counted exactly. */
interface Charge {hub: string; person: string; group: string; exact: boolean}
/* Who a request was for, filled in as it is answered: by front.ts (the hub, the app of the signed-in device, and the person) and
   api.ts (the hub of whoever is signed in; the app is this site). `sampled`: picked as one of the one in twenty. */
interface Slot {hub: string; app: string; sampled: boolean; weight: number; charge?: Charge}
const slots = new WeakMap<Request, Slot>();
export const counting = (request: Request) => !!slots.get(request)?.sampled;
export function countAs(request: Request, hub: string, app?: string) {
  const slot = slots.get(request); if (!slot) return;
  slot.hub = hub; if (app !== undefined) slot.app = app.slice(0, 60) || 'other';
}
/* The request is a person's: it goes on their row, every one while their limit is small and not reached (`exact`). */
export function charge(request: Request, hub: string, person: string, group: string, exact: boolean) {
  const slot = slots.get(request); if (slot) slot.charge = {hub, person, group, exact};
}
export const exact = (limit: Limit, over: boolean) => limit.limit > 0 && limit.limit < EXACT_UNDER && !over;
export const today = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
/* Every request gets a slot; whether it is one of the one in twenty is a coin toss, nothing more. `app`: what it counts as until
   told otherwise. */
export function pick(env: Env, request: Request, app: string) {
  const weight = every(env, request);
  slots.set(request, {hub: '', app, sampled: toss(env, request) * weight < 1, weight});
}

/* Today's total for a limit's scope, as this running copy knows it: read from the database at most once every TRUST ms, and added
   to as this copy counts, so requests that come one after another through one copy are held to the request. Another copy's
   count shows here within TRUST. The higher of the two is kept, so a write still on its way is never lost. */
const TRUST = 20_000, tallies = new Map<string, {day: string; count: number; read: number}>();
const scopeKey = (hub: string, scope: Scope, person: string, group: string) => scope === 'own' ? `${hub}/p/${person}` : scope === 'group' ? `${hub}/g/${group}` : `${hub}/h`;
const USED: Record<Scope, string> = {
  own: 'SELECT coalesce(sum(count), 0) AS n FROM requests_people WHERE day = ?1 AND hub = ?2 AND person = ?3',
  group: 'SELECT coalesce(sum(r.count), 0) AS n FROM requests_people r JOIN people p ON p.hub = r.hub AND p.id = r.person WHERE r.day = ?1 AND r.hub = ?2 AND p.grp = ?4',
  hub: 'SELECT coalesce(sum(count), 0) AS n FROM requests_people WHERE day = ?1 AND hub = ?2',
};
export async function used(env: Env, hub: string, person: string, group: string, scope: Scope) {
  const key = scopeKey(hub, scope, person, group), day = today(), kept = tallies.get(key), had = kept?.day === day ? kept.count : 0;
  if (kept && kept.day === day && Date.now() - kept.read < TRUST) return kept.count;
  // A read that fails holds nobody back: the count kept so far stands, and it is asked again next time.
  const read = await env.DB.prepare(USED[scope]).bind(day, hub, person, group).first<{n: number}>().catch(() => null);
  if (tallies.size > 5000) tallies.clear();
  const count = Math.max(had, read?.n ?? 0); tallies.set(key, {day, count, read: read ? Date.now() : 0}); return count;
}
/* Whether a person is past the limit that applies to them today. No limit: no, without asking anything. */
export const past = async (env: Env, hub: string, person: string, group: string, limit: Limit) => limit.limit > 0 && await used(env, hub, person, group, limit.scope) >= limit.limit;
/* What this copy knows of a person's total, without asking: for a request answered before their sign-in is looked up. */
export const known = (hub: string, person: string, group: string, scope: Scope) => {const kept = tallies.get(scopeKey(hub, scope, person, group)); return kept?.day === today() ? kept.count : 0;};
/* The tests change the database behind the Worker's back (tests/entry.ts): what this copy kept is read again. */
export const forgetTallies = () => tallies.clear();

// Days are pruned once a day by each running copy of the Worker, with the first count it makes that day (in the test run, with each).
let pruned = '';
/* The count, after the answer: one upsert for each table it goes in, and once a day the pruning. What it adds to a person's total
   is added to this copy's tallies at once, before anything is written, so the next request already sees it. */
export async function count(env: Env, request: Request) {
  const slot = slots.get(request); if (!slot) return;
  slots.delete(request);
  const to = slot.charge, add = to ? (to.exact ? 1 : slot.sampled ? slot.weight : 0) : 0;
  if (!slot.sampled && !add) return;
  const day = today(), statements: D1PreparedStatement[] = [];
  if (slot.sampled) statements.push(env.DB.prepare('INSERT INTO requests (day, hub, app, count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (day, hub, app) DO UPDATE SET count = requests.count + excluded.count').bind(day, slot.hub, slot.app, slot.weight));
  if (to && add) {
    for (const scope of ['own', 'group', 'hub'] as const) {const kept = tallies.get(scopeKey(to.hub, scope, to.person, to.group)); if (kept?.day === day) kept.count += add;}
    statements.push(env.DB.prepare('INSERT INTO requests_people (day, hub, person, count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (day, hub, person) DO UPDATE SET count = requests_people.count + excluded.count').bind(day, to.hub, to.person, add));
  }
  if (pruned !== day || TESTING(env)) {
    pruned = day; const before = today(Date.now() - 7 * 86_400_000);
    statements.push(env.DB.prepare('DELETE FROM requests WHERE day < ?').bind(before), env.DB.prepare('DELETE FROM requests_people WHERE day < ?').bind(before));
  }
  await env.DB.batch(statements);
}

/* For a hub's manager (api.ts, state): today's rows, the copy's per app and this hub's per person. */
export const busyQuery = (env: Env, hub: string) => env.DB.prepare("SELECT hub, app, count, '' AS person FROM requests WHERE day = ?1 UNION ALL SELECT hub, '', count, person FROM requests_people WHERE day = ?1 AND hub = ?2").bind(today(), hub);
export type CountRow = {hub: string; app: string; count: number; person: string};
/* A busy day, once a day passes 60% of the nearest limit that is set: the site's allowance (the copy's total) or the hub's own
   limit (its people's total). Both set: whichever is further along. `share`: of that limit, in whole percent. `of`: 'hub' for the
   hub's own. `top`: the app this hub's own requests came from most ('site' for this site's pages, '' when not known). `others`:
   the other hubs on this copy together, in whole percent of the allowance, only when measured against it and there are some.
   Nothing at all below 60%, or with no limit set. */
export function busyOf(env: Env, rows: CountRow[], hub: string, own: number) {
  const site = allowance(env), apps = rows.filter(row => !row.person), total = apps.reduce((sum, row) => sum + row.count, 0);
  const mine = rows.filter(row => row.person).reduce((sum, row) => sum + row.count, 0);
  const ofSite = site ? total / site : 0, ofHub = own > 0 ? mine / own : 0;
  if (Math.max(ofSite, ofHub) <= WARN_FROM) return null;
  const by = new Map<string, number>();
  for (const row of apps) if (row.hub === hub && row.app) by.set(row.app, (by.get(row.app) ?? 0) + row.count);
  const most = [...by].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '', top = most === 'other' ? '' : most;
  const others = apps.filter(row => row.hub && row.hub !== hub).reduce((sum, row) => sum + row.count, 0);
  return ofHub >= ofSite ? {share: Math.round(ofHub * 100), top, of: 'hub' as const}
    : {share: Math.round(ofSite * 100), top, ...(others ? {others: Math.round(others / site * 100)} : {})};
}
/* Who is past the limit that applies to them today, from the same rows: each person with their group and their limit (limitOf). */
export function pastOf(rows: CountRow[], people: {id: string; group: string; limit: Limit}[]) {
  const counts = new Map(rows.filter(row => row.person).map(row => [row.person, row.count]));
  const total = (scope: Scope, person: {id: string; group: string}) => scope === 'own' ? counts.get(person.id) ?? 0
    : people.filter(other => scope === 'hub' || other.group === person.group).reduce((sum, other) => sum + (counts.get(other.id) ?? 0), 0);
  return new Set(people.filter(person => person.limit.limit > 0 && total(person.limit.scope, person) >= person.limit.limit).map(person => person.id));
}
