/* Counting the Worker's own requests: so a hub's manager hears before its daily budget runs out (src/data.ts, hubNear), and so a daily limit
   set in Settings (for a person or a group; under General for the whole hub) can hold.
   The site's allowance is whatever its plan answers in a day, every hub on this copy together, said by whoever runs it
   (DAILY_REQUESTS, util.ts; Cloudflare's Free plan: 100,000, starting again at 00:00 UTC). Unset, nobody is limited by it (no
   budget, no limit). The Worker cannot read its plan or its own count (docs/dev/limits.md), so it keeps its own estimate:
   - Per app: one request in twenty, picked at random, adds twenty to a row for the UTC day, the hub and the app that asked
     (migrations/0042_requests.sql), and as much to that row's column for the UTC hour (migrations/0118_request_hours.sql: the day's
     shape, for Today's pace, paceOf). A request no hub is known
     for (a sign-in page before anyone signs in) goes on a row with no hub, in the copy's total only; AIOMetadata reading a
     person's rows is its hub's, under AIOMetadata (api.ts). One that comes without a sign-in (a poster) is the app's its user
     agent names, by the names of the apps signed in to that hub (devices: the one list of app names there is); one that names none
     of them (a library or a browser: okhttp, Mozilla) stays 'other'. Nothing of the user agent is kept.
   - Per person (migrations/0044_requests_people.sql): a request from a signed-in person's app adds to their row for the day too,
     which their daily limit is measured against. Every request an app makes is its person's (learned:D-CO-6): a read of the gate's
     clip by its link (clipLink), and a poster asked with a sign-in this copy does not remember, found after the answer (later).
     While that limit is small (under EXACT_UNDER) and not yet reached, every request is written, as one, so a limit of a few hundred
     holds to the request; otherwise their row is estimated with the same one in twenty.
   - Per hub (the cap, learned:D-CO-1): the hub's daily budget (budgetOf) is the most it uses in a day. Its total is the per-app rows' for the hub
     (the Today card's), so a hub's apps meet the same gate as a person past their limit once it reaches the budget plus what the manager added
     for today (Add 10% today for the hub: `extra` on the hub's own row in requests_people, person HUB, as a person's is on theirs). While the
     budget is small (under EXACT_UNDER) and not reached, a signed-in app's every request goes on it, as one (`whole`), so it holds to the
     request; above that it is the one in twenty, whose estimate is within about sqrt(19 x budget) either way (one standard deviation:
     about 3% of 20,000, 1.4% of 100,000). Counting exactly only near the cap would not narrow that: the error is in what was counted before.
     Each running copy reads the total at most every TRUST ms and adds what it counts itself, so other copies' requests reach it within that.
     Browsing still answers past it, so the count goes on past the budget by what browsing and plays under way add.
   The writes go after the answer (waitUntil), and nothing about them can slow or fail one. Counts only: never what was asked for or
   anything watched. At 11,000 requests a day that is about 550 sampled writes, at 60,000 about 3,000; a small limit
   adds at most its own size a day for each person it covers, and a small hub budget its own size for the hub. */
import type {Env} from './util';
import {TESTING, allowance, seal, unseal} from './util';

export const EXACT_UNDER = 2000;
/* One request in EVERY is counted, as EVERY. The test run counts every one, as one, unless a test says otherwise: x-test-every for
   how many, and x-test-toss for the coin (0 to 1; under 1/every is counted), so a test can count exactly. */
const EVERY = 20;
const every = (env: Env, request: Request) => TESTING(env) ? Number(request.headers.get('x-test-every')) || 1 : EVERY;
const toss = (env: Env, request: Request) => TESTING(env) && request.headers.has('x-test-toss') ? Number(request.headers.get('x-test-toss')) : Math.random();

/* A person's daily limit is a share of the hub's daily budget, in whole percent (5 to 100, in steps of 5), inherited like every other
   setting: the nearest level with a value (their own, else their group's, else the hub's) gives the share. The limit it makes is
   always measured against that person's own count for the day, so a share on a group or the hub gives each person in it that much
   and one busy person only stops themselves; shares may add up to more than 100% on purpose. 0 is no limit, set on purpose (a
   person or group with 0 is not covered by the level above). */
const number = (value: unknown) => value === null || value === undefined || value === '' ? null : Number(value) || 0;
export const shareOf = (own: unknown, group: unknown, hub: unknown) => number(own) ?? number(group) ?? number(hub) ?? 0;
/* The hub's daily budget: the site's allowance (DAILY_REQUESTS) and the budget its manager set under Hub, General, whichever is
   smaller; either one alone; 0 for none, and then no share limits anyone. */
export const budgetOf = (env: Env, own: unknown) => {
  const site = allowance(env), set = Number(own), mine = Number.isInteger(set) && set > 0 ? set : 0;
  return site && mine ? Math.min(site, mine) : site || mine;
};
/* A share of a budget as a number of requests a day: at least one, 0 (no limit) without a share or a budget. */
export const limitOf = (share: number, budget: number) => share > 0 && budget > 0 ? Math.max(1, Math.round(share * budget / 100)) : 0;
/* Who a request is charged to, for their limit: the hub and the person, and whether it is counted exactly. */
interface Charge {hub: string; person: string; exact: boolean}
/* Who a request was for, filled in as it is answered: by front.ts (the hub, the app of the signed-in device, and the person) and
   api.ts (the hub of whoever is signed in; the app is this site). `sampled`: picked as one of the one in twenty. */
interface Slot {hub: string; app: string; agent: string; sampled: boolean; weight: number; charge?: Charge; whole?: boolean; later?: () => Promise<void>}
const slots = new WeakMap<Request, Slot>();
export const counting = (request: Request) => !!slots.get(request)?.sampled;
export function countAs(request: Request, hub: string, app?: string) {
  const slot = slots.get(request); if (!slot) return;
  slot.hub = hub; if (app !== undefined) slot.app = app.slice(0, 60) || 'other';
}
/* The request is a person's: it goes on their row, every one while their limit is small and not reached (`exact`). */
export function charge(request: Request, hub: string, person: string, exact: boolean) {
  const slot = slots.get(request); if (slot) slot.charge = {hub, person, exact};
}
export const exact = (limit: number, over: boolean) => limit > 0 && limit < EXACT_UNDER && !over;
/* The request goes on its hub's total as one, whatever the coin says: the hub's budget is small and not reached (`exact`). */
export function whole(request: Request, yes: boolean) {const slot = slots.get(request); if (slot) slot.whole = yes;}
/* Who a request was for, found after it is answered (`work`, which says it with countAs, charge and whole): a request answered before its
   sign-in is looked up (front.ts: a poster), or a read of the gate's clip (clipCharge). Run before the count is written, only when nothing
   charged the request meanwhile; undefined takes it back. (learned:D-CO-6: every request an app makes counts, on whoever it was for.) */
export function later(request: Request, work: (() => Promise<void>) | undefined) {const slot = slots.get(request); if (slot) slot.later = work;}
/* The gate's clip (front.ts: gateFor, gateClip) is read by the app from a link of its own, without the sign-in: the link carries who it
   was sent to, sealed (util.ts, seal: encrypted and tied to this use, so nobody can read the hub or person in it, or make one that says
   someone else), and each read of it counts on that hub and person, under their app, as the gate's other answers do. `exactly` and
   `wholly`: whether their limit and the hub's budget were counted exactly when it was sent (exact). A link that cannot be sealed (no
   vault key) is the clip's plain one, counted as nobody's. */
const CLIP_FOR = 'clip-for';
export async function clipLink(env: Env, path: string, hub: string, person: string, app: string, exactly: boolean, wholly: boolean) {
  const sealed = await seal(env, CLIP_FOR, [hub, person, app, exactly ? 1 : 0, wholly ? 1 : 0]).catch(() => '');
  return sealed ? `${path}?for=${encodeURIComponent(sealed)}` : path;
}
export function clipCharge(env: Env, request: Request, sealed: string | null) {
  if (sealed) later(request, async () => {
    const got = await unseal<unknown[]>(env, CLIP_FOR, sealed);
    if (!Array.isArray(got) || typeof got[0] !== 'string' || typeof got[1] !== 'string' || !got[0] || !got[1]) return;
    countAs(request, got[0], typeof got[2] === 'string' ? got[2] : undefined); charge(request, got[0], got[1], got[3] === 1); whole(request, got[4] === 1);
  });
}
export const today = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);
// The days of counts kept (the last week's shape reads them all: shapeAsk); older ones go once a day (forget.ts).
export const REQUESTS_KEEP = 7;
/* Every request gets a slot; whether it is one of the one in twenty is a coin toss, nothing more. `app`: what it counts as until
   told otherwise. */
export function pick(env: Env, request: Request, app: string) {
  const weight = every(env, request);
  slots.set(request, {hub: '', app, agent: app === 'other' ? request.headers.get('user-agent') ?? '' : '', sampled: toss(env, request) * weight < 1, weight});
}

/* The app a user agent names: the longest of a hub's app names it begins with, as a word or the first of a run-on name
   ("Odin/1.2 CFNetwork/…", "OdinApp/1.0" and "Strand%20Mac/122" are Odin, Odin and Strand; "Strands/1" is not). '' for none. */
export function agentApp(agent: string, apps: string[]) {
  let name = agent; try {name = decodeURIComponent(agent);} catch {/* as it came */}
  return apps.filter(app => app.length > 1 && name.toLowerCase().startsWith(app.toLowerCase()) && !/^[a-z]/.test(name.slice(app.length))).sort((a, b) => b.length - a.length)[0] ?? '';
}

/* A person's count today, as this running copy knows it: read from the database at most once every TRUST ms, and added to as this
   copy counts, so requests that come one after another through one copy are held to the request. Another copy's count shows here
   within TRUST. The higher of the two is kept, so a write still on its way is never lost. Kept by hub and person. With it, what the
   manager added to their limit for today (`extra`: Add 10% today, api.ts), read the same way, so it reaches their apps within TRUST. */
const TRUST = 20_000, tallies = new Map<string, {day: string; count: number; extra: number; read: number}>();
const tallyKey = (hub: string, person: string) => `${hub}/${person}`;
export async function used(env: Env, hub: string, person: string): Promise<{count: number; extra: number}> {
  const key = tallyKey(hub, person), day = today(), kept = tallies.get(key), had = kept?.day === day ? kept : null;
  if (had && Date.now() - had.read < TRUST) return had;
  // A read that fails holds nobody back: the count kept so far stands, and it is asked again next time.
  const read = await env.DB.prepare('SELECT count AS n, extra FROM requests_people WHERE day = ? AND hub = ? AND person = ?').bind(day, hub, person).first<{n: number; extra: number}>().catch(() => null);
  if (tallies.size > 5000) tallies.clear();
  const now_ = {day, count: Math.max(had?.count ?? 0, read?.n ?? 0), extra: Math.max(had?.extra ?? 0, read?.extra ?? 0), read: read ? Date.now() : 0}; tallies.set(key, now_); return now_;
}
/* Whether a person is past the limit that applies to them today, with what was added to it for today. No limit: no, without asking
   anything. */
export const past = async (env: Env, hub: string, person: string, limit: number) => {if (!(limit > 0)) return false; const got = await used(env, hub, person); return got.count >= limit + got.extra;};
/* Whether this copy knows a person to be past their limit, without asking: for a request answered before their sign-in is looked up. */
export const known = (hub: string, person: string, limit: number) => {const kept = tallies.get(tallyKey(hub, person)); return limit > 0 && kept?.day === today() && kept.count >= limit + kept.extra;};
/* More for today, added by the manager (api.ts): this copy holds them to it at once. */
export const added = (hub: string, person: string, extra: number) => {const kept = tallies.get(tallyKey(hub, person)); if (kept?.day === today()) kept.extra = Math.max(kept.extra, extra);};
/* A tenth of their limit, at least one: what Add 10% today adds each time it is pressed. */
export const tenth = (limit: number) => Math.max(1, Math.round(limit / 10));
/* The hub's own row in requests_people: `extra`, what the manager added to the hub's budget for today; its `count` stays 0 (the hub's total
   is the per-app rows', requests). Never a person's id: theirs are slugs (api.ts, cleanId), as HUB_OWNER is for their kept rows. */
export const HUB = '#hub';
/* The hub's total today and what was added to its budget for today, as this running copy knows them: read at most every TRUST ms, as a
   person's is (used), and added to as this copy counts (count). */
const hubTallies = new Map<string, {day: string; count: number; extra: number; read: number}>();
export async function hubUsed(env: Env, hub: string): Promise<{count: number; extra: number}> {
  const day = today(), kept = hubTallies.get(hub), had = kept?.day === day ? kept : null;
  if (had && Date.now() - had.read < TRUST) return had;
  // A read that fails holds nobody back, as for a person.
  const read = await env.DB.prepare('SELECT (SELECT coalesce(sum(count), 0) FROM requests WHERE day = ?1 AND hub = ?2) AS n, (SELECT extra FROM requests_people WHERE day = ?1 AND hub = ?2 AND person = ?3) AS extra').bind(day, hub, HUB).first<{n: number; extra: number | null}>().catch(() => null);
  if (hubTallies.size > 500) hubTallies.clear();
  const now_ = {day, count: Math.max(had?.count ?? 0, read?.n ?? 0), extra: Math.max(had?.extra ?? 0, read?.extra ?? 0), read: read ? Date.now() : 0}; hubTallies.set(hub, now_); return now_;
}
/* Whether the hub reached its budget today (`cap`: budgetOf, 0 for none), with what was added to it for today. No budget: no. */
export const hubPast = async (env: Env, hub: string, cap: number) => {if (!(cap > 0)) return false; const got = await hubUsed(env, hub); return got.count >= cap + got.extra;};
/* Whether this copy knows the hub to be at its budget, without asking: for a request answered before its sign-in is looked up. */
export const hubKnown = (hub: string, cap: number) => {const kept = hubTallies.get(hub); return cap > 0 && kept?.day === today() && kept.count >= cap + kept.extra;};
/* More for the hub today, added by the manager (api.ts): this copy lets plays through at once. */
export const hubAdded = (hub: string, extra: number) => {const kept = hubTallies.get(hub); if (kept?.day === today()) kept.extra = Math.max(kept.extra, extra);};
/* The hub's total today and what was added for today, from the rows the manager's page reads (countsQuery): the same numbers the gate goes by. */
export function hubToday(rows: CountRow[], hub: string) {
  return {count: rows.filter(row => !row.person && row.hub === hub).reduce((sum, row) => sum + row.count, 0), extra: rows.find(row => row.person === HUB)?.extra ?? 0};
}
/* The tests change the database behind the Worker's back (tests/entry.ts): what this copy kept is read again. */
export const forgetTallies = () => {tallies.clear(); hubTallies.clear();};

/* A hub's app names (devices), kept ten minutes by each running copy, so a page of posters asks once. Read again each time in the
   test run, whose devices come and go. */
const appNames = new Map<string, {apps: string[]; at: number}>();
async function appsOf(env: Env, hub: string) {
  const kept = appNames.get(hub); if (kept && Date.now() - kept.at < 600_000 && !TESTING(env)) return kept.apps;
  const apps = (await env.DB.prepare("SELECT DISTINCT app FROM devices WHERE hub = ? AND app != ''").bind(hub).all<{app: string}>()).results.map(row => row.app);
  if (appNames.size > 500) appNames.clear(); appNames.set(hub, {apps, at: Date.now()}); return apps;
}
/* The count, after the answer: one upsert for each table it goes in (days past REQUESTS_KEEP go once a day: forget.ts). What it adds to a person's total
   is added to this copy's tallies at once, before anything is written, so the next request already sees it. */
export async function count(env: Env, request: Request) {
  const slot = slots.get(request); if (!slot) return;
  // (Who it was for, when that is found only now: later. One that fails leaves it as it was.)
  if (slot.later && !slot.charge) await slot.later().catch(() => null);
  slots.delete(request);
  const to = slot.charge, add = to ? (to.exact ? 1 : slot.sampled ? slot.weight : 0) : 0, app = slot.hub && slot.whole ? 1 : slot.sampled ? slot.weight : 0;
  if (!app && !add) return;
  const at = Date.now(), day = today(at), statements: D1PreparedStatement[] = [];
  if (app && slot.hub && slot.app === 'other' && slot.agent) slot.app = agentApp(slot.agent, await appsOf(env, slot.hub)).slice(0, 60) || 'other';
  if (app) {
    const kept = slot.hub ? hubTallies.get(slot.hub) : undefined; if (kept?.day === day) kept.count += app;
    // The UTC hour's column gets the same, in the same statement (migrations/0118_request_hours.sql: the day's shape, for Today's pace).
    const hour = HOURS[new Date(at).getUTCHours()];
    statements.push(env.DB.prepare(`INSERT INTO requests (day, hub, app, count, ${hour}) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT (day, hub, app) DO UPDATE SET count = requests.count + excluded.count, ${hour} = requests.${hour} + excluded.${hour}`).bind(day, slot.hub, slot.app, app));
  }
  if (to && add) {
    const kept = tallies.get(tallyKey(to.hub, to.person)); if (kept?.day === day) kept.count += add;
    // Their UTC hour's column too, in the same statement (migrations/0129_person_hours.sql: their pace now, for their lead: src/data.ts, leadOf).
    const hour = HOURS[new Date(at).getUTCHours()];
    statements.push(env.DB.prepare(`INSERT INTO requests_people (day, hub, person, count, ${hour}) VALUES (?1, ?2, ?3, ?4, ?4) ON CONFLICT (day, hub, person) DO UPDATE SET count = requests_people.count + excluded.count, ${hour} = requests_people.${hour} + excluded.${hour}`).bind(day, to.hub, to.person, add));
  }
  await env.DB.batch(statements);
}

/* A person's count in this UTC hour (`hn`), the one before (`hp`) and the one before that (`hq`), as columns of their row today (0 for an
   hour before the day began): their pace now, for their lead (src/data.ts, leadOf, busyOf; learned:D-CO-7). Read beside the count, in
   the statement that reads it anyway. */
export const hoursAsked = (ms = Date.now()) => {const hour = new Date(ms).getUTCHours(), col = (at: number) => at >= 0 ? HOURS[at] : '0'; return `${col(hour)} AS hn, ${col(hour - 1)} AS hp, ${col(hour - 2)} AS hq`;};
/* For a hub's manager (api.ts, state; needsNow): today's rows, this hub's per app and per person, each person's with their last hours. */
export const countsQuery = (env: Env, hub: string, ms = Date.now()) => env.DB.prepare(`SELECT hub, app, count, '' AS person, 0 AS extra, 0 AS hn, 0 AS hp, 0 AS hq FROM requests WHERE day = ?1 AND hub = ?2 UNION ALL SELECT hub, '', count, person, extra, ${hoursAsked(ms)} FROM requests_people WHERE day = ?1 AND hub = ?2`).bind(today(ms), hub);
export type CountRow = {hub: string; app: string; count: number; person: string; extra?: number; hn?: number; hp?: number; hq?: number};
/* Today on this hub so far, for the manager's Today card (Hub, Status), from the same rows: the hub's own
   requests by app (one line for each app name, however many rows it came in) and by person (only people still on the hub), each
   with its count, most first, with 'other' (an app not known) last. Estimates, as counted: one in twenty above a small limit. Each
   person's with their last three hours (`hours`: this one, the one before, the one before that), when any has some, for their lead. */
export function todayOf(rows: CountRow[], hub: string, people: Set<string>) {
  const apps = new Map<string, number>(), persons = new Map<string, number>(), extras = new Map<string, number>(), hours = new Map<string, [number, number, number]>();
  for (const row of rows) {
    if (row.person) {if (people.has(row.person)) {persons.set(row.person, (persons.get(row.person) ?? 0) + row.count); if (row.extra) extras.set(row.person, row.extra); if (row.hn || row.hp || row.hq) hours.set(row.person, [row.hn ?? 0, row.hp ?? 0, row.hq ?? 0]);}}
    else if (row.hub === hub && row.app) apps.set(row.app, (apps.get(row.app) ?? 0) + row.count);
  }
  const sorted = (map: Map<string, number>, last = '') => [...map].filter(([, count]) => count > 0).sort((a, b) => Number(a[0] === last) - Number(b[0] === last) || b[1] - a[1] || a[0].localeCompare(b[0]));
  return {apps: sorted(apps, 'other').map(([app, count]) => ({app, count})), people: sorted(persons).map(([id, count]) => ({id, count, ...(extras.get(id) ? {extra: extras.get(id)} : {}), ...(hours.has(id) ? {hours: hours.get(id)} : {})}))};
}
/* Who is past their daily limit today, from the same rows: each person with their limit (limitOf) and what was added to it today,
   against their own count. */
export function pastOf(rows: CountRow[], people: {id: string; limit: number}[]) {
  const counts = new Map(rows.filter(row => row.person).map(row => [row.person, row]));
  return new Set(people.filter(person => {const row = counts.get(person.id); return person.limit > 0 && (row?.count ?? 0) >= person.limit + (row?.extra ?? 0);}).map(person => person.id));
}

/* What a daily limit buys, in hours of watching (the Daily limit setting says it): the hub's own requests per hour of watching
   over its last seven UTC days, today's so far among them. Requests are every person's (requests_people, summed over the hub);
   watching is each sitting's time from its start to when it was last heard, less the time it sat paused (sittings: `idle`),
   counted on the UTC day it started. Only days with both count. With under three hours of watching to go on, FALLBACK_RATE. One
   statement, in the batch a page's state is read with; the same number for everyone on the hub, nothing of anyone's own. */
// A rough measurement on 30 Nov: a few hundred requests an hour of watching, all apps together (an app's reports while playing,
// and the browsing around a play). 400 is the round number from that.
export const FALLBACK_RATE = 400, ENOUGH_WATCHING = 3 * 3600;
export const rateQuery = (env: Env, hub: string, ms = Date.now()) => {
  const first = today(ms - 6 * 86_400_000), since = Date.parse(`${first}T00:00:00Z`) / 1000;
  return env.DB.prepare(`SELECT coalesce(sum(r.n), 0) AS requests, coalesce(sum(w.s), 0) AS seconds FROM (SELECT day, sum(count) AS n FROM requests_people WHERE hub = ?1 AND day >= ?2 GROUP BY day) r
    JOIN (SELECT date(started, 'unixepoch') AS day, sum(max(0, updated - started - idle)) AS s FROM sittings WHERE hub = ?1 AND updated >= ?3 AND started >= ?3 AND undone = 0 GROUP BY 1) w ON w.day = r.day`).bind(hub, first, since);
};
export const rateOf = (row: {requests?: number; seconds?: number} | undefined) => {
  const seconds = Number(row?.seconds) || 0, requests = Number(row?.requests) || 0;
  return seconds < ENOUGH_WATCHING || requests <= 0 ? FALLBACK_RATE : Math.max(1, Math.round(requests / (seconds / 3600)));
};
/* The rate as this running copy last worked it out, by hub, for RATE_KEEP: a week's average moves by little in ten minutes, and each page
   the manager opens read the week's sittings for it (about 200 rows, 444 times on 7 Dec 2026). rateAsk is the statement for a page's
   batch, or one that reads nothing while the copy has it; ratedAs the number, from either. Always read in the test run, which changes
   sittings behind the Worker's back. */
const RATE_KEEP = 600_000, rates = new Map<string, {rate: number; at: number}>();
const keptRate = (env: Env, hub: string) => {const kept = rates.get(hub); return kept && !TESTING(env) && Date.now() - kept.at < RATE_KEEP ? kept.rate : null;};
export const rateAsk = (env: Env, hub: string) => keptRate(env, hub) === null ? rateQuery(env, hub) : env.DB.prepare('SELECT 1 WHERE 0');
export function ratedAs(env: Env, hub: string, got: D1Result) {
  const kept = keptRate(env, hub); if (kept !== null) return kept;
  const rate = rateOf(got.results[0] as {requests?: number; seconds?: number} | undefined);
  if (rates.size > 500) rates.clear(); rates.set(hub, {rate, at: Date.now()}); return rate;
}

/* Today's pace, for the manager's Today card (learned:D-CO-4): where the hub's count will end the UTC day if the rest of it goes as its
   recent days went, and when that passes the day's limit (the budget and what was added today), the moment it would.
   A day is not used evenly (evenings are busy, and whose evening 00:00 UTC is depends on where the hub's people are), so a straight
   line from 00:00 UTC would say a quiet morning runs short and a busy evening runs long. The shape comes from the hub's own last seven
   UTC days before today, from the hour columns the count adds to (count; migrations/0118_request_hours.sql): each day's share of its
   use in each hour, the days averaged. A day counts only with PACE_DAY_LEAST counted in its hours, and its hours holding nearly all of
   its count (PACE_WHOLE: a day counted partly before the hours were kept would look as if nothing came before then). With fewer than
   PACE_FULL such days, each one missing counts as an even day, so a new hub starts from a straight line and moves to its own shape as
   its days come in.
   The share of a usual day done by now (doneBy: the hours before whole, the one under way by how far into it) says where today ends:
   so far / done. Nothing is said until a usual day is PACE_ENOUGH done by this time, so a handful of requests at 1 AM never reads as a
   runaway day. One statement in the page's batch, the manager's only, by hub and day (requests_hub_day); each running copy keeps the
   shape for the rest of the UTC day, as its days are over. */
export const HOURS = Array.from({length: 24}, (_, hour) => `h${hour}`);
export const PACE_DAYS = 7, PACE_FULL = 3, PACE_DAY_LEAST = 200, PACE_WHOLE = 0.9, PACE_ENOUGH = 0.2;
export type HourRow = {day: string; n: number} & Record<string, number | string>;
export const shapeQuery = (env: Env, hub: string, ms = Date.now()) => env.DB.prepare(`SELECT day, sum(count) AS n, ${HOURS.map(hour => `sum(${hour}) AS ${hour}`).join(', ')} FROM requests WHERE hub = ?1 AND day >= ?2 AND day < ?3 GROUP BY day`)
  .bind(hub, today(ms - PACE_DAYS * 86_400_000), today(ms));
/* The share of a day's use each UTC hour holds, from the hub's days (shapeQuery's rows): 24 numbers adding up to 1. */
export function shapeOf(rows: HourRow[]) {
  const days = rows.map(row => HOURS.map(hour => Number(row[hour]) || 0)).filter((hours, n) => {const sum = hours.reduce((all, one) => all + one, 0); return sum >= PACE_DAY_LEAST && sum >= PACE_WHOLE * (Number(rows[n].n) || 0);})
    .map(hours => {const sum = hours.reduce((all, one) => all + one, 0); return hours.map(one => one / sum);});
  const even = Math.max(0, PACE_FULL - days.length);
  return HOURS.map((_, hour) => (days.reduce((all, day) => all + day[hour], 0) + even / 24) / (days.length + even));
}
/* How much of a usual day is done `at` seconds into the UTC day, by that shape. */
export const doneBy = (shape: number[], at: number) => {
  const hour = Math.min(23, Math.max(0, Math.floor(at / 3600)));
  return shape.slice(0, hour).reduce((all, one) => all + one, 0) + shape[hour] * Math.min(1, (at - hour * 3600) / 3600);
};
/* Today's pace: `end`, the count the day ends at, about; `out`, the moment (unix seconds) the count would reach `limit`, when the day
   ends past it and it has not yet; null for neither. Null as a whole until enough of a usual day is done. */
export function paceOf(shape: number[], count: number, limit: number, ms = Date.now()) {
  const start = Date.parse(`${today(ms)}T00:00:00Z`), at = (ms - start) / 1000, done = doneBy(shape, at);
  if (!(count > 0) || done < PACE_ENOUGH) return null;
  const end = Math.round(count / done);
  if (!(limit > 0) || count >= limit || count / done <= limit) return {end, out: null};
  // The count reaches the limit when the share done reaches `goal`: found in the hour it falls in, as far into it as its share says.
  const goal = done * limit / count;
  for (let hour = 0, before = 0; hour < 24; before += shape[hour], hour++) {
    if (shape[hour] > 0 && before + shape[hour] >= goal) return {end, out: Math.round(start / 1000 + Math.max(at, hour * 3600 + (goal - before) / shape[hour] * 3600))};
  }
  return {end, out: null};
}
/* The shape as this running copy has it, by hub, for the UTC day it was read on: the days it is made of are over. Always read in the test
   run, which changes requests behind the Worker's back. shapeAsk is the statement for a page's batch, or one that reads nothing while the
   copy has it; shapedAs the shape, from either. */
const shapes = new Map<string, {day: string; shape: number[]}>();
const keptShape = (env: Env, hub: string) => {const kept = shapes.get(hub); return kept && !TESTING(env) && kept.day === today() ? kept.shape : null;};
export const shapeAsk = (env: Env, hub: string) => keptShape(env, hub) ? env.DB.prepare('SELECT 1 WHERE 0') : shapeQuery(env, hub);
export function shapedAs(env: Env, hub: string, got: D1Result) {
  const kept = keptShape(env, hub); if (kept) return kept;
  const shape = shapeOf(got.results as HourRow[]);
  if (shapes.size > 500) shapes.clear(); shapes.set(hub, {day: today(), shape}); return shape;
}
