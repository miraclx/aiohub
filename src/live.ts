// Talking to the hub's own API, and keeping what is on screen saved.
// Changes show at once; a moment later every changed thing is sent as one save each, in order. A call the page makes itself goes after them.
import {SAMPLE, inAbout, orderPeople, untilReset} from './data';
import type {Group, Hub, Person} from './data';

/* The preview (an address ending in ?sample) is this same site with a pretend hub behind it: everything the site would ask the
   network for is asked of src/sample instead, which is loaded only then. This file is the one place that knows. What is kept in
   the browser is kept under names of the preview's own, so it never touches a real hub's on the same device. */
type Pretend = typeof import('./sample/fake');
let loading: Promise<Pretend> | undefined, pretend: Pretend | undefined;
const sample = () => loading ??= import('./sample/fake').then(found => pretend = found);
const kept = (name: string) => SAMPLE ? `sample-${name}` : name;
/* Asking the hub. */
/* This browser's time zone, as it reports it ('' when it says none). */
const browserZone = () => {try {return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';} catch {return '';}};
const send = (path: string, init: RequestInit & {headers: Record<string, string>}) => SAMPLE ? sample().then(found => found.answer(path, init as {method: string; headers: Record<string, string>; body?: string})) : fetch(path, init);
/* Asking another site straight from the page (Trakt's sign-in), and leaving for one. */
export const outside = (url: string, init?: RequestInit) => SAMPLE ? sample().then(found => found.outside(url, init)) : fetch(url, init);
export const leave = (url: string) => SAMPLE ? void sample().then(found => found.leave(url)) : location.assign(url);
/* Asking the hub's own API straight, for the few reads that are no part of a save (an avatar source, an addon's name): in the preview the
   pretend hub answers them as well, so the preview asks no server of its own. */
export const own = (path: string, init: RequestInit = {}) => SAMPLE ? sample().then(found => found.answer(path, {method: init.method ?? 'GET', headers: {}, body: typeof init.body === 'string' ? init.body : undefined})) : fetch(path, init);
/* A title's own picture, as the player apps show it. */
export const picture = (code: string, art: string) => pretend?.picture(art) ?? `/h/${code}/Items/${art}/Images/Primary?maxHeight=300`;
/* The last hub code used on this browser, so signing out never loses it. */
/* The theme this browser last showed, for the moment before the hub answers. */
export const lastTheme = {
  get: () => {try {const was = localStorage.getItem('theme'); return was === 'dark' || was === 'light' ? was : 'auto';} catch {return 'auto';}},
  set: (theme: string) => {try {localStorage.setItem('theme', theme);} catch { /* nothing kept: it goes by the device */ }},
};
// Whether the manager was the last to open the site in this browser, so what only they are shown is there while the page loads.
export const managed = {was: () => {try {return localStorage.getItem(kept('managed')) === '1';} catch {return false;}}, set: (yes: boolean) => {try {if (yes) localStorage.setItem(kept('managed'), '1'); else localStorage.removeItem(kept('managed'));} catch { /* nothing kept: it shows once loaded */ }}};
export const hubCode = {get: () => localStorage.getItem(kept('hub-code')) ?? '', set: (code: string) => localStorage.setItem(kept('hub-code'), code), forget: () => localStorage.removeItem(kept('hub-code'))};

export interface Live {
  /** Asks the hub once every save the page has made or is making is done; not at all if one of them failed (App.tsx, after). */
  call: <T = Record<string, unknown>>(method: string, path: string, body?: unknown) => Promise<T>;
  /** Waits for anything unsaved, then loads the hub again. */
  reload: () => Promise<void>;
  /** Brings the player apps in step with what is saved, and waits for it. Quiet unless something got in the way. */
  sync: () => Promise<void>;
  /** The same in the background, after a save: shows that the apps are catching up, then that they are done or what went wrong. */
  apps: () => void;
  /** Waits until everything on screen has been saved. */
  settled: () => Promise<void>;
}
/* `down`: the hub's maintenance switch is on (worker/down.ts): the page says "back in a minute" (App.tsx), not this. */
export class Refused extends Error {constructor(public status: number, message: string, public until = 0, public spent = false, public down = false) {super(message);}}
/* The hub said it is down for a moment: the page is told (App.tsx), with how long to wait before asking again (seconds). */
export const DOWN = 'aiohub-down';
/* The daily allowance, and every daily limit. Every count starts again at 00:00 UTC; said as how long until then ("in about 2 hours":
   src/data.ts, inAbout), never a clock time, as the apps and notifications say it. */
export const resetIn = (now = Date.now()) => inAbout(untilReset(now / 1000));
/* Once the day's allowance is used up the hub's own code cannot run, so its answers come from the host instead: a 429 that is not
   the hub's own (the hub's always says why, in JSON), or the host's error page that names error 1027. Worked out here, in the site's
   own files, which still load then. */
export const usedUp = () => `Your hub has used today’s allowance. Apps work again ${resetIn()}. Nothing is lost.`;
const spentAnswer = (status: number, text: string, ours: boolean) => !ours && (status === 429 || (status >= 500 && /\b1027\b/.test(text)));
/* Whose the hub's Activity last showed (its pick, as the address says it: group:<id>,person:<id>; '' for Everyone), on this browser,
   for each hub (learned:D-AC-2): the Activity link opens on it. Only the manager has the hub's Activity, so the hub is the scope. */
const showKey = (hub: string) => kept(`activity-show:${hub}`);
export const lastShow = {
  get: (hub: string) => {try {return localStorage.getItem(showKey(hub)) ?? '';} catch {return '';}},
  set: (hub: string, show: string) => {try {if (show) localStorage.setItem(showKey(hub), show); else localStorage.removeItem(showKey(hub));} catch { /* nothing kept: it opens on Everyone */ }},
};
/* A tab where someone signed in on a person's link while the hub's manager was signed in in this browser shows that person's
   view; other tabs stay the manager's. Kept per tab. */
const AS_TAB = kept('aiohub-as');
export const asWho = () => {try {return sessionStorage.getItem(AS_TAB) ?? '';} catch {return '';}};
export const beAs = (person: string) => {try {sessionStorage.setItem(AS_TAB, person);} catch { /* private mode: the tab stays the manager's */ }};
export const leaveAs = () => {try {sessionStorage.removeItem(AS_TAB);} catch { /* nothing kept */ }};
/* Whether the site was opened as an installed app (added to the Home Screen, or installed): told to the hub with each request (x-app), for
   the sign-in list (worker/api.ts, newSession). */
export const standalone = () => {try {return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?: boolean}).standalone === true;} catch {return false;}};
export async function call<T = Record<string, unknown>>(method: string, path: string, body?: unknown): Promise<T> {
  // The page's state says this browser's time zone (worker/year.ts, ZONE): the manager's is the hub's, for Your year's clock times and its notification.
  const zone = method === 'GET' && path === '/api/state' ? browserZone() : '';
  const as = asWho(), headers: Record<string, string> = {...(body === undefined ? {} : {'content-type': 'application/json'}), ...(as ? {'x-as': as} : {}), ...(standalone() ? {'x-app': '1'} : {}), ...(zone ? {'x-time-zone': zone} : {})};
  const answer = await send(path, {method, credentials: 'same-origin', headers, body: body === undefined ? undefined : JSON.stringify(body)}).catch(() => {throw new Refused(0, 'Could not reach the hub. Check your connection.');});
  const text = await answer.text().catch(() => ''), data = (() => {try {return JSON.parse(text);} catch {return null;}})() as (T & {message?: string; until?: number}) | null;
  // Their view was signed out (here or in another tab): this tab goes back to the manager's own.
  if (as && answer.status === 401) {leaveAs(); location.hash = '#/'; location.reload();}
  if (!answer.ok && spentAnswer(answer.status, text, typeof data?.message === 'string')) throw new Refused(answer.status, usedUp(), 0, true);
  if (answer.status === 503 && answer.headers.get('x-hub-down')) {window.dispatchEvent(new CustomEvent(DOWN, {detail: Number(answer.headers.get('retry-after')) || 30})); throw new Refused(503, data?.message ?? 'Back in a minute.', 0, false, true);}
  if (!answer.ok) throw new Refused(answer.status, data?.message ?? 'That did not work', Number(data?.until) || 0);
  return (data ?? {}) as T;
}

/* A Home goes as its changes (`home`, data.ts HomeChange) once it has them; the copy kept before (`rows`, `picks`) goes back as it came,
   and the hub keeps it as it was (worker/api.ts, homeSent). */
const homeOf = (level: {home?: unknown}) => level.home === undefined ? {} : {home: level.home};
const hubBody = (hub: Hub) => ({hostUrl: hub.hostUrl, serverName: hub.serverName ?? "", budget: hub.budget ?? 0, ...(hub.avatarSources ? {avatarSources: hub.avatarSources} : {}), addons: hub.addons, defaults: hub.defaults, rows: hub.rows, ...homeOf(hub), order: hub.groups.map(group => group.id)});
const groupBody = (group: Group) => ({name: group.name, rows: group.rows, ...homeOf(group), settings: group.settings, paused: !!group.paused});
const personBody = (person: Person) => ({name: person.name, groupId: person.groupId, rows: person.rows, ...homeOf(person), picks: person.picks ?? null, settings: person.settings, can: person.can, paused: !!person.paused, trakt: person.trakt, lists: person.lists});
const differs = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
export interface Job {method: string; path: string; body?: Record<string, unknown>; kind: 'hub' | 'group' | 'person' | 'me'; id: string; gone?: boolean}
/* What has to be sent to turn the saved hub into the one on screen. Groups are made before the people in them, and emptied before they go. */
export function changes(saved: Hub, shown: Hub, role: 'owner' | 'person'): Job[] {
  const jobs: Job[] = [], people = (hub: Hub) => new Map(hub.people.map(person => [person.id, person])), groups = (hub: Hub) => new Map(hub.groups.map(group => [group.id, group]));
  const was = {people: people(saved), groups: groups(saved)}, is = {people: people(shown), groups: groups(shown)};
  if (role === 'owner') {
    if (differs(hubBody(saved), hubBody(shown))) jobs.push({method: 'PUT', path: '/api/hub', body: {...hubBody(shown), v: saved.v}, kind: 'hub', id: ''});
    if (saved.me.name !== shown.me.name || saved.me.theme !== shown.me.theme || saved.me.accent !== shown.me.accent) jobs.push({method: 'PUT', path: '/api/account', body: {name: shown.me.name, theme: shown.me.theme, accent: shown.me.accent ?? 'violet'}, kind: 'me', id: ''});
    for (const [id, group] of is.groups) if (!was.groups.has(id) || differs(groupBody(was.groups.get(id)!), groupBody(group))) jobs.push({method: 'PUT', path: `/api/groups/${id}`, body: {...groupBody(group), v: was.groups.get(id)?.v}, kind: 'group', id});
  }
  // How it looks is each one's own: an account's (above), or the person's whose page this is.
  if (role === 'person' && (saved.me.theme !== shown.me.theme || saved.me.accent !== shown.me.accent)) jobs.push({method: 'PUT', path: `/api/people/${shown.people[0].id}/look`, body: {theme: shown.me.theme, accent: shown.me.accent ?? 'violet'}, kind: 'me', id: ''});
  for (const [id, person] of is.people) {
    const before = was.people.get(id);
    // Removed and added again under the same name before the removal was sent: a new person, never the old one's record.
    if (role === 'owner' && before?.v !== undefined && person.v === undefined) {
      jobs.push({method: 'DELETE', path: `/api/people/${id}`, kind: 'person', id, gone: true}, {method: 'PUT', path: `/api/people/${id}`, body: personBody(person), kind: 'person', id});
    } else if (!before || differs(personBody(before), personBody(person))) jobs.push({method: 'PUT', path: `/api/people/${id}`, body: {...personBody(person), v: before?.v}, kind: 'person', id});
  }
  if (role === 'owner') {
    for (const id of was.people.keys()) if (!is.people.has(id)) jobs.push({method: 'DELETE', path: `/api/people/${id}`, kind: 'person', id, gone: true});
    for (const id of was.groups.keys()) if (!is.groups.has(id)) jobs.push({method: 'DELETE', path: `/api/groups/${id}`, kind: 'group', id, gone: true});
  }
  return jobs;
}
/* Records one finished save in a hub: the new version number, and in the saved copy also what was sent. */
export function settle(hub: Hub, job: Job, v: number | undefined, shown?: Hub) {
  if (job.kind === 'hub') {
    hub.v = v;
    if (shown) {const {order, ...rest} = hubBody(shown), rank = (id: string) => {const at = order.indexOf(id); return at < 0 ? order.length : at;}; Object.assign(hub, structuredClone(rest)); hub.groups.sort((a, b) => rank(a.id) - rank(b.id));}
  }
  if (job.kind === 'me' && shown) hub.me = {...hub.me, name: shown.me.name, theme: shown.me.theme, accent: shown.me.accent};
  for (const kind of ['group', 'person'] as const) if (job.kind === kind) {
    const key = kind === 'group' ? 'groups' : 'people', items = hub[key] as (Group | Person)[], at = items.findIndex(item => item.id === job.id);
    if (job.gone) {if (shown && at >= 0) items.splice(at, 1); continue;}
    const sent = shown?.[key].find(item => item.id === job.id);
    if (sent) {const copy = {...structuredClone(sent), v}; if (at >= 0) items[at] = copy; else items.push(copy);} else if (at >= 0) items[at].v = v;
  }
  // Someone added, renamed or moved, or the groups reordered: the people back in the hub's one order (src/data.ts, orderPeople).
  if (shown) orderPeople(hub);
}

/* A file sent to the hub as it is (src/bring.tsx: a history file, which the hub sends on to their own setup and never reads), and its
   answer as `call` gives one. In the preview the pretend hub answers it, with no file sent anywhere. */
export async function upload<T = Record<string, unknown>>(path: string, file: Blob): Promise<T> {
  const as = asWho(), headers: Record<string, string> = {'content-type': 'application/octet-stream', ...(as ? {'x-as': as} : {})};
  const answer = await (SAMPLE ? sample().then(found => found.answer(path, {method: 'POST', headers})) : fetch(path, {method: 'POST', credentials: 'same-origin', headers, body: file})).catch(() => {throw new Refused(0, 'Could not reach the hub. Check your connection.');});
  const data = await answer.json().catch(() => null) as (T & {message?: string}) | null;
  if (!answer.ok) throw new Refused(answer.status, data?.message ?? 'That did not work');
  return (data ?? {}) as T;
}

/* Passkeys. The browser makes and keeps the key; the site only ever sees the public half and signatures. */
const packed = (bytes: ArrayBuffer | null) => bytes ? btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : '';
const unpacked = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const bytesOf = (text: string) => new TextEncoder().encode(text);
export const canPasskey = () => SAMPLE || (typeof window !== 'undefined' && !!window.PublicKeyCredential && !!navigator.credentials);
const device = () => {const agent = navigator.userAgent; const on = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android' : /Mac/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : 'A device'; const browser = /Edg\//.test(agent) ? 'Edge' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : ''; return browser ? `${on} · ${browser}` : on;};
/* `person`: the person adding one to their own page; without it, the manager adding one to their account. */
export async function addPasskey(person = '') {
  const at = person ? `/api/people/${encodeURIComponent(person)}/passkeys` : '/api/account/passkeys';
  // A passkey is made by a real device. The preview lists one as if this device had made it.
  if (SAMPLE) return void await call('POST', at, {name: device()});
  const start = await call<{challenge: string; proof: string; user: string; name: string; exclude: string[]}>('POST', `${at}/options`, {});
  const made = await navigator.credentials.create({publicKey: {
    challenge: bytesOf(start.challenge), rp: {name: 'AIOHub', id: location.hostname}, user: {id: bytesOf(start.user), name: `AIOHub ${start.name}`, displayName: `AIOHub ${start.name}`},
    pubKeyCredParams: [{type: 'public-key', alg: -7}, {type: 'public-key', alg: -257}], authenticatorSelection: {residentKey: 'required', userVerification: 'preferred'}, attestation: 'none',
    excludeCredentials: start.exclude.map(id => ({type: 'public-key' as const, id: unpacked(id)})),
  }}) as PublicKeyCredential | null;
  if (!made) throw new Error('No passkey was made');
  const answer = made.response as AuthenticatorAttestationResponse;
  await call('POST', at, {id: made.id, key: packed(answer.getPublicKey()), alg: answer.getPublicKeyAlgorithm(), clientData: packed(answer.clientDataJSON), challenge: start.challenge, proof: start.proof, name: device()});
}
/* Signing in with one. Nothing is typed first: the browser offers the passkeys it holds for this site, a manager's or a person's,
   and the hub answers as whoever the chosen one belongs to. `token`: on someone's invite link, where only theirs is taken. */
export async function usePasskey(token?: string) {
  if (SAMPLE) {const got = await call<{as?: string; who?: string}>('POST', '/api/passkey', token === undefined ? {} : {token}); if (got.as) beAs(got.as); return got.who;}
  const start = await call<{challenge: string; proof: string}>('GET', '/api/passkey');
  const got = await navigator.credentials.get({publicKey: {challenge: bytesOf(start.challenge), rpId: location.hostname, userVerification: 'preferred'}}) as PublicKeyCredential | null;
  if (!got) throw new Error('No passkey was chosen');
  const answer = got.response as AuthenticatorAssertionResponse;
  // (`as`: their manager is signed in in this browser, and stays so: this tab acts as them.)
  const into = await call<{as?: string; who?: string}>('POST', '/api/passkey', {id: got.id, clientData: packed(answer.clientDataJSON), authData: packed(answer.authenticatorData), signature: packed(answer.signature), challenge: start.challenge, proof: start.proof, ...(token === undefined ? {} : {token})});
  if (into.as) beAs(into.as);
  // Whose passkey it was: a person's id, or '' for the manager.
  return into.who;
}
/* The offer to add a passkey, made once on a device to each person or manager, after they sign in with a password. How this
   browser just signed in is noted when it does (`signed`), and filed under the hub and person once the hub says who that was
   (`settle`): a password asks, unless it was answered before; a passkey answers it. "Not now" and adding one answer it for good
   (`done`). `who`: the person's id, or '' for the manager.
   A sign-in notes whose it was when the hub said (`signed`, its `who`), and only a page load as that same person or manager
   settles it: a load begun as someone else just before (the manager's own, in the tab a person then signs in on beside them)
   leaves the note for the load that follows. */
const SIGNED = kept('aiohub-signed'), offerKey = (hub: string, who: string) => kept(`passkey-offer:${hub}:${who}`);
export const passkeyOffer = {
  signed: (how: 'password' | 'passkey', who?: string) => {try {sessionStorage.setItem(SIGNED, who === undefined ? how : `${how}:${who}`);} catch { /* nothing kept: no offer */ }},
  settle: (hub: string, who: string) => {try {
    const [how, ...rest] = (sessionStorage.getItem(SIGNED) ?? '').split(':'); if (!how) return;
    if (rest.length && rest.join(':') !== who) return;
    sessionStorage.removeItem(SIGNED);
    if (how === 'passkey') localStorage.setItem(offerKey(hub, who), 'done'); else if (localStorage.getItem(offerKey(hub, who)) !== 'done') localStorage.setItem(offerKey(hub, who), 'ask');
  } catch { /* nothing kept: no offer */ }},
  asked: (hub: string, who: string) => {try {return localStorage.getItem(offerKey(hub, who)) === 'ask';} catch {return false;}},
  done: (hub: string, who: string) => {try {localStorage.setItem(offerKey(hub, who), 'done');} catch { /* nothing kept */ }},
};
