import {useEffect, useRef, useState} from 'react';
import {avatarPngBytes} from './avatar';
import type {FocusEvent as ReactFocusEvent, KeyboardEvent as ReactKeyboardEvent, ReactNode, Ref} from 'react';
import type {Level, Row, Shown} from './data';

/* A line at the foot of the page. One that says something went well fades; one that says something failed (`error`: a save the
   hub refused, a call that did not go through) stays until it is closed, so it is never missed (App.tsx, useToast). `undo`: an
   Undo beside the note, which then stays a little longer (a row taken off Home, home.tsx). */
export type Toast = (text: string, error?: boolean, undo?: () => void) => void;
/* What a failed call says, said as an error. */
export const fail = (toast: Toast) => (error: Error) => toast(error.message, true);
export function useRoute(): [string[], (to: string) => void] {
  // What follows a ? is the page's own to read (Activity's pick, activity.tsx): not a part of where it is.
  const read = () => location.hash.replace(/^#\/?/, '').replace(/\?.*$/, '').split('/').filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => {setParts(read()); window.scrollTo(0, 0);};
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return [parts, to => {location.hash = to;}];
}

export function hash(text: string) {let h = 7; for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h;}
/* A row shows what it really holds: the posters a player app would get. Until those are known it shows plain blanks. */
const real = new Map<string, string[]>();
export const showReal = (rows: Record<string, string[]>) => {real.clear(); for (const [id, posters] of Object.entries(rows)) real.set(id, posters);};
/* One person's own rows, kept apart from the shared ones so a reload of either never wipes the other. They are shown only on that
   person's own Home: rows of the same name elsewhere (a hub or group Home) never get them. */
const own = new Map<string, string[]>();
let ownFor = '';
export const addReal = (rows: Record<string, string[]>, person: string) => {own.clear(); ownFor = person; for (const [id, posters] of Object.entries(rows)) own.set(id, posters);};
/* Both forgotten when someone else is signed in, in this tab. */
export const forgetReal = () => {real.clear(); own.clear(); goings.clear(); ownFor = '';};
/* Right now as the hub's Home (under '') or a group's ('#g:' and its id) shows it: everything going on, in the order its rows take it,
   as most people will see it (worker/foryou.ts, goingHere); `barred` when something is on and none of it fits the content limit
   there. Each one's posters are kept under goingArt, so a person's own row never shows them. */
export type Said = Shown & {posters: string[]; each?: true};
export interface Going {now?: Said | null; going?: Said[]; off?: string[]; barred?: boolean}
export const goingArt = (key: string) => `#now:${key}`;
const goings = new Map<string, Going>();
export const goingOf = (home: string): Going => goings.get(home) ?? {};
export const showGoing = (home: string, {now, going, off, barred}: Going) => {goings.set(home, {now, going, off, barred}); for (const item of going ?? []) (home ? own : real).set(goingArt(item.key), item.posters);};
// `blank`: only blanks, for a row that holds nothing until someone connects an account.
export function Posters({seed, dim, person, blank}: {seed: string; dim?: boolean; person?: string; blank?: boolean}) {
  return <div className={`posters${dim ? ' dim' : ''}`} aria-hidden="true">{((blank ? null : (person && person === ownFor ? own.get(seed) : null) ?? real.get(seed)) ?? Array<string>(7).fill('')).map((poster, i) => <span key={i} className={poster ? '' : 'blank'} style={poster ? {backgroundImage: `url(${JSON.stringify(poster)})`} : undefined}/>)}</div>;
}
export function Covers({items, dim, tall, all}: {items: {title: string; image: string}[]; dim?: boolean; tall?: boolean; all?: boolean}) {
  return <div className={`covers${dim ? ' dim' : ''}${tall ? ' tall' : ''}`} aria-hidden="true">{(all ? items : items.slice(0, 9)).map((item, n) => <span key={item.image || n} style={item.image ? {backgroundImage: `url(${item.image})`} : undefined}/>)}</div>;
}
export function Art({row, dim, person, blank, all}: {row: Row; dim?: boolean; person?: string; blank?: boolean; all?: boolean}) {return row.covers?.length ? <Covers items={row.covers} dim={dim} all={all}/> : <Posters seed={row.id} dim={dim} person={person} blank={blank}/>;}
/* The same generated PNG the Worker serves apps (src/avatar.ts), made once per name for the page. */
const avatarUrls = new Map<string, string>(), avatarWaiting = new Map<string, Promise<string>>(), AVATAR_URLS = 300;
function generatedAvatar(name: string) {
  const known = avatarUrls.get(name); if (known) return Promise.resolve(known);
  let waiting = avatarWaiting.get(name);
  if (!waiting) {
    waiting = avatarPngBytes(name).then(bytes => {
      let binary = '';
      for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
      const url = `data:image/png;base64,${btoa(binary)}`;
      if (avatarUrls.size > AVATAR_URLS) avatarUrls.clear();
      avatarUrls.set(name, url); avatarWaiting.delete(name);
      return url;
    }, error => {avatarWaiting.delete(name); throw error;});
    avatarWaiting.set(name, waiting);
  }
  return waiting;
}
function useGeneratedAvatar(name: string, needed: boolean) {
  const [made, setMade] = useState<{name: string; url: string} | null>(null);
  useEffect(() => {
    if (!name || !needed) return;
    const known = avatarUrls.get(name);
    if (known) {setMade(current => current?.url === known ? current : {name, url: known}); return;}
    let on = true;
    void generatedAvatar(name).then(url => {if (on) setMade({name, url});}, () => {});
    return () => {on = false;};
  }, [name, needed]);
  return name && needed ? avatarUrls.get(name) ?? (made?.name === name ? made.url : '') : '';
}
/* A small one (Activity's badge on a poster) gets a larger letter for its size, so it still reads.
   `tile`: the shape and size of a title's small picture (2:3, as in Activity's lines), so a person's line sits as a title's does. */
export function Avatar({name, avatar, size = 44, tile = false}: {name: string; avatar?: string; size?: number; tile?: boolean}) {
  const [broken, setBroken] = useState<string | null>(null), remote = avatar && broken !== avatar ? avatar : '';
  const picture = useGeneratedAvatar(name, !remote);
  if (remote) return <img className={`avatar${tile ? ' tile' : ''}`} style={{width: size, height: tile ? size * 1.5 : size}} src={remote} alt="" aria-hidden="true" onError={() => setBroken(remote)}/>;
  if (picture) return <img className={`avatar${tile ? ' tile' : ''}`} style={{width: size, height: tile ? size * 1.5 : size}} src={picture} alt="" aria-hidden="true"/>;
  const a = hash(name || 'manager') % 360;
  return <span className={`avatar${tile ? ' tile' : ''}`} style={{width: size, height: tile ? size * 1.5 : size, fontSize: size * (size < 24 ? 0.6 : 0.4), background: `linear-gradient(135deg, hsl(${a} 60% 48%), hsl(${(a + 50) % 360} 60% 32%))`}} aria-hidden="true">{name ? name.slice(0, 1).toUpperCase() : <svg viewBox="0 0 24 24" width="58%" height="58%" fill="currentColor"><circle cx="12" cy="8.5" r="4"/><path d="M4 20.5c0-4.2 3.6-6.5 8-6.5s8 2.300 8 6.500z"/></svg>}</span>;
}

export function Switch({checked, onChange, label, disabled}: {checked: boolean; onChange: (value: boolean) => void; label: string; disabled?: boolean}) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`switch${checked ? ' on' : ''}`} onClick={() => onChange(!checked)}><span/></button>;
}
export function Segments<T extends string>({value, options, onChange, label}: {value: T; options: {value: T; label: string}[]; onChange: (value: T) => void; label: string}) {
  return <div className="segments" role="radiogroup" aria-label={label}>{options.map(option =>
    <button key={option.value} type="button" role="radio" aria-checked={option.value === value} className={option.value === value ? 'on' : ''} onClick={() => onChange(option.value)}>{option.label}</button>)}</div>;
}
export function Chips({all, value, onChange}: {all: string[]; value: string[]; onChange: (value: string[]) => void}) {
  return <div className="chips">{all.map(item => {
    const on = value.includes(item);
    return <button key={item} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => onChange(on ? value.filter(other => other !== item) : [...value, item])}>{item}</button>;
  })}</div>;
}
/* How every small popover on the site closes (a pick's panel, the "Ada +1" menu: activity.tsx): a press or tap anywhere outside it
   (`inside` says what counts as it), the keyboard moving focus out of it, or Escape. Heard on the whole page, ahead of anything on it,
   so nothing under the tap can keep it open. Escape, and a close through what it returns (a pick made), put focus back on the button
   that opened it (`back`) once the page has redrawn, so a button that only shows after a pick ("+ Add") can take it. */
export function useDismiss(open: boolean, setOpen: (open: boolean) => void, inside: (node: Node) => boolean, back: () => HTMLElement | null | undefined) {
  const latest = useRef({setOpen, inside, back}), refocus = useRef(false), pressing = useRef(false);
  latest.current = {setOpen, inside, back};
  const shut = () => {refocus.current = true; latest.current.setOpen(false);};
  useEffect(() => {
    if (!open) return;
    // A press inside and the focus it moves are one act. Safari gives a tapped tick box no focus: it goes to the nearest thing that
    // takes it, in a sheet the sheet itself, which is outside; on a phone that happens after the finger lifts, just before the tap's
    // click. So from a press that began inside until its click (or a key), focus moving is not leaving.
    const press = (event: Event) => {pressing.current = event.target instanceof Node && latest.current.inside(event.target); if (!pressing.current) latest.current.setOpen(false);};
    const lift = () => {setTimeout(() => {pressing.current = false;});};
    const focus = (event: Event) => {if (!pressing.current && event.target instanceof Node && !latest.current.inside(event.target)) latest.current.setOpen(false);};
    // (Escape closes this alone: a sheet it sits in stays open, as the browser would close that too.)
    const key = (event: KeyboardEvent) => {pressing.current = false; if (event.key === 'Escape') {event.preventDefault(); shut();}};
    document.addEventListener('pointerdown', press, true); document.addEventListener('click', lift, true);
    document.addEventListener('focusin', focus, true); document.addEventListener('keydown', key, true);
    return () => {pressing.current = false; document.removeEventListener('pointerdown', press, true); document.removeEventListener('click', lift, true);
      document.removeEventListener('focusin', focus, true); document.removeEventListener('keydown', key, true);};
  }, [open]);
  useEffect(() => {if (!open && refocus.current) {refocus.current = false; latest.current.back()?.focus();}});
  return shut;
}
// `wide`: room for a grid of poster cards where the screen has it (home.tsx, AppSheet); a phone's is the same.
/* `done`: a sheet to pick several things in (Home's Add a row, learned:D-HM-6), once something was picked: its one way out reads Done
   in place of ×, the same button, closing it the same way, named for finishing the picks. */
export function Sheet({title, onClose, children, wide, done = false}: {title: string; onClose: () => void; children: ReactNode; wide?: boolean; done?: boolean}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {ref.current?.showModal();}, []);
  return <dialog ref={ref} className={`sheet${wide ? ' wide' : ''}`} aria-label={title} onClose={onClose} onClick={event => {if (event.target === ref.current) onClose();}}>
    <div className="sheet-body"><header><h2>{title}</h2>{done ? <button type="button" className="primary done" onClick={onClose}>Done</button> : <button type="button" className="ghost" onClick={onClose} aria-label="Close">✕</button>}</header>{children}</div>
  </dialog>;
}
/* The section tabs. When they do not all fit (a phone), the bar scrolls sideways, and a soft fade at an edge says more tabs are
   hidden that way (`more-start`, `more-end`, styles.css). Nothing fades while everything fits. */
export function Tabs({base, tabs, tab}: {base: string; tabs: readonly (readonly [string, string])[]; tab: string}) {
  const bar = useRef<HTMLElement>(null), [more, setMore] = useState({start: false, end: false});
  useEffect(() => {
    const el = bar.current; if (!el) return;
    // A pixel of slack: rounding can leave a sliver when it all fits.
    const look = () => {const start = el.scrollLeft > 1, end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1; setMore(was => was.start === start && was.end === end ? was : {start, end});};
    look(); el.addEventListener('scroll', look, {passive: true});
    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(look); sized?.observe(el);
    return () => {el.removeEventListener('scroll', look); sized?.disconnect();};
  }, [tabs.length]);
  return <nav ref={bar} className={`tabs${more.start ? ' more-start' : ''}${more.end ? ' more-end' : ''}`} aria-label="Sections">{tabs.map(([key, label]) => <a key={key} href={`#${base}/${key}`} className={tab === key ? 'on' : ''} aria-current={tab === key ? 'page' : undefined}>{label}</a>)}</nav>;
}

/* A setting line. Below the hub level it says quietly where the value comes from, and offers a way back; at the hub level, a
   way back to the default when it was changed. */
export interface Scope {level: Level; names: {hub: string; group: string}}
/* Where a setting's value comes from, beside its name: the level above's name, or "Changed · reset" where it was changed here. */
export function FromPill({title, from, scope, onReset, changed}: {title: string; from?: Level; scope?: Scope; onReset?: () => void; changed?: boolean}) {
  const parent = scope?.level === 'own' ? scope.names.group : scope?.names.hub;
  // At the hub level: a value changed from the default this site ships with can go back to it (`changed`, settings.tsx).
  return scope?.level === 'hub' ? changed && onReset ? <button type="button" className="from own" onClick={onReset} aria-label={`Reset ${title} to default`}>Changed · reset</button> : null
    : !scope || !from ? null
    : from === scope.level ? <button type="button" className="from own" onClick={onReset} aria-label={`Reset ${title} to ${parent}`}>Changed · reset</button>
    : <span className="from">{from === 'group' ? scope.names.group : scope.names.hub}</span>;
}
export function Setting({title, hint, column, from, scope, onReset, changed, children}: {title: string; hint?: ReactNode; column?: boolean; from?: Level; scope?: Scope; onReset?: () => void; changed?: boolean; children: ReactNode}) {
  return <div className={`setting${column ? ' column' : ''}`}><div><h3>{title}<FromPill title={title} from={from} scope={scope} onReset={onReset} changed={changed}/></h3>{hint && <p>{hint}</p>}</div>{children}</div>;
}
/* Puts a value on the clipboard and says so. It does it when called, so a button calls it from its handler:
   `onClick={() => copyText(value, toast)}`, never `onClick={copyText(...)}` nor a handler that only builds another. Every Copy button on
   the site goes through it, so none can be wired the other way by mistake. */
export const copyText = (text: string, toast: Toast, note = 'Copied') => {void navigator.clipboard?.writeText(text).catch(() => {}); toast(note);};
export function Secret({value, label, onCopy}: {value: string; label: string; onCopy: () => void}) {
  const [shown, setShown] = useState(false);
  return <span className="secret"><code aria-label={label}>{shown ? value : '•'.repeat(Math.min(value.length, 10))}</code>
    <button type="button" className="ghost small" onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
    <button type="button" className="ghost small" onClick={() => {void navigator.clipboard?.writeText(value).catch(() => {}); onCopy();}}>Copy</button></span>;
}
/* A name that saves when you leave the field, not on every key. `optional`: it may be left empty, which saves too (a server's name: empty
   goes back to the one it had before it was named, the `placeholder`). */
export function NameField({value, label, onSave, maxLength, optional = false, placeholder}: {value: string; label: string; onSave: (value: string) => void; maxLength?: number; optional?: boolean; placeholder?: string}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const commit = () => {const next = text.trim(); if ((next || optional) && next !== value) onSave(next); else setText(value);};
  return <input aria-label={label} value={text} maxLength={maxLength} placeholder={placeholder} onChange={event => setText(event.target.value)} onBlur={commit} onKeyDown={event => {if (event.key === 'Enter') event.currentTarget.blur();}} autoComplete="off"/>;
}
/* AddRow's button, alone: for an add with no form to open (learned:D-UI-6), drawn the same so every list ends alike. One that acts at once
   (Add a passkey asks the browser: `busy` while it waits), or one whose sheet is a list to pick from (Home's Add a row: `sheet`, and the
   page puts focus back on it when the sheet closes). `expands`: it opens a form in its own place (AddRow's). */
export function AddButton({label, sheet = false, expands = false, busy = false, onClick, ref}: {label: string; sheet?: boolean; expands?: boolean; busy?: boolean; onClick: () => void; ref?: Ref<HTMLButtonElement>}) {
  return <button ref={ref} type="button" className="ghost wide add-row" disabled={busy} aria-busy={busy || undefined} aria-expanded={expands ? false : undefined} aria-haspopup={sheet ? 'dialog' : undefined} onClick={onClick}>+ {label}</button>;
}
/* The one way a list grows (learned:D-UI-6): a wide dashed "+ Add …" at its foot, which opens its form. One thing to type (a link, an
   address) opens right there; a form with choices to make (`sheet`: a name and what it starts from, a service and its key, people to
   pick) opens in a sheet named as the button is, the button staying where it was. The form holds its name (the sheet's title, in a
   sheet), what it says (`hint`), its fields, a message when an add fails, and its submit: no Cancel. A sheet closes by its × or Escape.
   In place, Escape closes it, and so does leaving it (a tap or Tab elsewhere) while it is `empty` (by default, while it can't be
   submitted; useInPlace, which a one-field form opened from a row's own button shares): nothing is lost that way, and a form with something typed in it stays open until it is added or Escaped. (Escape closes the
   innermost thing open: a list of people open inside the form, alone; a form in place inside a sheet, without the sheet.) Closed, focus
   goes back to the button, unless it went on to something else. `onAdd` does the work: once it is done the form closes (and `onClose`
   clears its fields); if it throws, the form stays open with what went wrong, in its own words, under the fields. `also`: a second way
   to finish, beside the submit (a circle's people: Send invite beside Add now). `children` may be a function given `run` and `busy`, for
   a form with more than one way to add (Servers: a public server picked, or an address pasted), and `close` and the form's `actions`,
   for a form that places them itself (`holdsActions`: a circle's people pick holds them, so pressing one doesn't fold its list first). */
export type AddWork = () => unknown;
export interface AddTools {close: () => void; actions: ReactNode}
/* How a form opened in place closes (learned:D-UI-6), with no Cancel: Escape closes it, and so does focus leaving it while it is `empty`
   (a tap or a Tab elsewhere), so nothing typed is lost. Focus going to another tab or window (a link the form opened, or switching apps)
   is not leaving: the form is still there on the way back. A press inside and the focus it moves are one act: Safari gives a pressed
   button or tick box no focus, and the field loses it to the page (or the sheet the form is in) just before the click. So from a press
   that began inside until its click (or a key), focus moving is not leaving (as useDismiss has it). Closed, focus goes back to what
   opened it (`back`), unless it went on to something else. `leaves: false`: only Escape closes it (a form in a sheet, which the sheet's
   × closes). The form takes `props`; `close` is for the form's own finish. */
export function useInPlace(open: boolean, onClose: () => void, {empty, busy = false, leaves = true, back}: {empty: boolean; busy?: boolean; leaves?: boolean; back: () => HTMLElement | null | undefined}) {
  const form = useRef<HTMLFormElement>(null), pressing = useRef(false), refocus = useRef(false), latest = useRef(back);
  latest.current = back;
  const close = (again = true) => {refocus.current = again; onClose();};
  useEffect(() => {
    if (open || !refocus.current) return;
    // Back on what opened it, unless focus is on something else by now: only where it was left nowhere (the page, the sheet, or a field
    // the form took with it).
    refocus.current = false; const now = document.activeElement;
    if (!now || now === document.body || now.tagName === 'DIALOG' || !now.isConnected) latest.current()?.focus();
  }, [open]);
  useEffect(() => {
    if (!open || !leaves) return;
    const press = (event: Event) => {pressing.current = event.target instanceof Node && !!form.current?.contains(event.target);};
    const lift = () => {setTimeout(() => {pressing.current = false;});};
    const key = () => {pressing.current = false;};
    document.addEventListener('pointerdown', press, true); document.addEventListener('click', lift, true); document.addEventListener('keydown', key, true);
    return () => {pressing.current = false; document.removeEventListener('pointerdown', press, true); document.removeEventListener('click', lift, true); document.removeEventListener('keydown', key, true);};
  }, [open, leaves]);
  // (A list open inside the form, a people picker's, has had Escape already: it closes that alone.)
  const props = {ref: form,
    onKeyDown: (event: ReactKeyboardEvent<HTMLFormElement>) => {if (event.key === 'Escape' && !event.defaultPrevented) {event.preventDefault(); event.stopPropagation(); close();}},
    onBlur: (event: ReactFocusEvent<HTMLFormElement>) => {
      const to = event.relatedTarget;
      // Another tab or window took the focus: the field keeps it here (activeElement) for the way back.
      if (!document.hasFocus() || document.activeElement === event.target) return;
      if (leaves && empty && !busy && !pressing.current && !(to instanceof Node && event.currentTarget.contains(to))) close(!to || (to as Element).tagName === 'DIALOG');
    }};
  return {form, close, props};
}
export function AddRow({label, hint, submit, busyLabel, ready = true, empty = !ready, sheet = false, also, holdsActions = false, onAdd, onClose, children}: {label: string; hint?: ReactNode; submit: string; busyLabel?: string; ready?: boolean; empty?: boolean; sheet?: boolean; also?: {label: string; onAdd: AddWork}; holdsActions?: boolean; onAdd: AddWork; onClose?: () => void; children: ReactNode | ((run: (work: AddWork) => void, busy: boolean, tools: AddTools) => ReactNode)}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const button = useRef<HTMLButtonElement>(null);
  // `refocus`: focus goes back to the button. Not when the form was left for something else (a Tab, a press on another control), which
  // keeps it; a tap on nothing in particular (focus to the page, or to the sheet the form is in) gives it back.
  const {form, close: shut, props} = useInPlace(open, () => {setOpen(false); setSaid(''); onClose?.();}, {empty, busy, leaves: !sheet, back: () => button.current});
  const close = (refocus = true) => shut(refocus);
  useEffect(() => {
    // Into the form: its first field, or (a list of people to pick, with no field before it) the first thing to press.
    if (open) {const into = form.current?.querySelector<HTMLElement>('input:not([type=checkbox]), select, textarea') ?? form.current?.querySelector<HTMLElement>('button'); into?.focus({preventScroll: true}); if (!sheet) form.current?.scrollIntoView({block: 'nearest'});}
  }, [open]);
  const run = (work: AddWork) => {
    if (busy) return;
    setBusy(true); setSaid('');
    void Promise.resolve().then(work).then(() => close(), (error: unknown) => setSaid(error instanceof Error ? error.message : String(error))).finally(() => setBusy(false));
  };
  const opener = <AddButton ref={button} label={label} sheet={sheet} expands={!sheet} onClick={() => setOpen(true)}/>;
  if (!open) return opener;
  const actions = <div className="add-actions">
    {also && <button type="button" className="ghost" disabled={busy || !ready} onClick={() => run(also.onAdd)}>{also.label}</button>}
    <button type="submit" className="primary" disabled={busy || !ready}>{busy && busyLabel ? busyLabel : submit}</button></div>;
  const body = <form {...props} className={sheet ? 'add-form in-sheet' : 'add-form'} aria-label={label} onSubmit={event => {event.preventDefault(); if (ready) run(onAdd);}}>
    {!sheet && <p className="add-title" aria-hidden="true">{label}</p>}
    {hint && <p className="muted small add-lead">{hint}</p>}
    {typeof children === 'function' ? children(run, busy, {close, actions}) : children}
    {said && <p className="add-said" role="alert">{said}</p>}
    {!holdsActions && actions}
  </form>;
  return sheet ? <>{opener}<Sheet title={label} onClose={() => close()}>{body}</Sheet></> : body;
}
/* Asks before something that throws work away. */
export function Confirm({title, body, action, onYes, onClose, plain}: {title: string; body: string; action: string; onYes: () => void; onClose: () => void; plain?: boolean}) {
  return <Sheet title={title} onClose={onClose}><p className="muted sheet-lead">{body}</p><div className="split"><button type="button" className="ghost" onClick={onClose}>Cancel</button><button type="button" className={plain ? 'primary' : 'primary danger-fill'} onClick={onYes}>{action}</button></div></Sheet>;
}
