/* Notifications on this device (Web Push: worker/push.ts; learned:D-NT-1), and the list of sign-ins to the site (worker/api.ts, signinsOf).
   - Turn on notifications asks the browser (a tap, as browsers require), then subscribes this device with the site's public key and hands
     the hub its push address, kept for this sign-in. Its switch turns it off: the hub forgets it and the browser drops it. An iPhone or iPad
     gets notifications only from the site added to the Home Screen and opened from there: in Safari itself, the card says how. Blocked:
     where to allow them again, plainly. Elsewhere the button, with nothing to install.
   - A device that had them on and signs in again (a sign-in unused for 30 days ends) hands its push address to the new sign-in by itself (relink):
     the browser already allowed it, and nothing is asked again.
   - Members get them too (under You, and offered once after joining), for their own kinds (MEMBER_KINDS, src/data.ts: the one gate), each
     with a switch of its own on each device.
   The service worker that shows them is public/sw.js: it shows a notification and opens the page it names, nothing else. */
import {useEffect, useState} from 'react';
import {HUB_KINDS, MEMBER_KINDS, SAMPLE, sentKindTitle} from './data';
import type {Hub, SentNote, SiteSignIn} from './data';
import {standalone} from './live';
import type {Live} from './live';
import {Confirm, Setting, Switch, fail} from './ui';
import type {Toast} from './ui';

/* ---------- this browser ---------- */
const apple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const device = () => /iPad|Macintosh/.test(navigator.userAgent) ? 'iPad' : 'iPhone';
/* What this browser can do: 'yes'; 'home' (an iPhone or iPad in a browser: from the Home Screen only); 'no'. */
export function pushSupport(): 'yes' | 'home' | 'no' {
  if (SAMPLE) return 'yes';
  if (typeof window === 'undefined') return 'no';
  if (apple() && !standalone()) return 'home';
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window ? 'yes' : 'no';
}
const permission = (): NotificationPermission => SAMPLE || typeof Notification === 'undefined' ? 'default' : Notification.permission;
/* Whether this device had notifications on for this hub and person ('' the manager), so a new sign-in here takes them up again. */
const mark = {
  key: (hub: string, who: string) => `${SAMPLE ? 'sample-' : ''}push-on:${hub}:${who}`,
  set: (hub: string, who: string, on: boolean) => {try {if (on) localStorage.setItem(mark.key(hub, who), '1'); else localStorage.removeItem(mark.key(hub, who));} catch { /* nothing kept: they turn it on again */ }},
  was: (hub: string, who: string) => {try {return localStorage.getItem(mark.key(hub, who)) === '1';} catch {return false;}},
};
const bytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sameKey = (held: ArrayBuffer | null | undefined, key: string) => !!held && btoa(String.fromCharCode(...new Uint8Array(held))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
export class Blocked extends Error {constructor(public answer: NotificationPermission) {super('Notifications weren’t allowed');}}
/* Turned on: the browser asked first (in the tap itself), then this device subscribed with the site's key (`key`, fetched before the tap
   where it could be), and its push address handed to the hub, which sends it "Notifications are on" at once (worker/push.ts, TURNED_ON). */
export async function turnOn(live: Live, hub: string, who: string, key: string | null) {
  if (SAMPLE) {await live.call('PUT', '/api/push', {}); mark.set(hub, who, true); return;}
  const answer = await Notification.requestPermission();
  if (answer !== 'granted') throw new Blocked(answer);
  const site = key ?? (await live.call<{key: string}>('GET', '/api/push/key')).key;
  const held = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  let subscribed = await held.pushManager.getSubscription();
  // (One made with another key, a site's before, is let go: the hub could not sign for it.)
  if (subscribed && !sameKey(subscribed.options.applicationServerKey, site)) {await subscribed.unsubscribe().catch(() => false); subscribed = null;}
  subscribed ??= await held.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: bytes(site)});
  // (`on`: turned on here, so the hub sends this device one notification at once, to show what they look like; relink, below, doesn't.)
  await live.call('PUT', '/api/push', {...subscribed.toJSON(), on: true});
  mark.set(hub, who, true);
}
/* Turned off: the hub forgets this device, and the browser lets its subscription go. */
export async function turnOff(live: Live, hub: string, who: string) {
  await live.call('DELETE', '/api/push');
  mark.set(hub, who, false);
  if (SAMPLE) return;
  const held = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  await (await held?.pushManager.getSubscription().catch(() => null))?.unsubscribe().catch(() => false);
}
/* A new sign-in on a device that had notifications on: its push address handed to it, with nothing asked. Quiet whatever happens. */
/* True when it was handed over (the page then reads the hub again, to show it on). */
export async function relink(call: Live['call'], hub: Hub, who: string): Promise<boolean> {
  if (SAMPLE || hub.push?.here || !mark.was(hub.code, who) || pushSupport() !== 'yes' || permission() !== 'granted') return false;
  if (who && !MEMBER_KINDS.length) return false;
  const held = await navigator.serviceWorker.getRegistration().catch(() => undefined), subscribed = await held?.pushManager.getSubscription().catch(() => null);
  return !!subscribed && await call('PUT', '/api/push', subscribed.toJSON()).then(() => true, () => false);
}

/* ---------- the card's part ---------- */
/* Where to allow them again, once the browser blocked them for the site. */
function blockedLine(name: string) {
  if (apple()) return `Notifications are off for the hub on this ${device()}. To turn them back on, open Settings, then Notifications, then ${name}.`;
  if (standalone()) return 'Notifications are blocked for this app. To turn them back on, open its settings on this device, allow notifications, then open it again.';
  return 'Notifications are blocked for this site. To turn them back on, open the site’s settings from the icon beside the address, allow notifications, then reload this page.';
}
/* This device's switch, for the manager (Hub, Status, Notifications) or a member (under You, while MEMBER_KINDS has any): the button to turn
   them on where they can be; on, the switch and a test for this device alone, a switch for each of their kinds (a member's, MEMBER_KINDS;
   the manager's, HUB_KINDS: learned:D-NT-6); and how many other devices of theirs have them on. */
export function ThisDevice({hub, live, toast, who = ''}: {hub: Hub; live: Live; toast: Toast; who?: string}) {
  const support = pushSupport(), on = !!hub.push?.here, others = Math.max(0, (hub.push?.devices ?? 0) - (on ? 1 : 0));
  const [allowed, setAllowed] = useState(permission), [busy, setBusy] = useState(false), [key, setKey] = useState<string | null>(null);
  // The site's key, fetched before the tap: a browser may take the tap as used up by the time a fetch comes back.
  useEffect(() => {if (support === 'yes' && !on && allowed !== 'denied' && !SAMPLE) void live.call<{key: string}>('GET', '/api/push/key').then(got => setKey(got.key), () => {});}, [on, allowed]);
  const turn = () => {setBusy(true); void turnOn(live, hub.code, who, key).then(() => {toast('Notifications are on for this device'); return live.reload();}, (error: Error) => {
    if (error instanceof Blocked) {setAllowed(permission()); if (error.answer === 'denied') return;}
    fail(toast)(error.name === 'NotAllowedError' ? new Error('Notifications weren’t allowed') : error);
  }).finally(() => setBusy(false));};
  const stop = () => {setBusy(true); void turnOff(live, hub.code, who).then(() => {toast('Notifications are off for this device'); return live.reload();}, fail(toast)).finally(() => setBusy(false));};
  // (`listed`: whether the device keeps `id` among its kinds; for a kind off until turned on, that is it being on.)
  const off = hub.push?.off ?? [], kinds = (id: string, on: boolean, listed = !on) => {setBusy(true); void live.call('PUT', '/api/push/off', {off: listed ? [...off, id] : off.filter(kind => kind !== id)}).then(() => {toast(on ? 'Turned on for this device' : 'Turned off for this device'); return live.reload();}, fail(toast)).finally(() => setBusy(false));};
  const test = () => {setBusy(true); void live.call<{result: string}>('POST', '/api/push/test', {}).then(got => {
    toast(got.result === 'ok' ? 'Sent. It should show up here in a moment.' : got.result === 'gone' ? 'This device no longer takes notifications. Turn them on again.' : got.result === 'off' ? 'Notifications aren’t on for this device.' : 'The notification service didn’t take it. Try again in a while.', got.result !== 'ok');
    return got.result === 'gone' ? live.reload() : undefined;}, fail(toast)).finally(() => setBusy(false));};
  const elsewhere = others > 0 && <p className="muted small push-others">Also on {others === 1 ? 'one other device' : `${others} other devices`}{who ? '' : <>, listed under <a className="link" href="#/account">your account</a></>}.</p>;
  if (on) return <div className="push-device">
    <Setting title="This device" hint="Notifications are on here."><span className="row-actions"><button type="button" className="ghost small" disabled={busy} onClick={test}>Send a test</button><Switch label="Notifications on this device" checked disabled={busy} onChange={stop}/></span></Setting>
    {/* (A kind off until turned on is kept as '+<id>' while on: src/data.ts, MEMBER_KINDS, optIn.) */}
    {<div className="push-kinds">{(who ? MEMBER_KINDS : HUB_KINDS as readonly {id: string; title: string; optIn?: true}[]).map(kind => {const held = kind.optIn ? `+${kind.id}` : kind.id, shown = kind.optIn ? off.includes(held) : !off.includes(held);
      return <Setting key={kind.id} title={kind.title} hint={kind.optIn ? 'Off until you turn it on' : undefined}><Switch label={kind.title} checked={shown} disabled={busy} onChange={on => kinds(held, on, kind.optIn ? on : !on)}/></Setting>;})}</div>}
    {elsewhere}
  </div>;
  return <div className="push-device">
    {support === 'home' && <p className="small push-home">To get notifications on this {device()}: tap Share, then Add to Home Screen, then open the hub from there.</p>}
    {support === 'no' && <p className="muted small">This browser can’t show notifications from the hub. Another browser on this device may.</p>}
    {support === 'yes' && allowed === 'denied' && <p className="warn small push-blocked">{blockedLine((hub.serverName ?? '').trim() || 'AIOHub')}</p>}
    {support === 'yes' && allowed !== 'denied' && <Setting title="This device" hint={who ? 'When someone asks you to watch together or says you watched something with them, when you’re near or at your daily limit, when Trakt needs you to sign in again, when an app isn’t sending your progress, and when a player is left paused.' : 'Get them here, as the device’s own notifications.'}><button type="button" className="primary small" disabled={busy} onClick={turn}>{busy ? 'Turning on…' : 'Turn on notifications'}</button></Setting>}
    {elsewhere}
  </div>;
}
/* The offer at the end of joining, on a member's own page: once a device, skippable ("Not now" puts it away on this device). Only while the
   hub has something to tell members (MEMBER_KINDS). */
const offerKey = (hub: string, who: string) => `${SAMPLE ? 'sample-' : ''}push-offer:${hub}:${who}`;
export function PushOffer({hub, live, toast, who}: {hub: Hub; live: Live; toast: Toast; who: string}) {
  const [gone, setGone] = useState(() => {try {return localStorage.getItem(offerKey(hub.code, who)) === 'done';} catch {return true;}}), [busy, setBusy] = useState(false);
  if (!MEMBER_KINDS.length || gone || hub.push?.here || pushSupport() !== 'yes' || permission() === 'denied') return null;
  const done = () => {try {localStorage.setItem(offerKey(hub.code, who), 'done');} catch { /* shown again next time */ } setGone(true);};
  return <div className="notice offer push-offer"><span>Turn on notifications on this device?</span>
    <span className="offer-actions"><button type="button" className="ghost small" disabled={busy} onClick={() => {setBusy(true); void turnOn(live, hub.code, who, null).then(() => {done(); toast('Notifications are on for this device'); return live.reload();}, (error: Error) => {if (error instanceof Blocked) done(); else fail(toast)(error);}).finally(() => setBusy(false));}}>Turn on</button>
      <button type="button" className="link" onClick={done}>Not now</button></span></div>;
}

/* ---------- what the hub sent ---------- */
/* How long ago, in words: "just now", "5 minutes ago", "2 hours ago", "3 days ago". */
export function agoSaid(at: number, now = Date.now()) {
  const seconds = Math.max(0, now / 1000 - at), minutes = Math.floor(seconds / 60), hours = Math.floor(seconds / 3600), days = Math.floor(seconds / 86400);
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'} ago`;
  return minutes < 1 ? 'just now' : hours < 1 ? count(minutes, 'minute') : days < 1 ? count(hours, 'hour') : count(days, 'day');
}
/* The exact moment, for the tooltip a pointer or a tap brings up: "Thu 24 Dec, 9:40 PM", in this device's own way. */
const exactly = (at: number) => new Date(at * 1000).toLocaleString(undefined, {weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'});
/* Recent: the notifications the hub sent whoever is signed in (worker/push.ts, sentOf; learned:D-NT-7), under their own notifications: a
   member's under You, the manager's own under Hub, Status, Notifications. Never anyone else's: the Worker answers only the asker's own.
   Newest first, from the last 30 days, a page at a time (Show more); each with its title and words as sent, its kind, and when (in words,
   the exact time in the site's tooltip on a pointer or a tap); a line when it reached none of the places it went to. Read again from the
   top when `last` moves (the state's when-last-sent: one sent while the page is open, as Notifications are on is). */
export function RecentNotes({live, toast, last = 0, manager = false}: {live: Live; toast: Toast; last?: number; manager?: boolean}) {
  const [notes, setNotes] = useState<SentNote[] | null>(null), [more, setMore] = useState<string | undefined>(), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const read = (before?: string) => live.call<{notes: SentNote[]; more?: string}>('GET', `/api/push/sent${before ? `?before=${encodeURIComponent(before)}` : ''}`);
  useEffect(() => {let on = true; void read().then(got => {if (on) {setNotes(got.notes); setMore(got.more);}}, () => {if (on) {setNotes([]); setFailed(true);}}); return () => {on = false;};}, [last]);
  const next = () => {if (!more) return; setBusy(true); void read(more).then(got => {setNotes([...(notes ?? []), ...got.notes]); setMore(got.more);}, fail(toast)).finally(() => setBusy(false));};
  const missed = manager ? 'Didn’t reach any of your devices or your address.' : 'Didn’t reach any of your devices.';
  return <section className="recent-notes">
    <h3 className="sub">Recent</h3>
    {!notes ? <p className="muted">Loading…</p> : !notes.length ? <p className="muted">{failed ? 'The list couldn’t be read just now. Try again in a while.' : 'Nothing sent to you in the last 30 days.'}</p>
      : <ul className="feed sent-notes">{notes.map((note, index) => {const kind = sentKindTitle(manager, note.kind); return <li key={index}><div>
        <strong>{note.title}</strong><span className="sent-body">{note.body}</span>
        <small>{kind && <>{kind} · </>}<time dateTime={new Date(note.at * 1000).toISOString()} tabIndex={0} data-time={exactly(note.at)} aria-label={`${agoSaid(note.at)}, ${exactly(note.at)}`}>{agoSaid(note.at)}</time></small>
        {note.missed && <small className="warn">{missed}</small>}</div></li>;})}</ul>}
    {more && <button type="button" className="link below" disabled={busy} onClick={next}>{busy ? 'Loading…' : 'Show more'}</button>}
  </section>;
}

/* ---------- sign-ins to the site ---------- */
/* When a sign-in was last used, in words: "today", "yesterday", "3 days ago". */
export function usedWhen(at: number, now = Date.now()) {
  const day = (ms: number) => {const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;};
  const gap = day(now) - day(at * 1000);
  return gap <= 0 ? 'today' : gap === 1 ? 'yesterday' : `${gap} days ago`;
}
const appWord = (label: string) => /iPhone|iPad/.test(label) ? 'Home Screen app' : 'installed app';
/* Each sign-in to the site of whoever is signed in, a person under You or the manager on their account (`at`: where they are asked for),
   with its browser and device, when it was last used, whether notifications are on there (`notifications`), and Sign out (asked first),
   and below, Sign out everywhere else. This device says so and has no Sign out: the page's own does that. Never shown to anyone else: a
   manager sees of a person only on how many devices notifications are on (TheirNotifications). */
export function SignedInOn({live, toast, at, notifications = false}: {live: Live; toast: Toast; at: string; notifications?: boolean}) {
  const [list, setList] = useState<SiteSignIn[] | null>(null), [turn, setTurn] = useState(0), [ask, setAsk] = useState<{title: string; body: string; action: string; yes: () => void} | null>(null);
  useEffect(() => {let on = true; void live.call<{signins: SiteSignIn[]}>('GET', at).then(got => {if (on) setList(got.signins);}, () => {if (on) setList([]);}); return () => {on = false;};}, [at, turn]);
  const end = (path: string, note: string) => void live.call('DELETE', path).then(() => {toast(note); setTurn(turn + 1);}, fail(toast));
  const others = (list ?? []).filter(one => !one.here);
  return <section className="signins">
    <h3 className="sub">Signed in on</h3>
    {ask && <Confirm title={ask.title} body={ask.body} action={ask.action} onYes={() => {const yes = ask.yes; setAsk(null); yes();}} onClose={() => setAsk(null)}/>}
    {!list ? <p className="muted">Loading…</p> : !list.length ? <p className="muted">Nowhere else.</p>
      : <ul className="accounts">{list.map(one => <li key={one.id}><div><h3>{one.label}{one.app ? ` · ${appWord(one.label)}` : ''}</h3>
        <p title={`Signed in ${new Date(one.started * 1000).toLocaleDateString(undefined, {day: 'numeric', month: 'short'})}`}>{one.here ? 'This device' : `Last used ${usedWhen(one.used)}`}{one.push !== undefined && notifications ? one.push ? ' · Notifications on' : ' · Notifications off' : ''}</p></div>
        {!one.here && <button type="button" className="ghost small" aria-label={`Sign out of ${one.label}`} onClick={() => setAsk({title: `Sign out ${one.label}?`, body: `You have to sign in again there to open this page.${one.push ? ' Notifications there stop.' : ''}`, action: 'Sign out', yes: () => end(`${at}/${one.id}`, `${one.label} signed out`)})}>Sign out</button>}</li>)}</ul>}
    {others.length > 1 && <button type="button" className="link below" onClick={() => setAsk({title: 'Sign out everywhere else?', body: 'Every other device has to sign in again. This one stays signed in.', action: 'Sign out', yes: () => end(at, 'Signed out everywhere else')})}>Sign out everywhere else</button>}
  </section>;
}
/* On how many devices a person has notifications on, for their manager's view of them (Settings): a count, nothing of which devices or
   where they are signed in (worker/api.ts, `notifications`). */
export function TheirNotifications({live, id}: {live: Live; id: string}) {
  const [devices, setDevices] = useState<number | null>(null);
  useEffect(() => {let on = true; void live.call<{devices: number}>('GET', `/api/people/${encodeURIComponent(id)}/notifications`).then(got => {if (on) setDevices(got.devices);}, () => {}); return () => {on = false;};}, [id]);
  return <Setting title="Notifications"><span className="setting-value their-notifications">{devices === null ? '' : devices ? `On ${devices === 1 ? 'one device' : `${devices} devices`}` : 'Off'}</span></Setting>;
}
