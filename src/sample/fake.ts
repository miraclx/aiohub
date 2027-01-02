// The preview's pretend hub (an address ending in ?sample, or the public site's preview page: src/data.ts, SAMPLE). The site asks it instead of the network (src/live.ts), so every page is
// the real one. It is small on purpose: the answers were recorded from the local test Worker (scripts/record-sample.mjs, kept
// in recorded.json), and each change a page saves is a few lines that edit that recorded hub. Nothing is sent anywhere.
// One hub for the whole browser, kept in localStorage: a change made in one view shows in the others, until Reset.
import recorded from './recorded.json';
import real from './titles.json';
import uptime from './uptime.json';
import {COUNTRIES, circleBase, countryName, loginOf, orderPeople, resolve} from '../data';
import {AVATAR_GALLERY_URL} from '../avatars';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const fixture = recorded as Any as {stamp: string; at: number; answers: Record<string, Record<string, Any>>};
// The AIO Sleeve version this hub serves, from worker/sleeve.css (vite.config.ts), in place of the one the recording was made with.
declare const SLEEVE_VERSION: string;
const withSleeve = (hub: Any) => ({...hub, ...(hub.sleeve ? {sleeve: {...hub.sleeve, version: SLEEVE_VERSION}} : {})});
const KEY = 'aiohub-sample', copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
export const hash = (text: string) => {let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h;};
const site = () => `${location.origin}${location.pathname}${new URLSearchParams(location.search).has('sample') ? '?sample' : ''}`, people = () => Object.keys(fixture.answers).filter(id => id !== 'owner' && id !== 'fresh');

/* ---------- the one hub, as it stands in this browser ---------- */
/* `together`: the watch sessions (worker/together.ts), each with its people as asked, joined, answered or left, and whom each person last
   asked. `pushes`: each person's own notifications, by person (the manager's are the hub's `push`). */
interface Member {id: string; joined?: boolean; answered?: boolean; left?: boolean}
interface Session {id: string; starter: string; started: number; ended?: boolean; people: Member[]}
/* `circleKeys`: each circle's password, invite link and join code, made up here and kept until Rotate or New link (the recording keeps none). */
interface State {stamp: string; out: boolean; brought?: Record<string, Any>; n: number; hub: Any; answers: Record<string, Record<string, Any>>; codesLeft?: number; sleeveFollowed?: string[]; together: {sessions: Session[]; last: Record<string, string[]>}; pushes: Record<string, Any>; circleKeys?: Record<string, {password: string; token: string; code: string; expires: number}>}
const fresh = (): State => {
  const {'GET /api/state': whole, ...owner} = fixture.answers.owner, {fresh: _, ...rest} = fixture.answers;
  return {stamp: fixture.stamp, out: false, n: 0, hub: withSleeve(copy(whole.hub)), answers: copy({...rest, owner}), together: sessionsOf(), pushes: {}};
};
/* The watch sessions as the recording has them, put together from each person's own view: the one they are in, and those they are asked into. */
function sessionsOf(): State['together'] {
  const sessions = new Map<string, Session>(), last: Record<string, string[]> = {};
  const member = (session: Session, one: Member) => {const had = session.people.find(item => item.id === one.id); if (had) Object.assign(had, one); else session.people.push(one);};
  for (const [id, views] of Object.entries(fixture.answers)) {
    const together = views['GET /api/state']?.differs?.together; if (!together) continue;
    last[id] = [...together.last];
    for (const one of [...(together.now ? [together.now] : []), ...together.invites]) {
      const session = sessions.get(one.id) ?? {id: one.id, starter: one.starter, started: one.started, people: [{id: one.starter, joined: true, answered: true}]};
      sessions.set(one.id, session);
      for (const item of one.people ?? []) member(session, {id: item.id, ...(item.joined ? {joined: true, answered: true} : {})});
      if (!one.people) member(session, {id});
    }
  }
  return {sessions: [...sessions.values()], last};
}
let state: State | undefined;
function load(): State {
  try {const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null; if (kept?.stamp === fixture.stamp) return kept;} catch { /* nothing usable kept */ }
  return fresh();
}
const now = () => state ??= load();
const save = () => {try {localStorage.setItem(KEY, JSON.stringify(state));} catch { /* private mode: kept for this page only */ }};
/* Back to the hub as recorded. */
export function reset() {state = fresh(); try {localStorage.removeItem(KEY);} catch { /* nothing kept */ }}
// Another tab changed the hub: this one reads it again before its next answer.
if (typeof window !== 'undefined') window.addEventListener('storage', event => {if (event.key === KEY) state = undefined;});

/* ---------- time ---------- */
/* The recorded hub stands still: whoever was watching when it was recorded is watching now. Every time in an answer is moved on
   by how long ago the recording was made, as it is given; what is kept stays in the recording's own time. */
const YEAR = 400 * 86400, ahead = () => Math.floor(Date.now() / 1000) - fixture.at, then = () => fixture.at, DAY = /^\d{4}-\d\d-\d\d$/;
function moved(value: Any): Any {
  const by = ahead(), days = Math.floor(Date.now() / 86400e3) - Math.floor(fixture.at / 86400);
  const walk = (item: Any): Any => typeof item === 'number' ? (Math.abs(item - fixture.at) < YEAR ? item + by : Math.abs(item - fixture.at * 1000) < YEAR * 1000 ? item + by * 1000 : item)
    : typeof item === 'string' ? (DAY.test(item) ? new Date(Date.parse(item) + days * 86400e3).toISOString().slice(0, 10) : item.startsWith('{site}') ? site() + item.slice(6) : item)
    : Array.isArray(item) ? item.map(walk) : item && typeof item === 'object' ? Object.fromEntries(Object.entries(item).map(([key, inner]) => [key, walk(inner)])) : item;
  return walk(value);
}

/* ---------- pictures ---------- */
/* Real titles, real posters. The recording names pictures on the test run's stand-in servers, which no browser can reach: each row's
   are put back here from titles.json, the rows of a real Home recorded once (its catalogs, a daily row by its kind and the title it
   comes from, a kids limit's own), and a title the recording has (Activity's, the apps' rows) by its TMDB id, which its picture's id
   holds (worker/here.ts, packed). A poster is the one the apps would show: Better Posters by IMDb id, the hub's default
   (worker/native.ts, BETTER), or TMDB's own with Plain. In a row, a title shows once on a Home, as the apps' rows rarely repeat. */
type Title = [name: string, year: number, poster: string, tmdb: number, kind: 'm' | 's'];
const REAL = real as Any as {titles: Record<string, Title>; held: Record<string, {imdb: string; tmdb: number; kind: 'm' | 's'}>; rows: Record<string, string[]>; kids: Record<string, string[]>;
  picks: Record<string, string[]>; like: Record<string, string[]>; crew: Record<string, string[]>};
const ROW = 7;
const posterOf = (imdb: string, plain: boolean) => plain ? `https://image.tmdb.org/t/p/w342${REAL.titles[imdb]?.[2] ?? ''}` : `https://btttr.cc/poster/imdb/poster-default/${imdb}.jpg`;
/* The TMDB id and kind a picture's id holds: a film's, a show's, or an episode's show (worker/here.ts, packed). */
function heldOf(art: string) {
  const hex = art.replace(/-/g, ''); if (!/^a1[0-9a-f]{30}$/.test(hex)) return undefined;
  const kind = parseInt(hex[2], 16), tmdb = parseInt(hex.slice(6, 18), 16);
  return Object.values(REAL.held).find(one => one.tmdb === tmdb && one.kind === (kind === 1 ? 'm' : 's'))?.imdb;
}
/* How a level's posters look and whether a kids limit holds: the person's own setting, else their group's, else the hub's. */
function lookOf(hub: Any, who?: Any, group?: Any) {
  const set = (key: string) => who?.settings?.[key] ?? group?.settings?.[key] ?? hub.defaults?.[key];
  return {plain: set('posters') === 'plain', kids: set('limit') === 'kids'};
}
export const picture = (art: string) => {const imdb = heldOf(art); return imdb ? posterOf(imdb, lookOf(now().hub).plain) : '';};
/* The titles a daily row holds today, by its kind of pick and what it comes from (worker/foryou.ts). */
function pickOf(place: Any, kids: boolean): string[] | undefined {
  const [kind, id = ''] = String(place?.key ?? '').split(':');
  if (kind === 'because') return REAL.like[place.seed];
  if (kind === 'crew') return REAL.crew[id];
  if (kind === 'seasonal') return REAL.picks[kids ? 'seasonal-kids' : 'seasonal'];
  if (kind === 'top10') return REAL.picks[String(place.key).endsWith(':series') ? 'top10:series' : 'top10:movie'];
  if (kind === 'different') return REAL.picks[`different:${id}`] ?? REAL.picks['different:16'];
  return REAL.picks[kind === 'genres' ? 'genres:18' : kind];
}
/* A person's Recently Watched: what they played, newest first. */
const watchedBy = (id: string) => [...new Set(((fixture.answers.owner['GET /api/activity']?.sittings ?? []) as Any[]).filter(row => row.person === id).sort((a, b) => b.updated - a.updated).map(row => heldOf(row.art ?? '')).filter(Boolean))] as string[];
function posters(rows: Record<string, string[]> | undefined, home: Any[], who: Any, group: Any): Record<string, string[]> {
  const {plain, kids} = lookOf(now().hub, who, group), used = new Set<string>(), shelf = kids ? REAL.kids : REAL.rows;
  const titlesOf = (id: string) => id === 'recently-watched' && who ? watchedBy(who.id) : (who?.forYouDetail?.places?.[id] ? pickOf(who.forYouDetail.places[id], kids) : null) ?? shelf[id] ?? shelf[Object.keys(shelf)[hash(id) % Object.keys(shelf).length]];
  const take = (id: string) => {
    const all = titlesOf(id) ?? [], fresh = all.filter(imdb => !used.has(imdb)), picked = (fresh.length >= 4 || id === 'recently-watched' ? fresh : all).slice(0, ROW);
    for (const imdb of picked) used.add(imdb);
    return picked.map(imdb => posterOf(imdb, plain));
  };
  const out = Object.fromEntries(Object.keys(rows ?? {}).map(id => [id, take(id)]));
  // A row added in the preview gets pictures too, unless it is a row of folders (drawn from its own covers) or one that waits on someone's account.
  for (const row of home) if (!out[row.id] && !row.covers && !row.core && !/^(for-you-|trakt-l)/.test(row.id)) out[row.id] = take(row.id);
  return out;
}

/* ---------- answers ---------- */
class Bad extends Error {constructor(public status: number, message: string) {super(message);}}
const bad = (status: number, message: string): never => {throw new Bad(status, message);};
const WORDS = ['maple', 'river', 'copper', 'lantern', 'meadow', 'harbor', 'ember', 'willow', 'pebble', 'comet'];
const password = (seed: string) => {const h = hash(seed); return `${WORDS[h % 10]}-${WORDS[(h >>> 4) % 10]}-${WORDS[(h >>> 8) % 10]}-${10 + (h >>> 12) % 90}`;};
const linked = (hub: Any, token: unknown) => hub.people.find((item: Any) => signin(item.id, item.name).link.endsWith(`/join/${String(token)}`));
const signin = (id: string, name: string) => now().answers.owner[`GET /api/people/${id}/signin`] ??= {username: loginOf(name), password: password(`${id}${now().n++}`), link: `{site}#/join/sample-${id}`};
const newLink = (id: string, name: string) => {signin(id, name).link = `{site}#/join/sample-${id}-${now().n++}`;};
/* What a person's own view of the hub is: their manager's, less what only a manager is given (worked out from the recording). */
function mine(id: string) {
  const {hub, answers} = now(), person = hub.people.find((item: Any) => item.id === id) ?? bad(401, 'Sign in first');
  const view = (answers[id] ?? answers[people()[0]])['GET /api/state'], shown = Object.fromEntries(Object.entries(hub).filter(([key]) => !view.absent.includes(key)));
  // (Their own passkeys, added in the preview, are kept with them: `keys`.)
  const me = {...('me' in view.differs ? view.differs.me : hub.me), name: hub.me.name, theme: 'auto', accent: 'violet', ...person.look, passkeys: person.keys ?? []};
  return {role: 'person', personId: id, hub: {...shown, ...view.differs, me, groups: hub.groups.filter((group: Any) => group.id === person.groupId), people: [{...person, ...(answers[id] ? view.self : {})}],
    ...circlesFor(id), together: togetherOf(id), push: now().pushes[id]}};
}

/* ---------- profile circles ---------- */
/* The hub's circles are kept as whoever runs the hub is given them (worker/api.ts, state): every member, invitation and TV, and when each
   person was last on each TV. A person's page is given what the Worker gives them (circleDto, tvsOf): the circles they are in or manage;
   on each TV whether it is on them and when it last was, and more only where they manage the circle (who is on it, when it was used,
   which wait at the picker), with its invitations; their own PIN waits; and the invitations to them. Both keys are always set, so a
   circle gone since the recording is gone from their page too. */
const nameOf = (who: string) => {const one = now().hub.people.find((item: Any) => item.id === who); return one ? one.alias || one.name : 'Someone';};
const shownName = (who: string) => {const one = now().hub.people.find((item: Any) => item.id === who); return one ? (one.alias && one.alias !== one.name ? `${one.name} (${one.alias})` : one.name) : 'Someone';};
function circlesFor(id: string) {
  const all = (now().hub.circles ?? []) as Any[];
  const circles = all.filter(circle => circle.owner === id || circle.members.some((one: Any) => one.id === id)).map(circle => {
    const {invites, tvs, pinWaits, ...rest} = circle, manages = circle.members.some((one: Any) => one.id === id && one.manager);
    const shown = (tvs ?? []).map((tv: Any) => {
      const on = tv.on && (manages || tv.on === id) ? tv.on : undefined, last = tv.last?.[id];
      return {id: tv.id, name: tv.name, app: tv.app, ...(on ? {on} : {}), ...(on && manages ? {onName: nameOf(on)} : {}), ...(last ? {last: {[id]: last}} : {}), ...(manages && tv.seen ? {seen: tv.seen} : {}), ...(manages && tv.picker ? {picker: true} : {})};
    });
    return {...rest, mine: circle.owner === id, canManage: manages, members: circle.members.map((one: Any) => ({...one, name: nameOf(one.id)})), ...(shown.length ? {tvs: shown} : {}),
      ...(pinWaits?.[id] ? {pinWaits: {[id]: pinWaits[id]}} : {}), ...(manages ? {invites: (invites ?? []).map((one: Any) => ({...one, name: nameOf(one.person)}))} : {})};
  });
  const invited = all.flatMap(circle => (circle.invites ?? []).filter((one: Any) => one.person === id).map((one: Any) => ({id: one.id, circle: {id: circle.id, name: circle.name}, by: one.by, created: one.created})));
  return {circles: circles.length ? circles : undefined, circleInvites: invited.length ? invited : undefined};
}
/* Everyone in a circle with this person, with the circles' names: those they can always pick to watch with (worker/together.ts, pickable). */
function sharedWith(id: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const circle of (now().hub.circles ?? []) as Any[]) if (circle.members.some((one: Any) => one.id === id)) for (const one of circle.members) if (one.id !== id) out.set(one.id, [...(out.get(one.id) ?? []), circle.name]);
  return out;
}
/* A circle TV on someone, sent back to its circle's profile picker (worker/api.ts, keepCirclePicker): still signed in to the circle, with
   when it was last on them kept, and gone from their devices. */
function toPicker(tv: Any) {
  const who = tv.on; if (!who) return;
  delete tv.on; delete tv.onName; tv.picker = true; tv.last = {...tv.last, [who]: then()};
  const one = now().hub.people.find((item: Any) => item.id === who); if (one) one.devices = one.devices.filter((device: Any) => device.id !== tv.id);
}
/* Every circle TV on someone (or those of one circle), back to its picker: their Sign out everywhere, a new app password, leaving
   (learned:D-PE-11). */
const allToPicker = (who: string, circle?: string) => {for (const one of (now().hub.circles ?? []) as Any[]) if (!circle || one.id === circle) for (const tv of one.tvs ?? []) if (tv.on === who) toPicker(tv);};
/* A wait on their PIN, in one circle or all: gone with a new PIN, no PIN, or Clear it (learned:D-PE-9). */
const clearWaits = (who: string, circle?: string) => {for (const one of (now().hub.circles ?? []) as Any[]) if ((!circle || one.id === circle) && one.pinWaits) delete one.pinWaits[who];};
const sixDigits = () => String(100000 + (hash(`code${now().n++}`) % 900000));
function keysOf(id: string) {
  const keys = now().circleKeys ??= {};
  return keys[id] ??= {password: password(`circle ${id}`), token: `sample-${id}`, code: sixDigits(), expires: then() + 600};
}
const linkOf = (id: string) => {const key = keysOf(id); return {link: `{site}#/circle/${key.token}`, code: key.code, expires: key.expires};};
/* Taken off a person's own devices: a circle TV that was on them (Sign out of the circle, Rotate, a circle deleted). */
const offDevices = (tv: Any) => {if (!tv.on) return; const who = now().hub.people.find((item: Any) => item.id === tv.on); if (who) who.devices = who.devices.filter((device: Any) => device.id !== tv.id);};
/* What a circle's routes answer (worker/api.ts, circleAction), on the hub kept here. `as`: the person asking, or '' for whoever runs the hub. */
function circleReply(method: string, id: string | undefined, action: string | undefined, rest: string | undefined, body: Any, as: string): Any {
  const s = now(), hub = s.hub, all: Any[] = hub.circles ??= [];
  const member = (circle: Any, who: string) => circle.members.some((one: Any) => one.id === who);
  // Coming in under a name someone in it goes by is refused, in the Worker's words (worker/api.ts, namesFreeIn: learned:D-PE-17).
  const same = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'en', {sensitivity: 'base'}) === 0;
  const nameFree = (circle: Any, who: string) => {const taken = circle.members.find((one: Any) => one.id !== who && same(nameOf(one.id), nameOf(who))); if (taken) bad(409, `Someone in ${circle.name} is called ${nameOf(taken.id)} already. Pick another name, so the two can be told apart.`);};
  const join = (circle: Any, who: string) => {nameFree(circle, who); if (!member(circle, who)) circle.members.push({id: who, name: shownName(who), manager: false}); circle.invites = (circle.invites ?? []).filter((one: Any) => one.person !== who);};
  const drop = (circle: Any) => {for (const tv of circle.tvs ?? []) offDevices(tv); hub.circles = all.filter(one => one !== circle);};
  // Out of a circle (leaving, or taken out): their TVs there back to its picker, and when they were last on its TVs forgotten. The last
  // one out of a circle a member made takes it with them; one the hub made stays (learned:D-PE-12).
  const out = (circle: Any, who: string) => {
    const others = circle.members.filter((one: Any) => one.id !== who);
    if (!others.length && circle.owner !== '#hub') return drop(circle);
    if (circle.owner !== '#hub' && circle.members.find((one: Any) => one.id === who)?.manager && circle.members.filter((one: Any) => one.manager).length <= 1) bad(409, 'A circle needs at least one manager. Make someone else a manager first.');
    allToPicker(who, circle.id); circle.members = others; for (const tv of circle.tvs ?? []) if (tv.last) delete tv.last[who];
    clearWaits(who, circle.id);
  };
  if (!id && method === 'POST') {
    const name = String(body.name ?? '').trim() || bad(400, 'Give the circle a name');
    if (all.some(one => one.name.toLowerCase() === name.toLowerCase())) bad(409, 'There is already a circle with that name');
    let cid = ''; do cid = (hash(`${name}${s.n++}`) % 2176782336).toString(36).padStart(6, '0'); while (all.some(one => one.id === cid));
    const people = as ? [as] : ((body.members ?? []) as string[]).filter(who => hub.people.some((item: Any) => item.id === who));
    const circle = {id: cid, name, username: circleBase(name), owner: as || '#hub', created: then(), mine: !as, canManage: true, members: people.map(who => ({id: who, name: shownName(who), manager: !!as})), invites: []};
    all.push(circle);
    return {circle, username: circle.username, password: keysOf(cid).password};
  }
  // A join code typed on Connect, and a shared link opened (and joined) by someone signed in.
  if (id === 'code' && method === 'POST') {
    if (!as) bad(403, 'Join a circle on your own page, signed in as yourself.');
    const code = String(body.code ?? '').trim(), circle = all.find(one => s.circleKeys?.[one.id]?.code === code) ?? bad(404, 'That join code is wrong or has expired.'), already = member(circle, as);
    join(circle, as); return {circle: {id: circle.id, name: circle.name}, joined: true, already};
  }
  if (id === 'link' && method === 'POST') {
    const circle = all.find(one => s.circleKeys?.[one.id]?.token === String(body.token ?? '')) ?? bad(404, 'This circle link is no longer valid.');
    if (!as) bad(403, 'Join a circle on your own page, signed in as yourself.');
    const already = member(circle, as); if (action === 'join') {join(circle, as); return {circle: {id: circle.id, name: circle.name}, joined: true, already};}
    return {circle: {id: circle.id, name: circle.name}, member: already};
  }
  const circle = all.find(one => one.id === id) ?? bad(404, 'That circle is gone.'), manages = !as || circle.members.some((one: Any) => one.id === as && one.manager);
  const managing = (said: string) => {if (!manages) bad(403, `Only whoever manages this circle can ${said}.`);};
  const tv = () => (circle.tvs ?? []).find((one: Any) => one.id === rest) ?? bad(404, 'That device is signed out of this circle already.');
  switch (`${method} ${action ?? ''}${rest ? ' :id' : ''}`) {
    case 'GET credentials': if (!manages && !member(circle, as)) bad(403, 'Only people in this circle can see its app sign-in.'); return {username: circle.username, password: keysOf(circle.id).password};
    case 'GET link': managing('share this circle'); return linkOf(circle.id);
    case 'POST link': managing('share this circle'); Object.assign(keysOf(circle.id), {token: `sample-${circle.id}-${s.n++}`, code: sixDigits(), expires: then() + 600}); return linkOf(circle.id);
    case 'POST code': managing('share this circle'); Object.assign(keysOf(circle.id), {code: sixDigits(), expires: then() + 600}); return linkOf(circle.id);
    case 'POST invites': {
      managing('invite people');
      const who = hub.people.find((item: Any) => item.id === body.person && !item.left) ?? bad(404, 'That person is not in the hub.');
      if (member(circle, who.id)) bad(409, `${shownName(who.id)} is already in this circle.`);
      const invite = {id: `sample${s.n++}`, person: who.id, name: shownName(who.id), by: as ? nameOf(as) : hub.me.name, created: then()};
      circle.invites = [...(circle.invites ?? []).filter((one: Any) => one.person !== who.id), invite]; return {id: invite.id};
    }
    case 'DELETE invites :id': managing('take back an invitation'); circle.invites = (circle.invites ?? []).filter((one: Any) => one.id !== rest); return {};
    case 'POST join': if (!as || !(circle.invites ?? []).some((one: Any) => one.person === as)) bad(404, 'There is no invitation to this circle for you.'); join(circle, as); return {};
    case 'POST decline': circle.invites = (circle.invites ?? []).filter((one: Any) => one.person !== as); return {};
    case 'POST leave': if (!as || !member(circle, as)) bad(404, 'You are not in this circle.'); out(circle, as); return {};
    // Putting someone in with no say of theirs is the hub manager's alone (learned:D-PE-8).
    case 'POST members': {
      if (as) bad(403, manages ? 'Only the hub’s manager can add someone directly. Send them an invitation instead, and they’re in once they accept.' : 'Only the hub’s manager can add someone to a circle directly.');
      const who = hub.people.find((item: Any) => item.id === body.person && !item.left) ?? bad(404, 'That person is not in the hub.');
      if (member(circle, who.id)) bad(409, `${shownName(who.id)} is already in this circle.`); join(circle, who.id); return {};
    }
    case 'DELETE members :id': managing('remove someone'); if (!member(circle, rest!)) bad(404, 'They are not in this circle.'); out(circle, rest!); return {};
    case 'POST managers': {managing('make someone a manager'); const one = circle.members.find((item: Any) => item.id === body.person) ?? bad(404, 'They are not in this circle.'); one.manager = true; return {};}
    case 'DELETE managers :id': {
      managing('remove a manager'); const one = circle.members.find((item: Any) => item.id === rest && item.manager) ?? bad(404, 'They are not a manager of this circle.');
      if (circle.owner !== '#hub' && circle.members.filter((item: Any) => item.manager).length <= 1) bad(409, 'A circle needs at least one manager. Make someone else a manager first.');
      one.manager = false; return {};
    }
    case 'POST order': {managing('reorder its people'); const order = (body.members ?? []) as string[], rank = (who: string) => {const n = order.indexOf(who); return n < 0 ? order.length : n;}; circle.members.sort((a: Any, b: Any) => rank(a.id) - rank(b.id)); return {};}
    // Signed out of the circle altogether; or Switch profile from its card: back to choosing who's watching (learned:D-PE-11).
    case 'DELETE tvs :id': {managing('sign its devices out'); const one = tv(); offDevices(one); circle.tvs = circle.tvs.filter((item: Any) => item !== one); return {};}
    case 'POST picker :id': {managing('switch the profile on its devices'); const one = tv(); if (!one.on) bad(409, 'That device is at the profile picker already.'); toPicker(one); return {};}
    case 'POST rotate': managing('rotate this circle’s credentials'); for (const one of circle.tvs ?? []) offDevices(one); delete circle.tvs; keysOf(circle.id).password = password(`circle ${circle.id} ${s.n++}`); return {username: circle.username, password: keysOf(circle.id).password};
    case 'PUT ': {
      managing('rename this circle'); const name = String(body.name ?? '').trim() || bad(400, 'Give the circle a name');
      if (all.some(one => one !== circle && one.name.toLowerCase() === name.toLowerCase())) bad(409, 'There is already a circle with that name');
      circle.name = name; circle.username = circleBase(name); return {username: circle.username};
    }
    case 'DELETE ': managing('delete this circle'); drop(circle); return {};
  }
  return bad(404, 'The preview has nothing for that yet.');
}

/* Watching together as a person's page has it (worker/together.ts, shownTo): whether they let anyone in the hub find them, whom they can
   pick (everyone in a circle with them, and those who let anyone find them: worker/together.ts, pickable), whom they last asked (still to be found), the session they are in
   with who is in it and who was asked, each invite not answered yet, and no Watched with asks. */
function togetherOf(id: string) {
  const {hub, together} = now(), shared = sharedWith(id), open = (who: string) => !!hub.people.find((item: Any) => item.id === who && !item.left && (item.findable || shared.has(who)));
  const name = (who: string) => hub.people.find((item: Any) => item.id === who)?.name ?? 'Someone', running = together.sessions.filter(session => !session.ended);
  const mine = running.find(session => session.people.some(one => one.id === id && one.joined && !one.left));
  return {findable: open(id), asks: [], people: hub.people.filter((item: Any) => item.id !== id && open(item.id)).map((item: Any) => ({id: item.id, name: item.name, ...(shared.has(item.id) ? {circles: shared.get(item.id)} : {}), ...(item.joined ? {} : {guest: true})})), last: (together.last[id] ?? []).filter(open),
    ...(mine ? {now: {id: mine.id, starter: mine.starter, started: mine.started, people: mine.people.filter(one => !one.left && (one.joined || !one.answered)).map(one => ({id: one.id, name: name(one.id), ...(one.joined ? {joined: true} : {})}))}} : {}),
    invites: running.filter(session => session.people.some(one => one.id === id && !one.joined && !one.answered)).map(session => ({id: session.id, starter: session.starter, started: session.started, name: name(session.starter)}))};
}
/* A session someone is in: ended for everyone when its starter leaves, or when only the starter is left in it. */
function leaveSession(session: Session, id: string) {
  if (session.starter === id) {session.ended = true; return;}
  const one = session.people.find(item => item.id === id); if (one) one.left = true;
  if (!session.people.some(item => item.id !== session.starter && item.joined && !item.left)) session.ended = true;
}
const pretty = (text: string) => {const words = decodeURIComponent(text).replace(/[-_.]+/g, ' ').trim(); return words ? words[0].toUpperCase() + words.slice(1) : 'A list';};
/* A list found by its link: the same answer the hub gives, named after the link. */
function found(link: string) {
  const PASTE = 'Paste a link to a list on Trakt, Letterboxd, MDBList or TMDB.', n = hash(link) % 90000 + 1000, last = (pattern: RegExp) => pretty(pattern.exec(link)?.[1] ?? '');
  // The list's page, as the hub keeps it with the row (worker/api.ts, findList).
  const page = (pattern: RegExp, make: (got: RegExpExecArray) => string) => {const got = pattern.exec(link); return got ? make(got) : '';};
  if (/mdblist\.com\/lists\/[\w.-]+\/[\w.-]+/.test(link)) return {...now().answers.owner['POST /api/lists'], id: `mdblist.${n}.movie`, title: last(/lists\/[\w.-]+\/([\w.-]+)/), link: page(/mdblist\.com\/lists\/[\w.-]+\/[\w.-]+/, got => `https://${got[0]}`)};
  if (/trakt\.tv\/(users\/[\w.-]+\/lists\/[\w.-]+|lists\/\d+)/.test(link)) return {id: `trakt.list.${n}`, title: last(/lists\/([\w.-]+)/), kind: 'Movies & shows', source: 'Trakt', link: page(/trakt\.tv\/(users\/[\w.-]+\/lists\/[\w.-]+|lists\/\d+)/, got => `https://${got[0]}`)};
  if (/letterboxd\.com\/[\w.-]+\/list\/[\w.-]+/.test(link)) return {id: `letterboxd.s${n}`, title: last(/list\/([\w.-]+)/), kind: 'Movies', source: 'Letterboxd', link: page(/letterboxd\.com\/[\w.-]+\/list\/[\w.-]+/, got => `https://${got[0]}/`)};
  if (/themoviedb\.org\/list\/\d+/.test(link)) return {id: `tmdb.list.${n}`, title: 'A TMDB list', kind: 'Movies & shows', source: 'TMDB', link: page(/themoviedb\.org\/list\/(\d+)/, got => `https://www.themoviedb.org/list/${got[1]}`)};
  return bad(400, /trakt\.tv|letterboxd\.com|themoviedb\.org|mdblist\.com/.test(link) ? `That’s not a list link. ${PASTE}` : PASTE);
}
function address(body: Any) {
  const typed = String(body.address ?? '').trim() || bad(400, 'Paste the address');
  try {const url = new URL(typed); if (url.protocol !== 'https:') throw new Error(); return {address: url.href, host: url.hostname};} catch {return bad(400, 'That must be an https address.');}
}

/* Sign-ins to the site, made up: this browser (`here`, when it is theirs) and a phone used two days before the recording. */
/* What the hub sent whoever is signed in (worker/push.ts, sentOf): a few made-up ones, the manager's own or a person's, one of them that
   reached no device, so the list shows each kind of line. All on one page: the preview has no Show more. */
const sentSample = (manager: boolean) => (manager ? [
  {at: then() - 2 * 3600, title: 'Needs a Look', body: 'Theo: Reached today’s limit.', kind: 'limit'},
  {at: then() - 26 * 3600, title: 'Switched Servers', body: 'meta-two.example.com is now in use for Home: meta-one.example.com stopped answering for 4 people.', kind: 'servers'},
  {at: then() - 4 * 86400, title: 'Needs a Look', body: 'Jonah: Trakt needs them to sign in again.', kind: 'hand', missed: true},
  {at: then() - 9 * 86400, title: 'Notifications Are On', body: 'Your hub can reach you on this device.', kind: 'on'},
] : [
  {at: then() - 3 * 3600, title: 'Daily Limit', body: 'You’ve used 80% of today’s limit.', kind: 'near'},
  {at: then() - 30 * 3600, title: 'Watch Together', body: 'Jonah wants to watch together. Join?', kind: 'invite'},
  {at: then() - 3 * 86400, title: 'A Test', body: 'This is how your hub’s notifications look.', kind: 'test', missed: true},
  {at: then() - 6 * 86400, title: 'Notifications Are On', body: 'Your hub can reach you on this device.', kind: 'on'},
]);
/* Daily limits (worker/requests.ts): a person's share of the hub's budget, their own setting, else their group's, else the hub's (limitOf),
   and who is past theirs with what was added for today (pastOf), worked out again after every change the preview takes: a limit raised
   or Add 10% today, and Needs a look and People say so as the hub would. */
const dailyLimit = (hub: Any, who: Any) => {
  const share = who.settings?.dailyShare ?? hub.groups.find((group: Any) => group.id === who.groupId)?.settings?.dailyShare ?? hub.defaults?.dailyShare ?? 0;
  return share > 0 && hub.budget > 0 ? Math.max(1, Math.round(share * hub.budget / 100)) : 0;
};
function reckon(hub: Any) {
  for (const who of hub.people ?? []) {
    const limit = dailyLimit(hub, who), row = (hub.today?.people ?? []).find((item: Any) => item.id === who.id);
    if (limit > 0 && (row?.count ?? 0) >= limit + (row?.extra ?? 0)) who.over = true; else delete who.over;
  }
}
/* `push`: the notifications of whoever is signed in, the phone counted among their devices once there is one more than this browser. */
const signedIn = (here: boolean, push: Any) => [...(here ? [{id: 'sample0000000001', label: 'This browser', started: then() - 3 * 86400, used: then(), here: true, push: !!push?.here}] : []),
  {id: 'sample0000000002', label: 'Safari on iPhone', app: true, started: then() - 9 * 86400, used: then() - 2 * 86400, push: (push?.devices ?? 0) > (push?.here ? 1 : 0)}];
/* One request, answered from the hub kept here. `as`: the person whose view asked (someone signed in on their link), or ''. */
function reply(method: string, path: string, body: Any, as: string): Any {
  const s = now(), hub = s.hub, [route, query = ''] = path.split('?'), parts = route.slice(5).split('/').map(decodeURIComponent), [first, second, third, fourth] = parts, at = `${method} ${[first, third && ':id', third, fourth].filter(Boolean).join('/')}`;
  const person = () => hub.people.find((item: Any) => item.id === second) ?? bad(404, 'This person is gone');
  // Signed out (Sign out, or the hub deleted): only signing in again or making a hub is answered.
  if (first === 'open') return {...s.answers.owner['GET /api/open'], signup: true, code: false};
  // A passkey on someone's link: the pretend hub takes it as theirs, as it takes any password (join, below).
  if (first === 'passkey' && method === 'POST' && body.token !== undefined && !s.out) {const who = linked(hub, body.token); if (who?.joined) return {ok: true, who: who.id, as: who.id};}
  if (first === 'signin' || first === 'passkey') {if (method === 'POST') s.out = false; return s.answers.owner['GET /api/passkey'] ?? {challenge: 'sample', proof: 'sample'};}
  if (first === 'signup') {s.out = false; s.hub = withSleeve(copy(fixture.answers.fresh['GET /api/state'].hub)); return {};}
  if (first === 'quick') return {name: String(body.name ?? '')};
  if (s.out) bad(401, 'Sign in first');
  if (as && !hub.people.some((item: Any) => item.id === as && item.joined)) bad(401, 'Sign in first');
  // Someone's link asks for their page's password, as on a real hub, with the manager signed in beside it. The pretend hub takes
  // any password, an empty one too (as its sign-in does), so one click opens anyone's page; on a link nobody has used, that
  // click is what joins them.
  if (first === 'join') {
    const who = linked(hub, body.token);
    if (!who) return {gone: true};
    if (as === who.id) return {ok: true};
    if (body.password === undefined) return {ask: {name: who.name, username: who.name, owner: hub.me.name, joined: !!who.joined}, beside: true};
    who.joined = true; return {ok: true, who: who.id, as: who.id};
  }
  if (first === 'signout') {if (!as) s.out = true; return {};}
  if (first === 'back') return {};
  // The Picture sheet's list of avatar sources (the manifests themselves: answer, below), and a custom source's name, which the real hub
  // reads from the addon and the preview leaves to the page's own fallback.
  if (first === 'avatars' && second === 'sources') return {sources: hub.avatarSources ?? [AVATAR_GALLERY_URL]};
  if (first === 'addon-name') return {name: '', description: '', configurable: false};
  // (Its people in the hub's one order, as the Worker sends them: src/data.ts, orderPeople.)
  if (first === 'state') {orderPeople(hub); return as ? mine(as) : {role: 'owner', personId: null, hub};}
  // What each source did for the hub (worker/found.ts): the manager's Sources alone.
  if (first === 'sources') return as ? bad(403, 'Only the manager can see that.') : s.answers.owner['GET /api/sources'] ?? {counts: {}};
  if (first === 'activity') {const all = s.answers.owner['GET /api/activity']; return as ? {...all, sittings: all.sittings.filter((row: Any) => row.person === as), downloads: all.downloads.filter((row: Any) => row.person === as), last: Object.fromEntries(Object.entries(all.last ?? {}).filter(([person]) => person === as))} : all;}
  // Continue Watching, Next Up and Upcoming on a person's Home (worker/approws.ts): what they left part way in the recording's plays,
  // the episode after each one they finished, newest first, and the next season of the first two of those, out in a week and a fortnight.
  if (first === 'firstrows') {
    const id = as || new URLSearchParams(query).get('person'), plays = (s.answers.owner['GET /api/activity']?.sittings ?? []).filter((row: Any) => row.person === id).sort((a: Any, b: Any) => b.updated - a.updated);
    const which = (row: Any) => {const [, season, episode] = /^Season (\d+) · Episode (\d+)/.exec(row.detail ?? '') ?? []; return season ? {season: Number(season), episode: Number(episode)} : {};};
    const once = (list: Any[]) => list.filter((row, n) => list.findIndex(other => other.title === row.title) === n);
    const left = once(plays.filter((row: Any) => row.duration && row.position / row.duration < 0.8)), done = once(plays.filter((row: Any) => row.duration && row.position / row.duration >= 0.8 && which(row).season));
    return {signedIn: true, continueWatching: left.slice(0, 20).map((row: Any) => ({name: row.title, ...which(row), at: row.position, runTime: row.duration, art: row.art})),
      nextUp: done.filter((row: Any) => !left.some((other: Any) => other.title === row.title)).slice(0, 20).map((row: Any) => ({name: row.title, season: which(row).season, episode: which(row).episode! + 1, art: row.art})),
      upcoming: done.slice(0, 2).map((row: Any, n: number) => ({name: row.title, season: which(row).season! + 1, episode: 1, out: new Date(Date.now() + (n + 1) * 7 * 86_400_000).toISOString().slice(0, 10), art: row.art}))};
  }
  if (first === 'previews') {
    const ask = new URLSearchParams(query), id = as || ask.get('person'), group = ask.get('group'), who = hub.people.find((item: Any) => item.id === id), set = hub.groups.find((item: Any) => item.id === (group ?? who?.groupId));
    const kept = s.answers.owner[id ? `GET /api/previews?person=${id}` : group ? `GET /api/previews?group=${group}` : 'GET /api/previews'] ?? s.answers.owner['GET /api/previews'];
    return {...kept, rows: posters(kept.rows, [...hub.rows, ...(set?.rows ?? []), ...(who?.rows ?? [])], who, set)};
  }
  if (first === 'sync') return s.answers.owner['POST /api/sync'];
  // Public servers' uptime (worker/uptime.ts): made-up servers and figures (uptime.json), with no tracker to credit (the page says they're made up).
  if (first === 'uptime') {const {servers, streams} = uptime; return {servers, streams};}
  if (first === 'lists') return found(String(body.link ?? ''));
  if (first === 'circles') return circleReply(method, second, third, fourth, body, as);
  // The circles' order on People and every Connect page: whoever runs the hub's alone.
  if (first === 'circle-order' && method === 'PUT') {
    if (as) bad(403, 'Only the hub’s manager can reorder circles.');
    const order = (body.order ?? []) as string[], rank = (id: string) => {const n = order.indexOf(id); return n < 0 ? order.length : n;}; (hub.circles ?? []).sort((a: Any, b: Any) => rank(a.id) - rank(b.id)); return {};
  }
  if (first === 'people' && third) {
    const who = person(), key = `${method} /api/people/${second}/${[third, fourth].filter(Boolean).join('/')}`, kept = s.answers[second]?.[key] ?? s.answers.owner[key];
    // Where they are signed in to the site: this browser, and a phone (worker/api.ts, signinsOf). Signing one out is taken.
    if (third === 'signins') return as !== who.id ? bad(403, `Only ${who.name} can see where they are signed in.`) : method === 'GET' ? {signins: signedIn(true, s.pushes[who.id])} : {};
    if (third === 'notifications') return {devices: s.pushes[who.id]?.devices ?? 0};
    // Bring your history (worker/brought.ts): any file is taken as a short Letterboxd diary, and brought over at once. Nothing is read.
    if (third === 'import' && !fourth) {
      if (as ? as !== who.id : who.joined) bad(403, `${who.name} brings their own history, from their page.`);
      const counts = {titles: 212, viewings: 240, watchlist: 31, ratings: 148, dropped: 0}, last = s.brought?.[who.id];
      if (method === 'GET') return {can: true, ...(last ? {last} : {})};
      const asked = new URLSearchParams(query);
      if (asked.get('apply') !== '1') return {counts, here: 14, writes: 391, profiles: [{key: '', name: 'Letterboxd', me: true}], unmatched: [{name: 'Paper Kites (2021)', why: 'Not found under this name and year'}], unmatchedCount: 1, picks: []};
      (s.brought ??= {})[who.id] = {from: asked.get('from') ?? 'letterboxd', at: then() * 1000, counts};
      return {counts, here: 14, writes: 391, profiles: [], unmatched: [], unmatchedCount: 0, picks: [], job: {status: 'done', done: 391, total: 391}};
    }
    switch (at) {
      case 'GET people/:id/signin': return signin(who.id, who.name);
      case 'GET people/:id/because': return kept ?? {because: {}};
      // Their year in review (worker/year.ts): none in the preview, which has no year of plays behind it.
      case 'GET people/:id/year': return as && as !== who.id ? bad(403, 'Only they can see their year, from their own page') : {year: null, names: {}, shown: false};
      case 'GET people/:id/lists': return who.history || who.lists || who.listsKept ? kept ?? {lists: []} : {lists: []};
      case 'GET people/:id/matching': return kept ?? {earlier: 0, plays: []};
      case 'GET people/:id/matching/synced': return kept ?? {synced: []};
      // Trakt, connected through Trakt's own sign-in (pretended in `outside`, below): its rows come to Home, and sync waits to be turned on.
      case 'POST people/:id/scrobble/link': who.history = {username: String(body.username ?? ''), again: false}; who.trakt = true; who.matching = {on: false, earlier: false, passed: false, ask: as === who.id, good: 0, failing: null, why: null, waiting: null}; who.hearts ??= {on: false}; return {state: 'connected'};
      case 'DELETE people/:id/scrobble': who.history = null; who.matching = null; who.trakt = false; who.hearts = null; return {};
      case 'PUT people/:id/look': who.look = {theme: body.theme, accent: body.accent}; return {};
      // "Use the sleeve’s…" (worker/sleeveback.ts; learned:D-TV-8): theirs alone. Made up: two of AIO Sleeve's settings each person chose
      // for themselves, as the app keeps them and in the map's words (worker/sleeve-settings.json), until Apply clears them (`sleeveFollowed`); a card preview setting kept on each device.
      case 'GET people/:id/sleeve': case 'POST people/:id/sleeve': {
        if (as !== who.id) bad(403, `Only ${who.name} can see this, on their own page.`);
        const mine = (s.sleeveFollowed ??= []).includes(who.id) ? [] : [['heroMode', 'Browsing › Home › Hero', '~', 'Rotates through featured titles', 'Follows the selected card'], ['subtitleBackgroundOpacity', 'Subtitles › Background › Opacity', '60', '60%', '70%']];
        if (method === 'POST') {if (mine.length) s.sleeveFollowed.push(who.id); return {name: 'AIO Sleeve', cleared: mine.filter(([key, , was]) => (body.shown as Any)?.[key] === was).length};}
        return {name: 'AIO Sleeve', differ: mine.map(([key, label, was, yours, sleeves]) => ({key, label, yours, sleeves, was})), devices: ['Browsing › Posters and grids › Preview the card you rest on']};
      }
      // Where they watch (worker/api.ts, setCountry; learned:D-RC-3): a country, or automatic again. Theirs or the manager's; the manager's
      // alone while a content limit applies to them. Their Trending rows are named for it at once (here by the country's own name; the hub
      // names those without streaming Top 10s for the world).
      case 'PUT people/:id/country': {
        const code = body.country ? String(body.country).toUpperCase() : '';
        if (code && !COUNTRIES.some(item => item.code === code)) bad(400, 'Pick a country from the list');
        if (as && as !== who.id) bad(403, `Only ${who.name} or the manager can choose where they watch.`);
        if (as && resolve(hub, hub.groups.find((group: Any) => group.id === who.groupId), who).values.limit !== 'all') bad(403, 'The manager chooses where you watch while you have a content limit, as the ratings go by it.');
        if (code) who.country = code; else delete who.country;
        const now = code || who.countryFound; if (now) who.where = countryName(now);
        return {country: code || null};
      }
      // Add 10% today (worker/api.ts): a tenth of their daily limit more, kept on their row of today's counts, and past it no longer once
      // what they used is under the limit with it.
      case 'POST people/:id/extra': {
        if (as) bad(403, 'Only the manager can add to a daily limit.');
        const limit = dailyLimit(hub, who); if (!limit) bad(400, `No daily limit applies to ${who.name}.`);
        const people = (hub.today ??= {}).people ??= [], row = people.find((item: Any) => item.id === who.id) ?? (people.push({id: who.id, count: 0}), people[people.length - 1]);
        const added = Math.max(1, Math.round(limit / 10)); row.extra = (row.extra ?? 0) + added;
        return {added, extra: row.extra, limit, used: row.count};
      }
      case 'POST people/:id/matching': who.matching = {...who.matching, on: !!body.on, earlier: !!body.on && !!body.earlier, ask: false, good: body.on ? then() : who.matching?.good ?? 0}; if (body.earlier) s.answers[second] = {...s.answers[second], [`GET /api/people/${second}/matching`]: {earlier: 0, plays: []}}; return {};
      case 'POST people/:id/matching/later': who.matching = {...who.matching, passed: true}; return {};
      case 'POST people/:id/matching/pass': who.matching = {...who.matching, good: then()}; return {trakt: 0, home: 0, left: 0, more: false};
      // MDBList: a key saved (any text is taken), then sync as its own switch: the copying has nothing to copy here, so it switches at once.
      case 'POST people/:id/mdblist': if (body.moving) who.moving = 'mdblist'; else {who.listsKept = true; who.listsName ||= `${who.id}_lists`; who.lists = !body.keep;} return {username: who.listsName};
      case 'DELETE people/:id/mdblist': who.moving = null; who.lists = false; return {};
      case 'DELETE people/:id/mdblist/key': who.moving = null; who.lists = false; who.listsKept = false; who.listsName = ''; return {};
      case 'POST people/:id/moving': who.moving = body.to ?? null; return {};
      // (The recorded answer of a switch that went through, whoever asks and whichever way.)
      case 'POST people/:id/compare/here-mdblist': case 'POST people/:id/compare/mdblist-here': who.lists = fourth === 'here-mdblist'; who.moving = null; return {...s.answers.jonah?.['POST /api/people/jonah/compare/here-mdblist'], added: 0, left: 0, more: false, switched: true};
      case 'POST people/:id/favorites': who.hearts = {...who.hearts, on: !!body.on}; return {};
      case 'POST people/:id/favorites/later': case 'POST people/:id/favorites/add': {const added = who.hearts?.extra ?? 0; who.hearts = {on: !!who.hearts?.on}; return {added, more: false};}
      // For you: today's pick in a place swapped for another of the day's options, kept, or its title left out for good.
      case 'POST people/:id/foryou/never': who.forYouDetail.never = who.forYouDetail.never.filter((item: Any) => item.seed !== body.seed); return {};
      // Work the hub does on its next run (their lists looked at again): taken, with nothing to show for it here.
      case 'POST people/:id/shelf': return {};
      // A TV approved by its code: it shows under Signed in, as a TV app would.
      // Through a circle, the TV is one of the circle's, on them (worker/api.ts, the person's `quick` with the circle).
      case 'POST people/:id/quick': {
        const circle = body.circle ? (hub.circles ?? []).find((one: Any) => one.id === body.circle) ?? bad(404, 'That circle is gone.') : null, tv = {id: `tv${s.n++}`, app: 'Strand', name: 'TV', seen: 'Now', used: then(), place: who.devices[0]?.place ?? null, net: who.devices[0]?.net ?? null};
        if (circle) {if (!circle.members.some((one: Any) => one.id === who.id)) bad(404, 'That profile is not in that circle.'); circle.tvs = [{id: tv.id, name: tv.name, app: tv.app, on: who.id, onName: nameOf(who.id), seen: then()}, ...(circle.tvs ?? [])];}
        who.devices.unshift({...tv, ...(circle ? {circle: circle.id} : {})}); return {};
      }
      case 'POST people/:id/rotate': allToPicker(who.id); who.devices = []; signin(who.id, who.name).password = password(`${who.id}${s.n++}`); return {};
      // Their profile PIN: set or changed (4 or more digits), or taken off. Only whether one is set is kept, as the hub tells anyone.
      case 'PUT people/:id/pin': if (!/^\d{4,32}$/.test(String(body.pin ?? ''))) bad(400, 'A PIN is 4 or more digits.'); who.pin = true; clearWaits(who.id); return {};
      case 'DELETE people/:id/pin': who.pin = false; clearWaits(who.id); return {};
      // Leaving, from their own page, signs their apps out as a new app password does; only their manager brings them back.
      case 'POST people/:id/leave': if (as !== who.id) return bad(403, `Only ${who.name} can leave the hub, from their own page.`); allToPicker(who.id); who.left = then(); who.devices = []; signin(who.id, who.name).password = password(`${who.id}${s.n++}`); return {};
      case 'POST people/:id/back': if (as) return bad(403, 'Only the manager can bring someone back.'); delete who.left; return {};
      // Their manager lets them choose a new password, through a new link: until they do, they count as not joined, as on the hub.
      case 'POST people/:id/reset': who.joined = false; who.passkeys = 0; who.keys = []; newLink(who.id, who.name); return {};
      // New link: the old one opens nothing from now on (`linked` finds nobody by it).
      case 'POST people/:id/invite': newLink(who.id, who.name); return {};
      case 'POST people/:id/password': return {};
    }
    // A person's passkeys are theirs to change, signed in as themselves (worker/api.ts): listed as if this device had made one.
    if (third === 'passkeys') {
      if (as !== who.id) return bad(403, `Only ${who.name} can change their passkeys.`);
      if (method === 'POST' && fourth === 'options') return {challenge: 'sample', proof: 'sample', user: 'sample', name: who.name, exclude: []};
      if (method === 'POST') who.keys = [...(who.keys ?? []), {id: `sample${s.n++}`, name: String(body.name ?? 'This device'), added: new Date(then() * 1000).toISOString().slice(0, 10)}];
      else if (method === 'DELETE') who.keys = (who.keys ?? []).filter((key: Any) => key.id !== fourth);
      who.passkeys = who.keys.length; return {};
    }
    if (third === 'foryou' && method === 'POST' && fourth) {
      const detail = who.forYouDetail ?? bad(409, 'Nothing is picked for this row yet.'), held = detail.places[fourth] ?? bad(400, 'That row is not valid');
      const put = (pick: Any) => {detail.options = [...detail.options.filter((item: Any) => item.key !== pick.key), held]; detail.places[fourth] = pick; who.forYou[fourth] = pick.name; who.forYouKinds[fourth] = pick.kind;};
      if (body.keep !== undefined) held.keep = !!body.keep;
      else if (body.use !== undefined) put(detail.options.find((item: Any) => item.key === body.use) ?? bad(409, 'That option is no longer there.'));
      else if (body.never) {if (held.seed) detail.never.push({seed: held.seed, title: held.why?.title ?? held.name}); const next = detail.options.find((item: Any) => item.seed !== held.seed); if (next) {put(next); detail.options = detail.options.filter((item: Any) => item.key !== held.key);}}
      return {};
    }
    // A wait on their PIN in a circle, cleared: by them, or by whoever runs the hub (learned:D-PE-9).
    if (third === 'pin-tries' && fourth && method === 'DELETE') {if (as && as !== who.id) bad(403, `Only ${who.name} or the hub’s manager can clear that.`); clearWaits(who.id, fourth); return {};}
    if (third === 'devices' && fourth) {
      if (method === 'PUT') {who.devices.find((item: Any) => item.id === fourth).name = String(body.name ?? '').trim() || bad(400, 'Give it a name'); return {};}
      // A circle TV on them goes back to its circle's profile picker, still signed in to the circle (learned:D-PE-11).
      const tv = (hub.circles ?? []).flatMap((one: Any) => one.tvs ?? []).find((one: Any) => one.id === fourth && one.on === who.id);
      if (method === 'DELETE' && tv) {toPicker(tv); return {};}
      if (method === 'DELETE') {who.devices = who.devices.filter((item: Any) => item.id !== fourth); return {};}
    }
  }
  // The saves the site sends after any change on screen (src/live.ts, changes): one each for the hub, a group, a person, the account.
  if (first === 'people' && second && method === 'PUT') {
    const {v: _, ...sent} = body, at = hub.people.findIndex((item: Any) => item.id === second);
    // (A new name makes a new login, as the hub makes it: worker/api.ts, savePerson.)
    if (at >= 0) {if (typeof sent.name === 'string' && sent.name !== hub.people[at].name) signin(second, sent.name).username = loginOf(sent.name); Object.assign(hub.people[at], sent, {v: (hub.people[at].v ?? 0) + 1}); return {v: hub.people[at].v};}
    // Someone new: as the hub makes them, not joined yet and with sign-in details of their own.
    hub.people.push({ready: true, history: null, listsName: '', moving: null, listsKept: false, played: false, matching: null, hearts: null, id: second, joined: false, paused: false, password: '', devices: [], ...sent, v: 1});
    signin(second, String(sent.name)); return {v: 1};
  }
  // Removed from the hub: out of their circles and their invitations, their circle TVs back to the picker (worker/api.ts, forgetCircles,
  // simply: a circle left with nobody in it goes, unless the hub made it).
  if (first === 'people' && second && method === 'DELETE') {
    allToPicker(second);
    hub.circles = (hub.circles ?? []).map((one: Any) => ({...one, members: one.members.filter((item: Any) => item.id !== second), invites: (one.invites ?? []).filter((item: Any) => item.person !== second)})).filter((one: Any) => one.members.length || one.owner === '#hub');
    hub.people = hub.people.filter((item: Any) => item.id !== second); delete s.answers.owner[`GET /api/people/${second}/signin`]; return {};}
  if (first === 'groups' && second && method === 'PUT') {
    const {v: _, ...sent} = body, group = hub.groups.find((item: Any) => item.id === second);
    if (group) {Object.assign(group, sent, {v: (group.v ?? 0) + 1}); return {v: group.v};}
    hub.groups.push({id: second, ...sent, v: 1}); return {v: 1};
  }
  if (first === 'groups' && second && method === 'DELETE') {hub.groups = hub.groups.filter((item: Any) => item.id !== second); return {};}
  const bump = () => ({v: hub.v = (hub.v ?? 0) + 1});
  switch (`${method} ${parts.join('/')}`) {
    case 'PUT hub': {const {order = [], v: _, ...sent} = body, rank = (id: string) => {const n = order.indexOf(id); return n < 0 ? order.length : n;}; Object.assign(hub, sent); hub.groups.sort((a: Any, b: Any) => rank(a.id) - rank(b.id)); return bump();}
    case 'PUT account': hub.me = {...hub.me, name: String(body.name ?? hub.me.name), theme: body.theme ?? hub.me.theme, accent: body.accent ?? hub.me.accent}; return {};
    case 'PUT host': {
      // (A listed Streams server picked: the one it was on goes to the top of the list, as the Worker does.)
      const was = hub.hostUrl || hub.usual?.aiostreams || '', up = String(body.aiostreams ?? '').trim(), also = hub.streamsAlso ?? [];
      if (also.some((one: Any) => one.url === up)) hub.streamsAlso = [{url: was, missing: [], ready: true}, ...also.filter((one: Any) => one.url !== up)];
      // (And a listed Home server, the same way.)
      const wasMeta = hub.metaUrl || hub.usual?.aiometadata || '', meta = String(body.aiometadata ?? '').trim(), homes = hub.homesAlso ?? [], people = hub.people.length;
      if (homes.some((one: Any) => one.url === meta)) hub.homesAlso = [{url: wasMeta, ready: true, done: people, of: people}, ...homes.filter((one: Any) => one.url !== meta)];
      hub.hostUrl = up; hub.metaUrl = meta; return {...bump(), missing: []};
    }
    // Pick for me, at setup (worker/api.ts, pickServers): two of each side's recorded servers at random, from those over the floor (worker/
    // uptime.ts, PICK_FLOOR) and not unusable; nothing is asked of any server here.
    case 'POST host/pick': {
      const two = (list: Any[]) => list.filter(one => one.d30 >= 98 && one.players !== false).map(one => ({one, at: Math.random()})).sort((a, b) => a.at - b.at).slice(0, 2).map(({one}) => ({url: `https://${one.host}`, name: one.name, d30: one.d30}));
      const home = two(uptime.servers), streams = two(uptime.streams ?? []);
      hub.metaUrl = home[0].url; hub.homesAlso = home[1] ? [{url: home[1].url, ready: true, done: 0, of: 0}] : undefined;
      hub.hostUrl = streams[0].url; hub.streamsAlso = streams[1] ? [{url: streams[1].url, missing: [], ready: true}] : undefined;
      return {...bump(), home, streams};
    }
    case 'PUT host/streams': {const also = hub.streamsAlso ?? []; hub.streamsAlso = (body.list as string[]).map(url => also.find((one: Any) => one.url === url) ?? {url: String(url).trim().replace(/\/+$/, ''), missing: [], ready: true}); return bump();}
    // The sleeve (worker/api.ts, setSleeve): an address is taken as read, a made-up size, with nothing read from it; a sleeve.json's
    // as a made-up sleeve with three settings, a stylesheet's as bare.
    case 'PUT hub/sleeve': {const version = SLEEVE_VERSION, url = String(body.url ?? '');
      hub.sleeve = body.look === 'off' ? {version, off: true} : body.look === 'url' ? {version, url, at: Math.floor(Date.now() / 1000), size: 18_432, ...(/\.json($|\?)/.test(url) ? {own: {name: 'Nightfall', version: '2.0'}, settings: 3} : {})} : {version};
      return {...bump(), sleeve: hub.sleeve};}
    // A server's own name (worker/api.ts, setHostName): by its host; empty goes back to the tracker's name, else the address.
    case 'PUT host/name': {const host = (() => {try {return new URL(String(body.url)).host;} catch {return '';}})(), name = String(body.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      const names = {...hub.hostNames}; if (name) names[host] = name; else delete names[host]; hub.hostNames = Object.keys(names).length ? names : undefined; return {...bump(), name};}
    case 'PUT host/homes': {const also = hub.homesAlso ?? [], people = hub.people.length; hub.homesAlso = (body.list as string[]).map(url => also.find((one: Any) => one.url === url) ?? {url: String(url).trim().replace(/\/+$/, ''), ready: true, done: people, of: people}); if (!hub.homesAlso.length) delete hub.homesAlso; return bump();}
    case 'PUT keys/tmdb': hub.tmdb = true; return bump();
    case 'PUT keys/mdblist': hub.mdblist = true; return bump();
    case 'DELETE keys/mdblist': hub.mdblist = false; return bump();
    case 'PUT keys/subsource': hub.subsource = true; return bump();
    case 'DELETE keys/subsource': hub.subsource = false; return bump();
    case 'PUT notice': hub.jobs.notice = {...address(body), at: 0, result: null, waiting: false, again: false}; return {};
    case 'DELETE notice': hub.jobs.notice = null; return {};
    case 'PUT notice/page': hub.setupPage = address(body).address; return {};
    case 'DELETE notice/page': hub.setupPage = ''; return {};
    // (Notifications: kept, and a test said to have gone, as nothing outside is asked. No code is sent anywhere: any six digits do.)
    case 'POST host/notify/code': address(body); return {proof: 'preview'};
    case 'PUT host/notify': hub.failover = {...hub.failover, notify: {...address(body), at: 0, result: null}}; return {};
    case 'DELETE host/notify': {const {notify: _, ...rest} = hub.failover ?? {}; hub.failover = Object.keys(rest).length ? rest : undefined; return {};}
    case 'POST host/notify/test': hub.failover.notify = {...hub.failover.notify, at: Math.floor(Date.now() / 1000), result: 'ok'}; return {result: 'ok'};
    // The keys to the hub's setups: the recorded ones, for whoever is still in the hub. Any password opens them here.
    case 'POST hub/advanced': {const doors = s.answers.owner['POST /api/hub/advanced']; return {...doors, own: (doors.own ?? []).filter((door: Any) => (door.group ? hub.groups : hub.people).some((item: Any) => item.name === door.name))};}
    // Deleting the hub leaves this browser signed out, with a new hub to make. Reset brings the sample one back.
    case 'POST hub/delete': s.out = true; s.hub = withSleeve(copy(fixture.answers.fresh['GET /api/state'].hub)); delete s.codesLeft; return {};
    case 'POST account/password': return {};
    case 'POST account/recovery': s.codesLeft = 10; return s.answers.owner['POST /api/account/recovery'];
    // (None until made in the preview, as on a new hub.)
    case 'GET account/recovery': return {left: s.codesLeft ?? 0};
    case 'POST account/passkeys/options': return {challenge: 'sample', proof: 'sample', user: 'sample', name: hub.me.name, exclude: []};
    // A passkey needs a real device to make one: the preview lists one as if this device had (src/live.ts, addPasskey).
    case 'POST account/passkeys': hub.me.passkeys.push({id: `sample${s.n++}`, name: String(body.name ?? 'This device'), added: new Date(then() * 1000).toISOString().slice(0, 10)}); return {};
  }
  // The manager's sign-ins, as a person's (above), with whether notifications are on at each; and this browser's notifications, turned on
  // and off with nothing asked of it (src/push.tsx), a test said to have gone.
  if (first === 'account' && second === 'signins') return method === 'GET' ? {signins: signedIn(true, hub.push)} : {};
  // Each viewer's own: the manager's are the hub's `push`, a person's kept with them (`pushes`). On here adds this device to theirs.
  if (first === 'push') {
    const was = as ? s.pushes[as] : hub.push, put = (push: Any) => {if (as) s.pushes[as] = push; else hub.push = push; if (!push) {if (as) delete s.pushes[as]; else delete hub.push;}};
    if (method === 'GET' && second === 'sent') return {notes: sentSample(!as)};
    if (method === 'GET') return {key: 'sample'};
    if (method === 'PUT' && second === 'off') {put({...was, off: body.off ?? []}); return {};}
    if (method === 'PUT') {put({...was, devices: (was?.devices ?? 0) + (was?.here ? 0 : 1), here: true}); return {};}
    if (method === 'DELETE') {const left = (was?.devices ?? 0) - (was?.here ? 1 : 0); put(left > 0 ? {...was, devices: left, here: undefined} : null); return {};}
    return {result: was?.here ? 'ok' : 'off'};
  }
  // Watching together (worker/together.ts): a person's own, from their page. Start, Join or Not now, Leave, End, and Not me on a play.
  if (first === 'together') {
    if (!as) return bad(403, 'Watching together is for the people of a hub.');
    const sessions = s.together.sessions, mine = () => sessions.find(session => !session.ended && session.people.some(one => one.id === as && one.joined && !one.left));
    const shared = sharedWith(as), open = (id: string) => !!hub.people.find((item: Any) => item.id === id && !item.left && (item.findable || shared.has(id))), me = hub.people.find((item: Any) => item.id === as);
    if ((second === 'findable' || second === 'open') && method === 'PUT') {
      me.findable = !!body.on;
      if (!body.on) for (const session of sessions) for (const one of session.people) if (one.id === as && !one.joined) one.answered = true;
      return {};
    }
    // (Watched with: the preview keeps nothing of it.)
    if (second === 'notme' || second === 'with') return {};
    if (!second && method === 'POST') {
      const picked = [...new Set((Array.isArray(body.people) ? body.people : []) as string[])];
      if (!picked.length) return bad(400, 'Pick someone to watch with.');
      if (picked.some(id => !open(id) || id === as)) return bad(403, 'Pick people from your circles, or who let anyone in the hub find them.');
      if (mine()) return bad(409, 'You’re watching together already. End it first.');
      const id = `sample${s.n++}`; sessions.push({id, starter: as, started: then(), people: [{id: as, joined: true, answered: true}, ...picked.map(one => ({id: one}))]}); s.together.last[as] = picked;
      return {id};
    }
    const session = sessions.find(item => item.id === second && !item.ended) ?? bad(410, 'That has ended.'), one = session.people.find(item => item.id === as) ?? bad(404, 'You weren’t asked to that.');
    if (third === 'join' || third === 'no') {
      if (third === 'no') {if (!one.joined) one.answered = true; return {};}
      const other = mine(); if (other && other.id !== session.id) leaveSession(other, as);
      Object.assign(one, {joined: true, answered: true, left: false}); return {};
    }
    if (third === 'leave') {leaveSession(session, as); return {};}
    if (third === 'end') {if (session.starter !== as) return bad(403, 'Only whoever started it can end it.'); session.ended = true; return {};}
  }
  if (first === 'account' && second === 'passkeys' && third && method === 'DELETE') {hub.me.passkeys = hub.me.passkeys.filter((key: Any) => key.id !== third); return {};}
  // (As the hub does: a default not connected follows the account connected, and one disconnected moves to the first that stays: learned:D-AD-6.)
  if (first === 'services' && second) {
    const was: string[] = hub.services;
    hub.services = method === 'PUT' ? [...new Set([...was, second])] : was.filter(item => item !== second);
    if (method === 'PUT' && !was.includes(hub.defaults.debrid)) hub.defaults.debrid = second;
    if (method !== 'PUT' && hub.defaults.debrid === second && hub.services.length) hub.defaults.debrid = hub.services[0];
    return bump();
  }
  console.warn(`sample: no answer for ${method} ${path}`);
  return bad(404, 'The preview has nothing for that yet.');
}

/* What src/live.ts hands a request to, in place of the network: the same kind of answer the hub's own API gives. */
export async function answer(path: string, init: {method?: string; headers?: Record<string, string>; body?: string} = {}): Promise<Response> {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}});
  // A beat, as any answer takes: pages show their waiting states for a moment, as they do on a real hub.
  await new Promise(done => setTimeout(done, 30));
  // An avatar source's manifest, read by the page straight from where it is: the gallery answers any site (CORS), and the site's own
  // policy (public/_headers, connect-src) lets the page reach it and no other. The real hub reads it on the page's behalf instead.
  const asked = new URL(path, 'https://hub.invalid');
  if (asked.pathname === '/api/avatars' && asked.searchParams.has('url')) {
    const res = await fetch(asked.searchParams.get('url')!, {headers: {accept: 'application/json'}, signal: AbortSignal.timeout(10000)}).catch(() => null);
    return res?.ok ? new Response(await res.text(), {status: 200, headers: {'content-type': 'application/json'}}) : json(502, {message: 'Couldn’t reach that avatar source just now.'});
  }
  try {
    const method = init.method ?? 'GET', got = reply(method, path, init.body ? JSON.parse(init.body) : {}, init.headers?.['x-as'] ?? '');
    if (method !== 'GET') {reckon(now().hub); save();}
    return json(200, moved(got));
  } catch (error) {
    if (error instanceof Bad) return json(error.status, {message: error.message});
    console.warn(`sample: ${init.method ?? 'GET'} ${path} failed`, error);
    return json(500, {message: 'Something went wrong in the preview'});
  }
}
/* Trakt's own sign-in, which the real page leaves the site for and then finishes with Trakt directly (pages.tsx, Trakt). Here
   Trakt says yes at once: the page comes back as it would from Trakt, with a code, and is given a made-up login for it. */
export function leave(url: string) {
  const ask = new URL(url), signing = JSON.parse(sessionStorage.getItem('trakt-signing') ?? '{}') as {person?: string};
  if (ask.hostname !== 'auth.trakt.tv') return void window.open(url, '_blank', 'noreferrer');
  // (The code says who it is for, so the made-up Trakt account can be named after them.)
  location.hash = `#/trakt?code=sample-${encodeURIComponent(signing.person ?? 'someone')}&state=${encodeURIComponent(ask.searchParams.get('state') ?? '')}`; location.reload();
}
let trakt = 'someone';
export async function outside(url: string, init?: RequestInit): Promise<Response> {
  const json = (body: unknown) => new Response(JSON.stringify(body), {status: 200, headers: {'content-type': 'application/json'}});
  if (url.endsWith('/oauth/token')) {trakt = String((JSON.parse(String(init?.body ?? '{}')) as {code?: string}).code ?? '').replace(/^sample-/, '') || trakt; return json({access_token: 'sample-access', refresh_token: 'sample-refresh', expires_in: 7 * 86400, created_at: Math.floor(Date.now() / 1000), token_type: 'bearer', scope: 'public'});}
  if (url.endsWith('/users/settings')) return json({user: {username: `${trakt}_watches`, ids: {slug: `${trakt}-watches`}}});
  return new Response('{}', {status: 404});
}

