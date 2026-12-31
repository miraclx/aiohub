import {Suspense, lazy, useEffect, useMemo, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {SAMPLE, emptyHub, orderPeople} from './data';
import type {Hub} from './data';
import {Activity} from './activity';
import {DOWN, asWho, call, changes, hubCode, leaveAs, managed, passkeyOffer, settle, lastTheme} from './live';
import type {Live, Refused} from './live';
import {AccountPage, CircleJoinGate, GroupPage, HubPage, JoinGate, JoinPage, PeoplePage, PersonPage, SetupPage, SignInPage, TvGate, backFromTrakt, lostTrakt} from './pages';
import type {PageProps} from './pages';
import {Avatar, forgetReal, showGoing, showReal, useRoute} from './ui';
import {relink} from './push';
import type {Going, Toast} from './ui';

/* How bringing the player apps in step is going, after a save: under way, done, or what got in the way. */
export type AppsState = {phase: 'busy' | 'done'} | {phase: 'note'; text: string} | null;
/* The toast (ui.tsx, Toast): a note that fades after 2.6 s (6 s with an Undo), and above it an error, which stays until its Close is pressed or another
   error takes its place. A note that comes meanwhile shows beside it and fades as ever. */
function useToast(apps: AppsState = null, onClear?: () => void) {
  const [note, setNote] = useState<{text: string; key: number; undo?: () => void} | null>(null), [wrong, setWrong] = useState<{text: string; key: number} | null>(null), timer = useRef<number | undefined>(undefined), box = useRef<HTMLDivElement>(null);
  const toast = useMemo<Toast>(() => (text, error, undo) => {
    if (error) {setWrong({text, key: Date.now()}); return;}
    setNote({text, key: Date.now(), undo}); clearTimeout(timer.current); timer.current = window.setTimeout(() => setNote(null), undo ? 6000 : 2600);
  }, []);
  // An open sheet sits above the whole page, dimming and blurring it. Re-raising the toast each time puts it above the sheet too, so it stays readable.
  useEffect(() => {const el = box.current; if (!el?.showPopover) return; try {if (el.matches(':popover-open')) el.hidePopover(); if (note || wrong || apps) el.showPopover();} catch {/* older browser: stays where it was */}}, [note, wrong, apps]);
  const line = apps?.phase === 'busy' ? 'Apps catching up…' : apps?.phase === 'done' ? 'Apps up to date' : apps?.phase === 'note' ? apps.text : '';
  return [toast, <div className="toast" popover="manual" ref={box} role="status" aria-live="polite">
    {wrong && <span key={wrong.key} className="error" role="alert">{wrong.text}<button type="button" className="close" onClick={() => setWrong(null)}>Close</button></span>}
    {note && <span key={note.key} className={note.undo ? 'undoable' : undefined}>{note.text}{note.undo && <button type="button" className="undo" onClick={() => {const undo = note.undo!; setNote(null); undo();}}>Undo</button>}</span>}
    {apps && <button type="button" className={`apps ${apps.phase}`} data-apps={apps.phase} title={apps.phase === 'note' ? 'Hide' : undefined} onClick={apps.phase === 'note' ? onClear : undefined}>{line}</button>}</div>] as const;
}
/* The frame around every page: the top bar, the page, the toast. `mine` is an invited person's own view. `sponsor`: the signed-in
   manager's own view, the only one offered the Sponsor link (never a person's, nor a signed-out page). */
function Frame({page, parts, mine, bar, toastView, sponsor, children}: {page?: PageProps; parts: string[]; mine?: string; bar?: ReactNode; toastView: ReactNode; sponsor?: boolean; children?: ReactNode}) {
  const [at, id, tab] = parts, people = !at || at === 'person' || at === 'group', hub = page?.hub;
  return <div className="app">
    <header className="top"><a className="brand" href={mine ?? '#/'}><svg className="logo" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="18" fill="var(--accent)"/><g transform="translate(0 3)"><path d="M32 32L32.0 14.0M32 32L47.6 41.0M32 32L16.4 41.0" stroke="var(--accent-ink)" strokeWidth="5" strokeLinecap="round" fill="none"/><g fill="var(--accent-ink)"><circle cx="32.0" cy="14.0" r="6" /><circle cx="47.6" cy="41.0" r="6" /><circle cx="16.4" cy="41.0" r="6" /><circle cx="32" cy="32" r="9" /></g></g></svg>AIOHub</a>
      {page && hub && mine && hub.manager && <button type="button" className="link small" onClick={() => {leaveAs(); location.hash = '#/'; location.reload();}}>Back to manager</button>}
      {page && hub && !mine && <nav><a href="#/" className={people ? 'on' : ''}>People</a><a href="#/activity" className={at === 'activity' ? 'on' : ''}>Activity</a><a href="#/hub" className={at === 'hub' ? 'on' : ''}>Hub</a><a href="#/account" className={`me${at === 'account' ? ' on' : ''}`} aria-label="Your account"><Avatar name={hub.me.name} size={26}/></a></nav>}
    </header>
    {bar}
    <main>
      {children ?? (page && hub && <>
        {!at && <PeoplePage {...page}/>}
        {/* Keyed, so moving from one person or group to another never carries the last one's sign-in details over. */}
        {at === 'person' && <PersonPage key={id} {...page} id={id ?? ''} tab={tab ?? 'home'}/>}
        {at === 'group' && <GroupPage key={id} {...page} id={id ?? ''} tab={tab ?? 'home'}/>}
        {at === 'hub' && <HubPage {...page} tab={id === 'health' ? 'status' : id ?? 'home'}/>}
        {at === 'activity' && <><div className="page-head"><h1>Activity</h1><p className="muted">What everyone is watching.</p></div><Activity hub={hub} pick toast={page.toast} live={page.live}/></>}
        {at === 'account' && <AccountPage {...page}/>}
        {!!at && !['person', 'group', 'hub', 'activity', 'account'].includes(at) && <div className="empty"><p>There’s no page at this address.</p><p><a className="link" href="#/">Go to People</a></p></div>}
      </>)}
    </main>
    <footer className="credit">Made with <span className="heart" role="img" aria-label="love">♥︎</span> by <a href="https://github.com/miraclx/aiohub" target="_blank" rel="noreferrer">miraclx</a>{sponsor && <><br/><a className="sponsor" href="https://github.com/sponsors/miraclx" target="_blank" rel="noreferrer">Sponsor</a></>}</footer>
    {toastView}
  </div>;
}

/* The preview (an address ending in ?sample): this same site with a pretend hub behind it (src/live.ts), and one bar saying so. */
const PreviewBar = SAMPLE ? lazy(() => import('./sample/bar')) : null;

// Back from Trakt's sign-in: put aside before the address is read for the first time.
backFromTrakt();
// A TV's Quick Connect link brings the TV's code after the # (front.ts). It is read once, before anything else reads the address, and
// taken out of it, so it stays out of the browser's history and out of a link copied from the bar; the page keeps it through a
// sign-in. Only a 6-digit code counts: anything else leaves the page asking for the code.
let linked = (() => {
  const found = /^#!?\/quickconnect\?(.*)$/.exec(location.hash);
  if (!found) return '';
  history.replaceState(history.state, '', `${location.pathname}${location.search}#/quickconnect`);
  const code = new URLSearchParams(found[1]).get('code') ?? '';
  return /^\d{6}$/.test(code) ? code : '';
})();

/* The hub. What is on screen is the truth for the page; `saved` is what the hub last confirmed. */
function Hubbed() {
  const [parts, go] = useRoute(), [apps, setApps] = useState<AppsState>(null), [toast, toastView] = useToast(apps, () => setApps(null));
  const [hub, setHub] = useState<Hub | null>(null), [phase, setPhase] = useState<'loading' | 'out' | 'in'>('loading');
  const [who, setWho] = useState<{role: 'owner' | 'person'; personId: string}>({role: 'owner', personId: ''}), [open, setOpen] = useState<{signup: boolean; code: boolean; hub?: string; proof?: string} | null>(null);
  const shown = useRef<Hub | null>(null), saved = useRef<Hub | null>(null), role = useRef<'owner' | 'person'>('owner'), queue = useRef<Promise<void>>(Promise.resolve()), timer = useRef<number | undefined>(undefined);
  const loaded = useRef(0), seenAs = useRef(''), edits = useRef(0), [spent, setSpent] = useState(''), [down, setDown] = useState<{after: number} | null>(null);
  const show = (next: Hub | null) => {shown.current = next; setHub(next);};
  const live = useMemo<Live & {update: PageProps['update']}>(() => {
    const pending = () => !!saved.current && !!shown.current && changes(saved.current, shown.current, role.current).length > 0;
    const load = async (anyway = false) => {
      // A change made while the hub is being read is newer than the answer: the answer is dropped, so the change is never lost.
      // `anyway`: the hub refused a change, and what it holds now is shown instead.
      const mark = edits.current;
      try {
        const state = await call<{role: 'owner' | 'person'; personId: string | null; hub: Hub}>('GET', '/api/state');
        if (!anyway && (edits.current !== mark || pending())) return;
        // Someone else in this tab now (another hub, or a person instead of the manager): no posters from before.
        const viewer = `${state.hub.code}/${state.role}/${state.personId ?? ''}`; if (viewer !== seenAs.current) {forgetReal(); seenAs.current = viewer;}
        // How this browser just signed in decides whether a passkey is offered (pages.tsx, PasskeyOffer).
        passkeyOffer.settle(state.hub.code, state.personId ?? '');
        loaded.current = Date.now(); saved.current = structuredClone(state.hub); role.current = state.role; show(state.hub); setWho({role: state.role, personId: state.personId ?? ''}); setPhase('in');
        // (Someone who left the hub has no Home to look at: their page says only that, pages.tsx, JoinPage.)
        if (!(state.role === 'person' && state.hub.people[0]?.left)) look();
        // A new sign-in on a device that had notifications on takes them up again (src/push.tsx).
        void relink(call, state.hub, state.role === 'person' ? state.personId ?? '' : '').then(handed => {if (handed) void load();}, () => {});
        if (state.role === 'owner') hubCode.set(state.hub.code);
        // (A tab opened as a person leaves what the manager's own tabs go by.)
        if (!asWho()) managed.set(state.role === 'owner');
      } catch (error) {
        // Today's allowance used up before anything was shown: said on the page itself, in place of Loading.
        if ((error as Refused).spent && !shown.current) {setSpent((error as Error).message); return;}
        // The hub down for a moment: the page says so in place of itself (below), and comes back by itself.
        if ((error as Refused).down) return;
        if ((error as Refused).status !== 401) {toast((error as Error).message, true); return;}
        if (!asWho()) managed.set(false); saved.current = null; forgetReal(); seenAs.current = ''; show(null); setPhase('out'); setOpen(await call<{signup: boolean; code: boolean; hub?: string; proof?: string}>('GET', '/api/open').catch(() => null));
      }
    };
    // What each Home row really holds, fetched beside the page and drawn when it arrives; looked at again when the hub says a row
    // just saved can be asked for (`again`, seconds: worker/native.ts, SETTLE).
    let lookAgain: number | undefined;
    const look = () => void call<{rows: Record<string, string[]>; again?: number} & Going>('GET', '/api/previews').then(found => {showReal(found.rows); showGoing('', found); if (shown.current) show(structuredClone(shown.current)); clearTimeout(lookAgain); if (found.again) lookAgain = window.setTimeout(look, found.again * 1000);}, () => {});
    /* Bringing the player apps in step runs beside the page, one run at a time. Asking while a run is under way asks for one more
       run after it, so whatever was saved meanwhile is sent too. `loud` runs (after a save) say how it went; the one on opening the
       site speaks only if something is wrong, and a problem it already mentioned is not repeated. */
    let asked = 0, ran = 0, running: Promise<void> | null = null, loud = false, said = '', fade: number | undefined;
    type Answer = {state: string; message?: string; more?: boolean};
    const pass = async () => {
      // (Today's allowance used up: said as it is, never as the hub out of reach.)
      const asked = () => call<Answer>('POST', '/api/sync', {}).catch((error: Refused): Answer | null => error.spent ? {state: 'error', message: error.message} : null);
      let result = await asked();
      // A big change (a new key, many people with their own Home) is brought in step over a few passes.
      for (let more = 0; result?.more && more < 8; more++) result = await asked();
      return result;
    };
    const apps = (quiet = false) => {
      asked++;
      if (!quiet) {loud = true; clearTimeout(fade); setApps({phase: 'busy'});}
      return running ??= (async () => {
        let result: Answer | null = null;
        try {while (ran < asked) {ran = asked; result = await pass();}} finally {running = null;}
        const message = !result ? 'Couldn’t reach the hub to update the apps. It tries again with your next change.' : result.more ? 'The apps are still catching up. They finish with your next change.' : result.message ?? '';
        if (message && (loud || message !== said)) {setApps({phase: 'note', text: message}); clearTimeout(fade); fade = window.setTimeout(() => setApps(current => current?.phase === 'note' && current.text === message ? null : current), 10_000);}
        else if (loud) {setApps({phase: 'done'}); fade = window.setTimeout(() => setApps(current => current?.phase === 'done' ? null : current), 2200);}
        said = message; loud = false;
        // What the sync itself changed (a sign-in made, a link checked) shows once nothing is waiting to be sent.
        if ((result?.state === 'ok' || result?.state === 'partial' || result?.state === 'nothing-plays') && !pending()) await load();
        // A person's page looks at their setup again: what it holds may have just changed (a new person's first setup, a Kids limit).
        if (result?.state === 'ok' || result?.state === 'partial') window.dispatchEvent(new Event('aiohub-synced'));
      })();
    };
    // Saves that failed so far, and the last one's reason: a call the page makes itself checks them (`after`, below).
    let failed = 0, why = '';
    const drain = async () => {
      let sent = false;
      for (;;) {
        if (!saved.current || !shown.current) return;
        const sending = shown.current, jobs = changes(saved.current, sending, role.current);
        if (!jobs.length) break;
        sent = true;
        for (const job of jobs) {
          try {
            const answer = await call<{v?: number}>(job.method, job.path, job.body);
            settle(saved.current, job, answer.v, sending);
            if (shown.current) {const next = structuredClone(shown.current); settle(next, job, answer.v); show(next);}
          } catch (error) {failed++; why = (error as Error).message; toast(why, true); await load(true); return;}
        }
      }
      // Saved. The apps follow in the background; the next change does not wait for them.
      if (sent) void apps();
    };
    const settled = () => {clearTimeout(timer.current); return queue.current = queue.current.then(drain);};
    /* A call the page makes itself (a display name, a picture, a PIN, a read) goes after every save the page has made or is making,
       so the hub hears them in the order they were made: it may be about what only that save writes, someone added a moment ago and
       named at once (learned:L-PE-01). Should one of those saves fail, the call may be about what it was writing, so it is not sent,
       and says why. The apps catching up after a save are not waited for: what they are sent is already saved. */
    const after = async <T = Record<string, unknown>,>(method: string, path: string, body?: unknown): Promise<T> => {
      const mark = failed; await settled();
      if (failed !== mark) throw new Error(`${/[.!?]$/.test(why) ? why : `${why}.`} So this wasn’t sent either.`);
      return call<T>(method, path, body);
    };
    return {
      call: after, settled, apps: () => void apps(), sync: () => apps(true), reload: () => settled().then(() => load()),
      // (People kept in the hub's one order as they change: someone added, renamed or moved, the groups reordered. src/data.ts, orderPeople.)
      update: change => {if (!shown.current) return; edits.current++; const next = structuredClone(shown.current); change(next); show(orderPeople(next)); clearTimeout(timer.current); timer.current = window.setTimeout(settled, 400);},
    };
  }, []);
  // On opening the site, the player setups are also brought in step once: that is how an improvement to the site reaches a hub
  // that nobody is changing anything on. It is a no-op when nothing differs.
  useEffect(() => {void live.reload().then(() => {if (shown.current?.groups.length) void live.sync();});}, []);
  // Until the hub has answered, and signed out, the page is as it last was on this browser, or as the device is. The browser's own
  // bar takes the page's colour.
  useEffect(() => {
    const root = document.documentElement, bar = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim()), device = matchMedia('(prefers-color-scheme: light)');
    root.dataset.theme = hub?.me.theme ?? lastTheme.get(); if (hub) lastTheme.set(hub.me.theme);
    bar(); device.addEventListener('change', bar); return () => device.removeEventListener('change', bar);
  }, [hub?.me.theme]);
  useEffect(() => {document.documentElement.dataset.accent = hub?.me.accent ?? 'violet';}, [hub?.me.accent]);
  useEffect(() => {if (phase === 'in') {const note = lostTrakt(); if (note) toast(note);}}, [phase]);
  // Other people change things too (someone joins, an app signs in). Pick that up when the tab is looked at again, and now and then while moving around.
  useEffect(() => {const look = () => {if (document.visibilityState === 'visible' && shown.current && Date.now() - loaded.current > 5000) {loaded.current = Date.now(); void live.reload();}}; document.addEventListener('visibilitychange', look); return () => document.removeEventListener('visibilitychange', look);}, []);
  useEffect(() => {if (shown.current && Date.now() - loaded.current > 20_000) {loaded.current = Date.now(); void live.reload();}}, [parts.join('/')]);
  // The hub down for a moment (worker/down.ts; src/live.ts): "back in a minute" in place of the page, asked again as the hub said to
  // wait, then the page loaded afresh, as it may hold what changed meanwhile.
  useEffect(() => {const heard = (event: Event) => setDown({after: (event as CustomEvent<number>).detail || 30}); window.addEventListener(DOWN, heard); return () => window.removeEventListener(DOWN, heard);}, []);
  useEffect(() => {
    if (!down) return;
    const timer = window.setTimeout(() => void fetch('/api/state', {credentials: 'same-origin'}).then(answer => {if (answer.status === 503 && answer.headers.get('x-hub-down')) setDown({after: Number(answer.headers.get('retry-after')) || 30}); else location.reload();}, () => setDown({after: 30})), down.after * 1000);
    return () => window.clearTimeout(timer);
  }, [down]);
  // Leaving the page with something still unsent: send it now.
  useEffect(() => {const leave = () => {void live.settled();}; window.addEventListener('pagehide', leave); return () => window.removeEventListener('pagehide', leave);}, []);
  const page = useMemo<PageProps | undefined>(() => hub ? {hub, go, toast, update: live.update, live} : undefined, [hub]);
  const [at, id, tab] = parts, inside = phase === 'in' && !!page;
  // The preview's bar, on every screen. Reset puts the sample hub back as it was, in the manager's view.
  const bar = PreviewBar && <Suspense fallback={null}><PreviewBar toast={toast} onReset={() => {leaveAs(); go('/'); void live.reload();}}/></Suspense>;
  // (Not on someone's link either: that page is for whoever is about to sign in on it.)
  const frame = {parts, toastView, bar, sponsor: (inside ? who.role === 'owner' : phase === 'loading' && !asWho() && managed.was()) && at !== 'join'};
  if (down) return <Frame {...frame}><div className="empty" role="status"><p>Back in a minute</p><p className="muted">The hub is updating. This page comes back by itself.</p></div></Frame>;
  if (phase === 'loading') return <Frame {...frame}><p className="empty" role={spent ? 'alert' : undefined}>{spent || 'Loading…'}</p></Frame>;
  // A TV's Quick Connect link (front.ts): the TV's code after the #, as Jellyfin's own web page has it (taken from the address on
  // opening, above), and the hub's in ?tv. A link with no code asks for it. Once the page moves on, the code is let go.
  const tv = /^#!?\/quickconnect(?:\?.*)?$/.test(location.hash) || (!location.hash && new URLSearchParams(location.search).has('tv'));
  if (!tv) linked = '';
  if (tv) return <Frame {...frame}><TvGate live={live} toast={toast} hub={inside ? hub : null} person={inside && who.role === 'person' ? hub?.people.find(person => person.id === who.personId) : undefined}
    tv={new URLSearchParams(location.search).get('tv') ?? ''} given={linked}/></Frame>;
  // Someone's link always goes through its gate: where their password or passkey was given already (a tab or the browser signed in as
  // them, or their sign-in held beside the manager's) it opens straight away; anyone else, their manager included, is asked for it
  // (the gate says who is signed in now).
  if (at === 'join' && id) return <Frame {...frame}><JoinGate token={id} live={live} toast={toast} manager={inside && who.role !== 'person'} signedAs={inside && who.role === 'person' ? hub?.people.find(person => person.id === who.personId)?.name : undefined} onIn={() => {void live.reload().then(() => go('/me'));}}/></Frame>;
  // One place for first-time setup, so it keeps its step while the account is being created underneath it.
  const creating = phase === 'out' && at === 'setup' && !!open?.signup, unfinished = inside && who.role === 'owner' && !hub!.groups.length;
  // (Keyed by the hub's code, which is the one offered before it was made: the page keeps its step while the hub is made beneath it,
  // and starts afresh at its first step once an unfinished one is deleted and a new code is offered.)
  if (creating || unfinished) return <Frame {...frame}><SetupPage key={hub?.code || open?.hub || ''} hub={hub ?? emptyHub()} go={go} toast={toast} update={live.update} live={live} signedIn={phase === 'in'} needCode={open?.code} linkCode={at === 'setup' ? id : undefined} offer={open?.hub && open.proof ? {hub: open.hub, proof: open.proof} : undefined}/></Frame>;
  if (!inside) return <Frame {...frame}><SignInPage live={live} toast={toast} canCreate={!!open?.signup}/></Frame>;
  if (at === 'circle' && id) return <Frame {...frame}>{who.role === 'person' ? <CircleJoinGate token={id} live={live} toast={toast} onIn={() => {void live.reload().then(() => go('/me/connect'));}}/>
    : <div className="empty"><p>Open this circle link on your own page, signed in as yourself.</p><p><a className="link" href="#/">Go to People</a></p></div>}</Frame>;
  if (who.role === 'person') return <Frame page={page} {...frame} mine="#/me"><JoinPage {...page!} id={who.personId} base="/me" tab={(at === 'me' ? id : undefined) ?? 'home'}/></Frame>;
  return <Frame page={page} {...frame}/>;
}
export const App = Hubbed;
